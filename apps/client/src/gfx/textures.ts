// Every texture is made here at load: the ground data from the world build, one tileable detail
// noise that every material samples at several scales, and a foliage atlas drawn on a canvas.
import {
  HALF,
  LEVEL,
  prevailing,
  RiverIndex,
  riverField,
  riverTangent,
  rng,
  SIZE,
  WEAR,
  WELL,
  WELL_N,
  type World,
} from "@zimovye/world";
import * as THREE from "three/webgpu";

/** Tree wells per row of the wells' data texture. */
export const WELL_ROW = 64;

export function groundTextures(w: World) {
  const height = new THREE.DataTexture(w.ground.height, SIZE, SIZE, THREE.RedFormat, THREE.FloatType);
  height.magFilter = height.minFilter = THREE.NearestFilter;
  height.needsUpdate = true;
  const rgba = (data: Uint8Array) => {
    const t = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat, THREE.UnsignedByteType);
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.needsUpdate = true;
    return t;
  };
  // where the rain ran, what it left and what it carried off (world: erosion.ts)
  const wear = new THREE.DataTexture(w.wear, WEAR, WEAR, THREE.RGBAFormat, THREE.UnsignedByteType);
  wear.magFilter = THREE.LinearFilter;
  wear.minFilter = THREE.LinearMipmapLinearFilter;
  wear.generateMipmaps = true;
  wear.needsUpdate = true;
  // how deep the snow lies against the walls and behind them (world: wind.ts), DRIFT the snow's own
  const drift = new THREE.DataTexture(w.drift, SIZE, SIZE, THREE.RedFormat, THREE.UnsignedByteType);
  drift.magFilter = THREE.LinearFilter;
  drift.minFilter = THREE.LinearFilter;
  drift.needsUpdate = true;
  // the tree wells (world: wind.ts): which well each 2 m cell lies in (index + 1), and each well's
  // centre, depth and rim, a texel apiece in rows of WELL_ROW
  const nearest = (t: THREE.DataTexture) => {
    t.magFilter = t.minFilter = THREE.NearestFilter;
    t.needsUpdate = true;
    return t;
  };
  const wellGrid = nearest(
    new THREE.DataTexture(Float32Array.from(w.wells.grid), WELL_N, WELL_N, THREE.RedFormat, THREE.FloatType),
  );
  const rows = Math.max(1, Math.ceil(w.wells.wells.length / WELL / WELL_ROW));
  const wd = new Float32Array(WELL_ROW * rows * 4);
  wd.set(w.wells.wells);
  const wells = nearest(new THREE.DataTexture(wd, WELL_ROW, rows, THREE.RGBAFormat, THREE.FloatType));
  // the water (world: river.ts): its level, 4 m a texel (half floats, so it filters everywhere;
  // -1000 where it's dry), and its ice, a metre a texel: thickness (R, 2.55 m at 1) and gas frozen
  // in (G)
  const lv = new Uint16Array(w.water.level.length);
  for (let i = 0; i < lv.length; i++) lv[i] = THREE.DataUtils.toHalfFloat(w.water.level[i]);
  const level = new THREE.DataTexture(lv, LEVEL, LEVEL, THREE.RedFormat, THREE.HalfFloatType);
  level.magFilter = level.minFilter = THREE.LinearFilter;
  level.needsUpdate = true;
  const ice = new THREE.DataTexture(w.water.ice, SIZE, SIZE, THREE.RGFormat, THREE.UnsignedByteType);
  ice.magFilter = THREE.LinearFilter;
  ice.minFilter = THREE.LinearMipmapLinearFilter;
  ice.generateMipmaps = true;
  ice.needsUpdate = true;
  // the river's current, 4 m a texel, m/s along x and z (fastest down its line, slack at the edges)
  const fl = new Uint16Array(LEVEL * LEVEL * 2);
  {
    const R = w.river,
      idx = new RiverIndex(R),
      q = new Float32Array(3),
      t = new Float32Array(2);
    for (let j = 0; j < LEVEL; j++)
      for (let i = 0; i < LEVEL; i++) {
        idx.near(i * 4 + 2 - HALF, j * 4 + 2 - HALF, q);
        if (q[0] === Infinity) continue;
        const hw = riverField(R, q[1], 3);
        if (q[0] > hw + 3) continue;
        riverTangent(R, q[1], t);
        const sp = riverField(R, q[1], 5) * Math.max(0.1, 1 - (q[0] / Math.max(hw, 0.5)) ** 2);
        fl[(j * LEVEL + i) * 2] = THREE.DataUtils.toHalfFloat(t[0] * sp);
        fl[(j * LEVEL + i) * 2 + 1] = THREE.DataUtils.toHalfFloat(t[1] * sp);
      }
  }
  const flow = new THREE.DataTexture(fl, LEVEL, LEVEL, THREE.RGFormat, THREE.HalfFloatType);
  flow.magFilter = flow.minFilter = THREE.LinearFilter;
  flow.needsUpdate = true;
  return {
    height,
    ground0: rgba(w.ground.ground0),
    ground1: rgba(w.ground.ground1),
    wear,
    drift,
    wellGrid,
    wells,
    level,
    ice,
    flow,
    rime: rimeTexture(w),
    /** the prevailing wind, downwind (x, z): the snow's ripples lie across it */
    wind: prevailing(w.seed),
    canopy: canopyTexture(w),
    stones: stoneTexture(),
  };
}

export type GroundTex = ReturnType<typeof groundTextures>;

/**
 * Hoarfrost, 512 x 512 (4 m a texel): open water in the cold breathes a steam that freezes on
 * everything downwind of it, so the trees and the grass along a lead or a rapid go white with it,
 * thickest on the lee side (and the line of white trees marks open water from far off). The share
 * of open water near each texel, spread 30 m and pushed 20 m down the prevailing wind.
 */
function rimeTexture(w: World) {
  const N = 512,
    k = SIZE / N;
  const open = new Float32Array(N * N);
  const I = w.water.ice,
    L = w.water.level,
    H = w.ground.height;
  for (let j = 0; j < SIZE; j += 2)
    for (let i = 0; i < SIZE; i += 2) {
      const t = j * SIZE + i;
      if (I[t * 2] !== 0 || L[(j >> 2) * LEVEL + (i >> 2)] <= H[t] + 0.05) continue;
      open[Math.floor(j / k) * N + Math.floor(i / k)] += 1 / ((k / 2) * (k / 2));
    }
  // a blur pushed downwind: each texel gathers from upwind of it
  const [wx, wz] = prevailing(w.seed);
  const R = 7,
    shift = 5;
  const out = new Uint8Array(N * N);
  const tmp = new Float32Array(N * N);
  for (let pass = 0; pass < 2; pass++) {
    const src = pass === 0 ? open : tmp,
      dst = pass === 0 ? tmp : open;
    for (let z = 0; z < N; z++)
      for (let x = 0; x < N; x++) {
        let s = 0,
          c = 0;
        for (let d = -R; d <= R; d++) {
          const sx = pass === 0 ? x + d - Math.round(wx * shift * 0.5) : x - Math.round(wx * shift * 0.5),
            sz = pass === 0 ? z - Math.round(wz * shift * 0.5) : z + d - Math.round(wz * shift * 0.5);
          if (sx < 0 || sz < 0 || sx >= N || sz >= N) continue;
          s += src[sz * N + sx];
          c++;
        }
        dst[z * N + x] = c ? s / c : 0;
      }
  }
  for (let i = 0; i < N * N; i++) out[i] = Math.round(255 * (1 - Math.exp(-open[i] * 9)));
  const t = new THREE.DataTexture(out, N, N, THREE.RedFormat, THREE.UnsignedByteType);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

/** The ways round a point the land's horizon is sought, and how far out along each (metres). */
const SKY_WAYS = Array.from({ length: 12 }, (_, i) => [
  Math.cos((i / 12) * Math.PI * 2),
  Math.sin((i / 12) * Math.PI * 2),
]);
const SKY_REACH = Array.from({ length: 16 }, (_, i) => 3 * 1.35 ** i);

/**
 * What's over the ground, 512 x 512 (4 m a texel). R: how much canopy: each oak and pine's crown
 * splatted as a soft disc and blurred once; the ground and grass under it see less sky, and past the
 * shadow map's box less sun. G: how much of the sky the land itself leaves open (docs/PLAN.md, L2):
 * along each of 12 ways round, the highest the land rises within 270 m above the ground's own slope
 * that way, the sky past that horizon weighed as a flat receiver takes it (cos² of its height). Valley
 * floors and gullies take less of the overcast's light; ridges, slopes and open snow take all of it.
 */
function canopyTexture(w: World) {
  const N = 512,
    k = N / SIZE,
    acc = new Float32Array(N * N);
  const splat = (p: Float32Array, rad: number, amount: number) => {
    for (let i = 0; i < p.length; i += 5) {
      const cx = (p[i] + SIZE / 2) * k,
        cz = (p[i + 2] + SIZE / 2) * k,
        r = rad * p[i + 4] * k;
      for (let z = Math.max(0, Math.floor(cz - r)); z <= Math.min(N - 1, Math.ceil(cz + r)); z++)
        for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(N - 1, Math.ceil(cx + r)); x++) {
          const d = Math.hypot(x + 0.5 - cx, z + 0.5 - cz) / r;
          if (d < 1) acc[z * N + x] += amount * (1 - d * d);
        }
    }
  };
  splat(w.props.oak, 6.5, 0.8);
  splat(w.props.pine, 3.5, 0.6);
  const h = w.ground.height;
  const at = (x: number, z: number) =>
    h[Math.min(SIZE - 1, Math.max(0, Math.round(z))) * SIZE + Math.min(SIZE - 1, Math.max(0, Math.round(x)))];
  const out = new Uint8Array(N * N * 4);
  for (let z = 0; z < N; z++)
    for (let x = 0; x < N; x++) {
      let s = 0;
      for (let j = -1; j <= 1; j++)
        for (let i = -1; i <= 1; i++)
          s += acc[Math.min(N - 1, Math.max(0, z + j)) * N + Math.min(N - 1, Math.max(0, x + i))];
      out[(z * N + x) * 4] = Math.min(255, (s / 9) * 255);
      const px = (x + 0.5) / k,
        pz = (z + 0.5) / k,
        h0 = at(px, pz);
      let open = 0;
      for (const [dx, dz] of SKY_WAYS) {
        // the ground's own slope that way, over 3 m either side, and the land's highest rise past it
        const plane = (at(px + dx * 3, pz + dz * 3) - at(px - dx * 3, pz - dz * 3)) / 6;
        let top = plane;
        for (const r of SKY_REACH) top = Math.max(top, (at(px + dx * r, pz + dz * r) - h0) / r);
        open += Math.cos(Math.atan(top) - Math.atan(plane)) ** 2;
      }
      out[(z * N + x) * 4 + 1] = Math.round((open / SKY_WAYS.length) * 255);
    }
  const t = new THREE.DataTexture(out, N, N, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

/**
 * 512 x 512, tiles in both directions. R: soft fbm, G: fine fbm, B: cells (pebbles, cracks),
 * A: stretched ridges (bark, strata). Linear data, not colour.
 */
export function detailTexture() {
  const N = 512,
    out = new Uint8Array(N * N * 4);
  const r = rng(7);
  const lat = new Float32Array(64 * 64).map(() => r());
  // periodic value noise: lattice of `p` cells across (`q` down) wrapping across the texture
  const vn = (x: number, y: number, p: number, q = p) => {
    const xi = Math.floor(x),
      yi = Math.floor(y),
      fx = x - xi,
      fy = y - yi;
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10),
      v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const L = (a: number, b: number) => lat[(((b % q) + q) % q) * 64 + (((a % p) + p) % p)];
    const a = L(xi, yi),
      b = L(xi + 1, yi),
      c = L(xi, yi + 1),
      d = L(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  /** fbm whose cells are `stretch` times taller than wide; still tiles (whole cells each way). */
  const fbm = (x: number, y: number, p: number, oct: number, stretch = 1) => {
    let s = 0,
      a = 0.5,
      w = 0;
    for (let o = 0; o < oct; o++, p *= 2, a *= 0.5) {
      const q = Math.max(1, p / stretch);
      s += a * vn((x * p) / N, (y * q) / N, Math.min(p, 64), Math.min(q, 64));
      w += a;
    }
    return s / w;
  };
  // cell points for B, 12 x 12 jittered, wrapping
  const C = 12,
    pts = new Float32Array(C * C * 2).map(() => r());
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const o = (y * N + x) * 4;
      out[o] = fbm(x, y, 4, 5) * 255;
      out[o + 1] = fbm(x + 97, y + 31, 16, 3) * 255;
      const cx = (x / N) * C,
        cy = (y / N) * C;
      let d1 = 9,
        d2 = 9;
      for (let j = -1; j <= 1; j++)
        for (let i = -1; i <= 1; i++) {
          const gx = Math.floor(cx) + i,
            gy = Math.floor(cy) + j;
          const k = (((gy % C) + C) % C) * C + (((gx % C) + C) % C);
          const d = Math.hypot(gx + pts[k * 2] - cx, gy + pts[k * 2 + 1] - cy);
          if (d < d1) {
            d2 = d1;
            d1 = d;
          } else if (d < d2) d2 = d;
        }
      out[o + 2] = Math.min(255, (d2 - d1) * 400);
      // (stretched by the lattice, not by squeezing y: a squeezed y doesn't wrap, and the seam showed
      // as a straight line across the sky, the cliffs and the bark)
      out[o + 3] = (1 - Math.abs(fbm(x, y, 8, 4, 4) * 2 - 1)) ** 2 * 255;
    }
  const t = new THREE.DataTexture(out, N, N, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

/**
 * Loose stones, 512 x 512, tiling: 20 x 20 jittered cells, each with its own random. R: the stone's
 * rounded height (0 between stones), G: the cell's random (a material keeps stones whose G is under
 * its density), B: a second random (tone), A: distance to the cell's edge. Linear data.
 */
export function stoneTexture() {
  const N = 512,
    C = 20,
    out = new Uint8Array(N * N * 4);
  const r = rng(29);
  const cell = new Float32Array(C * C * 6).map(() => r());
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const cx = (x / N) * C,
        cy = (y / N) * C;
      let d1 = 9,
        d2 = 9,
        k1 = 0;
      for (let j = -1; j <= 1; j++)
        for (let i = -1; i <= 1; i++) {
          const gx = Math.floor(cx) + i,
            gy = Math.floor(cy) + j;
          const k = ((((gy % C) + C) % C) * C + (((gx % C) + C) % C)) * 6;
          // stones are a little oval, turned their own way
          const dx = gx + 0.2 + cell[k] * 0.6 - cx,
            dy = gy + 0.2 + cell[k + 1] * 0.6 - cy;
          const a = cell[k + 4] * Math.PI,
            u = dx * Math.cos(a) + dy * Math.sin(a),
            v = (-dx * Math.sin(a) + dy * Math.cos(a)) * 1.35;
          const d = Math.hypot(u, v);
          if (d < d1) {
            d2 = d1;
            d1 = d;
            k1 = k;
          } else if (d < d2) d2 = d;
        }
      const rad = 0.28 + cell[k1 + 2] * 0.3;
      const h = d1 < rad ? Math.sqrt(1 - (d1 / rad) ** 2) : 0;
      const o = (y * N + x) * 4;
      out[o] = h * 255;
      out[o + 1] = cell[k1 + 5] * 255;
      out[o + 2] = cell[k1 + 3] * 255;
      out[o + 3] = Math.min(255, (d2 - d1) * 300);
    }
  const t = new THREE.DataTexture(out, N, N, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

/**
 * 2 x 2 atlas: dead oak leaves on their twigs, a spruce spray seen from above (its snow keyed white),
 * (a cell free), hanging moss. Drawn in 512-unit cells and scaled to `cell` pixels
 * (1024 on Medium and up, so a leaf near the eye is still a leaf).
 */
export function foliageAtlas(cell = 1024) {
  const S = 512,
    cv = document.createElement("canvas");
  cv.width = cv.height = cell * 2;
  const g = cv.getContext("2d")!;
  g.scale(cell / S, cell / S);
  const r = rng(11);
  const hsl = (h: number, s: number, l: number, a = 1) => `hsla(${h},${s}%,${l}%,${a})`;
  /** A dead oak leaf from its stalk at (x, y): lobed, its edges curled, tan to rust. */
  const oakLeaf = (x: number, y: number, len: number, wid: number, ang: number, l: number) => {
    g.save();
    g.translate(x, y);
    g.rotate(ang);
    // curled leaves show as narrow slivers, their pale undersides out
    const curl = r() < 0.35;
    g.scale(1, curl ? 0.45 : 1);
    const h = 22 + r() * 14,
      s = 30 + r() * 25;
    const grd = g.createLinearGradient(0, -wid, 0, wid);
    grd.addColorStop(0, hsl(h + 4, s, l + (curl ? 14 : 8)));
    grd.addColorStop(0.5, hsl(h, s, l));
    grd.addColorStop(1, hsl(h - 4, s + 8, l - 7));
    g.fillStyle = grd;
    g.beginPath();
    g.moveTo(0, 0);
    // the lobes, four a side, deepest in the middle
    const lobes = 4;
    for (const side of [-1, 1]) {
      for (let k = 0; k <= lobes; k++) {
        const t = (k + 0.5) / (lobes + 1),
          bulge = Math.sin(Math.PI * Math.min(1, t * 1.1)) * wid * (0.85 + r() * 0.3),
          sinus = bulge * (0.45 + r() * 0.15);
        g.quadraticCurveTo(len * (t - 0.08), side * bulge * 1.25, len * t, side * bulge);
        g.lineTo(len * (t + 0.06), side * sinus);
      }
      g.lineTo(len, 0);
      if (side < 0) g.moveTo(0, 0);
    }
    g.fill();
    g.strokeStyle = "rgba(20,10,4,0.35)";
    g.lineWidth = 1;
    g.stroke();
    g.strokeStyle = hsl(h + 6, s - 10, l + 14, 0.45);
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(len * 0.9, 0);
    g.stroke();
    g.restore();
  };
  // dead oak leaves, held through the winter: twigs fanning up from the card's foot, the leaves
  // bunched toward their ends, drawn back to front so the nearer ones are lighter
  for (const depth of [0, 1, 2])
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + (i - 2.5) * 0.4 + (r() - 0.5) * 0.25,
        L = 260 + r() * 150;
      const x0 = S / 2 + (r() - 0.5) * 60,
        y0 = S - 20;
      const cx = x0 + Math.cos(a) * L * 0.5 + (r() - 0.5) * 70,
        cy = y0 + Math.sin(a) * L * 0.5,
        ex = x0 + Math.cos(a) * L,
        ey = y0 + Math.sin(a) * L;
      if (depth === 0) {
        g.strokeStyle = hsl(25, 18, 13);
        g.lineWidth = 3.5;
        g.beginPath();
        g.moveTo(x0, y0);
        g.quadraticCurveTo(cx, cy, ex, ey);
        g.stroke();
      }
      for (let k = 0; k < 9; k++) {
        if ((k + i) % 3 !== depth) continue;
        const t = 0.35 + k * 0.075,
          u = 1 - t;
        const x = u * u * x0 + 2 * u * t * cx + t * t * ex,
          y = u * u * y0 + 2 * u * t * cy + t * t * ey;
        const side = k % 2 ? 1 : -1;
        oakLeaf(x, y, 62 + r() * 30, 17 + r() * 7, a + side * (0.5 + r() * 0.8), 20 + depth * 7 + r() * 10);
      }
    }
  // the spruce's spray seen from above (cell 1, 0): an axis from the cell's foot (the trunk end) to
  // its top, branchlets alternating off it toward the tip, needles all round each. The snow lying
  // on every branchlet is keyed white (no needle is near that light): the game shows it on the top
  // side only, as much as the weather has laid, and off a bough that's been shaken bare
  const SNOWY = "rgb(232,238,246)";
  g.save();
  g.translate(S, 0);
  const needles = (x0: number, y0: number, ang: number, len: number, n: number, lw: number) => {
    for (let k = 0; k < n; k++) {
      const t = r(),
        x = x0 + Math.cos(ang) * len * t,
        y = y0 + Math.sin(ang) * len * t;
      const a = ang + (r() < 0.5 ? -1 : 1) * (0.7 + r() * 0.7);
      const nl = (13 + r() * 9) * (1.1 - t * 0.4);
      g.strokeStyle = hsl(135 + r() * 30, 22 + r() * 22, 9 + r() * 15);
      g.lineWidth = lw;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(a) * nl, y + Math.sin(a) * nl);
      g.stroke();
    }
  };
  // the branchlets: alternating off the axis toward the tip, curving forward, their twigs off them
  const branchlets: [number, number, number, number][] = [];
  for (let k = 0; k < 26; k++) {
    const t = 0.03 + (k / 26) * 0.93,
      y = S - 8 - t * (S - 24),
      side = k % 2 ? 1 : -1;
    const len = 215 * Math.sin(Math.PI * (0.1 + t * 0.85)) ** 0.8 * (0.75 + r() * 0.4);
    const ang = -Math.PI / 2 + side * (1.0 - t * 0.4 + (r() - 0.5) * 0.25);
    branchlets.push([S / 2 + (r() - 0.5) * 6, y, ang, len]);
  }
  const twigs: [number, number, number, number][] = [];
  for (const [x, y, ang, len] of branchlets) {
    for (const tt of [0.3, 0.55, 0.78])
      if (len * (1 - tt) > 40 && r() < 0.85) {
        const fwd = ang + (Math.cos(ang) > 0 ? -1 : 1) * (0.55 + r() * 0.3);
        twigs.push([
          x + Math.cos(ang) * len * tt,
          y + Math.sin(ang) * len * tt,
          fwd,
          len * (0.32 + r() * 0.15),
        ]);
      }
  }
  // a faint shade along each branchlet keeps the spray whole in the small mips; the gaps between
  // the branchlets stay open, so a bough is feathered, not a plank
  g.strokeStyle = hsl(150, 30, 7, 0.55);
  g.lineCap = "round";
  for (const [x, y, ang, len] of branchlets) {
    g.lineWidth = 22 * (1 - (S - y) / S / 2);
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(ang) * len * 0.92, y + Math.sin(ang) * len * 0.92);
    g.stroke();
  }
  g.strokeStyle = hsl(25, 30, 15);
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(S / 2, S - 4);
  g.lineTo(S / 2, 12);
  g.stroke();
  for (const [x, y, ang, len] of [...branchlets, ...twigs]) {
    g.strokeStyle = hsl(28, 28, 16);
    g.lineWidth = 2.2;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    g.stroke();
    needles(x, y, ang, len, Math.round(len * 0.62), 2.3);
  }
  needles(S / 2, S - 4, -Math.PI / 2, S - 14, 180, 2.6);
  // the snow caught on the branchlets: dabs and short lumps, more toward the axis, gaps between
  g.strokeStyle = SNOWY;
  g.fillStyle = SNOWY;
  // (each a cluster of overlapping blobs, so no two read alike and no row of them reads as a pattern)
  for (const [x, y, ang, len] of branchlets) {
    if (r() < 0.3) continue;
    let t = 0.04 + r() * 0.2;
    while (t < 0.8) {
      const cx = x + Math.cos(ang) * len * t,
        cy = y + Math.sin(ang) * len * t,
        size = (6 + r() * 7) * (1.15 - t * 0.7);
      for (let k = 2 + Math.floor(r() * 3); k > 0; k--) {
        const o = (r() - 0.5) * size * 2.2;
        g.beginPath();
        g.ellipse(
          cx + Math.cos(ang) * o + (r() - 0.5) * size * 0.6,
          cy + Math.sin(ang) * o + (r() - 0.5) * size * 0.6,
          size * (0.7 + r() * 0.6),
          size * (0.45 + r() * 0.35),
          ang + (r() - 0.5) * 0.8,
          0,
          Math.PI * 2,
        );
        g.fill();
      }
      t += 0.16 + r() * 0.32;
    }
  }
  for (let k = 0; k < 9; k++) {
    const y = S - 40 - (k / 9) * (S - 90) + (r() - 0.5) * 20;
    g.beginPath();
    g.ellipse(S / 2 + (r() - 0.5) * 8, y, 7 + r() * 5, 14 + r() * 16, 0, 0, Math.PI * 2);
    g.fill();
  }
  g.lineCap = "butt";
  g.restore();
  // hanging moss: grey-green strands
  g.save();
  g.translate(S, S);
  for (let k = 0; k < 90; k++) {
    let x = 30 + r() * (S - 60),
      y = 0;
    g.strokeStyle = hsl(70 + r() * 30, 12 + r() * 12, 30 + r() * 25, 0.9);
    g.lineWidth = 1.5 + r() * 2;
    g.beginPath();
    g.moveTo(x, y);
    const L = 180 + r() * 320;
    while (y < L) {
      y += 12;
      x += (r() - 0.5) * 7;
      g.lineTo(x, y);
    }
    g.stroke();
  }
  g.restore();
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}
