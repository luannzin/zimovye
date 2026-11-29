// The Studyonaya (Студёная, "the ice-cold one"): a river from a spring under the northern range,
// the way the Column stands, down through the kolkhoz fields, along the foot of the ostrog's cliff,
// over a fall into the gorge it has cut, through the ford where the road to the ostrog crosses it,
// and out into Gniloye. Its water level only ever falls, so it is read off the land it runs
// through; where the land drops it falls in rapids, where it levels off it pools.
//
// Fast water never freezes and slow water freezes first, so how fast it runs decides its ice: the
// pools are frozen bank to bank, the runs keep an open lead down the current's line (hugging the
// outside of each bend), the rapids, the fall's plunge pool and the ford stay open. Ice is thick by
// the banks and thin at the edge of the open water. The marsh is frozen too, but for leads over its
// deep holes and the seeps where gas rots up from the peat and keeps the ice thin. All of it is
// the world's (as the drifts are): what holds a body and what doesn't is the same for every peer.

import { clamp, hash2, lerp, type Noise, smooth } from "./noise";
import { catmull, groundAt, HALF, type Land, NREG, type RoadIndex, SIZE, WATER_Y } from "./terrain";

/** The course, as control points (x, z), from the spring to the marsh. */
const RIVER_COURSE = [
  240, -880, 228, -770, 200, -660, 206, -548, 184, -446, 198, -352, 206, -272, 188, -192, 170, -112, 194, -32,
  236, 46, 274, 104, 300, 156, 322, 214,
];

/** Floats per sample: x, z, water level, half width, depth at the deepest, speed (m/s), ice cover
 * (0 open, 1 frozen bank to bank), the bend (-1..1: where the current's line runs, toward the
 * outside of the bend; positive is to the left looking downstream). */
export const RS = 8;
/** Metres between samples. */
export const RIVER_STEP = 2;
/** How far either side of its water's edge the river shapes the land (its banks), metres at most. */
const BANK_REACH = 34;

export type River = {
  pts: Float32Array;
  n: number;
  /** the sample the fall drops from, and how far it falls */
  falls: number;
  drop: number;
  /** the sample where the road to the ostrog fords it */
  ford: number;
  /** boulders on its bed in the rapids: x, z, radius, height above the bed */
  boulders: Float32Array;
};

/** Evenly spaced points (x, z pairs) along a polyline of x, z, (ignored) triples or pairs. */
function resample(src: ArrayLike<number>, stride: number, step: number) {
  const m = src.length / stride;
  const out: number[] = [src[0], src[1]];
  let carry = 0;
  for (let i = 1; i < m; i++) {
    const ax = src[(i - 1) * stride],
      az = src[(i - 1) * stride + 1],
      bx = src[i * stride],
      bz = src[i * stride + 1];
    const len = Math.hypot(bx - ax, bz - az);
    let t = step - carry;
    while (t <= len) {
      out.push(ax + ((bx - ax) * t) / len, az + ((bz - az) * t) / len);
      t += step;
    }
    carry = len - (t - step);
  }
  return out;
}

/**
 * The river's course and profile for the seed: where it runs, how high its water stands, how wide,
 * deep and fast it is and how much of it is frozen, a sample every RIVER_STEP metres. A pure
 * function of the land (before the river) and the roads.
 */
export function traceRiver(land: Land, roads: RoadIndex): River {
  const noise = land.noise;
  // the course, then a meander laid across it (none at the ends, where it meets the spring and the
  // marsh), then evenly spaced again
  const c0 = resample(catmull(RIVER_COURSE), 3, RIVER_STEP);
  const m0 = c0.length / 2,
    L0 = (m0 - 1) * RIVER_STEP;
  const bent: number[] = [];
  for (let i = 0; i < m0; i++) {
    const a = Math.max(0, i - 1),
      b = Math.min(m0 - 1, i + 1);
    const tx = c0[b * 2] - c0[a * 2],
      tz = c0[b * 2 + 1] - c0[a * 2 + 1],
      tl = Math.hypot(tx, tz) || 1;
    const s = i * RIVER_STEP;
    const off = 15 * smooth(0, 80, s) * smooth(L0, L0 - 80, s) * noise.fbm(s / 150 + 31.7, 4.2, 3);
    bent.push(c0[i * 2] - (tz / tl) * off, c0[i * 2 + 1] + (tx / tl) * off);
  }
  const c = resample(bent, 2, RIVER_STEP);
  let n = c.length / 2;

  const w = new Float32Array(NREG),
    rd = new Float32Array(2);
  const tan = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 2),
      b = Math.min(n - 1, i + 2);
    const tx = c[b * 2] - c[a * 2],
      tz = c[b * 2 + 1] - c[a * 2 + 1],
      tl = Math.hypot(tx, tz) || 1;
    tan[i * 2] = tx / tl;
    tan[i * 2 + 1] = tz / tl;
  }
  const L = (n - 1) * RIVER_STEP;
  // half widths: a brook at the spring, a river by the marsh
  const hw = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const u = (i * RIVER_STEP) / L;
    hw[i] = lerp(2.0, 7.0, u ** 0.8) * (1 + 0.22 * noise.fbm((i * RIVER_STEP) / 90 + 5, 1.3, 2));
  }
  // the land under each section: its lowest point across the water and a step onto either bank
  const g = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = c[i * 2],
      z = c[i * 2 + 1],
      nx = -tan[i * 2 + 1],
      nz = tan[i * 2];
    const r = hw[i] + 2.5;
    g[i] = Math.min(
      groundAt(land, roads, x, z, w, rd),
      groundAt(land, roads, x + nx * r, z + nz * r, w, rd),
      groundAt(land, roads, x - nx * r, z - nz * r, w, rd),
    );
  }
  // where the course meets the marsh's water it ends (a few metres into it)
  let end = n - 1;
  for (let i = Math.floor(n * 0.6); i < n; i++)
    if (g[i] < WATER_Y - 0.4) {
      end = Math.min(n - 1, i + 6);
      break;
    }
  n = end + 1;

  // the water level: under the land of each section, never rising downstream; eased, and held there
  const FREE = 0.4;
  const surf = new Float32Array(n);
  const fall = () => {
    surf[0] = Math.min(surf[0], g[0] - FREE);
    for (let i = 1; i < n; i++) surf[i] = Math.min(surf[i], surf[i - 1] - 0.003, g[i] - FREE);
  };
  for (let i = 0; i < n; i++) surf[i] = g[i] - FREE;
  fall();
  const tmp = new Float32Array(n);
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < n; i++) {
      let s = 0,
        k = 0;
      for (let j = Math.max(0, i - 8); j <= Math.min(n - 1, i + 8); j++) {
        s += surf[j];
        k++;
      }
      tmp[i] = s / k;
    }
    for (let i = 0; i < n; i++) surf[i] = tmp[i];
    fall();
  }

  // the fall: where the river drops furthest over 60 m below the mountains, most of the drop is
  // gathered into one step, and below it the water runs in the gorge it has cut back into the land
  // (a fall walks upstream as it wears its lip away; the gorge is what it leaves behind)
  const W = 30;
  let falls = -1,
    best = 0;
  for (let i = Math.floor(n * 0.2); i < n - W - 10; i++) {
    const d = surf[i] - surf[i + W];
    if (d > best) {
      best = d;
      falls = i;
    }
  }
  const drop = clamp(best * 0.7, 4.5, 12);
  if (falls >= 0) {
    // held level to the lip, then dropped, then easing back to the river's own level downstream
    const lip = surf[falls];
    for (let i = falls + 1; i < n; i++)
      surf[i] = Math.min(surf[i], lip - drop - 0.006 * (i - falls) * RIVER_STEP);
    fall();
  }
  // into the marsh: the level eases down onto the marsh's own
  for (let i = 0; i < n; i++) surf[i] = Math.max(surf[i], WATER_Y);
  for (let i = n - 1; i > 0 && surf[i - 1] < surf[i]; i--) surf[i - 1] = surf[i];

  // the ford: where the road to the ostrog crosses
  let ford = -1,
    fordD = Infinity;
  for (let i = 0; i < n; i++) {
    roads.near(c[i * 2], c[i * 2 + 1], rd);
    if (rd[0] < fordD) {
      fordD = rd[0];
      ford = i;
    }
  }
  if (fordD > 6) ford = -1;

  const pts = new Float32Array(n * RS);
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 6),
      b = Math.min(n - 1, i + 6);
    const slope = Math.max(0, (surf[a] - surf[b]) / ((b - a) * RIVER_STEP));
    // pools where it levels off, a riffle at the ford (shallow and wide, to wade), a deep plunge pool
    // under the fall
    const fordK = ford >= 0 ? smooth(14, 4, Math.abs(i - ford)) : 0;
    const plunge = falls >= 0 && i > falls ? smooth(14, 2, i - falls) : 0;
    const pool = smooth(0.012, 0.002, slope);
    let depth = lerp(0.45, 1.6, pool) * lerp(0.7, 1.15, (i * RIVER_STEP) / L);
    depth = lerp(depth, 0.42, fordK);
    depth = lerp(depth, 2.6, plunge);
    const width = hw[i] * (1 + 0.35 * fordK + 0.5 * plunge);
    // Manning, near enough: faster down a steeper bed and in deeper water
    let speed = clamp(14 * Math.sqrt(slope) * (depth / 1.2) ** 0.66, 0.15, 3.2);
    speed = Math.max(speed, 1.3 * fordK, 2.4 * plunge);
    if (falls >= 0 && i <= falls && i > falls - 6) speed = Math.max(speed, 2.2);
    // the bend: which way the course turns here, so the current's line keeps to the outside
    const bx = tan[b * 2] - tan[a * 2],
      bz = tan[b * 2 + 1] - tan[a * 2 + 1];
    const turn = tan[i * 2] * bz - tan[i * 2 + 1] * bx;
    const o = i * RS;
    pts[o] = c[i * 2];
    pts[o + 1] = c[i * 2 + 1];
    pts[o + 2] = surf[i];
    pts[o + 3] = width;
    pts[o + 4] = depth;
    pts[o + 5] = speed;
    pts[o + 6] = smooth(0.95, 0.3, speed);
    pts[o + 7] = clamp(-turn * 6, -1, 1);
  }

  // boulders in the rapids: a stone every few metres where it runs fast, never in the ford or the pools
  const bl: number[] = [];
  for (let i = 4; i < n - 4; i += 3) {
    const o = i * RS;
    const fast = smooth(0.9, 1.8, pts[o + 5]) * (ford >= 0 ? smooth(10, 16, Math.abs(i - ford)) : 1);
    if (hash2(i, 41, land.seed) > fast * 0.55) continue;
    const across = (hash2(i, 43, land.seed) * 2 - 1) * pts[o + 3] * 0.8;
    const nx = -tan[i * 2 + 1],
      nz = tan[i * 2];
    const r = 0.45 + 0.9 * hash2(i, 47, land.seed) ** 2;
    bl.push(pts[o] + nx * across, pts[o + 1] + nz * across, r, r * (0.6 + 0.5 * hash2(i, 53, land.seed)));
  }
  return { pts, n, falls, drop: falls >= 0 ? drop : 0, ford, boulders: new Float32Array(bl) };
}

/** A sample's field `k` at fractional sample `f`, between the two samples around it. */
export function riverField(r: { pts: Float32Array; n: number }, f: number, k: number) {
  const i = Math.max(0, Math.min(r.n - 2, Math.floor(f))),
    t = clamp(f - i, 0, 1);
  return r.pts[i * RS + k] + (r.pts[(i + 1) * RS + k] - r.pts[i * RS + k]) * t;
}

/** The river's direction downstream at fractional sample `f`, a unit (x, z), into `out`. */
export function riverTangent(r: { pts: Float32Array; n: number }, f: number, out: Float32Array | number[]) {
  const i = Math.floor(f),
    a = Math.max(0, i - 1) * RS,
    b = Math.min(r.n - 1, i + 2) * RS;
  const tx = r.pts[b] - r.pts[a],
    tz = r.pts[b + 1] - r.pts[a + 1],
    l = Math.hypot(tx, tz) || 1;
  out[0] = tx / l;
  out[1] = tz / l;
  return out;
}

/** Nearest point on the river, bucketed so the whole map can ask (as RoadIndex). */
export class RiverIndex {
  private cells = new Map<number, number[]>();
  constructor(readonly river: { pts: Float32Array; n: number }) {
    const C = 32,
      P = river.pts;
    for (let i = 0; i < river.n - 1; i++) {
      const ax = P[i * RS],
        az = P[i * RS + 1],
        bx = P[(i + 1) * RS],
        bz = P[(i + 1) * RS + 1];
      const reach = Math.max(P[i * RS + 3], P[(i + 1) * RS + 3]) + BANK_REACH;
      const x0 = Math.floor((Math.min(ax, bx) - reach) / C),
        x1 = Math.floor((Math.max(ax, bx) + reach) / C);
      const z0 = Math.floor((Math.min(az, bz) - reach) / C),
        z1 = Math.floor((Math.max(az, bz) + reach) / C);
      for (let cz = z0; cz <= z1; cz++)
        for (let cx = x0; cx <= x1; cx++) {
          const key = cx * 65536 + cz;
          const l = this.cells.get(key);
          if (l) l.push(i);
          else this.cells.set(key, [i]);
        }
    }
  }

  /**
   * Writes into `out`: [distance from the river's line (Infinity past its banks' reach), the
   * fractional sample, which side (+1 left looking downstream, -1 right)].
   */
  near(x: number, z: number, out: Float32Array) {
    out[0] = Infinity;
    out[1] = 0;
    out[2] = 1;
    const l = this.cells.get(Math.floor(x / 32) * 65536 + Math.floor(z / 32));
    if (!l) return out;
    const P = this.river.pts;
    for (let k = 0; k < l.length; k++) {
      const i = l[k],
        ax = P[i * RS],
        az = P[i * RS + 1],
        dx = P[(i + 1) * RS] - ax,
        dz = P[(i + 1) * RS + 1] - az;
      const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
      const px = x - ax - dx * t,
        pz = z - az - dz * t;
      const d = Math.hypot(px, pz);
      if (d < out[0]) {
        out[0] = d;
        out[1] = i + t;
        out[2] = dx * pz - dz * px > 0 ? 1 : -1;
      }
    }
    // the ends: nothing past the spring or the mouth
    if (out[1] <= 0 || out[1] >= this.river.n - 1) {
      const e = out[1] <= 0 ? 0 : this.river.n - 1;
      if (Math.hypot(x - P[e * RS], z - P[e * RS + 1]) > P[e * RS + 3]) out[0] = Infinity;
    }
    return out;
  }
}

/**
 * The river's cut into the land: `carve(x, z, h)` gives the ground at (x, z) once the river has
 * worn its bed there (h the land before it). The bed is a trough under the water, stones on it;
 * the banks climb from the water's edge at a slope that varies along the river (a gorge below the
 * fall, gentle where it pools), and the land above them is left as it was.
 */
export function riverCarve(river: River, index: RiverIndex, noise: Noise) {
  const q = new Float32Array(3);
  const B = river.boulders;
  // the boulders, bucketed (8 m cells)
  const rocks = new Map<number, number[]>();
  for (let b = 0; b < B.length; b += 4) {
    const key = Math.floor(B[b] / 8) * 65536 + Math.floor(B[b + 1] / 8);
    const l = rocks.get(key);
    if (l) l.push(b);
    else rocks.set(key, [b]);
  }
  return (x: number, z: number, h: number) => {
    index.near(x, z, q);
    if (q[0] === Infinity) return h;
    const f = q[1],
      d = q[0];
    const surf = riverField(river, f, 2),
      hw = riverField(river, f, 3),
      depth = riverField(river, f, 4);
    const s = f * RIVER_STEP;
    // the banks: steep in the gorge below the fall and wherever the land stands high over the water
    const gorge =
      river.falls >= 0 ? smooth(river.falls + 160, river.falls + 2, f) * (f > river.falls ? 1 : 0) : 0;
    const slope = lerp(0.55, 1.1, 0.5 + 0.5 * noise.fbm(s / 70 + 9.1, 2.7, 2)) + 1.6 * gorge;
    const wob = 0.35 * noise.n2(x / 4.1, z / 4.1);
    const edge = hw + wob;
    let p: number;
    if (d < edge) {
      const u = d / Math.max(edge, 0.5);
      // stones on the bed, a hand to a forearm high
      const stones = 0.12 * (0.5 + 0.5 * noise.n2(x / 0.9, z / 0.9)) * (1 - u);
      p = surf - depth * (1 - u * u) ** 0.75 + stones;
    } else p = surf + 0.04 + (d - edge) * slope;
    // a boulder rises off the bed where one lies
    const l = rocks.get(Math.floor(x / 8) * 65536 + Math.floor(z / 8));
    if (l)
      for (const b of l) {
        const r = Math.hypot(x - B[b], z - B[b + 1]) / B[b + 2];
        if (r < 1) p = Math.max(p, Math.min(h, surf - depth * 0.6 + B[b + 3] * Math.sqrt(1 - r * r)));
      }
    const cut = Math.min(h, p);
    // a levee: where the land just past the water's edge lies under its level (a ford's ramp, a
    // hollow by the bank), the river has built its bank up out of it, so it never spills
    if (d >= edge && d < edge + 4 && surf > WATER_Y + 0.05)
      return cut + Math.max(0, surf + 0.1 + (d - edge) * 0.2 - cut) * smooth(edge + 4, edge + 1.5, d);
    return cut;
  };
}

/** The level map's side: 4 m a texel (the ice map is the ground's, 1 m). */
export const LEVEL = SIZE / 4;

/**
 * Where there's water and how its ice lies: `level` (LEVEL x LEVEL, 4 m a texel, metres; -1000
 * where it's dry) and `ice` (SIZE x SIZE, RG8: thickness in cm, 0 open water; gas bubbles frozen
 * in, 0..255). The ice is thickest by the banks and thins toward open water; snow drifted deep on
 * it keeps the cold off, so under a drift it is thinner.
 */
export function buildWater(
  height: Float32Array,
  river: River,
  index: RiverIndex,
  noise: Noise,
  seed: number,
) {
  const level = new Float32Array(LEVEL * LEVEL).fill(-1000);
  const ice = new Uint8Array(SIZE * SIZE * 2);
  const q = new Float32Array(3);
  // the level: the marsh's where its ground lies under it, the river's along its course
  for (let j = 0; j < LEVEL; j++)
    for (let i = 0; i < LEVEL; i++) {
      const x = i * 4 + 2 - HALF,
        z = j * 4 + 2 - HALF;
      let lv = -1000;
      let lo = Infinity;
      for (let b = 0; b < 4; b++)
        for (let a = 0; a < 4; a++) lo = Math.min(lo, height[(j * 4 + b) * SIZE + i * 4 + a]);
      if (lo < WATER_Y) lv = WATER_Y;
      index.near(x, z, q);
      if (q[0] < riverField(river, q[1], 3) + 4) lv = Math.max(lv, riverField(river, q[1], 2));
      level[j * LEVEL + i] = lv;
    }
  // gas seeps in the marsh: a few spots in each 40 m cell where the ice stays thin over the rot
  const seepAt = (x: number, z: number) => {
    let best = 0;
    const cx = Math.floor(x / 40),
      cz = Math.floor(z / 40);
    for (let b = -1; b <= 1; b++)
      for (let a = -1; a <= 1; a++) {
        const i = cx + a,
          k = cz + b;
        if (hash2(i, k, seed ^ 0x5ee9) > 0.4) continue;
        const sx = (i + 0.2 + 0.6 * hash2(i, k, seed ^ 0x51)) * 40,
          sz = (k + 0.2 + 0.6 * hash2(k, i, seed ^ 0x52)) * 40;
        const r = 3 + 5 * hash2(i, k, seed ^ 0x53);
        best = Math.max(best, smooth(r, r * 0.25, Math.hypot(x - sx, z - sz)));
      }
    return best;
  };
  for (let j = 0; j < SIZE; j++)
    for (let i = 0; i < SIZE; i++) {
      if (level[(j >> 2) * LEVEL + (i >> 2)] < -100) continue;
      const x = i - HALF,
        z = j - HALF;
      const k = j * SIZE + i;
      const ground = height[k];
      // the level here exactly: the river's own along it (the level map's 4 m would step it in the
      // rapids), else the marsh's
      index.near(x, z, q);
      const hw = q[0] < Infinity ? riverField(river, q[1], 3) : 0;
      const inRiver = q[0] < hw + 4 && riverField(river, q[1], 2) > WATER_Y + 0.01;
      const lv = inRiver ? riverField(river, q[1], 2) : ground < WATER_Y ? WATER_Y : -1000;
      const depth = lv - ground;
      if (depth <= 0) continue;
      let t = 0,
        gas = 0;
      if (inRiver) {
        // the river: frozen in from the banks, an open lead down the current's line
        const f = q[1];
        const cover = riverField(river, f, 6),
          bend = riverField(river, f, 7);
        const across = q[0] * q[2];
        const line = bend * hw * 0.45;
        const lead = hw * (1 - cover) * (0.95 + 0.45 * noise.fbm(f / 23 + 3.3, 7.1, 2));
        const base = 28 * Math.sqrt(cover) + 14;
        // (thinnest over the current's line, open there once the lead is wider than 70 cm)
        t = base * smooth(lead - 0.7, lead + 2.6, Math.abs(across - line));
        // here and there in a frozen pool, a window of thin ice over a spring
        const spring = smooth(0.5, 0.75, noise.fbm(x / 19 + 2.2, z / 19 - 6.1, 2));
        t *= 1 - 0.8 * spring * cover;
        if (t < 1) t = 0;
        // frozen to the bottom in the slow shallows (fast water stays open however shallow)
        if (depth < 0.3 && cover > 0.6) t = Math.max(t, 40);
      } else {
        // the marsh: leads over its deep holes, thinning toward them
        const leadN = 0.5 + 0.5 * noise.fbm(x / 90 + 7.7, z / 90 - 3.1, 3) + 0.2 * smooth(1.5, 3.5, depth);
        const open = smooth(0.68, 0.76, leadN);
        gas = seepAt(x, z);
        t = 34 * (1 - open) * (1 - 0.88 * gas);
        if (t < 1) t = 0;
        // frozen to the bottom in the shallows
        if (depth < 0.3) t = Math.max(t, 40);
      }
      ice[k * 2] = Math.round(clamp(t, 0, 255));
      ice[k * 2 + 1] = Math.round(255 * gas);
    }
  return { level, ice };
}

/** Ice thickness at (x, z), metres (bilinear over the 1 m map; 0 open water or no ice). */
export function iceAt(ice: Uint8Array, x: number, z: number) {
  const fx = clamp(x + HALF - 0.5, 0, SIZE - 1.001),
    fz = clamp(z + HALF - 0.5, 0, SIZE - 1.001);
  const i = fx | 0,
    j = fz | 0,
    u = fx - i,
    v = fz - j,
    k = (j * SIZE + i) * 2;
  const a = ice[k],
    b = ice[k + 2],
    c = ice[k + SIZE * 2],
    d = ice[k + SIZE * 2 + 2];
  return lerp(lerp(a, b, u), lerp(c, d, u), v) / 100;
}
