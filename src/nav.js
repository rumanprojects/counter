// Tap-to-walk: shortest way around obstacles on a small grid (A*), then
// straightened so the character walks natural lines.
export function route(from, to, solids, r, b, cell) {
  const pad = 14, x0 = Math.max(b.x0, Math.min(from.x, to.x) - pad), x1 = Math.min(b.x1, Math.max(from.x, to.x) + pad), z0 = b.z0, z1 = b.z1;
  const W = Math.max(2, Math.ceil((x1 - x0) / cell) + 1), H = Math.max(2, Math.ceil((z1 - z0) / cell) + 1), wall = new Uint8Array(W * H);
  const cx = (x) => Math.max(0, Math.min(W - 1, Math.round((x - x0) / cell))), cz = (z) => Math.max(0, Math.min(H - 1, Math.round((z - z0) / cell)));
  for (const s of solids) for (let j = Math.max(0, Math.ceil((s.z0 - r - z0) / cell)); j <= Math.min(H - 1, Math.floor((s.z1 + r - z0) / cell)); j++) for (let i = Math.max(0, Math.ceil((s.x0 - r - x0) / cell)); i <= Math.min(W - 1, Math.floor((s.x1 + r - x0) / cell)); i++) wall[j * W + i] = 1;
  const free = (n) => { // nearest open cell
    if (!wall[n]) return n; const seen = new Uint8Array(W * H), q = [n]; seen[n] = 1;
    for (let k = 0; k < q.length; k++) { const c = q[k], i = c % W; if (!wall[c]) return c; for (const [d, ok] of [[-1, i > 0], [1, i < W - 1], [-W, c >= W], [W, c < W * (H - 1)]]) if (ok && !seen[c + d]) { seen[c + d] = 1; q.push(c + d); } }
    return -1;
  };
  const s = free(cz(from.z) * W + cx(from.x)), want = cz(to.z) * W + cx(to.x), e = free(want); if (s < 0 || e < 0) return [];
  const cost = new Float32Array(W * H).fill(Infinity), prev = new Int32Array(W * H).fill(-1), done = new Uint8Array(W * H), heap = [];
  const h = (n) => { const dx = Math.abs(n % W - e % W), dz = Math.abs((n / W | 0) - (e / W | 0)); return Math.max(dx, dz) + 0.414 * Math.min(dx, dz); };
  const push = (f, n) => { let i = heap.push([f, n]) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= f) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const t = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= heap[i][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } } return t[1]; };
  cost[s] = 0; push(h(s), s); let best = s;
  while (heap.length) {
    const n = pop(); if (done[n]) continue; done[n] = 1; if (h(n) < h(best)) best = n; if (n === e) break;
    const i = n % W, j = n / W | 0;
    for (let dj = -1; dj < 2; dj++) for (let di = -1; di < 2; di++) {
      if ((!di && !dj) || i + di < 0 || i + di >= W || j + dj < 0 || j + dj >= H) continue;
      const m = n + di + dj * W; if (wall[m] || (di && dj && (wall[n + di] || wall[n + dj * W]))) continue;
      const c = cost[n] + (di && dj ? 1.414 : 1); if (c < cost[m]) { cost[m] = c; prev[m] = n; push(c + h(m), m); }
    }
  }
  const cells = []; for (let n = best; n >= 0; n = prev[n]) cells.push(n); cells.reverse();
  const clear = (a, c) => { const ax = a % W, az = a / W | 0, bx = c % W, bz = c / W | 0, n = Math.ceil(Math.hypot(bx - ax, bz - az) * 3); for (let k = 0; k <= n; k++) if (wall[Math.round(az + (bz - az) * k / n) * W + Math.round(ax + (bx - ax) * k / n)]) return false; return true; };
  const out = []; let a = 0;
  while (a < cells.length - 1) { let c = cells.length - 1; while (c > a + 1 && !clear(cells[a], cells[c])) c--; out.push({ x: x0 + (cells[c] % W) * cell, z: z0 + (cells[c] / W | 0) * cell }); a = c; }
  if (best === want && out.length) out[out.length - 1] = { x: Math.max(b.x0, Math.min(b.x1, to.x)), z: Math.max(b.z0, Math.min(b.z1, to.z)) };
  return out;
}
