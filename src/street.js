// The night street: wet mosaic pavements, old-town houses, both bar fronts,
// parked cars, traffic and one car you can take for a drive.
import * as THREE from 'three';
import { Builder } from './build.js';
import * as T from './tex.js';

const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.85, ...o });
export const FRONT = 9, KERB = 4.4, END = 62;
export const DOORS = {
  kozicka: { x: -14, z: -8.1, out: 0 },
  bukowski: { x: 13.8, z: -8.3, out: 0 },
};

// ---------- car ----------
const carMat = {
  glass: std({ color: 0x070b12, roughness: 0.06, metalness: 0.7 }), tyre: std({ color: 0x0b0b0c }), rim: std({ color: 0x9aa0a8, metalness: 0.9, roughness: 0.3 }),
  black: std({ color: 0x101114, roughness: 0.6 }), head: new THREE.MeshBasicMaterial({ color: 0xfff1cc }), tail: new THREE.MeshBasicMaterial({ color: 0xff1a12 }), plate: std({ color: 0xe8e6da }),
  off: std({ color: 0xcfd6da, roughness: 0.1, metalness: 0.5 }), tailOff: std({ color: 0x5c0c0a, roughness: 0.2 }),
};
const paints = {};
export function makeCar(color, lights = false) {
  const paint = paints[color] || (paints[color] = std({ color, roughness: 0.22, metalness: 0.55 }));
  const g = new THREE.Group(), b = new Builder(g);
  const prof = (pts, width, bevel) => {
    const s = new THREE.Shape(); pts(s);
    const e = new THREE.ExtrudeGeometry(s, { depth: width - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 10 });
    e.translate(0, 0, -(width - bevel * 2) / 2); e.rotateY(-Math.PI / 2); return e;
  };
  // lower body with wheel arches (front = +z)
  b.add(paint, prof((s) => {
    s.moveTo(-1.95, 0.32); s.lineTo(-1.62, 0.30); s.absarc(-1.24, 0.32, 0.38, Math.PI, 0, true); s.lineTo(0.90, 0.28); s.absarc(1.28, 0.32, 0.38, Math.PI, 0, true);
    s.lineTo(1.96, 0.32); s.quadraticCurveTo(2.07, 0.5, 2.0, 0.66); s.quadraticCurveTo(1.86, 0.80, 1.5, 0.86); s.lineTo(0.92, 0.95); s.lineTo(-1.80, 0.97); s.quadraticCurveTo(-2.02, 0.9, -2.0, 0.6); s.closePath();
  }, 1.74, 0.07));
  // glasshouse and roof
  b.add(carMat.glass, prof((s) => { s.moveTo(1.0, 0.92); s.quadraticCurveTo(0.62, 1.22, 0.26, 1.41); s.lineTo(-1.38, 1.41); s.quadraticCurveTo(-1.72, 1.2, -1.86, 0.94); s.closePath(); }, 1.52, 0.07));
  b.add(paint, prof((s) => { s.moveTo(0.34, 1.41); s.quadraticCurveTo(-0.5, 1.53, -1.46, 1.42); s.lineTo(-1.42, 1.38); s.lineTo(0.3, 1.38); s.closePath(); }, 1.46, 0.05));
  for (const x of [-0.755, 0.755]) for (const [z, r] of [[-0.42, 0.0], [-1.28, -0.35]]) b.box(paint, 0.05, 0.5, 0.09, x, 1.17, z);
  for (const x of [-0.8, 0.8]) for (const z of [-1.24, 1.28]) {
    b.add(carMat.tyre, new THREE.CylinderGeometry(0.31, 0.31, 0.2, 20), x, 0.31, z, 0, 0, Math.PI / 2);
    b.add(carMat.rim, new THREE.CylinderGeometry(0.19, 0.19, 0.215, 7), x, 0.31, z, 0, 0, Math.PI / 2);
  }
  for (const x of [-0.62, 0.62]) {
    b.add(lights ? carMat.head : carMat.off, new THREE.SphereGeometry(0.13, 12, 8), x, 0.66, 1.98);
    b.box(lights ? carMat.tail : carMat.tailOff, 0.26, 0.2, 0.06, x, 0.78, -2.02);
    b.box(paint, 0.12, 0.1, 0.16, x * 1.46, 1.0, 0.72);
  }
  b.box(carMat.black, 0.86, 0.14, 0.05, 0, 0.62, 2.06).box(carMat.black, 1.6, 0.16, 0.1, 0, 0.4, 2.02).box(carMat.black, 1.6, 0.16, 0.1, 0, 0.42, -2.02);
  b.box(carMat.plate, 0.5, 0.11, 0.02, 0, 0.42, 2.09).box(carMat.plate, 0.5, 0.11, 0.02, 0, 0.62, -2.07);
  b.done();
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 4.9), new THREE.MeshBasicMaterial({ map: T.glowTex, color: 0, transparent: true, opacity: 0.85, depthWrite: false }));
  sh.rotation.x = -Math.PI / 2; sh.position.y = 0.02; g.add(sh);
  g.userData.beams = [];
  if (lights) addLights(g);
  return g;
}
export function addLights(g) {
  for (const x of [-0.62, 0.62]) { const a = T.glow(0xfff0c8, 1.3, 0.8); a.position.set(x, 0.66, 2.16); const c = T.glow(0xff2a1a, 0.8, 0.6); c.position.set(x, 0.78, -2.1); g.add(a, c); g.userData.beams.push(a, c); }
  const beam = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 9), new THREE.MeshBasicMaterial({ map: T.glowTex, color: 0xffe2a8, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
  beam.rotation.x = -Math.PI / 2; beam.position.set(0, 0.05, 5.4); g.add(beam); g.userData.beams.push(beam);
}

// Bukowski's front, cut from the artwork and pushed into real relief
function bukowskiFront(scene) {
  const W = 11, H = 7.43, nx = 197, ny = 133, tex = T.load('buk_front.webp');
  const depth = (px, py) => { // artwork pixels
    const arch = (px > 720 && px < 990 && py > 418 && py < 742), dome = Math.hypot(px - 855, py - 392) < 136 && py <= 418;
    if (arch) return -2.6; if (dome) return -0.45;
    if (px > 484 && px < 580 && py > 480 && py < 728) return -1.6;
    if (px > 1138 && px < 1200 && py > 418 && py < 728) return -1.3; if (px >= 1200 && px < 1262 && py > 418 && py < 728) return -0.8;
    if (py < 118) return 0.55; if (py < 142) return 0.4; if (py < 165) return 0.28;
    if ((px > 600 && px < 688 || px > 1024 && px < 1115) && py > 178) return py < 225 || py > 548 ? 0.36 : 0.26;
    if (px > 440 && px < 594 && py > 215 && py < 356) return 0.1;
    if (px > 1126 && px < 1274 && py > 218 && py < 346) return 0.08;
    if (px > 404 && px < 468 && py > 462) return 0.18; if (px > 1262 && px < 1322 && py > 400 && py < 735) return 0.15;
    const r = Math.hypot(px - 855, py - 392); if (r < 178 && py < 392) return 0.12;
    return 0;
  };
  const g = new THREE.PlaneGeometry(W, H, nx, ny), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, depth(335 + (p.getX(i) / W + 0.5) * 985, 75 + (0.5 - p.getY(i) / H) * 665));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.62, roughness: 0.9 }));
  m.position.set(13.5, H / 2 + 0.1, -FRONT); m.receiveShadow = true;
  scene.add(m);
}

export function createStreet(env) {
  const scene = new THREE.Scene();
  scene.environment = env; scene.environmentIntensity = 0.55;
  scene.fog = new THREE.FogExp2(0x141824, 0.016);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(180, 24, 12), new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, map: T.canvas(512, 512, (g, w, h) => {
    const l = g.createLinearGradient(0, 0, 0, h * 0.55); l.addColorStop(0, '#050a14'); l.addColorStop(0.6, '#0d1b2b'); l.addColorStop(1, '#3a2a20'); g.fillStyle = l; g.fillRect(0, 0, w, h);
    T.strokes(g, w, h * 0.5, 260, ['#1a3145', '#050810', '#22384a'], 150, 0.12, 26);
  }) }));
  scene.add(sky);
  scene.add(new THREE.HemisphereLight(0x5f78a8, 0x3a2614, 0.75));
  const moon = new THREE.DirectionalLight(0xffc98a, 1.05);
  moon.castShadow = true; moon.shadow.mapSize.set(1024, 1024); moon.shadow.bias = -0.0006; moon.shadow.normalBias = 0.06;
  Object.assign(moon.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 50 });
  scene.add(moon, moon.target);

  const b = new Builder(scene), wet = T.wetness();
  const rough = (map, rep, k = 1) => { const r = wet.clone(); r.repeat.set(...rep); return std({ map, roughness: k, roughnessMap: r, metalness: 0.0, envMapIntensity: 1.6 }); };
  const road = rough(T.asphalt(), [0.35, 0.35]), pave = rough(T.mosaic(), [0.3, 0.3]), kerb = std({ color: 0x77716a, roughness: 0.5 });
  b.plane(road, 150, 9.2, 0, 0, 0, -Math.PI / 2, 0, 3.2);
  for (const s of [-1, 1]) { b.plane(pave, 150, 5.4, 0, 0.12, s * 7.1, -Math.PI / 2, 0, 4.2); b.box(kerb, 150, 0.14, 0.2, 0, 0.06, s * KERB); b.solid(-90, s > 0 ? FRONT - 0.35 : -FRONT - 12, 90, s > 0 ? FRONT + 12 : -FRONT + 0.35); }

  // houses
  const roof = std({ color: 0x3a1a12 }), stone = std({ map: T.plaster('#a08a66'), color: 0xffffff }), dark = std({ color: 0x14110f, roughness: 0.6 });
  const styles = [['#b4874a', '#c9a670', 3], ['#8d8272', '#aaa08c', 4], ['#a8695a', '#c49a84', 3], ['#7d8a78', '#a4ab95', 4], ['#c0a05c', '#d9c28c', 4], ['#8a7a86', '#b0a2a8', 3]];
  const cache = styles.map(([base, trim, fl], i) => { const { map, emissive } = T.house(3, fl, base, trim, i % 2 === 0); return { fl, trim, mat: new THREE.MeshStandardMaterial({ map, emissiveMap: emissive, emissive: 0xffffff, emissiveIntensity: 1.1, roughness: 0.9 }) }; });
  const put = (x, w, side, i, y0 = 0, back = 0) => {
    const c = cache[i % cache.length], h = c.fl * 3.7, z = side * (FRONT + back), g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv;
    for (let k = 0; k < 4; k++) uv.setX(k, uv.getX(k) * Math.max(1, Math.round(w / 9)) + 0);
    b.add(c.mat, g, x, h / 2 + y0, z, 0, side > 0 ? Math.PI : 0, 0);
    b.box(stone, w, 0.32, 0.55, x, y0 + h, z - side * 0.2, 2); b.box(stone, w, 0.14, 0.24, x, y0 + 3.75, z - side * 0.1, 2);
    if (!y0) b.box(stone, w, 0.55, 0.16, x, 0.27, z - side * 0.06, 2);
    b.plane(roof, w, 5.5, x, y0 + h + 1.9, z + side * 2, side > 0 ? 0.82 : -0.82, 0); // sloped roof
    if (side > 0) b.plane(roof, w, 5.5, x, y0 + h + 1.9, z + side * 2, -0.82, Math.PI);
    b.box(stone, 0.7, 1.7, 0.7, x + w * 0.27, y0 + h + 3.4, z + side * 2.4, 2);
    b.box(dark, 0.09, h, 0.09, x + w / 2 - 0.12, y0 + h / 2, z - side * 0.1);
  };
  const row = (x0, x1, side, k) => { const n = Math.max(1, Math.round((x1 - x0) / 9)), w = (x1 - x0) / n; for (let i = 0; i < n; i++) put(x0 + w * (i + 0.5), w, side, k + i * 5 + (i % 3)); };
  row(-72, -19, -1, 1); row(-9, 8, -1, 3); row(19, 73, -1, 2); row(-72, 73, 1, 4);
  put(13.5, 11, -1, 2, 7.5, 0.9);
  put(-14, 10, -1, 0);
  // street ends
  for (const s of [-1, 1]) {
    for (let i = -1; i < 2; i++) { const c = cache[(i + 4) % 6], h = c.fl * 3.7 + 2; b.add(c.mat, new THREE.PlaneGeometry(9, h), s * (END + 8), h / 2, i * 9, 0, -s * Math.PI / 2, 0); }
    b.solid(s > 0 ? END + 4 : -END - 20, -30, s > 0 ? END + 20 : -END - 4, 30);
  }
  const spire = new THREE.ConeGeometry(3.4, 11, 8); // church tower at the far end
  b.box(stone, 6, 26, 6, -END - 14, 13, 2, 4); b.add(roof, spire, -END - 14, 31, 2);

  // ---- Kozička front ----
  const D = DOORS.kozicka, green = std({ color: 0x0f2a1e, roughness: 0.35 }), brass = std({ color: 0xc99a3a, metalness: 0.9, roughness: 0.3 });
  const ochre = std({ map: T.plaster('#c48a3c', '#7a5426'), roughness: 0.85 });
  const doorTex = T.load('koz_door.webp'), signTex = T.load('koz_sign.webp');
  const doorMat = std({ map: doorTex, emissiveMap: doorTex, emissive: 0xffffff, emissiveIntensity: 0.9, roughness: 0.4 });
  const zf = -FRONT;
  b.box(ochre, 3.5, 4.6, 0.3, D.x - 2.95, 2.4, zf + 0.12, 3).box(ochre, 3.5, 4.6, 0.3, D.x + 2.95, 2.4, zf + 0.12, 3).box(ochre, 2.4, 1.5, 0.3, D.x, 3.95, zf + 0.12, 3);
  for (let y = 0.9; y < 4.6; y += 0.62) for (const s of [-1, 1]) b.box(ochre, 3.4, 0.5, 0.1, D.x + s * 2.95, y, zf + 0.3, 3);
  b.box(stone, 9.6, 0.3, 0.7, D.x, 4.78, zf + 0.25, 2).box(stone, 9.6, 0.6, 0.45, D.x, 0.35, zf + 0.2, 2);
  b.box(stone, 2.6, 0.7, 0.5, D.x, 0.35, zf + 0.0, 2);
  b.plane(doorMat, 1.95, 3.1, D.x, 1.68, zf + 0.08, 0, 0);
  for (const s of [-1, 1]) b.box(green, 0.14, 3.2, 0.34, D.x + s * 1.04, 1.7, zf + 0.2);
  b.box(green, 2.22, 0.16, 0.34, D.x, 3.28, zf + 0.2).box(brass, 0.05, 0.5, 0.08, D.x + 0.72, 1.25, zf + 0.16);
  b.box(dark, 2.0, 0.04, 1.2, D.x, 0.14, zf + 1.2); // door mat
  for (const x of [-3.9, -2.4]) { // portal columns
    b.cyl(stone, 0.27, 0.32, 3.5, D.x + x, 2.1, zf + 0.95, 18).box(stone, 0.85, 0.7, 0.85, D.x + x, 0.35, zf + 0.95, 2).box(stone, 0.8, 0.25, 0.8, D.x + x, 3.95, zf + 0.95, 2).cyl(stone, 0.42, 0.28, 0.25, D.x + x, 3.72, zf + 0.95, 18);
  }
  b.box(stone, 2.5, 0.35, 1.5, D.x - 3.15, 4.25, zf + 0.75, 2); for (let i = 0; i < 9; i++) b.cyl(stone, 0.07, 0.07, 0.6, D.x - 4.2 + i * 0.26, 4.75, zf + 1.35, 8); b.box(stone, 2.5, 0.12, 0.2, D.x - 3.15, 5.1, zf + 1.35, 2);
  b.solid(D.x - 4.4, zf, D.x - 1.9, zf + 1.4);
  const front = new THREE.PointLight(0xffe2c0, 16, 8, 1.6); front.position.set(D.x + 0.4, 2.6, -2.6); scene.add(front); // lights faces on the select screen
  const signMat = new THREE.MeshBasicMaterial({ map: signTex, color: 0xffffff });
  b.box(dark, 2.75, 1.42, 0.24, D.x, 4.35, zf + 1.05); b.plane(signMat, 2.6, 1.3, D.x, 4.35, zf + 1.18, 0, 0);
  b.box(dark, 3.1, 0.05, 0.05, D.x, 5.35, zf + 1.05); for (const s of [-1, 1]) b.box(dark, 0.03, 0.35, 0.03, D.x + s * 1.1, 5.2, zf + 1.05).box(dark, 0.05, 0.05, 1.1, D.x + s * 1.5, 5.35, zf + 0.5);
  const board = std({ map: T.canvas(128, 256, (g, w, h) => { g.fillStyle = '#0d0d0f'; g.fillRect(0, 0, w, h); g.fillStyle = '#d8d0bd'; g.font = 'italic 20px Georgia'; g.textAlign = 'center'; g.fillText('Skinny', w / 2, 40); g.fillText('Bitch', w / 2, 62); g.fillStyle = 'rgba(216,208,189,.55)'; for (let y = 90; y < 230; y += 15) g.fillRect(22, y, 40 + (y * 7 % 44), 3); }) });
  b.plane(board, 0.75, 1.5, D.x + 1.75, 1.95, zf + 0.42, 0, 0);
  const koLamp = new THREE.PointLight(0xffe0b0, 22, 9, 1.7); koLamp.position.set(D.x, 3.3, zf + 1.6); scene.add(koLamp);

  // ---- Bukowski front ----
  bukowskiFront(scene);
  const B = DOORS.bukowski;
  b.box(dark, 11, 0.12, 2.2, 13.5, 7.62, zf + 0.9);
  const buLamp = new THREE.PointLight(0xffa24a, 26, 10, 1.7); buLamp.position.set(B.x, 3.0, zf + 1.8); scene.add(buLamp);
  for (const x of [10.6, 16.2]) { b.cyl(std({ color: 0x8a8d90, metalness: 0.9, roughness: 0.3 }), 0.2, 0.2, 0.85, x, 0.55, zf + 0.75, 16); b.solid(x - 0.2, zf, x + 0.2, zf + 0.95); }

  // ---- lamps ----
  const iron = std({ color: 0x16181a, roughness: 0.5, metalness: 0.5 }), lampGlass = new THREE.MeshBasicMaterial({ color: 0xffc36a }), lamps = [];
  for (let i = -4; i <= 4; i++) for (const s of [-1, 1]) {
    const x = i * 14 + (s > 0 ? 7 : 5.5), z = s * 5.0; if (Math.abs(x) > END) continue;
    b.cyl(iron, 0.045, 0.07, 3.6, x, 1.9, z, 8).cyl(iron, 0.11, 0.17, 0.7, x, 0.45, z, 10).cyl(iron, 0.09, 0.05, 0.2, x, 3.75, z, 8);
    b.cyl(lampGlass, 0.17, 0.11, 0.42, x, 4.05, z, 6).cyl(iron, 0.03, 0.22, 0.2, x, 4.36, z, 6); b.solid(x - 0.12, z - 0.12, x + 0.12, z + 0.12);
    const gl = T.glow(0xffa64a, 2.6, 0.75); gl.position.set(x, 4.05, z); scene.add(gl);
    const streak = new THREE.Mesh(new THREE.PlaneGeometry(7, 7), new THREE.MeshBasicMaterial({ map: T.glowTex, color: 0xff9a3c, transparent: true, opacity: 0.20, blending: THREE.AdditiveBlending, depthWrite: false }));
    streak.rotation.x = -Math.PI / 2; streak.position.set(x, 0.14, z); scene.add(streak);
    lamps.push(new THREE.Vector3(x, 3.95, z));
  }
  const pool = Array.from({ length: 4 }, () => { const l = new THREE.PointLight(0xff9d45, 34, 15, 1.6); scene.add(l); return l; });

  // benches and bins
  const benchW = std({ map: T.wood('#5a3219') });
  for (const [x, z] of [[-4, 8], [22, 8], [-30, 8], [30, -8], [-36, -8]]) { const s = Math.sign(z); for (let i = 0; i < 3; i++) b.box(benchW, 1.8, 0.05, 0.12, x, 0.57, z - s * i * 0.15, 1); b.box(benchW, 1.8, 0.28, 0.05, x, 0.9, z + s * 0.12, 1); for (const o of [-0.7, 0.7]) b.box(iron, 0.06, 0.45, 0.45, x + o, 0.34, z - s * 0.12); b.solid(x - 0.95, z - 0.45, x + 0.95, z + 0.45); }

  b.done();

  // ---- cars ----
  const solids = b.solids, parked = [];
  const cols = [0x2c3a4a, 0xb9b5a8, 0x5a1a16, 0x20262a, 0x6a7a86, 0x3a4a3a];
  [[-27, 3.35], [-21, 3.35], [-2, 3.35], [4, 3.35], [26, 3.35], [33, 3.35], [-33, -3.35], [2, -3.35], [28, -3.35], [40, -3.35]].forEach(([x, z], i) => {
    const c = makeCar(cols[i % cols.length]); c.position.set(x, 0, z); c.rotation.y = z > 0 ? Math.PI / 2 : -Math.PI / 2; scene.add(c); const box = { x0: x - 2.05, x1: x + 2.05, z0: z - 0.88, z1: z + 0.88 }; parked.push(box); solids.push(box);
  });
  const mine = makeCar(0x8c1f1a); mine.position.set(-7, 0, -3.3); mine.rotation.y = -Math.PI / 2; scene.add(mine);
  addLights(mine); mine.userData.beams.forEach((o) => { o.visible = false; });
  const drive = { g: mine, v: 0, steer: 0, box: { x0: 0, x1: 0, z0: 0, z1: 0 } };
  const setBox = () => { const p = mine.position, s = Math.abs(Math.sin(mine.rotation.y)), c = Math.abs(Math.cos(mine.rotation.y)), hx = 2 * s + 0.86 * c, hz = 2 * c + 0.86 * s; Object.assign(drive.box, { x0: p.x - hx, x1: p.x + hx, z0: p.z - hz, z1: p.z + hz }); };
  drive.setBox = setBox; setBox();
  const traffic = [[-46, 1.15, 0xc9a227], [10, 1.15, 0x34527a], [40, -1.15, 0xa9adb0], [-20, -1.15, 0x4a2a5a]].map(([x, z, c]) => { const g = makeCar(c, true); g.position.set(x, 0, z); const dir = z > 0 ? 1 : -1; g.rotation.y = dir * Math.PI / 2; scene.add(g); return { g, dir, v: 0, max: 6 + T.rnd() * 2 }; });

  // ---- entrance markers ----
  const markers = Object.entries(DOORS).map(([k, d]) => {
    const g = new THREE.Group(), col = 0xffc45e;
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.9, 32, 1, true), new THREE.MeshBasicMaterial({ color: col, transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, alphaMap: T.canvas(4, 64, (c, w, h) => { const l = c.createLinearGradient(0, 0, 0, h); l.addColorStop(0, '#000'); l.addColorStop(1, '#aaa'); c.fillStyle = l; c.fillRect(0, 0, w, h); }, { srgb: false }) }));
    cone.position.y = 0.57; g.add(cone); g.position.set(d.x, 0, d.z); scene.add(g); return { k, g };
  });

  // ---- rain ----
  const N = 700, pos = new Float32Array(N * 6), drops = Array.from({ length: N }, () => [(Math.random() - 0.5) * 26, Math.random() * 11, (Math.random() - 0.5) * 26, 13 + Math.random() * 6]);
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0xb8cae6, transparent: true, opacity: 0.2, depthWrite: false })); rain.frustumCulled = false; scene.add(rain);

  const sun = new THREE.Vector3(7, 17, 9), sz = sun.clone().normalize(), sx = new THREE.Vector3(0, 1, 0).cross(sz).normalize(), sy = sz.clone().cross(sx);
  let time = 0;
  function update(dt, focus, cam, people) {
    time += dt;
    // move the shadow frame in whole texels, otherwise shadows shimmer while you walk
    const px = 22 / 1024, a = Math.round(focus.dot(sx) / px) * px, c = Math.round(focus.dot(sy) / px) * px, d = focus.dot(sz);
    moon.target.position.set(0, 0, 0).addScaledVector(sx, a).addScaledVector(sy, c).addScaledVector(sz, d); moon.position.copy(moon.target.position).add(sun);
    const near = lamps.map((l) => [l.distanceToSquared(focus), l]).sort((a, c) => a[0] - c[0]);
    pool.forEach((l, i) => { l.position.copy(near[i][1]); const d = Math.sqrt(near[i][0]); l.intensity = 34 * Math.max(0, Math.min(1, (24 - d) / 8)); });
    for (const m of markers) { const s = 1 + Math.sin(time * 3) * 0.05; m.g.scale.set(s, 1, s); }
    for (let i = 0; i < N; i++) { const d = drops[i]; d[1] -= d[3] * dt; if (d[1] < 0) d[1] += 11; const o = i * 6, x = cam.x + d[0], z = cam.z + d[2]; pos[o] = x; pos[o + 1] = d[1]; pos[o + 2] = z; pos[o + 3] = x - 0.03; pos[o + 4] = d[1] + 0.32; pos[o + 5] = z; }
    rg.attributes.position.needsUpdate = true;
    for (const c of traffic) { // brakes for people, for your car and for each other
      const p = c.g.position, ahead = (q, lat, len) => { const d = (q.x - p.x) * c.dir; return Math.abs(q.z - p.z) < lat && d > 0 && d < len; };
      const stop = people.some((q) => ahead(q, 1.5, 7)) || ahead(mine.position, 2.2, 9) || traffic.some((o) => o !== c && ahead(o.g.position, 1, 8.5));
      c.v += ((stop ? 0 : c.max) - c.v) * Math.min(1, dt * (stop ? 5 : 0.8)); p.x += c.dir * c.v * dt;
      if (p.x * c.dir > END + 1) p.x = -c.dir * (END + 1);
    }
  }
  const carBoxes = () => traffic.map((c) => ({ x0: c.g.position.x - 2.05, x1: c.g.position.x + 2.05, z0: c.g.position.z - 0.88, z1: c.g.position.z + 0.88 }));
  return { scene, front, solids, parked, drive, traffic, carBoxes, update, markers, moon };
}
