// Hand-painted style textures generated on canvas, matched to the bar artwork.
import * as THREE from 'three';

export function canvas(w, h, draw, { srgb = true, repeat } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  if (repeat) t.repeat.set(...repeat);
  return t;
}
let seed = 11;
export const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
export const pick = (a) => a[Math.floor(rnd() * a.length)];
const shade = (hex, k) => { const n = parseInt(hex.slice(1), 16); return `rgb(${[16, 8, 0].map((s) => Math.max(0, Math.min(255, Math.round(((n >> s) & 255) * k)))).join()})`; };
export { shade };
export function strokes(g, w, h, n, colors, len = 60, alpha = 0.08, thick = 6) {
  g.save(); g.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    g.globalAlpha = alpha * (0.4 + rnd()); g.strokeStyle = pick(colors); g.lineWidth = 1 + rnd() * thick;
    const x = rnd() * w, y = rnd() * h, a = rnd() * 0.8 - 0.4;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * len * rnd(), y + Math.sin(a) * len * rnd()); g.stroke();
  }
  g.restore();
}
export const brick = (base = '#8f3a1e', mortar = '#33170f') => canvas(512, 512, (g, w, h) => {
  g.fillStyle = mortar; g.fillRect(0, 0, w, h);
  const rows = 12, bh = h / rows, bw = w / 5;
  for (let r = 0; r < rows; r++) for (let c = -1; c < 6; c++) {
    const x = c * bw + (r % 2 ? bw / 2 : 0), k = 0.72 + rnd() * 0.5;
    for (const ox of [0]) {
      g.fillStyle = shade(base, k); g.fillRect(x + 4 + ox, r * bh + 4, bw - 8, bh - 8);
      g.fillStyle = shade(base, k * 1.35); g.globalAlpha = 0.6; g.fillRect(x + 6, r * bh + 5, bw - 14 - rnd() * 20, 4);
      g.fillStyle = shade(base, k * 0.55); g.fillRect(x + 6, (r + 1) * bh - 9, bw - 12, 4); g.globalAlpha = 1;
    }
  }
  strokes(g, w, h, 260, [shade(base, 1.5), '#1c0b06'], 26, 0.16, 4);
});
export const plaster = (base, stains = '#5a4630') => canvas(512, 512, (g, w, h) => {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  strokes(g, w, h, 900, [shade(base, 1.25), shade(base, 0.75), stains], 90, 0.1, 16);
});
export const wood = (base = '#6b3a1c') => canvas(512, 256, (g, w, h) => {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 260; i++) { g.globalAlpha = 0.16; g.strokeStyle = pick([shade(base, 1.6), shade(base, 0.45), shade(base, 0.7)]); g.lineWidth = 1 + rnd() * 3; const y = rnd() * h; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(w / 3, y + rnd() * 10 - 5, w / 1.5, y + rnd() * 10 - 5, w, y); g.stroke(); }
  g.globalAlpha = 1;
});
export const tiles = (base, grout, n = 6) => canvas(512, 512, (g, w, h) => {
  g.fillStyle = grout; g.fillRect(0, 0, w, h); const s = w / n;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { g.fillStyle = shade(base, 0.8 + rnd() * 0.4); g.fillRect(x * s + 2, y * s + 2, s - 4, s - 4); }
  strokes(g, w, h, 260, [shade(base, 1.6), shade(base, 0.5)], 50, 0.1, 5);
});
export const plaid = () => canvas(256, 256, (g, w, h) => {
  g.fillStyle = '#12382c'; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(6,18,16,.55)'; g.fillRect(60, 0, 70, h); g.fillRect(0, 60, w, 70);
  g.fillStyle = 'rgba(206,156,62,.75)'; for (const p of [24, 160]) { g.fillRect(p, 0, 12, h); g.fillRect(0, p, w, 12); }
  g.fillStyle = 'rgba(206,156,62,.35)'; g.fillRect(200, 0, 5, h); g.fillRect(0, 200, w, 5);
  strokes(g, w, h, 200, ['#000', '#d6b060'], 14, 0.1, 2);
});
export const diamonds = () => canvas(256, 256, (g, w, h) => {
  g.fillStyle = '#3f4f16'; g.fillRect(0, 0, w, h);
  strokes(g, w, h, 200, ['#5a6d20', '#2a380e'], 60, 0.16, 12);
  g.strokeStyle = '#8f9434'; g.lineWidth = 9;
  for (const k of [1, 0.62]) for (const [cx, cy] of [[128, 128], [0, 0], [256, 0], [0, 256], [256, 256]]) { const a = 116 * k; g.lineWidth = k === 1 ? 10 : 5; g.beginPath(); g.moveTo(cx, cy - a); g.lineTo(cx + a, cy); g.lineTo(cx, cy + a); g.lineTo(cx - a, cy); g.closePath(); g.stroke(); }
});
export const rug = () => canvas(1024, 640, (g, w, h) => {
  const bands = ['#3a0c0c', '#8a6a42', '#4a0f10', '#20100e', '#7a1a18'];
  bands.forEach((c, i) => { g.fillStyle = c; g.fillRect(i * 26, i * 26, w - i * 52, h - i * 52); });
  const motif = (x, y, r, c) => { g.fillStyle = c; for (let k = 0; k < 8; k++) { g.beginPath(); g.ellipse(x + Math.cos(k * 0.785) * r, y + Math.sin(k * 0.785) * r, r * 0.55, r * 0.26, k * 0.785, 0, 7); g.fill(); } g.beginPath(); g.arc(x, y, r * 0.4, 0, 7); g.fill(); };
  for (let x = 40; x < w; x += 48) for (const y of [40, h - 40]) motif(x, y, 11, pick(['#b08a58', '#8c2a22', '#c9a672']));
  for (let y = 88; y < h - 60; y += 48) for (const x of [40, w - 40]) motif(x, y, 11, pick(['#b08a58', '#8c2a22', '#c9a672']));
  for (let r = 0; r < 4; r++) for (let k = 0; k < 14 + r * 6; k++) { const a = k / (14 + r * 6) * 6.283; motif(w / 2 + Math.cos(a) * (60 + r * 88), h / 2 + Math.sin(a) * (40 + r * 48), 10 + r * 2, pick(['#c2a070', '#a5402c', '#2c1512', '#b98c55'])); }
  motif(w / 2, h / 2, 40, '#c2a070'); motif(w / 2, h / 2, 22, '#4a0f10');
  strokes(g, w, h, 900, ['#1a0606', '#d6b080'], 10, 0.12, 2);
});
// old-town pavement with the diamond mosaic from the artwork
export const mosaic = () => canvas(1024, 1024, (g, w, h) => {
  const s = 16;
  for (let y = 0; y < h; y += s) for (let x = 0; x < w; x += s) {
    const u = (x + s / 2) / w * 2, v = (y + s / 2) / h * 2, a = Math.abs((u + v) % 1 - 0.5), b = Math.abs((u - v + 4) % 1 - 0.5);
    const line = a > 0.40 || b > 0.40, inner = Math.abs(a - 0.2) < 0.045 && b < 0.24 || Math.abs(b - 0.2) < 0.045 && a < 0.24;
    g.fillStyle = shade(line || inner ? '#3a3a40' : '#8c8276', 0.75 + rnd() * 0.45); g.fillRect(x + 1, y + 1, s - 2, s - 2);
  }
  strokes(g, w, h, 400, ['#000', '#c9b79a'], 40, 0.06, 8);
});
export const asphalt = () => canvas(512, 512, (g, w, h) => {
  g.fillStyle = '#25262a'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 20) for (let x = 0; x < w; x += 32) { g.fillStyle = shade('#2b2c31', 0.7 + rnd() * 0.6); g.beginPath(); g.roundRect(x + (y / 20 % 2) * 16 + 1, y + 1, 29, 17, 5); g.fill(); if (x === 0 && y / 20 % 2) { g.beginPath(); g.roundRect(-15, y + 1, 29, 17, 5); g.fill(); } }
  strokes(g, w, h, 300, ['#000', '#5a5a62'], 40, 0.1, 8);
});
export const wetness = () => canvas(256, 256, (g, w, h) => { // green channel = roughness
  g.fillStyle = 'rgb(0,120,0)'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 26; i++) { const x = rnd() * w, y = rnd() * h, r = 18 + rnd() * 46; for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) { const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r); gr.addColorStop(0, 'rgba(0,30,0,.85)'); gr.addColorStop(0.7, 'rgba(0,45,0,.5)'); gr.addColorStop(1, 'rgba(0,120,0,0)'); g.fillStyle = gr; g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2); } }
}, { srgb: false });
// town-house front: returns colour + emissive (lit windows)
export function house(bays, floors, base, trim, shop) {
  const W = bays * 150, H = floors * 190 + 40, lit = [];
  const map = canvas(W, H, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    strokes(g, w, h, bays * floors * 70, [shade(base, 1.3), shade(base, 0.7), '#4a3a2a'], 80, 0.1, 14);
    g.fillStyle = 'rgba(0,0,0,.18)'; for (let y = h - 190; y < h; y += 24) g.fillRect(0, y, w, 3);
    for (let f = 0; f < floors; f++) {
      const y0 = h - (f + 1) * 190;
      g.fillStyle = shade(trim, 1); g.fillRect(0, y0 - 2, w, 12); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, y0 + 10, w, 5);
      for (let b = 0; b < bays; b++) {
        const cx = b * 150 + 75, on = rnd() < (f ? 0.32 : 0.5);
        const ww = f ? 62 : (shop ? 104 : 70), wh = f ? 112 : 130, x = cx - ww / 2, y = y0 + (f ? 42 : 48);
        g.fillStyle = shade(trim, 1.1); g.fillRect(x - 10, y - 10, ww + 20, wh + 20);
        g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(x - 10, y + wh + 10, ww + 20, 5);
        if (f && f < 3) { g.fillStyle = shade(trim, 1.2); g.beginPath(); g.moveTo(x - 16, y - 10); g.lineTo(cx, y - 32); g.lineTo(x + ww + 16, y - 10); g.fill(); }
        g.fillStyle = '#0b0e14'; g.fillRect(x, y, ww, wh);
        if (on) lit.push([x, y, ww, wh, pick(['#ffb552', '#ffcf80', '#f79a3c', '#ffd9a0']), rnd()]);
        else { g.fillStyle = 'rgba(90,110,150,.18)'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + ww, y); g.lineTo(x, y + wh * 0.8); g.fill(); }
        g.fillStyle = '#1d1712'; g.fillRect(cx - 3, y, 6, wh); g.fillRect(x, y + wh * 0.35, ww, 5);
      }
    }
    g.fillStyle = shade(base, 0.45); g.fillRect(0, h - 26, w, 26);
  });
  const emissive = canvas(W, H, (g, w, h) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    for (const [x, y, ww, wh, c, r] of lit) {
      const gr = g.createLinearGradient(0, y, 0, y + wh); gr.addColorStop(0, c); gr.addColorStop(1, shade(c, 0.45)); g.fillStyle = gr; g.fillRect(x, y, ww, wh);
      g.fillStyle = 'rgba(40,12,0,.35)'; if (r < 0.6) { g.fillRect(x, y, ww * 0.22, wh); g.fillRect(x + ww * 0.78, y, ww * 0.22, wh); }
      if (r > 0.8) { g.fillStyle = 'rgba(30,12,0,.35)'; g.fillRect(x, y + wh * 0.72, ww, wh * 0.28); }
      g.fillStyle = '#000'; g.fillRect(x + ww / 2 - 3, y, 6, wh); g.fillRect(x, y + wh * 0.35, ww, 5);
    }
  });
  return { map, emissive };
}
export const glowTex = canvas(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.12, 'rgba(255,255,255,.5)'); r.addColorStop(0.3, 'rgba(255,255,255,.17)'); r.addColorStop(0.6, 'rgba(255,255,255,.035)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
export function glow(color, size, opacity = 1) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  s.scale.setScalar(size); return s;
}
const loader = new THREE.TextureLoader();
export const load = (f) => { const t = loader.load('assets/' + f); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
