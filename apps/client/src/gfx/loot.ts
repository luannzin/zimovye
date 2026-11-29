// What lies about, drawn (world: loot.ts): a small thing on the snow for each, shaped and coloured by
// its kind (a bundle of notes, a carton of cartridges, a tin, a matchbox, a folded letter, a
// photograph), and every few seconds a glint off it, so a thing to pick up catches the eye from a few
// metres off (GTA's pickups). Taken ones are hidden.
import { DRIFT, HALF, heightAt, LOOT, LOOT_KINDS, SIZE, type World, wellAt } from "@zimovye/world";
import { float, instanceIndex, pow, sin, time, vec3 } from "three/tsl";
import * as THREE from "three/webgpu";

/** each kind's size (w, h, d, metres) and colour */
const LOOK: Record<string, [number, number, number, number]> = {
  rubles: [0.16, 0.03, 0.08, 0x6f8f5a],
  cartridges: [0.14, 0.07, 0.09, 0x8a6a3a],
  item_tin: [0.09, 0.11, 0.09, 0x9aa1a6],
  item_matches: [0.07, 0.025, 0.05, 0xb8452f],
  letter: [0.2, 0.006, 0.12, 0xe8e2d0],
  photo: [0.13, 0.005, 0.09, 0xd8d4cc],
};

export function makeLoot(world: World) {
  const L = world.loot,
    n = L.length / LOOT;
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.65 });
  // a glint now and then, each its own beat
  mat.emissiveNode = vec3(1, 0.92, 0.75).mul(
    pow(
      sin(time.mul(1.7).add(float(instanceIndex).mul(2.39)))
        .mul(0.5)
        .add(0.5),
      float(14),
    ).mul(0.9),
  );
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, Math.max(1, n));
  mesh.frustumCulled = false;
  const m = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    p = new THREE.Vector3(),
    s = new THREE.Vector3(),
    c = new THREE.Color(),
    up = new THREE.Vector3(0, 1, 0);
  // the snow's surface as it's drawn and stood on (gfx/terrain.ts `lift`, player.ts `surface`): the
  // ground, raised where a drift banks up, down in a tree well
  const D = world.drift,
    W = world.wells;
  const top = (x: number, z: number) => {
    const bank = Math.max(0, D[Math.round(z + HALF) * SIZE + Math.round(x + HALF)] / DRIFT - 1) * 0.7;
    return heightAt(world.ground.height, x, z) + bank - wellAt(W.wells, W.grid, x, z);
  };
  const slope = new THREE.Vector3(),
    tilt = new THREE.Quaternion();
  const place = (i: number, shown: boolean) => {
    const o = i * LOOT,
      [w, h, d] = LOOK[LOOT_KINDS[L[o + 3]]];
    const x = L[o],
      z = L[o + 2];
    // lying on it, tilted to its slope, settled a little into it
    slope.set(top(x - 0.3, z) - top(x + 0.3, z), 0.6, top(x, z - 0.3) - top(x, z + 0.3)).normalize();
    p.set(x, top(x, z) + h / 2 - 0.015, z);
    q.setFromUnitVectors(up, slope).multiply(tilt.setFromAxisAngle(up, (i * 2.39) % (Math.PI * 2)));
    s.set(w, h, d).multiplyScalar(shown ? 1 : 0);
    mesh.setMatrixAt(i, m.compose(p, q, s));
  };
  for (let i = 0; i < n; i++) {
    place(i, true);
    mesh.setColorAt(i, c.setHex(LOOK[LOOT_KINDS[L[i * LOOT + 3]]][3]));
  }
  return {
    mesh,
    /** Shows the ones still lying there (`there(i)`), hides the rest. */
    show(there: (i: number) => boolean) {
      for (let i = 0; i < n; i++) place(i, there(i));
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
