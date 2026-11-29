# Plan

## Decisions

| Decision | Chosen | Instead of | Why |
|---|---|---|---|
| Platform | Browser | Native Rust + GPUI | GPUI is a 2D UI framework with no 3D pipeline; a native game means wgpu or Bevy plus an install, signing and SmartScreen for every player. A page needs only the link, like the other lines. |
| Renderer | Three.js r187 `WebGPURenderer` + TSL | Raw WebGPU (abyssal-garden) | TSL gives node materials, shadows, GTAO, god rays and bloom with a WebGL 2 fallback; abyssal-garden's techniques (instanced fields, cached shadows, dynamic resolution, dithered grade) carry over. |
| World | Procedural from each world's seed (its link's), laid out and built on every core | Authored assets; one fixed map | Every peer builds the same world locally, so only poses travel; every world is a new map. |
| Caves | Signed distance field meshed with surface nets | Heightmap only | A heightmap can't have a roof. The heightmap is the cave floor; the field is the rock above it. |
| Netcode | Trystero over public Nostr relays, WebRTC data channels, `#<secret>` links | A game server | No server to run, the same link shape as Sightline and Hostline. |
| Authority (poses) | Each player owns its pose | Host-authoritative | Walking has nothing to cheat. |
| Authority (the world) | One player hosts the shared rules (`sim.ts`); a Web Worker from GAME.md's Phase 1 | Dedicated server | FACETA's pattern: one TypeScript simulation for prediction and the host. |
| UI | React + coss ui (Base UI + Tailwind v4) | Plain DOM | The lines' stack and controls; the game never renders UI and meets it in one store. |

## Phases

1. **Explorable world.** Done: five regions, roads, the ostrog, Shaft No. 9, water, grass, trees,
   particles, moods, walking with collision, a lobby of eight with poses and lanterns.
2. **A body.** Done (November 2026): the survivor on MPFB's body, motion-captured clips, gear by
   seed, snow and cold on the body (docs/CHARACTERS.md). What's left is in *The AAA pass* below.
3. **The game.** From here the order of work is the phases in docs/GAME.md (November 2026), each a
   build to play with friends: the first playable (done), a day in Zarechye at the bar, the first
   hunt, the Shatun's raid, building, the second district, the prologue, the truth, the thaw, the
   release. It replaces combat with rolls, the boss in the keep, lanterns as checkpoints and the
   Spire as the goal. Generated sound (wind per region, footsteps per ground, the cave's drips)
   comes with it, as the senses need it.

## The AAA pass

The bar is Crimson Desert's (and RDR2's and God of War's snow): docs/REFERENCES.md says what each
reference teaches. Done so far: deep snow you sink into with a real trench, one wind for everything,
streaked snowfall, ground drift, a blizzard veil, kicked snow and breath, the cold seen as rime at the
edges and on the warmth meter, the survivor on a real body with motion capture.

How it's checked: the user captures frames at the nine viewpoints and the survivor up close
(`__game.shot`, `__game.look`, `__game.post.pin(1)` at 1280x720), compares them with the references,
and reports what's off; the work iterates until nothing above minor is left. How each finished step
looks and plays is in `DESIGN.md` (*Snow*, *Water*, *Deep snow*, *Kit*); the code is named below.

The order, each step with its gameplay:

0. **Snow that hits the world.** Done: the cover map (`gfx/cover.ts`), flakes that part round bodies
   and warm by lanterns (`gfx/particles.ts`), drifts and shelter (`packages/world/src/wind.ts`), snow
   on the body that chills (`body.ts`). **0.5** Done: snow plastered on the windward side of
   everything (`mood.snowOn`) and of the survivor (`gfx/wanderers.ts`).
1. **Trees and ground cover.** Done: spruces bough by bough with their snow and winter oaks
   (`tools/blender/trees.py`), impostors far off (`gfx/impostor.ts`), boughs that shed their snow on
   you (`gfx/boughs.ts`), tree wells (`wind.ts` `wellAt`, `player.ts`), tussock grass buried as deep
   as the snow (`gfx/grass.ts`).
2. **Survivor cloth and kit.** Done: the coat's skirt and the ushanka's flaps on bones, the body in
   the wind (`gfx/wanderers.ts`), the kit and its screen (`gear.ts`, `ui/inventory.tsx`,
   `docs/CHARACTERS.md`). Left: compress `survivor.glb` (12 MB) with meshopt before it ships; finger
   poses, so five-fingered gloves can come.
3. **Water.** Done: the Studyonaya and its ice (`packages/world/src/river.ts`), drawn with live
   waves and steam (`gfx/water.ts`, `gfx/ripples.ts`, `gfx/steam.ts`), breaking through and getting
   out (`ice.ts`, `player.ts`, `body.ts`). Left: the bridges and the bania (with step 4), the river's
   sound.
4. **Buildings.** Eaves, heavy roof snow with a cornice curling over, icicles, chimney smoke, window
   light pooling on the snow; the ostrog's bricks at the right size, its gate beam seated
   (`tools/blender/village.py`, `architecture.py`). A lit window marks shelter at night; smoke only
   from the lived-in houses, leaning with the wind; a gust now and then slides snow off a roof into
   the clear strip under the eave, onto whoever stands there. On the river: a Soviet concrete bridge
   over the ford with one span down in the ice (its piers keep the ice round them thin: the obvious
   crossing is the deadly one), a wooden footbridge, a bania on the bank with its stove to dry out
   by, and an иордань cut in the ice in front of it, skinned over and marked with poles.
5. **The Column.** A soft, frayed volume, a top spreading into the cloud layer, orange light beneath
   on the clouds and the snow facing it, a slow flicker (`gfx/column.ts`, `gfx/mood.ts`). At night it
   is the way home.
6. **Mountains and cliffs.** Strata in the cliff shader, snow on the ledges, plumes off the crests from
   ridge points found in the heightmap, showing the wind; cornices on the lee of the ridges; the
   windward plaster (0.5) on the cliff faces.
7. **The survivor up close.** UVs, normal and occlusion maps baked in Cycles (quilting, seams,
   creases, worn leather), sampled in `gfx/wanderers.ts`; real mittens and hands; wet clothes darker.
8. **Colour**, after the Column's light. Snow stays the brightest surface, warm only in small accents;
   fixes the Ostrog's maroon dusk and the sepia nights (`gfx/mood.ts`).
9. **The creature.** The Shatun (docs/CHARACTERS.md) comes with its raid (docs/GAME.md, Phase 3);
   its references are in `refs/creature/`.

After each step: the nine viewpoints and a close-up, a critic pass, and the frame budget held on
Medium (5700U).

What the player asked to keep: the camera steady over the shoulder (no head bob there), the HUD soft
in the snow (the frost only at the edges, only when freezing), the snow slowing and holding the body.

## Frame budget

Target: the display's own rate (165 Hz on the dev machine: RX 7600, 1440p), held by dynamic
resolution: the render scale under the temporal upscaler (45 to 100% by level), or the canvas on Low.
What costs the most, measured by hiding each in the thick of the woods on an integrated GPU: leaf
cards (~5 ms), rocks and crags (~4 ms before the far ones got a cheap shader), bark (~2 ms); grass
and the ground cost less than they look. Then the shadow map (redrawn only when its box moves 3 m or
the sun turns), god rays and GTAO (half resolution), contact shadows (High and up, half resolution).
The sky is drawn last so its clouds are paid only where it shows; its image-based light is redrawn
only when the blend of moods has moved.

On a Ryzen 5700U's integrated GPU at 1280x720: Low holds 60; Medium runs 41 to 60 fps across the
nine viewpoints at its lowest render scale; High 28 to 51. Far oaks and spruces are impostors
(from 150 m and 90 m on Medium). After step 1 (on the dev machine, Medium, 1280x720, timing each
viewpoint with the trees shown and hidden): the new trees cost what the old ones did, within the
noise; not yet timed on the 5700U. After step 3's first pass (dev machine, High, the marsh's
viewpoint): the water's own shading cost nothing measurable, the marsh's planar mirror about 7 ms
at half resolution. The mirror is gone since (screen-space reflection instead, plus the wave
simulation's compute, 65k cells at 60 a second): not yet re-timed, here or on the 5700U.
