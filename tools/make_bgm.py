"""Original background music for Word Gacha — "candy-shop ska", F major, 156 BPM, 16 bars ≈ 24.6 s (2026-12-08).

User: "배경음악 신나는 것도 넣어주고". Rule (phonics games, user 2026-11-22): every game's loop must differ by ear and
all are upbeat. Taken: Magic Block (off-beat ukulele + oom-pah, C 128), Match (bubble pop, E♭ 128), Eye-Catch (quiz-show
swing, B♭ 144), Toy-Catch (8-bit arcade, E 150), Croco (jungle groove D 126 / chase Am 150), Puzzle (disco funk A 120),
Run (pop-rock G 140 / dance-pop A♭ 132). This one: ska — skanking off-beat chops (piano + muted guitar), a two-note
brass section answering a bright brass lead, a bouncy walking bass, kick 1·3, snare 2·4 with a rim on the "and"s,
glock sparkles on the capsule-ish hits. Chords: F B♭ C F | Gm C F Dm | B♭ C Am Dm | Gm C F F
(I IV V I | ii V I vi | IV V iii vi | ii V I I — none of the I–vi–IV–V / I–V–vi–IV templates).
Instruments, mixer and mastering: phonics-kit tools/bgm_engine.py. -15.0 LUFS like the other loops.
→ assets/audio/bgm.mp3 (js/audio.js loops it).

Run (from Word-Gacha): /Users/jini/.local/bin/uv run --with numpy --with scipy --with pyloudnorm python tools/make_bgm.py
"""
import pathlib, sys
sys.path.insert(0, str(pathlib.Path.home() / 'Documents/Jini/2026/Phonics/phonics-kit/tools'))
import bgm_engine as E
np = E.np
ROOT = pathlib.Path(__file__).resolve().parent.parent

CHORDS = ['F', 'Bb', 'C', 'F', 'Gm', 'C', 'F', 'Dm',
          'Bb', 'C', 'Am', 'Dm', 'Gm', 'C7', 'F', 'F']
TONES = {'F': ['F', 'A', 'C'], 'Bb': ['Bb', 'D', 'F'], 'C': ['C', 'E', 'G'], 'C7': ['C', 'E', 'G', 'Bb'], 'Gm': ['G', 'Bb', 'D'],
         'Dm': ['D', 'F', 'A'], 'Am': ['A', 'C', 'E']}
ROOTS = {'F': 'F1', 'Bb': 'Bb1', 'C': 'C2', 'C7': 'C2', 'Gm': 'G1', 'Dm': 'D2', 'Am': 'A1'}
# the tune: short bouncy phrases with rests (ska horns leave room), call in bars 1-2, answer in 3-4 …
MEL = [
    [('C5', 0, .5), ('F5', .5, .5), ('A5', 1, 1), ('G5', 2.5, .5), ('F5', 3, 1)],
    [('D5', 0, .5), ('F5', .5, .5), ('Bb5', 1, 1), ('A5', 2.5, .5), ('F5', 3, .5)],
    [('E5', 0, .5), ('G5', .5, .5), ('C6', 1, .5), ('Bb5', 1.5, .5), ('G5', 2, 1), ('E5', 3.5, .5)],
    [('F5', 0, 1.5), ('C5', 2, .5), ('F5', 2.5, .5), ('A5', 3, 1)],
    [('Bb5', 0, .5), ('A5', .5, .5), ('G5', 1, 1), ('D5', 2.5, .5), ('G5', 3, .5)],
    [('E5', 0, .5), ('G5', .5, .5), ('Bb5', 1, .5), ('C6', 1.5, 1), ('Bb5', 3, .5), ('G5', 3.5, .5)],
    [('A5', 0, 1), ('F5', 1, .5), ('C5', 1.5, .5), ('F5', 2, .5), ('A5', 2.5, .5), ('C6', 3, 1)],
    [('D6', 0, .5), ('C6', .5, .5), ('A5', 1, 1), ('F5', 2.5, .5), ('D5', 3, 1)],
    [('D5', 0, .5), ('F5', .5, .5), ('Bb5', 1, .5), ('D6', 1.5, 1), ('C6', 3, .5), ('Bb5', 3.5, .5)],
    [('C6', 0, .5), ('G5', .5, .5), ('E5', 1, 1), ('G5', 2.5, .5), ('C6', 3, 1)],
    [('A5', 0, .5), ('E5', .5, .5), ('C5', 1, .5), ('E5', 1.5, .5), ('A5', 2, 1), ('G5', 3.5, .5)],
    [('F5', 0, .5), ('A5', .5, .5), ('D6', 1, 1), ('C6', 2.5, .5), ('A5', 3, 1)],
    [('G5', 0, .5), ('Bb5', .5, .5), ('D6', 1, 1), ('Bb5', 2.5, .5), ('G5', 3, .5)],
    [('E5', 0, .5), ('G5', .5, .5), ('Bb5', 1, .5), ('G5', 1.5, .5), ('C6', 2, 1), ('Bb5', 3.5, .5)],
    [('A5', 0, .5), ('C6', .5, .5), ('F6', 1, 1.5), ('E6', 2.5, .5), ('C6', 3, 1)],
    [('A5', 0, .5), ('G5', .5, .5), ('F5', 1, 2)],
]


def voicing(tones, lo='A3'):
    out = []
    for n in tones[:4]:
        m = E.midi(n + '3')
        while m < E.midi(lo):
            m += 12
        out.append(m)
    return sorted(out)


def render():
    mx = E.Mix(bpm=156, bars=16, seed_n=156)
    for bar in range(16):
        ch, nxt = CHORDS[bar], CHORDS[(bar + 1) % 16]
        r = E.midi(ROOTS[ch]) + 12
        fill = bar in (7, 15)
        # lead: bright brass, glock on top in the second half
        for note, b, ln in MEL[bar]:
            f = E.hz(note)
            mx.add(E.brass(f, mx.dur(b, ln) * .85, bright=1.1), mx.at(bar, b), pan=-.08, gain=.12, send=.2)
            if bar >= 8:
                mx.add(E.glock(E.hz(note, 12), .3), mx.at(bar, b), pan=.3, gain=.045, send=.3)
        # skank: off-beat chops — piano + muted guitar scratch on every "and"
        for k in range(4):
            v = voicing(TONES[ch])
            for m in v:
                mx.add(E.piano(E.hz(m), mx.dur(k + .5, .2)), mx.at(bar, k + .5), pan=.25, gain=.055, send=.12)
            mx.add(E.scratch([E.hz(m) for m in v], .07, True), mx.at(bar, k + .5), pan=-.3, gain=.05)
        # brass section answers on beat 4 "and" of odd bars
        if bar % 2 == 1:
            for m in voicing(TONES[ch], 'C4')[:2]:
                mx.add(E.brass(E.hz(m), mx.dur(3.5, .4), bright=.8), mx.at(bar, 3.5), pan=.15, gain=.05, send=.2)
        # walking bass: root, 5th, octave, approach to the next root
        nr = E.midi(ROOTS[nxt]) + 12
        walk = [r, r + 7, r + 12, nr - 1 if nr > r else nr + 1]
        for k, m in enumerate(walk):
            mx.add(E.bass(E.hz(m), mx.dur(k, .9) * .85, body=.55), mx.at(bar, k), gain=.21)
        # drums
        for b in (0, 2):
            mx.add(E.kick(), mx.at(bar, b), gain=.3)
        for b in ((1, 3) if not fill else (1,)):
            mx.add(E.snare(), mx.at(bar, b), pan=.05, gain=.12, send=.15)
        if fill:
            for i, b in enumerate((3, 3.25, 3.5, 3.75)):
                mx.add(E.snare(), mx.at(bar, b), pan=.05, gain=.07 + .025 * i, send=.15)
        for k in range(4):
            mx.add(E.hat(), mx.at(bar, k), pan=.3, gain=.03)
            mx.add(E.rim(), mx.at(bar, k + .5), pan=-.2, gain=.035)
        if bar in (0, 8):
            mx.add(E.crash(), mx.at(bar, 0), pan=.2, gain=.045, send=.1)
    st = mx.render(lufs=-15.0, room=.2, wet=.35)
    E.write(st, mx, ROOT / 'assets' / 'audio' / 'bgm.mp3')


render()
