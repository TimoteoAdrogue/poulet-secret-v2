// The Burger Spicy, built in WebGL as the page scrolls: one pure function of the scroll position (pose(t)),
// so jumping, reversing and deep links always land on an exact state. Everything is modelled in code, no AI imagery.
import * as THREE from './vendor/three.module.min.js';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';
import { ImprovedNoise } from './vendor/ImprovedNoise.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const seg = (u, a, b) => clamp((u - a) / (b - a));
const lerp = (a, b, t) => a + (b - a) * t;
const eio = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const eout = t => 1 - Math.pow(1 - t, 3);
const ein = t => t * t;
const back = t => { const c = 1.6; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
const bounce = t => { const n = 7.5625, d = 2.75; if (t < 1 / d) return n * t * t; if (t < 2 / d) return n * (t -= 1.5 / d) * t + .75; if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + .9375; return n * (t -= 2.625 / d) * t + .984375; };
const D2R = Math.PI / 180;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const noise = new ImprovedNoise();
const N3 = (x, y, z) => noise.noise(x, y, z);
let seed = 11;
const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const lin = hex => new THREE.Color(hex);

const canvas = $('.gl');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
} catch (e) {
  document.documentElement.classList.add('no-gl');
  throw e;
}
renderer.setClearColor(0x000000, 0);
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = .95;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), .04).texture;
scene.environmentIntensity = .6;
const camera = new THREE.PerspectiveCamera(28, 1, .1, 120);

/* ------------------------------------------------------------------ lights: a rig that turns with the camera, so the burger is always lit like a product shot */
const rig = new THREE.Group(); scene.add(rig);
rig.add(new THREE.HemisphereLight(0xfff4e6, 0x3b2418, .75));
const key = new THREE.DirectionalLight(0xfff0dc, 2.6);
key.position.set(-3.2, 6.5, 4.6);
key.castShadow = true;
key.shadow.mapSize.set(innerWidth < 900 ? 1024 : 2048, innerWidth < 900 ? 1024 : 2048);
Object.assign(key.shadow.camera, { left: -3.2, right: 3.2, top: 3.2, bottom: -3.2, near: .5, far: 20 });
key.shadow.bias = -.0004; key.shadow.normalBias = .02; key.shadow.radius = 5;
rig.add(key);
const rim = new THREE.DirectionalLight(0xffffff, 1.7); rim.position.set(3.6, 3, -5); rig.add(rim);
const fill = new THREE.DirectionalLight(0xffe2c4, .5); fill.position.set(5, 1.5, 3); rig.add(fill);

const B = new THREE.Group(); scene.add(B);
const shadowy = m => { m.castShadow = true; m.receiveShadow = true; return m; };

/* ------------------------------------------------------------------ small canvas textures */
function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
const dot = (soft) => canvasTex(64, 64, (g, w) => {
  const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(soft, 'rgba(255,255,255,.6)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, w, w);
});

/* ------------------------------------------------------------------ the wrapper paper (their red-on-white sheet), with the logo stamped across it */
const logo = new Image();
const paperTex = canvasTex(1024, 1024, () => {});
paperTex.wrapS = paperTex.wrapT = THREE.RepeatWrapping;
logo.onload = () => {
  const c = paperTex.image, g = c.getContext('2d');
  g.fillStyle = '#FBF6EE'; g.fillRect(0, 0, 1024, 1024);
  g.globalAlpha = .9;
  for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) {
    g.save();
    g.translate(128 + k * 256 + (r % 2) * 128, 128 + r * 256);
    g.rotate((r * 4 + k) % 3 === 0 ? -.25 : .18);
    g.drawImage(logo, -54, -65, 108, 130);
    g.restore();
  }
  g.strokeStyle = '#D80123'; g.lineWidth = 5; g.globalAlpha = .55;
  for (let i = 0; i < 26; i++) { // little stars and dashes, like the doodles on their sheet
    const x = (i * 397) % 1024, y = (i * 613) % 1024;
    g.beginPath();
    if (i % 2) { g.moveTo(x - 12, y); g.lineTo(x + 12, y); g.moveTo(x, y - 12); g.lineTo(x, y + 12); }
    else { g.moveTo(x - 16, y + 6); g.lineTo(x + 16, y - 6); }
    g.stroke();
  }
  paperTex.needsUpdate = true;
};
logo.src = 'assets/img/logo-red.png';
paperTex.repeat.set(1.1, 1.1);
{
  const g = new THREE.PlaneGeometry(2.8, 2.8, 48, 48); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), m = Math.max(Math.abs(x), Math.abs(z)) / 1.4;
    p.setY(i, .012 * N3(x * 1.7, 3, z * 1.7) + .006 * N3(x * 5, 8, z * 5) + .07 * Math.pow(m, 4));
  }
  g.computeVertexNormals();
  const paper = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: paperTex, roughness: .88 }));
  paper.receiveShadow = true;
  paper.rotation.y = .35;
  B.add(paper);
}

/* ------------------------------------------------------------------ brioche bun */
function lathe(pts, n = 120) {
  const curve = new THREE.SplineCurve(pts.map(([r, y]) => new THREE.Vector2(r, y)));
  return new THREE.LatheGeometry(curve.getPoints(48), n);
}
function shadeByY(g, stops) { // vertex colours along the height: a darker crown, a pale foot
  const p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    let k = 0; while (k < stops.length - 2 && y > stops[k + 1][0]) k++;
    const [y0, c0] = stops[k], [y1, c1] = stops[k + 1];
    c.copy(lin(c0)).lerp(lin(c1), clamp((y - y0) / (y1 - y0)));
    const n = 1 + .05 * N3(p.getX(i) * 6, y * 6, p.getZ(i) * 6);
    col.set([c.r * n, c.g * n, c.b * n], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
}
function wobble(g, a) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), s = 1 + a * N3(x * 1.8 + 2, y * 1.8, z * 1.8);
    p.setXYZ(i, x * s, y * (1 + a * .6 * N3(x * 2, 5, z * 2)), z * s);
  }
}
const crumbTex = canvasTex(512, 512, (g) => {
  g.fillStyle = '#EBCB8E'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2600; i++) {
    const x = rnd() * 512, y = rnd() * 512, r = .6 + rnd() * 2.6;
    g.fillStyle = rnd() < .55 ? 'rgba(170,120,60,.28)' : 'rgba(255,245,220,.5)';
    g.beginPath(); g.ellipse(x, y, r * 1.4, r, rnd() * 3, 0, 7); g.fill();
  }
  const e = g.createRadialGradient(256, 256, 180, 256, 256, 256);
  e.addColorStop(0, 'rgba(196,128,52,0)'); e.addColorStop(1, 'rgba(176,104,36,.95)');
  g.fillStyle = e; g.fillRect(0, 0, 512, 512);
});
const bunMat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .4, clearcoat: .55, clearcoatRoughness: .3 });
const crumbMat = new THREE.MeshStandardMaterial({ map: crumbTex, bumpMap: crumbTex, bumpScale: 1.5, roughness: .95 });

const BB_TOP = .335;
const bunB = new THREE.Group(); B.add(bunB);
{
  const g = lathe([[0, 0], [.72, 0], [.9, .014], [.98, .055], [1.02, .13], [1.015, .21], [.985, .275], [.95, .318], [.9, BB_TOP]]);
  wobble(g, .015);
  shadeByY(g, [[0, '#7A3E14'], [.08, '#B86D2C'], [.22, '#D89A52'], [BB_TOP, '#E9BE7C']]);
  bunB.add(shadowy(new THREE.Mesh(g, bunMat)));
  const face = new THREE.CircleGeometry(.905, 96); face.rotateX(-Math.PI / 2); face.translate(0, BB_TOP - .002, 0);
  bunB.add(shadowy(new THREE.Mesh(face, crumbMat)));
}
const bunT = new THREE.Group(); B.add(bunT);
{
  const g = lathe([[.9, 0], [.99, .012], [1.06, .05], [1.09, .12], [1.075, .22], [1.02, .34], [.92, .47], [.77, .59], [.56, .69], [.3, .755], [0, .775]]);
  wobble(g, .018);
  shadeByY(g, [[0, '#E9BF7A'], [.07, '#CF8838'], [.3, '#B4621E'], [.6, '#964512'], [.8, '#86390C']]);
  bunT.add(shadowy(new THREE.Mesh(g, bunMat)));
  const face = new THREE.CircleGeometry(.905, 96); face.rotateX(Math.PI / 2); face.translate(0, .002, 0);
  bunT.add(shadowy(new THREE.Mesh(face, crumbMat)));
}

/* ------------------------------------------------------------------ the fillet: raw, breaded, fried (two morph targets, positions + normals + colours) */
function weldNormals(g) { // the sphere's seam and poles repeat vertices: share one normal per position
  const p = g.attributes.position, n = g.attributes.normal, map = new Map();
  for (let i = 0; i < p.count; i++) {
    const k = `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`;
    let ids = map.get(k); if (!ids) map.set(k, ids = []); ids.push(i);
  }
  for (const ids of map.values()) if (ids.length > 1) {
    let x = 0, y = 0, z = 0; for (const i of ids) { x += n.getX(i); y += n.getY(i); z += n.getZ(i); }
    const l = Math.hypot(x, y, z) || 1; for (const i of ids) n.setXYZ(i, x / l, y / l, z / l);
  }
}
function makeChicken() {
  const g = new THREE.SphereGeometry(1, 168, 84), P = g.attributes.position, n = P.count;
  for (let i = 0; i < n; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), h = Math.hypot(x, z), th = Math.atan2(z, x);
    const R = 1 + .1 * N3(Math.cos(th) * 1.2 + 4, Math.sin(th) * 1.2, 1.3) + .05 * N3(Math.cos(th) * 2.6, Math.sin(th) * 2.6, 7.1);
    const hs = Math.pow(h, .55) * R, ys = Math.sign(y) * Math.pow(Math.abs(y), .7);
    const px = Math.cos(th) * hs * 1.2, pz = Math.sin(th) * hs * 1.02;
    const thick = .19 * (1 + .18 * N3(px * .9, 3.3, pz * .9));
    P.setXYZ(i, px, ys * thick + .035 * N3(px * .7, 9.1, pz * .7), pz);
  }
  g.computeVertexNormals(); weldNormals(g);
  const base = P.array.slice(), nb = g.attributes.normal.array.slice();
  const bread = new Float32Array(n * 3), fried = new Float32Array(n * 3);
  const cRaw = new Float32Array(n * 3), cBread = new Float32Array(n * 3), cFried = new Float32Array(n * 3);
  const raw = lin('#E7A898'), flour = lin('#EFE2CB'), deep = lin('#3A1404'), mid = lin('#8E4210'), peak = lin('#D9892E'), c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const x = base[i * 3], y = base[i * 3 + 1], z = base[i * 3 + 2], f = 5.4;
    const b = .55 * Math.abs(N3(x * f, y * f, z * f)) + .3 * Math.abs(N3(x * f * 2.3 + 11, y * f * 2.3, z * f * 2.3)) + .15 * Math.abs(N3(x * f * 5 + 3, y * f * 5, z * f * 5));
    const bn = clamp(b / .5), nx = nb[i * 3], ny = nb[i * 3 + 1], nz = nb[i * 3 + 2];
    const db = .016 + .036 * bn, df = .02 + .072 * bn;
    bread.set([x + nx * db, y + ny * db, z + nz * db], i * 3);
    fried.set([x + nx * df, y + ny * df, z + nz * df], i * 3);
    const v = 1 + .06 * N3(x * 3, y * 3, z * 3);
    cRaw.set([raw.r * v, raw.g * v, raw.b * v], i * 3);
    c.copy(raw).lerp(flour, .45 + .55 * clamp(bn * 1.4)); cBread.set([c.r, c.g, c.b], i * 3);
    if (bn < .45) c.copy(deep).lerp(mid, bn / .45); else c.copy(mid).lerp(peak, (bn - .45) / .55);
    const under = ny < -.5 ? .82 : 1;
    cFried.set([c.r * under, c.g * under, c.b * under], i * 3);
  }
  const normalsFor = arr => { P.array.set(arr); P.needsUpdate = true; g.computeVertexNormals(); weldNormals(g); return g.attributes.normal.array.slice(); };
  const nBread = normalsFor(bread), nFried = normalsFor(fried);
  P.array.set(base); g.attributes.normal.array.set(nb);
  g.setAttribute('color', new THREE.BufferAttribute(cRaw, 3));
  g.morphAttributes.position = [new THREE.BufferAttribute(bread, 3), new THREE.BufferAttribute(fried, 3)];
  g.morphAttributes.normal = [new THREE.BufferAttribute(nBread, 3), new THREE.BufferAttribute(nFried, 3)];
  g.morphAttributes.color = [new THREE.BufferAttribute(cBread, 3), new THREE.BufferAttribute(cFried, 3)];
  g.computeBoundingSphere();
  return { g, fried };
}
const CH = makeChicken();
const chicken = shadowy(new THREE.Mesh(CH.g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .6 })));
chicken.morphTargetInfluences = [0, 0];
B.add(chicken);
let minY = 0; for (let i = 1; i < CH.fried.length; i += 3) minY = Math.min(minY, CH.fried[i]);
const CHK_Y = BB_TOP - minY - .03;

/* the fried top as a height field: the cheddar flows over it, and everything above stacks on it */
const HM = { n: 72, lo: -1.75, hi: 1.75 };
{
  const { n, lo, hi } = HM, cell = (hi - lo) / n, h = new Float32Array(n * n).fill(-9), m = new Uint8Array(n * n);
  for (let i = 0; i < CH.fried.length; i += 3) {
    const x = CH.fried[i], y = CH.fried[i + 1], z = CH.fried[i + 2];
    if (y < 0) continue;
    const cx = Math.floor((x - lo) / cell), cz = Math.floor((z - lo) / cell);
    if (cx < 0 || cz < 0 || cx >= n || cz >= n) continue;
    const k = cz * n + cx; if (y > h[k]) h[k] = y; m[k] = 1;
  }
  // outline per angle from the outermost covered cell; cells inside it with no vertex (around the pole) get filled in
  const edge = new Float32Array(256), bin = (x, z) => ((Math.round(Math.atan2(z, x) / (Math.PI * 2) * 256) % 256) + 256) % 256;
  const ctr = i => lo + (i + .5) * cell;
  for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) if (m[z * n + x]) { const a = bin(ctr(x), ctr(z)), r = Math.hypot(ctr(x), ctr(z)); if (r > edge[a]) edge[a] = r; }
  for (let a = 0; a < 256; a++) if (!edge[a]) edge[a] = Math.max(edge[(a + 255) % 256], edge[(a + 1) % 256]);
  for (let pass = 0; pass < 30; pass++) {
    let filled = 0; const o = h.slice(), om = m.slice();
    for (let z = 1; z < n - 1; z++) for (let x = 1; x < n - 1; x++) {
      const k = z * n + x; if (om[k] || Math.hypot(ctr(x), ctr(z)) > edge[bin(ctr(x), ctr(z))] - cell) continue;
      let s = 0, c = 0;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const q = k + dz * n + dx; if (om[q]) { s += o[q]; c++; } }
      if (c) { h[k] = s / c; m[k] = 1; filled++; }
    }
    if (!filled) break;
  }
  let e = edge; // the cells make a stair-stepped outline: smooth it so the cheddar's lip does not fold
  for (let pass = 0; pass < 3; pass++) e = e.map((_, a) => { let s = 0; for (let d = -5; d <= 5; d++) s += e[(a + d + 256) % 256]; return s / 11; });
  HM.edge = e;
  for (let pass = 0; pass < 2; pass++) { // dilate: the cheddar rests on the crumbs' tips, never under them
    const o = h.slice();
    for (let z = 1; z < n - 1; z++) for (let x = 1; x < n - 1; x++) {
      const k = z * n + x; if (!m[k]) continue;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const q = k + dz * n + dx; if (m[q] && o[q] > h[k]) h[k] = o[q]; }
    }
  }
  for (let pass = 0; pass < 3; pass++) { // soften: melted cheese does not follow every crumb
    const o = h.slice();
    for (let z = 1; z < n - 1; z++) for (let x = 1; x < n - 1; x++) {
      const k = z * n + x; if (!m[k]) continue;
      let s = 0, c = 0;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const q = k + dz * n + dx; if (m[q]) { s += o[q]; c++; } }
      h[k] = s / c;
    }
  }
  Object.assign(HM, { cell, h, m });
}
function topAt(x, z) {
  const { n, lo, cell, h, m } = HM;
  const fx = clamp((x - lo) / cell - .5, 0, n - 1.001), fz = clamp((z - lo) / cell - .5, 0, n - 1.001);
  const ix = Math.floor(fx), iz = Math.floor(fz), tx = fx - ix, tz = fz - iz;
  let s = 0, w = 0;
  for (const [dx, dz, ww] of [[0, 0, (1 - tx) * (1 - tz)], [1, 0, tx * (1 - tz)], [0, 1, (1 - tx) * tz], [1, 1, tx * tz]]) {
    const k = (iz + dz) * n + ix + dx; if (m[k]) { s += h[k] * ww; w += ww; }
  }
  return w > .01 ? CHK_Y + s / w : null;
}
const EDGE = HM.edge;
const edgeAt = th => EDGE[((Math.round(th / (Math.PI * 2) * 256) % 256) + 256) % 256];
const TOP0 = topAt(0, 0);
const LET_BASE = TOP0 + .05;
const moundY = (x, z) => LET_BASE + .13 * (1 - Math.min(1, (x * x + z * z) / .9));
const TOP_Y = LET_BASE + .16;

/* ------------------------------------------------------------------ melty cheddar: a poured puddle on a polar grid, draped over the fillet */
const CHE = { NR: 48, NS: 288 };
const cheeseGeo = new THREE.BufferGeometry();
{
  const { NR, NS } = CHE, idx = [];
  cheeseGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((NR + 1) * NS * 3), 3));
  for (let r = 0; r < NR; r++) for (let s = 0; s < NS; s++) {
    const a = r * NS + s, b = r * NS + (s + 1) % NS, c = (r + 1) * NS + s, d = (r + 1) * NS + (s + 1) % NS;
    idx.push(a, c, b, b, c, d);
  }
  cheeseGeo.setIndex(idx);
  // the drips: ten tongues around the fillet, straight sides and a round tip, each starting to run at its own moment
  CHE.lobes = Array.from({ length: 9 }, (_, i) => ({ a: (i + .2 + rnd() * .6) / 9 * Math.PI * 2, w: .07 + rnd() * .065, L: .28 + rnd() * .3, d: rnd() * .4 }));
  CHE.dripL = new Float32Array(NS); CHE.dripD = new Float32Array(NS); CHE.prof = new Float32Array(NS);
  for (let s = 0; s < NS; s++) {
    const th = s / NS * Math.PI * 2;
    for (const l of CHE.lobes) {
      let da = Math.abs(th - l.a); da = Math.min(da, Math.PI * 2 - da);
      if (da >= l.w) continue;
      const tip = Math.min(l.L * .6, l.w * 1.25), len = l.L - tip * (1 - Math.sqrt(1 - (da / l.w) ** 2));
      if (len > CHE.dripL[s]) { CHE.dripL[s] = len; CHE.dripD[s] = l.d; CHE.prof[s] = Math.sqrt(1 - (da / l.w) ** 2); }
    }
  }
  CHE.edgeN = Float32Array.from({ length: NS }, (_, s) => { const th = s / NS * Math.PI * 2; return N3(Math.cos(th) * 1.6, Math.sin(th) * 1.6, 2.2); });
}
// untonemapped: the ad's cheddar is a saturated orange-yellow that the tone curve would wash towards beige
const cheddarMat = new THREE.MeshPhysicalMaterial({ color: '#EE9C00', roughness: .25, clearcoat: .6, clearcoatRoughness: .06, envMapIntensity: .5, side: THREE.DoubleSide, toneMapped: false });
const cheese = shadowy(new THREE.Mesh(cheeseGeo, cheddarMat)); B.add(cheese);
const dropGeo = new THREE.SphereGeometry(1, 20, 14);
const drops = CHE.lobes.map(l => { const m = shadowy(new THREE.Mesh(dropGeo, cheddarMat)); m.userData.col = Math.round(l.a / (Math.PI * 2) * CHE.NS) % CHE.NS; m.userData.l = l; B.add(m); return m; });
let cheeseKey = '';
function drapeCheese(grow, melt, pile) {
  const k = `${grow.toFixed(4)}|${melt.toFixed(4)}|${pile.toFixed(4)}`;
  if (k === cheeseKey) return; cheeseKey = k;
  const { NR, NS, dripL, dripD, prof, edgeN } = CHE, p = cheeseGeo.attributes.position.array, Rg = .06 + 1.42 * grow, rho = .08, arc = rho * Math.PI / 2;
  const tip = CHE.tip || (CHE.tip = new Float32Array(NS * 3));
  const runs = Float32Array.from({ length: NS }, (_, s) => dripL[s] * eio(seg(melt, dripD[s], 1)));
  // every column gets the same spare length, so a drip and its neighbours share ring heights: the neighbours tuck
  // theirs inward behind the fillet at the same height, which gives each drip straight, solid sides
  const spare = Math.max(...runs) * 1.05;
  for (let s = 0; s < NS; s++) {
    const th = s / NS * Math.PI * 2, cs = Math.cos(th), sn = Math.sin(th), edge = edgeAt(th) * .97;
    const eY = (topAt(cs * edge * .97, sn * edge * .97) ?? TOP0 - .1) + .028;
    // a drip runs down past the fillet but stops short of the paper
    const cap = eY - rho - (BB_TOP - .16), run = cap * Math.tanh(runs[s] / cap), L = .05 + run, fat = .06 * prof[s] * seg(run, 0, .12);
    for (let r = 0; r <= NR; r++) {
      const f = r / NR, R = f * Rg * (1 + .15 * edgeN[s] * f) + Math.pow(f, 4) * spare;
      let x, y, z;
      if (R <= edge) { x = cs * R; z = sn * R; y = (topAt(x, z) ?? eY) + .028; }
      else {
        const o = R - edge;
        let hr, yy;
        if (o < arc) { const a = o / rho; hr = edge + rho * Math.sin(a); yy = eY - rho * (1 - Math.cos(a)); }
        else {
          const v = o - arc; // fat: a round strand, not a ribbon
          if (v <= L) { hr = edge + rho + fat * seg(v, 0, .07); yy = eY - rho - v; }
          else { hr = Math.max(edge - .1 - (v - L) * .5, edge + rho + fat - (v - L) * 3); yy = eY - rho - v; }
        }
        x = cs * hr; z = sn * hr; y = yy;
      }
      y += .07 * pile * Math.pow(1 - f, 2);
      p.set([x, y, z], (r * NS + s) * 3);
    }
    const hr = edge + rho + fat; tip.set([cs * hr, eY - rho - L, sn * hr], s * 3);
  }
  cheeseGeo.attributes.position.needsUpdate = true;
  cheeseGeo.computeVertexNormals();
  cheeseGeo.computeBoundingSphere();
  // a round drop hangs at the end of every tongue that has run
  for (const m of drops) {
    const { col, l } = m.userData, i = col * 3, edge = edgeAt(l.a) * .97;
    const g = seg(runs[col], .06, .22), r = Math.min(.11, Math.max(.055, l.w * edge * .85));
    m.visible = g > 0 && Rg * 1.1 + spare > edge + arc;
    m.position.set(tip[i] - Math.cos(l.a) * r * .3, tip[i + 1] - r * .35 * g, tip[i + 2] - Math.sin(l.a) * r * .3);
    m.scale.set(r * g, r * 1.3 * g, r * g);
  }
}
const stream = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 18, 1, true).translate(0, .5, 0), cheddarMat);
B.add(stream);

/* ------------------------------------------------------------------ the knife (one chef's knife cuts the bun, the lettuce and the chilli) */
const knife = new THREE.Group(); B.add(knife);
{
  const s = new THREE.Shape();
  s.moveTo(0, 0); s.lineTo(1.25, 0); s.quadraticCurveTo(1.62, -.03, 1.72, -.12); s.quadraticCurveTo(1.45, -.34, .85, -.36); s.lineTo(.03, -.36); s.quadraticCurveTo(0, -.36, 0, -.32); s.lineTo(0, 0);
  const blade = new THREE.ExtrudeGeometry(s, { depth: .012, bevelEnabled: true, bevelThickness: .004, bevelSize: .004, bevelSegments: 2, curveSegments: 28 }).translate(0, 0, -.006);
  const steel = new THREE.MeshStandardMaterial({ color: '#E8EBEF', metalness: 1, roughness: .16 });
  knife.add(shadowy(new THREE.Mesh(blade, steel)));
  const handle = new THREE.Mesh(new THREE.CapsuleGeometry(.062, .62, 6, 16).rotateZ(Math.PI / 2).scale(1, 1, .62), new THREE.MeshStandardMaterial({ color: '#171311', roughness: .42 }));
  handle.position.set(-.42, -.075, 0); knife.add(shadowy(handle));
  const bolster = new THREE.Mesh(new THREE.BoxGeometry(.06, .15, .05), steel); bolster.position.set(-.04, -.075, 0); knife.add(bolster);
  for (const x of [-.22, -.42, -.62]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(.014, .014, .07, 12).rotateX(Math.PI / 2), steel); r.position.set(x, -.075, 0); knife.add(r); }
}
const knifeChop = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(0, 0, -1), V(0, 1, 0), V(1, 0, 0)));
const knifeFlat = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(0, 0, -1), V(1, 0, 0), V(0, -1, 0)));
const qYaw = a => new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), a);
const rotY = (v, a) => V(v.x * Math.cos(a) + v.z * Math.sin(a), v.y, -v.x * Math.sin(a) + v.z * Math.cos(a));

/* ------------------------------------------------------------------ salade iceberg: a leaf cut into strips */
const LET = { n: 138, yaw: 35 * D2R, LY: 2.35 };
const letGeo = new THREE.BoxGeometry(1, 1, 1, 2, 1, 14);
{
  const p = letGeo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) * .05, y = p.getY(i) * .011, z = p.getZ(i) * .46, u = z / .23;
    const tw = .55 * u, cy = Math.cos(tw), sy = Math.sin(tw);
    p.setXYZ(i, x * cy - y * sy, x * sy + y * cy + .05 * u * u - .025, z);
  }
  letGeo.computeVertexNormals();
}
const lettuce = new THREE.InstancedMesh(letGeo, new THREE.MeshStandardMaterial({ roughness: .5, side: THREE.DoubleSide }), LET.n);
lettuce.castShadow = lettuce.receiveShadow = true;
B.add(lettuce);
{
  const greens = ['#DCEFA6', '#C4E37E', '#AED467', '#EAF6CC', '#9CC85A', '#D2EA92'];
  LET.items = [];
  const per = 46;
  for (let i = 0; i < LET.n; i++) {
    const layer = Math.floor(i / per), j = i % per, sx = -.72 + j * (1.44 / (per - 1));
    const start = V(sx + (rnd() - .5) * .006, LET.LY + layer * .016 + (rnd() - .5) * .01, (rnd() - .5) * .05);
    const r = .92 * Math.sqrt(rnd()), a = rnd() * Math.PI * 2, fx = Math.cos(a) * r, fz = Math.sin(a) * r;
    const end = V(fx, moundY(fx, fz) - .05 + rnd() * .05, fz);
    const qe = new THREE.Quaternion().setFromEuler(new THREE.Euler((rnd() - .5) * .7, rnd() * Math.PI * 2, (rnd() - .5) * .7));
    const qs = new THREE.Quaternion().setFromEuler(new THREE.Euler((rnd() - .5) * .05, 0, (rnd() - .5) * .05));
    LET.items.push({ sx, start, end, qe, qs, len: .75 + rnd() * .45 - Math.abs(sx) * .3, spin: (rnd() - .5) * 4 });
    lettuce.setColorAt(i, lin(greens[Math.floor(rnd() * greens.length)]));
  }
}

/* ------------------------------------------------------------------ piments rouges: a whole chilli, sliced from the tip */
const CHI = { n: 12, yaw: -20 * D2R, CY: 2.2 };
const ringTex = canvasTex(256, 256, (g) => {
  g.fillStyle = '#B5130C'; g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#E2402B'; g.beginPath(); g.arc(128, 128, 108, 0, 7); g.fill();
  g.fillStyle = '#F7B39A'; g.beginPath(); g.arc(128, 128, 84, 0, 7); g.fill();
  g.fillStyle = '#C8251A'; g.beginPath(); g.arc(128, 128, 62, 0, 7); g.fill();
  for (let i = 0; i < 14; i++) { const a = i / 14 * 6.28 + rnd() * .3, r = 30 + rnd() * 24; g.fillStyle = '#F6E7B5'; g.beginPath(); g.ellipse(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 8, 4.5, a, 0, 7); g.fill(); }
});
const chiliSkin = new THREE.MeshPhysicalMaterial({ color: '#C0160E', roughness: .28, clearcoat: .9, clearcoatRoughness: .15 });
const chiliCap = new THREE.MeshStandardMaterial({ map: ringTex, roughness: .5 });
const chiliGeo = new THREE.CylinderGeometry(1, 1, 1, 30);
CHI.items = [];
for (let i = 0; i < CHI.n; i++) {
  const k = i / (CHI.n - 1), r = .105 * (1 - .55 * Math.pow(k, 1.6));
  const m = shadowy(new THREE.Mesh(chiliGeo, [chiliSkin, chiliCap, chiliCap]));
  m.scale.set(r, .066, r);
  B.add(m);
  const sx = -.42 + i * .07;
  const a = (i * 2.39996) % (Math.PI * 2), rr = .18 + .55 * Math.sqrt((i + .5) / CHI.n), fx = Math.cos(a) * rr, fz = Math.sin(a) * rr;
  CHI.items.push({ m, sx, start: V(sx, CHI.CY + .05 * Math.sin(k * Math.PI), 0), end: V(fx, moundY(fx, fz) + .045, fz),
    qe: new THREE.Quaternion().setFromEuler(new THREE.Euler((rnd() - .5) * .5, rnd() * 6, (rnd() - .5) * .5)) });
}
const chiliQs = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI / 2));
const chiliEnd = new THREE.Group(); B.add(chiliEnd); // tip and stem leave once the slices are cut
{
  const tip = shadowy(new THREE.Mesh(new THREE.CylinderGeometry(.044, .006, .16, 24).rotateZ(-Math.PI / 2), chiliSkin));
  tip.position.x = .42 + .07 * (CHI.n - 1) / 2 + .03;
  const green = new THREE.MeshStandardMaterial({ color: '#4E8A2C', roughness: .5 });
  const calyx = shadowy(new THREE.Mesh(new THREE.SphereGeometry(.11, 20, 12).scale(.35, 1, 1), green)); calyx.position.x = -.47;
  const stem = shadowy(new THREE.Mesh(new THREE.CylinderGeometry(.018, .022, .2, 10).rotateZ(Math.PI / 2 - .3), green)); stem.position.set(-.56, .03, 0);
  chiliEnd.add(tip, calyx, stem);
  CHI.tip = tip; CHI.stem = new THREE.Group(); CHI.stem.add(calyx, stem); chiliEnd.add(CHI.stem);
}

/* ------------------------------------------------------------------ sauce spicy Poulet Secret: a zigzag from a squeeze bottle */
const sauceCurve = (() => {
  const zz = [], lines = 6;
  for (let k = 0; k <= lines; k++) { const z = -.62 + k * 1.24 / lines, half = Math.sqrt(Math.max(0, .78 * .78 - z * z)) * .96; zz.push([k % 2 ? half : -half, z]); }
  const pts = [];
  for (let k = 0; k < zz.length - 1; k++) for (let j = 0; j < 24; j++) {
    const t = j / 24, x = lerp(zz[k][0], zz[k + 1][0], t), z = lerp(zz[k][1], zz[k + 1][1], t);
    pts.push(V(x, moundY(x, z) + .07, z));
  }
  pts.push(V(zz.at(-1)[0], moundY(zz.at(-1)[0], zz.at(-1)[1]) + .07, zz.at(-1)[1]));
  return new THREE.CatmullRomCurve3(pts, false, 'centripetal');
})();
const SAUCE_SEG = 520, SAUCE_RAD = 12;
const sauce = shadowy(new THREE.Mesh(new THREE.TubeGeometry(sauceCurve, SAUCE_SEG, .026, SAUCE_RAD, false),
  new THREE.MeshPhysicalMaterial({ color: '#D9461A', roughness: .2, clearcoat: 1, clearcoatRoughness: .08 })));
B.add(sauce);
const bottle = new THREE.Group(); B.add(bottle);
{
  const body = lathe([[0, 0], [.03, 0], [.05, .1], [.13, .2], [.15, .28], [.15, .62], [.14, .66], [.06, .68], [0, .68]], 40);
  bottle.add(shadowy(new THREE.Mesh(body, new THREE.MeshPhysicalMaterial({ color: '#D80123', roughness: .35, clearcoat: .6 }))));
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(.03, .012, .1, 16).translate(0, -.05, 0), new THREE.MeshStandardMaterial({ color: '#F6F0E6', roughness: .5 }));
  bottle.add(cap);
  bottle.children.forEach(c => c.rotation.x = Math.PI); // upside down, nozzle at the group origin
}

/* ------------------------------------------------------------------ the pick: their flag on a skewer, the last touch */
const pick = new THREE.Group(); B.add(pick);
const flagGeo = new THREE.PlaneGeometry(.56, .34, 24, 12).translate(.28, 0, 0);
const flagBase = flagGeo.attributes.position.array.slice();
{
  pick.add(shadowy(new THREE.Mesh(new THREE.CylinderGeometry(.011, .011, 1.25, 10).translate(0, .62, 0), new THREE.MeshStandardMaterial({ color: '#E7CFA3', roughness: .7 }))));
  const flagTex = canvasTex(512, 312, () => {});
  const draw = () => { const g = flagTex.image.getContext('2d'); g.fillStyle = '#D80123'; g.fillRect(0, 0, 512, 312); g.drawImage(logoW, 190, 26, 216, 260); flagTex.needsUpdate = true; };
  const logoW = new Image(); logoW.onload = draw; logoW.src = 'assets/img/logo-white.png';
  const flag = shadowy(new THREE.Mesh(flagGeo, new THREE.MeshStandardMaterial({ map: flagTex, roughness: .7, side: THREE.DoubleSide })));
  flag.position.y = 1.06; pick.add(flag);
}

/* ------------------------------------------------------------------ particles: flour, frying bubbles, steam */
function points(n, size, color, tex, blending = THREE.NormalBlending) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  const m = new THREE.PointsMaterial({ size, color, map: tex, transparent: true, depthWrite: false, blending, opacity: 0 });
  const p = new THREE.Points(g, m); p.frustumCulled = false; B.add(p); return p;
}
const soft = dot(.25);
const flourP = points(320, .03, '#FFFFFF', soft);
const bubbleP = points(150, .07, '#FFB347', soft, THREE.AdditiveBlending);
const FL = Array.from({ length: 320 }, () => { const a = rnd() * 6.28, r = 1.25 * Math.sqrt(rnd()); return { x: Math.cos(a) * r * 1.1, z: Math.sin(a) * r, h: .9 + rnd() * 1.1, d: rnd() * .6 }; });
const BU = Array.from({ length: 150 }, () => { const a = rnd() * 6.28, r = .5 + rnd() * 1.1; return { x: Math.cos(a) * r, z: Math.sin(a) * r, ph: rnd(), sp: .5 + rnd() * .9 }; });
const glow = new THREE.PointLight(0xff7a18, 0, 5, 1.4); B.add(glow);

/* ------------------------------------------------------------------ the chapters, in screen order: every [data-scene] section is one unit of t */
const chapters = $$('[data-scene]');
const mobile = () => innerWidth < 900;
// camera per chapter: azimuth/elevation (deg), distance, look-at height, screen side (+ = burger on the right), lift (burger flown out)
const K = [
  u => ({ az: 32, el: 16, d: 6.2, ty: .5, side: .26, lift: 0 }),
  u => ({ az: -22, el: 24, d: 6.0, ty: .45, side: -.22, lift: 0 }),
  u => ({ az: 24, el: 20, d: 6.6, ty: lerp(1.75, .72, eio(seg(u, .78, .96))), side: .22, lift: 0 }),
  u => ({ az: -16, el: lerp(lerp(10, 24, eio(seg(u, .08, .36))), 12, eio(seg(u, .38, .64))), d: lerp(7.3, 6.7, eio(seg(u, .1, .6))), ty: lerp(.62, .5, eio(seg(u, .38, .64))), side: -.26, lift: 0 }),
  u => ({ az: 20, el: 30, d: 7.6, ty: lerp(1.6, .82, eio(seg(u, .55, .92))), side: .22, lift: 0 }),
  u => ({ az: -28, el: 34, d: 7.4, ty: lerp(1.6, .9, eio(seg(u, .35, .82))), side: -.22, lift: 0 }),
  u => ({ az: 12, el: 56, d: 6.3, ty: .92, side: .22, lift: 0 }),
  u => ({ az: -20 + 360 * eio(seg(u, .32, .74)), el: lerp(12, 18, seg(u, .3, .7)), d: 7.2, ty: .98, side: -.22, lift: 0 }),
  u => ({ az: 340, el: 18, d: 7.2, ty: .98, side: -.22, lift: 11 }),
  u => ({ az: 340, el: 18, d: 7.2, ty: .98, side: -.22, lift: 11 }),
  u => ({ az: 340, el: 18, d: 7.2, ty: .98, side: .25, lift: 11 }),
  u => ({ az: 340 + 120 * u, el: 16, d: 7.4, ty: 1, side: .25, lift: 11 * (1 - bounce(seg(u, .04, .34))) }),
];
let tops = [], hs = [];
function measure() {
  tops = chapters.map(c => c.getBoundingClientRect().top + scrollY);
  hs = chapters.map(c => c.offsetHeight);
}
function scrollT() {
  const c = scrollY + innerHeight / 2;
  for (let i = chapters.length - 1; i >= 0; i--) if (c >= tops[i]) return Math.min(i + (c - tops[i]) / hs[i], chapters.length);
  return 0;
}

/* ------------------------------------------------------------------ the flood: cheddar pours down over the page, the template underneath is yellow from then on */
const flood = $('.flood'), fBody = $('.flood-body'), fShine = $('.flood-shine');
const DR = Array.from({ length: 22 }, (_, i) => ({ x: (i + .2 + rnd() * .6) / 22, w: .02 + rnd() * .035, L: .08 + rnd() * .3 }));
function paintFlood(cover, reveal) {
  const on = cover > 0 && reveal < 1;
  flood.style.visibility = on ? 'visible' : 'hidden';
  document.documentElement.toggleAttribute('data-flood', cover > .5 && reveal < .6);
  if (!on) return;
  const W = innerWidth, H = innerHeight, dmax = .42 * H, total = H + dmax;
  flood.setAttribute('viewBox', `0 0 ${W} ${total}`);
  flood.style.height = total + 'px';
  const grow = .45 + .55 * eio(cover);
  let d = `M0 0H${W}V${H}`, shine = '';
  for (let i = DR.length - 1; i >= 0; i--) { // right to left along the bottom edge, a rounded tongue for each drip
    const { x, w, L } = DR[i], cx = x * W, hw = Math.max(14, w * W) / 2, len = L * dmax * grow, nx = i ? DR[i - 1].x * W + Math.max(14, DR[i - 1].w * W) / 2 : 0;
    d += `L${cx + hw} ${H}C${cx + hw * .7} ${H + len * .4} ${cx + hw} ${H + len - hw} ${cx} ${H + len}C${cx - hw} ${H + len - hw} ${cx - hw * .7} ${H + len * .4} ${cx - hw} ${H}`;
    if (nx > 0) d += `Q${(cx - hw + nx) / 2} ${H + 14 * grow} ${nx} ${H}`;
    shine += `M${cx + hw * .35} ${H + len * .25}L${cx + hw * .3} ${H + len - hw * 1.1}`;
  }
  d += `L0 ${H}Z`;
  fBody.setAttribute('d', d); fShine.setAttribute('d', shine);
  const y = cover < 1 ? lerp(-total, 0, eio(cover)) : lerp(0, total, eio(reveal));
  flood.style.transform = `translate3d(0,${y}px,0)`;
}

/* ------------------------------------------------------------------ pose(t): the whole scene as a function of the scroll */
const P = (t, i) => clamp(t - i, 0, 1);
const PARK = 7;
const tmpQ = new THREE.Quaternion(), tmpM = new THREE.Matrix4(), tmpS = V(), tmpP = V();
let spin = 0;
function pose(t, time, dt) {
  const i = Math.min(Math.floor(t), K.length - 1), u = t - i;
  // camera: the chapter's own move, eased into the next chapter's opening framing at the band change
  const a = K[i](u), b = K[Math.min(i + 1, K.length - 1)](0), w = eio(seg(u, .8, 1));
  const cam = {}; for (const k in a) cam[k] = lerp(a[k], b[k], w);
  const heroSpin = (1 - seg(t, .55, 1)) + seg(t, 11.05, 11.4);
  if (!reduce) spin += dt * .32 * heroSpin;
  B.rotation.y = spin;
  B.position.y = cam.lift;
  const aspect = innerWidth / innerHeight, m = mobile();
  const d = cam.d * Math.max(1, (m ? 1.32 : 1.2) / aspect), az = (cam.az + (reduce ? 0 : Math.sin(time * .25) * 2.5)) * D2R, el = cam.el * D2R;
  const tgt = V(0, cam.ty, 0);
  camera.position.set(Math.sin(az) * Math.cos(el) * d, cam.ty + Math.sin(el) * d, Math.cos(az) * Math.cos(el) * d);
  camera.lookAt(tgt);
  rig.rotation.y = az;
  const W = innerWidth, H = innerHeight;
  camera.setViewOffset(W, H, m ? 0 : -cam.side * W, m ? H * .2 : 0, W, H);

  const u1 = P(t, 1), u2 = P(t, 2), u3 = P(t, 3), u4 = P(t, 4), u5 = P(t, 5), u6 = P(t, 6), u7 = P(t, 7);

  // 01 · pain brioché: the knife saws through, the crown lifts away (it comes back in chapter 7)
  const cutIn = seg(u1, .08, .2), cut = seg(u1, .2, .56), cutOut = seg(u1, .56, .7);
  const up = eio(seg(u1, .58, .9)), down = eout(seg(u7, .05, .3)), squash = seg(u7, .27, .42);
  if (u7 > 0) {
    bunT.position.y = lerp(PARK, TOP_Y, down);
    const sq = Math.sin(squash * Math.PI) * .1;
    bunT.scale.set(1 + sq * .5, 1 - sq, 1 + sq * .5);
    bunT.rotation.set(.22 * (1 - down), 0, -.1 * (1 - down));
  } else {
    bunT.position.y = lerp(BB_TOP, PARK, up);
    bunT.scale.set(1, 1, 1);
    bunT.rotation.set(.3 * up, 0, -.12 * up);
  }
  bunT.position.x = 0;

  // 02 · poulet frit: in from above, floured, fried golden, dropped on the bun
  const arrive = eout(seg(u2, .04, .2)), fry = seg(u2, .4, .78), drop = seg(u2, .8, .95);
  chicken.visible = u2 > .03;
  const bob = fry > 0 && fry < 1 && !reduce ? Math.sin(time * 9) * .012 * Math.sin(fry * Math.PI) : 0;
  chicken.position.set(0, lerp(lerp(PARK, 1.95, arrive), CHK_Y, bounce(drop)) + bob, 0);
  chicken.rotation.set(.25 * (1 - arrive) * (1 - drop), 1.2 * (1 - arrive), 0);
  const breaded = eio(seg(u2, .2, .42));
  chicken.morphTargetInfluences[0] = breaded * (1 - eio(fry));
  chicken.morphTargetInfluences[1] = eio(fry);
  // flour
  const fl = seg(u2, .18, .45);
  flourP.material.opacity = fl > 0 && fl < 1 ? seg(fl, 0, .08) * (1 - seg(fl, .8, 1)) * .9 : 0;
  if (flourP.material.opacity > 0) {
    const arr = flourP.geometry.attributes.position.array;
    FL.forEach((q, k) => { const f = eio(seg(fl, q.d * .7, q.d * .7 + .3)); arr.set([q.x, 1.95 + .22 + q.h * (1 - f) + (f >= 1 ? -.02 : 0), q.z], k * 3); });
    flourP.geometry.attributes.position.needsUpdate = true;
  }
  // bubbles + glow while frying
  const heat = Math.sin(fry * Math.PI);
  bubbleP.material.opacity = heat * .95;
  glow.intensity = heat * (6 + (reduce ? 0 : Math.sin(time * 23) * 1.2));
  glow.position.set(0, 1.4, .3);
  if (heat > 0) {
    const arr = bubbleP.geometry.attributes.position.array;
    BU.forEach((q, k) => { const ph = (time * q.sp + q.ph) % 1; arr.set([q.x * (1 + ph * .2), 1.65 + ph * .75, q.z * (1 + ph * .2)], k * 3); });
    bubbleP.geometry.attributes.position.needsUpdate = true;
  }

  // 03 · melty cheddar: a thin stream from above, a coil, a puddle that flows over the edge and drips
  const fall = eio(seg(u3, .05, .16)), grow = eio(seg(u3, .14, .5)), melt = seg(u3, .22, .64), pile = seg(u3, .12, .22) * (1 - seg(u3, .45, .75) * .7);
  cheese.visible = u3 > .14;
  if (cheese.visible) drapeCheese(grow, melt, pile); else drops.forEach(m => m.visible = false);
  const land = TOP0 + .03 + .07 * pile, stop = seg(u3, .78, .9);
  stream.visible = u3 > .05 && stop < 1;
  const sBot = lerp(14, land, fall), sTop = lerp(14, land, eio(stop));
  stream.position.set(0, sBot, 0);
  stream.scale.set(.028 + .02 * seg(u3, .55, .78), Math.max(.001, sTop - sBot), .028 + .02 * seg(u3, .55, .78));
  paintFlood(seg(u3, .64, .88), seg(u4, .3, .5));

  // 04 · salade iceberg: the leaf comes in, the knife cuts it into strips, the strips fall onto the cheddar
  const leafIn = eout(seg(u4, .04, .26)), chop = seg(u4, .3, .58);
  lettuce.visible = u4 > .04;
  if (lettuce.visible) {
    const yq = qYaw(LET.yaw);
    LET.items.forEach((it, k) => {
      const cutAt = (.72 - it.sx) / 1.44, cutT = chop >= cutAt ? 1 : 0;
      const fs = .32 + cutAt * .26 + .04, f = eio(seg(u4, fs, fs + .26));
      const st = it.start.clone(); st.x += .03 * cutT + (.72 - it.sx) * .02 * seg(chop, cutAt, 1); st.y += (1 - leafIn) * 4;
      const s = rotY(st, LET.yaw);
      tmpP.lerpVectors(s, it.end, f); tmpP.y += Math.sin(f * Math.PI) * .25;
      tmpQ.copy(yq).multiply(it.qs).slerp(it.qe, f);
      if (f > 0 && f < 1 && !reduce) tmpQ.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.sin(f * Math.PI) * it.spin * .3)));
      tmpS.set(1, 1, it.len);
      lettuce.setMatrixAt(k, tmpM.compose(tmpP, tmpQ, tmpS));
    });
    lettuce.instanceMatrix.needsUpdate = true;
  }

  // 05 · piments rouges: the chilli flies in, the knife slices it from the tip, each ring drops onto the lettuce
  const chIn = eout(seg(u5, .04, .22)), slice = seg(u5, .24, .7);
  CHI.items.forEach((it, k) => {
    it.m.visible = u5 > .04;
    if (!it.m.visible) return;
    const rel = (CHI.n - 1 - k) / CHI.n, fs = .24 + rel * .46 + .03, f = eio(seg(u5, fs, fs + .14));
    const st = it.start.clone(); st.y += (1 - chIn) * 3.5; st.x += (1 - chIn) * 2;
    const s = rotY(st, CHI.yaw);
    it.m.position.lerpVectors(s, it.end, f); it.m.position.y += Math.sin(f * Math.PI) * .2;
    it.m.quaternion.copy(qYaw(CHI.yaw)).multiply(chiliQs).slerp(it.qe, f);
  });
  chiliEnd.visible = u5 > .04 && u5 < .9;
  if (chiliEnd.visible) {
    const st = V(0, CHI.CY + (1 - chIn) * 3.5, 0); st.x += (1 - chIn) * 2;
    chiliEnd.position.copy(rotY(st, CHI.yaw)); chiliEnd.rotation.set(0, CHI.yaw, 0);
    const gone = eio(seg(u5, .7, .86));
    CHI.tip.position.y = -2.6 * ein(seg(u5, .27, .4)); CHI.tip.visible = u5 < .4;
    CHI.stem.position.set(gone * 1.2, gone * 2.4, 0); CHI.stem.rotation.z = gone * 2;
  }

  // knife: slices the bun (flat), then chops the leaf and the chilli
  knife.visible = false;
  if (u1 > .08 && u1 < .7) {
    knife.visible = true;
    const ex = lerp(lerp(2.4, 1.05, eout(cutIn)), -1.05, eio(cut)) + lerp(0, -2.6, ein(cutOut));
    const saw = reduce ? 0 : Math.sin(cut * 38) * .22 * Math.sin(cut * Math.PI);
    knife.quaternion.copy(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), .16)).multiply(knifeFlat);
    knife.position.set(ex + .36, BB_TOP + .004, .8 + saw);
  } else if (u4 > .2 && u4 < .66) {
    knife.visible = true;
    const inn = eout(seg(u4, .2, .3)), out = ein(seg(u4, .58, .66)), cuts = 9;
    const cx = lerp(.72, -.76, chop), hop = Math.abs(Math.sin(chop * cuts * Math.PI));
    const p = V(cx + (1 - inn) * 1.6 - out * 2.2, LET.LY - .04 + .36 * hop + (1 - inn) * .8 + out * 1.2 + .36, .8);
    knife.position.copy(rotY(p, LET.yaw)); knife.quaternion.copy(qYaw(LET.yaw)).multiply(knifeChop);
  } else if (u5 > .2 && u5 < .78) {
    knife.visible = true;
    const inn = eout(seg(u5, .2, .26)), out = ein(seg(u5, .7, .78));
    const cx = lerp(.42 + .07 * (CHI.n - 1) - .035, -.42 + .035, slice) + .035, hop = Math.abs(Math.sin(slice * CHI.n * Math.PI));
    const p = V(cx + (1 - inn) * 1.6 + out * 2, CHI.CY - .13 + .34 * hop + (1 - inn) * .8 + out * 1.4 + .36, .8);
    knife.position.copy(rotY(p, CHI.yaw)); knife.quaternion.copy(qYaw(CHI.yaw)).multiply(knifeChop);
  }

  // 06 · sauce spicy: the bottle draws a zigzag over the top
  const sz = eio(seg(u6, .12, .8)), segs = Math.floor(SAUCE_SEG * sz);
  sauce.visible = segs > 0;
  sauce.geometry.setDrawRange(0, segs * SAUCE_RAD * 6);
  bottle.visible = u6 > .04 && u6 < .94;
  if (bottle.visible) {
    const tip = sauceCurve.getPointAt(clamp(sz, 0, 1)), inn = eout(seg(u6, .04, .12)), out = ein(seg(u6, .82, .94));
    bottle.position.set(tip.x + (1 - inn) * 1.5, tip.y + .06 + (1 - inn) * 2 + out * 3, tip.z);
    bottle.rotation.set(0, 0, -.35 + .15 * Math.sin(sz * 20));
  }

  // 07 · the crown back on, then their flag
  const stab = eout(seg(u7, .42, .54));
  pick.visible = u7 > .42;
  pick.position.set(.12, lerp(TOP_Y + 3.2, TOP_Y + .02, stab), -.08);
  pick.rotation.set(-.08, -.6, .06);
  if (pick.visible) {
    const arr = flagGeo.attributes.position.array, wav = reduce ? 0 : 1;
    for (let k = 0; k < arr.length; k += 3) { const x = flagBase[k]; arr[k + 2] = flagBase[k + 2] + wav * Math.sin(x * 9 - time * 4) * .025 * (x / .56); }
    flagGeo.attributes.position.needsUpdate = true; flagGeo.computeVertexNormals();
  }

  // the recipe line and the flood need nothing else; tell the page what is on screen (tests read this)
  return cam.lift < 9 && !(seg(u3, .64, .88) >= 1 && seg(u4, .3, .5) <= 0);
}

/* ------------------------------------------------------------------ loop */
function resize() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, mobile() ? 1.75 : 2));
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  measure();
}
addEventListener('resize', resize);
addEventListener('load', measure);
new ResizeObserver(measure).observe(document.body);
resize();

let tS = scrollT(), last = performance.now(), forced = null, shown = true;
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  const tT = forced ?? scrollT();
  tS = reduce || forced !== null ? tT : lerp(tS, tT, 1 - Math.exp(-dt * 7));
  if (Math.abs(tT - tS) < 1e-4) tS = tT;
  const vis = pose(tS, now / 1000, dt);
  if (vis) { renderer.render(scene, camera); shown = true; }
  else if (shown) { renderer.clear(); shown = false; }
  requestAnimationFrame(frame);
}
requestAnimationFrame(t => { last = t; frame(t); canvas.classList.add('is-on'); });

// for the checks in tools/: jump the scene to any t without scrolling
window.__ps = { t: () => tS, set: t => { forced = t; }, release: () => { forced = null; }, frame: () => { const v = pose(forced ?? tS, performance.now() / 1000, 0); renderer.render(scene, camera); return v; } };
