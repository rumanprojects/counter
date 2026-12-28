// Skinny Bitch Run — a small third-person night street with two bars.
// Pick a character, walk into a bar's glowing ring, then tap as fast as you
// can to finish the drink.
import * as THREE from './vendor/three.module.min.js';

const $ = (id) => document.getElementById(id);
const modal = $('game-modal'), cv = $('game'), panel = $('panel');
const hint = $('hud-hint'), hudTimer = $('hud-timer'), hudBig = $('hud-big'), hudSips = $('hud-sips');
const stick = $('stick'), radar = $('radar'), rctx = radar.getContext('2d');

const BARS = {
  kozicka: { name: 'Kozička', sips: 25, x: -7, neon: '#ff4d6d', wall: 0x3a1418, facade: '#2b1516' },
  bukowski: { name: 'Bukowski', sips: 40, x: 7, neon: '#ffd166', wall: 0x1a4030, facade: '#14261c' },
};
const CHARS = {
  vaneska: { name: 'Vaneska', src: 'characters/vaneska.webp', h: 1.72, aspect: 325 / 1000 },
  erik: { name: 'Erik', src: 'characters/erik.webp', h: 1.86, aspect: 302 / 1000 },
};
const DOOR_Z = -7.3;

// ---------- challenge link (?bar=kozicka&t=3.42&by=Name) ----------
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const qs = new URLSearchParams(location.search);
let challenge = null;
{
  const t = parseFloat(qs.get('t')), b = qs.get('bar');
  if (BARS[b] && t > 0 && t < 600) challenge = { bar: b, t, by: (qs.get('by') || 'Someone').slice(0, 20) };
}
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
};
const bestOf = (b) => parseFloat(store.get('sb_best_' + b)) || null;

// ---------- state ----------
let state = 'select'; // select | street | menu | countdown | drink | result
let me = 'vaneska', bar = null, mode = 'solo';
let players = [];
let tStart = 0, tCount = 0, elapsed = 0;
let running = false, clock = 0;
const input = { x: 0, y: 0 };
const keys = new Set();
const hero = { x: 0, z: 6.5, yaw: 0, walk: 0, moving: false };
const buddy = { x: 1.1, z: 6.2, walk: 0, moving: false };

// ---------- renderer ----------
const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
const NIGHT = 0x1d1714;

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const glowTex = canvasTex(128, 128, (g) => {
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,.45)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
});
function glow(color, size, opacity = 1) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
  s.scale.setScalar(size);
  return s;
}
function neonTex(label, color) {
  return canvasTex(1024, 256, (g, w, h) => {
    g.font = '900 150px Haettenschweiler, "Arial Narrow Bold", Impact, "Arial Narrow", sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = color;
    for (const blur of [60, 30, 12]) { g.shadowBlur = blur; g.fillStyle = color; g.fillText(label, w / 2, h / 2 + 8); }
    g.shadowBlur = 0; g.fillStyle = 'rgba(255,255,255,.8)'; g.fillText(label, w / 2, h / 2 + 8);
  });
}
const signs = {};
for (const k in BARS) signs[k] = neonTex(BARS[k].name.toUpperCase(), BARS[k].neon);

// ---------- characters (upright cut-outs that always face the camera) ----------
const loader = new THREE.TextureLoader();
const charTex = {};
for (const k in CHARS) {
  charTex[k] = loader.load(CHARS[k].src);
  charTex[k].colorSpace = THREE.SRGBColorSpace;
}
function makeChar(k, tint) {
  const c = CHARS[k];
  const geo = new THREE.PlaneGeometry(c.h * c.aspect, c.h);
  geo.translate(0, c.h / 2, 0);
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: charTex[k], transparent: true, alphaTest: 0.4, color: tint, side: THREE.DoubleSide }));
  return m;
}
function face(mesh, cam) { mesh.rotation.y = Math.atan2(cam.position.x - mesh.position.x, cam.position.z - mesh.position.z); }

// ================= STREET =================
const street = new THREE.Scene();
street.background = new THREE.Color(NIGHT);
street.fog = new THREE.Fog(NIGHT, 14, 62);
const cam = new THREE.PerspectiveCamera(62, 1, 0.1, 140);
street.add(new THREE.HemisphereLight(0x8f9fc0, 0x2a2018, 0.9));

{ // road, sidewalks
  const roadTex = canvasTex(128, 256, (g, w, h) => {
    g.fillStyle = '#17181c'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.05})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
    g.fillStyle = '#b9a550'; g.fillRect(0, h / 2 - 3, w * 0.55, 6);
    g.fillStyle = '#8a8c92'; g.fillRect(0, 4, w, 4); g.fillRect(0, h - 8, w, 4);
  });
  roadTex.wrapS = THREE.RepeatWrapping; roadTex.repeat.set(40, 1);
  const road = new THREE.Mesh(new THREE.PlaneGeometry(160, 10), new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.32, metalness: 0.35 }));
  road.rotation.x = -Math.PI / 2;
  street.add(road);
  const paveTex = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#4a4b52'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 3; g.strokeRect(0, 0, w, h);
  });
  paveTex.wrapS = paveTex.wrapT = THREE.RepeatWrapping; paveTex.repeat.set(80, 2);
  for (const z of [-7, 7]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(160, 0.16, 4), new THREE.MeshStandardMaterial({ map: paveTex, roughness: 0.6 }));
    p.position.set(0, 0.08, z);
    street.add(p);
  }
}

// buildings with lit windows
const winTex = [0, 1, 2, 3].map((i) => canvasTex(256, 512, (g, w, h) => {
  g.fillStyle = ['#221c1a', '#1c2024', '#27211c', '#1a1a1e'][i]; g.fillRect(0, 0, w, h);
  for (let r = 0; r < 10; r++) for (let c = 0; c < 5; c++) {
    const lit = Math.random() < 0.3;
    g.fillStyle = lit ? (Math.random() < 0.75 ? '#e9b765' : '#9fc4d8') : '#0c0d10';
    g.fillRect(18 + c * 46, 16 + r * 50, 30, 34);
  }
}));
function building(x, w, h, side, tex) {
  const t = winTex[tex].clone();
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(Math.max(1, Math.round(w / 6)), Math.max(1, Math.round(h / 12)));
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 12), new THREE.MeshLambertMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.85 }));
  m.position.set(x, h / 2, side * 15);
  street.add(m);
}
{
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const side of [-1, 1]) {
    let x = -78;
    while (x < 78) {
      let w = 8 + Math.floor(rnd() * 3) * 2;
      if (side === -1 && x < 12 && x + w > -12) { // leave room for the two bars and the gap between
        if (x < -12) w = -12 - x; else { x = 12; continue; }
      }
      if (w > 0) building(x + w / 2, w - 0.3, 12 + Math.floor(rnd() * 5) * 4, side, Math.floor(rnd() * 4));
      x += w;
    }
  }
  building(0, 3.7, 20, -1, 3); // narrow house between the bars
}

// the two bars
const markers = [];
for (const k in BARS) {
  const b = BARS[k];
  const upper = winTex[k === 'kozicka' ? 0 : 1].clone();
  upper.wrapS = upper.wrapT = THREE.RepeatWrapping; upper.repeat.set(2, 1);
  const body = new THREE.Mesh(new THREE.BoxGeometry(9.7, 11, 12), new THREE.MeshLambertMaterial({ map: upper, emissive: 0xffffff, emissiveMap: upper, emissiveIntensity: 0.8 }));
  body.position.set(b.x, 5.5, -15);
  street.add(body);

  const front = canvasTex(1024, 384, (g, w, h) => {
    g.fillStyle = b.facade; g.fillRect(0, 0, w, h);
    for (const wx of [60, 660]) { // big warm windows with people inside
      const gr = g.createLinearGradient(0, 90, 0, 330);
      gr.addColorStop(0, '#ffcf8a'); gr.addColorStop(1, '#a8632c');
      g.fillStyle = gr; g.fillRect(wx, 90, 300, 220);
      g.fillStyle = 'rgba(20,10,8,.8)';
      for (let i = 0; i < 4; i++) { const px = wx + 40 + i * 70; g.beginPath(); g.arc(px, 210, 22, 0, 7); g.fill(); g.fillRect(px - 30, 232, 60, 80); }
      g.strokeStyle = '#0c0808'; g.lineWidth = 10; g.strokeRect(wx, 90, 300, 220); g.beginPath(); g.moveTo(wx + 150, 90); g.lineTo(wx + 150, 310); g.stroke();
    }
    g.fillStyle = '#0a0606'; g.fillRect(430, 70, 164, 314);
    g.fillStyle = '#ffb868'; g.fillRect(450, 95, 124, 150);
    g.fillStyle = b.neon; g.fillRect(430, 60, 164, 8);
    g.fillStyle = b.neon; g.fillRect(0, 0, w, 10);
  });
  const facade = new THREE.Mesh(new THREE.PlaneGeometry(9.7, 3.6), new THREE.MeshBasicMaterial({ map: front }));
  facade.position.set(b.x, 1.8 + 0.16, -8.97);
  street.add(facade);

  const sign = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 1.8), new THREE.MeshBasicMaterial({ map: signs[k], transparent: true, depthWrite: false }));
  sign.position.set(b.x, 4.9, -8.9);
  street.add(sign);
  const board = new THREE.Mesh(new THREE.BoxGeometry(7.6, 1.9, 0.2), new THREE.MeshLambertMaterial({ color: 0x0b0a0a }));
  board.position.set(b.x, 4.9, -8.95);
  street.add(board);

  const pl = new THREE.PointLight(b.neon, 60, 16, 1.8);
  pl.position.set(b.x, 3.4, -6.6);
  street.add(pl);

  // walk-in marker: glowing ring on the pavement + a floating gem
  const ring = new THREE.Mesh(
    new THREE.CylinderGeometry(0.95, 0.95, 1.1, 32, 1, true),
    new THREE.MeshBasicMaterial({ color: b.neon, transparent: true, opacity: 0.32, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  ring.position.set(b.x, 0.7, DOOR_Z);
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.28), new THREE.MeshBasicMaterial({ color: b.neon }));
  gem.position.set(b.x, 3, DOOR_Z);
  const halo = glow(b.neon, 2.2, 0.6);
  gem.add(halo);
  street.add(ring, gem);
  markers.push({ k, ring, gem });
}

// street lamps
for (let i = -5; i <= 5; i++) {
  const x = i * 12 + 6, z = i % 2 ? 5.5 : -5.5;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 5.4, 6), new THREE.MeshLambertMaterial({ color: 0x15171a }));
  pole.position.set(x, 2.7, z);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 1.5), pole.material);
  arm.position.set(x, 5.35, z - Math.sign(z) * 0.7);
  const head = glow(0xffb060, 3.2, 0.9);
  head.position.set(x, 5.2, z - Math.sign(z) * 1.4);
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(11, 11), new THREE.MeshBasicMaterial({ map: glowTex, color: 0xff9a40, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false }));
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(x, 0.2, z - Math.sign(z) * 1.4);
  street.add(pole, arm, head, pool);
  if (Math.abs(i) <= 2) {
    const l = new THREE.PointLight(0xffa050, 70, 20, 1.7);
    l.position.copy(head.position);
    street.add(l);
  }
}

// traffic
const cars = [];
{
  const glass = new THREE.MeshStandardMaterial({ color: 0x0c1016, roughness: 0.2, metalness: 0.6 });
  const tyre = new THREE.MeshLambertMaterial({ color: 0x0a0a0a });
  const lampF = new THREE.MeshBasicMaterial({ color: 0xfff2c8 }), lampR = new THREE.MeshBasicMaterial({ color: 0xff2a2a });
  [[-30, -2.5, 0xa8322e], [14, -2.5, 0xd2b63c], [-8, 2.5, 0x39557f], [36, 2.5, 0x8d9299]].forEach(([x, z, col]) => {
    const g = new THREE.Group();
    const paint = new THREE.MeshStandardMaterial({ color: col, roughness: 0.35, metalness: 0.5 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.62, 1.8), paint); body.position.y = 0.62;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.56, 1.6), glass); cabin.position.set(-0.2, 1.2, 0);
    g.add(body, cabin);
    for (const sx of [-1.35, 1.35]) for (const sz of [-0.85, 0.85]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 12), tyre);
      w.rotation.x = Math.PI / 2; w.position.set(sx, 0.34, sz); g.add(w);
    }
    for (const sz of [-0.6, 0.6]) {
      const f = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, 0.36), lampF); f.position.set(2.16, 0.68, sz);
      const r = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, 0.36), lampR); r.position.set(-2.16, 0.7, sz);
      const fg = glow(0xfff0c0, 1.8, 0.8); fg.position.set(2.3, 0.68, sz);
      g.add(f, r, fg);
    }
    const dir = z > 0 ? 1 : -1;
    if (dir < 0) g.rotation.y = Math.PI;
    g.position.set(x, 0, z);
    street.add(g);
    cars.push({ g, dir, v: 6 + Math.random() * 1.5 });
  });
}

// rain
const RAIN = 500;
const rainPos = new Float32Array(RAIN * 6);
const drops = Array.from({ length: RAIN }, () => ({ x: (Math.random() - 0.5) * 34, y: Math.random() * 14, z: (Math.random() - 0.5) * 34, v: 14 + Math.random() * 8 }));
const rainGeo = new THREE.BufferGeometry();
rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: 0xa9bbd6, transparent: true, opacity: 0.28 }));
rain.frustumCulled = false;
street.add(rain);

// the couple on the street
const shadowMat = new THREE.MeshBasicMaterial({ map: glowTex, color: 0x000000, transparent: true, opacity: 0.6, depthWrite: false });
const actors = {};
for (const k in CHARS) {
  const mesh = makeChar(k, 0xcdbfb8);
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3), shadowMat);
  sh.rotation.x = -Math.PI / 2;
  street.add(mesh, sh);
  actors[k] = { mesh, sh };
}

// ================= BAR INTERIOR =================
const inside = new THREE.Scene();
inside.background = new THREE.Color(0x0c0808);
const icam = new THREE.PerspectiveCamera(45, 1, 0.1, 40);
inside.add(new THREE.AmbientLight(0xffe2c4, 0.5));
const warm = new THREE.PointLight(0xffb870, 26, 14, 1.6); warm.position.set(0, 3.2, 2.2); inside.add(warm);
const neonLight = new THREE.PointLight(0xffffff, 14, 9, 1.6); neonLight.position.set(0, 2.9, -0.6); inside.add(neonLight);

const wallMat = new THREE.MeshLambertMaterial({ color: 0x5a2024 });
const wall = new THREE.Mesh(new THREE.PlaneGeometry(14, 6), wallMat); wall.position.set(0, 3, -1.7); inside.add(wall);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 8), new THREE.MeshLambertMaterial({ color: 0x1a1210 })); floor.rotation.x = -Math.PI / 2; inside.add(floor);
const inSign = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.65), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }));
inSign.position.set(0, 3.05, -1.6); inside.add(inSign);
{
  const wood = new THREE.MeshLambertMaterial({ color: 0x24120c });
  const cols = [0x7fb08a, 0xc98f4a, 0x8a6fb0, 0xd0d0d0, 0xb05a5a, 0x4a8fb0];
  for (const y of [1.95, 2.45]) {
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(6, 0.05, 0.22), wood); shelf.position.set(0, y, -1.58); inside.add(shelf);
    for (let i = 0; i < 26; i++) {
      const h = 0.22 + ((i * 7 + y * 10) % 5) * 0.03, c = cols[(i * 3 + Math.round(y * 4)) % cols.length];
      const bt = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, h, 8), new THREE.MeshLambertMaterial({ color: c, emissive: c, emissiveIntensity: 0.25 }));
      bt.position.set(-2.85 + i * 0.228, y + 0.025 + h / 2, -1.58);
      inside.add(bt);
    }
  }
  const counter = new THREE.Mesh(new THREE.BoxGeometry(14, 1.02, 0.9), new THREE.MeshLambertMaterial({ color: 0x3b2114 })); counter.position.set(0, 0.51, 0.35);
  const top = new THREE.Mesh(new THREE.BoxGeometry(14, 0.05, 1), new THREE.MeshStandardMaterial({ color: 0x6a3d22, roughness: 0.25, metalness: 0.2 })); top.position.set(0, 1.045, 0.35);
  inside.add(counter, top);
}
const COUNTER_Y = 1.07;

function makeGlass() {
  const g = new THREE.Group();
  const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.09, 0.4, 28, 1, true), new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.22, roughness: 0.05, side: THREE.DoubleSide, depthWrite: false }));
  shell.position.y = 0.2; shell.renderOrder = 3;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.025, 28), new THREE.MeshStandardMaterial({ color: 0xdfeaf0, transparent: true, opacity: 0.5 }));
  base.position.y = 0.012;
  const lg = new THREE.CylinderGeometry(0.106, 0.086, 0.36, 28); lg.translate(0, 0.18, 0);
  const liquid = new THREE.Mesh(lg, new THREE.MeshStandardMaterial({ color: 0xd6f2df, transparent: true, opacity: 0.62, roughness: 0.1, emissive: 0x6f9a80, emissiveIntensity: 0.35 }));
  liquid.position.y = 0.025; liquid.renderOrder = 2;
  const iceMat = new THREE.MeshStandardMaterial({ color: 0xf2fbff, transparent: true, opacity: 0.75, roughness: 0.1 });
  const ice = [new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.07), iceMat), new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.06), iceMat)];
  ice[0].rotation.set(0.4, 0.6, 0.2); ice[1].rotation.set(0.2, 0.1, 0.7);
  const lime = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.014, 20), new THREE.MeshLambertMaterial({ color: 0xa6dc4a, emissive: 0x4f7a12, emissiveIntensity: 0.5 }));
  lime.rotation.x = Math.PI / 2; lime.rotation.z = 0.3; lime.position.set(-0.115, 0.4, 0);
  const straw = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.6, 8), new THREE.MeshBasicMaterial({ color: 0xff5d8f }));
  straw.position.set(0.035, 0.31, 0); straw.rotation.z = -0.22;
  g.add(base, liquid, ...ice, shell, lime, straw);
  g.userData = { liquid, ice };
  return g;
}
function setFrac(g, f) {
  const { liquid, ice } = g.userData;
  liquid.scale.y = Math.max(0.001, f);
  liquid.visible = f > 0;
  const top = 0.025 + 0.36 * f;
  ice[0].position.set(-0.03, Math.max(0.06, top - 0.03), 0.01);
  ice[1].position.set(0.04, Math.max(0.055, top - 0.045), -0.02);
}
const glasses = [makeGlass(), makeGlass()];
glasses.forEach((g) => inside.add(g));
const inChars = { vaneska: makeChar('vaneska', 0xffffff), erik: makeChar('erik', 0xffffff) };
for (const k in inChars) inside.add(inChars[k]);

function layoutInside() {
  const duel = mode === 'duel' && state !== 'menu';
  const other = me === 'vaneska' ? 'erik' : 'vaneska';
  if (duel) {
    glasses[0].position.set(-0.42, COUNTER_Y, 0.45); glasses[1].position.set(0.42, COUNTER_Y, 0.45);
    glasses[1].visible = true;
    inChars.vaneska.position.set(-0.42, 0, -0.55); inChars.erik.position.set(0.42, 0, -0.55);
  } else {
    glasses[0].position.set(0, COUNTER_Y, 0.45); glasses[1].visible = false;
    inChars[me].position.set(-0.36, 0, -0.5); inChars[other].position.set(0.42, 0, -0.75);
  }
}

// ---------- sizing ----------
function resize() {
  const w = modal.clientWidth || window.innerWidth, h = modal.clientHeight || window.innerHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  const a = w / h;
  cam.aspect = icam.aspect = a;
  cam.fov = a < 1 ? 74 : 60;
  cam.updateProjectionMatrix();
  icam.position.set(0, 1.62, Math.max(2.7, 0.9 / (Math.tan(THREE.MathUtils.degToRad(22.5)) * a)));
  icam.lookAt(0, 1.45, 0);
  icam.updateProjectionMatrix();
}
window.addEventListener('resize', resize);

// ---------- panels ----------
function show(html, full) {
  panel.className = 'panel' + (full ? ' full' : '');
  panel.innerHTML = html;
}
function selectPanel() {
  show(`<h3>Choose your character</h3>
    <div class="chars">
      ${Object.keys(CHARS).map((k) => `<button data-act="pick" data-who="${k}"><img src="${CHARS[k].src}" alt="">${CHARS[k].name}</button>`).join('')}
    </div>`, true);
}
function menuPanel() {
  const b = BARS[bar], best = bestOf(bar);
  const ch = challenge && challenge.bar === bar ? `<p>${esc(challenge.by)}'s time to beat: <b>${challenge.t.toFixed(2)} s</b></p>` : '';
  show(`<h3>${b.name}</h3>
    <p>One Skinny Bitch, ${b.sips} sips. Tap as fast as you can.</p>
    ${best ? `<p>Your best here: <b>${best.toFixed(2)} s</b></p>` : ''}${ch}
    <div class="btns">
      <button class="primary" data-act="solo">Drink solo</button>
      <button data-act="duel">Duel on one phone</button>
      <button data-act="leave">Leave bar</button>
    </div>`);
}
function resultPanel() {
  const b = BARS[bar];
  if (mode === 'duel') {
    const w = players[0].done != null ? 0 : 1;
    const names = [CHARS.vaneska.name, CHARS.erik.name];
    show(`<h3>${names[w]} wins!</h3>
      <div class="big">${players[w].done.toFixed(2)} s</div>
      <p>${names[1 - w]} still had ${players[1 - w].left} sips left.</p>
      <div class="btns"><button class="primary" data-act="duel">Rematch</button><button data-act="menu">Back</button></div>`);
    return;
  }
  const t = players[0].done, prev = bestOf(bar), isBest = !prev || t < prev;
  if (isBest) store.set('sb_best_' + bar, t.toFixed(2));
  let ch = '';
  if (challenge && challenge.bar === bar) {
    ch = t < challenge.t
      ? `<p class="good">You beat ${esc(challenge.by)} by ${(challenge.t - t).toFixed(2)} s!</p>`
      : `<p>${esc(challenge.by)} is still ${(t - challenge.t).toFixed(2)} s faster.</p>`;
  }
  show(`<h3>Glass empty!</h3>
    <div class="big">${t.toFixed(2)} s</div>
    <p>${(b.sips / t).toFixed(1)} sips per second at ${b.name}${isBest ? ' · <span class="good">new best!</span>' : ` · best ${prev.toFixed(2)} s`}</p>
    ${ch}
    <div class="btns">
      <button class="primary" data-act="share">Send as challenge</button>
      <button data-act="solo">Again</button>
      <button data-act="menu">Back</button>
    </div>`);
}
async function share() {
  const t = players[0].done.toFixed(2), name = CHARS[me].name;
  const url = `${location.origin}${location.pathname}?bar=${bar}&t=${t}&by=${encodeURIComponent(name)}`;
  const msg = `I finished a Skinny Bitch at ${BARS[bar].name} in ${t} s. Beat me ❤`;
  const btn = panel.querySelector('[data-act="share"]');
  try {
    if (navigator.share) { await navigator.share({ text: msg, url }); return; }
    await navigator.clipboard.writeText(`${msg} ${url}`);
    if (btn) btn.textContent = 'Link copied!';
  } catch (e) {
    if (e && e.name === 'AbortError') return;
    window.prompt('Copy this link:', url);
  }
}
panel.addEventListener('click', (e) => {
  const btn = e.target.closest('button');
  const act = btn?.dataset.act;
  if (!act) return;
  if (act === 'pick') { me = btn.dataset.who; toStreet(); }
  else if (act === 'solo' || act === 'duel') startRound(act);
  else if (act === 'menu') { state = 'menu'; hud(); layoutInside(); menuPanel(); }
  else if (act === 'leave') leaveBar();
  else if (act === 'share') share();
});

// ---------- flow ----------
function hud() {
  const drinking = state === 'drink' || state === 'result';
  radar.hidden = state !== 'street';
  hint.textContent = state === 'street' ? 'Walk into a glowing ring' : state === 'drink' ? 'Tap! Tap! Tap!' : '';
  hudTimer.hidden = !drinking;
  hudBig.hidden = state !== 'countdown';
  hudSips.hidden = !(drinking || state === 'countdown');
}
function toStreet() {
  state = 'street'; bar = null;
  input.x = input.y = 0; keys.clear();
  show(''); hud();
}
function enterBar(k) {
  bar = k; state = 'menu'; mode = 'solo';
  input.x = input.y = 0; keys.clear(); stick.hidden = true;
  wallMat.color.set(BARS[k].wall);
  inSign.material.map = signs[k]; inSign.material.needsUpdate = true;
  neonLight.color.set(BARS[k].neon);
  glasses.forEach((g) => setFrac(g, 1));
  layoutInside(); hud(); menuPanel();
}
function leaveBar() {
  hero.x = BARS[bar].x; hero.z = DOOR_Z + 2; hero.yaw = hero.x < 0 ? Math.PI / 2 : -Math.PI / 2; // step out looking along the street
  buddy.x = hero.x; buddy.z = hero.z + 1.05;
  snapCam = true;
  toStreet();
}
function startRound(m) {
  mode = m;
  const n = BARS[bar].sips;
  players = (m === 'duel' ? [0, 1] : [0]).map(() => ({ left: n, done: null, shake: 0 }));
  glasses.forEach((g) => setFrac(g, 1));
  state = 'countdown'; tCount = performance.now(); elapsed = 0;
  layoutInside(); show(''); hud(); sipsHud();
}
function sipsHud() {
  const s = hudSips.children;
  const label = (p, who) => `${who ? who + '\n' : ''}${p.left > 0 ? p.left + ' sips' : 'empty!'}`;
  if (mode === 'duel') { s[0].textContent = label(players[0], CHARS.vaneska.name); s[1].textContent = label(players[1], CHARS.erik.name); }
  else { s[0].textContent = label(players[0], ''); s[1].textContent = ''; }
}
function sip(i) {
  const p = players[i];
  if (state !== 'drink' || !p || p.left <= 0) return;
  p.left--; p.shake = 1;
  setFrac(glasses[i], p.left / BARS[bar].sips);
  if (p.left === 0) {
    p.done = (performance.now() - tStart) / 1000;
    elapsed = p.done;
    state = 'result';
    hudTimer.textContent = elapsed.toFixed(2);
    hud();
    setTimeout(() => { if (state === 'result') resultPanel(); }, 500);
  }
  sipsHud();
}

// ---------- input ----------
let stickId = null, stickO = null;
cv.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  if (state === 'drink') { sip(mode === 'duel' && e.clientX > modal.clientWidth / 2 ? 1 : 0); return; }
  if (state !== 'street' || stickId !== null) return;
  stickId = e.pointerId; stickO = { x: e.clientX, y: e.clientY };
  cv.setPointerCapture?.(e.pointerId);
  stick.hidden = false;
  stick.style.left = e.clientX + 'px'; stick.style.top = e.clientY + 'px';
  stick.firstElementChild.style.transform = '';
});
cv.addEventListener('pointermove', (e) => {
  if (e.pointerId !== stickId) return;
  let dx = (e.clientX - stickO.x) / 50, dy = (e.clientY - stickO.y) / 50;
  const l = Math.hypot(dx, dy);
  if (l > 1) { dx /= l; dy /= l; }
  input.x = dx; input.y = dy;
  stick.firstElementChild.style.transform = `translate(${dx * 34}px, ${dy * 34}px)`;
});
const endStick = (e) => {
  if (e.pointerId !== stickId) return;
  stickId = null; input.x = input.y = 0; stick.hidden = true;
};
cv.addEventListener('pointerup', endStick);
cv.addEventListener('pointercancel', endStick);

const norm = (e) => (e.key.length === 1 ? e.key.toLowerCase() : e.key);
window.addEventListener('keydown', (e) => {
  if (!running) return;
  const k = norm(e);
  if (k === 'Escape') { close(); return; }
  if (state === 'street' && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'w', 'a', 's', 'd'].includes(k)) { keys.add(k); e.preventDefault(); }
  if (state === 'drink' && !e.repeat) {
    if (mode === 'solo' && (k === ' ' || k === 'Enter')) { sip(0); e.preventDefault(); }
    if (mode === 'duel' && k === 'a') sip(0);
    if (mode === 'duel' && k === 'l') sip(1);
  }
});
window.addEventListener('keyup', (e) => keys.delete(norm(e)));

// ---------- update ----------
let snapCam = true;
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();

function updateStreet(dt) {
  let ix = input.x, iy = input.y;
  if (keys.has('ArrowLeft') || keys.has('a')) ix -= 1;
  if (keys.has('ArrowRight') || keys.has('d')) ix += 1;
  if (keys.has('ArrowUp') || keys.has('w')) iy -= 1;
  if (keys.has('ArrowDown') || keys.has('s')) iy += 1;
  const l = Math.hypot(ix, iy);
  if (l > 1) { ix /= l; iy /= l; }

  // forward/back along the camera, sideways turns the view like a third-person camera
  hero.yaw += ix * 1.9 * dt;
  const fx = Math.sin(hero.yaw), fz = -Math.cos(hero.yaw);
  const fwd = -iy * (iy < 0 ? 4.6 : 2.6), strafe = ix * 1.6;
  hero.x += (fx * fwd + -fz * strafe) * dt;
  hero.z += (fz * fwd + fx * strafe) * dt;
  hero.moving = Math.abs(fwd) > 0.3 || Math.abs(ix) > 0.3;
  if (hero.moving) hero.walk += dt * 9;
  hero.x = Math.max(-32, Math.min(32, hero.x));
  hero.z = Math.max(-8.5, Math.min(8.5, hero.z));

  // traffic gives way to pedestrians and to the car in front
  for (const c of cars) {
    const p = c.g.position;
    const ahead = (x) => (x - p.x) * c.dir;
    const ped = [hero, buddy].some((a) => Math.abs(a.z - p.z) < 2.3 && ahead(a.x) > 2.5 && ahead(a.x) < 9);
    const jam = cars.some((o) => o !== c && o.dir === c.dir && ahead(o.g.position.x) > 0 && ahead(o.g.position.x) < 9);
    if (!ped && !jam) p.x += c.dir * c.v * dt;
    if (p.x > 66) p.x = -66;
    if (p.x < -66) p.x = 66;
    for (const a of [hero, buddy]) { // nobody walks through a car
      if (Math.abs(a.x - p.x) < 2.6 && Math.abs(a.z - p.z) < 1.4) a.z = p.z + (a.z >= p.z ? 1.4 : -1.4);
    }
  }

  // partner tags along a step behind
  const tx = hero.x - fx * 0.3 - fz * 1.05, tz = hero.z - fz * 0.3 + fx * 1.05;
  const bd = Math.hypot(tx - buddy.x, tz - buddy.z);
  buddy.moving = bd > 0.25;
  if (buddy.moving) {
    const step = Math.min(bd, (bd > 3 ? 6 : 4.2) * dt);
    buddy.x += (tx - buddy.x) / bd * step; buddy.z += (tz - buddy.z) / bd * step;
    buddy.walk += dt * 9;
  }

  // camera
  const dist = cam.aspect < 1 ? 5.6 : 4.8;
  camPos.set(hero.x - fx * dist, 2.5, Math.max(-8.7, Math.min(8.7, hero.z - fz * dist)));
  camLook.set(hero.x + fx * 2, 1.35, hero.z + fz * 2);
  if (snapCam) { cam.position.copy(camPos); snapCam = false; } else cam.position.lerp(camPos, 1 - Math.exp(-dt * 7));
  cam.lookAt(camLook);

  const other = me === 'vaneska' ? 'erik' : 'vaneska';
  for (const [k, a] of [[me, hero], [other, buddy]]) {
    const { mesh, sh } = actors[k];
    mesh.position.set(a.x, 0.16 + (a.moving ? Math.abs(Math.sin(a.walk)) * 0.07 : 0), a.z);
    face(mesh, cam);
    mesh.rotation.z = a.moving ? Math.sin(a.walk) * 0.04 : 0;
    sh.position.set(a.x, 0.18, a.z);
  }

  for (const m of markers) {
    const s = 1 + Math.sin(clock * 3) * 0.06;
    m.ring.scale.set(s, 1, s);
    m.gem.position.y = 3 + Math.sin(clock * 2.2) * 0.2;
    m.gem.rotation.y = clock * 1.5;
    if (Math.hypot(hero.x - BARS[m.k].x, hero.z - DOOR_Z) < 0.95) { enterBar(m.k); return; }
  }

  // rain follows the camera
  for (let i = 0; i < RAIN; i++) {
    const d = drops[i];
    d.y -= d.v * dt;
    if (d.y < 0) d.y += 14;
    const x = cam.position.x + d.x, z = cam.position.z + d.z, o = i * 6;
    rainPos[o] = x; rainPos[o + 1] = d.y; rainPos[o + 2] = z;
    rainPos[o + 3] = x - 0.05; rainPos[o + 4] = d.y + 0.45; rainPos[o + 5] = z;
  }
  rainGeo.attributes.position.needsUpdate = true;
  drawRadar();
}

function drawRadar() {
  const g = rctx, S = 220, R = S / 2, sc = 3.2;
  const cy = Math.cos(hero.yaw), sy = Math.sin(hero.yaw);
  const to = (x, z) => { const dx = x - hero.x, dz = z - hero.z; return [R + (dx * cy + dz * sy) * sc, R - (dx * sy - dz * cy) * sc]; };
  g.clearRect(0, 0, S, S);
  g.save();
  g.beginPath(); g.arc(R, R, R, 0, 7); g.clip();
  g.fillStyle = 'rgba(28,30,34,.9)'; g.fillRect(0, 0, S, S);
  const quad = (x0, z0, x1, z1, col) => {
    g.fillStyle = col; g.beginPath();
    [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].forEach(([x, z], i) => { const [px, py] = to(x, z); i ? g.lineTo(px, py) : g.moveTo(px, py); });
    g.fill();
  };
  quad(-80, -9, 80, 9, '#6f7178'); quad(-80, -5, 80, 5, '#3c3d42');
  for (const c of cars) { const [px, py] = to(c.g.position.x, c.g.position.z); g.fillStyle = '#cfcfcf'; g.fillRect(px - 3, py - 3, 6, 6); }
  for (const k in BARS) {
    let [px, py] = to(BARS[k].x, DOOR_Z);
    const d = Math.hypot(px - R, py - R);
    if (d > R - 14) { px = R + (px - R) / d * (R - 14); py = R + (py - R) / d * (R - 14); }
    g.fillStyle = BARS[k].neon; g.beginPath(); g.arc(px, py, 11, 0, 7); g.fill();
    g.fillStyle = '#000'; g.font = 'bold 15px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(BARS[k].name[0], px, py + 1);
  }
  g.fillStyle = '#fff'; g.beginPath(); g.moveTo(R, R - 11); g.lineTo(R - 8, R + 8); g.lineTo(R + 8, R + 8); g.fill();
  g.restore();
}

function updateInside(dt) {
  if (state === 'countdown') {
    const left = 3 - (performance.now() - tCount) / 1000;
    if (left <= 0) { state = 'drink'; tStart = performance.now(); hud(); }
    else hudBig.innerHTML = `${Math.ceil(left)}<small>${mode === 'duel' ? 'Each taps their own side' : 'Get ready'}</small>`;
  }
  if (state === 'drink') { elapsed = (performance.now() - tStart) / 1000; hudTimer.textContent = elapsed.toFixed(2); }
  const live = state !== 'menu';
  glasses.forEach((g, i) => {
    const p = live ? players[i] : null;
    const sh = p ? p.shake : 0;
    if (p) p.shake = Math.max(0, p.shake - dt * 6);
    g.rotation.z = Math.sin(clock * 45) * 0.07 * sh;
    g.position.y = COUNTER_Y + sh * 0.025;
  });
  const duel = mode === 'duel' && live;
  const bob = { vaneska: 0, erik: 0 };
  if (duel) { bob.vaneska = players[0].shake; bob.erik = players[1].shake; }
  else if (live) bob[me] = players[0].shake;
  for (const k in inChars) {
    inChars[k].position.y = bob[k] * 0.04 + Math.sin(clock * 1.6 + (k === 'erik' ? 2 : 0)) * 0.008;
    face(inChars[k], icam);
  }
  inSign.material.opacity = Math.sin(clock * 11) > 0.97 ? 0.5 : 1;
}

let last = 0;
function frame(t) {
  if (!running) return;
  const dt = Math.min(0.05, (t - last) / 1000 || 0);
  last = t; clock += dt;
  if (bar) { updateInside(dt); renderer.render(inside, icam); }
  else {
    if (state === 'street') updateStreet(dt);
    else { // character select: slow drift along the street behind the menu
      cam.position.set(Math.sin(clock * 0.15) * 6, 3.2, 8.6); cam.lookAt(0, 3, -9);
      for (const k in actors) { actors[k].mesh.position.y = -10; actors[k].sh.position.y = -10; }
    }
    renderer.render(street, cam);
  }
  requestAnimationFrame(frame);
}

function close() {
  running = false;
  modal.hidden = true;
  document.body.classList.remove('playing');
}
$('game-close').addEventListener('click', close);

export function open() {
  modal.hidden = false;
  document.body.classList.add('playing');
  resize();
  if (state === 'select') { selectPanel(); hud(); }
  if (!running) { running = true; last = performance.now(); requestAnimationFrame(frame); }
}
