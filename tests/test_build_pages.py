"""The GitHub Pages build must pass its own verification (task 66).

After app.js was split into modules, build_pages.py still looked for the service-worker registration in app.js
only, so the Pages workflow would have failed. This test runs the real build into tmp/ so check_all catches it.
"""
import json
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from scripts.build_pages import build_pages, verify_pages  # noqa: E402


class BuildPagesTest(unittest.TestCase):
    def test_pages_build_verifies_and_registers_service_worker(self):
        (ROOT / "tmp").mkdir(exist_ok=True)
        with tempfile.TemporaryDirectory(dir=ROOT / "tmp") as folder:
            out = Path(folder) / "pages"
            build_pages(out)  # raises ValueError if verify_pages rejects the artifact
            app = out / "app"
            self.assertTrue((app / "sw.js").is_file())
            modules = "\n".join(p.read_text(encoding="utf-8") for p in app.glob("app*.js"))
            self.assertIn("serviceWorker.register('sw.js'", modules)
            manifest = json.loads((app / "manifest.webmanifest").read_text(encoding="utf-8"))
            self.assertEqual(manifest.get("scope"), "./")

    def test_verify_pages_rejects_service_role_jwt_but_allows_anon_jwt(self):
        import base64
        (ROOT / "tmp").mkdir(exist_ok=True)
        with tempfile.TemporaryDirectory(dir=ROOT / "tmp") as folder:
            out = Path(folder) / "pages"
            build_pages(out)  # passes with real anon JWT in app/pilot_config.js
            hdr = base64.urlsafe_b64encode(b'{"alg":"HS256","typ":"JWT"}').decode().rstrip("=")
            body = base64.urlsafe_b64encode(b'{"role":"service_role","iss":"supabase"}').decode().rstrip("=")
            fake_jwt = f"{hdr}.{body}.sig123456"
            (out / "app" / "leaked_secret.js").write_text(f"export const K = '{fake_jwt}';\n", encoding="utf-8")
            with self.assertRaises(ValueError):
                verify_pages(out)


if __name__ == "__main__":
    unittest.main()
