// Word Gacha — effects: the rainbow light beam out of the opened capsule, 3D sparkle bursts, 2D confetti.
import * as THREE from 'three';

const { sin, cos, random, PI, max, min } = Math;

function starTexture() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const g = cv.getContext('2d');
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.2, 'rgba(255,255,255,.8)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#fff';
  g.beginPath();                                       // 4-point sparkle
  for (let i = 0; i < 8; i++) {
    const a = i * PI / 4, l = i % 2 ? 6 : 31;
    g.lineTo(32 + cos(a) * l, 32 + sin(a) * l);
  }
  g.fill();
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function buildFx(scene) {
  // Additive light that leaves the canvas's alpha alone. three's AdditiveBlending also adds to alpha, so over the
  // see-through canvas (the background is a CSS picture now) the beam's dim parts turned opaque: a dark cone behind the
  // card (user 2026-12-14 "카드 뒤에 검은색 그림자 뭐야?"). Keeping the alpha, the light simply adds onto the picture.
  const ADD = { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
  // ── beam ──
  const beamMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, ...ADD, side: THREE.DoubleSide,
    uniforms: { uT: { value: 0 }, uA: { value: 0 } },
    vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position,1.); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz);
      gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uT; uniform float uA; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      vec3 hue(float h){ return clamp(abs(mod(h*6.+vec3(0.,4.,2.),6.)-3.)-1.,0.,1.); }
      void main(){
        float edge = pow(abs(dot(vN, vV)), 1.6);
        float up = pow(1. - vUv.y, 0.0) * smoothstep(1.0, 0.15, vUv.y) * smoothstep(0.0, 0.08, vUv.y);
        float rays = 0.65 + 0.35 * sin(vUv.x * 40. + uT * 3.);
        vec3 c = mix(vec3(1.), hue(fract(vUv.x * 2. + uT * 0.15)) * 0.6 + 0.5, 0.55);
        gl_FragColor = vec4(c * edge * up * rays * uA, 1.);
      }`,
  });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 0.26, 3.4, 64, 1, true), beamMat);
  beam.geometry.translate(0, 1.7, 0);
  beam.visible = false;
  beam.renderOrder = 5;
  scene.add(beam);

  // ── sparkles ──
  const NS = 90;
  const sGeo = new THREE.BufferGeometry();
  const sPos = new Float32Array(NS * 3), sCol = new Float32Array(NS * 3), sSize = new Float32Array(NS);
  sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
  sGeo.setAttribute('color', new THREE.BufferAttribute(sCol, 3));
  sGeo.setAttribute('size', new THREE.BufferAttribute(sSize, 1));
  const sMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, ...ADD, vertexColors: true,
    uniforms: { map: { value: starTexture() }, uScale: { value: 400 } },
    vertexShader: `attribute float size; varying vec3 vC; void main(){ vC = color; vec4 mv = modelViewMatrix*vec4(position,1.);
      gl_PointSize = size * uScale / -mv.z; gl_Position = projectionMatrix*mv; }`.replace('void main', 'uniform float uScale; void main'),
    fragmentShader: `uniform sampler2D map; varying vec3 vC; void main(){ vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(vC * t.rgb, t.a); }`,
  });
  const sparks = new THREE.Points(sGeo, sMat);
  sparks.frustumCulled = false;
  sparks.renderOrder = 6;
  scene.add(sparks);
  const P = [];
  for (let i = 0; i < NS; i++) P.push({ life: 0, max: 1, v: new THREE.Vector3(), p: new THREE.Vector3(), s: 0.2, c: new THREE.Color() });
  const SPARK_COLS = ['#fff6b0', '#ffffff', '#ffd1ec', '#c9f3ff', '#e3d2ff'].map((c) => new THREE.Color(c));
  function burst(at, n = 40, speed = 2.2, up = 1.4) {
    let k = 0;
    for (const p of P) {
      if (p.life > 0) continue;
      const a = random() * PI * 2, e = random() * 0.9 + 0.1;
      p.p.copy(at);
      p.v.set(cos(a) * speed * e, up * (0.6 + random()) + speed * 0.4 * random(), sin(a) * speed * e * 0.6);
      p.max = p.life = 0.7 + random() * 0.8;
      p.s = 0.12 + random() * 0.22;
      p.c.copy(SPARK_COLS[(random() * SPARK_COLS.length) | 0]);
      if (++k >= n) break;
    }
  }
  // the knob's little spiral of sparkles
  function swirl(at, n = 18) {
    let k = 0;
    for (const p of P) {
      if (p.life > 0) continue;
      const a = random() * PI * 2;
      p.p.set(at.x + cos(a) * 0.35, at.y + sin(a) * 0.35, at.z + 0.1);
      p.v.set(-sin(a) * 1.4, cos(a) * 1.4 + 0.6, 0.4);
      p.max = p.life = 0.5 + random() * 0.5;
      p.s = 0.08 + random() * 0.12;
      p.c.copy(SPARK_COLS[k % 2]);
      if (++k >= n) break;
    }
  }

  let beamA = 0, beamTo = 0;
  function update(t, dt) {
    for (let i = 0; i < NS; i++) {
      const p = P[i];
      if (p.life > 0) {
        p.life -= dt;
        p.v.y -= 1.6 * dt;
        p.v.multiplyScalar(1 - 1.2 * dt);
        p.p.addScaledVector(p.v, dt);
      }
      const k = p.life > 0 ? p.life / p.max : 0;
      const tw = 0.6 + 0.4 * sin(t * 18 + i);
      sPos[3 * i] = p.p.x; sPos[3 * i + 1] = p.p.y; sPos[3 * i + 2] = p.p.z;
      sCol[3 * i] = p.c.r * k * tw; sCol[3 * i + 1] = p.c.g * k * tw; sCol[3 * i + 2] = p.c.b * k * tw;
      sSize[i] = p.life > 0 ? p.s * (0.6 + 0.4 * k) : 0;
    }
    sGeo.attributes.position.needsUpdate = sGeo.attributes.color.needsUpdate = sGeo.attributes.size.needsUpdate = true;
    beamA += (beamTo - beamA) * min(1, dt * 5);
    beamMat.uniforms.uT.value = t;
    beamMat.uniforms.uA.value = beamA;
    beam.visible = beamA > 0.01;
    beam.scale.set(0.6 + 0.4 * beamA, 0.5 + 0.5 * beamA, 0.6 + 0.4 * beamA);
  }

  return {
    update, burst, swirl,
    beamAt(v, on) { beam.position.copy(v); beamTo = on ? 1 : 0; },
    beamOff() { beamTo = 0; },
    setPixelScale(h) { sMat.uniforms.uScale.value = h * 0.9; },
  };
}

// 2D LIGHT over the canvas (pointer-events none) — user 2026-12-08: "파티클 다른걸로 해봐. 빛이나 이런걸로" (was paper confetti).
// fire(x, y): a white flash, an expanding light ring, soft rays, then glowing orbs and 4-point star twinkles drifting up;
// rain(): a gentle shower of glowing stars and orbs from the top. Everything is drawn additively ('lighter') so it glows.
export function buildConfetti(canvas) {
  const g = canvas.getContext('2d');
  const TINTS = ['#ffffff', '#fff4c2', '#ffe08a', '#ffd1f0', '#d7f3ff', '#e9dcff'];
  let parts = [], W = 0, H = 0, dpr = 1;
  const sprite = new Map();
  function orbSprite(col) {                       // a soft round glow, pre-rendered once per tint
    if (sprite.has(col)) return sprite.get(col);
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d'), r = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, '#ffffff'); r.addColorStop(0.18, col); r.addColorStop(0.5, col + '66'); r.addColorStop(1, col + '00');
    x.fillStyle = r; x.fillRect(0, 0, 64, 64);
    sprite.set(col, c); return c;
  }
  function resize() {
    dpr = min(2, window.devicePixelRatio || 1);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
  }
  const pick = () => TINTS[(random() * TINTS.length) | 0];
  function fire(x, y, n = 70) {
    parts.push({ k: 'flash', x, y, life: 0.5, max: 0.5 });
    parts.push({ k: 'ring', x, y, life: 0.8, max: 0.8, r0: H * 0.02, r1: H * 0.42 });
    parts.push({ k: 'ring', x, y, life: 1.1, max: 1.1, r0: H * 0.01, r1: H * 0.3, delay: 0.12 });
    parts.push({ k: 'rays', x, y, life: 1.0, max: 1.0, rot: random() * PI });
    for (let i = 0; i < n; i++) {
      const a = random() * PI * 2, s = H * (0.12 + random() * 0.55);
      const star = random() < 0.4;
      parts.push({ k: star ? 'star' : 'orb', x, y, vx: cos(a) * s, vy: sin(a) * s * 0.8 - H * 0.25, col: pick(),
        size: H * (star ? 0.018 + random() * 0.03 : 0.012 + random() * 0.035), life: 1.2 + random() * 1.4, max: 2.6, tw: random() * 6, spin: (random() - 0.5) * 3 });
      parts[parts.length - 1].max = parts[parts.length - 1].life;
    }
  }
  function rain(n = 110) {
    for (let i = 0; i < n; i++) {
      const star = random() < 0.5;
      const p = { k: star ? 'star' : 'orb', x: random() * W, y: -random() * H * 0.7, vx: (random() - 0.5) * H * 0.05, vy: H * (0.08 + random() * 0.14),
        col: pick(), size: H * (star ? 0.02 + random() * 0.03 : 0.012 + random() * 0.03), life: 4 + random() * 2, tw: random() * 6, spin: (random() - 0.5) * 2, fall: true };
      p.max = p.life; parts.push(p);
    }
  }
  function drawStar(x, y, r, a, alpha, col) {     // a 4-point twinkle with a glowing core
    g.save(); g.translate(x, y); g.rotate(a); g.globalAlpha = alpha;
    const o = orbSprite(col); g.drawImage(o, -r * 0.9, -r * 0.9, r * 1.8, r * 1.8);
    g.fillStyle = '#ffffff';
    g.beginPath();
    for (let i = 0; i < 8; i++) { const ang = i * PI / 4, l = i % 2 ? r * 0.16 : r; g.lineTo(cos(ang) * l, sin(ang) * l); }
    g.closePath(); g.fill();
    g.restore();
  }
  function update(dt) {
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    if (!parts.length) return;
    g.globalCompositeOperation = 'lighter';
    parts = parts.filter((p) => (p.life -= dt) > 0 && p.y < H + 60);
    for (const p of parts) {
      const k = p.life / p.max;                  // 1 → 0
      if (p.k === 'flash') {
        const r = H * (0.12 + 0.35 * (1 - k)), gr = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
        gr.addColorStop(0, `rgba(255,255,255,${0.9 * k})`); gr.addColorStop(0.4, `rgba(255,240,200,${0.45 * k})`); gr.addColorStop(1, 'rgba(255,230,255,0)');
        g.globalAlpha = 1; g.fillStyle = gr; g.beginPath(); g.arc(p.x, p.y, r, 0, PI * 2); g.fill();
      } else if (p.k === 'ring') {
        if (p.delay && p.max - p.life < p.delay) continue;
        const t = 1 - k, r = p.r0 + (p.r1 - p.r0) * (1 - (1 - t) ** 3);
        g.globalAlpha = k * 0.8; g.strokeStyle = '#fff6d6'; g.lineWidth = H * 0.012 * k + 1;
        g.shadowColor = '#ffe9a8'; g.shadowBlur = H * 0.03;
        g.beginPath(); g.arc(p.x, p.y, r, 0, PI * 2); g.stroke(); g.shadowBlur = 0;
      } else if (p.k === 'rays') {
        const t = 1 - k, L = H * (0.18 + 0.32 * t);
        g.save(); g.translate(p.x, p.y); g.rotate(p.rot + t * 0.6);
        for (let i = 0; i < 12; i++) {
          g.rotate(PI / 6);
          const gr = g.createLinearGradient(0, 0, L, 0);
          gr.addColorStop(0, `rgba(255,250,220,${0.55 * k})`); gr.addColorStop(1, 'rgba(255,240,255,0)');
          g.fillStyle = gr; g.beginPath(); g.moveTo(0, -H * 0.006); g.lineTo(L, -H * (i % 2 ? 0.012 : 0.02)); g.lineTo(L, H * (i % 2 ? 0.012 : 0.02)); g.lineTo(0, H * 0.006); g.fill();
        }
        g.restore();
      } else {
        if (p.fall) { p.vx += sin(p.life * 2 + p.tw) * H * 0.02 * dt; }
        else { p.vx *= 1 - 1.8 * dt; p.vy = p.vy * (1 - 1.6 * dt) - H * 0.06 * dt; }   // slow down, then float up a little
        p.x += p.vx * dt; p.y += p.vy * dt; p.tw += dt * 6;
        const tw = 0.55 + 0.45 * sin(p.tw), a = min(1, k * 2.2) * tw;
        if (p.k === 'orb') { const o = orbSprite(p.col), r = p.size * (0.8 + 0.2 * tw); g.globalAlpha = a; g.drawImage(o, p.x - r, p.y - r, r * 2, r * 2); }
        else drawStar(p.x, p.y, p.size * (0.7 + 0.3 * tw), p.spin * (p.max - p.life), a, p.col);
      }
    }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }
  return { resize, fire, rain, update };
}
