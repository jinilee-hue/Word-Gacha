// Word Gacha — Phonics Meaning First (plan: Downloads/Meaning First_상세기획.pptx; look & motion: Word Gacha_intro.png,
// Word Gacha_game.png, Word Gacha_intro._mov.mp4).
// PAGE 1 gacha machine: START (centre) turns the knob → one capsule rolls out → it pops open → PAGE 2 word card:
// picture first + the word once (picture pulse) → the word text + the word once (text pulse) → tap the card to hear it
// again; Back → the machine with the next word. ◀ ▶ beside the machine = previous / next word.
// Top bar: Lessons (current lesson and the 4 before it; ?lesson=N sets the current lesson, default 5) · Words (n / N) · X.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildStage, STAGE_Y, ROOM_3D } from './stage.js';
import { buildMachine, BALL_COLS } from './machine.js';
import { buildMonster } from './monster.js';
import { buildFx, buildConfetti } from './fx.js';
import * as A from './audio.js';
import { LESSONS } from './words.js';
import { POINTS } from './word-points.js';

const $ = (s) => document.querySelector(s);
const { min, max, sin, PI } = Math;
const clamp = (v, a, b) => max(a, min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => 1 - Math.pow(1 - t, 3);
const easeIO = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const qs = new URLSearchParams(location.search);
const TS = clamp(parseFloat(qs.get('ts')) || 1, 1, 20);          // QA only: slow motion (screenshots are slow)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms * TS));
const app = $('#app');

const CUR = clamp(parseInt(qs.get('lesson'), 10) || 5, 1, LESSONS.length);   // the class's current lesson
const DEBUG = qs.has('debug');

// ── renderer / scene ─────────────────────────────────────────────────────────────────────────────────────
const renderer = new THREE.WebGLRenderer({ canvas: $('#gl'), antialias: true, alpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: DEBUG });
renderer.setPixelRatio(min(2, window.devicePixelRatio || 1));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 0.96;
if ('transmissionResolutionScale' in renderer) renderer.transmissionResolutionScale = 1;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.background = ROOM_3D ? new THREE.Color('#c98cf2') : null;   // the background picture shows through (css #app)
renderer.setClearColor(0x000000, 0);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.7;
const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 120);

let stage, machine, monster, fx, confetti;
const MACHINE_AT = new THREE.Vector3(0, STAGE_Y, -0.3);
const MONSTER = false;                            // feedback ⑥ (2026-12-14): no monster on screen
const MON = { home: new THREE.Vector3(-2.2, STAGE_Y, 0.45), card: new THREE.Vector3(-2.25, STAGE_Y, 1.0), scale: 0.72 };   // further back = higher on screen (user 2026-12-08)   // smaller (user 2026-12-08)
const monPos = MON.home.clone();
let monHop = 0, talking = false;
const CAP_LOCAL = new THREE.Vector3(2.95, 0, 1.6);       // where the capsule stops (machine-local, y set from CR)

// ── tweens on the render clock ──
const tweens = [];
function tween(dur, fn) { return new Promise((res) => tweens.push({ t: 0, dur, fn, res })); }

// ── state ──
let L = LESSONS.findIndex((l) => l.n === CUR);
let wi = 0, state = 'boot', gen = 0, idleT = 0, taken = null, armT = 0, rattleT = 0;
let camX = 0, camXTo = 0, panX = 1.6, dist = 10;
const lesson = () => LESSONS[L];
const word = () => lesson().words[wi];

// ── layout ──
const CAM_Y = 2.85, LOOK_Y = 2.12;                  // machine fills the height: small margins (user 2026-12-08)                    // the base got taller for the knob (plan layout)
const v3 = new THREE.Vector3();
let W = 1, H = 1;
function toScreen(v) { v3.copy(v).project(camera); return { x: (v3.x + 1) / 2 * W, y: (1 - v3.y) / 2 * H }; }
function layout() {
  W = app.clientWidth; H = app.clientHeight;
  // smart boards are often 4K at device pixel ratio 1: keep the drawing buffer near 2.6 M pixels
  renderer.setPixelRatio(min(2, window.devicePixelRatio || 1, Math.sqrt(2.6e6 / (W * H))));
  renderer.setSize(W, H, false);
  camera.aspect = W / H;
  const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  dist = max(2.3 / t, 4.0 / (t * camera.aspect));
  camera.updateProjectionMatrix();
  // PAGE 2 (plan slide 7, user 2026-12-08 "기획서 처럼 가운데"): the word card big in the middle, the room dimmed behind it
  const ch = min(H * 0.72, W * 0.46 / 0.8), cw = ch * 0.8;
  app.style.setProperty('--cw', cw + 'px');
  app.style.setProperty('--ch', ch + 'px');
  app.style.setProperty('--cx', W / 2 + 'px');
  app.style.setProperty('--cy', H * 0.5 + 'px');
  confetti?.resize();
  fx?.setPixelScale(H);
}
function placeCamera() {
  camera.position.set(camX, CAM_Y, dist);
  camera.lookAt(camX, LOOK_Y, 0);
  camera.updateMatrixWorld();
}

// anchors: HUD pieces that sit on the machine
const anchors = {
  logo: new THREE.Vector3(0, 3.5, -0.3), start: new THREE.Vector3(0, 2.18, 1.0),     // a clear gap under the logo (user 2026-12-08)
  prev: new THREE.Vector3(), next: new THREE.Vector3(), knob: new THREE.Vector3(),
};
function updateAnchors() {
  const a = toScreen(v3.set(0, 2.71, -0.3)), b = toScreen(v3.set(1, 2.71, -0.3));
  app.style.setProperty('--g', (b.x - a.x).toFixed(1) + 'px');
  machine.arrowWorld(anchors.prev, -1); machine.arrowWorld(anchors.next, 1); machine.knobWorld(anchors.knob);
  const p = (k) => toScreen(anchors[k]);
  const lo = p('logo'), st = p('start'), pr = p('prev'), nx = p('next'), kn = p('knob');
  const kr = toScreen(v3.copy(anchors.knob).setX(anchors.knob.x + machine.knobRadius)).x - kn.x;
  knobC.x = kn.x; knobC.y = kn.y;
  app.style.setProperty('--kx', kn.x.toFixed(1) + 'px'); app.style.setProperty('--ky', kn.y.toFixed(1) + 'px');
  app.style.setProperty('--kr', kr.toFixed(1) + 'px');
  app.style.setProperty('--lx', lo.x.toFixed(1) + 'px'); app.style.setProperty('--ly', lo.y.toFixed(1) + 'px');
  app.style.setProperty('--lcs', (17.6 * min(H / 100, W / 177.78) / (2.9 * (b.x - a.x))).toFixed(4));   // corner logo = 17.6u wide (user 2026-12-14 "게임화면에서 로고는 작게", then 80 % of that)
  app.style.setProperty('--sx', st.x.toFixed(1) + 'px'); app.style.setProperty('--sy', st.y.toFixed(1) + 'px');
  $('#prevBtn').style.setProperty('--ax', pr.x.toFixed(1) + 'px'); $('#prevBtn').style.setProperty('--ay', pr.y.toFixed(1) + 'px');
  $('#nextBtn').style.setProperty('--ax', nx.x.toFixed(1) + 'px'); $('#nextBtn').style.setProperty('--ay', nx.y.toFixed(1) + 'px');
}

// ── HUD ──
const startBtn = $('#startBtn'), logo = $('#logo'), prevBtn = $('#prevBtn'), nextBtn = $('#nextBtn');
const card = $('#card'), cardPic = card.querySelector('.pic'), cardImg = card.querySelector('.pic img'), cardWord = card.querySelector('.word');
const backBtn = $('#backBtn'), dim = $('#dim');
const cardPrev = $('#cardPrev'), cardNext = $('#cardNext');
// the card's < > walk the ☰ list in its order — the lessons it shows, each one's words (user 2026-12-14 "> 버튼은
// lessons 와 words 기준으로 다음꺼가 나와야해 이전껏도 마찬가지야"); was: < = the cards seen before
let shown = null;
const listFirstL = () => LESSONS.indexOf(visibleLessons()[0]);
const listLastL = () => LESSONS.indexOf(visibleLessons().at(-1));
const atListStart = () => wi === 0 && L <= listFirstL();
function enterLesson(i) {                          // another lesson without leaving the card flow (not pickLesson's reset)
  L = i;
  machine.setLetters(ballLetters(lesson()));
  A.preload(lesson().words.map((w) => w.w));
  lesson().words.forEach((w) => wordSvg(w.w));
}
// card buttons outside the card: < (not on the list's first word) and >
function cardBtns(on) {
  cardNext.classList.toggle('off', !on);
  cardPrev.classList.toggle('off', !(on && !atListStart()));
}
startBtn.innerHTML = '<img src="assets/img/btn_start.webp" alt="" draggable="false">';
{ // twinkles round the card
  const tw = card.querySelector('.twinkles');
  const spots = [[2, 12], [96, 8], [-2, 46], [100, 40], [6, 84], [94, 78], [48, -3], [22, 100], [76, 101], [99, 60], [0, 66], [60, 99]];
  spots.forEach(([x, y], i) => {
    const e = document.createElement('i');
    e.style.cssText = `--x:${x}%;--y:${y}%;--s:${(i % 3 === 0 ? 4.6 : 3) * 0.01 * 100}px;--dl:${(-i * 0.37).toFixed(2)}s`;
    e.style.setProperty('--s', `calc(var(--cw) * ${i % 3 === 0 ? 0.075 : 0.045})`);
    tw.appendChild(e);
  });
}

function setPanel(on) {                    // PAGE 1 pieces
  for (const e of [logo, startBtn, prevBtn, nextBtn]) e.classList.toggle('hide', !on);
  stage?.clouds && (stage.clouds.userData.to = on ? 1 : 0);
}
function updateCounter() { if (navOpen) renderNav(); }
function lessonLabel(l) { return `Lesson ${l.n}: ${l.name}`; }

// Lessons | Words in one panel, like Wake the Capybara (user 2026-12-08 "lessen과 word 합친버전 으로 카피바라 처럼 통일해").
// Lessons: the current lesson and the 4 before it (L1 → L1 only … L5 → L1–L5, L10 → L6–L10), 5 rows;
// Words: the lesson's words, 8 rows (plan slides 2·3). Pick → that lesson / word from the start, panel closes;
// a press outside closes it and changes nothing (the press is eaten).
function visibleLessons() { return LESSONS.filter((l) => l.n <= CUR && l.n >= CUR - 4); }
const navPanel = $('#navPanel'), navList = $('#navList'), btnNav = $('#btnNav');
let navOpen = false, navTab = 'lessons';
function renderNav() {
  navPanel.querySelectorAll('[data-tab]').forEach((b) => { b.classList.toggle('on', b.dataset.tab === navTab); b.ariaSelected = String(b.dataset.tab === navTab); });
  navPanel.dataset.tab = navTab;
  let html = '';
  if (navTab === 'lessons') {
    for (const l of visibleLessons()) {
      const sel = l === lesson();
      html += `<button class="nav-item${sel ? ' sel' : ''}" data-lesson="${LESSONS.indexOf(l)}"><span class="no">${l.n}</span><span class="tt">${lessonLabel(l)}</span></button>`;
    }
  } else {
    lesson().words.forEach((w, i) => {
      html += `<button class="nav-item${i === wi ? ' sel' : ''}" data-word="${i}"><span class="no">${i + 1}</span><span class="tt">${w.w}</span></button>`;
    });
  }
  navList.innerHTML = html;
  const sel = navList.querySelector('.nav-item.sel');
  if (sel) sel.scrollIntoView({ block: 'nearest' });
}
function openNav() { navOpen = true; A.unlock(); renderNav(); navPanel.classList.add('show'); btnNav.classList.add('on'); btnNav.ariaExpanded = 'true'; }
function closeNav() { navOpen = false; navPanel.classList.remove('show'); btnNav.classList.remove('on'); btnNav.ariaExpanded = 'false'; }
const closeMenus = closeNav;
btnNav.addEventListener('click', () => (navOpen ? closeNav() : openNav()));
navPanel.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { navTab = b.dataset.tab; renderNav(); }));
navList.addEventListener('click', (e) => {
  const it = e.target.closest('.nav-item');
  if (!it) return;
  closeNav();
  if (introRunning) endIntro();                     // picking from the menu ends the intro first
  if (it.dataset.lesson != null) pickLesson(+it.dataset.lesson); else pickWord(+it.dataset.word);
});
window.addEventListener('pointerdown', (e) => {
  if (navOpen && !e.target.closest('#navPanel, #btnNav')) { closeNav(); e.stopPropagation(); e.preventDefault(); swallowClick = true; }
}, true);
let swallowClick = false;
window.addEventListener('click', (e) => { if (swallowClick) { swallowClick = false; e.stopPropagation(); e.preventDefault(); } }, true);

// ── the yellow knob: after START it glows; turn it by hand (drag round it) or tap it → the capsule comes out ──
const knobHit = $('#knobHit'), knobHand = $('#knobHand'), knobC = { x: 0, y: 0 };
let knobDrag = null;
function knobOff() { knobHit.classList.remove('on', 'grab'); knobHand.classList.remove('on'); knobDrag = null; }
knobHit.addEventListener('pointerdown', (e) => {
  if (state !== 'armed' || introRunning) return;
  e.preventDefault(); e.stopPropagation();
  knobHit.setPointerCapture(e.pointerId);
  const a = Math.atan2(e.clientY - knobC.y, e.clientX - knobC.x);
  knobDrag = { last: a, acc: 0, clicks: 0, x0: e.clientX, y0: e.clientY, moved: false };
  knobHit.classList.add('grab'); knobHand.classList.remove('on'); armT = -99;
});
knobHit.addEventListener('pointermove', (e) => {
  if (!knobDrag || state !== 'armed') return;
  const a = Math.atan2(e.clientY - knobC.y, e.clientX - knobC.x);
  let d = a - knobDrag.last; if (d > PI) d -= 2 * PI; if (d < -PI) d += 2 * PI;
  knobDrag.last = a;
  if (Math.hypot(e.clientX - knobDrag.x0, e.clientY - knobDrag.y0) > 8) knobDrag.moved = true;
  knobDrag.acc = max(0, knobDrag.acc + d);                 // clockwise on screen only (it is a ratchet)
  machine.setKnob(knobDrag.acc);
  while (knobDrag.acc >= (knobDrag.clicks + 1) * PI / 6) { knobDrag.clicks++; A.sfx.click(); }
  if (knobDrag.acc >= PI * 1.5) { const acc = knobDrag.acc; knobOff(); turnKnob(acc); }
});
function knobRelease() {
  if (!knobDrag || state !== 'armed') return;
  const { acc, moved } = knobDrag;
  knobDrag = null; knobHit.classList.remove('grab');
  if (!moved || acc >= PI * 0.75) turnKnob(acc);                  // a tap or a good part-turn: it finishes the turn
  else { machine.setKnob(0); armT = 0; }                          // a nudge: it springs back, the hint comes again
}
knobHit.addEventListener('pointerup', knobRelease);
knobHit.addEventListener('pointercancel', knobRelease);

function ballLetters(les) {
  const t = les.name.startsWith('Short') ? les.name.slice(-1) : les.name[1];
  const pool = [...new Set(les.words.map((w) => w.w.toLowerCase().replace(/[^a-z]/g, '')).join(''))];
  const out = [];
  for (let i = 0; i < 40; i++) out.push(i % 3 === 0 ? t : pool[(Math.random() * pool.length) | 0]);
  return out.sort(() => Math.random() - 0.5);
}

// ── flows ──
function hardReset() {
  gen++;
  A.stopVoice();
  card.getAnimations().forEach((a) => a.cancel());
  card.classList.remove('on');
  dim.classList.remove('on');
  backBtn.classList.add('hide');
  cardBtns(false); shown = null;
  machine.capsule.visible = false;
  fx.beamOff();
  if (taken) { machine.returnBall(taken); taken = null; }
  camXTo = 0;
  monsterTo(MON.home, 0.6);
  monster.idle();
  setPanel(true);
  startBtn.classList.remove('boom');
  startBtn.classList.add('idle');
  logo.classList.remove('corner');
  machine.stirHold(0);
  knobOff();
  state = 'ready'; idleT = 0;
}
function pickLesson(i) {
  hardReset();
  L = i; wi = 0;
  machine.setLetters(ballLetters(lesson()));
  A.preload(lesson().words.map((w) => w.w));
  lesson().words.forEach((w) => wordSvg(w.w));
  updateCounter();
  machine.jiggle();
}
function pickWord(i) { hardReset(); wi = i; updateCounter(); machine.jiggle(); A.sfx.tick(); }
function step(d) {
  if (state !== 'ready' && state !== 'armed') return;
  A.unlock(); A.sfx.tick();
  machine.pressArrow(d < 0 ? -1 : 1);
  const n = lesson().words.length;
  wi = (wi + d + n) % n;
  updateCounter();
  machine.swirl(d < 0 ? 1 : -1);                   // the balls go round the way of the arrow
}

let monFrom = new THREE.Vector3(), monTo = new THREE.Vector3(), monT = 1, monDur = 1, monHopH = 0.3;
function monsterTo(p, dur, hop = 0.3) { monFrom.copy(monPos); monTo.copy(p); monT = 0; monDur = dur; monHopH = hop; }

// START (user 2026-12-08): the balls only tumble in the globe; the capsule comes out when the yellow knob is turned
function arm() {
  if (state !== 'ready') return;
  gen++;
  state = 'armed'; armT = 0;
  A.unlock(); A.sfx.tap();
  A.preload([word().w]);
  startBtn.classList.remove('idle'); startBtn.classList.add('boom');
  logo.classList.add('corner');
  prevBtn.classList.add('hide'); nextBtn.classList.add('hide');
  monster.clap();
  machine.stirHold(0.55);
  A.sfx.rattle(1.4); rattleT = 0;
  knobHit.classList.add('on');
}
// the knob turned (by hand to a0 rad, or a tap → one full turn) → the capsule
async function turnKnob(a0 = 0) {
  if (state !== 'armed') return;
  const my = gen;
  state = 'spin';
  knobOff();
  machine.stirHold(0);
  machine.turn(a0);
  const rest = 1 - a0 / (PI * 2);
  if (rest > 0.05) A.sfx.ratchet(max(0.35, rest));
  A.sfx.rattle(1.2);
  const kw = new THREE.Vector3();
  for (let i = 0; i < 4; i++) setTimeout(() => { if (my === gen) fx.swirl(machine.knobWorld(kw), 10); }, i * 160);
  await sleep(380 + 700 * rest); if (my !== gen) return;
  await dispense(my);
}
async function spin() { if (state === 'ready') arm(); else if (state === 'armed') turnKnob(0); }

async function dispense(my) {
  const w = word();
  // one capsule down the chute
  taken = machine.takeBall();
  const cols = BALL_COLS.slice().sort(() => Math.random() - 0.5);
  machine.capsuleSkin(cols[0], cols[1], w.w[0].toLowerCase());
  const cap = machine.capsule, CR = machine.CR;
  cap.visible = true;
  machine.capTop.position.set(0, 0, 0); machine.capTop.rotation.set(0, 0, 0); machine.capTop.scale.setScalar(1);
  machine.capBot.position.set(0, 0, 0); machine.capBot.rotation.set(0, 0, 0); machine.capBot.scale.setScalar(1);
  cap.scale.setScalar(1);
  // plan slide 6: the ball opens as soon as it is out (video: out of the chute, one bounce, open)
  // plan slide 6: the ball opens as soon as it is out (video: out of the chute, one bounce, open)
  const fz = machine.frontZ(0.4), SC = 1.35;
  const P0 = new THREE.Vector3(0, 0.17 + CR, fz - 0.5), P1 = new THREE.Vector3(0, 0.27 + CR, fz + 0.18);
  const P2 = new THREE.Vector3(0.15, CR * SC, fz + 0.72);
  A.sfx.drop();
  const dAB = P0.distanceTo(P1) + P1.distanceTo(P2);
  await tween(0.42, (k) => {                            // out of the chute onto the tray lip
    const e = ease(k);
    cap.position.lerpVectors(P0, P1, e);
    cap.rotation.set(-(dAB - e * P0.distanceTo(P1)) / CR, 0, 0);
  });
  if (my !== gen) return;
  await tween(0.36, (k) => {                            // off the lip onto the stage, one small bounce, a touch bigger
    cap.position.lerpVectors(P1, P2, ease(k));
    cap.position.y = k < 0.7 ? lerp(P1.y, P2.y, (k / 0.7) ** 2) : P2.y + sin((k - 0.7) / 0.3 * PI) * 0.07;
    cap.scale.setScalar(1 + (SC - 1) * ease(k));
    cap.rotation.set(-(1 - k) * P1.distanceTo(P2) / CR, 0, 0);
  });
  if (my !== gen) return;
  setPanel(false);

  // pop!
  const capW = cap.getWorldPosition(new THREE.Vector3());
  A.sfx.pop();
  fx.burst(capW.clone().add(new THREE.Vector3(0, 0.2, 0)), 55, 2.4, 1.8);
  fx.beamAt(capW.clone().setY(STAGE_Y + 0.05), true);
  const sc = toScreen(capW);
  confetti.fire(sc.x, sc.y, 70);
  monster.cheer();
  tween(0.55, (k) => {
    const e = ease(k), hop = sin(k * PI) * 0.4, dy = -0.03 * e;
    machine.capTop.position.set(0.55 * e, hop + dy, 0); machine.capTop.rotation.z = -2.7 * e;
    machine.capBot.position.set(-0.55 * e, hop * 0.5 + dy, 0); machine.capBot.rotation.z = -0.44 * e;
  });
  await sleep(160); if (my !== gen) return;
  showCard(w, sc);
  A.sfx.whoosh();
  await sleep(1000); if (my !== gen) return;
  state = 'card';
  setTimeout(() => { if (my === gen) fx.beamOff(); }, 900);

  // picture first: the word once + picture pulse (the intro explains each step before it happens)
  if (introHook) { await introHook('picture'); if (my !== gen) return; }
  pulse(cardPic);
  await A.say(w.w); if (my !== gen) return;
  await sleep(380); if (my !== gen) return;
  // then the word text: the word once + text pulse
  if (introHook) { await introHook('word'); if (my !== gen) return; }
  cardWord.classList.add('show');
  A.sfx.shine();
  await sleep(w.w.length * 70 + 380); if (my !== gen) return;
  pulse(cardWord);
  await A.say(w.w); if (my !== gen) return;
  state = 'cardIdle';
  cardBtns(true);
}

// card words in the FPR basic font (user 2026-12-08 "FPR 전용 서체 사용 가이드 ... 기본폰트로"): Report Bold, delivered as one static
// SVG per word (the guide: Report goes into content as SVG/PNG, never as a font file). Each letter = its colour face over its
// darker 3D side, one smooth shape made at build time (tools/build_word_svg.py) — no outline (user: "흰색 선", "우글거리는데")
const wordSvgText = new Map(), wordSvgReq = new Map();
function wordSvg(word) {
  if (!wordSvgReq.has(word)) {
    wordSvgReq.set(word, fetch(`assets/word-svg/${encodeURIComponent(word)}.svg`)
      .then((r) => (r.ok ? r.text() : null)).catch(() => null)
      .then((t) => { wordSvgText.set(word, t); return t; }));
  }
  return wordSvgReq.get(word);
}
// colours (user 2026-12-08 "배우는 음가에만 포인트 컬러주고 나머지는 한가지 색으로 통일"): the letters that make the lesson's
// sound in the point colour, every other letter in one colour. The sound = the lesson's letter ("Mm" → m, "Short a" → a), but
// not where it is part of a digraph (teeth: the t of "th") nor, for a short vowel, in a vowel team / r-controlled / magic e.
const POINT = ['#ff4f8b', '#d6346c'], REST = ['#4a55a8', '#323b80'];
const DIGRAPHS = ['th', 'sh', 'ch', 'ph', 'wh', 'ng', 'ck'];
const soundOf = (les) => (les.name.startsWith('Short') ? les.name.slice(-1) : les.name[1]).toLowerCase();
function pointMask(word, t) {
  const s = word.toLowerCase(), short = 'aeiou'.includes(t);
  return [...s].map((ch, i) => {
    if (ch !== t) return false;
    const nx = s[i + 1] || '', pv = s[i - 1] || '';
    if (DIGRAPHS.includes(ch + nx) || DIGRAPHS.includes(pv + ch)) return false;
    if (short && (/[aeiouyrw]/.test(nx) || (i + 3 === s.length && s[i + 2] === 'e' && !/[aeiou]/.test(nx)))) return false;
    return true;
  });
}
// the plan's sheet decides (user 2026-12-08 "여기 기준으로 단어들 포인트 컬러주는건 맞춰"): its red letters per lesson + word
// (tools/build_points.py → js/word-points.js); the rule above only for a word the sheet does not have
function maskFor(word) {
  const red = POINTS[`${lesson().n}|${word}`];
  return red ? [...word].map((_, i) => red.includes(i)) : pointMask(word, soundOf(lesson()));
}
const letterStyle = (on, i) => { const [c, d] = on ? POINT : REST; return `--c:${c};--d:${d};--i:${i}`; };
function wordMarkup(word, src) {
  const svg = new DOMParser().parseFromString(src, 'image/svg+xml').documentElement;
  const mask = maskFor(word), chars = [...word.toLowerCase()];
  let j = 0;
  const letters = [...svg.querySelectorAll('g')].map((g, i) => {
    const ch = (g.getAttribute('data-ch') || '').toLowerCase();
    while (j < chars.length && chars[j] !== ch) j++;          // glyph → its letter in the word (spaces have no glyph)
    const on = j < chars.length && mask[j]; j++;
    return `<g class="l" style="${letterStyle(on, i)}">${g.innerHTML}</g>`;
  }).join('');
  return `<svg viewBox="${svg.getAttribute('viewBox')}" role="img" aria-label="${word}">${letters}</svg>`;
}

function pulse(el) { el.classList.remove('pulse'); void el.offsetWidth; el.classList.add('pulse'); }

function fillCard(w) {
  // a sheet word without a picture yet (did) keeps an empty picture frame
  cardPic.classList.toggle('nopic', w.pic === false);
  if (w.pic === false) cardImg.removeAttribute('src'); else cardImg.src = `assets/words/${encodeURIComponent(w.w)}.webp`;
  cardImg.alt = w.w;
  cardWord.classList.remove('show');
  const text = w.w;
  const fit = min(1, 6.2 / max(3, text.length));
  cardWord.style.setProperty('--wf', `calc(var(--cw) * ${(0.27 * fit).toFixed(3)})`);
  // FPR basic font (Report Bold) as per-word SVG — tools/build_word_svg.py; the old text letters only if the SVG is missing
  const mask = maskFor(text);
  const html = (svg) => svg ? wordMarkup(text, svg) : [...text].map((ch, i) =>
    `<span style="${letterStyle(mask[i], i)}">${ch === ' ' ? '&nbsp;' : ch}</span>`).join('');
  const cached = wordSvgText.get(text);
  cardWord.classList.toggle('svg', cached !== null);
  cardWord.innerHTML = cached !== undefined ? html(cached) : '';
  if (cached === undefined) wordSvg(text).then((svg) => { if (cardWord.dataset.w === text) { cardWord.classList.toggle('svg', !!svg); cardWord.innerHTML = html(svg); } });
  cardWord.dataset.w = text;
}
function showCard(w, from) {
  fillCard(w);
  shown = w;
  cardBtns(false);
  card.getAnimations().forEach((a) => a.cancel());
  card.classList.add('on');
  dim.classList.add('on');
  // no Back button under the card any more: the top X closes the card (user 2026-12-08)
  const r = card.getBoundingClientRect();
  const dx = from.x - (r.left + r.width / 2), dy = from.y - (r.top + r.height / 2);
  card.animate([
    { transform: `translate(${dx}px, ${dy}px) scale(.05) rotate(-30deg)`, opacity: 0 },
    { opacity: 1, offset: 0.12 },
    { transform: `translate(0, ${-0.04 * r.height}px) scale(1.06) rotate(4deg)`, offset: 0.68 },
    { transform: 'translate(0, 0) scale(1) rotate(0deg)', opacity: 1 },   // ends square-on (feedback 1st round ⑧: it rested 1.5° tilted)
  ], { duration: 950 * TS, easing: 'cubic-bezier(.22,.85,.3,1)', fill: 'forwards' });
}
function hideCard() {
  const r = card.getBoundingClientRect();
  const a = card.animate([
    { transform: 'translate(0,0) scale(1) rotate(0deg)', opacity: 1 },
    { transform: `translate(0, ${0.35 * r.height}px) scale(.2) rotate(12deg)`, opacity: 0 },
  ], { duration: 380 * TS, easing: 'cubic-bezier(.5,0,.8,.4)', fill: 'forwards' });
  a.onfinish = () => { card.classList.remove('on'); card.getAnimations().forEach((x) => x.cancel()); };
}

// auto (the card's > / → key, user 2026-12-14 ">버튼 누르면 카드는 닫히고 ... 자동으로 갸챠가 나오게"): the next capsule comes
// out by itself — only the first capsule of a round needs the yellow knob turned. X still goes back to the knob.
async function goBack(auto = false) {
  if (state !== 'card' && state !== 'cardIdle') return;
  const my = ++gen;
  state = 'return';
  A.stopVoice(); A.sfx.tap();
  hideCard();
  backBtn.classList.add('hide');
  cardBtns(false); shown = null;
  fx.beamOff();
  tween(0.4, (k) => { const s = 1 - ease(k); machine.capTop.scale.setScalar(s); machine.capBot.scale.setScalar(s); })
    .then(() => { if (my === gen) machine.capsule.visible = false; });
  dim.classList.remove('on');
  monster.idle();
  machine.returnBall(taken); taken = null;
  // the next word in the ☰ list: after a lesson's last word the next lesson's first; after the list's very last, this
  // lesson from the top again (a lesson done = the cheer)
  const wrapped = wi === lesson().words.length - 1;
  if (!wrapped) wi++;
  else { if (L < listLastL()) enterLesson(L + 1); wi = 0; }
  updateCounter();
  await sleep(550); if (my !== gen) return;
  // user 2026-12-08: Back goes straight on to the next word — the balls tumble, turn the knob; only X brings START back
  setPanel(true);
  startBtn.classList.add('hide');
  await sleep(350); if (my !== gen) return;
  state = 'armed'; armT = 0; idleT = 0;
  A.preload([word().w]);
  machine.stirHold(0.55); rattleT = 0;
  knobHit.classList.add('on');
  if (wrapped) { confetti.rain(170); A.sfx.fanfare(); monster.clap(); }
  if (auto) {                                        // a short tumble, then the knob turns by itself
    await sleep(wrapped ? 1400 : 600);
    if (my === gen && state === 'armed') turnKnob(0);
  }
}

function replay() {
  if (state !== 'cardIdle') return;
  const w = shown || word();
  pulse(cardPic); pulse(cardWord);
  A.say(w.w);
}

// ◀ (user 2026-12-08 "이전버튼은 이전에 본 단어카드가 나오면 되고"): the card seen before this one slides in from the
// left with its picture and word together, the word said once. ▶ / X still go back to the machine for the next new word.
async function showPrev() {
  if (state !== 'cardIdle' || atListStart()) return;
  const my = ++gen;
  state = 'card';
  A.stopVoice(); A.sfx.whoosh();
  cardBtns(false);
  const r = card.getBoundingClientRect();
  card.getAnimations().forEach((a) => a.cancel());
  const out = card.animate([{ transform: 'rotate(0deg)', opacity: 1 }, { transform: `translate(${0.55 * r.width}px, 0) rotate(7deg)`, opacity: 0 }],
    { duration: 220 * TS, easing: 'cubic-bezier(.5,0,.8,.4)', fill: 'forwards' });
  await out.finished.catch(() => {}); if (my !== gen) return;
  // the word before in the ☰ list (a lesson's first word → the lesson before's last); > goes on from here
  machine.returnBall(taken); taken = null;
  if (wi > 0) wi--;
  else { enterLesson(L - 1); wi = lesson().words.length - 1; }
  updateCounter();
  shown = word();
  fillCard(shown);
  cardWord.classList.add('show');
  card.getAnimations().forEach((a) => a.cancel());
  card.animate([{ transform: `translate(${-0.55 * r.width}px, 0) rotate(-8deg)`, opacity: 0 }, { transform: 'translate(0, 0) rotate(0deg)', opacity: 1 }],
    { duration: 380 * TS, easing: 'cubic-bezier(.22,.85,.3,1)', fill: 'forwards' });
  await sleep(450); if (my !== gen) return;
  pulse(cardPic);
  await A.say(shown.w); if (my !== gen) return;
  state = 'cardIdle';
  cardBtns(true);
}

// ── intro (user 2026-12-08): the monster explains the game while a hand plays one round, START comes at the end.
// It starts by itself (no ▶ gate, no language choice — Korean). Browsers may hold sound until the first touch: then the
// lines run silently on their own timers and the sound comes in from the first touch on (unlock on any pointerdown).
const skipBtn = $('#skipBtn'), demoHand = $('#demoHand'), btnSound = $('#btnSound');
const lang = qs.get('lang') === 'en' ? 'en' : 'ko';
const HOWTO = false;                              // feedback ① (2026-12-14): no how-to voice intro
let introHook = null, introId = 0, introRunning = false;
window.addEventListener('pointerdown', () => A.unlock(), { capture: true });
const line = (key) => A.say(`assets/voice/${lang}_${key}.mp3`, (on) => monster.talk(on));
const rectC = (el) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
function handTo(p, dur = 0.6) {
  demoHand.style.transitionDuration = dur * TS + 's';
  demoHand.style.left = p.x + 'px'; demoHand.style.top = p.y + 'px';
  demoHand.classList.add('on');
}
async function handTap() { demoHand.classList.remove('tap'); void demoHand.offsetWidth; demoHand.classList.add('tap'); await sleep(260); }
function handOff() { demoHand.classList.remove('on', 'tap', 'orbit'); }

async function playIntro() {
  const id = ++introId;
  introRunning = true;
  const live = () => id === introId;
  A.unlock(); skipBtn.classList.remove('hide');
  A.bgm(btnSound.classList.contains('off') ? false : true);
  hardReset(); wi = 0; updateCounter();
  startBtn.classList.add('hide'); prevBtn.classList.add('hide'); nextBtn.classList.add('hide');
  state = 'intro';
  await sleep(400); if (!live()) return;
  await line('hello'); if (!live()) return;
  // 1) START: the balls start tumbling
  startBtn.classList.remove('hide', 'idle');
  const sp = rectC(startBtn);
  handTo({ x: sp.x + 60, y: sp.y + 90 }, 0.01); await sleep(30);
  handTo(sp, 0.7);
  const l1 = line('start');
  await sleep(900); if (!live()) return;
  await handTap(); if (!live()) return;
  handOff();                                          // one hand at a time
  state = 'ready'; arm(); state = 'armed';
  await l1; if (!live()) return;
  // 2) the knob: the hand goes round it, then it turns and the capsule comes out
  knobHand.classList.add('on');
  await line('knob'); if (!live()) return;
  await sleep(500); if (!live()) return;
  knobHand.classList.remove('on');
  introHook = async (step) => {                       // 3) picture, 4) word — said before each one shows
    if (!live()) return;
    await line(step);
  };
  turnKnob(0);
  await new Promise((res) => { const w = () => (!live() || state === 'cardIdle' ? res() : setTimeout(w, 100)); w(); });
  introHook = null; if (!live()) return;
  // 5) Back → next word
  const bp = rectC(cardNext);
  handTo({ x: bp.x - 120, y: bp.y - 140 }, 0.01); await sleep(30);
  handTo(bp, 0.7);
  monster.cheer();
  await line('back'); if (!live()) return;
  await handTap(); if (!live()) return;
  handOff();
  goBack();
  await new Promise((res) => { const w = () => (!live() || state === 'armed' ? res() : setTimeout(w, 100)); w(); });
  if (!live()) return;
  endIntro();
  await line('go');
}
function endIntro() {
  introId++; introHook = null; introRunning = false;
  handOff(); knobHand.classList.remove('on');
  skipBtn.classList.add('hide');
  hardReset(); wi = 0; updateCounter();
  idleT = 0;
}
skipBtn.addEventListener('click', (e) => { e.stopPropagation(); A.stopVoice(); monster.talk(false); A.sfx.tap(); endIntro(); });
btnSound.addEventListener('click', () => {
  A.unlock(); A.sfx.tick();
  const off = !btnSound.classList.contains('off');
  btnSound.classList.toggle('off', off); btnSound.ariaPressed = String(!off);
  A.bgm(!off);
});

// ── input ──
startBtn.addEventListener('click', () => { if (!introRunning) arm(); });
// during the intro the game's own controls are the intro's — a child's taps must not start a second turn or word
prevBtn.addEventListener('click', () => { if (!introRunning) step(-1); });
nextBtn.addEventListener('click', () => { if (!introRunning) step(1); });
backBtn.addEventListener('click', () => goBack());
card.querySelector('.face').addEventListener('click', () => { if (!introRunning) replay(); });
cardNext.addEventListener('click', (e) => { e.stopPropagation(); if (!introRunning) goBack(true); });
cardPrev.addEventListener('click', (e) => { e.stopPropagation(); if (!introRunning) showPrev(); });
// X (user 2026-12-08): with a card up it closes the card → the machine (next word, turn the knob again);
// at the machine it plays the intro again (which ends on START) — without the intro (HOWTO false) it goes back to START.
$('#exitBtn').addEventListener('click', () => {
  closeNav(); A.unlock();
  if (introRunning) return;
  if (state === 'card' || state === 'cardIdle') { goBack(); return; }
  if (state === 'ready' || state === 'armed') { A.sfx.tap(); if (HOWTO) playIntro(); else hardReset(); }
});
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
$('#gl').addEventListener('click', (e) => {
  A.unlock();
  if (introRunning) return;
  ndc.set(e.clientX / W * 2 - 1, -(e.clientY / H) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  if (state === 'ready' || state === 'armed') { const hit = ray.intersectObjects(machine.arrowMeshes(), false)[0]; if (hit) { step(hit.object.scale.x < 0 ? 1 : -1); return; } }
  if (state === 'ready' && ray.intersectObjects(machine.hitMeshes, false).length) { arm(); return; }
  if (state === 'armed' && ray.intersectObject(machine.knobMesh, false).length) { turnKnob(0); return; }
});
window.addEventListener('keydown', (e) => {
  if (introRunning) { if (e.key === 'Escape' && navOpen) closeNav(); return; }
  if (e.key === 'Escape') { if (navOpen) closeNav(); else goBack(); }
  else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (state === 'ready') arm(); else if (state === 'armed') turnKnob(0); else if (state === 'cardIdle') replay(); }
  else if (e.key === 'ArrowLeft') { if (state === 'cardIdle') showPrev(); else step(-1); }
  else if (e.key === 'ArrowRight') { if (state === 'cardIdle') goBack(true); else step(1); }
  else if (e.key === 'Backspace') goBack();
});
window.addEventListener('resize', layout);

// ── loop ──
let last = performance.now(), T = 0;
function frame(now) {
  const dt = min(0.05, (now - last) / 1000) / TS; last = now; T += dt;
  for (let i = tweens.length - 1; i >= 0; i--) {
    const tw = tweens[i];
    tw.t += dt;
    const k = min(1, tw.t / tw.dur);
    tw.fn(k);
    if (k >= 1) { tweens.splice(i, 1); tw.res(); }
  }
  camX += (camXTo - camX) * min(1, dt * 3.2);
  if (monT < 1) {
    monT = min(1, monT + dt / monDur);
    const e = easeIO(monT);
    monPos.lerpVectors(monFrom, monTo, e);
    monHop = Math.abs(sin(e * PI * 2)) * monHopH * (monT < 1 ? 1 : 0);
  }
  const cl = stage.clouds;
  cl.userData.k = lerp(cl.userData.k ?? 1, cl.userData.to ?? 1, min(1, dt * 5));
  cl.visible = cl.userData.k > 0.02;
  cl.children.forEach((c, i) => { const k = cl.userData.k * 0.62; c.scale.set((i ? 1 : -1) * k, k, k); c.position.y = 3.66 + 0.04 * sin(T * 1.3 + i); });
  if (talking) monster.voice(A.voiceLevel(), A.voiceShape());
  monster.update(dt);
  machine.update(T, dt);
  machine.setGlow(state === 'ready' ? 1 : 0);
  fx.update(T, dt);
  confetti.update(dt);
  placeCamera();
  updateAnchors();
  monster.render();
  if (state === 'ready') {
    idleT += dt;
  }
  if (state === 'armed') {                                   // balls tumbling: rattle now and then, show how to turn the knob
    armT += dt; rattleT += dt;
    if (rattleT > 1.3) { rattleT = 0; A.sfx.rattle(1.3); }
    knobHand.classList.toggle('on', armT > 1.0 && !knobDrag && !introRunning);   // the intro drives its own hand
  }
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

function buildMonsterIn() {
  const mon = buildMonster();
  mon.group.scale.setScalar(MON.scale);
  scene.add(mon.group);
  monster = {
    idle: () => mon.play('idle'),
    clap: () => mon.play('clap'),
    cheer: () => { mon.play('cheer'); clearTimeout(monster._t); monster._t = setTimeout(() => { if (mon.current() === 'cheer') mon.play('thumbs'); }, 1700 * TS); },
    update: (dt) => mon.update(dt),
    voice: (v, sh) => mon.voice(v, sh),
    render() {
      mon.group.position.set(monPos.x, monPos.y + monHop, monPos.z); mon.pose.turn = monPos.x > -2 ? 0.45 : 0.25; mon.target.turn = mon.pose.turn;
      // a soft contact shadow on the stage under it (the sun's shadow falls behind it, out of sight): lighter and smaller
      // while it jumps, wider when it sits
      const up = monHop + max(0, mon.pose.hop), sit = mon.pose.sit;
      monShadow.position.set(monPos.x + 0.04, STAGE_Y + 0.006, monPos.z + 0.06);
      const k = 1 - min(0.6, up * 1.6);
      monShadow.scale.set((1.05 + 0.25 * sit) * k * MON.scale, (0.9 + 0.35 * sit) * k * MON.scale, 1);
      monShadow.material.opacity = 0.42 * (1 - min(0.75, up * 2.2));
    },
    group: mon.group,
    talk: (on) => { mon.talk(on); talking = on; },
    mouth: () => mon.mouth(),
  };
  const monShadow = (() => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 128;
    const g2 = cv.getContext('2d'), r = g2.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, 'rgba(90,30,130,.85)'); r.addColorStop(0.45, 'rgba(90,30,130,.45)'); r.addColorStop(1, 'rgba(90,30,130,0)');
    g2.fillStyle = r; g2.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(cv);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.1), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.42 }));
    m.rotation.x = -PI / 2; m.renderOrder = 1;
    scene.add(m);
    return m;
  })();
}

// ── boot (the clay meshes take a moment; the loading dots show meanwhile) ──
async function boot() {
  await document.fonts.load('800 40px Baloo2').catch(() => {});
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  stage = buildStage(scene);
  machine = buildMachine(renderer);
  machine.group.position.copy(MACHINE_AT);
  scene.add(machine.group);
  // the monster: 3D clay after the user's references (js/monster.js) — sits & waves, claps, jumps up, thumbs up
  if (MONSTER) buildMonsterIn();
  else monster = { idle() {}, clap() {}, cheer() {}, update() {}, voice() {}, render() {}, talk: (on) => { talking = on; }, mouth: () => 0 };
  fx = buildFx(scene);
  confetti = buildConfetti($('#confetti'));
  layout();
  placeCamera();
  machine.setLetters(ballLetters(lesson()));
  A.preload(lesson().words.map((w) => w.w));
  lesson().words.forEach((w) => wordSvg(w.w));
  backBtn.classList.add('hide');
  cardBtns(false);
  renderer.compile(scene, camera);
  state = 'gate';
  startBtn.classList.add('hide');
  prevBtn.classList.add('hide'); nextBtn.classList.add('hide');
  monster.idle();
  if (!HOWTO || qs.has('nointro')) {
    state = 'ready'; startBtn.classList.remove('hide'); prevBtn.classList.remove('hide'); nextBtn.classList.remove('hide'); startBtn.classList.add('idle');
    if (!qs.has('nointro')) A.bgm(true);           // the music as the page opens (or from the first touch if the browser holds sound)
  } else setTimeout(() => playIntro(), 700);
  requestAnimationFrame((t) => { last = t; frame(t); });
  setTimeout(() => { $('#loading').classList.add('gone'); }, 120);
  if (DEBUG) Object.assign(window, { WG: { spin, goBack, step, pickLesson, pickWord, playIntro, endIntro, state: () => state, machine, monster, camera, scene, audio: A } });
}
boot();
