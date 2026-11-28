// The snow on the spruces' boughs, bough by bough, for the spruces round you. Brushing a bough as you
// pass, or a hard gust, lets its snow go: it tumbles off in lumps and a curtain of powder, knocks the
// snow off the boughs under it (a cascade down that side of the tree), and the bough springs up bare,
// bounces, and stays bare until the snowfall lays it back. What falls on you is snow on your coat
// (body.ts). The spruce shaders read it all from one small texture (flora.ts): a row a spruce, a texel
// a bough holding how loaded it is and when it last let go.
import type { World } from "@zimovye/world";
import { uniform } from "three/tsl";
import * as THREE from "three/webgpu";
import type { Models } from "./models";
import { model } from "./models";
import type { Puffs } from "./puffs";

/** Texels a row: the most boughs a spruce has (tools/blender/trees.py: NB, ids as (id + 1.5) / 256). */
export const BOUGHS = 256;
/** Spruces that keep their own snow at once: the nearest, within REACH. */
export const ROWS = 64;
const REACH = 45;
/** Variants of the spruce (trees.py), placed by instance index as flora.ts places them. */
const VARIANTS = 3;

type Layout = {
  n: number;
  /** per bough: its foot at the trunk, its middle and its tip (x, y, z each, the tree's frame) */
  pts: Float32Array;
  /** per bough: half the spray's width, metres */
  half: Float32Array;
  /** per bough: the boughs its snow falls onto, nearest first */
  under: number[][];
};

/** The boughs of one spruce, read off its snow (each ridge carries its bough's id and how far out it lies). */
function layout(g: THREE.BufferGeometry): Layout {
  const pos = g.attributes.position,
    sway = g.attributes.sway,
    extra = g.attributes.extra;
  const lo = new Float32Array(BOUGHS).fill(9),
    hi = new Float32Array(BOUGHS).fill(-1),
    mid = new Float32Array(BOUGHS).fill(9);
  const pts = new Float32Array(BOUGHS * 9);
  let n = 0;
  for (let i = 0; i < pos.count; i++) {
    const b = Math.floor(extra.getX(i) * BOUGHS - 1);
    if (b < 0) continue;
    n = Math.max(n, b + 1);
    const s = sway.getX(i);
    const put = (slot: number) => pts.set([pos.getX(i), pos.getY(i), pos.getZ(i)], b * 9 + slot * 3);
    if (s < lo[b]) {
      lo[b] = s;
      put(0);
    }
    if (Math.abs(s - 0.5) < mid[b]) {
      mid[b] = Math.abs(s - 0.5);
      put(1);
    }
    if (s > hi[b]) {
      hi[b] = s;
      put(2);
    }
  }
  const half = new Float32Array(n),
    under: number[][] = [];
  const ang = (b: number) => Math.atan2(pts[b * 9 + 8], pts[b * 9 + 6]);
  const reach = (b: number) => Math.hypot(pts[b * 9 + 6], pts[b * 9 + 8]);
  for (let a = 0; a < n; a++) {
    half[a] = (0.3 + 0.32 * reach(a)) / 2;
    const list: number[] = [];
    for (let b = 0; b < n; b++) {
      if (pts[b * 9 + 1] > pts[a * 9 + 1] - 0.15) continue;
      let da = Math.abs(ang(a) - ang(b));
      if (da > Math.PI) da = Math.PI * 2 - da;
      if (da < 0.55 && reach(b) > reach(a) * 0.5) list.push(b);
    }
    list.sort((x, y) => pts[y * 9 + 1] - pts[x * 9 + 1]);
    under.push(list.slice(0, 5));
  }
  return { n, pts, half, under };
}

export function makeBoughs(world: World, models: Models, puffs: Puffs) {
  const pine = world.props.pine,
    count = pine.length / 5;
  const kinds = Array.from({ length: VARIANTS }, (_, v) => layout(model(models, `spruce${v}_snow_lod0`)));
  const data = new Float32Array(BOUGHS * ROWS * 4);
  const tex = new THREE.DataTexture(data, BOUGHS, ROWS, THREE.RGBAFormat, THREE.FloatType);
  tex.magFilter = tex.minFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  /** the boughs' clock, seconds: when each let go is stamped with it */
  const now = uniform(0);
  /** each spruce's row, or -1 */
  const rowOf = new Int16Array(count).fill(-1);
  const tree = new Int32Array(ROWS).fill(-1);
  // drops waiting their turn (a cascade): row, bough, when
  const Q = 512,
    qRow = new Int16Array(Q),
    qB = new Int16Array(Q),
    qT = new Float32Array(Q).fill(Infinity);
  let clock = 0,
    scanT = 0,
    dirtyT = 0,
    dirty = false,
    fell = 0;
  const me = { x: 0, y: -1e4, z: 0 };

  /** How loaded bough `b` of the spruce in `row` is. */
  const load = (row: number, b: number) => data[(row * BOUGHS + b) * 4];

  /** Gives the nearest spruces rows (the farthest one's row is taken back when it's needed). */
  function scan(x: number, z: number) {
    const R2 = REACH * REACH;
    for (let i = 0; i < count; i++) {
      if (rowOf[i] >= 0) continue;
      const dx = pine[i * 5] - x,
        dz = pine[i * 5 + 2] - z;
      if (dx * dx + dz * dz > R2) continue;
      // a free row, else the farthest spruce's beyond the reach
      let row = -1,
        far = R2;
      for (let r = 0; r < ROWS; r++) {
        const t = tree[r];
        if (t < 0) {
          row = r;
          break;
        }
        const d2 = (pine[t * 5] - x) ** 2 + (pine[t * 5 + 2] - z) ** 2;
        if (d2 > far) {
          far = d2;
          row = r;
        }
      }
      if (row < 0) return;
      if (tree[row] >= 0) rowOf[tree[row]] = -1;
      tree[row] = i;
      rowOf[i] = row;
      // every bough as the snow left it (a few inner ones, sheltered, hold less)
      for (let b = 0; b < BOUGHS; b++) {
        const o = (row * BOUGHS + b) * 4;
        data[o] = ((i * 31 + b * 17) % 23) / 23 < 0.06 ? 0.35 : 1;
        data[o + 1] = -100;
      }
      dirty = true;
    }
  }

  /** Bough `b` of point (lx, ly, lz) in the tree's frame: position and transform helpers. */
  const W = new THREE.Vector3(),
    A = new THREE.Vector3(),
    B = new THREE.Vector3();
  function toWorld(i: number, L: Layout, b: number, slot: number, out: THREE.Vector3) {
    const o = b * 9 + slot * 3,
      s = pine[i * 5 + 4],
      yaw = pine[i * 5 + 3],
      c = Math.cos(yaw),
      sn = Math.sin(yaw);
    const lx = L.pts[o] * s,
      ly = L.pts[o + 1] * s,
      lz = L.pts[o + 2] * s;
    return out.set(c * lx + sn * lz + pine[i * 5], ly + pine[i * 5 + 1], -sn * lx + c * lz + pine[i * 5 + 2]);
  }

  /** Lets bough `b` of the spruce in `row` go: puffs, a cascade below, and the snow that lands on you. */
  function drop(row: number, b: number) {
    const i = tree[row];
    if (i < 0) return;
    const o = (row * BOUGHS + b) * 4,
      was = data[o];
    if (was < 0.15) return;
    data[o] = 0;
    data[o + 1] = clock;
    dirty = true;
    const L = kinds[i % VARIANTS];
    toWorld(i, L, b, 0, A);
    toWorld(i, L, b, 2, B);
    puffs.shed(A.x, A.y, A.z, B.x - A.x, B.y - A.y, B.z - A.z, was);
    // on whoever stands under it: under any stretch of it, above the shoulders
    toWorld(i, L, b, 1, W);
    const s = pine[i * 5 + 4];
    for (let k = 0; k <= 6; k++) {
      const t = k / 6,
        P0 = t < 0.5 ? A : W,
        P1 = t < 0.5 ? W : B,
        u = t < 0.5 ? t * 2 : t * 2 - 1;
      const px = P0.x + (P1.x - P0.x) * u,
        py = P0.y + (P1.y - P0.y) * u,
        pz = P0.z + (P1.z - P0.z) * u;
      if (py > me.y + 1.2 && Math.hypot(px - me.x, pz - me.z) < L.half[b] * s + 0.3) {
        fell += was * 0.08;
        break;
      }
    }
    // what it knocks off below, as the snow reaches them
    for (const u of L.under[b]) {
      if (load(row, u) < 0.2 || Math.random() > 0.7 * was) continue;
      const fall = Math.max(0.05, (L.pts[b * 9 + 1] - L.pts[u * 9 + 1]) * s);
      queue(row, u, clock + Math.sqrt((2 * fall) / 9.8) + Math.random() * 0.05);
    }
  }

  function queue(row: number, b: number, t: number) {
    for (let k = 0; k < Q; k++)
      if (qT[k] === Infinity) {
        qRow[k] = row;
        qB[k] = b;
        qT[k] = t;
        return;
      }
  }

  /** A body at feet (x, y, z) moving `speed` m/s: the boughs it pushes through let their snow go. */
  function brush(x: number, y: number, z: number, speed: number) {
    if (speed < 0.25) return;
    for (let row = 0; row < ROWS; row++) {
      const i = tree[row];
      if (i < 0) continue;
      const s = pine[i * 5 + 4],
        dx = x - pine[i * 5],
        dz = z - pine[i * 5 + 2];
      const L = kinds[i % VARIANTS];
      if (dx * dx + dz * dz > (3.8 * s + 0.6) ** 2) continue;
      // into the tree's frame
      const yaw = pine[i * 5 + 3],
        c = Math.cos(yaw),
        sn = Math.sin(yaw);
      const lx = (c * dx - sn * dz) / s,
        lz = (sn * dx + c * dz) / s,
        ly0 = (y - pine[i * 5 + 1]) / s,
        ly1 = ly0 + 1.75 / s,
        r = 0.38 / s;
      for (let b = 0; b < L.n; b++) {
        const P = L.pts,
          o = b * 9;
        if (P[o + 7] > ly1 + 0.3 && P[o + 1] > ly1) continue;
        if (load(row, b) < 0.15) continue;
        // along the bough at six points: within the body's reach and between its feet and its head
        for (let k = 0; k <= 5; k++) {
          const t = k / 5,
            seg = t < 0.5 ? 0 : 1,
            u = t < 0.5 ? t * 2 : t * 2 - 1;
          const px = P[o + seg * 3] + (P[o + seg * 3 + 3] - P[o + seg * 3]) * u,
            py = P[o + seg * 3 + 1] + (P[o + seg * 3 + 4] - P[o + seg * 3 + 1]) * u,
            pz = P[o + seg * 3 + 2] + (P[o + seg * 3 + 5] - P[o + seg * 3 + 2]) * u;
          if (py < ly0 - 0.1 || py > ly1 + 0.15) continue;
          // (the sprays reach past the bough's own half-width: they're turned off it and hang off its flanks)
          if (Math.hypot(px - lx, pz - lz) < r + L.half[b] * (0.8 + 0.5 * t)) {
            drop(row, b);
            break;
          }
        }
      }
    }
  }

  return {
    tex,
    now,
    rowOf,
    brush,
    /**
     * A step of the boughs' lives: rows for the spruces near you (x, y, z feet), the snowfall laying
     * snow back on bare boughs (`snowfall` 0..1), gusts (`gust` the wind's strength at a point,
     * `speed` its pace) shaking it off, the cascades. Returns how much snow fell on you.
     */
    update(
      dt: number,
      x: number,
      y: number,
      z: number,
      speed: number,
      snowfall: number,
      gust: (x: number, z: number) => number,
      wind: number,
    ) {
      clock += dt;
      now.value = clock;
      me.x = x;
      me.y = y;
      me.z = z;
      fell = 0;
      scanT -= dt;
      if (scanT <= 0) {
        scanT = 0.5;
        scan(x, z);
      }
      for (let k = 0; k < Q; k++)
        if (qT[k] <= clock) {
          qT[k] = Infinity;
          drop(qRow[k], qB[k]);
        }
      brush(x, y, z, speed);
      const grow = snowfall * dt * (1 / 75);
      for (let row = 0; row < ROWS; row++) {
        const i = tree[row];
        if (i < 0) continue;
        if (grow > 0)
          for (let b = 0; b < BOUGHS; b++) {
            const o = (row * BOUGHS + b) * 4;
            if (data[o] < 1) data[o] = Math.min(1, data[o] + grow);
          }
        // a hard gust shakes a bough loose now and then, the high ones first
        const g = gust(pine[i * 5], pine[i * 5 + 2]) * (wind / 7);
        if (g > 1.4 && Math.random() < (g - 1.4) * 0.35 * dt) {
          const L = kinds[i % VARIANTS];
          const b = Math.floor(L.n * (1 - Math.random() ** 2));
          drop(row, Math.min(L.n - 1, b));
        }
      }
      dirtyT -= dt;
      if (dirty || (grow > 0 && dirtyT <= 0)) {
        tex.needsUpdate = true;
        dirty = false;
        dirtyT = 0.25;
      }
      return fell;
    },
  };
}

export type Boughs = ReturnType<typeof makeBoughs>;
