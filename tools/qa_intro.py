"""QA: the intro — ▶ gate → the monster's lines with the hand playing one round → START at the end; SKIP; music on/off.
uv run --with playwright python tools/qa_intro.py   (server: python3 tools/serve.py 5397)"""
import pathlib, time
from playwright.sync_api import sync_playwright
out = pathlib.Path.home() / '.cache/agent-scratch/word-gacha/shots'; out.mkdir(parents=True, exist_ok=True)
with sync_playwright() as p:
    exe = sorted(pathlib.Path.home().glob('Library/Caches/ms-playwright/chromium-*/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'))
    b = p.chromium.launch(executable_path=str(exe[-1]), headless=True, args=['--headless=new', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'])
    pg = b.new_page(viewport={'width': 1280, 'height': 800}); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    pg.goto('http://127.0.0.1:5397/?debug&lesson=3'); pg.wait_for_function('window.WG && WG.state() === "gate"', timeout=30000)
    pg.wait_for_timeout(800); pg.screenshot(path=str(out / 'i0_gate.png'))
    pg.click('#gate', force=True); t0 = time.time()
    seen, shots = [], 0
    while time.time() - t0 < 60:
        st = pg.evaluate('WG.state()')
        if not seen or seen[-1][1] != st: seen.append((round(time.time() - t0, 1), st))
        if shots < 8 and time.time() - t0 > shots * 3.2:
            pg.screenshot(path=str(out / f'i{shots + 1}.png')); shots += 1
        if st == 'ready' and len(seen) > 3: break
        pg.wait_for_timeout(250)
    pg.wait_for_timeout(2500); pg.screenshot(path=str(out / 'i9_end.png'))
    print('states:', seen)
    print('end: START visible', pg.evaluate("!document.querySelector('#startBtn').classList.contains('hide')"), '| skip hidden', pg.evaluate("document.querySelector('#skipBtn').classList.contains('hide')"), '| word', pg.evaluate("document.querySelector('#wordList') ? 0 : 0"))
    # skip
    pg.goto('http://127.0.0.1:5397/?debug&lesson=3'); pg.wait_for_function('WG.state() === "gate"', timeout=30000)
    pg.click('#gate', force=True); pg.wait_for_timeout(2500); pg.click('#skipBtn', force=True); pg.wait_for_timeout(600)
    print('after SKIP:', pg.evaluate('WG.state()'), 'START visible', pg.evaluate("!document.querySelector('#startBtn').classList.contains('hide')"))
    print('errors:', errs or 'none'); b.close()
