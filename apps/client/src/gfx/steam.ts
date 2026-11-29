// Sea smoke: open water in the hard cold is far warmer than the air over it, and it steams. Wisps
// rise off every lead, rapid and plunge pool, lean downwind and thin out a few metres up, thickest
// where the water is torn white. From far off the line of it marks open water (and the hoarfrost it
// leaves on the trees downwind: mood.ts `rime`). A few dozen emitters on the open water nearest the
// camera, each feeding a handful of soft quads that the GPU raises, grows and fades on their own
// clocks; the emitters are chosen again a couple of times a second, each keeping its slot while it
// stays in reach so nothing pops.
import { HALF, iceAt, LEVEL, RiverIndex, riverField, SIZE, type World } from "@zimovye/world";
import {
  cameraPosition,
  dot,
  float,
  hash,
  instanceIndex,
  max,
  normalize,
  positionLocal,
  positionWorld,
  pow,
  sin,
  smoothstep,
  time,
  uniform,
  uniformArray,
  uv,
  vec3,
} from "three/tsl";
import * as THREE from "three/webgpu";
import type { MoodState } from "./mood";
import { behindWorld } from "./overlay";
import type { Wind } from "./wind";

const SLOTS = 40,
  EACH = 6,
  REACH = 110,
  CELL = 32,
  NC = SIZE / CELL;

export function makeSteam(world: World, mood: MoodState, wind: Wind, effects: number) {
  // open water, a point every 3 m: x, y, z, how hard it steams (more where it's fast and torn)
  const cells = new Map<number, number[]>();
  const list: number[] = [];
  const L = world.water.level,
    H = world.ground.height,
    I = world.water.ice;
  for (let z = -HALF + 1.5; z < HALF; z += 3)
    for (let x = -HALF + 1.5; x < HALF; x += 3) {
      const i = Math.floor(x + HALF),
        j = Math.floor(z + HALF);
      const lv = L[(j >> 2) * LEVEL + (i >> 2)];
      if (lv < -100 || lv <= H[j * SIZE + i] + 0.1 || iceAt(I, x, z) > 0) continue;
      const k = list.length / 4;
      list.push(x, lv, z, 0.6);
      const key = Math.floor((z + HALF) / CELL) * NC + Math.floor((x + HALF) / CELL);
      const c = cells.get(key);
      if (c) c.push(k);
      else cells.set(key, [k]);
    }
  // the river's own: faster water steams harder, and the plunge pool most
  const rivers = new RiverIndex(world.river),
    q = new Float32Array(3);
  for (let k = 0; k < list.length / 4; k++) {
    rivers.near(list[k * 4], list[k * 4 + 2], q);
    if (q[0] < 20) list[k * 4 + 3] = 0.5 + Math.min(1, riverField(world.river, q[1], 5) / 2.4) * 0.9;
  }
  const P = new Float32Array(list);

  const data = Array.from({ length: SLOTS }, () => new THREE.Vector4(0, -1e5, 0, 0));
  const emit = uniformArray(data, "vec4");
  const right = uniform(new THREE.Vector3(1, 0, 0)),
    up = uniform(new THREE.Vector3(0, 1, 0));
  const id = float(instanceIndex);
  const slot = instanceIndex.div(EACH);
  const E = emit.element(slot) as unknown as THREE.Node<"vec4">;
  const s1 = hash(id.mul(1.37)),
    s2 = hash(id.mul(7.11).add(3.1)),
    s3 = hash(id.mul(3.77).add(9.2));
  const life = s1.mul(5).add(7);
  const t = time.div(life).add(s2).fract();
  const w = wind.u;
  // rising off the water, leaning downwind, wandering a little
  const centre = E.xyz
    .add(vec3(s3.sub(0.5).mul(2.6), 0, s2.sub(0.5).mul(2.6)))
    .add(vec3(w.dir.x, 0, w.dir.y).mul(w.speed.mul(0.45).add(0.3)).mul(t.mul(life)))
    .add(vec3(sin(t.mul(5).add(s1.mul(30))).mul(0.4), t.mul(t.oneMinus().mul(0.4).add(0.6)).mul(3.2), 0));
  const size = t.sqrt().mul(2.6).add(0.6).mul(s3.mul(0.6).add(0.7));
  const m = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: false,
    fog: true,
  });
  m.positionNode = centre.add(right.mul(positionLocal.x.mul(size))).add(up.mul(positionLocal.y.mul(size)));
  const r = uv().sub(0.5).length();
  const dist = positionWorld.sub(cameraPosition).length();
  // thicker in the cold and the still air (a gale tears it away low), thinner in the open sun
  const cold = float(1)
    .sub(mood.u.sunPower.mul(0.15))
    .clamp(0.4, 1)
    .mul(smoothstep(12, 3, w.speed).mul(0.6).add(0.4));
  m.opacityNode = smoothstep(0.5, 0.05, r)
    .pow(1.5)
    .mul(sin(t.mul(Math.PI)).pow(1.2))
    .mul(E.w)
    .mul(cold)
    .mul(smoothstep(REACH, REACH * 0.6, dist))
    .mul(smoothstep(0.5, 2.5, dist))
    .mul(behindWorld(1.2))
    .mul(0.11)
    .mul(effects > 0 ? 1 : 0.7);
  // lit as the snow is, a little warmer toward the sun (light scattered forward through it)
  const view = normalize(positionWorld.sub(cameraPosition));
  m.colorNode = mood.u.horizon
    .mul(1.9)
    .add(mood.u.sunColor.mul(mood.u.sunPower.mul(0.25)))
    .add(
      mood.u.sunColor.mul(
        pow(max(dot(view, mood.u.sunDir), 0), 6)
          .mul(mood.u.sunPower)
          .mul(0.6),
      ),
    )
    .mul(mood.u.open.mul(0.7).add(0.3));
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m);
  mesh.count = SLOTS * EACH;
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;

  // which point each slot holds (-1 none), and the candidates near the camera
  const held = new Int32Array(SLOTS).fill(-1);
  const near: number[] = [];
  const taken = new Set<number>();
  let wait = 0;
  return {
    mesh,
    update(dt: number, at: THREE.Vector3) {
      wait -= dt;
      if (wait > 0) return;
      wait = 0.4;
      near.length = 0;
      const ci = Math.floor((at.x + HALF) / CELL),
        cj = Math.floor((at.z + HALF) / CELL),
        rc = Math.ceil(REACH / CELL);
      for (let b = cj - rc; b <= cj + rc; b++)
        for (let a = ci - rc; a <= ci + rc; a++) {
          const c = cells.get(b * NC + a);
          if (!c) continue;
          for (const k of c) if (Math.hypot(P[k * 4] - at.x, P[k * 4 + 2] - at.z) < REACH) near.push(k);
        }
      // keep the slots whose point is still in reach; fill the rest from the nearest, spread out
      taken.clear();
      for (let s = 0; s < SLOTS; s++) {
        const k = held[s];
        if (k >= 0 && Math.hypot(P[k * 4] - at.x, P[k * 4 + 2] - at.z) < REACH) taken.add(k);
        else held[s] = -1;
      }
      const stride = Math.max(1, Math.floor(near.length / SLOTS));
      let n = 0;
      for (let s = 0; s < SLOTS; s++) {
        if (held[s] >= 0) continue;
        while (n < near.length && taken.has(near[n])) n += stride;
        if (n >= near.length) break;
        held[s] = near[n];
        taken.add(near[n]);
        n += stride;
      }
      for (let s = 0; s < SLOTS; s++) {
        const k = held[s];
        if (k < 0) data[s].set(0, -1e5, 0, 0);
        else data[s].set(P[k * 4], P[k * 4 + 1], P[k * 4 + 2], P[k * 4 + 3]);
      }
    },
    /** Faces the quads to the camera. */
    face(camera: THREE.Camera) {
      right.value.setFromMatrixColumn(camera.matrixWorld, 0);
      up.value.setFromMatrixColumn(camera.matrixWorld, 1);
    },
  };
}

export type Steam = ReturnType<typeof makeSteam>;
