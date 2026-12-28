// Short hair as a stack of thin shells: 'fur' is the scalp, 'furtip' the same
// mesh at full hair length; each layer keeps only the strands that are longer.
import * as THREE from 'three';
export function growHair(root, layers = 12) {
  let base, tip; root.traverse((o) => { if (o.name === 'fur') base = o; if (o.name === 'furtip') tip = o; });
  if (!base || !tip) return;
  tip.visible = base.visible = false;
  const a = base.geometry.attributes.position, b = tip.geometry.attributes.position;
  for (let i = 0; i < layers; i++) {
    const k = i / (layers - 1), g = base.geometry.clone(), p = g.attributes.position;
    for (let j = 0; j < p.count; j++) p.setXYZ(j, a.getX(j) + (b.getX(j) - a.getX(j)) * k, a.getY(j) + (b.getY(j) - a.getY(j)) * k, a.getZ(j) + (b.getZ(j) - a.getZ(j)) * k);
    const m = base.material.clone(); m.alphaTest = 0.08 + k * 0.8; m.transparent = false; m.color.setScalar(0.45 + 0.75 * k); m.side = THREE.FrontSide;
    const s = base.isSkinnedMesh ? new THREE.SkinnedMesh(g, m) : new THREE.Mesh(g, m);
    s.name = 'hair'; s.position.copy(base.position); s.quaternion.copy(base.quaternion); s.scale.copy(base.scale); s.frustumCulled = false;
    base.parent.add(s); if (base.isSkinnedMesh) s.bind(base.skeleton, base.bindMatrix);
  }
}
