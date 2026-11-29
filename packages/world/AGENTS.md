# packages/world

## Purpose

The world as pure functions of one seed: every peer builds the same 2048 m square locally, so only
poses and the shared game state go over the network. No DOM, no Three.js, no network.

## Ownership

| File | Owns |
|---|---|
| `src/index.ts` | `buildWorld`, the build split into jobs for workers (`jobs`, `runJob`, `finishWorld`), the `World` type |
| `src/terrain.ts` | Size, the five regions, the roads, `heightAt`, landmarks (`KEEP`, `HOLLOW`, `COLUMN`) |
| `src/erosion.ts` | Rain carving the gullies and silt |
| `src/cave.ts` | Shaft No. 9's rock: a distance field meshed with surface nets |
| `src/river.ts` | The Studyonaya: its course, level, cut, and the level and ice maps (`iceAt`) |
| `src/wind.ts` | The prevailing wind, drifts and shelter, tree wells (`wellAt`) |
| `src/village.ts` | Zarechye: houses, props, poles and wires, solid blocks, the fire |
| `src/ruins.ts` | The ostrog's stone blocks and towers, ruins, the graveyard |
| `src/scatter.ts` | Trees, rocks and plants placed over the land |
| `src/noise.ts` | `rng`, `hash2`, noise and small math shared by everything |
| `check.ts` | The contracts, run by `bun run check` |

## Local contracts

- **Deterministic:** no `Math.random`, no clocks; everything from the seed and `noise.ts`.
- **Flat typed arrays with a stride constant** (`HOUSE`, `PROP`, `BLOCK`, ...): readers index by it.
- **The order of houses and props is part of the saves:** the game names searchable places by their
  index (`izba:3`, `shed:12`, `car:20`), so reordering them changes what an old save says was taken.
- A change here changes every player's world: say so in the commit.

## Verification

`bun run check` prints `ok`; `bun run typecheck`.
