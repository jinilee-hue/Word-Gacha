// Word Gacha — sound: word voices (assets/audio/<word>.mp3, decoded once) and synthesized effects
// (knob ratchet, ball rattle, drop & roll, capsule pop, sparkle chime, card whoosh, button tick, fanfare).
const AC = window.AudioContext || window.webkitAudioContext;
let ctx = null, master = null, sfxBus = null, voiceBus = null, bgmBus = null, analyser = null, abuf = null;
const buffers = new Map();
let current = null, talking = 0;
const BGM_LEVEL = 0.32, BGM_DUCK = 0.12;                     // music under the words and the monster's lines

function ensure() {
  if (!ctx) {
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
    sfxBus = ctx.createGain(); sfxBus.gain.value = 0.55; sfxBus.connect(master);
    voiceBus = ctx.createGain(); voiceBus.gain.value = 1.0; voiceBus.connect(master);
    analyser = ctx.createAnalyser(); analyser.fftSize = 512; voiceBus.connect(analyser); abuf = new Float32Array(analyser.fftSize);
    bgmBus = ctx.createGain(); bgmBus.gain.value = 0; bgmBus.connect(master);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
export function unlock() { ensure(); }

// bytes are fetched ahead (no AudioContext before a tap — autoplay rule); decoded on first play
// a key is a word ("map" → assets/audio/map.mp3) or a path ending in .mp3
const bytes = new Map();
const urlOf = (k) => (k.endsWith('.mp3') ? k : `assets/audio/${encodeURIComponent(k)}.mp3`);
function fetchBytes(k) {
  if (!bytes.has(k)) {
    const p = fetch(urlOf(k)).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); });
    bytes.set(k, p);
    p.catch(() => bytes.delete(k));
  }
  return bytes.get(k);
}
async function load(k) {
  if (buffers.has(k)) return buffers.get(k);
  const p = fetchBytes(k).then((ab) => ensure().decodeAudioData(ab.slice(0)));
  buffers.set(k, p);
  p.catch(() => buffers.delete(k));
  return p;
}
export function preload(keys) { for (const k of keys) fetchBytes(k).catch(() => {}); }

function duck(on) {
  if (!bgmBus || bgmOff) return;
  const t = ctx.currentTime, v = bgmOn ? (on ? BGM_DUCK : BGM_LEVEL) : 0;
  bgmBus.gain.cancelScheduledValues(t); bgmBus.gain.setTargetAtTime(v, t, on ? 0.06 : 0.35);
}
export function stopVoice() {
  if (current) { try { current.stop(); } catch (e) { /* already stopped */ } current = null; }
  lip = null;
}
// play a word (or a line .mp3) once; resolves when it ends (safety timer = clip length + 0.8 s); music ducks meanwhile
export async function say(k, onTalk) {
  ensure();
  stopVoice();
  let buf;
  try { buf = await load(k); } catch (e) { return; }
  if (ctx.state !== 'running') return new Promise((res) => setTimeout(res, buf.duration * 1000));   // silent: keep the timing only
  return new Promise((res) => {
    const s = ctx.createBufferSource();
    s.buffer = buf; s.connect(voiceBus);
    let done = false;
    const end = () => { if (!done) { done = true; if (current === s) { current = null; lip = null; } talking--; if (!talking) duck(false); onTalk?.(false); res(); } };
    s.onended = end;
    talking++; duck(true); onTalk?.(true);
    const t0 = ctx.currentTime;
    s.start(t0);
    current = s;
    lip = { track: trackOf(buf), t0 };
    setTimeout(end, buf.duration * 1000 + 800);
  });
}

// background loop (tools/make_bgm.py): starts after the first tap, the speaker button turns it on / off
let bgmSrc = null, bgmOn = false, bgmOff = false;
export async function bgm(on) {
  ensure();
  bgmOn = on;
  if (on && !bgmSrc) {
    try {
      const buf = await load('assets/audio/bgm.mp3');
      if (!bgmOn || bgmSrc) return;
      bgmSrc = ctx.createBufferSource(); bgmSrc.buffer = buf; bgmSrc.loop = true; bgmSrc.connect(bgmBus); bgmSrc.start();
    } catch (e) { return; }
  }
  const t = ctx.currentTime;
  bgmBus.gain.cancelScheduledValues(t); bgmBus.gain.setTargetAtTime(on ? (talking ? BGM_DUCK : BGM_LEVEL) : 0, t, 0.3);
}
export const bgmIsOn = () => bgmOn;

// ── lip sync (user 2026-12-08 "tts와 캐릭터 입 아직 싱크 안맞아") ──
// The live analyser hears the sound BEFORE the speakers play it (output latency: ~20 ms on the built-in speakers, 150–250 ms
// on Bluetooth) and the mouth's smoothing added ~70 ms more, so the mouth drifted off the voice. Now each line is analysed
// once (10 ms frames: loudness + brightness) and the mouth reads the frame that is being HEARD right now, a little early
// (a mouth that opens just before the sound reads as in sync; one that opens after it looks dubbed).
let lip = null;
const LEAD = 0.035;                                          // s: the mouth leads what is heard by ~20 ms after its own easing
const tracks = new WeakMap();
function trackOf(buf) {
  let t = tracks.get(buf);
  if (t) return t;
  const d = buf.getChannelData(0), sr = buf.sampleRate, hop = Math.round(sr / 100), win = hop * 3, n = Math.ceil(d.length / hop);
  const rms = new Float32Array(n), hf = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = Math.max(1, Math.round(i * hop + hop / 2 - win / 2)), b = Math.min(d.length, a + win);
    let e = 0, df = 0;
    for (let j = a; j < b; j++) { e += d[j] * d[j]; const q = d[j] - d[j - 1]; df += q * q; }
    rms[i] = Math.sqrt(e / Math.max(1, b - a));
    hf[i] = e > 1e-7 ? Math.log(df / e) : 0;                  // ~ spectral centroid: high = bright (i, e, s), low = dark (o, u)
  }
  const pct = (arr, p) => { const s = Array.from(arr).sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))] ?? 0; };
  const top = pct(rms, 0.95) || 1;
  const voiced = hf.filter((_, i) => rms[i] > top * 0.25);
  const med = pct(voiced, 0.5), spread = Math.max(0.05, (pct(voiced, 0.75) - pct(voiced, 0.25)) / 2);
  const lv = new Float32Array(n), level = new Float32Array(n), shape = new Float32Array(n);
  for (let i = 0; i < n; i++) lv[i] = Math.min(1, rms[i] / top);
  // syllables (user 2026-12-08 "tts와 캐릭터 입 아직 싱크 안맞아"): the TTS keeps its loudness up between syllables, so loudness
  // alone held the mouth near fully open (it read as flapping, not talking). Where the frame sits between the nearby dip
  // (±50 ms) and the syllable's peak (±100 ms) scales the opening: wide on each vowel, small on the consonants between,
  // shut in pauses → ~5–6 openings a second, about the speech's syllable rate.
  const around = (i, r, f, s0) => { let v = s0; for (let j = Math.max(0, i - r); j <= Math.min(n - 1, i + r); j++) v = f(v, lv[j]); return v; };
  for (let i = 0; i < n; i++) {
    const hi = around(i, 10, Math.max, 0), lo = around(i, 5, Math.min, 1);
    const rel = Math.max(0, Math.min(1, (lv[i] - lo) / (hi - lo + 0.08)));
    level[i] = lv[i] < 0.06 ? 0 : Math.min(1, lv[i] * 1.2) ** 1.2 * (0.4 + 0.6 * rel);
    shape[i] = rms[i] > top * 0.2 ? Math.max(-1, Math.min(1, (hf[i] - med) / spread * 0.5)) : 0;
  }
  t = { level, shape, n };
  tracks.set(buf, t);
  return t;
}
// the context time the listener is hearing now (the browser knows the speaker's latency)
function heardNow() {
  const ts = ctx.getOutputTimestamp?.();
  if (ts && ts.contextTime > 0 && ts.performanceTime > 0) return ts.contextTime + (performance.now() - ts.performanceTime) / 1000;
  return ctx.currentTime - (ctx.outputLatency || 0) - (ctx.baseLatency || 0);
}
function lipAt(key) {
  const f = (heardNow() - lip.t0 + LEAD) * 100, i = Math.floor(f), k = f - i, arr = lip.track[key];
  if (i < 0) return 0;
  if (i >= lip.track.n - 1) return i === lip.track.n - 1 ? arr[i] : 0;
  return arr[i] + (arr[i + 1] - arr[i]) * k;
}
export const lipInfo = () => (ctx ? { out: ctx.outputLatency || 0, base: ctx.baseLatency || 0, heard: lip ? heardNow() - lip.t0 : null } : null);

let fbuf = null;
// the voice's shape right now, -1 (round: energy low, "o/u") … +1 (wide: bright / hissy, "i/s/t"); 0 when quiet
export function voiceShape() {
  if (lip) return lipAt('shape');
  if (!analyser) return 0;
  if (!fbuf) fbuf = new Uint8Array(analyser.frequencyBinCount);
  analyser.getByteFrequencyData(fbuf);
  const hz = ctx.sampleRate / analyser.fftSize, band = (a, b) => { let e = 0; for (let i = Math.round(a / hz); i <= Math.round(b / hz); i++) e += fbuf[i] * fbuf[i]; return e; };
  const low = band(250, 900), mid = band(900, 2400), high = band(2400, 7000), tot = low + mid + high;
  if (tot < 2e4) return 0;
  return Math.max(-1, Math.min(1, ((high + 0.5 * mid) - 1.3 * low) / tot * 1.6));
}
export function voiceLevel() {
  if (lip) return lipAt('level');
  if (!analyser) return 0;
  analyser.getFloatTimeDomainData(abuf);
  let e = 0; for (let i = 0; i < abuf.length; i++) e += abuf[i] * abuf[i];
  const rms = Math.sqrt(e / abuf.length);
  return Math.max(0, Math.min(1, (rms - 0.015) / 0.13));
}

// ── synth helpers ──
function env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
function tone(type, f0, f1, t, dur, vol = 0.3, dest = sfxBus) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  env(g, t, 0.005, vol, dur);
  o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.05);
}
let noiseBuf = null;
function noise(t, dur, freq, q, vol, type = 'bandpass') {
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const s = ctx.createBufferSource(); s.buffer = noiseBuf;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain(); env(g, t, 0.003, vol, dur);
  s.connect(f); f.connect(g); g.connect(sfxBus);
  s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
}

export const sfx = {
  click() { ensure(); const t = ctx.currentTime; noise(t, 0.03, 2600, 6, 0.45); tone('square', 190, 130, t, 0.02, 0.05); },
  tick() { ensure(); const t = ctx.currentTime; tone('sine', 900, 600, t, 0.08, 0.25); },
  tap() { ensure(); const t = ctx.currentTime; tone('sine', 520, 980, t, 0.09, 0.3); tone('triangle', 1300, 1300, t + 0.02, 0.06, 0.08); },
  ratchet(dur = 1.0) {
    ensure(); const t0 = ctx.currentTime;
    for (let i = 0; i < 11; i++) { const t = t0 + (i / 11) * dur * (0.7 + 0.3 * i / 11); noise(t, 0.035, 2400, 6, 0.5); tone('square', 180, 120, t, 0.02, 0.05); }
  },
  rattle(dur = 1.6) {
    ensure(); const t0 = ctx.currentTime;
    for (let i = 0; i < 34; i++) { const t = t0 + Math.random() * dur; noise(t, 0.03 + Math.random() * 0.03, 1800 + Math.random() * 2600, 8, 0.15 + Math.random() * 0.2); }
  },
  drop() {
    ensure(); const t = ctx.currentTime;
    tone('sine', 220, 90, t, 0.18, 0.5);
    noise(t, 0.08, 900, 2, 0.25);
    [0.5, 0.7].forEach((d, i) => { tone('sine', 300 - i * 30, 140, t + d, 0.1, 0.35 / (i + 1)); noise(t + d, 0.04, 1200, 3, 0.12 / (i + 1)); });
  },
  wobble() { ensure(); const t = ctx.currentTime; for (let i = 0; i < 3; i++) tone('sine', 420, 380, t + i * 0.12, 0.08, 0.12); },
  pop() {
    ensure(); const t = ctx.currentTime;
    tone('sine', 180, 1100, t, 0.12, 0.45); noise(t, 0.12, 3000, 1, 0.3, 'highpass');
    const notes = [1047, 1319, 1568, 2093, 2637];
    notes.forEach((f, i) => { tone('sine', f, f, t + 0.08 + i * 0.07, 0.6, 0.12); tone('triangle', f * 2, f * 2, t + 0.08 + i * 0.07, 0.25, 0.03); });
  },
  whoosh() {
    ensure(); const t = ctx.currentTime;
    const s = ctx.createBufferSource(); if (!noiseBuf) noise(t, 0.01, 100, 1, 0.0001);
    s.buffer = noiseBuf; const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.2;
    f.frequency.setValueAtTime(400, t); f.frequency.exponentialRampToValueAtTime(2600, t + 0.45);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35, t + 0.18); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
    s.connect(f); f.connect(g); g.connect(sfxBus); s.start(t); s.stop(t + 0.6);
  },
  shine() { ensure(); const t = ctx.currentTime; [1568, 2093, 2637, 3136].forEach((f, i) => tone('sine', f, f, t + i * 0.05, 0.4, 0.07)); },
  fanfare() {
    ensure(); const t = ctx.currentTime;
    [[523, 0], [659, 0.12], [784, 0.24], [1047, 0.38], [784, 0.56], [1047, 0.68]].forEach(([f, d]) => { tone('triangle', f, f, t + d, d > 0.5 ? 0.6 : 0.16, 0.22); tone('sine', f * 2, f * 2, t + d, 0.2, 0.05); });
  },
};

// effects scheduled before the first touch would wait on a frozen clock and all play together when sound is allowed
// (user 2026-12-08: a tap during the intro → "음성이 깨지면서 여러소리들이 섞이는") → skip them until the context is running
for (const k of Object.keys(sfx)) {
  const f = sfx[k];
  sfx[k] = (...args) => { ensure(); if (ctx.state !== 'running') return; return f(...args); };
}
