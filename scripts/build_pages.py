#!/usr/bin/env python3
"""Prepare a GitHub Pages artifact without publishing it."""
from __future__ import annotations

import argparse
import base64
import hashlib
import json
import re
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
MARKER = ".axon-pages-build"
TEXT_ASSETS = {".html", ".js", ".css", ".json", ".webmanifest", ".svg"}
JWT_RE = re.compile(r"\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b")
FORBIDDEN_KEY_MARKERS = ("sk-ant-api03-", "sk-proj-", "sb_secret_", "ghp_", "-----begin", "axon-teacher-")


def verify_pages(destination: Path) -> None:
    """Reject local-only references, leaked keys, or source-only folders."""
    if not (destination / "index.html").is_file() or not (destination / "404.html").is_file():
        raise ValueError("Pages-збірка не має кореневих сторінок index.html / 404.html.")
    app = destination / "app"
    if not (app / "index.html").is_file() or not (app / "sw.js").is_file():
        raise ValueError("Pages-збірка не містить PWA в app/.")
    forbidden_parts = {"docs", "tests", "sources", "backend", ".git"}
    for path in destination.rglob("*"):
        if not path.is_file():
            continue
        relative_parts = {part.lower() for part in path.relative_to(destination).parts}
        if relative_parts & forbidden_parts:
            raise ValueError(f"До Pages потрапила службова папка: {path.relative_to(destination)}")
        if path.suffix.lower() in TEXT_ASSETS:
            raw_text = path.read_text(encoding="utf-8", errors="replace")
            text = raw_text.lower()
            if "localhost" in text or "127.0.0.1" in text:
                raise ValueError(f"У Pages лишилося посилання на локальний сервер: {path.relative_to(destination)}")
            if any(marker in text for marker in FORBIDDEN_KEY_MARKERS):
                raise ValueError(f"У Pages виявлено схожий на секрет ключ: {path.relative_to(destination)}")
            for token in JWT_RE.findall(raw_text):
                try:
                    payload_b64 = token.split(".")[1]
                    payload_b64 += "=" * (-len(payload_b64) % 4)
                    payload = json.loads(base64.urlsafe_b64decode(payload_b64.encode("ascii")).decode("utf-8"))
                except Exception:
                    continue
                if isinstance(payload, dict) and payload.get("role") != "anon":
                    raise ValueError(
                        f"У Pages виявлено не-anon JWT (role={payload.get('role')}): {path.relative_to(destination)}"
                    )
    # Since task 66 app.js is split into app_*.js modules; the registration lives in app_init.js.
    app_source = "\n".join(path.read_text(encoding="utf-8") for path in sorted(app.glob("app*.js")))
    if "serviceWorker.register('sw.js'" not in app_source:
        raise ValueError("Service worker має реєструватися відносно /app/.")
    manifest = json.loads((app / "manifest.webmanifest").read_text(encoding="utf-8"))
    if manifest.get("scope") != "./" or manifest.get("start_url") != "./":
        raise ValueError("PWA start_url/scope мають лишатися відносними для Pages-підпапки.")


AUTHOR_NOTICE = "© 2026 Козачук Максим. AXON — усі права захищені. Копіювання заборонене. Офіційний сайт: https://axonnmt.com"


def install_deploy_files(destination: Path) -> None:
    """Copy Cloudflare Pages root files (_headers, robots.txt, .well-known/security.txt)."""
    source = ROOT / "deploy"
    for path in sorted(source.rglob("*")):
        if path.is_file():
            target = destination / path.relative_to(source)
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(path, target)


LOCAL_HOSTS_ALT = r"|localhost|127\.0\.0\.1|\[::1\]"


def strip_local_hosts(app_out: Path) -> None:
    """The deployed allowlist of official domains must not trust local addresses (dev runs from app/)."""
    for name in ("pilot_config.js", "origin_guard.js"):
        path = app_out / name
        text = path.read_text(encoding="utf-8")
        if text.count(LOCAL_HOSTS_ALT) != 1:
            raise ValueError(f"Не знайшов локальні адреси у списку офіційних доменів: {name}")
        path.write_text(text.replace(LOCAL_HOSTS_ALT, ""), encoding="utf-8")


def stamp_authorship(app_out: Path) -> None:
    """Put an authorship notice at the top of our own JS/CSS/HTML in the build (vendor code untouched)."""
    for path in sorted(app_out.rglob("*")):
        if not path.is_file() or "vendor" in path.relative_to(app_out).parts:
            continue
        suffix = path.suffix.lower()
        if suffix not in {".js", ".css", ".html"}:
            continue
        text = path.read_text(encoding="utf-8")
        if AUTHOR_NOTICE in text:
            continue
        if suffix == ".js":
            text = f"/* {AUTHOR_NOTICE} */\n" + text
        elif suffix == ".css":
            if text.startswith("@charset"):
                continue
            text = f"/* {AUTHOR_NOTICE} */\n" + text
        else:
            first, sep, rest = text.partition("\n")
            if not first.lower().startswith("<!doctype") or not sep:
                continue
            text = f"{first}\n<!-- {AUTHOR_NOTICE} -->\n{rest}"
        path.write_text(text, encoding="utf-8")


def verify_deploy_files(destination: Path) -> None:
    headers = (destination / "_headers").read_text(encoding="utf-8")
    for required in ("frame-ancestors 'none'", "Strict-Transport-Security", "X-Content-Type-Options: nosniff", "/app/sw.js"):
        if required not in headers:
            raise ValueError(f"У _headers бракує обов'язкового правила: {required}")
    if not (destination / ".well-known" / "security.txt").is_file() or not (destination / "robots.txt").is_file():
        raise ValueError("У збірці бракує security.txt або robots.txt.")
    for page in ("privacy.html", "terms.html"):
        if not (destination / "app" / page).is_file():
            raise ValueError(f"У збірці бракує сторінки {page}.")


def build_pages(out: Path) -> None:
    from scripts.build_static import build as build_static

    destination = out.expanduser().resolve()
    if destination == ROOT or destination in ROOT.parents:
        raise ValueError("Каталог GitHub Pages не може бути коренем проєкту.")
    if destination.exists():
        if (destination / MARKER).exists():
            shutil.rmtree(destination)
        elif any(destination.iterdir()):
            raise ValueError(f"Каталог не порожній і не є збіркою AXON Pages: {destination}")
    destination.mkdir(parents=True, exist_ok=True)
    app_out = destination / "app"
    build_static(app_out)
    (destination / ".nojekyll").write_text("", encoding="utf-8")
    (destination / "index.html").write_text(
        '<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex">'
        '<title>AXON</title><p>Відкриваємо AXON…</p>'
        '<script>location.replace("app/")</script>'
        '<noscript><a href="app/">Відкрити AXON</a></noscript>\n', encoding="utf-8")
    (destination / "404.html").write_text(
        '<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=app/">'
        '<title>AXON</title><a href="app/">Відкрити AXON</a>\n', encoding="utf-8")
    install_deploy_files(destination)
    strip_local_hosts(app_out)
    stamp_authorship(app_out)
    verify_pages(destination)
    verify_deploy_files(destination)
    manifest = {
        "format": "axon-github-pages-v1",
        "artifact": "dist/pages",
        "app_root": "app/",
        "relative_paths": True,
        "published": False,
        "sha256": {},
    }
    for path in sorted(destination.rglob("*")):
        if path.is_file() and path.name not in {"BUILD_STATUS.json", "PAGES_BUILD.json"}:
            digest = hashlib.sha256(path.read_bytes()).hexdigest()
            manifest["sha256"][str(path.relative_to(destination)).replace("\\", "/")] = digest
    (destination / "PAGES_BUILD.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (destination / MARKER).write_text("axon-pages-build-v1\n", encoding="utf-8")
    print(f"Pages-збірку створено: {destination} (без публікації)")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=ROOT / "dist/pages")
    args = parser.parse_args()
    build_pages(args.out)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
