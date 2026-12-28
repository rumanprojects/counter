// A rigged human with procedural animation: idle, walk, run, sit and drink.
// The models are exported with un-rotated rest bones, so every pose can be
// described directly in character space (x = left, y = up, z = forward).
import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const Q = () => new THREE.Quaternion();
const X = V(1), Y = V(0, 1), Z = V(0, 0, 1);
const RAD = Math.PI / 180, TAU = Math.PI * 2;
const lerp = THREE.MathUtils.lerp;

// joint angles over one gait cycle, heel strike at 0 (degrees)
const WALK = { hip: [27, 24, 15, 4, -6, -12, -7, 9, 23, 29], knee: [4, 15, 14, 7, 6, 13, 36, 58, 44, 12], ank: [0, -5, 3, 7, 10, 5, -15, -8, 1, 2] };
const RUN = { hip: [34, 29, 14, -3, -16, -19, -2, 27, 47, 45], knee: [20, 38, 35, 22, 18, 40, 84, 104, 74, 34], ank: [8, 15, 17, 5, -20, -25, -15, 0, 5, 8] };
function curve(a, p) {
  const n = a.length, t = ((p % 1) + 1) % 1 * n, i = Math.floor(t), f = t - i;
  const p0 = a[(i + n - 1) % n], p1 = a[i % n], p2 = a[(i + 1) % n], p3 = a[(i + 2) % n];
  return p1 + 0.5 * f * (p2 - p0 + f * (2 * p0 - 5 * p1 + 4 * p2 - p3 + f * (3 * (p1 - p2) + p3 - p0)));
}
const ease = (t) => t * t * (3 - 2 * t);

export class Actor {
  constructor(gltf, { female = false, glasses = false, jewellery = null } = {}) {
    this.root = new THREE.Group();
    this.model = clone(gltf.scene);
    this.root.add(this.model);
    this.female = female;
    this.b = {}; this.rest = {}; this.parent = {}; this.target = {};
    this.model.updateMatrixWorld(true);
    this.model.traverse((o) => {
      if (o.isBone) {
        this.b[o.name] = o;
        this.rest[o.name] = o.getWorldPosition(V());
        this.parent[o.name] = o.parent && o.parent.isBone ? o.parent.name : null;
        this.target[o.name] = Q();
      }
      if (o.isMesh) {
        o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
        if (/hair|braid|lashes|brows/.test(o.name)) o.receiveShadow = false;
      }
    });
    this.order = Object.keys(this.b);
    this.W = {}; this.P = {};
    this.legLen = this.rest.thigh_l.y - this.rest.foot_l.y;
    this.hipY = this.rest.pelvis.y;
    this.footY = this.rest.foot_l.y;
    this.lm = gltf.scene.userData || {};

    // palm frames, used for gripping
    this.palm = {};
    for (const s of ['l', 'r']) {
      const f = this.rest[`middle_01_${s}`].clone().sub(this.rest[`hand_${s}`]);
      const len = f.length(); f.normalize();
      const across = this.rest[`index_01_${s}`].clone().sub(this.rest[`pinky_01_${s}`]).normalize();
      const n = f.clone().cross(across).normalize();
      if (n.y > 0) n.negate();
      this.palm[s] = { f, n, len, m: this.basis(f, n).invert(), axis: f.clone().cross(n).normalize() };
    }
    // state
    this.phase = Math.random(); this.speed = 0; this.t = Math.random() * 10;
    this.sit = null;          // seat height when sitting
    this.drink = null;        // { rest: Vector3 (world), lift: 0..1, tilt: 0..1 }
    this.look = 0; this.lean = 0; this.stagger = 0;
    this.blend = 1;
    if (glasses) this.addGlasses();
    if (jewellery) jewellery(this);
  }

  basis(f, n) {
    const z = f.clone().normalize(), x = n.clone().addScaledVector(z, -n.dot(z)).normalize(), y = z.clone().cross(x);
    return Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  }

  attach(bone, obj, pos) { // pos in character rest space
    obj.position.copy(pos).sub(this.rest[bone]);
    this.b[bone].add(obj);
  }

  addGlasses() {
    const e = this.lm, g = new THREE.Group();
    const frame = new THREE.MeshStandardMaterial({ color: 0x1c1009, roughness: 0.25 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.25, metalness: 1 });
    const lens = new THREE.MeshStandardMaterial({ color: 0x5a2a0c, transparent: true, opacity: 0.55, roughness: 0.05, metalness: 0.3 });
    const z = e.eyeRi[2] + 0.017, y = e.eyeRi[1] - 0.003;
    for (const s of [-1, 1]) {
      const cx = s * 0.0335;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.0245, 0.0026, 8, 28), frame); ring.scale.y = 0.92;
      const glass = new THREE.Mesh(new THREE.CircleGeometry(0.0245, 24), lens); glass.scale.y = 0.92;
      ring.position.set(cx, y, z); glass.position.copy(ring.position);
      ring.rotation.y = glass.rotation.y = s * 0.16;
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.0013, 0.0013, 0.115, 6), gold);
      arm.rotation.x = Math.PI / 2; arm.rotation.z = s * -0.10;
      arm.position.set(s * 0.0665, y + 0.006, z - 0.062);
      g.add(ring, glass, arm);
    }
    const bridge = new THREE.Mesh(new THREE.TorusGeometry(0.0095, 0.0014, 6, 12, Math.PI), gold);
    bridge.position.set(0, y + 0.002, z + 0.002);
    g.add(bridge);
    this.attach('head', g, V());
  }

  // ---- pose helpers (all in character space) ----
  w(b) { // world rotation of a bone
    if (!b) return this._id || (this._id = Q());
    return this.W[b] || (this.W[b] = this.w(this.parent[b]).clone().multiply(this.target[b]));
  }
  p(b) { // joint position
    if (this.P[b]) return this.P[b];
    const pa = this.parent[b];
    if (!pa) return (this.P[b] = this.rest[b].clone().add(this.shift || V()));
    return (this.P[b] = this.rest[b].clone().sub(this.rest[pa]).applyQuaternion(this.w(pa)).add(this.p(pa)));
  }
  setW(b, q) {
    this.target[b].copy(this.w(this.parent[b])).invert().multiply(q);
    this.W[b] = q.clone();
  }
  setL(b, q) { this.target[b].copy(q); delete this.W[b]; }
  aim(b, child, dir, twist = 0) {
    const d0 = this.rest[child].clone().sub(this.rest[b]).normalize();
    const d = dir.clone().normalize(), q = Q().setFromUnitVectors(d0, d);
    if (twist) q.premultiply(Q().setFromAxisAngle(d, twist));
    this.setW(b, q);
  }
  armIK(s, target, pole) {
    const S = this.p(`upperarm_${s}`), a = this.rest[`lowerarm_${s}`].distanceTo(this.rest[`upperarm_${s}`]), b = this.rest[`hand_${s}`].distanceTo(this.rest[`lowerarm_${s}`]);
    const d = target.clone().sub(S); const L = Math.min(d.length(), (a + b) * 0.995); d.normalize();
    const c = (a * a + L * L - b * b) / (2 * a * L), h = a * Math.sqrt(Math.max(0, 1 - c * c));
    const k = pole.clone().addScaledVector(d, -pole.dot(d)).normalize();
    const e = S.clone().addScaledVector(d, a * c).addScaledVector(k, h);
    this.aim(`upperarm_${s}`, `lowerarm_${s}`, e.clone().sub(S));
    this.aim(`lowerarm_${s}`, `hand_${s}`, S.clone().addScaledVector(d, L).sub(e));
  }
  curl(s, amt, thumb = 0.3) {
    const ax = this.palm[s].axis;
    for (const f of ['index', 'middle', 'ring', 'pinky']) for (const [i, k] of [['01', 0.9], ['02', 1.1], ['03', 0.8]]) this.setL(`${f}_${i}_${s}`, Q().setFromAxisAngle(ax, amt * k));
    for (const i of ['01', '02', '03']) this.setL(`thumb_${i}_${s}`, Q().setFromAxisAngle(ax, thumb * 0.6));
  }

  update(dt) {
    this.t += dt;
    const v = this.speed, t = this.t;
    const mv = Math.min(1, v / 1.1), run = THREE.MathUtils.clamp((v - 2) / 2.2, 0, 1);
    this.mv = lerp(this.mv ?? 0, mv, Math.min(1, dt * 9)); this.rn = lerp(this.rn ?? 0, run, Math.min(1, dt * 7));
    const m = this.mv, r = this.rn;
    const before = this.phase;
    this.phase += dt * v / lerp(1.42, 2.7, r);
    this.step = Math.floor(before * 2) !== Math.floor(this.phase * 2) && v > 0.3;
    this.W = {}; this.P = {};
    const ph = this.phase, sw = Math.sin(ph * TAU), cs = Math.cos(ph * TAU);
    const breathe = Math.sin(t * 1.7), st = this.stagger;

    const seated = this.sit !== null;
    // hips and spine
    const hipYaw = cs * lerp(5, 9, r) * m * RAD, hipRoll = (this.female ? 4.5 : 2.2) * Math.sin(ph * TAU + 0.6) * m * RAD + (seated ? 0 : (1 - m) * 2 * RAD);
    const leanF = (lerp(2, 11, r) * m + this.lean) * RAD + (seated ? 4 * RAD : 0), wob = st * Math.sin(t * 1.9) * 7 * RAD;
    this.setW('pelvis', Q().setFromEuler(new THREE.Euler(leanF * 0.5, -hipYaw, hipRoll + wob * 0.4, 'YXZ')));
    const chest = (k) => Q().setFromEuler(new THREE.Euler(leanF * k + breathe * 0.6 * RAD * (1 - m), hipYaw * (k * 1.7 - 0.6), -hipRoll * (k * 1.2 - 0.6) + wob * k, 'YXZ'));
    this.setW('spine_01', chest(0.7)); this.setW('spine_02', chest(1)); this.setW('spine_03', chest(1.15));
    this.setW('neck_01', Q().setFromEuler(new THREE.Euler(leanF * 0.5, this.look * 0.4, wob * 0.5, 'YXZ')));
    const nod = this.drink ? -this.drink.tilt * 0.34 * this.drink.lift : 0;
    this.setW('head', Q().setFromEuler(new THREE.Euler(nod + breathe * 0.5 * RAD, this.look, wob * 0.3, 'YXZ')));

    // legs
    for (const [s, sign, off] of [['l', 1, 0], ['r', -1, 0.5]]) {
      if (seated) {
        this.aim(`thigh_${s}`, `calf_${s}`, V(sign * 0.2, -0.12, 1));
        this.aim(`calf_${s}`, `foot_${s}`, V(sign * -0.02, -1, -0.12));
        this.setW(`foot_${s}`, Q().setFromAxisAngle(X, 0.18));
        continue;
      }
      const g = (k) => lerp(curve(WALK[k], ph + off), curve(RUN[k], ph + off), r) * m;
      const idleHip = (1 - m) * (s === 'l' ? 6 : 1), idleKnee = (1 - m) * (s === 'l' ? 9 : 2);
      const h = (g('hip') + idleHip) * RAD, k = (g('knee') + idleKnee) * RAD, a = (g('ank') + (idleKnee - idleHip)) * RAD;
      const splay = sign * lerp(this.female ? 0.035 : 0.055, this.female ? 0.005 : 0.03, m);
      this.aim(`thigh_${s}`, `calf_${s}`, V(splay, -Math.cos(h), Math.sin(h)));
      this.aim(`calf_${s}`, `foot_${s}`, V(splay * 0.8, -Math.cos(h - k), Math.sin(h - k)));
      this.setW(`foot_${s}`, Q().setFromEuler(new THREE.Euler(-(h - k + a), sign * 0.1 * (1 - m) , 0, 'YXZ')));
    }
    // keep the lower foot on the ground
    let y;
    if (seated) y = this.sit + 0.1 - this.hipY;
    else {
      const low = Math.min(...['l', 'r'].map((s) => Math.min(this.p(`foot_${s}`).y - this.footY, this.p(`ball_${s}`).y - this.rest[`ball_${s}`].y)));
      y = -low + r * m * 0.035 * Math.abs(Math.sin(ph * TAU + 0.5));
    }
    this.shift = V(0, y, 0); this.P = {};

    // arms
    for (const [s, sign] of [['l', 1], ['r', -1]]) {
      if (this.drink && s === 'r') { this.poseDrink(); continue; }
      if (seated) { // left forearm resting on the bar
        this.armIK(s, V(sign * 0.2, this.sit + 0.37, 0.36), V(sign * 0.8, -0.6, -0.4));
        this.setW(`hand_${s}`, this.basis(V(-sign * 0.6, 0, 1), V(0, -1, 0)).multiply(this.palm[s].m));
        this.curl(s, 0.25);
        continue;
      }
      const a = (s === 'l' ? -cs : cs) * lerp(20, 42, r) * m * RAD;
      const el = lerp(lerp(14, 20, m) + (s === 'l' ? -cs : cs) * 8 * m, 92, r * m) * RAD, out = lerp(this.female ? 0.13 : 0.2, 0.16, m);
      this.aim(`upperarm_${s}`, `lowerarm_${s}`, V(sign * out, -Math.cos(a), Math.sin(a) - 0.04));
      this.aim(`lowerarm_${s}`, `hand_${s}`, V(sign * (out * 0.5 - r * 0.35), -Math.cos(a + el), Math.sin(a + el)));
      this.curl(s, lerp(0.28, 0.85, r));
    }

    const k = this.drink ? Math.min(1, (this.dk = (this.dk ?? 0) + dt * 2)) : ((this.dk = 0), Math.min(1, dt * 18));
    for (const b of this.order) this.b[b].quaternion.slerp(this.target[b], k);
    const pb = this.b.Root; pb.position.copy(this.rest.Root).add(this.shift);
    this.model.position.y = 0;
  }

  poseDrink() {
    const d = this.drink, L = ease(d.lift), tilt = L * (0.35 + d.tilt * 1.05);
    const Qt = Q().setFromAxisAngle(X, -tilt), inv = this.root.quaternion.clone().invert();
    const rest = d.rest.clone().sub(this.root.position).applyQuaternion(inv);
    const eye = V(0, this.lm.eyeRi[1] - 0.062, this.lm.eyeRi[2] + 0.012).sub(this.rest.head);
    const mouth = eye.applyQuaternion(this.w('head')).add(this.p('head'));
    const rim = V(0, 0.075, -0.034).applyQuaternion(Qt);
    const grip = rest.clone().lerp(mouth.clone().sub(rim), L);
    grip.z += Math.sin(L * Math.PI) * 0.05; grip.y += Math.sin(L * Math.PI) * 0.03;
    const f = V(0.72, 0.05, 0.7).applyQuaternion(Qt), n = V(0.7, 0, -0.72).applyQuaternion(Qt);
    const hw = this.basis(f, n).multiply(this.palm.r.m);
    const off = this.palm.r.f.clone().multiplyScalar(this.palm.r.len * 0.92).addScaledVector(this.palm.r.n, 0.045).applyQuaternion(hw);
    this.armIK('r', grip.clone().sub(off), V(-0.75, -0.7, -0.1));
    this.setW('hand_r', hw);
    this.curl('r', 0.62, 0.35);
    d.glass.position.copy(this.p('hand_r')).add(off).applyQuaternion(this.root.quaternion).add(this.root.position);
    d.glass.quaternion.copy(this.root.quaternion).multiply(Qt);
    d.surface = tilt;
  }
}
export { V, X, Y, Z };
