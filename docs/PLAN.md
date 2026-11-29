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

## The interface pass

The HUD, the kit and the map, brought from borrowed to our own (November 2026).

### Where it stands

Built (commit `3fc2c1e`, described in DESIGN.md, *HUD* and *Kit*): GTA VI's layout and behaviours.
That includes the actions on the right, the tooltip over loot, the hand and the roubles top right,
the pickups feed, the first-time tips, conversation options, the subtitles in each villager's colour,
status bars with a danger notch, and a radar with pins. The rest:

- the item wheel on `R`;
- the map screen with tabs and a tilting map;
- the kit laid out like RE4's case, with the pack drawn as its cloth;
- 51 to 54 pickups a world (`packages/world/src/loot.ts`).

### What the play test found

1. The conversation: the `E` key doesn't sit in the bullets' column, and nothing says which questions
   were already asked.
2. Top right: "Empty hands" shows when nothing is held; the roubles sit out of line and never leave.
3. The look: the tips, the kit and the icons read as a modern website (rounded pills, cards, discs),
   and the discs and pins are GTA VI's, not ours.
4. The item wheel should be a hotbar, built on the kit we have: the hand, the pockets, the pack.
5. The kit: the line from a hovered slot to the body points left; the body is now on the right.
6. The map: it tilts, but the land is a flat sheet; only the camera moves.
7. Loot floats over the snow.
8. The tooltip over loot sits under the item; it should stand beside it, on whichever side reads
   best, and glide.
9. The conversation's options sit far off on the left of the screen, away from who you're talking
   to; they belong beside the speaker, on their right.
10. The feed stacks the same line again and again ("No lantern in hand" four times).

The play test's frames and the references sent with it are in `refs/ui-now/`, `refs/gta6-hud/`,
`refs/misery-inventory/` and `refs/re4/` (docs/REFERENCES.md).

### The direction: our own interface

Nothing borrowed shows. Every surface takes one of three materials, and each comes from the world.

- **The HUD is frost on the glass.** In motion, over the world:
  - no boxes and no pills, only dark bands that fade out sideways, 85% soot to clear, under an 8 px
    blur;
  - a frost hairline along the top edge only;
  - corners square, or cut at 45° like a sheet of ice broken off;
  - keys drawn as small square plates, stamped, with a hard bottom edge, never rounded caps;
  - text in Oswald, with an offset shadow and no glow.
- **Knowledge is paper** (GAME.md, *Knowledge is paper*):
  - the journal, letters, photographs and the map's legend are paper: off-white, grain, a typed face
    for what's written (a self-hosted typewriter font), a red ink stamp for what's new;
  - the map itself is a Soviet topographic sheet.
- **Places are enamel signs.** The area reveal, and the names on the map in the menu's light:
  enamel blue or white, stencil Cyrillic, a chipped edge, like the first-aid cabinet's cross.

Icons are our own set (`ui/glyphs.tsx`), drawn in code in one 1.5 px stroke:

- **places** use the Soviet topographic map's conventions: the mine's crossed hammers, the ruin's
  broken square, the well, the fire, the house. They sit in a rhombus, the way those maps frame
  symbols.
- **things** sit in a square plate with one corner cut: notes, cartridges, a tin, a matchbox, a
  letter, a photograph, the lantern, the axe, bread, a bandage.
- **colours** are only the palette's: frost for most; ember for fire, the Column and danger; each
  meter's own on the meters.

Before building, the direction is agreed with the user:

- a short board of the three materials against the references (built: `bun run dev`, then
  `/board.html`; the materials are in `style.css`, the glyphs and the key plate in `ui/glyphs.tsx`,
  the typed face is Courier Prime, with the Russian on paper set in Oswald);
- `PRODUCT.md` (written: who it's for, its promises, its language), and DESIGN.md gains *The
  interface's materials* with its tokens.

The game speaks Brazilian Portuguese (PRODUCT.md), with the Russian under names as now, so every
face used must carry Portuguese accents and Cyrillic.

### The order of work

1. **Fixes, in the language as it is.** Done (checkpoint on main):
   - the hover line leaves the slot's right side for the body;
   - loot lies on the drawn snow (the ground, a drift's bank, a tree well's dip), tilted to the
     slope;
   - top right shows the hand only while something is held, and the roubles only for 4 s after they
     change, counting up to the new sum, all on one right edge.
2. **The materials:**
   - tokens and the three materials in `style.css`;
   - `ui/glyphs.tsx`;
   - the bands replace every rounded panel in the HUD, the tips, the kit and the menus;
   - the radar's pins become rhombus glyphs;
   - the party's initials go on a frost tag;
   - the feed: a line already showing isn't added again, it's renewed with a count (`×4`).

   Done when no rounded pill, card or disc is left, and a screenshot of the HUD can't be taken for
   another game's.
3. **The game in Portuguese:**
   - every word the player reads in Brazilian Portuguese: the menu, settings, the HUD, tips, notes,
     the kit (`gear.ts` names and what each is for), the map, the journal, the villagers' lines and
     the papers (`interact.ts`, `sim.ts`);
   - the Russian stays under names, on signs and on paper; one language, written in place, no
     translation system;
   - layouts checked against the longer words (Portuguese runs about a quarter longer);
   - README's player half and DESIGN.md's quoted labels follow; code, comments and docs stay in
     English.
4. **The conversation:**
   - the options stand close beside the speaker, on their right (on their left only when the right
     has no room), placed each frame from their chest and gliding on a spring as the camera moves;
   - the bullets and the `E` plate share one column;
   - the chosen line slides out a little;
   - a question already asked is dimmed with a small tick, still askable;
   - what was asked is kept per world (with the papers, in this browser).
5. **The hotbar, the belt** (it replaces the wheel; Escape from Tarkov's rule that only what's on
   the body can be bound, Misery's F1 to F4 strip, Kingdom Come II's lantern on the belt):
   - **What's on it:** what you can reach without taking the pack off. Key `1` is a hook on the
     belt for the lantern (a new worn slot at the hip: pockets take only one-cell things, and the
     lantern is two by two); keys `2` to `5` are the four pockets. Anything in the pack has to be
     moved to the belt in the kit first: that friction is the point, so what you keep on you is a
     choice.
   - **The lantern:** on the hook it stays lit with a small light, swinging at the hip, the hands
     free; `1` takes it into the left hand, where it lights the way and warms the hands. `1` again
     hangs it back. Lit or out stays `F`.
   - **The right hand:** `2` to `5` or the mouse wheel take a pocket's thing into it; the same key
     puts it back, and the wheel past the last pocket is empty hands. The lantern stays in the left
     hand meanwhile, so you can eat by its light.
   - **Using:** bread, a tin or a bandage in the right hand is used by holding the left button for
     0.6 s, a ring filling on its plate, so nothing is eaten by accident.
   - **A held thing keeps its pocket:** the plate shows its outline, a pickup never fills it, and
     its key always puts it back.
   - **The strip:** five plates at the bottom middle, with the number, the picture and a count.
     It shows for 2.5 s after a change or while scrolling; the chosen plate is lifted, with a frost
     underline.
   - **Not yet:** the axe (with chopping wood, in the building phase; it hangs on the hook) and the
     rifle (with hunting).
   - **Dev viewpoints** move from `1` to `9` to `Alt+1` to `Alt+9`.
   - **The rules** go in `gear.ts`, with `gear.check.ts` asserts: the hook takes only the lantern;
     a pocket's thing into the right hand and back to the same pocket; a pickup skipping a held
     thing's pocket; a used thing gone and its pocket free.
6. **The tooltip over loot:**
   - beside the thing, on the side away from the middle of the screen, with a short leader line to
     it;
   - it glides on a spring as the camera moves, pops in with a little overshoot, and fades with
     distance.
7. **Loot that lies like things do:**
   - each thing settles on the snow surface the body stands on (`player.ts` `surface`: ground,
     snow, the trodden trails, the tree wells), tilted to the slope;
   - the first time it comes into view, it drops the last half metre and bounces once;
   - notes lie flat, a tin stands or rolls, and now and then something is half sunk in fresh snow.
8. **The map in relief:**
   - **the land:** the real heightmap at 512 x 512 as a 3D mesh, drawn by the game's renderer
     while the map is open (the world's draw paused, its clock still running);
   - **its look:** the map's colours draped over it, a hill shade, contour lines every 10 m, the
     river and the open water in their blues, the Column a glowing pillar;
   - **moving it:** drag to pan, right drag to turn and tilt, the wheel to zoom; `R` lays it flat,
     top-down and orthographic, the paper sheet;
   - **the marks:** posts standing in the land with their rhombus glyph on top (our balloons), their
     labels projected beside them; hovering or choosing one opens its paper tag beside it, with what
     it is and what's known there (GTA VI's place card, `refs/gta6-hud/map-card.png`);
   - **the screen:** the tabs along the top and what the keys do down the right stay where they
     are, in the new materials;
   - this reuses `gfx/survey.ts`'s terrain material, so the loading screen and the map are the same
     land.
9. **The kit in the materials:**
   - the panels become bands;
   - the slots become square plates with corner ticks;
   - each card is a paper tag;
   - the pack stays cloth.

Each step ends with the user's play test (AGENTS.md), and these checks pass: `bun run check`,
`typecheck`, `lint`, and `sim.check.ts` and `gear.check.ts`.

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
