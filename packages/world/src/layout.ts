// The district's layout for a seed: where the five places lie round the crossroads, where the Column
// stands, the roads out to each, the river's spring and ford, the older ruins and stone circles, and
// the mine's tunnels turned to face the road in. The lore holds every time and the map is new every
// time:
//
// - the Column is always to the north, beyond the range, and Kolkhoz Zarya lies under it;
// - the river always comes down from the range by the Column, past the ostrog where the ostrog's road
//   fords it, into Gniloye (river.ts finds its own way between those points over the land);
// - Chernolesye, where Zarechye is and everyone wakes, lies on the far side from the Column;
// - the mine is cut into the mountain on the other flank from the ostrog, its mouth to the crossroads.
//
// Which flank is which, how far each place lies and how big it is, which way the Column leans, every
// bend of every road and where the ruins stand are the seed's. Pure numbers, no heights: the land is
// shaped from this (terrain.ts).
import { rng } from "./noise";

export type RegionId = "gloamwood" | "mire" | "keep" | "hollow" | "highlands";
/** `ru`: the name as it's lettered on the signs there. The ids are the code's, from before the flash. */
export type Region = { id: RegionId; name: string; ru: string; x: number; z: number; r: number };

/** The five places, in the order the moods are (gfx/mood.ts), each with its size before the seed's. */
const PLACES = [
  { id: "gloamwood", name: "Chernolesye", ru: "Чернолесье", r: 430 },
  { id: "mire", name: "Pântano Gniloye", ru: "Гнилое болото", r: 340 },
  { id: "keep", name: "O Velho Ostrog", ru: "Старый острог", r: 260 },
  { id: "hollow", name: "Mina nº 9", ru: "Шахта № 9", r: 270 },
  { id: "highlands", name: "Kolkhoz Zarya", ru: "Колхоз «Заря»", r: 500 },
] as const;

/** The ostrog's plateau (its radius) and how high it stands; the mine's floor, mountain and peak. */
const KEEP_SIZE = { plateau: 132, top: 62 };
const HOLLOW_SIZE = { floor: 22, radius: 175, peak: 118 };

// The mine's caves, laid out once with the mouth to the south-south-east of the mountain's centre
// (x, z from the centre, y above the floor); each seed turns them so the mouth faces the crossroads.
const TUNNELS = [
  [42, 6, 194, 8, 32, 7, 144, 9, 10, 9, 88, 10, -2, 12, 32, 12],
  [-30, 10, -2, 9, -70, 9, -22, 8, -115, 8, -30, 7, -160, 6, -35, 7],
];
/** x, y, z, and the half sizes across x, up and across z */
const CHAMBERS = [
  [-4, 14, 4, 48, 30, 44],
  [-78, 10, -28, 22, 16, 20],
];
/** where light comes down into the chambers: x, z, radius */
const CHIMNEYS = [
  [-4, 4, 6],
  [8, 20, 3.5],
  [-18, -8, 4],
  [-78, -28, 3],
];
const MOUTH = [42, 190],
  ROAD_IN = [40, 180],
  // (on the first tunnel's centre line, near the big chamber, where its floor is flat)
  AID = [2.4, 54];

export type Layout = {
  regions: Region[];
  /** the crossroads every road leaves from */
  centre: [number, number];
  keep: { x: number; z: number; plateau: number; top: number };
  hollow: { x: number; z: number; floor: number; radius: number; peak: number };
  column: { x: number; z: number };
  /**
   * Control points (x, z pairs) of the roads, sampled as Catmull-Rom curves: 0 through Zarechye to
   * the crossroads, 1 to the marsh, 2 to the ostrog (through the ford), 3 north toward the Column,
   * 4 to the mine's mouth.
   */
  roads: number[][];
  /** where the river rises, and where it crosses the ostrog's road */
  spring: [number, number];
  ford: [number, number];
  /** older ruins out in the land: x, z, radius */
  ruins: [number, number, number][];
  /** stone circles in the fields: x, z, radius, stones */
  stones: [number, number, number, number][];
  cave: {
    /** tunnel centre lines: x, y above the floor, z, radius, repeated */
    tunnels: number[][];
    /** x, y above the floor, z, half sizes */
    chambers: number[][];
    /** x, z, radius */
    chimneys: number[][];
    /** just inside the mouth; where the road in ends; the miners' first-aid cabinet */
    mouth: [number, number];
    road: [number, number];
    aid: [number, number];
  };
};

const RAD = Math.PI / 180;
/** A compass bearing (0 north, clockwise to the east) as a unit (x, z); north is -z. */
const toward = (a: number): [number, number] => [Math.sin(a), -Math.cos(a)];

/** The seed's layout: the same seed, the same district, on every peer. */
export function layout(seed: number): Layout {
  const r = rng(seed ^ 0x2a7f19c3);
  const U = (a: number, b: number) => a + (b - a) * r();
  // which flank the ostrog and the marsh lie on (the mine and the wood take the other)
  const m = r() < 0.5 ? 1 : -1;
  const north = m * U(-22, 22) * RAD;

  // the places round the crossroads, drawn again until they sit apart and inside the range
  let centre: [number, number] = [0, 0],
    regions: Region[] = [];
  for (let attempt = 0; attempt < 200; attempt++) {
    centre = [U(-50, 50), U(-40, 60)];
    // bearing, distance from the crossroads
    const where: Record<RegionId, [number, number]> = {
      highlands: [north + U(-12, 12) * RAD, U(380, 460)],
      keep: [m * U(45, 78) * RAD, U(400, 470)],
      mire: [m * U(118, 150) * RAD, U(430, 510)],
      gloamwood: [m * U(200, 240) * RAD, U(300, 370)],
      hollow: [m * U(292, 322) * RAD, U(460, 530)],
    };
    regions = PLACES.map((p) => {
      const [a, d] = where[p.id];
      const [dx, dz] = toward(a);
      return { ...p, x: centre[0] + dx * d, z: centre[1] + dz * d, r: p.r * U(0.9, 1.1) };
    });
    const fits =
      regions.every((g) => Math.max(Math.abs(g.x), Math.abs(g.z)) < (g.id === "highlands" ? 640 : 600)) &&
      regions.every((g, i) =>
        regions.every((o, j) => j <= i || Math.hypot(g.x - o.x, g.z - o.z) > 0.78 * Math.max(g.r, o.r) + 10),
      );
    if (fits) break;
  }
  const at = (id: RegionId) => regions.find((g) => g.id === id) as Region;
  const keepR = at("keep"),
    hollowR = at("hollow"),
    mire = at("mire"),
    wood = at("gloamwood");
  const keep = { x: keepR.x, z: keepR.z, ...KEEP_SIZE };
  const hollow = { x: hollowR.x, z: hollowR.z, ...HOLLOW_SIZE };
  const [cdx, cdz] = toward(north);
  const column = { x: cdx * U(790, 820), z: cdz * U(790, 820) };

  // a road from a to b through `k` points between, each pushed off the straight line by up to `amp`
  const road = (a: [number, number], b: [number, number], k: number, amp: number) => {
    const out = [a[0], a[1]];
    const dx = b[0] - a[0],
      dz = b[1] - a[1],
      l = Math.hypot(dx, dz) || 1;
    for (let i = 1; i <= k; i++) {
      const t = i / (k + 1),
        off = U(-amp, amp);
      out.push(a[0] + dx * t - (dz / l) * off, a[1] + dz * t + (dx / l) * off);
    }
    out.push(b[0], b[1]);
    return out;
  };
  const out = (g: { x: number; z: number }, d: number): [number, number] => {
    const dx = g.x - centre[0],
      dz = g.z - centre[1],
      l = Math.hypot(dx, dz) || 1;
    return [g.x + (dx / l) * d, g.z + (dz / l) * d];
  };

  // the mine: its caves turned so the mouth faces the crossroads
  const turn = Math.atan2(centre[1] - hollow.z, centre[0] - hollow.x) - Math.atan2(MOUTH[1], MOUTH[0]);
  const c = Math.cos(turn),
    s = Math.sin(turn);
  const place = (x: number, z: number): [number, number] => [
    hollow.x + x * c - z * s,
    hollow.z + x * s + z * c,
  ];
  const tunnels = TUNNELS.map((t) => {
    const o: number[] = [];
    for (let i = 0; i < t.length; i += 4) {
      const [x, z] = place(t[i], t[i + 2]);
      o.push(x, t[i + 1], z, t[i + 3]);
    }
    return o;
  });
  const chambers = CHAMBERS.map(([x, y, z, ...size]) => {
    const [px, pz] = place(x, z);
    return [px, y, pz, ...size];
  });
  const chimneys = CHIMNEYS.map(([x, z, rad]) => [...place(x, z), rad]);
  const mouth = place(MOUTH[0], MOUTH[1]),
    roadIn = place(ROAD_IN[0], ROAD_IN[1]);

  // the roads, and the ford on the ostrog's road a little past halfway
  const gate = out(keep, -48);
  const ft = U(0.5, 0.6);
  const ford: [number, number] = [
    centre[0] + (gate[0] - centre[0]) * ft,
    centre[1] + (gate[1] - centre[1]) * ft,
  ];
  {
    const dx = gate[0] - centre[0],
      dz = gate[1] - centre[1],
      l = Math.hypot(dx, dz),
      off = U(-25, 25);
    ford[0] -= (dz / l) * off;
    ford[1] += (dx / l) * off;
  }
  const end3: [number, number] = [cdx * 700, cdz * 700];
  const roads = [
    road(out(wood, 95), centre, 3, 30),
    road(centre, [mire.x, mire.z], 2, 35),
    [...road(centre, ford, 1, 20), ...road(ford, gate, 1, 12).slice(2), keep.x, keep.z],
    road(centre, end3, 3, 35),
    road(centre, roadIn, 2, 25),
  ];
  const [sdx, sdz] = toward(north + m * U(8, 18) * RAD);
  const sr = U(860, 885);
  const spring: [number, number] = [sdx * sr, sdz * sr];

  // the older ruins and the stone circles: in their places, clear of the roads, the ostrog, the
  // mine's mountain, the village and each other
  const nearRoad = (x: number, z: number) => {
    let d = Infinity;
    for (const p of roads)
      for (let i = 0; i + 3 < p.length; i += 2) {
        const ax = p[i],
          az = p[i + 1],
          bx = p[i + 2],
          bz = p[i + 3];
        const vx = bx - ax,
          vz = bz - az;
        const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz || 1)));
        d = Math.min(d, Math.hypot(x - ax - vx * t, z - az - vz * t));
      }
    return d;
  };
  const taken: [number, number, number][] = [];
  /** a site `lo`..`hi` of the way out from a place's centre (or, `nearMine`, metres out from its foot) */
  const site = (g: Region, lo: number, hi: number, rad: number, nearMine = false) => {
    for (let k = 0; k < 60; k++) {
      const a = U(0, Math.PI * 2),
        d = nearMine ? hollow.radius + U(lo, hi) : U(lo, hi) * g.r;
      const x = g.x + Math.cos(a) * d,
        z = g.z + Math.sin(a) * d;
      const mine = Math.hypot(x - hollow.x, z - hollow.z);
      if (
        Math.max(Math.abs(x), Math.abs(z)) < 860 &&
        nearRoad(x, z) > 40 + rad &&
        Math.hypot(x - keep.x, z - keep.z) > keep.plateau + 70 &&
        mine > hollow.radius + 30 &&
        (!nearMine || mine < hollow.radius + 140) &&
        Math.hypot(x - spring[0], z - spring[1]) > 120 &&
        taken.every(([tx, tz, tr]) => Math.hypot(x - tx, z - tz) > tr + rad + 120)
      ) {
        const s: [number, number, number] = [x, z, rad];
        taken.push(s);
        return s;
      }
    }
    return null;
  };
  const ruins = [
    site(wood, 0.3, 0.75, 22),
    site(wood, 0.3, 0.75, 18),
    site(mire, 0.6, 0.9, 18),
    site(at("highlands"), 0.2, 0.6, 24),
    site(at("highlands"), 0.2, 0.6, 20),
    site(at("highlands"), 0.3, 0.7, 18),
    site(hollowR, 40, 120, 18, true),
  ].filter((s): s is [number, number, number] => s !== null);
  const stones = [site(at("highlands"), 0.1, 0.5, 15), site(at("highlands"), 0.2, 0.6, 9)]
    .filter((s): s is [number, number, number] => s !== null)
    .map(([x, z, rad]): [number, number, number, number] => [x, z, rad, rad > 12 ? 11 : 7]);

  return {
    regions,
    centre,
    keep,
    hollow,
    column,
    roads,
    spring,
    ford,
    ruins,
    stones,
    cave: { tunnels, chambers, chimneys, mouth, road: roadIn, aid: place(AID[0], AID[1]) },
  };
}

/** A world's seed from its link's secret (or any text): the same text, the same district. */
export function seedOf(text: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return h >>> 0;
}
