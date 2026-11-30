// What lies about, drawn (world: loot.ts): each thing as itself, the model its HUD picture is rendered
// from (tools/blender/items.py, items.glb), at its real size on the snow as it's drawn and stood on.
// Notes, letters and photographs lie flat; a tin stands, or lies rolled on its side; now and then a
// small thing is half sunk in fresh snow. The first time one is near and in view it drops the last
// half metre, bounces once and kicks up a little powder; taken, it lifts and is gone. Every few
// seconds a glint off it, so it catches the eye from a few metres off (GTA's pickups); the one in
// reach holds a soft glow instead, answering the callout over it (ui/hud.tsx `Tip`).
import { DRIFT, HALF, hash2, heightAt, LOOT, LOOT_KINDS, SIZE, type World, wellAt } from "@zimovye/world";
import { attribute, float, instanceIndex, pow, select, sin, time, uniform, vec3 } from "three/tsl";
import * as THREE from "three/webgpu";
import { type Models, model } from "./models";
import type { Puffs } from "./puffs";

/** Each kind's surface, rough and metal (the colours are the model's). */
const SURFACE: Record<string, [number, number]> = {
  rubles: [0.85, 0],
  cartridges: [0.35, 0.8],
  item_tin: [0.35, 0.6],
  item_matches: [0.75, 0],
  letter: [0.85, 0],
  photo: [0.4, 0],
};
const G = 9.8;
/** A thing first seen within SEEN metres drops from DROP metres, falling for FALL seconds. */
const SEEN = 14,
  DROP = 0.5,
  FALL = Math.sqrt((2 * DROP) / G);
/** Then it bounces HOP metres; it's settled after SETTLED seconds. Taken, it's gone in GONE. */
const HOP = 0.04,
  SETTLED = FALL + 2 * Math.sqrt((2 * HOP) / G),
  GONE = 0.22;

/** How high a thing `t` seconds into its drop is over where it lies. */
function fallen(t: number) {
  if (t < FALL) return DROP - 0.5 * G * t * t;
  const b = t - FALL;
  return Math.max(0, Math.sqrt(2 * G * HOP) * b - 0.5 * G * b * b);
}

export function makeLoot(world: World, models: Models, puffs: Puffs) {
  const L = world.loot,
    n = L.length / LOOT;
  const group = new THREE.Group();
  // one instanced mesh a kind; `slot` is a thing's place in its kind's
  const kindOf = new Uint8Array(n),
    slot = new Uint16Array(n),
    counts = LOOT_KINDS.map(() => 0);
  for (let i = 0; i < n; i++) {
    kindOf[i] = L[i * LOOT + 3];
    slot[i] = counts[kindOf[i]]++;
  }
  const kinds = LOOT_KINDS.map((kind, k) => {
    const [roughness, metalness] = SURFACE[kind];
    const mat = new THREE.MeshStandardNodeMaterial({ roughness, metalness });
    // (items.py's colours, carried in COLOR_0's channels: gfx/models.ts)
    mat.colorNode = vec3(attribute("sway", "float"), attribute("ao", "float"), attribute("extra", "float"));
    // a glint now and then, each its own beat; the one aimed at breathes a steady glow
    const aimed = uniform(-1);
    const glint = pow(
      sin(time.mul(1.7).add(float(instanceIndex).mul(2.39)).add(k))
        .mul(0.5)
        .add(0.5),
      float(14),
    ).mul(0.9);
    mat.emissiveNode = vec3(1, 0.92, 0.75).mul(
      select(float(instanceIndex).equal(aimed), sin(time.mul(2.6)).mul(0.08).add(0.3), glint),
    );
    const geo = model(models, kind);
    geo.computeBoundingBox();
    const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, counts[k]));
    mesh.frustumCulled = false;
    group.add(mesh);
    return { mesh, aimed, box: geo.boundingBox! };
  });

  // the snow's surface as it's drawn and stood on (gfx/terrain.ts `lift`, player.ts `surface`): the
  // ground, raised where a drift banks up, down in a tree well
  const D = world.drift,
    W = world.wells;
  const top = (x: number, z: number) => {
    const bank = Math.max(0, D[Math.round(z + HALF) * SIZE + Math.round(x + HALF)] / DRIFT - 1) * 0.7;
    return heightAt(world.ground.height, x, z) + bank - wellAt(W.wells, W.grid, x, z);
  };
  /** where each lies (its model's origin), how it's turned, and its middle's height */
  const base = new Float32Array(n * 3),
    turn = new Float32Array(n * 4),
    mid = new Float32Array(n);
  /** whether it's still lying there; seconds into its drop (-1: not seen yet); into going (-1: there) */
  const there = new Uint8Array(n).fill(1),
    drop = new Float32Array(n).fill(-1),
    gone = new Float32Array(n).fill(-1);
  const m = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    r = new THREE.Quaternion(),
    yaw = new THREE.Quaternion(),
    p = new THREE.Vector3(),
    s = new THREE.Vector3(),
    up = new THREE.Vector3(0, 1, 0),
    slope = new THREE.Vector3(),
    box = new THREE.Box3();
  for (let i = 0; i < n; i++) {
    const o = i * LOOT,
      x = L[o],
      z = L[o + 2],
      kind = LOOT_KINDS[kindOf[i]];
    const a = hash2(i, 91, world.seed),
      b = hash2(i, 92, world.seed);
    // a tin now and then rolled on its side; the rest as the model lies
    r.identity();
    if (kind === "item_tin" && a < 0.4) r.setFromAxisAngle(slope.set(1, 0, 0), Math.PI / 2);
    box.copy(kinds[kindOf[i]].box).applyMatrix4(m.makeRotationFromQuaternion(r));
    const h = box.max.y - box.min.y;
    // a small solid thing now and then half sunk in fresh snow; paper lies on it
    const sunk =
      (kind === "item_tin" || kind === "cartridges" || kind === "item_matches") && b < 0.25
        ? 0.45 * h
        : 0.004;
    // tilted to the slope, turned its own way
    slope.set(top(x - 0.3, z) - top(x + 0.3, z), 0.6, top(x, z - 0.3) - top(x, z + 0.3)).normalize();
    q.setFromUnitVectors(up, slope)
      .multiply(yaw.setFromAxisAngle(up, a * 37.7))
      .multiply(r);
    const ground = top(x, z) - sunk;
    base[i * 3] = x;
    base[i * 3 + 1] = ground - box.min.y;
    base[i * 3 + 2] = z;
    q.toArray(turn, i * 4);
    mid[i] = ground + h / 2;
  }

  /** Puts the `i`th thing where it is now: unseen or gone, nowhere. */
  const write = (i: number) => {
    const d = drop[i],
      g = gone[i];
    const leave = g < 0 ? 0 : g / GONE;
    p.set(
      base[i * 3],
      base[i * 3 + 1] + (d < 0 ? 0 : fallen(d)) + 0.08 * (1 - (1 - leave) ** 2),
      base[i * 3 + 2],
    );
    q.fromArray(turn, i * 4);
    // (appearing, it grows into its size over its first frames; going, it shrinks away)
    s.setScalar(d < 0 || g >= GONE ? 0 : Math.min(1, 0.6 + d * 5) * (1 - leave * leave));
    kinds[kindOf[i]].mesh.setMatrixAt(slot[i], m.compose(p, q, s));
  };
  for (let i = 0; i < n; i++) write(i);

  const view = new THREE.Matrix4(),
    frustum = new THREE.Frustum(),
    seen = new THREE.Vector3();
  return {
    group,
    /** Where the `i`th thing's middle is drawn now. */
    at(i: number, out: THREE.Vector3) {
      return out.set(base[i * 3], mid[i] + (drop[i] < 0 ? 0 : fallen(drop[i])), base[i * 3 + 2]);
    },
    /** The thing in reach (-1: none) holds its glow. */
    aim(i: number) {
      for (let k = 0; k < kinds.length; k++) kinds[k].aimed.value = i >= 0 && kindOf[i] === k ? slot[i] : -1;
    },
    /** Shows the ones still lying there (`isThere(i)`); the ones taken lift and go. */
    show(isThere: (i: number) => boolean) {
      for (let i = 0; i < n; i++) {
        const t = isThere(i) ? 1 : 0;
        if (t === there[i]) continue;
        there[i] = t;
        if (t) gone[i] = drop[i] = -1;
        else gone[i] = 0;
        write(i);
      }
      for (const k of kinds) k.mesh.instanceMatrix.needsUpdate = true;
    },
    /** Each frame: what's come into view drops in; what's dropping or going moves on. */
    update(dt: number, camera: THREE.Camera) {
      frustum.setFromProjectionMatrix(
        view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
      );
      let dirty = 0;
      for (let i = 0; i < n; i++) {
        if (drop[i] < 0) {
          if (!there[i]) continue;
          seen.set(base[i * 3], mid[i], base[i * 3 + 2]);
          if (seen.distanceToSquared(camera.position) > SEEN * SEEN || !frustum.containsPoint(seen)) continue;
          drop[i] = 0;
        } else if (drop[i] < SETTLED) {
          const was = drop[i];
          drop[i] = Math.min(SETTLED, was + dt);
          // landing: a little powder kicked up
          if (was < FALL && drop[i] >= FALL) puffs.kick(base[i * 3], mid[i], base[i * 3 + 2], 0, 0, 0.4, 0);
        } else if (gone[i] < 0 || gone[i] >= GONE) continue;
        if (gone[i] >= 0) gone[i] = Math.min(GONE, gone[i] + dt);
        write(i);
        dirty |= 1 << kindOf[i];
      }
      for (let k = 0; k < kinds.length; k++)
        if (dirty & (1 << k)) kinds[k].mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
