// One run, one "ok": worlds build from several seeds, each deterministic, and each world's parts hold
// their contracts whatever the layout (layout.ts) made of it.
import {
  BLOCK,
  buildDrift,
  buildWater,
  buildWells,
  buildWorld,
  CROWN,
  caveAt,
  DRIFT,
  HALF,
  HOUSE,
  HOUSES,
  heightAt,
  iceAt,
  KINDS,
  Land,
  LOOT,
  LOOT_KINDS,
  layout,
  lootKind,
  NREG,
  POLE,
  PROP,
  prevailing,
  RiverIndex,
  RoadIndex,
  RS,
  SEED,
  Shelter,
  SIZE,
  sampleRoads,
  seedOf,
  traceRiver,
  WATER_Y,
  WELL,
  wellAt,
} from "./src";

const assert = (c: unknown, m: string) => {
  if (!c) throw new Error(`check failed: ${m}`);
};

/** The seeds checked: the default and a few worlds' links, as the game makes them. */
const SEEDS = [SEED, seedOf("Kp3xQ9mVtL2wZr8a"), seedOf("b7NcY1eJqH4sWd0u"), seedOf("T5gRz2LmXv9kPa6f")];

// the same seed lays out the same district; another lays out another
const [once, again] = [layout(SEED), layout(SEED)].map((l) => JSON.stringify(l));
assert(once === again, "deterministic layout");
assert(
  JSON.stringify(layout(SEEDS[1])) !== JSON.stringify(layout(SEEDS[2])),
  "seeds make different districts",
);

for (const seed of SEEDS) check(seed);
console.log("ok");

function check(seed: number) {
  console.log(`\nseed        ${seed}`);
  const w = buildWorld(seed, (s, ms) => console.log(`${s.padEnd(11)} ${ms.toFixed(0).padStart(6)} ms`));
  const { height } = w.ground;
  const L = w.layout,
    KEEP = L.keep,
    HOLLOW = L.hollow;
  console.log(
    `layout      ${L.regions.map((r) => `${r.name} (${r.x.toFixed(0)}, ${r.z.toFixed(0)})`).join(", ")}; the Column (${L.column.x.toFixed(0)}, ${L.column.z.toFixed(0)})`,
  );

  let lo = Infinity,
    hi = -Infinity;
  for (const h of height) {
    assert(Number.isFinite(h), "finite heights");
    lo = Math.min(lo, h);
    hi = Math.max(hi, h);
  }
  console.log(`height      ${lo.toFixed(1)} .. ${hi.toFixed(1)} m`);

  // same seed, same land
  const a = new Land(seed),
    b = new Land(seed),
    t = new Float32Array(NREG);
  for (let i = 0; i < 200; i++) {
    const x = Math.sin(i * 12.9) * HALF,
      z = Math.cos(i * 78.2) * HALF;
    assert(a.rawHeight(x, z, t) === b.rawHeight(x, z, t), "deterministic heights");
  }

  // the places: the Column north of the crossroads, the ostrog on its plateau, a marsh with water, the
  // mine open inside and solid round it, its mouth open
  assert(L.column.z < L.centre[1] - 600, "the Column stands to the north");
  assert(heightAt(height, KEEP.x, KEEP.z) > KEEP.top - 8, "keep stands on its plateau");
  const mire = L.regions[1];
  let wet = 0;
  for (let j = -100; j < 100; j++)
    for (let i = -100; i < 100; i++) if (heightAt(height, mire.x + i, mire.z + j) < WATER_Y) wet++;
  assert(wet > 2000, `the mire has water (${wet})`);
  assert(w.spawn[1] > WATER_Y + 1, "spawn is dry");
  const [mx, mz] = L.cave.mouth;
  const ox = HOLLOW.x - (mx - HOLLOW.x) * 0.36,
    oz = HOLLOW.z - (mz - HOLLOW.z) * 0.36;
  assert(
    caveAt(w.field, L.cave.chambers[0][0], HOLLOW.floor + 6, L.cave.chambers[0][2]) > 0,
    "the big chamber is open",
  );
  assert(caveAt(w.field, ox, HOLLOW.floor + 40, oz) < 0, "the mountain is solid");
  assert(caveAt(w.field, mx, HOLLOW.floor + 4, mz) > 0, "the cave mouth is open");
  const [ax, az] = L.cave.aid;
  assert(
    caveAt(w.field, ax, heightAt(height, ax, az) + 1.2, az) > 0.5,
    "the first-aid cabinet stands in the open",
  );

  // surface nets winding: faces point the way the field's gradient does (out of the rock)
  const { positions: P, normals: N, indices: I } = w.cave;
  let agree = 0;
  for (let k = 0; k < I.length; k += 3) {
    const [i0, i1, i2] = [I[k] * 3, I[k + 1] * 3, I[k + 2] * 3];
    const ux = P[i1] - P[i0],
      uy = P[i1 + 1] - P[i0 + 1],
      uz = P[i1 + 2] - P[i0 + 2];
    const vx = P[i2] - P[i0],
      vy = P[i2 + 1] - P[i0 + 1],
      vz = P[i2 + 2] - P[i0 + 2];
    const fx = uy * vz - uz * vy,
      fy = uz * vx - ux * vz,
      fz = ux * vy - uy * vx;
    if (
      fx * (N[i0] + N[i1] + N[i2]) +
        fy * (N[i0 + 1] + N[i1 + 1] + N[i2 + 1]) +
        fz * (N[i0 + 2] + N[i1 + 2] + N[i2 + 2]) >
      0
    )
      agree++;
  }
  const ratio = agree / (I.length / 3);
  console.log(
    `cave        ${P.length / 3} vertices, ${I.length / 3} triangles, winding ${(ratio * 100).toFixed(1)}%`,
  );
  assert(ratio > 0.97, "cave faces wind outward");

  console.log(`ruins       ${w.ruins.length / BLOCK} blocks, ${L.ruins.length} old sites`);
  for (const k of KINDS) console.log(`${k.padEnd(11)} ${w.props[k].length / 5}`);
  assert((w.props.oak.length + w.props.pine.length) / 5 > 3000, "a forest");
  assert(
    w.props.shroom.length > 0 && w.props.grave.length > 0 && w.props.reed.length > 0,
    "every kind placed",
  );
  assert(SIZE === 2048, "size");
  // what lies about: plenty of it, each on dry land, and of the kind the seed says
  const nl = w.loot.length / LOOT;
  console.log(`loot        ${nl} things lying about`);
  assert(nl >= 30, `things to pick up (${nl})`);
  for (let i = 0; i < w.loot.length; i += LOOT) {
    assert(w.loot[i + 1] > WATER_Y + 0.5, "loot lies on dry land");
    assert(LOOT_KINDS[w.loot[i + 3]] === lootKind(seed, i / LOOT).kind, "loot is the kind the seed says");
  }

  // the village: houses standing back from the road, no tree inside a plot, nobody walled in at spawn
  const V = w.village;
  console.log(
    `village     ${V.houses.length / HOUSE} houses, ${V.poles.length / POLE} poles, ${V.props.length / PROP} props`,
  );
  assert(V.houses.length / HOUSE >= 10, "a village");
  const r0 = w.roads[0];
  for (let i = 0; i < V.houses.length; i += HOUSE) {
    let d = Infinity;
    for (let j = 0; j < r0.length; j += 3)
      d = Math.min(d, Math.hypot(V.houses[i] - r0[j], V.houses[i + 2] - r0[j + 1]));
    assert(d > 9, `house ${i / HOUSE} stands back from the road (${d.toFixed(1)} m)`);
  }
  for (const k of ["oak", "pine", "dead", "rock"] as const) {
    const p = w.props[k];
    for (let i = 0; i < p.length; i += 5)
      for (let c = 0; c < V.clear.length; c += 3)
        assert(
          Math.hypot(p[i] - V.clear[c], p[i + 2] - V.clear[c + 1]) >= V.clear[c + 2],
          `no ${k} inside a plot`,
        );
  }
  const S = w.solid;
  const inBlock = (x: number, z: number, o: number, pad = 0) => {
    const c = Math.cos(-S[o + 6]),
      s = Math.sin(-S[o + 6]);
    const dx = x - S[o],
      dz = z - S[o + 2];
    return Math.abs(dx * c - dz * s) < S[o + 3] / 2 + pad && Math.abs(dx * s + dz * c) < S[o + 5] / 2 + pad;
  };
  for (let o = 0; o < S.length; o += BLOCK)
    assert(!inBlock(w.spawn[0], w.spawn[2], o), "spawn is clear of walls");
  // the fire: a ring of room to stand round it (the villagers do), clear of every wall but its own stones
  {
    const [fx, , fz] = V.fire;
    let stand = 0;
    for (let a = 0; a < 12; a++) {
      const x = fx + Math.cos(a * 0.5236) * 2.3,
        z = fz + Math.sin(a * 0.5236) * 2.3;
      let free = true;
      for (let o = 0; o < S.length; o += BLOCK) if (inBlock(x, z, o, 0.3)) free = false;
      if (free) stand++;
    }
    assert(stand >= 9, `room to stand round the fire (${stand}/12)`);
  }

  // the drifts: the same every build, bare under the roofs, banked where the wind meets a house and
  // scoured behind it; and a body in a house's lee is out of the wind
  const D = w.drift;
  const again = buildDrift(height, w.solid, V.houses, w.props.pine, seed);
  assert(
    again.every((v, i) => v === D[i]),
    "deterministic drifts",
  );
  const [wx, wz] = prevailing(seed);
  const depth = (x: number, z: number) => D[Math.round(z + HALF) * SIZE + Math.round(x + HALF)] / DRIFT;
  const shelter = new Shelter(w),
    sh = new Float32Array(2);
  let banked = 0,
    scoured = 0,
    lee = 0;
  const nh = V.houses.length / HOUSE;
  for (let i = 0; i < V.houses.length; i += HOUSE) {
    const H = HOUSES[V.houses[i + 4]];
    const x = V.houses[i] + Math.sin(V.houses[i + 3]) * H.oz,
      z = V.houses[i + 2] + Math.cos(V.houses[i + 3]) * H.oz,
      r = Math.hypot(H.w, H.d) / 2 + 1.5;
    assert(depth(x, z) === 0, "no snow under a roof");
    if (depth(x - wx * r, z - wz * r) > 1.05) banked++;
    if (depth(x + wx * r, z + wz * r) < 0.5) scoured++;
    const gx = x + wx * r,
      gz = z + wz * r;
    if (shelter.at(gx, heightAt(height, gx, gz), gz, wx, wz, 0.5, sh)[1] > 0.5) lee++;
  }
  console.log(`drifts      ${banked}/${nh} banked, ${scoured}/${nh} scoured, ${lee}/${nh} in the lee`);
  assert(
    banked > nh * 0.6 && scoured > nh * 0.6 && lee > nh * 0.6,
    "the wind shapes the snow round the houses",
  );

  // the tree wells: the same every build; every big spruce that has one stands in a pit at its trunk
  // with a level rim beyond, under a crown whose snow is thin, a body down in it out of the wind and
  // the fall; no two pits touch, and the open snow between the spruces is as deep as ever
  const { wells: Wl, grid: Wg } = w.wells;
  const twice = buildWells(w.props.pine, seed);
  assert(
    twice.wells.every((v, i) => v === Wl[i]) && twice.grid.every((v, i) => v === Wg[i]),
    "deterministic wells",
  );
  const nw = Wl.length / WELL;
  assert(nw > 200, `tree wells (${nw})`);
  let pits = 0,
    thin = 0,
    calm = 0;
  for (let i = 0; i < Wl.length; i += WELL) {
    const x = Wl[i],
      z = Wl[i + 1],
      rim = Wl[i + 3];
    assert(Wl[i + 2] >= 0.5 && Wl[i + 2] <= 1.3, "a well is half a metre to a metre deep");
    if (Math.abs(wellAt(Wl, Wg, x + 0.2, z) - Wl[i + 2]) < 1e-6 && wellAt(Wl, Wg, x + rim + 0.3, z) === 0)
      pits++;
    // under the crown, a step out from the trunk, less snow than the drift's own
    if (depth(x + (wx + wz) * 1.2, z + (wz - wx) * 1.2) < 0.8) thin++;
    if (
      shelter.at(x + 0.6, heightAt(height, x + 0.6, z) - wellAt(Wl, Wg, x + 0.6, z), z, wx, wz, 0.5, sh)[1] >
      0.5
    )
      calm++;
    for (let j = i + WELL; j < Wl.length; j += WELL)
      assert(Math.hypot(Wl[j] - x, Wl[j + 1] - z) > rim + Wl[j + 3] + 2.9, "tree wells keep apart");
  }
  let open = 0,
    far = 0;
  for (let k = 0; k < 4000; k++) {
    const x = Math.sin(k * 3.17) * (HALF - 60),
      z = Math.cos(k * 7.31) * (HALF - 60);
    let near = false;
    const P = w.props.pine;
    for (let i = 0; i < P.length && !near; i += 5)
      if (Math.hypot(P[i] - x, P[i + 2] - z) < CROWN * P[i + 4] + 2) near = true;
    if (near) continue;
    open++;
    if (wellAt(Wl, Wg, x, z) === 0) far++;
  }
  console.log(
    `wells       ${nw} pits, ${pits} at their trunks, ${thin} thin underneath, ${calm} out of the wind`,
  );
  assert(pits === nw && thin > nw * 0.9 && calm > nw * 0.9, "a big spruce stands in a tree well");
  assert(far === open, "no pit out in the open snow");

  // the river: the same every build; its level only falls, from the spring to the marsh's own; a fall
  // with an open plunge pool, a ford shallow and open enough to wade; its banks hold it (no spill past
  // the water's edge); frozen pools that bear a body, ice thin enough to break, and nothing growing
  // in it
  const R = w.river,
    RP = R.pts;
  const land = new Land(seed);
  const r2 = traceRiver(land, new RoadIndex(sampleRoads(land)));
  assert(
    r2.pts.every((v, i) => v === RP[i]),
    "deterministic river",
  );
  const rivers = new RiverIndex(R);
  const water2 = buildWater(height, R, rivers, land.noise, seed);
  assert(
    water2.ice.every((v, i) => v === w.water.ice[i]),
    "deterministic ice",
  );
  let rises = 0;
  for (let i = 1; i < R.n; i++) if (RP[i * RS + 2] > RP[(i - 1) * RS + 2] + 1e-5) rises++;
  assert(rises === 0, `the river's level never rises downstream (${rises})`);
  assert(Math.abs(RP[(R.n - 1) * RS + 2] - WATER_Y) < 1e-4, "the river runs into the marsh");
  assert(R.falls > 0 && R.drop >= 4.5, `a fall (${R.drop.toFixed(1)} m)`);
  const centre = (i: number) => [RP[i * RS], RP[i * RS + 1]];
  const [px, pz] = centre(R.falls + 4);
  assert(iceAt(w.water.ice, px, pz) === 0, "the plunge pool is open");
  assert(R.ford > 0, "a ford");
  const [fx, fz] = centre(R.ford);
  assert(
    iceAt(w.water.ice, fx, fz) === 0 && RP[R.ford * RS + 2] - heightAt(height, fx, fz) < 0.7,
    "the ford is open and shallow enough to wade",
  );
  let spill = 0,
    checked = 0,
    bears = 0,
    breaks = 0;
  for (let i = 2; i < R.n - 2; i++) {
    const o = i * RS,
      surf = RP[o + 2];
    if (surf <= WATER_Y + 0.05 || Math.abs(i - R.falls) < 3) continue;
    const a = (i - 1) * RS,
      b = (i + 1) * RS;
    const tx = RP[b] - RP[a],
      tz = RP[b + 1] - RP[a + 1],
      tl = Math.hypot(tx, tz);
    for (const side of [1, -1]) {
      const lat = side * (RP[o + 3] + 1.2);
      const x = RP[o] - (tz / tl) * lat,
        z = RP[o + 1] + (tx / tl) * lat;
      checked++;
      if (heightAt(height, x, z) < surf - 0.02) spill++;
      const t = iceAt(w.water.ice, RP[o] - (tz / tl) * lat * 0.7, RP[o + 1] + (tx / tl) * lat * 0.7);
      if (t > 0.1) bears++;
      if (t > 0 && t < 0.045) breaks++;
    }
  }
  console.log(
    `river       ${R.n * 2} m, fall ${R.drop.toFixed(1)} m, ${spill}/${checked} spills, ${bears} bear, ${breaks} break`,
  );
  assert(spill <= checked * 0.01, "the banks hold the river");
  // (a fifth of the banks at least: how much of a river freezes is how slow its land lets it run)
  assert(bears > checked * 0.2 && breaks > 0, "ice that bears a body, and ice that doesn't");
  for (const k of ["oak", "pine", "dead"] as const) {
    const p = w.props[k],
      q = new Float32Array(3);
    for (let i = 0; i < p.length; i += 5) {
      rivers.near(p[i], p[i + 2], q);
      assert(q[0] === Infinity || q[0] > RP[Math.floor(q[1]) * RS + 3], `no ${k} in the river`);
    }
  }
}
