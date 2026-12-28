// The two interiors, modelled after the artwork.
import * as THREE from 'three';
import { Builder } from './build.js';
import * as T from './tex.js';

const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.8, ...o });
const M4 = () => new THREE.Matrix4();

export function makeGlass() { // a tall Skinny Bitch: vodka, soda, ice, lime
  const g = new THREE.Group(), H = 0.15;
  const clear = std({ color: 0xffffff, transparent: true, opacity: 0.2, roughness: 0.03, metalness: 0.1, side: THREE.DoubleSide, depthWrite: false });
  const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.03, H, 28, 1, true), clear); shell.renderOrder = 4;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.0011, 6, 32), std({ color: 0xffffff, roughness: 0.05, transparent: true, opacity: 0.7 })); rim.rotation.x = Math.PI / 2; rim.position.y = H / 2;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.012, 24), std({ color: 0xdfeef2, transparent: true, opacity: 0.55, roughness: 0.05 })); base.position.y = -H / 2 + 0.006;
  const lg = new THREE.CylinderGeometry(0.0345, 0.029, 1, 24); lg.translate(0, 0.5, 0);
  const liquid = new THREE.Mesh(lg, std({ color: 0xe4f6e2, transparent: true, opacity: 0.55, roughness: 0.05, emissive: 0x9fc29a, emissiveIntensity: 0.25 })); liquid.position.y = -H / 2 + 0.012; liquid.renderOrder = 2;
  const im = std({ color: 0xf4fcff, transparent: true, opacity: 0.7, roughness: 0.08 }), ice = [0, 1, 2].map((i) => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.022, 0.022), im); m.rotation.set(i, i * 2, i * 0.7); m.renderOrder = 3; return m; });
  const lime = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.005, 20), std({ color: 0x9fd63e, emissive: 0x3f6a0c, emissiveIntensity: 0.4 })); lime.rotation.set(Math.PI / 2, 0, 0.3); lime.position.set(0.036, H / 2 + 0.004, 0);
  const straw = new THREE.Mesh(new THREE.CylinderGeometry(0.0028, 0.0028, 0.2, 8), std({ color: 0x15161a, roughness: 0.4 })); straw.position.set(0.012, 0.035, 0.008); straw.rotation.z = -0.16;
  g.add(base, liquid, ...ice, shell, rim, lime, straw);
  g.userData.set = (f) => { const h = Math.max(0.001, f * (H - 0.03)); liquid.scale.y = h; liquid.visible = f > 0; ice.forEach((m, i) => m.position.set([0.01, -0.012, 0.002][i], Math.max(-H / 2 + 0.024 + i * 0.012, -H / 2 + 0.012 + h - 0.008 - i * 0.02), [0.008, 0.004, -0.013][i])); };
  g.userData.set(1);
  return g;
}
const bottleGeo = () => new THREE.LatheGeometry([[0, 0], [0.036, 0], [0.038, 0.01], [0.038, 0.17], [0.03, 0.2], [0.013, 0.225], [0.012, 0.28], [0.015, 0.285], [0.015, 0.3], [0, 0.3]].map((p) => new THREE.Vector2(...p)), 12);
function bottles(scene, spots) { // spots: [x,y,z]
  const n = spots.length, b = new THREE.InstancedMesh(bottleGeo(), std({ color: 0xffffff, roughness: 0.08, metalness: 0.15 }), n), l = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.0388, 0.0388, 0.075, 12, 1, true), std({ color: 0xffffff }), n);
  const cols = [0x1f5a24, 0x8a4a12, 0xc99a55, 0x3a1608, 0xb9c4b4, 0x0f2a18, 0xa03018, 0x6a7a30], c = new THREE.Color();
  spots.forEach(([x, y, z], i) => { const s = 0.82 + T.rnd() * 0.32; const m = M4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(1, s, 1)); b.setMatrixAt(i, m); b.setColorAt(i, c.set(T.pick(cols))); m.multiply(M4().makeTranslation(0, 0.095, 0)); l.setMatrixAt(i, m); l.setColorAt(i, c.set(T.pick([0xe8dcb8, 0xd6c27a, 0xf2efe4, 0x8a1a14, 0x1c1c1c]))); });
  scene.add(b, l);
}
function tumblers(scene, spots) {
  const m = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.034, 0.028, 0.11, 12, 1, true), std({ color: 0xffffff, transparent: true, opacity: 0.32, roughness: 0.03, metalness: 0.3, side: THREE.DoubleSide, depthWrite: false }), spots.length);
  spots.forEach((p, i) => m.setMatrixAt(i, M4().makeTranslation(p[0], p[1] + 0.055, p[2]))); scene.add(m);
}
function taps(b, mat, x, z, y, dir) { // beer taps, spouts pointing along dir (x)
  b.cyl(mat, 0.035, 0.05, 0.3, x, y + 0.15, z, 12);
  for (const o of [-0.12, 0, 0.12]) { b.cyl(mat, 0.022, 0.022, 0.26, x, y + 0.33, z + o, 10); b.add(mat, new THREE.CylinderGeometry(0.012, 0.012, 0.12, 8), x + dir * 0.06, y + 0.38, z + o, 0, 0, Math.PI / 2); b.cyl(mat, 0.012, 0.02, 0.13, x, y + 0.52, z + o, 10); }
  b.box(mat, 0.05, 0.05, 0.36, x, y + 0.27, z);
}
const lampLight = (scene, x, y, z, k = 9, c = 0xffa950, d = 6.5) => { const l = new THREE.PointLight(c, k, d, 1.7); l.position.set(x, y, z); scene.add(l); return l; };
function base(env, fog) {
  const scene = new THREE.Scene(); scene.environment = env; scene.environmentIntensity = 0.35; scene.background = new THREE.Color(fog); scene.fog = new THREE.Fog(fog, 9, 24);
  scene.add(new THREE.HemisphereLight(0xffcf98, 0x3a1c0c, 0.85));
  return scene;
}
function key(scene, x, z) { const s = new THREE.SpotLight(0xffd2a0, 30, 12, 0.95, 0.7, 1.6); s.position.set(x, 3.0, z); s.castShadow = true; s.shadow.mapSize.set(1024, 1024); s.shadow.bias = -0.0008; s.shadow.normalBias = 0.02; scene.add(s, s.target); return s; }
function roundTable(b, top, leg, x, z, r = 0.42, h = 0.76) { b.cyl(top, r, r, 0.04, x, h, z, 28).cyl(leg, 0.035, 0.035, h, x, h / 2, z, 10).cyl(leg, 0.24, 0.27, 0.03, x, 0.02, z, 18); b.solid(x - r * 0.8, z - r * 0.8, x + r * 0.8, z + r * 0.8); }
function chair(b, m, seat, x, z, ry, h = 0.46) {
  const c = Math.cos(ry), s = Math.sin(ry), at = (u, v) => [x + u * c + v * s, z - u * s + v * c];
  for (const [u, v] of [[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17]]) { const [px, pz] = at(u, v); b.cyl(m, 0.018, 0.015, h, px, h / 2, pz, 6); }
  b.cyl(seat, 0.22, 0.21, 0.04, x, h, z, 18);
  b.add(m, new THREE.TorusGeometry(0.23, 0.022, 6, 16, Math.PI), x, h + 0.3, z, Math.PI / 2, 0, -ry + Math.PI); // bent-wood back
  for (const u of [-0.2, 0, 0.2]) { const [px, pz] = at(u, u ? -0.1 : -0.22); b.cyl(m, 0.013, 0.013, 0.3, px, h + 0.15, pz, 6); }
}

// ================= KOZIČKA: brick vault, tartan bench, long bar =================
export function kozicka(env) {
  const scene = base(env, 0x1a0c06), b = new Builder(scene);
  const X0 = -2.9, X1 = 3.0, Z0 = -8, Z1 = 5, brick = std({ map: T.brick('#7d4630', '#2b1a14') }), cream = std({ map: T.plaster('#b89a52', '#6a4c1c'), side: THREE.DoubleSide }), floor = std({ map: T.tiles('#38424c', '#15181c', 5), roughness: 0.28 });
  const wood = std({ map: T.wood('#6e4526'), roughness: 0.28 }), dark = std({ map: T.wood('#2c170c'), roughness: 0.5 }), leather = std({ color: 0x5a1a10, roughness: 0.3 }), iron = std({ color: 0x171311, roughness: 0.4, metalness: 0.4 }), brass = std({ color: 0xd9a441, metalness: 1, roughness: 0.22 }), steel = std({ color: 0xa8aaac, metalness: 0.9, roughness: 0.25 });
  b.plane(floor, 5.9, 13, 0.05, 0, -1.5, -Math.PI / 2, 0, 1.5);
  b.plane(brick, 13, 3.4, X0, 1.7, -1.5, 0, Math.PI / 2, 1.5).plane(brick, 13, 3.4, X1, 1.7, -1.5, 0, -Math.PI / 2, 1.5).plane(brick, 5.9, 3.4, 0.05, 1.7, Z1, 0, Math.PI, 1.5);
  // back wall with a passage to another lit room
  b.box(brick, 2.7, 3.4, 0.3, -1.55, 1.7, Z0, 1.5).box(brick, 2.0, 3.4, 0.3, 2.0, 1.7, Z0, 1.5).box(brick, 1.4, 1.2, 0.3, 0.4, 2.8, Z0, 1.5);
  b.plane(brick, 4, 3.2, 0.4, 1.6, Z0 - 3, 0, 0, 1.5).plane(floor, 4, 3, 0.4, 0, Z0 - 1.5, -Math.PI / 2, 0, 1.5); lampLight(scene, 0.4, 2.1, Z0 - 2, 7);
  // vaults: plaster barrels between brick arches
  const vault = new THREE.CylinderGeometry(1, 1, 13, 28, 1, true, 0, Math.PI); vault.rotateX(Math.PI / 2); vault.rotateZ(Math.PI / 2);
  const vb = vault; vb.computeBoundingBox(); if (vb.boundingBox.min.y < -0.5) vb.rotateZ(Math.PI); else if (vb.boundingBox.min.x > -0.5) vb.rotateZ(Math.PI / 2); else if (vb.boundingBox.max.x < 0.5) vb.rotateZ(-Math.PI / 2);
  vb.scale(2.98, 0.95, 1); b.add(cream, vb, 0.05, 2.45, -1.5);
  for (const z of [3.4, -0.4, -4.2]) {
    const s = new THREE.Shape(); s.moveTo(-2.95, 1.9); s.lineTo(-2.95, 3.6); s.lineTo(2.95, 3.6); s.lineTo(2.95, 1.9); s.absellipse(0, 1.95, 2.72, 1.05, 0, Math.PI, false);
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.55, bevelEnabled: false, curveSegments: 24 }); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 1.5, uv.getY(i) / 1.5);
    b.add(brick, g, 0.05, 0, z); b.box(brick, 0.35, 2.4, 0.6, X0 + 0.15, 1.2, z + 0.28, 1.5);
  }
  // tartan bench with tables
  const tartan = std({ map: T.plaid(), roughness: 0.95 });
  b.box(tartan, 0.16, 0.6, 10.6, X0 + 0.14, 0.82, -2.1, 0.8).box(dark, 0.5, 0.1, 10.6, X0 + 0.32, 0.45, -2.1, 1).box(dark, 0.42, 0.42, 10.6, X0 + 0.3, 0.21, -2.1, 1); b.solid(X0, -7.6, X0 + 0.58, 3.3);
  for (const z of [2.2, 0.3, -1.6, -3.5, -5.4]) { roundTable(b, dark, iron, -1.72, z); chair(b, iron, leather, -1.05, z + 0.12, -1.7); if (z !== 0.3) chair(b, iron, leather, -1.6, z - 0.78, 0.2); }
  // bar
  const L = 9.6, cz = -2.0;
  b.box(dark, 0.55, 1.04, L, 1.32, 0.52, cz, 1.4).box(wood, 0.82, 0.06, L + 0.1, 1.28, 1.08, cz, 1.6).box(brass, 0.03, 0.03, L, 0.98, 0.2, cz); for (let i = 0; i < 12; i++) b.box(dark, 0.03, 0.7, 0.62, 1.035, 0.58, cz - L / 2 + 0.45 + i * 0.79, 1);
  b.solid(0.95, cz - L / 2 - 0.1, 1.7, cz + L / 2 + 0.1).solid(1.6, -8, 3, 5);
  for (let i = 0; i < 9; i++) { const z = 2.2 - i * 1.0; b.cyl(leather, 0.19, 0.17, 0.07, 0.55, 0.78, z, 22).cyl(iron, 0.17, 0.17, 0.02, 0.55, 0.73, z, 18); for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.add(iron, new THREE.CylinderGeometry(0.013, 0.013, 0.75, 6), 0.55 + u * 0.125, 0.37, z + v * 0.125, v * 0.07, 0, -u * 0.07); b.add(steel, new THREE.TorusGeometry(0.17, 0.01, 6, 24), 0.55, 0.28, z, Math.PI / 2); b.solid(0.42, z - 0.13, 0.68, z + 0.13); }
  taps(b, brass, 1.42, -2.6, 1.1, -1);
  for (const z of [-0.9, -4.4]) { b.cyl(steel, 0.08, 0.07, 0.03, 1.2, 1.125, z, 18); }
  b.cyl(steel, 0.05, 0.042, 0.13, 1.45, 1.17, -1.5, 14); for (let i = 0; i < 9; i++) b.add(i % 2 ? leather : iron, new THREE.CylinderGeometry(0.003, 0.003, 0.2, 5), 1.45 + Math.sin(i) * 0.02, 1.27, -1.5 + Math.cos(i * 2) * 0.02, Math.sin(i) * 0.14, 0, Math.cos(i) * 0.14);
  // back shelves full of bottles
  const lit = new THREE.MeshBasicMaterial({ color: 0xffb85a }), spots = [], gl = [];
  b.box(dark, 0.5, 0.95, L, 2.72, 0.47, cz, 1.4).box(wood, 0.55, 0.05, L, 2.7, 0.97, cz, 1.6);
  for (const y of [1.3, 1.56]) { b.box(dark, 0.26, 0.03, L, 2.84, y, cz, 1.4); for (let i = 0; i < 100; i++) gl.push([2.8 + (i % 2) * 0.08, y + 0.015, cz - L / 2 + 0.1 + i * 0.094]); }
  for (const y of [1.86, 2.28]) { b.box(dark, 0.28, 0.035, L, 2.84, y, cz, 1.4).box(lit, 0.02, 0.02, L, 2.95, y + 0.03, cz); for (let i = 0; i < 88; i++) if (T.rnd() < 0.93) spots.push([2.82 + T.rnd() * 0.08, y + 0.018, cz - L / 2 + 0.1 + i * 0.107]); }
  for (let i = 0; i < 40; i++) if (T.rnd() < 0.6) spots.push([2.62 + T.rnd() * 0.15, 0.995, cz - L / 2 + 0.2 + i * 0.23]);
  bottles(scene, spots); tumblers(scene, gl);
  // hanging lamps over the bar
  b.box(iron, 0.09, 0.12, 12, 1.28, 2.86, -1.8); const shade = new THREE.MeshBasicMaterial({ color: 0xffd08a, side: THREE.DoubleSide });
  for (const z of [1.7, -0.4, -2.5, -4.6]) { b.cyl(iron, 0.008, 0.008, 0.55, 1.28, 2.55, z, 6).cyl(shade, 0.09, 0.17, 0.2, 1.28, 2.2, z, 8); const g = T.glow(0xffa950, 0.95, 0.55); g.position.set(1.28, 2.13, z); scene.add(g); }
  for (const z of [1.7, -2.5]) lampLight(scene, 1.28, 2.0, z, 9);
  for (const z of [1.3, -2.5, -6]) { b.box(iron, 0.12, 0.03, 0.03, X0 + 0.08, 1.95, z).cyl(iron, 0.02, 0.1, 0.07, X0 + 0.16, 2.02, z, 10).add(lit, new THREE.SphereGeometry(0.055, 10, 8), X0 + 0.16, 1.93, z); const g = T.glow(0xffa24a, 1.1, 0.6); g.position.set(X0 + 0.2, 1.92, z); scene.add(g); }
  lampLight(scene, X0 + 0.45, 1.9, 1.3, 6); lampLight(scene, X0 + 0.45, 1.9, -4.2, 7);
  // framed pictures from the artwork
  const frame = (f, w, h, x, y, z, ry) => { const m = new THREE.MeshStandardMaterial({ map: T.load(f), roughness: 0.4, emissiveMap: T.load(f), emissive: 0xffffff, emissiveIntensity: 0.35 }); b.box(dark, ry ? 0.04 : w + 0.08, h + 0.08, ry ? w + 0.08 : 0.04, x, y, z).plane(m, w, h, x + (ry ? 0.025 : 0), y, z + (ry ? 0 : 0.025), 0, ry); };
  frame('pic1.webp', 0.42, 0.8, X0 + 0.03, 1.75, 2.3, Math.PI / 2); frame('pic2.webp', 0.42, 0.8, X0 + 0.03, 1.75, -0.9, Math.PI / 2); frame('pic1.webp', 0.42, 0.8, X0 + 0.03, 1.75, -3.4, Math.PI / 2); frame('pic3.webp', 0.6, 0.86, -1.3, 1.75, Z0 + 0.17, 0);
  b.box(std({ color: 0x0f2a1e, roughness: 0.4 }), 1.1, 2.3, 0.08, -0.35, 1.15, Z1 - 0.03);
  b.solid(-9, Z1 - 0.1, 9, Z1 + 3).solid(-9, Z0 - 3, 9, Z0 + 0.25).solid(-9, -20, X0 + 0.1, 20);
  b.done();
  return { scene, solids: b.solids, key: key(scene, 0.2, 0.6), spawn: { x: -0.35, z: 2.7, h: Math.PI }, exit: { x: -0.35, z: 4.55 }, spot: { x: 0.1, z: 0.7 }, bounds: { x0: X0 + 0.35, x1: 2.4, z0: Z0 + 0.4, z1: Z1 - 0.12, top: 2.75 },
    bar: { dir: 1, seatX: 0.55, seatY: 0.80, z: [1.2, 0.2], glassX: 1.08, y: 1.11, man: { x: 2.15, z: -0.75 } },
    guests: [{ kind: 'ped_f', x: X0 + 0.36, z: -1.6, h: Math.PI / 2, sit: 0.48 }, { kind: 'ped_m', x: 0.55, z: -2.8, h: Math.PI / 2, sit: 0.8 }] };
}

// ================= BUKOWSKI: brick bar, staircase, green diamond wallpaper =================
export function bukowski(env) {
  const scene = base(env, 0x100a06), b = new Builder(scene);
  const X0 = -4, X1 = 4, Z0 = -4.4, Z1 = 4.6, H = 3.5, brick = std({ map: T.brick('#6e4030', '#241712') }), paper = std({ map: T.diamonds(), roughness: 0.9 }), floor = std({ map: T.tiles('#6a5c4c', '#231c16', 4), roughness: 0.42 });
  const wood = std({ map: T.wood('#74492a'), roughness: 0.3 }), dark = std({ map: T.wood('#1f120b'), roughness: 0.55 }), black = std({ color: 0x131214, roughness: 0.4 }), leather = std({ color: 0x15151a, roughness: 0.32 }), steel = std({ color: 0xb0b2b4, metalness: 0.95, roughness: 0.2 }), red = std({ color: 0x8a1410, roughness: 0.9 });
  b.plane(floor, 8, 9, 0, 0, 0.1, -Math.PI / 2, 0, 2.2).plane(dark, 8, 9, 0, H, 0.1, Math.PI / 2, 0, 2);
  b.plane(brick, 9, H, X0, H / 2, 0.1, 0, Math.PI / 2, 1.5).plane(paper, 9, H, X1, H / 2, 0.1, 0, -Math.PI / 2, 0.62).plane(brick, 8, H, 0, H / 2, Z1, 0, Math.PI, 1.5);
  b.box(brick, 4.0, H, 0.2, -2.0, H / 2, Z0, 1.5).plane(paper, 4.0, H, 2.0, H / 2, Z0 + 0.05, 0, 0, 0.62);
  for (const z of [-2.4, 0.4, 3.1]) b.box(wood, 8, 0.24, 0.26, 0, H - 0.12, z, 1.6);
  b.box(wood, 0.26, 0.26, 9, -0.1, H - 0.36, 0.1, 1.6);
  // rug
  b.plane(std({ map: T.rug(), roughness: 1 }), 3.3, 2.1, 0.9, 0.012, 1.2, -Math.PI / 2, 0);
  // bar
  const cz = -0.3, L = 5.2, cx = -1.95;
  b.box(brick, 0.5, 1.04, L, cx, 0.52, cz, 1.5).box(wood, 0.82, 0.07, L + 0.14, cx, 1.08, cz, 1.6).box(brick, 1.4, 1.04, 0.4, cx - 0.9, 0.52, cz + L / 2 - 0.2, 1.5).box(wood, 1.6, 0.07, 0.6, cx - 0.9, 1.08, cz + L / 2 - 0.2, 1.6); b.solid(cx - 0.4, cz - L / 2, cx + 0.4, cz + L / 2 + 0.05).solid(X0, cz - L / 2 - 1.5, cx, cz + L / 2 + 0.1);
  for (let i = 0; i < 5; i++) { const x = -1.18, z = 1.75 - i * 0.98; // upholstered bar chairs
    b.box(leather, 0.42, 0.09, 0.42, x, 0.77, z); for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.add(black, new THREE.CylinderGeometry(0.014, 0.012, 0.76, 6), x + u * 0.19, 0.37, z + v * 0.19, v * 0.06, 0, -u * 0.06);
    b.add(leather, new THREE.CylinderGeometry(0.25, 0.23, 0.3, 14, 1, true, 0.45, 2.25), x - 0.02, 1.02, z); for (const s of [-1, 1]) b.box(black, 0.4, 0.016, 0.016, x, 0.3, z + s * 0.2).box(black, 0.016, 0.016, 0.4, x + s * 0.2, 0.3, z); b.solid(x - 0.15, z - 0.15, x + 0.2, z + 0.15); }
  taps(b, steel, cx - 0.1, -1.9, 1.11, -1);
  // back bar
  const lit = new THREE.MeshBasicMaterial({ color: 0xffbe62 }), panel = std({ color: 0xffc878, emissive: 0xffa840, emissiveIntensity: 0.75 }), spots = [];
  b.box(dark, 0.55, 0.92, L, X0 + 0.28, 0.46, cz, 1.4).box(steel, 0.6, 0.03, L, X0 + 0.3, 0.94, cz).plane(panel, L, 0.55, X0 + 0.03, 1.24, cz, 0, Math.PI / 2);
  for (const y of [1.55, 1.98, 2.4]) b.box(dark, 0.32, 0.04, L, X0 + 0.17, y, cz, 1.4); for (let i = 0; i < 5; i++) b.box(dark, 0.32, 0.9, 0.05, X0 + 0.17, 1.97, cz - L / 2 + 0.03 + i * (L - 0.06) / 4, 1.4);
  b.box(lit, 0.02, 0.02, L, X0 + 0.32, 1.52, cz);
  for (const [y, n, k, x] of [[0.955, 46, 0.95, 0.25], [0.955, 42, 0.7, 0.4], [1.57, 44, 0.85, 0.16], [2.0, 44, 0.7, 0.16]]) for (let i = 0; i < n; i++) if (T.rnd() < k) spots.push([X0 + x + T.rnd() * 0.05, y, cz - L / 2 + 0.12 + i * (L - 0.24) / n]);
  bottles(scene, spots);
  for (let i = 0; i < 4; i++) { const m = new THREE.MeshStandardMaterial({ map: T.load(i % 2 ? 'menu2.webp' : 'menu1.webp'), roughness: 0.8, emissiveMap: T.load(i % 2 ? 'menu2.webp' : 'menu1.webp'), emissive: 0xffffff, emissiveIntensity: 0.8 }); const g = new THREE.PlaneGeometry(1.15, 0.8); g.rotateX(0.32); b.add(m, g, X0 + 0.24, 2.88, cz + L / 2 - 0.68 - i * 1.28, 0, Math.PI / 2, 0); }
  // staircase
  const sx = 1.35, sw = 1.35, n = 8, rise = 0.21, run = 0.27, z0 = -1.55;
  for (let i = 0; i < n; i++) { const y = (i + 1) * rise, z = z0 - i * run; b.box(black, sw, rise, run, sx, y - rise / 2 - 0.02, z - run / 2).box(wood, sw + 0.06, 0.045, run + 0.05, sx, y, z - run / 2 + 0.02, 1.2).box(black, sw, y, 0.02, sx, y / 2, z - run); }
  b.box(wood, sw + 0.06, 0.06, 0.9, sx, n * rise, z0 - n * run - 0.32, 1.2);
  for (let i = 0; i < 7; i++) { const y = n * rise + (i + 1) * 0.2, x = sx - sw / 2 - i * 0.26 - 0.1; b.box(wood, 0.32, 0.045, 0.8, x, y, Z0 + 0.5, 1.2); if (i % 2) b.box(black, 0.02, 0.8, 0.02, x, y + 0.42, Z0 + 0.92); }
  const slope = Math.atan2(rise, run), len = Math.hypot(n * rise, n * run);
  for (const s of [-1, 1]) { const x = sx + s * (sw / 2 + 0.05); b.box(black, 0.07, 1.25, 0.07, x, 0.62, z0 + 0.06).cyl(wood, 0.055, 0.055, 0.1, x, 1.28, z0 + 0.06, 12); b.add(wood, new THREE.BoxGeometry(0.075, 0.07, len + 0.1), x, n * rise / 2 + 1.05, z0 - n * run / 2, slope); b.add(black, new THREE.BoxGeometry(0.03, 0.03, len), x, n * rise / 2 + 0.28, z0 - n * run / 2, slope);
    for (let i = 0; i < n * 2; i++) { const y = (i / 2 + 0.6) * rise, z = z0 - (i / 2 + 0.25) * run; b.box(black, 0.016, 0.8, 0.016, x, y + 0.62, z); if (i % 3 === 1) b.add(black, new THREE.TorusGeometry(0.07, 0.009, 5, 14), x, y + 0.7, z, 0, Math.PI / 2, 0); } }
  b.solid(sx - sw / 2 - 0.15, Z0, sx + sw / 2 + 0.15, z0 + 0.1);
  // tables and chairs on the right, window with a red curtain
  for (const [x, z] of [[3.1, 0.2], [3.1, 2.7]]) { b.box(wood, 1.1, 0.06, 0.85, x, 0.76, z, 1.2).box(black, 0.08, 0.74, 0.08, x, 0.37, z).box(black, 0.6, 0.03, 0.5, x, 0.02, z); b.solid(x - 0.55, z - 0.42, x + 0.55, z + 0.42);
    for (const s of [-1, 1]) { b.box(leather, 0.46, 0.09, 0.44, x - 0.05, 0.46, z + s * 0.72).box(leather, 0.46, 0.42, 0.07, x - 0.05, 0.72, z + s * 0.95); for (const u of [-0.19, 0.19]) for (const v of [-0.17, 0.17]) b.box(black, 0.03, 0.44, 0.03, x - 0.05 + u, 0.22, z + s * 0.72 + v); b.solid(x - 0.28, z + s * 0.72 - 0.25, x + 0.18, z + s * 0.72 + 0.25); } }
  b.plane(new THREE.MeshBasicMaterial({ color: 0x101a2c }), 1.5, 1.7, X1 - 0.02, 1.75, 1.45, 0, -Math.PI / 2); for (const o of [-0.75, 0, 0.75]) b.box(black, 0.05, 1.75, 0.05, X1 - 0.04, 1.75, 1.45 + o); b.box(black, 0.05, 0.05, 1.5, X1 - 0.04, 2.0, 1.45);
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) b.cyl(red, 0.05, 0.065, 2.7, X1 - 0.13, 1.6, 1.45 + s * (0.85 + i * 0.075), 8); b.box(dark, 0.05, 0.05, 2.9, X1 - 0.13, 2.97, 1.45);
  // bare bulbs on red cable
  const bulbs = [[-1.9, 2.3, 1.6], [-1.9, 2.3, -0.2], [-1.9, 2.3, -2.0], [0.6, 2.45, 0.4], [0.9, 2.4, 2.8], [3.0, 2.2, 0.2], [3.0, 2.2, 2.7]];
  for (const [x, y, z] of bulbs) { b.cyl(red, 0.007, 0.007, H - y - 0.1, x, y + (H - y) / 2, z, 5).cyl(black, 0.024, 0.024, 0.07, x, y + 0.08, z, 10).add(lit, new THREE.SphereGeometry(0.042, 12, 10), x, y, z); const g = T.glow(0xffa950, 1.0, 0.65); g.position.set(x, y, z); scene.add(g); }
  for (let i = 0; i < bulbs.length - 1; i++) { const [a, c] = [bulbs[i], bulbs[i + 1]], cv = new THREE.QuadraticBezierCurve3(new THREE.Vector3(a[0], H - 0.25, a[2]), new THREE.Vector3((a[0] + c[0]) / 2, H - 0.85, (a[2] + c[2]) / 2), new THREE.Vector3(c[0], H - 0.25, c[2])); b.add(red, new THREE.TubeGeometry(cv, 14, 0.008, 5)); }
  lampLight(scene, -1.9, 2.15, 1.2, 9); lampLight(scene, -1.9, 2.15, -1.6, 9); lampLight(scene, 0.9, 2.3, 0.6, 10); lampLight(scene, 3.0, 2.0, 1.4, 9);
  b.box(black, 1.1, 2.3, 0.08, 0.6, 1.15, Z1 - 0.03);
  b.solid(-9, Z1 - 0.1, 9, Z1 + 3).solid(-9, Z0 - 3, 9, Z0 + 0.15).solid(X1 - 0.1, -9, 9, 9).solid(-9, -9, X0 + 0.1, 9);
  b.done();
  return { scene, solids: b.solids, key: key(scene, -0.3, 0.8), spawn: { x: 0.6, z: 2.4, h: Math.PI }, exit: { x: 0.6, z: 4.15 }, spot: { x: -0.62, z: 0.3 }, bounds: { x0: -1.4, x1: X1 - 0.35, z0: Z0 + 0.4, z1: Z1 - 0.2, top: 3.1 },
    bar: { dir: -1, seatX: -1.18, seatY: 0.82, z: [0.77, -0.21], glassX: -1.74, y: 1.115, man: { x: -3.0, z: -1.1 } },
    guests: [{ kind: 'ped_m', x: 3.05, z: 0.92, h: Math.PI, sit: 0.5 }, { kind: 'ped_f', x: 3.05, z: -0.52, h: 0, sit: 0.5 }] };
}
