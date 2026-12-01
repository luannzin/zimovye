# Zimovye

Co-op survival in a Soviet backwater the winter after the flash, for up to eight players in the
browser. Bun workspaces, TypeScript, Three.js r187 (WebGPU, TSL), React + coss ui, Trystero (P2P
lobby, no server).

## How these docs work (DOX)

The docs follow [dox](https://github.com/agent0ai/dox): an `AGENTS.md` in every folder that has its
own rules, this one at the root.

- **Before editing:** read this file, then every `AGENTS.md` on the way from the root to each path
  you'll touch (the Child DOX Index below). The nearest one holds the local contract; no child
  weakens a rule from a parent. Read again each session, not from memory.
- **Read only what the task needs.** The indexes say which file and which section answers what. The
  long design docs (`docs/GAME.md`, `DESIGN.md`) are read by section, never whole.
- **After editing:** a change to a folder's purpose, files, contracts, workflow or checks updates
  that folder's `AGENTS.md` in the same change; adding, moving or removing an `AGENTS.md` updates its
  parent's index. Delete stale text; docs say what is, not how it got there.
- **Closeout:** run the checks that cover the change, and say which docs were left as they are and
  why.

## User preferences

- **The user tests in the browser, not the agent.** Don't drive a browser to test (no preview
  server, screenshots or scripted play) unless asked. After a change that shows in the game, end
  with a short manual test list: the steps, and what each should show. The user plays it and
  reports back.
- **Before every commit,** review the diff for over-engineering (the ponytail review: what to delete,
  what the platform or the codebase already does) and apply what it finds.
- **Commits:** Conventional Commits, never a `Co-Authored-By` line, straight to main and pushed.
- **A planned pass goes step by step:** build one step, review it for feel (juice, the AAA bar)
  and for over-engineering, commit a checkpoint to main, push, then wait for the user's play test
  before the next step.
- **In the graphics passes,** every turn ships something the user can see or feel (frame rate or
  fidelity), grounded in the references (`refs/`, `docs/REFERENCES.md`) and in web research, with
  root causes traced into three's own source. Measure once; ask for a bench only when a decision
  hangs on it, and say why. The user reads the frame rate from `H` at viewpoints 6 and 7.
- **In the interface,** nudge the HUD toward GTA VI (`refs/gta6-hud/`): no frames, bands or cut
  corners over the world, pieces compact, motion choreographed (the emil-design-eng skill), every
  tip one short line with its keys.
- Docs, comments and commit messages are plain English prose.

## Rules for the whole repo

- **The world is deterministic.** Anything a player stands on or collides with comes from
  `packages/world` and the seed. Each world's seed is its link's, so each world is its own map.
- **Rendering knows nothing about the network, the network knows nothing about rendering,** and the
  world package knows about neither. The interface meets the game only in
  `apps/client/src/ui/store.ts`.
- **Zero per-frame allocations in the hot loop.** Preallocate; reuse vectors.
- **The best source wins.** Whatever looks best and is ours to use goes in: photoscanned CC0
  materials and models (Poly Haven, ambientCG), assets under a licence that covers a web game (Fab's
  Standard licence, bought packs), models sculpted or built in Blender, textures and meshes made in
  code. Every outside asset is listed with its source and licence in `assets/LICENSES.md` before it
  ships; nothing from another game's files, ever. What a script makes (`tools/blender`, code) is
  edited at its script and rerun, never in its output.
- **Nothing from the network is trusted:** every message and every save is checked where it's read.

## Verification

| Command | Covers | Prints |
|---|---|---|
| `bun run check` | the world's contracts over several seeds (`packages/world/check.ts`) | `ok` |
| `bun run typecheck` | both packages | nothing |
| `bun run lint` | Biome over the repo (follows `.gitignore`) | no errors |
| `bun apps/client/src/sim.check.ts` | the game's rules | `ok` |
| `bun apps/client/src/gear.check.ts` | the kit's rules | `ok` |
| `bun tools/blender/surfaces.check.ts` | the scanned surfaces as the game reads them | `ok` |

Run the rows that cover what changed. What only the screen shows is the user's to check (above).

## Child DOX Index

| Doc | Owns |
|---|---|
| `packages/world/AGENTS.md` | The world from the seed: land, river and ice, wind and drifts, the village, the cave |
| `apps/client/AGENTS.md` | The game: the loop, the body, the kit, the rules, hosts and saves, the lobby, dev tools |
| `apps/client/src/gfx/AGENTS.md` | Drawing: one file per system, the moods, the overlay, the frame budget |
| `apps/client/src/ui/AGENTS.md` | The interface: menu, HUD, kit screen, map, settings, sounds |
| `tools/blender/AGENTS.md` | The models: trees, rocks, the village, the survivor and its motion |
| `docs/AGENTS.md` | Design and plans: the game, its phases, the references |

At the root: `README.md` (running and playing it), `PRODUCT.md` (who it's for, what it promises, the
language it speaks), `DESIGN.md` (how it looks and reads, by section).
