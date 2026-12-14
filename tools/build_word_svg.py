"""Card words in the FPR basic font (user 2026-12-08: "카드에 쓰는 폰트 스타일은 ... FPR 전용 서체 사용 가이드 ... 기본폰트로").

The guide (Downloads/Poly_Phonics_Font_Pack/FPR 전용 서체 사용 가이드.html) sets Report SemiBold/Bold for learning words.
Report is a commercial Typodermic font: it is installed only on licensed workers' PCs and must NOT be put into content
as a font file — web/local content gets the letters as SVG/PNG. So this script shapes each word with the OTF on this PC
(kerning on, ss01 = the tailed q, a J gets the pack's top-bar J) and writes one static SVG per word, one <path> per
letter so the card can colour and animate each letter. The OTF itself is never copied into this folder.
Each letter = <g data-ch> with its 3D side (class "x": the letter swept straight down by EXTRUDE units, one smooth shape —
stacked copies made wavy edges, user 2026-12-08 "텍스트가 우글거리는데") and its face (class "f").

  uv run --with fonttools --with uharfbuzz --with shapely python tools/build_word_svg.py [--font PATH_TO/report_bd.otf]
→ assets/word-svg/<word>.svg  (viewBox: x = advance, y = -742 (ascender) … 258 (descender), 1000 units = 1 em)
"""
import argparse
import json
import pathlib
import re

import uharfbuzz as hb
from fontTools.pens.basePen import BasePen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from shapely.affinity import translate
from shapely.geometry import Polygon
from shapely.ops import unary_union

ROOT = pathlib.Path(__file__).resolve().parent.parent
PACK = pathlib.Path.home() / 'Downloads/Poly_Phonics_Font_Pack_v1.1/Poly_Phonics_Font_Pack'   # pack v1.1 (2026-12-09; Report OTF same as v1)
DEFAULT_FONT = PACK / '05_Report_Font/report_bd.otf'
ASC, DESC = 742, 258                                    # the font's typo ascender / descender: one box for every word
EXTRUDE = 0                                             # depth of a 3D side (font units); 0 = flat letters (user 2026-12-08
                                                        # "글자에 3d 느낌 주지마") — was 75
INSET = 6                                               # the side stays this far inside the face's outline


class FlatPen(BasePen):
    """outline → polygons (curves cut into short straight pieces)"""
    def __init__(self, gs):
        super().__init__(gs); self.rings = []; self.cur = []
    def _moveTo(self, p): self.cur = [p]
    def _lineTo(self, p): self.cur.append(p)
    def _curveToOne(self, p1, p2, p3):
        p0 = self.cur[-1]
        for i in range(1, 17):
            t = i / 16; u = 1 - t
            self.cur.append((u**3 * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t**3 * p3[0],
                             u**3 * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t**3 * p3[1]))
    def _closePath(self):
        if len(self.cur) > 2: self.rings.append(self.cur)
        self.cur = []
    _endPath = _closePath


def side_path(gs, name, dx):
    """the letter swept down by EXTRUDE (Minkowski sum with a vertical segment) in SVG coordinates (y down).
    The sweep starts from the letter shrunk by INSET and INSET lower, so the dark side never reaches the face's outline:
    a side shape sharing the face's edge showed through it as a dark, broken rim (user 2026-12-08 "글자 테두리에 검은색 선
    깨지게 들어가서")."""
    pen = FlatPen(gs)
    gs[name].draw(TransformPen(pen, (1, 0, 0, -1, dx, 0)))
    shape = None
    for r in pen.rings:                                   # even-odd: holes (counters) cut out
        poly = Polygon(r).buffer(0)
        shape = poly if shape is None else shape.symmetric_difference(poly)
    if shape is None or shape.is_empty:
        return ''
    core = shape.buffer(-INSET, join_style=1)
    core = translate(core, 0, INSET)
    parts = [core, translate(core, 0, EXTRUDE - INSET)]
    for g in getattr(core, 'geoms', [core]):
        for ring in [g.exterior, *g.interiors]:
            r = list(ring.coords)
            for (ax, ay), (bx, by) in zip(r, r[1:]):
                q = Polygon([(ax, ay), (bx, by), (bx, by + EXTRUDE - INSET), (ax, ay + EXTRUDE - INSET)])
                if q.area > 0.01: parts.append(q.buffer(0))
    swept = unary_union(parts).simplify(0.3)
    out = []
    for g in getattr(swept, 'geoms', [swept]):
        for ring in [g.exterior, *g.interiors]:
            pts = list(ring.coords)[:-1]
            out.append('M' + 'L'.join(f'{x:.0f} {y:.0f}' for x, y in pts) + 'Z')
    return ''.join(out)


def words():
    s = (ROOT / 'js/words.js').read_text()
    seen, out = set(), []
    for w in re.findall(r'"w":\s*"([^"]+)"', s):
        if w not in seen:
            seen.add(w); out.append(w)
    return out


def fmt(v):
    return str(int(round(v)))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--font', default=str(DEFAULT_FONT))
    a = ap.parse_args()
    font_path = pathlib.Path(a.font)
    if not font_path.exists():
        raise SystemExit(f'Report OTF not found: {font_path} (install the FPR font pack on a licensed PC)')
    blob = hb.Blob.from_file_path(str(font_path))
    face = hb.Face(blob)
    hbfont = hb.Font(face)
    tt = TTFont(str(font_path))
    gs = tt.getGlyphSet()
    order = tt.getGlyphOrder()
    out_dir = ROOT / 'assets/word-svg'
    out_dir.mkdir(parents=True, exist_ok=True)
    for old in out_dir.glob('*.svg'):
        old.unlink()
    index = {}
    for w in words():
        buf = hb.Buffer()
        buf.add_str(w)
        buf.guess_segment_properties()
        hb.shape(hbfont, buf, {'kern': True, 'liga': False, 'ss01': True})
        x = 0
        paths = []
        for info, pos in zip(buf.glyph_infos, buf.glyph_positions):
            name = order[info.codepoint]
            if name == 'J':
                name = 'J.1' if 'J.1' in gs else name          # top-bar J (the guide's rule)
            pen = SVGPathPen(gs, ntos=fmt)
            gs[name].draw(TransformPen(pen, (1, 0, 0, -1, x + pos.x_offset, -pos.y_offset)))
            d = pen.getCommands()
            ch = w[info.cluster] if info.cluster < len(w) else ''
            if d:
                paths.append((ch, side_path(gs, name, x + pos.x_offset) if EXTRUDE else '', d))
            x += pos.x_advance
        pad = 40
        body = '\n'.join(f'<g data-ch="{ch}">' + (f'<path class="x" fill-rule="evenodd" d="{xd}"/>' if xd else '') + f'<path class="f" d="{d}"/></g>'
                         for ch, xd, d in paths)
        svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{-pad} {-ASC} {x + 2 * pad} {ASC + DESC + EXTRUDE}" '
               f'data-word="{w}" data-font="Report Bold">\n{body}\n</svg>\n')
        (out_dir / f'{w}.svg').write_text(svg)
        index[w] = round(x)
    (out_dir / 'index.json').write_text(json.dumps(index, separators=(',', ':')))
    total = sum(p.stat().st_size for p in out_dir.glob('*.svg'))
    print(f'{len(index)} words → {out_dir.relative_to(ROOT)} ({total // 1024} KB)')


if __name__ == '__main__':
    main()
