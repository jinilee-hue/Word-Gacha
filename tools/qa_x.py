"""QA the X button: card up → X → the machine (armed, next word); machine → X → the intro (ends on START); intro → X ignored.
uv run --with playwright python tools/qa_x.py   (server: python3 tools/serve.py 5397)"""
import pathlib
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    exe = sorted(pathlib.Path.home().glob('Library/Caches/ms-playwright/chromium-*/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'))
    b = p.chromium.launch(executable_path=str(exe[-1]), headless=True, args=['--headless=new', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': 1280, 'height': 800}); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://127.0.0.1:5397/?debug&nointro&lesson=2'); pg.wait_for_function('window.WG && WG.state() === "ready"', timeout=30000)
    w0 = pg.evaluate("document.querySelector('#navList') && 0")
    pg.click('#startBtn', force=True); pg.wait_for_timeout(500); pg.evaluate('void WG.spin()')
    pg.wait_for_function('WG.state() === "cardIdle"', timeout=30000)
    print('Back button under the card visible:', not pg.evaluate("document.querySelector('#backBtn').classList.contains('hide')"))
    pg.click('#exitBtn', force=True); pg.wait_for_function('WG.state() === "armed"', timeout=10000)
    print('card → X →', pg.evaluate('WG.state()'), '| card on', pg.evaluate("document.querySelector('#card').classList.contains('on')"))
    pg.wait_for_timeout(500); pg.click('#exitBtn', force=True); pg.wait_for_timeout(600)
    print('machine → X →', pg.evaluate('WG.state()'), '| SKIP visible', not pg.evaluate("document.querySelector('#skipBtn').classList.contains('hide')"))
    pg.click('#exitBtn', force=True); pg.wait_for_timeout(400)
    print('X during the intro →', pg.evaluate('WG.state()'))
    pg.wait_for_function('WG.state() === "ready"', timeout=60000)
    print('intro ended on START:', not pg.evaluate("document.querySelector('#startBtn').classList.contains('hide')"))
    print('errors:', errs or 'none'); b.close()
