"""QA: new START → tumble → knob flow, merged Lessons | Words panel, buttons on the base.
uv run --with playwright python tools/qa_dial.py [--size 1280x800]   (server: python3 tools/serve.py 5397)"""
import argparse, math, pathlib
from playwright.sync_api import sync_playwright
ap = argparse.ArgumentParser(); ap.add_argument('--size', default='1280x800'); a = ap.parse_args(); W, H = map(int, a.size.split('x'))
out = pathlib.Path.home() / '.cache/agent-scratch/word-gacha/shots'; out.mkdir(parents=True, exist_ok=True)
with sync_playwright() as p:
    exe = sorted(pathlib.Path.home().glob('Library/Caches/ms-playwright/chromium-*/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'))
    b = p.chromium.launch(executable_path=str(exe[-1]), headless=True, args=['--headless=new', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'])
    pg = b.new_page(viewport={'width': W, 'height': H})
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    pg.goto('http://127.0.0.1:5397/?debug&nointro&lesson=5'); pg.wait_for_function('window.WG && WG.state() === "ready"', timeout=30000)
    pg.wait_for_timeout(900); tag = f'{W}x{H}'
    pg.screenshot(path=str(out / f'{tag}_d1_ready.png'))
    pg.click('#btnNav', force=True); pg.wait_for_timeout(350); pg.screenshot(path=str(out / f'{tag}_d2_nav_lessons.png'))
    pg.click('[data-tab=words]', force=True); pg.wait_for_timeout(300); pg.screenshot(path=str(out / f'{tag}_d3_nav_words.png'))
    pg.mouse.click(W * 0.45, H * 0.9); pg.wait_for_timeout(300)
    print('panel closed by outside press:', not pg.evaluate("document.querySelector('#navPanel').classList.contains('show')"), 'state', pg.evaluate('WG.state()'))
    pg.click('#startBtn', force=True); pg.wait_for_timeout(1600)
    print('after START:', pg.evaluate('WG.state()'), '(capsule visible:', pg.evaluate('WG.machine.capsule.visible'), ')')
    pg.screenshot(path=str(out / f'{tag}_d4_armed.png'))
    pg.wait_for_timeout(1500); print('still armed after 3 s:', pg.evaluate('WG.state()'))
    # turn the knob by hand: drag round its centre clockwise
    r = pg.evaluate("(() => { const s = getComputedStyle(document.querySelector('#app')); return [parseFloat(s.getPropertyValue('--kx')), parseFloat(s.getPropertyValue('--ky')), parseFloat(s.getPropertyValue('--kr'))]; })()")
    kx, ky, kr = r; R = kr * 0.9
    pg.mouse.move(kx, ky - R); pg.mouse.down()
    for i in range(1, 41):
        ang = -math.pi / 2 + i * (math.pi * 1.6 / 40)
        pg.mouse.move(kx + R * math.cos(ang), ky + R * math.sin(ang)); pg.wait_for_timeout(15)
        if i == 20: pg.screenshot(path=str(out / f'{tag}_d5_turning.png'))
    pg.mouse.up(); pg.wait_for_timeout(250)
    print('after the turn:', pg.evaluate('WG.state()'))
    pg.wait_for_timeout(1100); pg.screenshot(path=str(out / f'{tag}_d6_out.png'))
    pg.wait_for_function('WG.state() === "cardIdle"', timeout=20000); pg.wait_for_timeout(300)
    pg.screenshot(path=str(out / f'{tag}_d7_card.png'))
    pg.evaluate('void WG.goBack()'); pg.wait_for_timeout(1500)
    # tap the knob instead of dragging
    pg.click('#startBtn', force=True); pg.wait_for_timeout(800); pg.mouse.click(kx, ky); pg.wait_for_timeout(300)
    print('tap on the knob →', pg.evaluate('WG.state()'))
    print('errors:', errs or 'none'); b.close()
