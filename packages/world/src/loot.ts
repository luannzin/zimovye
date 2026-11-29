// What lies about in the district for anyone to pick up: rouble notes blown out of a wallet, a box of
// cartridges, a tin, matches, a letter, a photograph. Where each lies and what it is are the seed's
// (the same for every peer); who has picked it up is the shared world's (the client's sim.ts, as a
// searched place `loot:<index>`). Most lie where people were: by the old ruins, along the roads, round
// the village's edge, at the mine's mouth and in the ostrog's yard.
import type { Layout } from "./layout";
import { hash2, rng } from "./noise";
import { heightAt, WATER_Y } from "./terrain";

/** What can be found, in the order `lootKind` picks from (gear kinds where it's something carried). */
export const LOOT_KINDS = ["rubles", "cartridges", "item_tin", "item_matches", "letter", "photo"] as const;
export type LootKind = (typeof LOOT_KINDS)[number];
/** Floats per thing lying about: x, y, z, its kind's index in LOOT_KINDS. */
export const LOOT = 4;

const WEIGHTS = [0.3, 0.14, 0.2, 0.12, 0.14, 0.1];

/** What the `i`th thing lying about is, and how many (notes, cartridges): the seed's. */
export function lootKind(seed: number, i: number): { kind: LootKind; n: number } {
  let x = hash2(i, 71, seed) * WEIGHTS.reduce((a, b) => a + b, 0),
    k = 0;
  for (; k < WEIGHTS.length - 1; k++) {
    x -= WEIGHTS[k];
    if (x < 0) break;
  }
  const kind = LOOT_KINDS[k];
  const r = hash2(i, 73, seed);
  return {
    kind,
    n: kind === "rubles" ? 10 * (1 + Math.floor(r * 25)) : kind === "cartridges" ? 3 + Math.floor(r * 8) : 1,
  };
}

/**
 * Where the things lie: on dry, level ground, out of the water, clear of the walls (`solid`, the
 * world's blocks: ruins.ts `BLOCK`) and of the village's plots (`clear`: x, z, radius).
 */
export function placeLoot(
  height: Float32Array,
  L: Layout,
  seed: number,
  solid: Float32Array,
  clear: Float32Array,
  wet: (x: number, z: number) => boolean,
) {
  const r = rng(seed ^ 0x10077);
  const out: number[] = [];
  const free = (x: number, z: number) => {
    if (Math.max(Math.abs(x), Math.abs(z)) > 900 || wet(x, z)) return false;
    const h = heightAt(height, x, z);
    if (h < WATER_Y + 0.6) return false;
    // level enough to lie on
    if (Math.abs(heightAt(height, x + 1, z) - heightAt(height, x - 1, z)) > 0.9) return false;
    if (Math.abs(heightAt(height, x, z + 1) - heightAt(height, x, z - 1)) > 0.9) return false;
    for (let c = 0; c < clear.length; c += 3)
      if (Math.hypot(x - clear[c], z - clear[c + 1]) < clear[c + 2]) return false;
    for (let o = 0; o < solid.length; o += 9) {
      const c = Math.cos(-solid[o + 6]),
        s = Math.sin(-solid[o + 6]);
      const dx = x - solid[o],
        dz = z - solid[o + 2];
      if (
        Math.abs(dx * c - dz * s) < solid[o + 3] / 2 + 0.6 &&
        Math.abs(dx * s + dz * c) < solid[o + 5] / 2 + 0.6
      )
        return false;
    }
    for (let i = 0; i < out.length; i += LOOT) if (Math.hypot(x - out[i], z - out[i + 2]) < 12) return false;
    return true;
  };
  /** up to `n` things within `rad` of (cx, cz), `from` metres out at least */
  const near = (cx: number, cz: number, n: number, from: number, rad: number) => {
    for (let k = 0, placed = 0; k < n * 12 && placed < n; k++) {
      const a = r() * Math.PI * 2,
        d = from + r() * (rad - from);
      const x = cx + Math.cos(a) * d,
        z = cz + Math.sin(a) * d;
      if (!free(x, z)) continue;
      out.push(x, heightAt(height, x, z), z, 0);
      placed++;
    }
  };
  for (const [x, z, rad] of L.ruins) near(x, z, 3, rad * 0.4, rad + 14);
  // along every road, a few metres off it
  for (const road of L.roads)
    for (let i = 0; i + 3 < road.length; i += 2) {
      const t = r(),
        x = road[i] + (road[i + 2] - road[i]) * t,
        z = road[i + 1] + (road[i + 3] - road[i + 1]) * t;
      near(x, z, 1, 5, 12);
    }
  // round Zarechye, at the mine's mouth, in the ostrog's yard, out in the fields
  near(L.roads[0][2], L.roads[0][3], 4, 25, 70);
  near(L.cave.road[0], L.cave.road[1], 2, 4, 25);
  near(L.keep.x, L.keep.z, 4, 15, 85);
  const fields = L.regions[4];
  near(fields.x, fields.z, 5, 30, fields.r * 0.6);
  const loot = new Float32Array(out);
  for (let i = 0; i < loot.length / LOOT; i++)
    loot[i * LOOT + 3] = LOOT_KINDS.indexOf(lootKind(seed, i).kind);
  return loot;
}
