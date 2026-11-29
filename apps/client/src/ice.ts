// What the ice does under a body. Its thickness is the world's (river.ts: the same map the water's
// drawn from), so what looks thin is thin: under about 4.5 cm it won't hold a grown man standing,
// under twice that it cracks as he stands on it, the cracks spreading the longer he stays and the
// harder he comes down (running, landing a jump, a heavy pack); past that it holds. Walking on keeps
// each spot's load short, so crossing thin ice briskly is safer than stopping on it (as the old
// advice goes); jumping on it is how it breaks. A break leaves a hole, open water a metre or two
// across, that skins over with new black ice and slowly thickens: in ten minutes it holds again.
// Cracks under the others are worked out here from where they're drawn; their holes arrive from them
// (net.ts), so everyone sees the same holes.
import { heightAt, iceAt, RiverIndex, riverField, riverTangent, WATER_Y, type World } from "@zimovye/world";
import { CRACKS, HOLES } from "./gfx/water";

/** Floats per hole and per crack (as the water draws them): x, z, radius, and new ice (m) or a seed. */
const F = 4;

/** How thick the ice must be not to give under `kg` coming down `impact` times as hard as standing. */
export const need = (kg: number, impact: number) => 0.045 * (kg / 90) * impact;

export function makeIce(world: World) {
  const rivers = new RiverIndex(world.river);
  const rq = new Float32Array(3),
    tq = new Float32Array(2);
  const holes = new Float32Array(HOLES * F),
    cracks = new Float32Array(CRACKS * F);
  const born = new Float64Array(HOLES).fill(-1e9);
  const damage = new Float32Array(CRACKS);
  for (let i = 0; i < HOLES; i++) holes[i * F + 2] = -1;
  for (let i = 0; i < CRACKS; i++) cracks[i * F + 2] = -1;
  let clock = 0,
    nextHole = 0,
    nextCrack = 0,
    made = -1;
  /** each body's crack it's standing over (index), by id */
  const under = new Map<string, number>();

  /** The new ice in a hole `age` seconds old: a skin within minutes, holding a body in about ten. */
  const skin = (age: number) => Math.min(0.12, Math.max(0, (age - 40) * 0.00012));

  /**
   * The water at (x, z), into `out`: [level (-1000 dry), ice thickness (m, 0 open), depth (m),
   * current x, current z (m/s)], the holes counted.
   */
  function water(x: number, z: number, out: Float32Array) {
    const g = heightAt(world.ground.height, x, z);
    rivers.near(x, z, rq);
    let lv = -1000,
      fx = 0,
      fz = 0;
    if (rq[0] < Infinity) {
      const f = rq[1],
        hw = riverField(world.river, f, 3);
      const surf = riverField(world.river, f, 2);
      if (rq[0] < hw + 3 && surf > WATER_Y + 0.01) {
        lv = surf;
        const sp = riverField(world.river, f, 5) * Math.max(0.15, 1 - (rq[0] / Math.max(hw, 0.5)) ** 2);
        riverTangent(world.river, f, tq);
        fx = tq[0] * sp;
        fz = tq[1] * sp;
      }
    }
    if (lv < -100 && g < WATER_Y) lv = WATER_Y;
    out[0] = lv;
    out[2] = Math.max(0, lv - g);
    out[3] = fx;
    out[4] = fz;
    if (lv < -100 || lv <= g) {
      out[1] = 0;
      return out;
    }
    let t = iceAt(world.water.ice, x, z);
    for (let h = 0; h < HOLES; h++) {
      const o = h * F;
      if (holes[o + 2] > 0 && Math.hypot(x - holes[o], z - holes[o + 1]) < holes[o + 2]) t = holes[o + 3];
    }
    out[1] = t < 0.01 ? 0 : t;
    return out;
  }

  const q = new Float32Array(5);
  /** Breaks the ice at (x, z): a hole `r` across. Returns its index. */
  function hole(x: number, z: number, r: number) {
    // a break at the edge of one already open widens it
    for (let h = 0; h < HOLES; h++) {
      const o = h * F;
      const d = Math.hypot(x - holes[o], z - holes[o + 1]);
      if (holes[o + 2] > 0 && d < holes[o + 2] + r * 0.6) {
        holes[o + 2] = Math.max(holes[o + 2], (d + r + holes[o + 2]) / 2 + 0.2);
        holes[o] += ((x - holes[o]) * 0.3) / Math.max(1, holes[o + 2]);
        holes[o + 1] += ((z - holes[o + 1]) * 0.3) / Math.max(1, holes[o + 2]);
        born[h] = clock;
        holes[o + 3] = 0;
        return h;
      }
    }
    const h = nextHole;
    nextHole = (nextHole + 1) % HOLES;
    holes.set([x, z, r, 0], h * F);
    born[h] = clock;
    // the cracks it ran from are gone with the ice
    for (let c = 0; c < CRACKS; c++) {
      const o = c * F;
      if (cracks[o + 2] > 0 && Math.hypot(x - cracks[o], z - cracks[o + 1]) < r + 0.4) cracks[o + 2] = -1;
    }
    return h;
  }

  return {
    water,
    rivers,
    holes,
    cracks,
    hole,
    /**
     * Someone (`id`) of `kg` stands at (x, z) on ice, coming down `impact` times as hard as standing.
     * Cracks spread under them; returns 0 when it holds, 1 when it's cracking, 2 when it breaks (the
     * hole is made here only for `own` bodies: the others' breaks come over the wire).
     */
    load(id: string, x: number, z: number, kg: number, impact: number, dt: number, own: boolean) {
      water(x, z, q);
      const t = q[1];
      if (t <= 0) return 0;
      const n = need(kg, impact);
      if (t > n * 2) {
        under.delete(id);
        return 0;
      }
      // the crack under this body, or a new one where it stepped
      let c = under.get(id) ?? -1;
      if (c < 0 || cracks[c * F + 2] < 0 || Math.hypot(x - cracks[c * F], z - cracks[c * F + 1]) > 0.9) {
        c = -1;
        for (let k = 0; k < CRACKS; k++) {
          const o = k * F;
          if (cracks[o + 2] > 0 && Math.hypot(x - cracks[o], z - cracks[o + 1]) < 0.6) c = k;
        }
        if (c < 0) {
          c = nextCrack;
          nextCrack = (nextCrack + 1) % CRACKS;
          cracks.set([x, z, 0.25, Math.random()], c * F);
          damage[c] = 0;
        }
        under.set(id, c);
      }
      // the thinner and the harder, the faster it gives; under what it takes it goes at once
      damage[c] += t < n ? 1 : ((n * 2 - t) / n) * dt * (impact > 1.5 ? 2.2 : 0.55);
      cracks[c * F + 2] = Math.max(cracks[c * F + 2], 0.25 + 1.5 * Math.min(1, damage[c]));
      if (damage[c] < 1) return 1;
      if (own) made = hole(cracks[c * F], cracks[c * F + 1], 0.85 + Math.random() * 0.35);
      under.delete(id);
      return 2;
    },
    /**
     * A body in the water presses on the ice's edge at (x, z) to climb out: true when it holds; when
     * it's too thin it breaks away and the hole widens (returns false).
     */
    edge(x: number, z: number, kg: number) {
      water(x, z, q);
      if (q[1] >= need(kg, 0.8)) return true;
      hole(x, z, 0.6);
      return false;
    },
    update(dt: number) {
      clock += dt;
      for (let h = 0; h < HOLES; h++) if (holes[h * F + 2] > 0) holes[h * F + 3] = skin(clock - born[h]);
    },
    /** The hole the last break under an own body made (its index in `holes`). */
    get made() {
      return made;
    },
  };
}

export type Ice = ReturnType<typeof makeIce>;
