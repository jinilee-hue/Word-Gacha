"""Word Gacha — lesson word list + card pictures + word voices.

  uv run --with pillow python tools/build_words.py            # fetch the sheet again, rebuild
  uv run --with pillow python tools/build_words.py --offline  # use the saved data/target_words.csv

Words = the plan's Google Sheet "FPR K L1-L10 Target Words" (user 2026-12-07: "단어 리스트는 이걸로 만들어"),
  tab gid 92743: columns Lesson, No., Target Phonics, Word, 확인. Every row is used, in the sheet's order.
  The CSV is saved to data/target_words.csv (the build's source of truth when offline).
Pictures: Constella (data/constella_pictures.json — the lemma's primary picture), else phonics-kit lessonpack.picture(word)
  → assets/words/<w>.webp 640².
  A word without a picture is kept (the sheet rules) and flagged pic:false — the card shows an empty picture frame.
Voices: lesson pack audio when the pack has the word (official), else phonics-api TTS (kit FILL_VOICE, the rule 3A)
  → assets/audio/<w>.mp3 (silence trimmed, loudness evened).
Files in assets/words|audio that no lesson uses any more are removed.
"""
import os
import csv, io, json, pathlib, subprocess, sys, urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
KIT = ROOT.parent / 'phonics-kit' / 'tools'
sys.path.insert(0, str(KIT))
import lessonpack  # noqa: E402

# the plan's sheet (CSV export link): kept out of the public repo — data/sheet_url.txt (git-ignored) or WG_SHEET_URL
_sheet_file = pathlib.Path(__file__).resolve().parent.parent / 'data' / 'sheet_url.txt'
SHEET = os.environ.get('WG_SHEET_URL') or (_sheet_file.read_text().strip() if _sheet_file.exists() else '')
CSV = ROOT / 'data' / 'target_words.csv'



def trim_alpha(im, pad=0.02):
    """cut the picture's empty (transparent) margins, keeping a 2 % edge, so it fills the card's picture box (user
    2026-12-14 "카드안에 이미지들 ... 더 키워야하는거 아냐?": a wide map sat small in a square frame)"""
    box = im.getchannel('A').point(lambda a: 255 if a > 12 else 0).getbbox()
    if not box:
        return im
    m = round(pad * max(box[2] - box[0], box[3] - box[1]))
    return im.crop((max(0, box[0] - m), max(0, box[1] - m), min(im.width, box[2] + m), min(im.height, box[3] + m)))

# words the plan's sheet lists but the game leaves out (lesson, word) — feedback round 1 ⑨ (2026-12-14): 'did' can't be shown
# as a picture, and this game only uses target-sound words whose meaning a picture shows
DROP = {(10, 'did')}


def read_sheet(offline):
    if not offline:
        CSV.write_bytes(urllib.request.urlopen(SHEET, timeout=30).read())
    rows = list(csv.DictReader(io.StringIO(CSV.read_text(encoding='utf-8-sig'))))
    lessons = {}
    for r in rows:
        w = (r.get('Word') or '').strip()
        if not w:
            continue
        n = int(r['Lesson'].split()[-1])
        name = r['Target Phonics'].strip()
        if len(name) == 3 and name[1] == ' ':           # "M m" → "Mm" (the plan's "Lesson 1: Mm")
            name = name[0] + name[2]
        if (n, w) in DROP:
            continue
        les = lessons.setdefault(n, {'n': n, 'name': name, 'words': []})
        if w not in [x['w'] for x in les['words']]:
            les['words'].append({'w': w, 'no': int(r['No.'])})
    for les in lessons.values():
        les['words'].sort(key=lambda x: x['no'])
    return [lessons[k] for k in sorted(lessons)]


CONSTELLA = ROOT / 'data' / 'constella_pictures.json'     # word → Constella asset (user 2026-12-08: card pictures = Constella)


def constella_picture(w):
    """the Constella picture for a word (data/constella_pictures.json, made with the logged-in Orca browser:
    lemma → /api/v1/authoring/batch/lemma-thumbs primary; plural forms → assets tagged word:<w>). Files are public."""
    if not CONSTELLA.exists():
        return None
    e = json.loads(CONSTELLA.read_text()).get(w)
    if not e:
        return None
    f = lessonpack.KIT / 'cache' / 'constella' / f'{w}.png'
    if not f.exists():
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_bytes(urllib.request.urlopen(e['url'], timeout=30).read())
    return str(f)


def pack_audio(w):
    for d in sorted(lessonpack.PACKS.glob('*-lesson-pack')):
        try:
            e = lessonpack.load(d)['words'].get(w)
        except Exception:
            continue
        if e and e.get('audio'):
            return e['audio']
    return None


def tts(w):
    import hashlib, time
    import papi
    d = lessonpack.KIT / 'cache' / 'fill' / 'word-gacha'
    d.mkdir(parents=True, exist_ok=True)
    f = d / f"tts_{hashlib.md5((lessonpack.FILL_VOICE + '|' + w).encode()).hexdigest()[:10]}.wav"
    if not f.exists():
        for k in range(5):
            try:
                f.write_bytes(papi.tts(w, lessonpack.FILL_VOICE)); break
            except Exception:
                if k == 4: raise
                time.sleep(2 + 2 * k)
    return str(f)


def to_mp3(src, dst):
    af = ('silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,'
          'areverse,apad=pad_dur=0.08,loudnorm=I=-16:TP=-1.5:LRA=11')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', src, '-af', af, '-ar', '24000', '-ac', '1', '-b:a', '64k', str(dst)], check=True)


def main():
    lessons = read_sheet('--offline' in sys.argv)
    from PIL import Image
    pics, auds = ROOT / 'assets' / 'words', ROOT / 'assets' / 'audio'
    used, nopic = set(), []
    for les in lessons:
        for e in les['words']:
            w = e['w']
            e['pic'] = True
            if w in used:
                e['pic'] = (pics / f'{w}.webp').exists(); continue
            used.add(w)
            p = constella_picture(w) or lessonpack.picture(w)
            out = pics / f'{w}.webp'
            if p:
                if not out.exists():
                    im = trim_alpha(Image.open(p).convert('RGBA'))
                    im.thumbnail((640, 640), Image.LANCZOS)
                    im.save(out, 'WEBP', quality=88, method=6)
            else:
                e['pic'] = False; nopic.append(f"L{les['n']} {w}")
            mp3 = auds / f'{w}.mp3'
            src = pack_audio(w)
            if not mp3.exists():
                to_mp3(src or tts(w), mp3)
            print(f"  L{les['n']} {w:10s} {'pack' if src else 'tts '}  {pathlib.Path(p).name if p else 'NO PICTURE'}")
    for d, ext in ((pics, '.webp'), (auds, '.mp3')):
        for f in d.glob('*' + ext):
            if f.stem not in used:
                f.unlink(); print('  removed', f.name)
    data = [{'n': l['n'], 'name': l['name'], 'words': [{'w': e['w'], **({} if e['pic'] else {'pic': False})} for e in l['words']]} for l in lessons]
    (ROOT / 'js' / 'words.js').write_text(
        '// generated by tools/build_words.py — the plan\'s sheet "FPR K L1-L10 Target Words" (data/target_words.csv)\n'
        'export const LESSONS = ' + json.dumps(data, ensure_ascii=False) + ';\n')
    old = ROOT / 'data' / 'target_words.json'
    if old.exists(): old.unlink()
    print('lessons:', ', '.join(f"L{l['n']} {len(l['words'])}" for l in data), '| total', sum(len(l['words']) for l in data))
    if nopic: print('no picture:', ', '.join(nopic))


if __name__ == '__main__':
    main()
