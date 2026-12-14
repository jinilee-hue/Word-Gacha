// Word Gacha — the gacha machine of the reference renders: a clear glass globe full of two-tone capsule balls with
// white letters, a mint-teal clay base with the ball chute in front and a yellow turn knob on the right, a coral
// foot plate, a teal lid with a little dome. Balls are simulated (spheres in an ellipsoid) when the knob turns.
// Local units: y = 0 on the stage top. API: see the return value of buildMachine().
import * as THREE from 'three';
import { SDF, mesh } from './sdf.js';
import { GLYPHS, XH } from './ball-glyphs.js';

const { sin, cos, max, min, PI, hypot, random } = Math;
const clamp = (v, a, b) => max(a, min(b, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const lin = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
const ease = (t) => 1 - Math.pow(1 - t, 3);
const lerp = (a, b, t) => a + (b - a) * t;

export const BALL_COLS = ['#ff8dbd', '#b38bff', '#ffd645', '#66c0ff', '#78db7c', '#ff9268', '#73e0cc'];
const COL = {
  teal: lin('#74c8bf'), tealHi: lin('#8ed6ce'), chute: lin('#2a5f57'),
  chuteRim: lin('#4f9f96'), chuteBack: lin('#174540'), chuteDeep: lin('#0c2925'), floorLight: lin('#86d3c8'), floorMid: lin('#45998f'), coral: '#f39aa0',
  knob: '#f8cd3a', knobDeep: '#eab424',
};

// ── geometry ─────────────────────────────────────────────────────────────────────────────────────────────
// the plan's layout on the base (user 2026-12-08): turn knob in the middle, the chute under it, ◀ ▶ either side →
// a taller base (0.46 higher than the first build), everything above lifted with it
const BASE = { y0: 0.16, y1: 1.36, r0: 1.1, r1: 0.98, rc: 0.14 };
const GLOBE = { y: 2.51, rx: 1.3, ry: 1.17 };
const CHUTE = { w: 0.32, h: 0.52, y0: 0.17 };
export const KNOB = { y: 1.04, s: 1.08 };                 // knob centre height, size
export const ARROW = { x: 0.7, y: 0.5 };                   // ◀ ▶ on the base, either side of the chute
const frontZ = (y) => BASE.r0 + (BASE.r1 - BASE.r0) * clamp((y - BASE.y0) / (BASE.y1 - BASE.y0), 0, 1);

function fBaseShell(x, y, z) {
  const r = hypot(x, z);
  const re = frontZ(y);
  const qx = r - re + BASE.rc, qy = Math.abs(y - (BASE.y0 + BASE.y1) / 2) - (BASE.y1 - BASE.y0) / 2 + BASE.rc;
  return hypot(max(qx, 0), max(qy, 0)) + min(max(qx, qy), 0) - BASE.rc;
}
// the chute: an arch tunnel going back 0.62 with an upright back wall (user 2026-12-08 kept this first version)
// (user 2026-12-08: the opening looked flat — "원근감 느껴지게")
const CHUTE_D = 0.62;
function fChute(x, y, z) {
  const floor = CHUTE.y0 + 0.035;                         // clear of the coral foot plate
  const cy = CHUTE.y0 + CHUTE.h - CHUTE.w;
  let d2 = y < cy ? Math.abs(x) - CHUTE.w : hypot(x, y - cy) - CHUTE.w;
  d2 = SDF.smax(d2, floor - y, 0.08);                   // a soft cove where the walls meet the floor (a sharp crease running
                                                          // over the round back corner meshed into stairs)
  const back = (BASE.r0 - CHUTE_D) - z;
  // soft rounded back corner, as in the user's capture (a crisp one read as a box with a hard line — "더 어색해졌는데")
  return SDF.smax(d2, back, 0.12);
}
function fBase(x, y, z) {
  let d = fBaseShell(x, y, z);
  d = SDF.smax(d, -fChute(x, y, z), 0.06);
  // a little tray lip under the chute
  d = SDF.smin(d, SDF.roundBox(x, y, z, 0, 0.21, frontZ(0.2) - 0.02, 0.4, 0.06, 0.17, 0.05), 0.05);
  return d;
}
function baseColour(x, y, z, o, nx, ny, nz) {
  const top = smooth(1.2, 1.36, y);
  const fz = frontZ(y);
  const inHole = smooth(0.03, -0.02, fChute(x, y, z + 0.02)) * smooth(fz - 0.02, fz - 0.08, z);
  // shading inside (user 2026-12-08 "여러색과 빛이 좀 자연스럽게 음영"): ONLY from the depth (z) and the surface direction
  // (smooth normals). Colour by height drew stair lines on the round back corner (the mesh's grid showed through), and
  // a crisp corner looked like a box. Floor: light mint at the mouth with a soft pool in the middle → teal → deep at the
  // back; walls: the rim colour darkening with depth, the arch a little darker than the walls; it all meets the same deep
  // teal at the back, so the corner melts away.
  const depth = clamp((BASE.r0 - z) / CHUTE_D, 0, 1);
  const up = clamp(ny, 0, 1) ** 1.5, down = clamp(-ny, 0, 1);
  const ax = clamp(Math.abs(x) / CHUTE.w, 0, 1);
  const dWall = smooth(-0.05, 0.85, depth), dFloor = smooth(0.0, 0.95, depth);
  for (let k = 0; k < 3; k++) {
    const c = COL.teal[k] + (COL.tealHi[k] - COL.teal[k]) * top;
    const wallC = lerp(lerp(COL.chuteRim[k], COL.chuteBack[k], dWall), COL.chuteBack[k], down * 0.3);
    const fl = dFloor < 0.5 ? lerp(COL.floorLight[k], COL.floorMid[k], dFloor * 2) : lerp(COL.floorMid[k], COL.chuteBack[k], (dFloor - 0.5) * 2);
    const pool = (1 - depth) ** 2 * (1 - ax * ax) * 0.16;
    const floorC = fl + (1 - fl) * pool;
    // the back wall and the round corner face the fill light and the room's reflections (no shadow reaches them), so they
    // lit up as a pale strip across the far end: keep whatever faces out of the tunnel dark at the back
    const inside = lerp(lerp(wallC, floorC, up), COL.chuteDeep[k], clamp(nz, 0, 1) * smooth(0.45, 1, depth) * 0.75);
    o[k] = c + (inside - c) * inHole;
  }
}

function fTop(x, y, z) {               // lid disc + dome
  const r = hypot(x, z);
  let lid = SDF.roundBox(r, y, 0, 0, 3.66, 0, 0.82, 0.11, 10, 0.1);
  lid = SDF.smin(lid, SDF.roundBox(r, y, 0, 0, 3.48, 0, 0.74, 0.12, 10, 0.05), 0.06);   // collar hugging the glass
  const dome = SDF.smax(SDF.ellipsoid(x, y, z, 0, 3.74, 0, 0.46, 0.36, 0.46), 3.61 - y, 0.02);
  return SDF.smin(lid, dome, 0.08);
}
function fNeck(x, y, z) {
  const r = hypot(x, z);
  return SDF.roundBox(r, y, 0, 0, 1.41, 0, 0.92, 0.08, 10, 0.06);
}
// ◀ ▶ buttons on the base (user 2026-12-08: "기계랑 어울리는 버튼"): a coral clay disc like the foot plate, a white raised
// chevron; facing +z, centre at the origin; the left one points left (-x)
function fArrowBtn(x, y, z) {
  const r = hypot(x, y);
  let d = SDF.roundBox(r, z, 0, 0, 0.0, 0, 0.17, 0.05, 10, 0.04);
  d = SDF.smax(d, -SDF.roundBox(r, z, 0, 0, 0.07, 0, 0.125, 0.03, 10, 0.02), 0.015);     // shallow dish
  return SDF.smin(d, fChevron(x, y, z), 0.01);
}
function fChevron(x, y, z) {
  return min(SDF.capsule(x, y, z, 0.04, 0.065, 0.04, -0.035, 0, 0.04, 0.028), SDF.capsule(x, y, z, -0.035, 0, 0.04, 0.04, -0.065, 0.04, 0.028));
}
function fKnob(x, y, z) {             // knob facing +z, centre at origin
  const r = hypot(x, y);
  let d = SDF.roundBox(r, z, 0, 0, 0.04, 0, 0.25, 0.07, 10, 0.06);
  d = SDF.smax(d, -SDF.roundBox(r, z, 0, 0, 0.12, 0, 0.18, 0.03, 10, 0.02), 0.02);   // shallow dish in the face
  d = SDF.smin(d, SDF.roundBox(x, y, z, 0, 0, 0.12, 0.21, 0.06, 0.07, 0.05), 0.03);   // the grip bar
  return d;
}

// ── ball texture: two-tone equirect + a white letter on the top half (facing +z at rest) ───────────────────
// ── ball letters: the FPR basic font, Report Bold (user 2026-12-14), as outlines (js/ball-glyphs.js) ──
// Drawn flat into the ball's lat/long texture they came out squeezed — narrower towards the pole, a trapezoid, and on the
// dispensed capsule's half-spheres stretched tall (user 2026-12-14 "갸챠공에 있는 폰트들의 찌그러져보이고"). So each
// letter is drawn once into a small flat "sticker" and pasted onto the sphere: for every texel near the spot its point on
// the ball is measured from the spot centre (distance along the surface + direction) and the sticker is read there —
// the letter keeps its true shape from any side.
const BALL_TW = 512, BALL_TH = 256;                         // texture (u = longitude, v = latitude)
const LETTER_XH = 0.6;                                      // the x-height as an angle on the ball (rad)
const DECAL_PPR = BALL_TW / (2 * PI);                       // sticker pixels per radian = the texture's at the equator
const DECAL_R = 0.95;                                       // rad: the farthest a letter (and its shadow) reaches
const DECAL_N = Math.ceil(2 * DECAL_R * DECAL_PPR);
const decals = new Map();
function decalOf(ch) {                                      // the letter + its soft shadow on a transparent square
  if (decals.has(ch)) return decals.get(ch);
  const gl = GLYPHS[ch];
  let img = null;
  if (gl) {
    const cv = document.createElement('canvas'); cv.width = cv.height = DECAL_N;
    const g = cv.getContext('2d', { willReadFrequently: true }), k = LETTER_XH * DECAL_PPR / XH, path = new Path2D(gl.d);
    for (const [dx, dy, col] of [[3, 7, 'rgba(80,40,110,.2)'], [0, 3, '#ffffff']]) {
      g.save(); g.translate(DECAL_N / 2 + dx, DECAL_N / 2 + dy); g.scale(k, k); g.translate(-gl.cx, XH / 2);
      g.fillStyle = col; g.fill(path); g.restore();
    }
    img = g.getImageData(0, 0, DECAL_N, DECAL_N);
  }
  decals.set(ch, img);
  return img;
}
// which texels a spot covers and where each one reads the sticker (the same for every ball: computed once per spot).
// SphereGeometry: x = -cos φ sin θ, y = cos θ, z = sin φ sin θ; canvas x → φ (0…2π), canvas y → θ (0…π, or 0…π/2 for
// the capsule's half-spheres, whose texture covers just their half)
const spotMaps = new Map();
function spotMap(phi, theta, half) {
  const key = phi + ',' + theta + ',' + half;
  if (spotMaps.has(key)) return spotMaps.get(key);
  const st0 = sin(theta), ct0 = cos(theta);
  const c = [-cos(phi) * st0, ct0, sin(phi) * st0];
  const e = [sin(phi), 0, cos(phi)];                                      // east (reading direction)
  const n = [cos(phi) * ct0, st0, -sin(phi) * ct0];                       // north (up)
  const idx = [], xy = [], cosR = cos(DECAL_R), mid = DECAL_N / 2, span = half ? PI / 2 : PI;
  for (let y = 0; y < BALL_TH; y++) {
    const th = (y + 0.5) / BALL_TH * span, st = sin(th), ct = cos(th);
    for (let x = 0; x < BALL_TW; x++) {
      const ph = (x + 0.5) / BALL_TW * 2 * PI;
      const px = -cos(ph) * st, py = ct, pz = sin(ph) * st;
      const d = px * c[0] + py * c[1] + pz * c[2];
      if (d < cosR) continue;
      const a = px * e[0] + pz * e[2], b = px * n[0] + py * n[1] + pz * n[2];
      const ang = Math.acos(min(1, d)), r = hypot(a, b) || 1;
      idx.push(y * BALL_TW + x);
      xy.push(mid + ang * a / r * DECAL_PPR, mid - ang * b / r * DECAL_PPR);
    }
  }
  const m = { idx: Int32Array.from(idx), xy: Float32Array.from(xy) };
  spotMaps.set(key, m);
  return m;
}
function stamp(P, map, dec) {                               // bilinear read of the sticker, "over" onto the texture
  const D = dec.data, N = DECAL_N, { idx, xy } = map;
  for (let i = 0; i < idx.length; i++) {
    const fx = xy[2 * i] - 0.5, fy = xy[2 * i + 1] - 0.5, x0 = Math.floor(fx), y0 = Math.floor(fy);
    if (x0 < 0 || y0 < 0 || x0 >= N - 1 || y0 >= N - 1) continue;
    const tx = fx - x0, ty = fy - y0, o00 = (y0 * N + x0) * 4, o10 = o00 + 4, o01 = o00 + N * 4, o11 = o01 + 4;
    const w00 = (1 - tx) * (1 - ty) * D[o00 + 3], w10 = tx * (1 - ty) * D[o10 + 3], w01 = (1 - tx) * ty * D[o01 + 3], w11 = tx * ty * D[o11 + 3];
    const a = (w00 + w10 + w01 + w11) / 255;
    if (a < 0.002) continue;
    const o = idx[i] * 4;
    for (let k = 0; k < 3; k++) P[o + k] = (D[o00 + k] * w00 + D[o10 + k] * w10 + D[o01 + k] * w01 + D[o11 + k] * w11) / 255 + P[o + k] * (1 - a);
  }
}
// a ball: cA on top, cB below; the main letter faces +z at ~34° north, three more round it ('more') so most balls show
// one, as in the renders. half = the dispensed capsule's top half: all cA, its letter on the front.
function ballTexture(cA, cB, letter, more, half = false) {
  const W = BALL_TW, H = BALL_TH, cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d', { willReadFrequently: true });
  if (half) { g.fillStyle = cA; g.fillRect(0, 0, W, H); }
  else {
    g.fillStyle = cA; g.fillRect(0, 0, W, H / 2);
    g.fillStyle = cB; g.fillRect(0, H / 2, W, H / 2);
    g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(0, H / 2 - 3, W, 6);
  }
  if (letter) {
    const N = 0.31 * PI, S = 0.69 * PI;
    const spots = half ? [[PI / 2, 0.85, letter]]
      : more ? [[PI / 2, N, letter], [1.5 * PI, N, more[0]], [0, S, more[1]], [PI, S, more[2]]] : [[PI / 2, N, letter]];
    const img = g.getImageData(0, 0, W, H);
    for (const [phi, theta, ch] of spots) {
      const dec = decalOf(ch);
      if (dec) stamp(img.data, spotMap(phi, theta, half), dec);
    }
    g.putImageData(img, 0, 0);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function buildMachine(renderer) {
  const group = new THREE.Group();
  const clay = (o) => new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0, envMapIntensity: 0.6, ...o });

  const baseGeo = mesh(fBase, [-1.2, 0.1, -1.2, 1.2, 1.42, 1.36], 0.02, { color: baseColour });
  {
    // the tunnel's inside gets its own matte material: the shiny clay caught the lights on the round far corner as a pale
    // strip across the floor
    const P = baseGeo.attributes.position.array, I = baseGeo.index.array, inner = [], outer = [];
    const isIn = (v) => fChute(P[3 * v], P[3 * v + 1], P[3 * v + 2] + 0.02) < 0.03 && P[3 * v + 2] < frontZ(P[3 * v + 1]) - 0.03;
    for (let t = 0; t < I.length; t += 3) (isIn(I[t]) && isIn(I[t + 1]) && isIn(I[t + 2]) ? inner : outer).push(I[t], I[t + 1], I[t + 2]);
    const arr = new I.constructor(I.length); arr.set(outer); arr.set(inner, outer.length);
    baseGeo.setIndex(new THREE.BufferAttribute(arr, 1));
    baseGeo.clearGroups(); baseGeo.addGroup(0, outer.length, 0); baseGeo.addGroup(outer.length, inner.length, 1);
  }
  const base = new THREE.Mesh(baseGeo, [clay({ vertexColors: true }), clay({ vertexColors: true, roughness: 0.95, envMapIntensity: 0.25 })]);
  const plate = new THREE.Mesh(mesh((x, y, z) => SDF.roundBox(hypot(x, z), y, 0, 0, 0.09, 0, 1.22, 0.09, 10, 0.07),
    [-1.3, -0.02, -1.3, 1.3, 0.2, 1.3], 0.025), clay({ color: COL.coral, roughness: 0.5 }));
  const neck = new THREE.Mesh(mesh(fNeck, [-1.0, 1.3, -1.0, 1.0, 1.52, 1.0], 0.02), clay({ color: new THREE.Color().setRGB(...COL.tealHi) }));
  const top = new THREE.Mesh(mesh(fTop, [-0.95, 3.3, -0.95, 0.95, 4.14, 0.95], 0.02), clay({ color: new THREE.Color().setRGB(...COL.tealHi) }));
  for (const m of [base, plate, neck, top]) { m.castShadow = true; m.receiveShadow = true; }
  group.add(base, plate, neck, top);

  // knob on the right of the front, facing out
  const knobPivot = new THREE.Group();
  knobPivot.position.set(0, KNOB.y, frontZ(KNOB.y) - 0.03);   // centre front, facing out (plan: gacha button in the middle)
  knobPivot.scale.setScalar(KNOB.s);
  const arrowGeo = mesh(fArrowBtn, [-0.24, -0.24, -0.1, 0.24, 0.24, 0.12], 0.008, {
    color: (x, y, z, o) => {
      const white = smooth(0.012, -0.004, fChevron(x, y, z)), side = smooth(0.03, -0.03, z);
      const c = lin(COL.coral), d = lin('#de7880'), w = lin('#fffaf2');
      for (let i = 0; i < 3; i++) { const v = c[i] + (d[i] - c[i]) * side * 0.7; o[i] = v + (w[i] - v) * white; }
    },
  });
  const arrowBtns = {};
  for (const side of [-1, 1]) {
    const g = new THREE.Group();
    const r = frontZ(ARROW.y), x = side * ARROW.x, z = Math.sqrt(r * r - x * x);
    g.position.set(x, ARROW.y, z - 0.035);
    g.lookAt(x * 2, ARROW.y + 0.1, z * 2);                 // face out along the base's normal (it narrows to the top)
    const m = new THREE.Mesh(arrowGeo, clay({ vertexColors: true, roughness: 0.38 }));
    if (side > 0) m.scale.x = -1;                         // ▶
    m.castShadow = true;
    g.add(m); group.add(g);
    arrowBtns[side] = { g, m, t: -1 };
  }
  const knob = new THREE.Mesh(mesh(fKnob, [-0.36, -0.36, -0.06, 0.36, 0.36, 0.22], 0.012, {
    color: (x, y, z, o) => { const c = lin(z > 0.1 && hypot(x, y) < 0.23 ? COL.knob : COL.knobDeep); const k2 = lin(COL.knob); const t = smooth(0.0, 0.1, z); for (let i = 0; i < 3; i++) o[i] = c[i] + (k2[i] - c[i]) * t; },
  }), clay({ vertexColors: true, roughness: 0.32 }));
  knob.castShadow = true;
  knobPivot.add(knob);
  group.add(knobPivot);

  // glass globe
  // (user 2026-12-14 "갸챠 유리 테두리가 너무 어둡게"): at the edge the glass mirrored the grey studio environment → a dark
  // ring. Less mirror (no clearcoat, weaker specular) and a soft light rim instead, like glass catching the room's light.
  const glass = new THREE.MeshPhysicalMaterial({
    color: '#ffffff', metalness: 0, roughness: 0.0, transmission: 1, thickness: 0.04, ior: 1.12,
    envMapIntensity: 0.55, specularIntensity: 0.35, clearcoat: 0,
  });
  const globe = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), glass);
  globe.scale.set(GLOBE.rx, GLOBE.ry, GLOBE.rx);
  globe.position.y = GLOBE.y;
  globe.renderOrder = 2;
  group.add(globe);
  const rim = new THREE.Mesh(globe.geometry, new THREE.ShaderMaterial({
    uniforms: { strength: { value: 0.5 } },
    vertexShader: 'varying vec3 vN; varying vec3 vV; void main() { vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform float strength; varying vec3 vN; varying vec3 vV; void main() { float f = 1.0 - abs(dot(normalize(vN), normalize(vV))); gl_FragColor = vec4(1.0, 0.99, 0.97, pow(f, 2.6) * strength); }',
    transparent: true, depthWrite: false,
  }));
  rim.scale.copy(globe.scale).multiplyScalar(1.002);
  rim.position.y = GLOBE.y;
  rim.renderOrder = 3;
  group.add(rim);
  // soft window reflections on the glass (the white streaks of the renders)
  const hl = (() => {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 256;
    const g = cv.getContext('2d');
    const r = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    r.addColorStop(0, 'rgba(255,255,255,.85)'); r.addColorStop(0.45, 'rgba(255,255,255,.35)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 256, 256);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const hlMat = new THREE.MeshBasicMaterial({ map: hl, transparent: true, depthWrite: false, opacity: 0.3 });
  const streak = new THREE.Mesh(new THREE.SphereGeometry(1.012, 32, 24, PI * 0.3, PI * 0.12, PI * 0.18, PI * 0.34), hlMat);
  streak.scale.set(GLOBE.rx, GLOBE.ry, GLOBE.rx); streak.position.y = GLOBE.y;
  const dot = new THREE.Mesh(new THREE.SphereGeometry(1.012, 16, 12, PI * 0.64, PI * 0.08, PI * 0.2, PI * 0.1), hlMat);
  dot.scale.copy(streak.scale); dot.position.y = GLOBE.y;
  streak.renderOrder = dot.renderOrder = 3;
  group.add(streak, dot);

  // ── balls ──
  const R = 0.25, N = 40;
  const ballGeo = new THREE.SphereGeometry(R, 40, 28);
  const balls = [];
  const IN = { rx: GLOBE.rx - 0.07 - R, ry: GLOBE.ry - 0.07 - R, floor: 1.56 + R };
  function makeBall(letter, more) {
    let a = BALL_COLS[(random() * BALL_COLS.length) | 0], b;
    do b = BALL_COLS[(random() * BALL_COLS.length) | 0]; while (b === a);
    const m = new THREE.Mesh(ballGeo, new THREE.MeshStandardMaterial({ map: ballTexture(a, b, letter, more), roughness: 0.3, metalness: 0, envMapIntensity: 0.6 }));
    m.castShadow = true;
    return m;
  }
  function setLetters(letters) {
    for (const b of balls) { group.remove(b.m); b.m.material.map.dispose(); b.m.material.dispose(); }
    balls.length = 0;
    for (let i = 0; i < N; i++) {
      const m = makeBall(letters[i % letters.length], [1, 2, 3].map((k) => letters[(i * 7 + k * 5) % letters.length]));
      const p = new THREE.Vector3((random() - 0.5) * 1.6, GLOBE.y - 0.4 + random() * 1.3, (random() - 0.5) * 1.6);
      m.position.copy(p);
      // most letters face the front-ish, some turned away (like the renders)
      m.rotation.set((random() - 0.5) * 1.6, (random() - 0.5) * 2.6 + (random() < 0.3 ? PI : 0), (random() - 0.5) * 1.2);
      group.add(m);
      balls.push({ m, v: new THREE.Vector3(), hidden: false });
    }
    settle(600);
    // the drawn capsules on the floor: the lesson's own letter (the commonest one) in front, another one behind
    const count = {};
    for (const l of letters) count[l] = (count[l] || 0) + 1;
    const byUse = Object.keys(count).sort((a, b) => count[b] - count[a]);
    skinDecor([byUse[0], byUse[1] || byUse[0]]);
  }

  // simple sphere physics in the globe
  const tmp = new THREE.Vector3(), ax = new THREE.Vector3(), q = new THREE.Quaternion();
  let stir = 0, active = 0, spinDir = 1, swirlT = 0;
  function step(dt) {
    // ◀ ▶ (user 2026-12-08 "좌우버튼 눌러도 뭐 바뀌는게 없어서"): for a moment the balls go round that way, low and together
    // the way stays the last arrow's after the push too (it used to fall back to the left: "조금 돌다가 다시 왼쪽으로 도는데")
    const sw = swirlT > 0, dir = spinDir, spin = sw ? 10 : 7, jit = sw ? 4 : 9, lift = sw ? 0.3 : 1;
    const g = -9.8;
    for (const b of balls) {
      if (b.hidden) continue;
      b.v.y += g * dt;
      if (stir > 0) {
        const p = b.m.position;
        // a swirling paddle: round the vertical axis + lift from below
        b.v.x += (-p.z * spin * dir + (random() - 0.5) * jit) * dt * stir;
        b.v.z += (p.x * spin * dir + (random() - 0.5) * jit) * dt * stir;
        b.v.y += (16 + random() * 10) * dt * stir * lift * smooth(GLOBE.y + 0.4, GLOBE.y - 0.6, p.y);
      }
      b.v.multiplyScalar(1 - 0.6 * dt);
      b.m.position.addScaledVector(b.v, dt);
    }
    for (let i = 0; i < balls.length; i++) {
      const A = balls[i]; if (A.hidden) continue;
      for (let j = i + 1; j < balls.length; j++) {
        const B = balls[j]; if (B.hidden) continue;
        tmp.subVectors(B.m.position, A.m.position);
        const d = tmp.length(), o = 2 * R - d;
        if (o > 0 && d > 1e-6) {
          tmp.multiplyScalar(1 / d);
          A.m.position.addScaledVector(tmp, -o / 2);
          B.m.position.addScaledVector(tmp, o / 2);
          const rv = tmp.dot(ax.subVectors(B.v, A.v));
          if (rv < 0) { const imp = -(1.3) * rv / 2; A.v.addScaledVector(tmp, -imp); B.v.addScaledVector(tmp, imp); }
        }
      }
    }
    for (const b of balls) {
      if (b.hidden) continue;
      const p = b.m.position;
      const ux = p.x / IN.rx, uy = (p.y - GLOBE.y) / IN.ry, uz = p.z / IN.rx;
      const l = Math.sqrt(ux * ux + uy * uy + uz * uz);
      if (l > 1) {
        p.set(p.x / l, GLOBE.y + (p.y - GLOBE.y) / l, p.z / l);
        const n = tmp.set(ux, uy, uz).normalize();
        const vn = b.v.dot(n);
        if (vn > 0) b.v.addScaledVector(n, -1.4 * vn);
        b.v.multiplyScalar(0.97);
      }
      if (p.y < IN.floor) { p.y = IN.floor; if (b.v.y < 0) b.v.y *= -0.3; b.v.x *= 0.9; b.v.z *= 0.9; }
      // roll
      const sp = Math.hypot(b.v.x, b.v.z);
      if (sp > 0.05) {
        ax.set(b.v.z, 0, -b.v.x).normalize();
        q.setFromAxisAngle(ax, sp * dt / R);
        b.m.quaternion.premultiply(q);
      }
    }
  }
  function settle(n) { for (let i = 0; i < n; i++) step(1 / 120); for (const b of balls) b.v.set(0, 0, 0); }

  // ── the dispensed capsule (two halves) ──
  const CR = 0.3;
  const cap = new THREE.Group();
  const halfGeoTop = new THREE.SphereGeometry(CR, 48, 24, 0, PI * 2, 0, PI / 2);
  const halfGeoBot = new THREE.SphereGeometry(CR, 48, 24, 0, PI * 2, PI / 2, PI / 2);
  const inMat = new THREE.MeshStandardMaterial({ color: '#fff6fb', roughness: 0.5, side: THREE.BackSide, envMapIntensity: 0.5 });
  const capTop = new THREE.Group(), capBot = new THREE.Group();
  let capMatTop = null, capMatBot = null;
  const lipGeo = new THREE.TorusGeometry(CR * 0.985, 0.018, 8, 64);
  function capsuleSkin(cA, cB, letter) {
    for (const g of [capTop, capBot]) while (g.children.length) g.remove(g.children[0]);
    capMatTop?.map?.dispose(); capMatTop?.dispose(); capMatBot?.dispose();
    // each half is its own colour (the half-spheres' texture covers just their half: one shared ball texture showed both
    // colours on each half and the letter stretched tall)
    capMatTop = new THREE.MeshStandardMaterial({ map: ballTexture(cA, cB, letter, null, true), roughness: 0.25, envMapIntensity: 0.8 });
    capMatBot = new THREE.MeshStandardMaterial({ color: cB, roughness: 0.25, envMapIntensity: 0.8 });
    const t1 = new THREE.Mesh(halfGeoTop, capMatTop), t2 = new THREE.Mesh(halfGeoTop, inMat);
    t2.scale.setScalar(0.97);
    const b1 = new THREE.Mesh(halfGeoBot, capMatBot), b2 = new THREE.Mesh(halfGeoBot, inMat);
    b2.scale.setScalar(0.97);
    const l1 = new THREE.Mesh(lipGeo, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4 }));
    l1.rotation.x = PI / 2;
    const l2 = l1.clone();
    capTop.add(t1, t2, l1); capBot.add(b1, b2, l2);
    for (const m of [t1, b1]) m.castShadow = true;
  }
  cap.add(capTop, capBot);
  cap.visible = false;
  group.add(cap);

  // ── capsules already drawn, lying on the stage at the right (user 2026-12-08 "우측 바닥이 너무 허전해서") ──
  // two closed ones (the globe balls' skin, letters of the lesson) + one popped open in two halves; machine-local, y 0 = stage
  const DR = 0.27;
  const decor = new THREE.Group();
  const lipMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4 });
  const dLip = new THREE.TorusGeometry(DR * 0.995, 0.016, 8, 56);
  const dBall = new THREE.SphereGeometry(DR, 40, 28);
  const closed = [
    { at: [2.15, 0.9], rot: [-0.25, -0.55, 0.35], s: 1, cols: ['#ff8dbd', '#ffd645'] },
    { at: [1.8, 0.15], rot: [0.2, -0.9, -0.5], s: 0.86, cols: ['#66c0ff', '#78db7c'] },
  ].map((c) => {
    const g = new THREE.Group();
    const m = new THREE.Mesh(dBall, new THREE.MeshStandardMaterial({ roughness: 0.3, envMapIntensity: 0.6 }));
    const l = new THREE.Mesh(dLip, lipMat); l.rotation.x = PI / 2;
    g.add(m, l); g.rotation.set(...c.rot); g.scale.setScalar(c.s);
    g.position.set(c.at[0], DR * c.s, c.at[1]);
    m.castShadow = true;
    decor.add(g);
    return { mesh: m, cols: c.cols };
  });
  {
    // the popped one: the bottom cup sitting upright (a little tilted), the top dome tipped over beside it, its opening up
    const shell = (geo, col) => {
      const g = new THREE.Group(), o = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: col, roughness: 0.3, envMapIntensity: 0.6 }));
      const i = new THREE.Mesh(geo, inMat); i.scale.setScalar(0.96);
      const l = new THREE.Mesh(dLip, lipMat); l.rotation.x = PI / 2;
      o.castShadow = true; g.add(o, i, l); return g;
    };
    const cup = shell(new THREE.SphereGeometry(DR, 40, 20, 0, PI * 2, PI / 2, PI / 2), '#b38bff');
    cup.position.set(2.85, DR, 0.35); cup.rotation.set(0.15, 0, -0.18);
    const dome = shell(new THREE.SphereGeometry(DR, 40, 20, 0, PI * 2, 0, PI / 2), '#ff9268');
    dome.position.set(3.3, DR, 0.8); dome.rotation.set(0.3, -0.5, -2.05);
    decor.add(cup, dome);
  }
  // contact shadows where things touch the floor — the only shadows on it, like the picture's counter and pots (user
  // 2026-12-08 "그림자는?"; 2026-12-14 "바닥에 있는 갸챠 그림자도 어색한거 같은데"): darkest right at the touch, gone a
  // short way out, warm. (The old wide blob, nudged aside, plus the sun's long shadow left the capsules looking afloat.)
  {
    const blobTex = (stops) => {
      const cv = document.createElement('canvas'); cv.width = cv.height = 128;
      const g2 = cv.getContext('2d'), r = g2.createRadialGradient(64, 64, 0, 64, 64, 64);
      for (const [t, a] of stops) r.addColorStop(t, `rgba(92,56,64,${a})`);
      g2.fillStyle = r; g2.fillRect(0, 0, 128, 128);
      return new THREE.CanvasTexture(cv);
    };
    const blobGeo = new THREE.PlaneGeometry(1, 1);
    const ballTex = blobTex([[0, 0.95], [0.3, 0.7], [0.62, 0.22], [1, 0]]);     // a ball: one contact point
    for (const o of [...decor.children]) {            // a copy: the blobs are added to the same group
      const k = o.scale.x, open = !o.children.some((c) => c.geometry === dBall);
      const m = new THREE.Mesh(blobGeo, new THREE.MeshBasicMaterial({ map: ballTex, transparent: true, depthWrite: false, opacity: open ? 0.5 : 0.62 }));
      m.rotation.x = -PI / 2; m.renderOrder = 1;
      m.scale.set(DR * 2.4 * k, DR * 2.2 * k, 1);
      m.position.set(o.position.x + 0.02, 0.006, o.position.z + 0.01);
      decor.add(m);
    }
    // the machine's coral foot (radius 1.22, rounded under): dark all along its rim, fading within ~0.35 outside it
    const footTex = blobTex([[0, 0.8], [0.74, 0.7], [0.84, 0.32], [1, 0]]);
    const under = new THREE.Mesh(blobGeo, new THREE.MeshBasicMaterial({ map: footTex, transparent: true, depthWrite: false, opacity: 0.45 }));
    under.rotation.x = -PI / 2; under.renderOrder = 1;
    under.scale.set(3.2, 3.2, 1);
    under.position.set(0.02, 0.004, 0.02);
    group.add(under);
  }
  group.add(decor);
  function skinDecor(letters) {
    closed.forEach((c, i) => {
      c.mesh.material.map?.dispose();
      c.mesh.material.map = ballTexture(c.cols[0], c.cols[1], letters[i] || 'a');
      c.mesh.material.needsUpdate = true;
    });
  }

  // ── public ──
  let knobSpin = 0, knobT = -1, knobFrom = 0, knobDur = 1, glow = 0, hold = 0;
  const glowRing = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.035, 12, 64),
    new THREE.MeshBasicMaterial({ color: '#fff3a8', transparent: true, opacity: 0, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }));   // additive, alpha kept (see fx.js)
  glowRing.position.z = 0.1;
  knobPivot.add(glowRing);

  function update(t, dt) {
    if (hold > 0) { stir = max(stir, hold); active = max(active, 0.5); }   // START pressed: balls keep tumbling
    for (const k of [-1, 1]) { const ab = arrowBtns[k]; if (ab.t >= 0) { ab.t += dt; ab.m.position.z = -0.045 * sin(min(1, ab.t / 0.22) * PI); if (ab.t > 0.22) { ab.t = -1; ab.m.position.z = 0; } } }
    swirlT = max(0, swirlT - dt);
    if (active > 0) {
      const sub = 3;
      for (let i = 0; i < sub; i++) step(min(dt, 1 / 30) / sub);
      active -= dt;
      stir = max(0, stir - dt * 0.9);
    }
    if (knobT >= 0) {
      knobT += dt;
      const k = min(1, knobT / knobDur);
      knob.rotation.z = -knobSpin - (knobFrom + ease(k) * (PI * 2 - knobFrom));
      if (k >= 1) { knobSpin += PI * 2; knobT = -1; }
    }
    glowRing.material.opacity = 0 * glow;
    glowRing.scale.setScalar(1 + 0.08 * sin(t * 6));
  }

  return {
    group, update, setLetters, capsule: cap, capTop, capBot, CR, globe,
    knobWorld: (v) => knobPivot.getWorldPosition(v),
    knobRadius: 0.25 * KNOB.s,
    // ◀ ▶ spots on the curved base face (side -1 / +1), machine-local → world
    arrowWorld: (v, side) => { const r = frontZ(ARROW.y); v.set(side * ARROW.x, ARROW.y, Math.sqrt(r * r - ARROW.x * ARROW.x)); return group.localToWorld(v); },
    globeWorld: (v) => { v.set(0, GLOBE.y, 0); return group.localToWorld(v); },
    chuteWorld: (v) => { v.set(0, 0.36, frontZ(0.3) + 0.1); return group.localToWorld(v); },
    knobMesh: knob, hitMeshes: [base, globe, knob, top, neck, plate],
    setGlow: (v) => { glow = v; },
    // finish one full clockwise turn from where a hand left the knob (a0 rad), stirring the balls hard
    turn(a0 = 0) { knobFrom = min(a0, PI * 2); knobDur = max(0.35, 1.0 * (1 - knobFrom / (PI * 2))); knobT = 0; stir = 1.1; active = 2.6; },
    setKnob(a) { if (knobT < 0) knob.rotation.z = -knobSpin - a; },     // a hand turning it (rad, clockwise)
    stirHold(v) { hold = v; },
    pressArrow(side) { arrowBtns[side].t = 0; },
    arrowMeshes: () => [arrowBtns[-1].m, arrowBtns[1].m],
    jiggle() { stir = 0.35; active = max(active, 1.2); },
    // dir +1 = the front balls run to the LEFT (◀), -1 = to the right (▶)
    swirl(dir) { spinDir = dir; swirlT = 1.3; stir = max(stir, 0.95); active = max(active, 2.2); },
    // hide the lowest ball (it went down the chute); bring it back later
    takeBall() {
      let low = null;
      for (const b of balls) if (!b.hidden && (!low || b.m.position.y < low.m.position.y)) low = b;
      if (low) { low.hidden = true; low.m.visible = false; }
      return low;
    },
    returnBall(b) {
      if (!b) return;
      b.hidden = false; b.m.visible = true;
      b.m.position.set((random() - 0.5) * 0.4, GLOBE.y + 0.8, (random() - 0.5) * 0.4);
      b.v.set(0, -1, 0); active = max(active, 1.5);
    },
    capsuleSkin,
    frontZ,
  };
}
