// Word Gacha — the room of the reference renders: lilac floor, a round yellow stage on a lilac rim, layered purple /
// yellow walls with rounded arch openings, soft daylight, two clay clouds for the title logo.
import * as THREE from 'three';
import { SDF, mesh } from './sdf.js';

export const STAGE_Y = 0.2;
export const PAL = {
  floor: '#c47fee', rim: '#d69ef5', stage: '#f5c93a', stageSide: '#eab42a',
  purple: '#ad62ea', purpleDeep: '#9450dc', yellow: '#f4c52c', yellowDeep: '#e9ad1c',
};

const clay = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.72, metalness: 0, envMapIntensity: 0.35, ...o });

function roundedRect(w, h, r, x = 0, y = 0) {
  const s = new THREE.Shape();
  s.moveTo(x - w / 2 + r, y - h / 2);
  s.lineTo(x + w / 2 - r, y - h / 2); s.quadraticCurveTo(x + w / 2, y - h / 2, x + w / 2, y - h / 2 + r);
  s.lineTo(x + w / 2, y + h / 2 - r); s.quadraticCurveTo(x + w / 2, y + h / 2, x + w / 2 - r, y + h / 2);
  s.lineTo(x - w / 2 + r, y + h / 2); s.quadraticCurveTo(x - w / 2, y + h / 2, x - w / 2, y + h / 2 - r);
  s.lineTo(x - w / 2, y - h / 2 + r); s.quadraticCurveTo(x - w / 2, y - h / 2, x - w / 2 + r, y - h / 2);
  return s;
}
// an arch hole: straight sides, round top (as a Path, wound the other way for holes)
function archPath(cx, y0, w, h) {
  const p = new THREE.Path(), r = w / 2;
  p.moveTo(cx - r, y0);
  p.lineTo(cx - r, y0 + h - r);
  p.absarc(cx, y0 + h - r, r, PI, 0, true);
  p.lineTo(cx + r, y0);
  p.lineTo(cx - r, y0);
  return p;
}
const PI = Math.PI;

function panel(shape, depth, color, bevel = 0.09) {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 4, curveSegments: 40 });
  const m = new THREE.Mesh(g, clay(color));
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

function lathe(profile, color, seg = 96) {
  const g = new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), seg);
  const m = new THREE.Mesh(g, clay(color));
  m.receiveShadow = true; m.castShadow = true;
  return m;
}
// a disc profile with rounded rim: radius R, from y0 to y1, corner radius r
function discProfile(R, y0, y1, r, n = 8) {
  const p = [[0, y0], [R - r, y0]];
  for (let i = 1; i <= n; i++) { const a = -PI / 2 + (i / n) * PI / 2; p.push([R - r + r * Math.cos(a), y0 + r + r * Math.sin(a)]); }
  for (let i = 1; i <= n; i++) { const a = (i / n) * PI / 2; p.push([R - r + r * Math.cos(a), y1 - r + r * Math.sin(a)]); }
  p.push([0, y1]);
  return p;
}

export const ROOM_3D = false;                     // true = the old 3D room instead of the background picture
const BG_PICTURE = 'assets/img/bg-shop.webp';        // the same file as css #app
const { max } = Math;
export function buildStage(scene) {
  const g = new THREE.Group();
  scene.add(g);

  // background (user 2026-12-14): the gacha-shop picture behind the canvas (css #app, assets/img/bg-shop.webp) replaces the
  // 3D room. No cast shadows on its floor: the picture is lit soft and all round — its counter and pots throw none, only a
  // faint darkening where they touch — so the sun's shadow of the machine looked like another light, cut off from the foot
  // (user 2026-12-14 "갸챠기계 그림자와 바닥에 있는 갸챠의 그림자는 아직 이상해"). The machine and the capsules get
  // contact shadows only (machine.js).
  // The glass globe is a transmission material: three.js draws what is behind it into its own buffer first, and on a
  // transparent canvas it fills that buffer with 50 % white — the globe looked milky, pasted on the picture (user
  // 2026-12-14 "배경이랑 갸챠기계랑 따로 놀아"). So the picture is also drawn, cover-fit like the CSS one, as a
  // screen-filling quad that writes colour ONLY into that buffer: the glass shows the shop behind it, and on screen the
  // CSS picture stays at full resolution.
  if (!ROOM_3D) {
    const tex = new THREE.TextureLoader().load(BG_PICTURE);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: tex }, uvT: { value: new THREE.Vector4(1, 1, 0, 0) } },
      vertexShader: 'uniform vec4 uvT; varying vec2 vUv; void main() { vUv = uv * uvT.xy + uvT.zw; gl_Position = vec4(position.xy, 1.0, 1.0); }',
      fragmentShader: 'uniform sampler2D map; varying vec2 vUv; void main() { gl_FragColor = texture2D(map, vUv);\n#include <colorspace_fragment>\n}',
      depthTest: false, depthWrite: false, toneMapped: false,
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
    quad.frustumCulled = false;
    quad.renderOrder = -1e6;
    quad.onBeforeRender = (r) => {
      mat.colorWrite = r.getRenderTarget() !== null;      // the transmission buffer only, never the screen
      const c = r.domElement, sa = c.clientWidth / max(1, c.clientHeight);
      const ia = tex.image ? tex.image.width / tex.image.height : 16 / 9;
      const sx = sa > ia ? 1 : sa / ia, sy = sa > ia ? ia / sa : 1;   // css "center / cover"
      mat.uniforms.uvT.value.set(sx, sy, (1 - sx) / 2, (1 - sy) / 2);
    };
    g.add(quad);
  }
  if (ROOM_3D) {                                   // the old 3D room (purple / yellow walls, arch, yellow round stage)
    // floor
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 60), clay(PAL.floor, { roughness: 0.85 }));
    floor.rotation.x = -PI / 2;
    floor.receiveShadow = true;
    g.add(floor);

    // stage: lilac rim disc + yellow top
    const rim = lathe(discProfile(4.15, -0.05, 0.1, 0.05), PAL.rim);
    const top = lathe(discProfile(3.75, 0.0, STAGE_Y, 0.08), PAL.stage);
    rim.scale.z = top.scale.z = 0.6;                  // an oval stage, wider than deep
    rim.position.z = top.position.z = 0.3;
    g.add(rim, top);

    // ── walls (z: far → near) ──
    const back = new THREE.Mesh(new THREE.PlaneGeometry(80, 30), clay(PAL.purple, { roughness: 0.9 }));
    back.position.set(0, 10, -9);
    back.receiveShadow = true;
    g.add(back);

    // centre: a big yellow panel behind the machine with a purple band on top
    const cY = panel(roundedRect(6.4, 8.2, 0.25), 0.3, PAL.yellow);
    cY.position.set(0.9, 4.0, -7.2);
    g.add(cY);
    const band = panel(roundedRect(9.5, 1.4, 0.3), 0.3, PAL.purple);
    band.position.set(0.6, 8.6, -6.6);
    g.add(band);

    // left: a purple wall with a tall arch opening (yellow seen through it) and a lower round-top niche
    {
      const s = roundedRect(9.2, 12, 0.3, 0, 0);
      s.holes.push(archPath(1.6, -3.1, 2.4, 6.4));
      const w = panel(s, 0.6, PAL.purple, 0.14);
      w.position.set(-7.4, 4.6, -5.6);
      g.add(w);
      const behind = panel(roundedRect(4, 9, 0.2), 0.2, PAL.yellow);
      behind.position.set(-5.8, 3.6, -6.6);
      g.add(behind);
      // a short rounded pillar in front (the "U" shape at the left of the renders)
      const pill = panel(roundedRect(2.2, 4.4, 1.05), 0.7, PAL.yellow, 0.16);
      pill.position.set(-7.9, 2.2, -4.2);
      g.add(pill);
      const pillBack = panel(roundedRect(3.2, 5.4, 1.5), 0.4, PAL.purpleDeep, 0.12);
      pillBack.position.set(-7.9, 2.6, -4.8);
      g.add(pillBack);
    }
    // right: a purple strip, then a yellow wall with a big purple round inset
    {
      const strip = panel(roundedRect(1.6, 9, 0.3), 0.4, PAL.purple);
      strip.position.set(4.6, 3.8, -6.2);
      g.add(strip);
      const s = roundedRect(8, 11, 0.3);
      const w = panel(s, 0.6, PAL.yellow, 0.14);
      w.position.set(9.2, 4.2, -5.6);
      g.add(w);
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.3, 0.3, 72), clay(PAL.purpleDeep));
      disc.rotation.x = PI / 2;
      disc.position.set(10.2, 4.4, -4.9);
      disc.receiveShadow = true;
      g.add(disc);
      // a low yellow step in front of the right wall
      const step = panel(roundedRect(5, 1.6, 0.35), 2.0, PAL.yellowDeep, 0.15);
      step.position.set(9.0, 0.7, -4.4);
      g.add(step);
    }

  }

  // ── title clouds ──
  const clouds = new THREE.Group();
  const cloudGeo = mesh((x, y, z) => {
    let d = SDF.ellipsoid(x, y, z, 0, 0, 0, 0.62, 0.34, 0.36);
    d = SDF.smin(d, SDF.sphere(x, y, z, -0.42, 0.12, 0.02, 0.3), 0.12);
    d = SDF.smin(d, SDF.sphere(x, y, z, 0.05, 0.25, 0.0, 0.36), 0.12);
    d = SDF.smin(d, SDF.sphere(x, y, z, 0.45, 0.08, 0.02, 0.28), 0.12);
    d = SDF.smin(d, SDF.sphere(x, y, z, -0.75, -0.08, 0.04, 0.2), 0.1);
    return SDF.smax(d, -0.2 - y, 0.1);                  // flat-ish bottom
  }, [-1.05, -0.32, -0.45, 0.85, 0.66, 0.45], 0.02);
  const cloudMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.6, envMapIntensity: 0.6, emissive: '#efe6ff', emissiveIntensity: 0.18 });
  // user 2026-12-08: no clouds beside the title ("gacha 타이틀 옆에 구름 빼") — the group stays empty
  for (const s of []) {
    const c = new THREE.Mesh(cloudGeo, cloudMat);
    c.scale.set(s, 1, 1);
    c.position.set(s * 1.28, 3.66, -0.1);
    c.castShadow = false;
    clouds.add(c);
  }
  g.add(clouds);

  // ── light ──
  // sky = the picture's cream ceiling, ground = its beige floor (the old purple floor tinted the machine lilac)
  const hemi = new THREE.HemisphereLight(ROOM_3D ? '#fff6ff' : '#fff4e8', ROOM_3D ? '#b07ee6' : '#e9cfb2', 1.0);
  const sun = new THREE.DirectionalLight('#fff4ea', 2.0);
  sun.position.set(-5, 10, 9);
  sun.target.position.set(0.5, 1, 0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -4, near: 1, far: 40 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  sun.shadow.radius = 6;
  const fill = new THREE.DirectionalLight(ROOM_3D ? '#ffe9f6' : '#fff0e4', 0.7);
  fill.position.set(7, 4, 6);
  // a back light: bright edges round the machine's outline, lifting it off the (softened) picture (user 2026-12-14
  // "배경보다 가운데 갸챠기계가 돋보이면서 잘보여야해")
  const rimLight = new THREE.DirectionalLight('#fff6ee', ROOM_3D ? 0 : 1.6);
  rimLight.position.set(1.5, 7, -9);
  scene.add(hemi, sun, sun.target, fill, rimLight);

  return { group: g, clouds };
}
