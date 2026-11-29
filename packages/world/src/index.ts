// The world as data: everything a peer needs to draw it and walk in it, built from one seed.
// The two heavy parts (ground rows, cave slices) are independent, so the client splits them across
// workers and calls finishWorld() on the pieces; buildWorld() does it all in one thread.

import { CAVE_DIM, caveField, joinField, surfaceNets } from "./cave";
import { erode } from "./erosion";
import { placeLoot } from "./loot";
import { hash2, smooth } from "./noise";
import { buildWater, RiverIndex, riverCarve, riverField, traceRiver } from "./river";
import { buildRuins } from "./ruins";
import { scatter } from "./scatter";
import {
  type Ground,
  groundNormals,
  groundRows,
  heightAt,
  joinGround,
  Land,
  NREG,
  RoadIndex,
  SIZE,
  sampleRoads,
} from "./terrain";
import { buildVillage, fireSpot } from "./village";
import { buildDrift, buildWells } from "./wind";

export * from "./cave";
export * from "./erosion";
export * from "./layout";
export * from "./loot";
export * from "./noise";
export * from "./river";
export * from "./ruins";
export * from "./scatter";
export * from "./terrain";
export * from "./village";
export * from "./wind";

/** The seed the checks and the tools build by default; a world's own is its link's (layout.ts `seedOf`). */
export const SEED = 20261127;

/** Splits n items into `parts` contiguous ranges. */
export function ranges(n: number, parts: number) {
  const out: [number, number][] = [];
  for (let i = 0; i < parts; i++) out.push([Math.floor((n * i) / parts), Math.floor((n * (i + 1)) / parts)]);
  return out;
}

export type Job = { kind: "ground"; from: number; to: number } | { kind: "cave"; from: number; to: number };

/** Every job of a build, sized so `workers` workers finish together. */
export function jobs(workers: number): Job[] {
  // the cave field costs about as much per slice as 4 ground rows' worth of 2048
  return [
    ...ranges(SIZE, workers).map(([from, to]) => ({ kind: "ground" as const, from, to })),
    ...ranges(CAVE_DIM[2], workers).map(([from, to]) => ({ kind: "cave" as const, from, to })),
  ];
}

/**
 * A first look at the land for the loading screen, a tenth of a second's work: `n` x `n` heights over
 * the whole square (before the roads, the rain and the river), and where the village's fire is.
 */
export function survey(seed: number, n: number) {
  const land = new Land(seed),
    w = new Float32Array(NREG),
    height = new Float32Array(n * n);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++)
      height[j * n + i] = land.rawHeight((i / (n - 1) - 0.5) * SIZE, (j / (n - 1) - 0.5) * SIZE, w);
  return { n, height, fire: fireSpot(sampleRoads(land)[0]), column: land.layout.column };
}
export type Survey = ReturnType<typeof survey>;

export function runJob(seed: number, job: Job): Ground | Float32Array {
  const land = new Land(seed);
  if (job.kind === "cave") return caveField(land.noise, land.layout, job.from, job.to);
  const roads = new RoadIndex(sampleRoads(land));
  const river = traceRiver(land, roads);
  return groundRows(land, roads, job.from, job.to, riverCarve(river, new RiverIndex(river), land.noise));
}

export function finishWorld(
  seed: number,
  groundParts: Ground[],
  fieldParts: Float32Array[],
  log: (s: string) => void = () => {},
) {
  const land = new Land(seed);
  const L = land.layout,
    KEEP = L.keep,
    HOLLOW = L.hollow;
  const roads = sampleRoads(land);
  const index = new RoadIndex(roads);
  const river = traceRiver(land, index);
  const rivers = new RiverIndex(river);
  const ground = joinGround(groundParts);
  const field = joinField(fieldParts, L);
  log("Rain on the hills…");
  // roads, the keep's plateau, the Hollow's floor and the river's bed and banks keep their shape;
  // the rest takes the rain
  const rd = new Float32Array(2),
    rq = new Float32Array(3);
  const wear = erode(ground, seed, (x, z) => {
    index.near(x, z, rd);
    rivers.near(x, z, rq);
    const bank = rq[0] < Infinity ? smooth(4, 22, rq[0] - riverField(river, rq[1], 3)) : 1;
    return (
      smooth(5, 16, rd[0]) *
      bank *
      smooth(KEEP.plateau - 22, KEEP.plateau - 6, Math.hypot(x - KEEP.x, z - KEEP.z)) *
      smooth(HOLLOW.radius - 10, HOLLOW.radius + 30, Math.hypot(x - HOLLOW.x, z - HOLLOW.z))
    );
  });
  groundNormals(ground);
  log("Freezing the water…");
  const water = buildWater(ground.height, river, rivers, land.noise, seed);
  log("Hollowing the mountain…");
  const cave = surfaceNets(field);
  log("Raising the ostrog…");
  const { blocks: ruins, towers } = buildRuins(ground.height, land.noise, seed, L);
  log("Building Zarechye…");
  const village = buildVillage(ground.height, roads[0], seed);
  log("Growing the woods…");
  const props = scatter(ground, index, field, land.noise, seed, L, village.clear, (x, z, out) => {
    rivers.near(x, z, rq);
    if (rq[0] === Infinity) {
      out[0] = Infinity;
      return;
    }
    out[0] = rq[0] - riverField(river, rq[1], 3);
    out[1] = riverField(river, rq[1], 6);
  });
  // the boulders in the rapids, among the rocks: half sunk in the bed, their tops out of the water
  {
    const B = river.boulders,
      rocks = Array.from(props.rock);
    for (let b = 0; b < B.length; b += 4) {
      const s = B[b + 2] / 1.05;
      rocks.push(
        B[b],
        heightAt(ground.height, B[b], B[b + 1]) - 0.35 * s,
        B[b + 1],
        hash2(b, 61, seed) * 6.28,
        s,
      );
    }
    props.rock = new Float32Array(rocks);
  }
  const s = roads[0].pts;
  const spawn = [s[6], heightAt(ground.height, s[6], s[7]), s[7]];
  // what bodies collide with: the ruins' solid stones and the village's walls, in one block list
  const solid = new Float32Array(ruins.length + village.blocks.length);
  solid.set(ruins);
  solid.set(village.blocks, ruins.length);
  log("Drifting the snow…");
  // how deep the snow lies, a byte a metre (wind.ts): banked on the walls the wind meets, bare behind,
  // thin under the spruces; and the pits round the big ones' trunks
  const drift = buildDrift(ground.height, solid, village.houses, props.pine, seed);
  const wells = buildWells(props.pine, seed);
  // what lies about to be picked up, out of the river
  const loot = placeLoot(ground.height, L, seed, solid, village.clear, (x, z) => {
    rivers.near(x, z, rq);
    return rq[0] < Infinity && rq[0] < riverField(river, rq[1], 3) + 3;
  });
  return {
    seed,
    /** where everything lies (layout.ts) */
    layout: L,
    ground,
    wear,
    roads: roads.map((r) => r.pts),
    field,
    cave,
    ruins,
    towers,
    village,
    solid,
    props,
    drift,
    wells,
    spawn,
    river,
    water,
    /** what lies about to be picked up (loot.ts `LOOT`) */
    loot,
  };
}

export function buildWorld(seed = SEED, log: (stage: string, ms: number) => void = () => {}) {
  let t = performance.now();
  const lap = (s: string) => {
    const n = performance.now();
    log(s, n - t);
    t = n;
  };
  const g = runJob(seed, { kind: "ground", from: 0, to: SIZE }) as Ground;
  lap("ground");
  const f = runJob(seed, { kind: "cave", from: 0, to: CAVE_DIM[2] }) as Float32Array;
  lap("cave field");
  const w = finishWorld(seed, [g], [f]);
  lap("finish");
  return w;
}

export type World = ReturnType<typeof finishWorld>;
