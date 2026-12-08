"""QA screenshots of Word Gacha: PAGE 1, the spin, the capsule, PAGE 2 (picture, text), menus, after Back.
uv run --with playwright python tools/shot.py [--size 1280x800] [--out DIR] [--lesson N] [--word I]
(server: python3 -m http.server 5397 --bind 127.0.0.1 in Word-Gacha/)
"""
import argparse, pathlib
from playwright.sync_api import sync_playwright

ap = argparse.ArgumentParser()
ap.add_argument('--size', default='1280x800')
ap.add_argument('--out', default=str(pathlib.Path.home() / '.cache/agent-scratch/word-gacha/shots'))
ap.add_argument('--lesson', default='5')
ap.add_argument('--word', type=int, default=0)
ap.add_argument('--only', default='')
ap.add_argument('--ts', type=float, default=6)
a = ap.parse_args()
W, H = map(int, a.size.split('x'))
out = pathlib.Path(a.out); out.mkdir(parents=True, exist_ok=True)
URL = f'http://127.0.0.1:5397/?debug&nointro&lesson={a.lesson}&ts={a.ts}'
errs = []
with sync_playwright() as p:
    # the newest installed Chrome for Testing (the pip playwright's own build may not be downloaded); new headless + GPU
    exe = sorted(pathlib.Path.home().glob('Library/Caches/ms-playwright/chromium-*/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'))
    b = p.chromium.launch(executable_path=str(exe[-1]), headless=True,
                          args=['--headless=new', '--autoplay-policy=no-user-gesture-required', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': W, 'height': H}, device_scale_factor=1)
    pg.on('pageerror', lambda e: errs.append(f'pageerror: {e}'))
    pg.on('console', lambda m: errs.append(f'console {m.type}: {m.text}') if m.type in ('error', 'warning') else None)
    pg.goto(URL)
    pg.wait_for_function('window.WG && WG.state() === "ready"', timeout=30000)
    if a.word:
        pg.evaluate(f'WG.pickWord({a.word})')
    pg.wait_for_timeout(1200)
    tag = f'{W}x{H}'
    shot = lambda n: pg.screenshot(path=str(out / f'{tag}_{n}.png'))
    shot('1_ready')
    if a.only == 'ready':
        b.close(); print('\n'.join(errs) or 'no errors'); raise SystemExit
    if a.only == 'quick':                                   # ready + finished card only (other screen sizes)
        pg.evaluate('void WG.spin()')
        pg.wait_for_function('WG.state() === "cardIdle"', timeout=60000 * a.ts)
        pg.wait_for_timeout(300); shot('9_card')
        b.close(); print('\n'.join(errs) or 'no errors'); raise SystemExit
    pg.click('#lessonBtn'); pg.wait_for_timeout(300); shot('2_lessons')
    pg.mouse.click(W * 0.5, H * 0.95); pg.wait_for_timeout(250)
    pg.click('#wordBtn'); pg.wait_for_timeout(300); shot('3_words')
    pg.mouse.click(W * 0.5, H * 0.95); pg.wait_for_timeout(250)
    # slow motion (ts) so the slow GPU screenshots land on each step; times below are game seconds
    t0 = pg.evaluate('performance.now()')
    pg.evaluate('void WG.spin()')
    for name, at in (('4_spin', 0.6), ('5_drop', 1.45), ('6_land', 1.85), ('7_open', 2.05), ('7b_card', 2.6), ('8_picture', 3.6)):
        wait = t0 + at * a.ts * 1000 - pg.evaluate('performance.now()')
        if wait > 0: pg.wait_for_timeout(wait)
        shot(name)
    pg.wait_for_function('WG.state() === "cardIdle"', timeout=60000 * a.ts)
    pg.wait_for_timeout(400); shot('9_card')
    pg.evaluate('void WG.goBack()')
    pg.wait_for_timeout(1600 * a.ts); shot('10_back')
    b.close()
print('\n'.join(errs) or 'no errors')
