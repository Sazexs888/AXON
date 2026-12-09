"""UI regression sweep: horizontal overflow on every screen, at phone and desktop widths.

Usage (Playwright for Python must be installed: pip install playwright && playwright install chromium):
    py scripts/serve.py                      # in another terminal, or any static server
    py scripts/ui_overflow_sweep.py http://localhost:8000/app/

Checks, per screen and width:
  * settled overflow  — document wider than the viewport 1.5 s after entering the screen;
  * transient overflow — the widest overflow seen while the screen-enter animation runs.
Elements inside intentional horizontal strips (any ancestor with overflow-x other than visible,
tables, code, SVG) are ignored.
Exit code 1 if anything overflows by more than 2 px.
"""
import asyncio
import sys

from playwright.async_api import async_playwright

ROUTES = ('home subjects course subject-hub practice exam-library insights cards vocab '
          'summaries planner search errors diagnostics placement settings').split()
SIZES = ((375, 812, True), (1024, 768, False))
OFFENDERS_JS = """(() => {
  const W = innerWidth;
  // Content inside an intentional horizontal strip (overflow-x auto/scroll/hidden/clip) is fine.
  const scrollsInside = e => {
    for (let a = e.parentElement; a && !a.classList.contains('page'); a = a.parentElement) {
      if (getComputedStyle(a).overflowX !== 'visible') return true;
    }
    return false;
  };
  return [...document.querySelectorAll('.page.active *')].filter(e => {
    const r = e.getBoundingClientRect();
    return r.width > 0 && r.right > W + 2 && getComputedStyle(e).position !== 'fixed' && e.tagName !== 'path'
      && !e.closest('table,pre,svg') && !scrollsInside(e);
  }).slice(0, 3).map(e => `${e.tagName.toLowerCase()}.${[...e.classList].slice(0, 2).join('.')}`);
})()"""


async def sweep(base: str) -> int:
    problems = 0
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        for width, height, mobile in SIZES:
            page = await browser.new_page(viewport={'width': width, 'height': height}, is_mobile=mobile, has_touch=mobile)
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)[:160]))
            await page.goto(f'{base}#/home', wait_until='networkidle')
            await page.wait_for_timeout(800)
            skip = await page.query_selector('text=Пропустити')
            if skip:
                await skip.click()
            for route in ROUTES:
                await page.evaluate(f"location.hash = '#/{route}'")
                transient = 0
                for _ in range(10):
                    await page.wait_for_timeout(40)
                    transient = max(transient, await page.evaluate('document.documentElement.scrollWidth - innerWidth'))
                await page.wait_for_timeout(1100)
                settled = await page.evaluate('document.documentElement.scrollWidth - innerWidth')
                offenders = await page.evaluate(OFFENDERS_JS)
                if settled > 2 or transient > 2 or offenders:
                    problems += 1
                    print(f'{width}px #/{route}: settled={settled}px transient={transient}px offenders={offenders}')
            if errors:
                problems += len(errors)
                print(f'{width}px page errors: {errors[:3]}')
            await page.close()
        await browser.close()
    print('OK: no overflow' if not problems else f'FOUND {problems} problem(s)')
    return 1 if problems else 0


if __name__ == '__main__':
    sys.exit(asyncio.run(sweep(sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8000/app/')))
