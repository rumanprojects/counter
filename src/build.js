// Collects simple geometry per material and merges it, to keep draw calls low.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export class Builder {
  constructor(scene) { this.scene = scene; this.groups = new Map(); this.solids = []; }
  add(mat, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
    if (!this.groups.has(mat)) this.groups.set(mat, []);
    this.groups.get(mat).push(g);
    return this;
  }
  // box with texture coordinates in metres (tile = metres per texture repeat)
  box(mat, w, h, d, x, y, z, tile = 0, ry = 0) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (tile) { const uv = g.attributes.uv, dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]]; for (let i = 0; i < uv.count; i++) { const [a, b] = dims[Math.floor(i / 4)]; uv.setXY(i, uv.getX(i) * a / tile, uv.getY(i) * b / tile); } }
    return this.add(mat, g, x, y, z, 0, ry, 0);
  }
  plane(mat, w, h, x, y, z, rx, ry, tile = 0) {
    const g = new THREE.PlaneGeometry(w, h);
    if (tile) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / tile, uv.getY(i) * h / tile); }
    return this.add(mat, g, x, y, z, rx, ry, 0);
  }
  cyl(mat, r0, r1, h, x, y, z, seg = 12) { return this.add(mat, new THREE.CylinderGeometry(r0, r1, h, seg), x, y, z); }
  solid(x0, z0, x1, z1) { this.solids.push({ x0, z0, x1, z1 }); return this; }
  done({ cast = true, receive = true } = {}) {
    for (const [mat, list] of this.groups) {
      const m = new THREE.Mesh(mergeGeometries(list), mat);
      m.castShadow = cast && !mat.transparent && !mat.userData.noShadow; m.receiveShadow = receive;
      this.scene.add(m);
    }
    this.groups.clear(); return this;
  }
}
export function pushOut(p, r, solids) {
  let hit = false;
  for (const s of solids) {
    const cx = Math.max(s.x0, Math.min(p.x, s.x1)), cz = Math.max(s.z0, Math.min(p.z, s.z1));
    const dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz;
    if (d2 >= r * r) continue;
    hit = true;
    if (d2 > 1e-8) { const d = Math.sqrt(d2); p.x = cx + dx / d * r; p.z = cz + dz / d * r; }
    else { const o = [p.x - s.x0, s.x1 - p.x, p.z - s.z0, s.z1 - p.z], i = o.indexOf(Math.min(...o)); if (i === 0) p.x = s.x0 - r; else if (i === 1) p.x = s.x1 + r; else if (i === 2) p.z = s.z0 - r; else p.z = s.z1 + r; }
  }
  return hit;
}
