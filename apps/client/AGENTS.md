# apps/client

## Purpose

The game in the browser: builds the world from the seed on workers, draws it, runs the body, the
kit and the shared world's rules, and meets other players through a Trystero lobby.

## Ownership

| File | Owns |
|---|---|
| `src/main.ts` | Wiring and the frame loop; which world a page builds (its link's seed), the menu's actions (`ui.actions`), the lobby, input (the belt's keys, the wheel, holding to use), the viewpoints (from the layout) |
| `src/world.worker.ts`, `src/build.ts` | Building the world on every core |
| `src/player.ts`, `src/stage.ts` | Walking, snow, ice and water under the feet; the menu's camera and the move to the shoulder |
| `src/body.ts` | Vitals: health, stamina, warmth, radiation, food, water; wet and snow on the coat |
| `src/gear.ts` | The kit: every kind of thing, the slots, the pack grid, warmth and load (`stow`, `without`); the belt: the lantern's hook (`reach`), the right hand pointing at a pocket's thing (`draw`, `scroll`, `inHand`) |
| `src/ice.ts` | Cracks, holes, breaking through |
| `src/sim.ts` | The shared world's rules: the clock, searched places, the villagers' memory, Ilya. Pure data |
| `src/session.ts` | Who hosts, the host's broadcast, host migration |
| `src/saves.ts` | One IndexedDB save slot a world, keyed by its link |
| `src/net.ts` | The lobby: hello, poses, ice holes, world/act/reply messages |
| `src/interact.ts` | What `E` does: search, pick up, talk (options), Ilya, the kettle; the right-hand action list; the villagers round the fire |
| `src/map.ts`, `src/video.ts` | The survey sheet (the radar's image, draped over the map's relief); the video settings and presets |
| `src/gfx/` | Drawing (own `AGENTS.md`) |
| `src/ui/` | The interface (own `AGENTS.md`) |
| `src/components/ui/` | coss ui components, copied as they are and never edited |
| `vite.config.ts` | Dev only: frames and bench tables written to `shots/` (`__shot`); always: three's Basis transcoder at `basis/`, for the scanned surfaces' KTX2 (`gfx/surfaces.ts`) || `public/models/`, `public/items/`, `public/surfaces/` | Blender outputs (`tools/blender`): the models, the small things' pictures, the scanned surfaces (`surfaces.py`); never edited by hand |

## Local contracts

- **The host runs the rules.** Only the host calls `sim.ts` `step` and `act`; everyone else asks
  (`session.ask`) and takes the host's state. `sim.ts` touches no DOM and no network.
- **One world a page.** A page builds the world of its link (`#<secret>`; else the last one played,
  else a new one), seeded by `seedOf(secret)`. New world and loading another world load the page
  again into that link. Positions come from `world.layout`, never constants.
- **Network and saves are untrusted:** `intent`, `reply` and `parse` in `sim.ts` check them. A new
  field in `State` bumps `v` and gets read in `parse`, or old saves drop out of the menu.
- Rendering (`gfx/`) never sends or receives: `main.ts` hands it values. Its one link to `net.ts` is
  `wanderers.ts` reading other players' poses (`Remote`, `poseAt`). While the map is open `main.ts`
  draws `gfx/relief.ts` instead of the world, and hands it the map screen's pins.

## Work guidance

Dev tools, for the user's manual tests (in the browser console while `bun run dev` runs):

- `__game.skip(s)` moves the clock on `s` seconds (when hosting; a day is 2880).
- A second tab opened as `http://localhost:5190/?as=<12 letters>#<link>` plays as another player.
- `Alt` and `1` to `9`: fixed viewpoints, `Alt` and `0` the ford (the bare digits are the belt's);
  `H`: frame rate, render scale and what a frame costs (GPU ms per pass, CPU ms, draws, triangles:
  `gfx/profile.ts`).
- `__game.post.pin(r)` holds the render scale, `__game.shot(name)` saves a full-size frame to
  `shots/`, `__game.look = { on, ang, dist, h, at }` holds the camera on the body.
- `B` while `H` shows the costs (or `__game.bench(scale = 1)`) visits the nine viewpoints at that
  render scale (about a minute, the tab kept in front) and makes a Markdown table of each one's
  costs, for docs/PLAN.md's *Frame budget*: logged, copied to the clipboard, and saved to `shots/`.
  `N` (or `__game.bench(1, true)`) instead hides each part of the world in turn at each viewpoint
  (the parts: `dress`'s `parts`, the buildings, the figures) and tables the GPU time each saves.
  `T` under `H` flips the tone curve from AgX (the one chosen) to the old ACES fit, kept on purpose.

## Verification

`bun run typecheck`, `bun apps/client/src/sim.check.ts`, `bun apps/client/src/gear.check.ts`,
`bun run lint`. In the browser: the user (root `AGENTS.md`).

## Child DOX Index

| Doc | Owns |
|---|---|
| `src/gfx/AGENTS.md` | Every drawn system |
| `src/ui/AGENTS.md` | The React interface and its one bridge to the game |
