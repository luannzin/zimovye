// The miners' first-aid cabinet down in Shaft No. 9 (docs/GAME.md, The first playable): an enamelled
// steel box on two legs, its door painted with a red cross gone dull and chipped, standing where the
// lift came down. Only the lantern finds it: there's no light down there but what you bring.
import { abs, max, normalLocal, select, step, texture, uv, vec2, vec3 } from "three/tsl";
import * as THREE from "three/webgpu";

/** At (x, y, z) on the floor, its door turned to face (tx, tz). */
export function makeCabinet(x: number, y: number, z: number, tx: number, tz: number, detail: THREE.Texture) {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  group.rotation.y = Math.atan2(tx - x, tz - z);
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.55, metalness: 0.15 });
  const q = uv();
  // the cross on the door (the box's +z face), the paint chipped through to the steel
  const cross = max(
    step(abs(q.x.sub(0.5)), 0.075).mul(step(abs(q.y.sub(0.55)), 0.24)),
    step(abs(q.y.sub(0.55)), 0.075).mul(step(abs(q.x.sub(0.5)), 0.24)),
  );
  const chip = step(0.72, texture(detail, q.mul(vec2(2.1, 2.7))).x);
  const door = normalLocal.z.greaterThan(0.9);
  const enamel = vec3(0.55, 0.56, 0.52).mul(texture(detail, q.mul(1.7)).y.mul(0.25).add(0.8));
  mat.colorNode = select(
    door.and(cross.greaterThan(0.5)),
    select(chip.greaterThan(0.5), vec3(0.12, 0.11, 0.1), vec3(0.42, 0.03, 0.03)),
    enamel,
  );
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.78, 0.3), mat);
  box.position.y = 0.39 + 0.22;
  box.castShadow = box.receiveShadow = true;
  const legs = new THREE.MeshStandardNodeMaterial({ roughness: 0.6, metalness: 0.4, color: 0x2a2826 });
  for (const sx of [-0.26, 0.26]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.24, 0.26), legs);
    leg.position.set(sx, 0.12, 0);
    group.add(leg);
  }
  group.add(box);
  return group;
}
