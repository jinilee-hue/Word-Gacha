// Word Gacha — the blue monster of the user's references (Word Gacha_game.png standing, Word Gacha_intro.png sitting,
// the intro video for the moves), rebuilt in 3D clay (user 2026-12-08: the video cut-out breaks on big screens;
// "정말 동일하게 디테일 놓치지 말고"). Measured on the 2752-px renders (W = body width):
//   body = a tall round-topped column, straight sides, H ≈ 1.35 W (top → shorts bottom), oval in plan (depth ≈ .82 W)
//   shorts = the lowest 25 % of H, top edge almost level (a slight dip at the front), wrapping under the body
//   belly = light oval, top at 51 % down, ½ W wide, its bottom under the shorts
//   eyes = 25 % down, ±.16 W, small black ovals with a catch-light; nose = purple, just below the eyes
//   cheeks = pink ovals outside / below the eyes; mouth = a "D" .3 W wide, tongue in the lower half, two fangs
//   (closed: a wide smile line + one fang at its left)
//   horns = cream, thick base on the dome's corners, three rings, out → up → in; tuft = three short round sprouts
//   ears = leaves at eye height, out and up ~30°, cupped, deeper blue inside; legs = stubby columns .29 W thick
//   arms = thick, shoulder at 40 % down, an elbow, a round hand with four short fingers + thumb (or a fist + thumb up)
// Feet at y = 0 when standing. API: group, update(dt), play(idle | clap | cheer | thumbs), pose / target, current().
import * as THREE from 'three';
import { SDF, mesh } from './sdf.js';

const { sin, cos, max, min, PI, hypot, abs, sqrt } = Math;
const clamp = (v, a, b) => max(a, min(b, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const lin = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };

const W = 1.36;                                     // body width
export const SHAPE = {
  y0: 0.4, y1: 2.24, rx: 0.68, rz: 0.56, rr: 0.6, taper: 0.1,   // body column: bottom, top, half width/depth, edge round
  waist: 0.86, dip: 0.015,
  belly: { y: 1.04, rx: 0.34, ry: 0.27 },
  eye: { x: 0.2, y: 1.84, rx: 0.05, ry: 0.054 },
  nose: { y: 1.765 }, cheek: { x: 0.33, y: 1.66 }, mouth: { top: 1.585, h: 0.135, w: 0.185 },   // eye → mouth gap as the render (user 2026-12-08)
  horn: [[0.36, 2.04, 0.06, 0.15], [0.48, 2.15, 0.04, 0.125], [0.545, 2.28, 0.02, 0.095], [0.53, 2.42, 0.0, 0.055]],
  ear: { a: [0.57, 1.77, -0.03], b: [0.84, 1.98, -0.05], r1: 0.175, r2: 0.085 },
  hip: { x: 0.33, y: 0.5 }, leg: { len: 0.4, r: 0.195 },
  shoulder: { x: 0.58, y: 1.4 },
};
const S = SHAPE;
// colours sampled from the renders (lit mid-tones), set a little darker / less saturated for this scene's light
const C = {
  skin: lin('#4ea2cf'), skinDeep: lin('#3a88b7'), belly: lin('#8cbfd7'), earIn: lin('#3c86b4'),
  pants: lin('#eaa23b'), pantsDeep: lin('#cc8420'), horn: lin('#dcb183'), hornTip: lin('#e9cda0'), hornRing: lin('#b08654'),
  eye: '#2a2230', nose: '#7a74c6', cheek: '#e08ea9', mouth: '#4b4657', mouthEdge: '#352f40', tongue: '#de6a87', tooth: '#f2ecf3', line: '#17131d',
};

// ── SDF pieces ───────────────────────────────────────────────────────────────────────────────────────────
// the body: an elliptic column with rounded top & bottom edges (straight sides, broad dome), a touch narrower up top
function fColumn(x, y, z, grow = 0) {
  const t = clamp((y - S.y0) / (S.y1 - S.y0), 0, 1);
  const k = 1 - S.taper * t;
  const rx = S.rx * k + grow, rz = S.rz * k + grow;
  const q = (hypot(x / rx, z / rz) - 1) * min(rx, rz);
  const cy = (S.y0 + S.y1) / 2, hh = (S.y1 - S.y0) / 2 + grow;
  const dx = q + S.rr, dy = abs(y - cy) - hh + S.rr;
  return min(max(dx, dy), 0) + hypot(max(dx, 0), max(dy, 0)) - S.rr;
}
function fTuft(x, y, z) {                           // three short rounded lobes, the middle one taller (render)
  const top = S.y1 - 0.02;
  let d = SDF.ellipsoid(x, y, z, 0, top + 0.07, 0.07, 0.06, 0.1, 0.055);
  d = SDF.smin(d, SDF.ellipsoid(x, y, z, -0.1, top + 0.035, 0.065, 0.055, 0.08, 0.05), 0.03);
  d = SDF.smin(d, SDF.ellipsoid(x, y, z, 0.1, top + 0.035, 0.065, 0.055, 0.08, 0.05), 0.03);
  return d;
}
const fBody = (x, y, z) => SDF.smin(fColumn(x, y, z), fTuft(x, y, z), 0.05);
const waistY = (x, z) => S.waist - S.dip * smooth(0.15, 0.55, z / S.rz) * (1 - smooth(0.25, 0.7, abs(x) / S.rx));
function fPants(x, y, z) { return SDF.smax(fColumn(x, y, z, 0.028), y - waistY(x, z), 0.02); }

function fLeg(x, y, z) {                            // a stubby column down from the hip pivot, round foot, flat sole
  let d = SDF.capsule(x, y, z, 0, 0.06, 0, 0, -S.leg.len + 0.12, 0.01, S.leg.r);
  d = SDF.smin(d, SDF.ellipsoid(x, y, z, 0, -S.leg.len + 0.06, 0.045, 0.21, 0.1, 0.235), 0.07);
  return SDF.smax(d, -(y + S.leg.len - 0.0), 0.025);
}
const nrm = (v) => { const l = hypot(...v); return v.map((c) => c / l); };
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const addv = (a, b, k = 1) => a.map((c, i) => c + b[i] * k);
function fEllipsoidFrame(x, y, z, c, U, Sd, N, ru, rs, rn) {   // ellipsoid with axes U, Sd, N
  const d = [x - c[0], y - c[1], z - c[2]];
  const q = (v) => d[0] * v[0] + d[1] * v[1] + d[2] * v[2];
  return SDF.ellipsoid(q(U), q(Sd), q(N), 0, 0, 0, ru, rs, rn);
}
// ears (render): a broad leaf from the side of the head at eye height, out & up ~40°, a soft (not needle) tip, a thick rim
// round a big bowl that faces forward — the bowl is a deeper blue
const EAR_AX = (() => { const a = S.ear.a, b = S.ear.b; return nrm([b[0] - a[0], b[1] - a[1], 0]); })();
const EAR_SX = [-EAR_AX[1], EAR_AX[0], 0];
const EAR_CUP = () => { const a = S.ear.a, b = S.ear.b; return [lerp(a[0], b[0], 0.5) + 0.01, lerp(a[1], b[1], 0.5), a[2] + 0.075]; };
function fEarCup(x, y, z) { return fEllipsoidFrame(x, y, z, EAR_CUP(), EAR_AX, EAR_SX, [0, 0, 1], 0.13, 0.09, 0.085); }
const EAR_S = 0.72;                                  // overall ear size (user 2026-12-08: keep them small)
function fEar(x0, y0, z0) {
  const a0 = S.ear.a, x = a0[0] + (x0 - a0[0]) / EAR_S, y = a0[1] + (y0 - a0[1]) / EAR_S, z = a0[2] + (z0 - a0[2]) / EAR_S;
  return fEarRaw(x, y, z) * EAR_S;
}
function fEarCupS(x0, y0, z0) {
  const a0 = S.ear.a;
  return fEarCup(a0[0] + (x0 - a0[0]) / EAR_S, a0[1] + (y0 - a0[1]) / EAR_S, a0[2] + (z0 - a0[2]) / EAR_S) * EAR_S;
}
function fEarRaw(x, y, z) {
  const th = 1.6, zz = (z - S.ear.a[2]) * th + S.ear.a[2];
  let d = SDF.roundCone(x, y, zz, ...S.ear.a, ...S.ear.b, S.ear.r1, S.ear.r2) / th;
  return SDF.smax(d, -fEarCup(x, y, z), 0.02);
}
const HORN = (() => {                              // right horn: out from the dome's corner, up, tip turning in
  const p0 = [0.36, 2.02, 0.05], p1 = [0.62, 2.12, 0.03], p2 = [0.56, 2.4, 0.0];
  const pts = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12, u = 1 - t;
    pts.push([u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0], u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1],
      u * u * p0[2] + 2 * u * t * p1[2] + t * t * p2[2], 0.16 * (1 - t) ** 0.8 + 0.035 * t, t]);
  }
  return pts;
})();
function fHorn(x, y, z) {
  let d = 1e9;
  for (let i = 0; i < HORN.length - 1; i++) {
    const a = HORN[i], b = HORN[i + 1];
    d = min(d, SDF.roundCone(x, y, z, a[0], a[1], a[2], b[0], b[1], b[2], a[3], b[3]));
  }
  return d;
}
function hornAlong(x, y, z) {                       // 0..1 along the horn (nearest curve point, for the colour)
  let best = 1e9, t = 0;
  for (let i = 0; i < HORN.length - 1; i++) {
    const a = HORN[i], b = HORN[i + 1], ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const L2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2;
    const k = clamp(((x - a[0]) * ab[0] + (y - a[1]) * ab[1] + (z - a[2]) * ab[2]) / L2, 0, 1);
    const d = (x - a[0] - ab[0] * k) ** 2 + (y - a[1] - ab[1] * k) ** 2 + (z - a[2] - ab[2] * k) ** 2;
    if (d < best) { best = d; t = a[4] + (b[4] - a[4]) * k; }
  }
  return t;
}
// ── arms (render): thick sausage arms tapering a little to the wrist, a mitten palm, four short round finger nubs fanned
// at the end and a thumb nub on the inner side; the thumbs-up hand is a fist with the thumb straight up. Each pose is ONE
// SDF lump (shoulder buried in the body → no seam), right arm in its shoulder's frame: +x out, +y up, +z forward.
const cap = (x, y, z, a, b, r) => SDF.capsule(x, y, z, a[0], a[1], a[2], b[0], b[1], b[2], r);
// arm (render): ONE thick sausage from the shoulder to the wrist along a gentle curve — no elbow kink — tapering a little
// (r .15 → .125, about the legs' thickness), a round palm a touch wider than the wrist, four short fat finger nubs
// fanned on top with small gaps, a thumb nub low on the inner side. c = the curve's pull (bezier control), w = wrist,
// u = the hand's up, n = the palm's facing, t = the thumb's side. Shoulder frame: +x out, +y up, +z forward.
export const ARMS = {
  wave:   { c: [0.24, 0.04, 0.04], w: [0.36, 0.34, 0.07], u: [0.2, 1, 0.05], n: [0.05, 0.05, 1], t: [-1, 0.15, 0.1], hand: 'open' },
  cheer:  { c: [0.27, 0.03, 0.04], w: [0.44, 0.27, 0.07], u: [0.45, 1, 0.05], n: [-0.05, -0.1, 1], t: [-0.9, 0.3, 0.1], hand: 'open' },
  hang:   { c: [0.2, -0.4, 0.0], w: [0.18, -0.72, 0.2], u: [0.05, -0.6, 0.8], n: [0.95, 0, 0.2], t: [0, 0.3, 1], hand: 'open' },
  clap:   { c: [0.16, -0.4, 0.34], w: [-0.36, -0.12, 0.64], u: [-0.1, 0.9, 0.4], n: [-1, 0, 0.1], t: [0, 0.3, 1], hand: 'open' },
  thumbs: { c: [0.16, -0.34, 0.16], w: [0.1, -0.22, 0.5], u: [-0.1, 0.05, 1], n: [-1, 0, 0.1], t: [0, 1, 0], hand: 'fist' },
};
const ARM_R0 = 0.15, ARM_R1 = 0.112, P0 = [-0.14, 0.02, 0];
function bez(a, c, b, t) { const u = 1 - t; return [0, 1, 2].map((i) => u * u * a[i] + 2 * u * t * c[i] + t * t * b[i]); }
// the hand (render): the wrist narrows, then a FLAT paddle palm ~1.35× the wrist's width (its back and palm faces read as
// faces), four short fat fingers fanned off its top edge with clear gaps, a thumb sticking out low on the inner side
function fHand(x, y, z, c, U, Sd, N, T) {
  let d = fEllipsoidFrame(x, y, z, c, U, Sd, N, 0.12, 0.15, 0.068);                  // the paddle
  let f = 1e9;
  for (const k of [-0.112, -0.038, 0.038, 0.112]) {
    const a = addv(addv(c, U, 0.075), Sd, k * 0.95), b = addv(addv(c, U, 0.135), Sd, k * 1.2);
    f = min(f, cap(x, y, z, a, b, 0.04));
  }
  d = SDF.smin(d, f, 0.02);
  const th = cap(x, y, z, addv(addv(c, T, 0.1), U, -0.045), addv(addv(c, T, 0.185), U, 0.005), 0.04);
  return SDF.smin(d, th, 0.025);
}
function armSDF(v) {
  const U = nrm(v.u), N0 = nrm(v.n), Sd = nrm(crs(N0, U)), N = crs(U, Sd), T = nrm(v.t);
  const pts = []; for (let i = 0; i <= 10; i++) pts.push(bez(P0, v.c, v.w, i / 10));
  const c = addv(v.w, U, 0.1);
  return (x, y, z) => {
    let d = 1e9;
    for (let i = 0; i < 10; i++) {
      const a = pts[i], b = pts[i + 1], ra = ARM_R0 + (ARM_R1 - ARM_R0) * i / 10, rb = ARM_R0 + (ARM_R1 - ARM_R0) * (i + 1) / 10;
      d = min(d, SDF.roundCone(x, y, z, ...a, ...b, ra, rb));
    }
    if (v.hand === 'open') return SDF.smin(d, fHand(x, y, z, c, U, Sd, N, T), 0.035);
    let h = fEllipsoidFrame(x, y, z, addv(v.w, U, 0.08), U, Sd, N, 0.11, 0.125, 0.1);   // fist
    for (const k of [-0.066, -0.022, 0.022, 0.066]) h = SDF.smin(h, SDF.sphere(x, y, z, ...addv(addv(v.w, U, 0.17), Sd, k), 0.038), 0.012);
    h = SDF.smin(h, cap(x, y, z, addv(addv(v.w, U, 0.08), T, 0.06), addv(addv(v.w, U, 0.08), T, 0.19), 0.042), 0.025);
    return SDF.smin(d, h, 0.035);
  };
}
function armBox(v) {
  const pts = [P0, v.c, v.w, addv(v.w, nrm(v.u), 0.32)];
  const lo = [0, 1, 2].map((i) => min(...pts.map((p) => p[i])) - 0.28), hi = [0, 1, 2].map((i) => max(...pts.map((p) => p[i])) + 0.28);
  return [...lo, ...hi];
}

function surfZ(x, y) {
  let a = 0, b = 1.2;
  for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (fBody(x, y, m) < 0) a = m; else b = m; }
  return a;
}
function bodyColour(x, y, z, o, nx, ny, nz) {
  const e = hypot(x / S.belly.rx, (y - S.belly.y) / S.belly.ry);
  const fb = (1 - smooth(0.93, 1.03, e)) * smooth(0.15, 0.45, nz);
  const fd = 1 - smooth(0.4, 1.2, y);
  for (let k = 0; k < 3; k++) { const c = C.skin[k] + (C.skinDeep[k] - C.skin[k]) * fd * 0.45; o[k] = c + (C.belly[k] - c) * fb; }
}

export function buildMonster() {
  let mouthMaps = null, openMouth = null;
  const looks = [];
  const group = new THREE.Group();
  const root = new THREE.Group(); group.add(root);          // hop / lean / sit drop
  const body = new THREE.Group(); root.add(body);
  const clay = (o) => new THREE.MeshStandardMaterial({ roughness: 0.46, metalness: 0, envMapIntensity: 0.6, ...o });
  const skinMat = clay({ color: new THREE.Color().setRGB(...C.skin) });
  const add = (parent, geo, mat) => { const m = new THREE.Mesh(geo, mat); parent.add(m); return m; };

  add(body, mesh(fBody, [-0.82, 0.3, -0.7, 0.82, 2.46, 0.7], 0.018, { color: bodyColour }), clay({ vertexColors: true }));
  add(body, mesh(fPants, [-0.78, 0.32, -0.66, 0.78, 0.98, 0.66], 0.016, {
    color: (x, y, z, o) => { const t = smooth(0.8, 0.45, y) * 0.4; for (let k = 0; k < 3; k++) o[k] = C.pants[k] + (C.pantsDeep[k] - C.pants[k]) * t; },
  }), clay({ vertexColors: true, roughness: 0.55 }));

  const hornGeo = mesh(fHorn, [0.18, 1.82, -0.2, 0.8, 2.56, 0.24], 0.009, {
    color: (x, y, z, o) => {
      const t = hornAlong(x, y, z);
      for (let k = 0; k < 3; k++) o[k] = C.horn[k] + (C.hornTip[k] - C.horn[k]) * smooth(0.4, 1, t);
    },
  });
  // ring shading: darker in the grooves (where the SDF dips) — baked by sampling the groove term
  {
    const pos = hornGeo.attributes.position, col = hornGeo.attributes.color;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const t = hornAlong(x, y, z);
      let ring = 0; for (const c of [0.24, 0.42, 0.6]) ring = max(ring, 1 - smooth(0.0, 0.035, abs(t - c)));
      const k = ring * 0.62;
      col.setXYZ(i, lerp(col.getX(i), C.hornRing[0], k), lerp(col.getY(i), C.hornRing[1], k), lerp(col.getZ(i), C.hornRing[2], k));
    }
  }
  const earGeo = mesh(fEar, [0.34, 1.52, -0.24, 1.02, 2.16, 0.16], 0.008, {
    color: (x, y, z, o) => { const t = smooth(0.03, -0.01, fEarCupS(x, y, z)); for (let k = 0; k < 3; k++) o[k] = C.skin[k] + (C.earIn[k] - C.skin[k]) * t; },
  });
  const hornMat = clay({ vertexColors: true, roughness: 0.4 }), earMat = clay({ vertexColors: true });
  const ears = [];
  for (const s of [1, -1]) {
    const h = add(body, hornGeo, hornMat); h.scale.x = s;
    const e = add(body, earGeo, earMat); e.scale.x = s; ears.push(e);
  }

  // ── face (renders): dark glossy round eyes (no white dot), a purple glossy nose, soft painted pink cheeks;
  // open = a painted "D" mouth with a dark edge, a pink tongue at the bottom and TWO small round teeth hanging from the
  // top edge; closed = a raised dark smile line with TWO small fangs standing up on it (one each side)
  const glossy = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.18, envMapIntensity: 1 });
  const face = { open: [], closed: [], dots: [], happy: [] };
  const onSurf = (m, x, y, lift = 0) => { const z = surfZ(x, y); m.position.set(x, y, z + lift); m.lookAt(x * 1.6, y + 0.02, z + 1); return m; };
  // a painted decal hugging the body (a plane whose vertices sit on the surface)
  function decal(draw, cx, cy, w, h, px = 512) {
    const cv = document.createElement('canvas'); cv.width = px; cv.height = Math.round(px * h / w);
    draw(cv.getContext('2d'), cv.width, cv.height);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const g = new THREE.PlaneGeometry(w, h, 24, 12), P = g.attributes.position;
    for (let i = 0; i < P.count; i++) { const x = cx + P.getX(i), y = cy + P.getY(i); P.setXYZ(i, x, y, surfZ(x, y) + 0.003); }
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.6, envMapIntensity: 0.5, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2 }));
    m.renderOrder = 1;
    body.add(m); return m;
  }
  const EYE = { w: 0.108, h: 0.126, d: 0.072 }, IRIS = 0.74;   // 1.5× (user 2026-12-08)
  const eyeWhite = new THREE.MeshStandardMaterial({ color: '#fbfbff', roughness: 0.3, envMapIntensity: 0.7 });
  const lidMat = new THREE.MeshStandardMaterial({ color: '#22324d', roughness: 0.5 });
  const irisMat = new THREE.MeshStandardMaterial({ roughness: 0.12, metalness: 0, map: (() => {
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
    const body = g.createLinearGradient(0, 0, 0, 256); body.addColorStop(0, '#2e150a'); body.addColorStop(0.6, '#5a2c12'); body.addColorStop(1, '#8a4a20');
    g.fillStyle = body; g.beginPath(); g.arc(128, 128, 128, 0, PI * 2); g.fill();
    const rim = g.createRadialGradient(128, 128, 96, 128, 128, 128); rim.addColorStop(0, 'rgba(30,12,4,0)'); rim.addColorStop(1, 'rgba(30,12,4,.9)');
    g.fillStyle = rim; g.beginPath(); g.arc(128, 128, 128, 0, PI * 2); g.fill();
    const pup = g.createRadialGradient(124, 118, 10, 124, 118, 62); pup.addColorStop(0, '#120502'); pup.addColorStop(0.85, '#1c0904'); pup.addColorStop(1, 'rgba(28,9,4,0)');
    g.fillStyle = pup; g.beginPath(); g.arc(124, 118, 62, 0, PI * 2); g.fill();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; })() });
  const irisGeo = (() => {                       // a cap round +z with a flat front UV: the iris disc painted on it
    const gg = new THREE.SphereGeometry(1, 40, 14, 0, PI * 2, 0, IRIS).rotateX(PI / 2);
    const pp = gg.getAttribute('position'), uv = gg.getAttribute('uv'), R = sin(IRIS);
    for (let i = 0; i < pp.count; i++) uv.setXY(i, pp.getX(i) / R * 0.5 + 0.5, pp.getY(i) / R * 0.5 + 0.5);
    return gg; })();
  for (const s of [-1, 1]) {
    const ex = s * S.eye.x, ey = S.eye.y;
    // eyes (user 2026-12-08 "내가 좋아하는 흰색 배경에 홍채에 흰색 빛"): Phonics Run Tata's eye — a white dome half in the face,
    // a big iris (dark brown rim, warmer and lighter low), a dark pupil, a big catch-light up-right + a small one low-left,
    // a thin dark upper lid line
    const e = onSurf(new THREE.Group(), ex, ey, -0.02);
    e.add(new THREE.Mesh(new THREE.SphereGeometry(1, 36, 24).scale(EYE.w, EYE.h, EYE.d), eyeWhite));
    const unit = new THREE.Group(); unit.scale.set(EYE.w * 1.012, EYE.h * 1.012, EYE.d * 1.012); e.add(unit);
    const look = new THREE.Group(); look.rotation.set(0.06, -s * 0.12, 0); unit.add(look);        // a little in and down
    looks.push({ g: look, s });
    look.add(new THREE.Mesh(irisGeo, irisMat));
    for (const [ax, ay, r] of [[0.27, 0.29, 0.2], [-0.27, -0.31, 0.08]]) {
      const hm = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 10), new THREE.MeshBasicMaterial({ color: '#ffffff' })); hm.scale.z = 0.3;
      hm.position.set(sin(ax), sin(ay), sqrt(max(0, 1 - sin(ax) ** 2 - sin(ay) ** 2)) * 1.015); look.add(hm);
    }
    const lid = [];
    for (let i = 0; i <= 20; i++) { const t = PI * (0.18 + 0.64 * i / 20); lid.push(new THREE.Vector3(cos(t) * EYE.w * 0.96, sin(t) * EYE.h * 0.96, EYE.d * 0.55 + 0.01 * sin(t))); }
    e.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(lid), 40, 0.009, 8, false), lidMat));
    body.add(e); face.dots.push(e);
    // laughing eye = an arc with ROUND ends (user 2026-12-08 "눈웃음의 라인 끝 둥글게"; a bare torus ends cut flat)
    const arcMat = clay({ color: '#22324d', roughness: 0.4 }), AR = 0.09, AT = 0.015;
    const arc = new THREE.Group();
    arc.add(new THREE.Mesh(new THREE.TorusGeometry(AR, AT, 10, 28, PI), arcMat));
    for (const sx of [1, -1]) { const cap = new THREE.Mesh(new THREE.SphereGeometry(AT, 12, 8), arcMat); cap.position.set(sx * AR, 0, 0); arc.add(cap); }
    onSurf(arc, ex, ey - 0.045, 0.004);
    body.add(arc); face.happy.push(arc);
    decal((g, W2, H2) => {                                   // soft blush: an oval with a feathered edge
      g.save(); g.scale(1, H2 / W2);
      const r = g.createRadialGradient(W2 / 2, W2 / 2, 0, W2 / 2, W2 / 2, W2 / 2);
      r.addColorStop(0, C.cheek); r.addColorStop(0.6, C.cheek); r.addColorStop(1, 'rgba(224,142,169,0)');
      g.fillStyle = r; g.fillRect(0, 0, W2, W2); g.restore();
    }, s * S.cheek.x, S.cheek.y, 0.17, 0.095, 128);
  }
  const nose = onSurf(new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), glossy(C.nose)), 0, S.nose.y, 0.0);
  nose.scale.set(0.052, 0.035, 0.035); body.add(nose);
  {
    // open mouth (render): a crescent — the top edge a smile curve with the corners turned up, a round bottom, a pink tongue
    // low inside, two small rounded teeth just under the top edge, a darker rim.
    // Talking (user 2026-12-08: stretching it only up/down looked odd): each openness has its OWN drawing — barely open =
    // a wide thin smile; more open = taller, a little narrower and rounder, the corners less raised, the tongue showing;
    // teeth keep their size. 10 drawings are made once and swapped as the voice gets louder or softer.
    const W0 = S.mouth.w, H0 = S.mouth.h, top = S.mouth.top;
    // barely open = the closed smile's own line (same place, width and curve), so the smile just parts; then it drops lower
    // vw: -1 round ("o/u": narrower, a bit taller, corners down), 0 normal, +1 wide ("i/s": wider, flatter, corners up)
    const shapeAt = (a, vw = 0) => {
      const rw = vw < 0 ? 1 - 0.2 * a : vw > 0 ? 1 + 0.08 : 1, rh = vw < 0 ? 1.06 : vw > 0 ? 0.78 : 1;
      return { w: (0.205 - 0.04 * a) * rw, h: (0.02 + (H0 - 0.02) * a) * rh, up: (0.05 - 0.02 * a) * (vw < 0 ? 0.6 : vw > 0 ? 1.2 : 1),
        dip: 0.04 - 0.01 * a, off: -0.055 * (1 - a) };
    };
    const yTop = top + 0.045 + 0.02, yBot = top - H0 - 0.02 - 0.06;
    const DW = 0.205 * 2 + 0.06, DH = yTop - yBot, cyD = (yTop + yBot) / 2;
    const LINE = 0.026;                                    // (user 2026-12-08: .04 read too thick)                                    // the closed smile line's thickness = the open mouth's rim
    function fang(g, X, Y, k, x, y, ang) {                 // a small rounded fang standing UP on the line
      g.save(); g.translate(X(x), Y(y)); g.rotate(ang);
      const bw = 0.03 * k, ht = 0.064 * k;
      g.beginPath(); g.moveTo(-bw, 0); g.quadraticCurveTo(-bw * 0.9, -ht * 0.55, -bw * 0.2, -ht); g.quadraticCurveTo(0, -ht * 1.04, bw * 0.2, -ht);
      g.quadraticCurveTo(bw * 0.9, -ht * 0.55, bw, 0); g.closePath();
      const gr = g.createLinearGradient(0, -ht, 0, 0); gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#e6dfee');
      g.fillStyle = gr; g.fill(); g.restore();
    }
    function drawMouth(g, W2, H2, a, vw = 0) {
      const { w, h, up, dip, off } = shapeAt(a, vw);
      const k = W2 / DW, X = (x) => (x + DW / 2) * k, Y = (y) => (yTop - (top + off + y)) * k;
      const topY = (x) => { const t = (x + w) / (2 * w); return (1 - t) ** 2 * up + 2 * t * (1 - t) * (-dip) + t * t * up; };
      const slopeAt = (x) => (topY(x + 0.01) - topY(x - 0.01)) / 0.02;
      g.clearRect(0, 0, W2, H2);
      g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = C.line;
      const fangsOnLine = () => { for (const tx of [-0.125, 0.14]) fang(g, X, Y, k, tx * w / 0.205, topY(tx * w / 0.205) + LINE * 0.3, -Math.atan(slopeAt(tx * w / 0.205)) * 0.9); };
      if (a <= 0) {                                         // closed: the smile line and two fangs standing on it
        g.beginPath(); g.moveTo(X(-w), Y(up)); g.quadraticCurveTo(X(0), Y(-dip), X(w), Y(up));
        g.lineWidth = LINE * k; g.stroke();
        fangsOnLine();
        return;
      }
      const path = () => { g.beginPath(); g.moveTo(X(-w), Y(up)); g.quadraticCurveTo(X(0), Y(-dip), X(w), Y(up));
        g.bezierCurveTo(X(w * 1.02), Y(up - (h + up) * 0.55), X(w * 0.55), Y(-h - 0.004), X(0), Y(-h));
        g.bezierCurveTo(X(-w * 0.55), Y(-h - 0.004), X(-w * 1.02), Y(up - (h + up) * 0.55), X(-w), Y(up)); g.closePath(); };
      path(); g.fillStyle = C.mouth; g.fill();
      g.save(); path(); g.clip();
      if (a > 0.3) {                                        // the tongue shows once the mouth is open enough
        const ta = smooth(0.3, 0.8, a);
        g.fillStyle = C.tongue; g.beginPath(); g.ellipse(X(0.012), Y(-h + 0.004), w * (0.35 + 0.15 * ta) * k, h * (0.22 + 0.14 * ta) * k, 0, 0, PI * 2); g.fill();
      }
      if (a > 0.4) {                                        // wide open: the two upper teeth hang from the top edge (render)
        for (const tx of [-0.62, 0.64].map((f) => f * w)) {
          const ty = topY(tx) - 0.024;
          g.save(); g.translate(X(tx), Y(ty)); g.rotate(-Math.atan(slopeAt(tx)) * 0.8);
          g.fillStyle = C.tooth; g.beginPath(); g.ellipse(0, 0, 0.016 * k, 0.026 * k, 0, 0, PI * 2); g.fill(); g.restore();
        }
      }
      g.restore();
      path(); g.lineWidth = LINE * k * (0.75 - 0.25 * a); g.stroke();   // lips = the closed line, a touch thinner as it opens
      if (a <= 0.4) fangsOnLine();                          // barely open: the fangs still stand on the upper lip
    }
    const m = decal((g, W2, H2) => drawMouth(g, W2, H2, 1), 0, cyD, DW, DH, 512);
    const tex0 = m.material.map, cv0 = tex0.image;
    mouthMaps = [-1, 0, 1].map((vw) => {                  // [round | normal | wide][0 closed … 10 wide open]
      const row = [];
      for (let i = 0; i <= 10; i++) {
        const cv = document.createElement('canvas'); cv.width = cv0.width; cv.height = cv0.height;
        drawMouth(cv.getContext('2d'), cv.width, cv.height, i / 10, i === 0 ? 0 : vw);
        const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
        row.push(t);
      }
      return row;
    });
    openMouth = m;
    m.material.roughness = 0.38; m.material.envMapIntensity = 0.8;      // a little sheen, like the clay
    face.open.push(m);
  }
  // (the closed smile is painted by drawMouth(0) — same look as the open mouth; user 2026-12-08)

  // ── arms: one lump per pose, swapped by the clip; the shoulder group swings it a little ──
  const armGeos = {};
  for (const [k, v] of Object.entries(ARMS)) armGeos[k] = mesh(armSDF(v), armBox(v), 0.012);
  const arms = [];
  for (const s of [1, -1]) {
    const sh = new THREE.Group(); sh.position.set(s * S.shoulder.x, S.shoulder.y, 0.0);
    const mir = new THREE.Group(); if (s < 0) mir.scale.x = -1; sh.add(mir);
    const swing = new THREE.Group(); mir.add(swing);
    const meshes = {};
    for (const k of Object.keys(ARMS)) { meshes[k] = add(swing, armGeos[k], skinMat); meshes[k].visible = false; }
    body.add(sh);
    arms.push({ s, swing, meshes });
  }
  // ── legs on hip pivots ──
  const legGeo = mesh(fLeg, [-0.27, -0.46, -0.27, 0.27, 0.3, 0.36], 0.013);
  const legs = [];
  for (const s of [1, -1]) {
    const hip = new THREE.Group(); hip.position.set(s * S.hip.x, S.hip.y, 0);
    add(hip, legGeo, skinMat); root.add(hip); legs.push(hip);
  }
  group.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });

  // ── poses ── (+x = the monster's right = SCREEN RIGHT when it faces us)
  const P = { sit: 1, hop: 0, lean: 0, tilt: 0, turn: 0.22, rSw: 0, lSw: 0, rFw: 0, lFw: 0, happy: 0, open: 0 };
  const T = { ...P };
  const armPose = { r: 'wave', l: 'hang' };
  let clip = 'idle', ct = 0, blink = 2, talk = false, tt = 0, lvl = 0, sm = 0, mouthAmt = 0;
  let shp = 0, shpIn = 0, vowel = 0, quiet = 0, nod = 0, nodSide = 1, sinceNod = 9, smile = 0;
  let gazeX = 0, gazeY = 0, gazeTX = 0, gazeTY = 0, glance = 1;
  const CLIPS = {
    // sitting (render "intro"): screen-right arm waving, screen-left arm resting by the side
    idle(t) { armPose.r = 'wave'; armPose.l = 'hang';
      Object.assign(T, { sit: 1, hop: 0, happy: 0, open: 0, tilt: -0.1, rSw: 0.16 * sin(t * 7), lSw: 0, rFw: 0, lFw: 0, lean: 0.02 * sin(t * 1.7) }); },
    // sitting, laughing, hands together in front of the chin, little claps
    clap(t) { armPose.r = armPose.l = 'clap'; const c = sin(t * 17);
      Object.assign(T, { sit: 1, happy: 1, open: 1, tilt: -0.05, rSw: 0, lSw: 0, rFw: 0.07 * c, lFw: 0.07 * c, hop: 0.012 * abs(c), lean: 0.04 * sin(t * 8) }); },
    // jumps up and cheers, both arms up and out (render "game")
    cheer(t) { armPose.r = armPose.l = 'cheer';
      Object.assign(T, { sit: 0, tilt: 0, happy: t < 0.3 ? 1 : 0, open: 1, rSw: 0.12 * sin(t * 9), lSw: 0.12 * sin(t * 9 + 1.6), rFw: 0, lFw: 0, lean: 0,
        hop: t < 0.85 ? 0.5 * sin(min(t, 0.85) / 0.85 * PI) : 0.05 * abs(sin(t * 6)) }); },
    // two thumbs up, eyes shut laughing (video's last shot)
    thumbs(t) { armPose.r = armPose.l = 'thumbs';
      Object.assign(T, { sit: 0, tilt: 0, happy: 1, open: 1, rSw: 0.05 * sin(t * 3.2), lSw: 0.05 * sin(t * 3.2), rFw: 0, lFw: 0,
        hop: 0.02 * abs(sin(t * 3.2)), lean: 0.035 * sin(t * 3.2) }); },
  };
  function play(name) { if (CLIPS[name]) { clip = name; ct = 0; } }

  function apply() {
    const sitDrop = (S.hip.y - 0.235) * P.sit;              // legs (r .195 + the foot's heel) rest on the floor
    root.position.y = P.hop - sitDrop;
    root.rotation.z = P.lean;
    body.rotation.x = P.tilt * P.sit;
    group.rotation.y = P.turn;
    legs.forEach((l) => { l.rotation.set(0, 0, 0); l.rotateY((l.position.x > 0 ? 1 : -1) * 0.32 * P.sit); l.rotateX(-1.55 * P.sit); l.position.z = 0.1 * P.sit; });
    for (const a of arms) {
      const R = a.s > 0, pose = R ? armPose.r : armPose.l;
      for (const [k, m] of Object.entries(a.meshes)) m.visible = k === pose;
      a.swing.rotation.set(0, -(R ? P.rFw : P.lFw), R ? P.rSw : P.lSw);
    }
    // mouth (user 2026-12-08 "표정 입모양 더 자연스럽게"): one continuous openness 0..1 — the closed smile fades into a thin open
    // crescent that grows taller (and a touch narrower on big vowels); no hard swap
    const a = mouthAmt;
    if (openMouth) { const map = mouthMaps[vowel + 1][a < 0.06 ? 0 : Math.max(1, Math.min(10, Math.round(a * 10)))]; if (openMouth.material.map !== map) { openMouth.material.map = map; openMouth.material.needsUpdate = true; } }
    // eyes smile a little with the bigger sounds; the head nods and sways softly with the voice
    // eyes: a soft smile on loud syllables and right after a line; look at the viewer while talking, glance about otherwise
    face.dots.forEach((m) => { m.scale.y = 1 - 0.08 * sm - 0.18 * smile; });
    for (const L of looks) L.g.rotation.set(0.06 + gazeY, -L.s * 0.12 + gazeX, 0);
    // head: a soft sway with the voice + a little nod when a phrase starts
    body.rotation.x += -0.03 * sm - 0.07 * nod;
    body.rotation.z = talk ? 0.022 * sin(tt * 2.7) * min(1, sm * 3) + 0.03 * nod * nodSide : 0;
    const shut = blink > 0 && blink < 0.12;
    face.dots.forEach((m) => { m.visible = P.happy < 0.5 && !shut; });
    face.happy.forEach((m) => { m.visible = P.happy >= 0.5 || shut; });
  }
  function update(dt) {
    ct += dt;
    CLIPS[clip](ct);
    // lip sync: while it speaks the mouth follows the voice's loudness (fast open, softer close); closed in the gaps
    const prevSm = sm;
    // (lvl comes from the line's pre-analysed loudness at the moment that is HEARD, a hair early — audio.js)
    sm += (lvl - sm) * min(1, dt * (lvl > sm ? 60 : 40));
    if (talk) { tt += dt; T.open = sm > 0.06 ? 1 : 0; }
    // vowel shape (from the spectrum) with a little hysteresis so it does not flicker
    shp += (shpIn - shp) * min(1, dt * 18);
    if (!talk || sm < 0.08) vowel = 0; else if (shp < -0.3) vowel = -1; else if (shp > 0.3) vowel = 1; else if (Math.abs(shp) < 0.15) vowel = 0;
    // phrases: quiet for a moment → maybe blink; loud again → a nod
    if (talk) {
      quiet = sm < 0.05 ? quiet + dt : 0;
      if (quiet > 0.12 && quiet - dt <= 0.12 && blink > 0.5 && Math.random() < 0.6) blink = 0.11;
      if (prevSm < 0.12 && sm >= 0.3 && sinceNod > 0.5) { nod = 1; nodSide = Math.random() < 0.5 ? -1 : 1; sinceNod = 0; }
    }
    sinceNod += dt; nod = max(0, nod - dt * 3.2);
    smile = max(0, smile - dt * 1.4);
    // gaze: at the viewer (undo the body's turn) while talking; small glances when idle
    const toViewer = -group.rotation.y * 0.75;
    if (talk) { gazeTX = toViewer; gazeTY = 0.02; } else if ((glance -= dt) < 0) { glance = 1.2 + Math.random() * 2.2; gazeTX = toViewer + (Math.random() - 0.4) * 0.35; gazeTY = (Math.random() - 0.5) * 0.12; }
    gazeX += (gazeTX - gazeX) * min(1, dt * 14); gazeY += (gazeTY - gazeY) * min(1, dt * 14);
    const mTarget = talk ? min(1, sm * 1.25) : T.open;
    mouthAmt += (mTarget - mouthAmt) * min(1, dt * (talk ? 60 : 12));
    const k = min(1, dt * 10), ks = min(1, dt * 5);
    for (const key of Object.keys(P)) {
      if (key === 'happy' || key === 'open') P[key] = T[key];
      else P[key] += (T[key] - P[key]) * (key === 'sit' || key === 'turn' ? ks : k);
    }
    blink -= dt; if (blink < -0.02) blink = 2.4 + Math.random() * 2.4;
    apply();
  }
  play('idle'); CLIPS.idle(0); Object.assign(P, T); mouthAmt = T.open; apply();
  return { group, update, play, pose: P, target: T, current: () => clip, talk: (on) => { if (talk && !on) smile = 1; talk = on; tt = 0; if (!on) { lvl = 0; shpIn = 0; } }, voice: (v, sh = 0) => { lvl = v; shpIn = sh; }, mouth: () => +mouthAmt.toFixed(2) };
}
