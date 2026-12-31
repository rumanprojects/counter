// Tic Tac Toe on the bar counter: a slate board, Vaneska puts down lime wheels
// (O), Erik crossed straws (X).
import * as THREE from 'three';
import { canvas } from './tex.js';

const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
export const lineOf = (c) => LINES.find(([a, b, d]) => c[a] && c[a] === c[b] && c[a] === c[d]) || null;
export const full = (c) => c.every(Boolean);

// Plays a decent game but can be beaten: always takes a win, usually blocks,
// otherwise likes the middle and the corners.
export function botMove(c, me, you, rnd = Math.random) {
  const free = c.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0), pick = (l) => l[Math.floor(rnd() * l.length)];
  const wins = (k) => free.find((i) => { const t = c.slice(); t[i] = k; return lineOf(t); });
  const w = wins(me); if (w !== undefined) return w;
  const b = wins(you); if (b !== undefined && rnd() < 0.88) return b;
  if (rnd() < 0.65) { if (free.includes(4)) return 4; const k = free.filter((i) => i % 2 === 0); if (k.length) return pick(k); }
  return pick(free);
}

const S = 0.128, TOP = 0.02; // cell size, board thickness
const slate = () => canvas(512, 512, (g, w) => {
  g.fillStyle = '#23292b'; g.fillRect(0, 0, w, w);
  for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(210,220,215,${Math.random() * 0.035})`; g.beginPath(); g.ellipse(Math.random() * w, Math.random() * w, 20 + Math.random() * 60, 4 + Math.random() * 12, -0.5, 0, 7); g.fill(); }
  g.lineCap = 'round'; // chalk lines, drawn in a few shaky passes
  const a = w * 0.355, b = w * 0.645, m = w * 0.075;
  for (let p = 0; p < 5; p++) for (const [x0, y0, x1, y1] of [[a, m, a, w - m], [b, m, b, w - m], [m, a, w - m, a], [m, b, w - m, b]]) { const j = () => (Math.random() - 0.5) * 5; g.strokeStyle = `rgba(246,240,226,${0.35 + Math.random() * 0.3})`; g.lineWidth = 3 + Math.random() * 5; g.beginPath(); g.moveTo(x0 + j(), y0 + j()); g.quadraticCurveTo((x0 + x1) / 2 + j(), (y0 + y1) / 2 + j(), x1 + j(), y1 + j()); g.stroke(); }
});
const citrus = () => canvas(256, 256, (g) => {
  g.fillStyle = '#4f9a1e'; g.fillRect(0, 0, 256, 256); const disc = (r, c) => { g.fillStyle = c; g.beginPath(); g.arc(128, 128, r, 0, 7); g.fill(); };
  disc(118, '#eef5c8');
  for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283, e = 0.29; g.fillStyle = i % 2 ? '#b4dc4a' : '#a6d23c'; g.beginPath(); g.moveTo(128 + Math.cos(a) * 16, 128 + Math.sin(a) * 16); g.arc(128, 128, 104, a - e, a + e); g.closePath(); g.fill(); }
  disc(9, '#eef5c8');
});

// dir: which way the counter faces, so cell 0 is top left for the camera
export function createBoard(dir) {
  const root = new THREE.Group(), stones = Array(9).fill(null), W = S * 3 + 0.03;
  const wood = new THREE.MeshStandardMaterial({ color: 0x4a2814, roughness: 0.6 });
  const frame = new THREE.Mesh(new THREE.BoxGeometry(W + 0.03, TOP - 0.003, W + 0.03), wood); frame.position.y = (TOP - 0.003) / 2; frame.castShadow = frame.receiveShadow = true;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(W, W), new THREE.MeshStandardMaterial({ map: slate(), roughness: 0.95 })); face.rotation.x = -Math.PI / 2; face.position.y = TOP; face.receiveShadow = true;
  const last = new THREE.Mesh(new THREE.PlaneGeometry(S * 0.9, S * 0.9), new THREE.MeshBasicMaterial({ color: 0xffc45e, transparent: true, opacity: 0.16, depthWrite: false })); last.rotation.x = -Math.PI / 2; last.visible = false;
  root.add(frame, face, last);
  const at = (i, y = TOP) => new THREE.Vector3(dir * (Math.floor(i / 3) - 1) * S, y, -dir * (i % 3 - 1) * S);
  const rind = new THREE.MeshStandardMaterial({ color: 0x4f9a1e, roughness: 0.5 }), flesh = new THREE.MeshStandardMaterial({ map: citrus(), roughness: 0.35, emissive: 0x33500a, emissiveIntensity: 0.5 });
  const lime = new THREE.CylinderGeometry(0.047, 0.047, 0.012, 36), straw = new THREE.CapsuleGeometry(0.0075, 0.105, 4, 10);
  const pink = new THREE.MeshStandardMaterial({ color: 0xff4f86, roughness: 0.4, emissive: 0x7a1236, emissiveIntensity: 0.6 }), cream = new THREE.MeshStandardMaterial({ color: 0xffe9d2, roughness: 0.4, emissive: 0x6a5038, emissiveIntensity: 0.35 });
  function stone(k) {
    const g = new THREE.Group();
    if (k === 'vaneska') { const m = new THREE.Mesh(lime, [rind, flesh, flesh]); m.position.y = 0.006; g.add(m); g.rotation.y = Math.random() * 6; }
    else [pink, cream].forEach((mat, j) => { const m = new THREE.Mesh(straw, mat); m.rotation.set(Math.PI / 2, 0, (j ? 1 : -1) * Math.PI / 4); m.position.y = 0.008 + j * 0.012; g.add(m); });
    g.traverse((o) => { o.castShadow = true; }); return g;
  }
  return {
    root, line: null,
    clear() { stones.forEach((s, i) => { if (s) root.remove(s.g); stones[i] = null; }); last.visible = false; this.line = null; },
    put(i, k) { const g = stone(k); g.position.copy(at(i)); root.add(g); stones[i] = { g, t: 0 }; last.position.copy(at(i, TOP + 0.001)); last.visible = true; },
    cell(ray) { // which cell does the tap point at?
      const h = ray.intersectObject(face)[0]; if (!h) return -1; const p = root.worldToLocal(h.point.clone());
      const r = Math.min(2, Math.max(0, Math.round(dir * p.x / S + 1))), c = Math.min(2, Math.max(0, Math.round(-dir * p.z / S + 1))); return r * 3 + c;
    },
    centre: (i) => root.localToWorld(at(i)),
    update(dt, clock) { stones.forEach((s, i) => { if (!s) return; s.t = Math.min(1, s.t + dt * 3.6); const u = 1 - s.t, won = this.line && this.line.includes(i); s.g.position.y = TOP + u * u * 0.22 + (won ? 0.014 + Math.sin(clock * 6 + i) * 0.01 : 0); s.g.scale.setScalar(won ? 1.12 : 1); }); },
  };
}
