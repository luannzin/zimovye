# packages/world

## Purpose

The world as pure functions of one seed: every peer builds the same 2048 m square locally, so only
poses and the shared game state go over the network. Every world in the game has its own seed (its
link's, `seedOf`), so every world is a district of its own. No DOM, no Three.js, no network.

## Ownership

| File | Owns |
|---|---|
| `src/index.ts` | `buildWorld`, the build split into jobs for workers (`jobs`, `runJob`, `finishWorld`), the `World` type, `survey` (the coarse land the loading screen raises) |
| `src/layout.ts` | Where everything lies for a seed: the five places, the Column, the roads, the river's spring and ford, ruins, stone circles, the mine's tunnels; `seedOf` (a link to a seed) |
| `src/terrain.ts` | Size, the land (`Land`, which carries the layout), the roads sampled, `heightAt`, Zarechye's levelled yards |
| `src/erosion.ts` | Rain carving the gullies and silt |
| `src/cave.ts` | Shaft No. 9's rock: a distance field (`CaveField`, its box placed by the layout) meshed with surface nets |
| `src/river.ts` | The Studyonaya: its way down the land (A* from spring to ford to marsh), level, cut, and the level and ice maps (`iceAt`) |
| `src/wind.ts` | The prevailing wind, drifts and shelter, tree wells (`wellAt`) |
| `src/village.ts` | Zarechye: houses, props, poles and wires, solid blocks, the fire (`fireSpot`) |
| `src/ruins.ts` | The ostrog's stone blocks and towers, ruins, the graveyard |
| `src/scatter.ts` | Trees, rocks and plants placed over the land |
| `src/loot.ts` | What lies about to be picked up (`LOOT_KINDS`, `lootKind`, `placeLoot`): kind and count by seed and index, placed by ruins, roads, the village, the mine, the ostrog |
| `src/noise.ts` | `rng`, `hash2`, noise and small math shared by everything |
| `check.ts` | The contracts, run by `bun run check` |

## Local contracts

- **Deterministic:** no `Math.random`, no clocks; everything from the seed and `noise.ts`.
- **Nothing is placed by hand:** a position is the layout's (`land.layout`, `world.layout`), never a
  constant, and the lore holds in every layout (layout.ts's header says what always holds).
- **Every contract holds for any seed:** `check.ts` builds several and checks each.
- **Flat typed arrays with a stride constant** (`HOUSE`, `PROP`, `BLOCK`, ...): readers index by it.
- **The order of houses and props is part of the saves:** the game names searchable places by their
  index (`izba:3`, `shed:12`, `car:20`), so reordering them changes what an old save says was taken.
- A change here changes every player's world: say so in the commit.

## Verification

`bun run check` prints `ok` (four worlds, about two minutes); `bun run typecheck`.
