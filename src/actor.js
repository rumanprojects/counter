// A rigged human with procedural animation: idle, walk, run, sit and drink.
// The models are exported with un-rotated rest bones, so every pose can be
// described directly in character space (x = left, y = up, z = forward).
import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { growHair } from './fur.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const Q = () => new THREE.Quaternion();
const X = V(1), Y = V(0, 1), Z = V(0, 0, 1);
const RAD = Math.PI / 180, TAU = Math.PI * 2;
const lerp = THREE.MathUtils.lerp;

const smooth = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
const ease = (t) => t * t * (3 - 2 * t);

export class Actor {
  constructor(gltf, { female = false, glasses = false, jewellery = null } = {}) {
    this.root = new THREE.Group();
    this.model = clone(gltf.scene); growHair(this.model);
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

  addGlasses() { // round tortoiseshell frames with a gold edge and amber lenses, worn low on the nose
    const e = this.lm, g = new THREE.Group(), std = (o) => new THREE.MeshStandardMaterial(o);
    const frame = std({ color: 0x15100c, roughness: 0.2 }), gold = std({ color: 0xd9a24a, metalness: 0.9, roughness: 0.28 });
    const lens = std({ color: 0xb5521c, transparent: true, opacity: 0.4, roughness: 0.05, side: THREE.DoubleSide, depthWrite: false });
    const cx = (e.eyeLo[0] + e.eyeLi[0]) / 2 + 0.0005, y = (e.eyeRi[1] + e.eyeRo[1]) / 2 - 0.0065, z = e.eyeRi[2] + 0.0155;
    for (const s of [-1, 1]) {
      const eye = new THREE.Group(); eye.position.set(s * cx, y, z); eye.rotation.set(0.06, s * 0.2, 0);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.0232, 0.0019, 8, 36), frame), edge = new THREE.Mesh(new THREE.TorusGeometry(0.0232, 0.0007, 6, 36), gold); edge.position.z = 0.0017;
      eye.add(ring, edge, new THREE.Mesh(new THREE.CircleGeometry(0.0232, 28), lens)); eye.scale.y = 0.9;
      const a = V(s * (cx + 0.0225), y + 0.006, z - 0.005), b = V(s * 0.0765, y + 0.013, z - 0.098), arm = new THREE.Mesh(new THREE.CylinderGeometry(0.0013, 0.0013, a.distanceTo(b), 6), frame);
      arm.position.copy(a).lerp(b, 0.5); arm.quaternion.setFromUnitVectors(Y, b.clone().sub(a).normalize());
      g.add(eye, arm);
    }
    const bridge = new THREE.Mesh(new THREE.TorusGeometry(0.0088, 0.0011, 6, 14, Math.PI), gold); bridge.position.set(0, y + 0.004, z + 0.003); bridge.scale.y = 0.45;
    g.add(bridge); this.attach('head', g, V());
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
  legR(s) { return this.rest[`thigh_${s}`].distanceTo(this.rest[`calf_${s}`]) + this.rest[`calf_${s}`].distanceTo(this.rest[`foot_${s}`]); }
  legIK(s, target, pole) {
    const S = this.p(`thigh_${s}`), a = this.rest[`calf_${s}`].distanceTo(this.rest[`thigh_${s}`]), b = this.rest[`foot_${s}`].distanceTo(this.rest[`calf_${s}`]);
    const d = target.clone().sub(S), L = Math.min(d.length(), (a + b) * 0.998); d.normalize();
    const c = (a * a + L * L - b * b) / (2 * a * L), h = a * Math.sqrt(Math.max(0, 1 - c * c));
    const k = pole.clone().addScaledVector(d, -pole.dot(d)).normalize(), e = S.clone().addScaledVector(d, a * c).addScaledVector(k, h);
    this.aim(`thigh_${s}`, `calf_${s}`, e.clone().sub(S)); this.aim(`calf_${s}`, `foot_${s}`, S.clone().addScaledVector(d, L).sub(e));
  }
  curl(s, amt, thumb = 0.3) {
    const ax = this.palm[s].axis;
    for (const f of ['index', 'middle', 'ring', 'pinky']) for (const [i, k] of [['01', 0.9], ['02', 1.1], ['03', 0.8]]) this.setL(`${f}_${i}_${s}`, Q().setFromAxisAngle(ax, amt * k));
    for (const i of ['01', '02', '03']) this.setL(`thumb_${i}_${s}`, Q().setFromAxisAngle(ax, thumb * 0.6));
  }

  update(dt) {
    this.t += dt;
    const v = this.speed, t = this.t;
    const m = smooth(v / 1.0), r = smooth((v - 2) / 2.2); // how much walking / running
    const cadence = 0.95 + 0.25 * Math.min(v, 2) + 0.17 * Math.max(0, v - 2), stride = v / cadence, before = this.phase;
    this.phase += dt * cadence * Math.min(1, v * 4);
    this.step = Math.floor(before * 2) !== Math.floor(this.phase * 2) && v > 0.3;
    this.W = {}; this.P = {};
    const ph = this.phase, sw = Math.sin(ph * TAU), cs = Math.cos(ph * TAU);
    const breathe = Math.sin(t * 1.7), st = this.stagger;

    const seated = this.sit !== null;
    // hips and spine
    const hipYaw = cs * lerp(5, 9, r) * m * RAD, hipRoll = (this.female ? 3 : 1.6) * Math.sin(ph * TAU + 0.6) * m * RAD + (seated ? 0 : (1 - m) * 2 * RAD);
    const leanF = (lerp(2, 11, r) * m + this.lean) * RAD + (seated ? 4 * RAD : 0), wob = st * Math.sin(t * 1.9) * 7 * RAD;
    this.setW('pelvis', Q().setFromEuler(new THREE.Euler(leanF * 0.5, -hipYaw, hipRoll + wob * 0.4, 'YXZ')));
    const chest = (k) => Q().setFromEuler(new THREE.Euler(leanF * k + breathe * 0.6 * RAD * (1 - m), hipYaw * (k * 1.7 - 0.6), -hipRoll * (k * 1.2 - 0.6) + wob * k, 'YXZ'));
    this.setW('spine_01', chest(0.7)); this.setW('spine_02', chest(1)); this.setW('spine_03', chest(1.15));
    this.setW('neck_01', Q().setFromEuler(new THREE.Euler(leanF * 0.5, this.look * 0.4, wob * 0.5, 'YXZ')));
    const nod = this.drink ? -this.drink.tilt * 0.34 * this.drink.lift : 0;
    this.setW('head', Q().setFromEuler(new THREE.Euler(nod + breathe * 0.5 * RAD, this.look, wob * 0.3, 'YXZ')));

    // legs: while a foot is down it travels back exactly as fast as the body moves forward, so it never slides
    const duty = lerp(0.6, 0.37, r), feet = [];
    for (const [s, sign, off] of [['l', 1, 0], ['r', -1, 0.5]]) {
      if (seated) {
        this.aim(`thigh_${s}`, `calf_${s}`, V(sign * 0.2, -0.12, 1));
        this.aim(`calf_${s}`, `foot_${s}`, V(sign * -0.02, -1, -0.12));
        this.setW(`foot_${s}`, Q().setFromAxisAngle(X, 0.18));
        continue;
      }
      const p = (((ph + off) % 1) + 1) % 1, S = stride * duty, mid = -0.02 * m - 0.12 * r;
      let z, lift = 0, pitch; // pitch > 0: heel up
      const toe = lerp(36, 50, r) * m * RAD, heel = lerp(16, 4, r) * m * RAD;
      if (p < duty) {
        const u = p / duty; z = S * (0.5 - u);
        pitch = -heel * (1 - smooth(u / 0.22)) + toe * smooth((u - 0.6) / 0.4) * smooth((u - 0.6) / 0.4);
      } else { // swing: a Hermite curve whose ends match the ground speed
        const u = (p - duty) / (1 - duty), k = -S * (1 - duty) / duty, u2 = u * u, u3 = u2 * u;
        z = -S / 2 * (2 * u3 - 3 * u2 + 1) + k * (u3 - 2 * u2 + u) + S / 2 * (3 * u2 - 2 * u3) + k * (u3 - u2);
        const bump = Math.sin(Math.PI * Math.pow(u, 0.8)); lift = bump * bump * lerp(0.055, 0.27, r) * m;
        pitch = lerp(toe, -heel, smooth(u / 0.75)) + bump * bump * r * 0.5;
      }
      const F = this.rest[`foot_${s}`], B = this.rest[`ball_${s}`], c = Math.cos(pitch), n = Math.sin(pitch);
      // roll over the ball of the foot (heel up) or over the heel (toes up)
      const py = pitch > 0 ? B.y : 0, pz = pitch > 0 ? B.z : F.z - 0.045, dy = F.y - py, dz = F.z - pz;
      const width = lerp(Math.abs(F.x) * (this.female ? 0.75 : 0.85), Math.abs(F.x) * (this.female ? 0.38 : 0.55), m);
      feet.push({ s, sign, pitch, toe: pitch > 0 ? pitch * (1 - Math.min(1, lift * 14)) : 0, at: V(sign * width, py + dy * c - dz * n + lift, pz + dy * n + dz * c + z + mid + (1 - m) * (s === 'l' ? 0.05 : -0.02)) });
    }
    if (seated) this.shift = V(0, this.sit + 0.1 - this.hipY, 0);
    else {
      // hip height: as high as both legs allow, blended smoothly so nothing pops
      const ys = [-0.012 - r * 0.05 - r * 0.028 * Math.cos(2 * TAU * (ph - duty / 2))];
      this.shift = V(); this.P = {};
      for (const f of feet) { const H = this.p(`thigh_${f.s}`), R = this.legR(f.s) * 0.988, dx = f.at.x - H.x, dz = f.at.z - H.z; ys.push(f.at.y + Math.sqrt(Math.max(0.1, R * R - dx * dx - dz * dz)) - H.y); }
      this.shift = V(0, -Math.log(ys.reduce((a, y) => a + Math.exp(-120 * y), 0)) / 120, 0); this.P = {};
      for (const f of feet) {
        this.legIK(f.s, f.at, V(f.sign * lerp(0.16, 0.03, m), 0, 1));
        this.setW(`foot_${f.s}`, Q().setFromEuler(new THREE.Euler(f.pitch, f.sign * lerp(0.16, 0.05, m), 0, 'YXZ')));
        this.setL(`ball_${f.s}`, Q().setFromAxisAngle(X, -f.toe * 0.85));
      }
    }
    this.P = {};

    // arms
    for (const [s, sign] of [['l', 1], ['r', -1]]) {
      if (this.drink && s === 'r') { this.poseDrink(); continue; }
      if (seated) { // left forearm resting on the bar
        this.armIK(s, V(sign * 0.2, this.sit + 0.37, 0.36), V(sign * 0.8, -0.6, -0.4));
        this.setW(`hand_${s}`, this.basis(V(-sign * 0.6, 0, 1), V(0, -1, 0)).multiply(this.palm[s].m));
        this.curl(s, 0.25);
        continue;
      }
      const a = (s === 'l' ? -cs : cs) * lerp(19, 34, r) * m * RAD;
      const el = lerp(lerp(14, 20, m) + (s === 'l' ? -cs : cs) * 8 * m, 82, r * m) * RAD, out = lerp(this.female ? 0.13 : 0.2, 0.16, m);
      this.aim(`upperarm_${s}`, `lowerarm_${s}`, V(sign * out, -Math.cos(a), Math.sin(a) - 0.04));
      this.aim(`lowerarm_${s}`, `hand_${s}`, V(sign * (out * 0.5 - r * 0.35), -Math.cos(a + el), Math.sin(a + el)));
      this.curl(s, lerp(0.28, 0.85, r));
    }

    const k = this.drink ? Math.min(1, (this.dk = (this.dk ?? 0) + dt * 2)) : ((this.dk = 0), 1); // no lag while walking: feet must stay where they were put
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
