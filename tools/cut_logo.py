# Word Gacha logo cut from the user's render (Word Gacha_intro.png): isnet matte → hard core → cut the balls under
# "Gacha" (first steel-blue outline run from below) → drop the glass streak between the words → fill letter holes →
# smooth the contour → 1 px anti-alias → edge colours pulled from inside (no background halo).
from PIL import Image
import numpy as np
from scipy import ndimage as ndi
src8 = np.array(Image.open('logo_in.png').convert('RGB'))
src = src8.astype(np.float32) / 255
a = np.array(Image.open('mat_isnet-general-use.png'))[..., 3] / 255.0
H, W = a.shape
r, g, b = src[..., 0], src[..., 1], src[..., 2]
mx, mn = src.max(-1), src.min(-1)
v, s = mx, np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0)
d = np.maximum(mx - mn, 1e-6)
hue = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
core = a > 0.9
# 1) balls under "Gacha"
ob = (hue >= 195) & (hue <= 240) & (s >= 0.08) & (s <= 0.45) & (v >= 0.45) & (v <= 0.88)
edge = np.full(W, 380.0)
for x in range(W):
    for y in range(H - 1, 380, -1):
        if ob[y - 3:y + 1, x].sum() >= 3:
            edge[x] = y; break
edge = ndi.uniform_filter1d(ndi.median_filter(edge, size=9), size=5)
core &= np.arange(H)[:, None] <= edge[None, :] + 1
# 2) the glass streak between the words: only the light-blue outline may live in this band
blue = (hue >= 185) & (hue <= 235) & (s >= 0.12)
band = np.zeros_like(core); band[252:292, 222:345] = True
core &= ~(band & ~blue)
# 3) keep the logo blobs, fill holes inside letters (the 'h' top, tiny counters keep the render's own pixels)
yy, xx = np.mgrid[:7, :7]; disk = (yy - 3) ** 2 + (xx - 3) ** 2 <= 9
core = ndi.binary_opening(core, structure=disk)
lab, n = ndi.label(core)
sizes = ndi.sum(core, lab, range(1, n + 1))
keep = np.isin(lab, [i + 1 for i, sz in enumerate(sizes) if sz > 4000])
def fill_small(mask, max_area):
    holes = ndi.binary_fill_holes(mask) & ~mask
    hl, hn = ndi.label(holes)
    hs = ndi.sum(holes, hl, range(1, hn + 1))
    return mask | np.isin(hl, [i + 1 for i, sz in enumerate(hs) if sz < max_area])
keep = fill_small(keep, 3000)
# 4) smooth contour (the letters are round blobs)
m = ndi.gaussian_filter(keep.astype(np.float32), 2.2) > 0.5
m = fill_small(m, 3000)
alpha = np.clip(ndi.gaussian_filter(m.astype(np.float32), 0.7) * 1.15 - 0.075, 0, 1)
# 5) colours on the outer 3 px come from the nearest pixel 4 px inside (kills the yellow / glass fringe)
inner = ndi.binary_erosion(m, iterations=4)
_, (iy, ix) = ndi.distance_transform_edt(~inner, return_indices=True)
rgb = src8.copy()
ring = (alpha > 0) & ~inner
rgb[ring] = src8[iy[ring], ix[ring]]
out = np.dstack([rgb, (alpha * 255).astype(np.uint8)])
img = Image.fromarray(out, 'RGBA'); bb = img.getbbox(); img = img.crop(bb)
print('bbox', bb, img.size)
img.save('logo_clean.png')
for name, col in (('dark', (40, 40, 60, 255)), ('yellow', (244, 197, 44, 255))):
    bgi = Image.new('RGBA', img.size, col); bgi.alpha_composite(img); bgi.convert('RGB').save(f'clean_{name}.png')
