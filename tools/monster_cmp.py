"""3D monster vs the reference, side by side: thumbs (video front), cheer (game render, arms up), idle (intro render, sitting).
uv run --with playwright --with pillow python tools/monster_cmp.py [tag]   (server: python3 tools/serve.py 5397)"""
import pathlib, sys
from playwright.sync_api import sync_playwright
from PIL import Image
REF = pathlib.Path.home() / '.cache/agent-scratch/word-gacha/mon3d'
tag = sys.argv[1] if len(sys.argv) > 1 else 'cmp'
pairs = [('thumbs', 'ref_thumbs.png', 2.0, 0.05), ('cheer', 'big_stand.png', 2.2, 0.32), ('idle', 'big_sit.png', 0.6, 0.3), ('clap', 'ref_clap.png', 0.45, 0.3)]
with sync_playwright() as p:
    exe = sorted(pathlib.Path.home().glob('Library/Caches/ms-playwright/chromium-*/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'))
    b = p.chromium.launch(executable_path=str(exe[-1]), headless=True, args=['--headless=new', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': 600, 'height': 600}); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    tiles = []
    for pose, ref, t, yaw in pairs:
        pg.goto(f'http://127.0.0.1:5397/dev/monster.html?pose={pose}&t={t}&yaw={yaw}'); pg.wait_for_function('window.READY', timeout=30000)
        shot = REF / f'{tag}_{pose}.png'; pg.screenshot(path=str(shot))
        a = Image.open(shot).convert('RGB').resize((600, 600)); r = Image.open(REF / ref).convert('RGB'); r.thumbnail((600, 600))
        row = Image.new('RGB', (1200, 600), 'white'); row.paste(a, (0, 0)); row.paste(r, (600 + (600 - r.width) // 2, (600 - r.height) // 2)); tiles.append(row)
    sheet = Image.new('RGB', (1200, 600 * len(tiles)), 'white')
    for i, t in enumerate(tiles): sheet.paste(t, (0, 600 * i))
    sheet.thumbnail((1000, 1600)); sheet.save(REF / f'{tag}.jpg', quality=85)
    print('errors:', errs or 'none', '→', REF / f'{tag}.jpg'); b.close()
