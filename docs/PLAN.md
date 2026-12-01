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

The pass is done and on main, steps 1 to 9 of *The order of work* below: the fixes, the look on the
HUD (DESIGN.md, *HUD*), the game in Portuguese, the conversation, the belt, which replaced the item
wheel, the callout over loot, the loot as the things themselves, the map in relief, and the kit.
Every play-test finding below is answered.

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

### The direction: the HUD as it is, nudged toward the references

The first board tried new materials (frost bands with cut corners, enamel signs) and the user turned
them down: modern games work without frames. What stays is the HUD as built, brought closer to GTA
VI's, with our own drawing in it:

- **Over the world nothing is framed:** text and glyphs with a shadow under them. A line comes in out
  of a blur and goes back into it.
- **A tip sits on GTA VI's help box:** soot at about 82% under a blur, a 2 px corner, no border.
- **No diagonal cuts anywhere.** The radar is a plain rectangle over the topographic sheet.
- **Keys are quiet keycaps** (`ui/glyphs.tsx` `Plate`): a dark cap with a frost edge and the key's
  letter, nothing else.
- **Icons are ours** (`ui/glyphs.tsx`), in one 1.5 px stroke, centred in one 18 px area:
  - things stand bare, without a frame;
  - places stand in a rhombus with the topographic sheet's signs (the mine's crossed hammers, the
    ruin's broken square, the well, the fire, the house);
  - the meters are drawn in their own colours.
- **The things you carry are pictures of the Soviet objects themselves**, as GTA VI pictures its
  items: the «Летучая мышь» lantern, a matchbox at one kopeck, a brick loaf, a tin of stewed beef,
  1961 banknotes, a clip of 7.62 rounds and the rest, modelled and rendered with a dark line by
  `tools/blender/items.py` into `public/items/`, shown by `ui/items.tsx`.
- **Knowledge is paper:** the journal, letters, photographs, a place's tag on the map and the map's
  legend. Off-white with its fibre, typed in Courier Prime, the Russian in Oswald, a red ink stamp
  for what's new.
- **The area reveal stays as it is** for now.
- **Colours are only the palette's:** frost for most; ember for fire, the Column and danger; each
  meter's own on the meters.

Agreed on a board of the pieces over a game frame (removed once built; it's in git at `7339c67`)
and built: DESIGN.md, *HUD*, says what is.

The game speaks Brazilian Portuguese (PRODUCT.md), with the Russian under names as now, so every
face used must carry Portuguese accents and Cyrillic.

### The order of work

1. **Fixes, in the language as it is.** Done (checkpoint on main):
   - the hover line leaves the slot's right side for the body;
   - loot lies on the drawn snow (the ground, a drift's bank, a tree well's dip), tilted to the
     slope;
   - top right shows the hand only while something is held, and the roubles only for 4 s after they
     change, counting up to the new sum, all on one right edge.
2. **The look, on the HUD.** Done (checkpoint on main, with step 3):
   - `Plate` for every key, our glyphs for every icon, the things' rendered pictures, in the HUD,
     the map screen, the journal and the kit;
   - no discs: the meters, the pickups, the tooltip over loot and the hand show glyphs and pictures
     with a shadow; the roubles their money glyph;
   - the tip and the search box on the help box; the feed without panels, in and out of a blur,
     repeats counted (`store.ts` `note`);
   - the radar a plain rectangle, its pins rhombus signs, the party's initials on tags; the map's
     places on paper tags; the journal on paper.

   Since: every HUD piece shares one entrance and exit (`.hud-in`, `useLinger`: out of a light
   blur on a strong ease-out, 280 ms in, 180 ms out), and cartridges show only as a pickup.
3. **The game in Portuguese.** Done: every word the player reads (the menu, settings, the HUD, tips,
   notes, the kit and `gear.ts`, the map, the journal, the villagers' lines and the papers in
   `interact.ts` and `sim.ts`, the loading stages, the places in `packages/world/src/layout.ts`).
   The Russian stays under names, on signs and on paper; one language, written in place. Sentences
   that name a thing put the name first or after a colon, so no article has to agree with it.
   README quotes the Portuguese labels; code, comments and docs stay in English.
4. **The conversation.** Done (`ui/hud.tsx` `Talk`, `interact.ts`, `main.ts` `edges`):
   - the options stand just out past the speaker's right shoulder (their left when the right has no
     room, with some give so it doesn't flicker), placed each frame from their chest
     (`ui.live.talk`) and following on a spring as the camera moves; their name above in their
     colour;
   - the bullets, the ticks and the `E` key share one column; the chosen line slides out a little;
   - a question is dimmed with a tick the moment it's asked, and the choice moves on to the next
     one not yet asked (goodbye last); still askable; what was asked is kept per world in this
     browser (`asked:<world>`), keyed by who, the question and Ilya's state, so his
     fever breaking or his death makes every question new again (the answers can't be the key:
     asking Nina changes hers);
   - walking out of earshot (the spot's reach plus 0.6 m) closes it, and the line being said stops
     with it; so does `Q`.
5. **The hotbar, the belt.** Done (`gear.ts` `draw`, `scroll`, `reach` with `gear.check.ts`;
   `main.ts` the keys, the wheel and holding to use; `gfx/wanderers.ts` the lantern at the hip;
   `ui/hud.tsx` `Belt`; the hold track on `ui/glyphs.tsx` `Plate`). A thing drawn into the right hand
   stays in its pocket (the hand only points at it: `Loadout.hand`). Bread is two cells, so it can't
   ride in a pocket yet. Redrawn after the first play test: each thing's colour as a plain wash over
   a count band (GTA VI's), the keys under the cells, every move choreographed (style.css, *The
   belt*), a first look at it on entering, the tips one line each. Built as planned (it replaces the wheel; Escape from Tarkov's rule that only
   what's on the body can be bound, Misery's F1 to F4 strip, Kingdom Come II's lantern on the belt):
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
     0.6 s, a line filling round its cell, so nothing is eaten by accident.
   - **A held thing keeps its pocket:** its cell stays lit while the rest step back, a pickup never
     fills it, and its key always puts it back.
   - **The strip:** five cells edge to edge at the bottom middle, on one dark glass, each with its
     number, the thing's picture and a count; the chosen one's name above. It shows for 2.5 s after a
     change or while scrolling; the chosen cell is lit from below in its thing's colour (GTA VI's
     wheel), with a frost line along its foot.
   - **Not yet:** the axe (with chopping wood, in the building phase; it hangs on the hook) and the
     rifle (with hunting).
   - **Dev viewpoints** move from `1` to `9` to `Alt+1` to `Alt+9`.
   - **The rules** go in `gear.ts`, with `gear.check.ts` asserts: the hook takes only the lantern;
     a pocket's thing into the right hand and back to the same pocket; a pickup skipping a held
     thing's pocket; a used thing gone and its pocket free.
6. **The callout over loot.** Done (`ui/hud.tsx` `Tip` and `fly`, style.css *The callout*;
   `interact.ts` `tip` and `NOTICE`; `gfx/loot.ts` `at` and `aim`): a Soviet drawing's leader
   (ГОСТ 2.316) beside the thing on the side away from the screen's middle, the rhombus fixed to the
   thing as drawn and the words gliding on a spring; the picture, the name and the Russian over the
   shelf, `E` and PEGAR under it, dim from 5 m and lit in reach with the thing's glow; taken, the
   picture flies to the pickups.
7. **Loot that lies like things do.** Done (`gfx/loot.ts`; `tools/blender/items.py` writes
   `items.glb`): each thing is the model its picture is rendered from, at its real size on the snow,
   tilted to the slope; notes lie flat, a tin stands or lies rolled, a small thing now and then half
   sunk; first near and in view it drops the last half metre, bounces once and kicks up powder;
   taken, it lifts and goes at once.
8. **The map in relief.** Done (`gfx/relief.ts`, drawn by `main.ts` in the world's place while the
   map is open; `ui/worldmap.tsx`; `map.ts` hands it the sheet; `gfx/survey.ts` shares its contour
   ink and the Column): the real heights at 512 x 512 with the survey sheet draped over them, a hill
   shade, brown contours every 10 m; the tilt is the relief, flat paper from straight above and the
   land rising as it tilts (right drag, `R`), and every move glides; the marks stand on posts with
   their signs, their paper tags beside them, a click marking a place and a click on the marker
   taking it away, the marker on the radar too. The radar keeps the sheet as an image.
9. **The kit in the new look.** Done (`ui/inventory.tsx`, style.css `.kit-cell` and `.kit-case`;
   `main.ts` the kit's camera and key light): the doll and the pockets lie in RE4's case, sunk dark
   cells with each picture filling its own, a count in the corner, the chosen cell lit grey; you
   stand large and lit in the right third as Leon does, the world round you dark; the options sit
   on the help box; each thing's card is a paper tag, typed, better in green ink and worse in the
   stamp's red; the pack stays cloth.

Each step ends with the user's play test (AGENTS.md), and these checks pass: `bun run check`,
`typecheck`, `lint`, and `sim.check.ts` and `gear.check.ts`.

## The performance and fidelity pass

Planned December 2026, before the game's next phase (docs/GAME.md), its lore, the creatures and the
systems that come with them. Two goals, held together:

- **Frame rate.** Ultra at 100% resolution holds 60 fps or more at 1440p on the dev machine (RX
  7600). Medium holds 60 fps on a laptop with a Ryzen 7 and its Vega 8 integrated GPU, on Linux.
- **Fidelity.** The frame reaches toward the bar the references set (Red Dead Redemption 2, Crimson
  Desert; docs/REFERENCES.md). Today it falls well short of it, even on Ultra.

Neither goal is met by trading against the other: each step either frees frame time without
changing the image, or spends frame time measured in advance on something the eye sees.

### Where it stands

December 2026, on the dev machine (RX 7600, 1440p, Ultra at 100%, dynamic resolution off): 56 to
57 fps in play, from about 45 when this pass began. Built so far, each a checkpoint on main:

- **A.** The bench (A0: `H`, `B`, `N`); real motion vectors and dynamic resolution off by default
  (A1); only the instances in view uploaded, empty meshes hidden (A4); occlusion and contact shadows
  laid before the upscaler, the grass only where the camera looks (A5).
- **B.** Glints on the snow, and a shader random that holds everywhere (B1); the air marched near
  the camera in place of the god rays (B2); AgX, with the old curve behind `T` (B6).
- **M** (*The AAA plan*), M1 to M5. Every surface photographed: the pipeline and the licence
  ledger, compressed as KTX2; four snows with parallax near the eye; the rock; bark and wood; soil,
  leaf litter and pebbles.
- **P1 for the ground.** Its scans are read only where they show (`gfx/surfaces.ts` `where`, in
  `gfx/terrain.ts`): the rock where it could show with its relief at the highest, each snow where it
  lies under the most snow that could, the bare ground where the least snow would leave it showing,
  each read in a branch with gradients taken before it. A pixel of open snow reads 2 of the 20 scan
  fetches it read before, bare ground 6 to 12; the trails' eight slope fetches are read only in or
  near a print. The image is the same: whatever is skipped weighs under a step of 8-bit colour.
- **L1, L2** (*The AAA plan*). Two shadow maps blended in place of the figures' own map
  (`gfx/mood.ts`); the land's sky baked from its heights, and occlusion on the rocks.

What the bench by part (*Frame budget*) leaves as the frame's cost: the ground's shader (2 to 9 ms
before P1, not yet re-timed), the grass (about 2), the near oaks' leaf cards (about 2); everything
far costs little. Frames queued about 3.7 deep behind the GPU until A7's cap (`main.ts`
`inFlight`: no frame begun while two are unfinished); the scans load at half size on the lowest
textures setting (`gfx/surfaces.ts`).

**Next,** by *The AAA plan*'s order: L5 (exposure and grade: built only with the user's eyes on the
frames, since a grade is judged by looking), then F1 to F3. What the built steps still leave, by
what it buys:

- **Repeats on wide flats:** the snows' two-metre tile is turned and drifted; hex-tile stochastic
  sampling (Heitz and Neyret) would break it entirely, at three fetches a layer, near only.
- **The snow's light** (S3): wrapped diffuse and the blue scattered into its shade; glints on the
  trees' and roofs' snow.

**Picking it up on another machine.** Everything the game needs is in git, the scans' outputs
included (`apps/client/public/surfaces`): `bun install`, then `bun run dev`. Blender 5.1 is needed
only to change a scan (`tools/blender/surfaces.py` fetches its sources again into its gitignored
cache) and Khronos's `ktx` tool unpacked into `tools/blender/out/ktx`. How the user runs these
passes is in AGENTS.md (*User preferences*); the brief for the agent who continues is
docs/NEXT.md. The decisions that stand: AgX is the tone curve (ACES kept behind `T`), dynamic
resolution is off by default, and the best source wins (CC0 scans, licensed assets, Blender, code;
every outside asset in `assets/LICENSES.md`, never another game's files).

### What the references teach about cost

- **Fog is a budget.** In Crimson Desert's cliff and RDR2's spruce valley, full detail stops within
  about 40 m; past that the world is three or four flat, pale planes. Fidelity is spent near and on
  silhouettes, and the fog hides the rest. Nothing past what the fog hides needs drawing in detail.
- **Crisp near, cheap far.** Shadows, occlusion and contact detail matter at the body and the next few
  metres; the far land needs only its silhouette and its colour.
- **Every pass has a budget.** Frame time is shared out between the passes in advance and measured
  against at every step.
- **A sharp image first.** The best materials read as mush when the image is rebuilt from a quarter of
  the pixels; resolution and a clean temporal resolve come before any new effect.

### What the craft says, in numbers

Gathered December 2026 from published talks, papers, engine documentation and three's own source,
for the steps below. Figures from secondary sources are marked; the rest come from the source named.

**The frame and its feel**

- **Even frames beat fast ones.** At the same average rate, a steady rate reads smoother than a
  varying one (CHI 2023); NVIDIA found 12 ms swings between frames spoil smoothness while 4 ms barely
  register (2024). So the bench records the slowest frames too, not only the average, and the known
  hitches go first: the shadow map redrawn whole every 3 m, materials recompiled when the number of
  lights changes, and shaders compiled the first time something is seen (compiled during the load
  instead, with three's `compileAsync`). Shapes A0, A2, A3.
- **The CPU's cost a draw is three's, not ours to tune away.** three r187 updates every object's
  uniforms and bindings in full every frame while the scene writes motion vectors for the upscaler
  (`NodeMaterialObserver.needsRefresh`: a velocity output forces it), so `Object3D.static` and render
  bundles (`BundleGroup`) save nothing here. The per-object uniform buffers are three's open,
  high-priority issue #30560. What lowers the CPU's time is fewer render items: meshes that never
  move and share a material merged into one, repeats drawn as instances. At about 40 microseconds an
  item (*The second bench*), every 25 fewer is a millisecond. Shapes A4.
- **A branch saves only what a whole wave skips.** The GPU shades pixels in waves of 32 or 64 and
  jumps over a branch only when none of them takes it (AMD's `s_cbranch_execz`), so a branch pays
  where what it guards comes in broad patches, as snowfields and bare ground do, and costs a little
  where it doesn't. Inside one, WGSL allows only fetches with explicit gradients or levels, so the
  gradients are taken before it, where every pixel runs. Shapes P1.

**A sharp, quiet image**

- **Motion vectors for what the vertex shader moves.** Without them the upscaler blurs or tears
  grass, leaves and cloth in the wind; engines fix it by having each such vertex compute its last
  frame's position too (Unreal's "accurate velocities from vertex deformation"). Alpha-tested leaves
  leave the history clipping little to work with, so the clip window stays small (Salvi, GDC 2016).
  three's TAAU already clips in a box and rejects history where the depth jumps. Shapes A1.
- **The pepper is likely specular aliasing.** Fine normal detail under a sharp highlight flickers
  in single bright or dark pixels once it is smaller than a pixel, worst on snow, sand and ice
  (Chermain 2021). The standard fix widens the roughness by how fast the normal turns across the
  pixel, a few instructions in the shader (Kaplanyan 2016; Tokuyoshi and Kaplanyan 2019). Shapes A1.

**Light and the lens**

- **The tone curve.** The lens uses Narkowicz's ACES fit, which turns bright colours toward yellow
  and cyan (a fire goes yellow, a sky goes cyan) as they brighten. AgX keeps the hue and lifts the
  shadows a little; it is less saturated by design, so a scene graded for ACES needs its exposure and
  contrast tuned again after the swap (three's maintainers). Calibrate against known values: middle
  grey reflects 18%, fresh snow 80 to 90%, so lit snow sits about 2.3 stops over grey and the curve's
  shoulder has to hold detail there. Shapes B6.
- **Eye adaptation.** Unreal's defaults: brightening at 3 stops a second, darkening at 1 (the eye
  recovers from a bright door slower than it adjusts to one), the average taken over a histogram with
  the darkest and brightest tenth of the pixels left out. Shapes B6.
- **Bloom without a threshold.** Call of Duty: Advanced Warfare's bloom, which RDR2 uses: the whole
  frame blurred down 7 levels (a 13-tap filter down, a 3x3 tent up) and mixed in at a few percent,
  so every bright thing glows in proportion and nothing pops at a threshold. The lens's bloom has a
  threshold and 5 levels. Shapes A5 (cost) and B6 (look).
- **Shadows the way RDR2 casts them:** four cascades of 1024 px on its medium setting (an atlas of
  1024 by 4096), against our one 4096 px map over 240 m. Bend's screen-space shadows (Days Gone) were
  used mostly to add detail at a distance, where the shadow map's texels are coarsest; the lens's
  contact shadows today work only within 12 m. Shapes A3.
- **The air.** Unreal's volumetric fog costs about 1 ms on a PS4 and about 3 ms on a GTX 970 at
  eight times the cells; its grid is a cell per 16 px of the screen with 64 slices in depth (about
  160 by 90 by 64 at 1440p). RDR2 fills the near distance with froxels and marches only rays far
  off. Aerial perspective: the far land paler, bluer and with less detail, in flats one behind
  another (dark and detailed near, middle tones between, light far). Shapes B2.

**What the references do that we don't** (the user's read of RDR2, 30 November 2026): not only
bright whites and cool shadows, but atmosphere, the sun through the fog; snow, trails and trees
that read as real; the whole image clean and smooth. Against our frames (`shots/k-view6.png` beside
`refs/snow-world/rdr2-trench-fog.webp`): our snow is a flat white with no sheen, sparkle or grain,
its shade grey; the distance is one white shape, not flats one behind another; the sun has no glow
in the air.

- **Both references fill the air with lit volumes.** Crimson Desert's fog is froxel raymarching
  with a fluid simulation, so it moves with the wind and around the body, and reacts to the time of
  day; RDR2 uses froxels near and rays far, under its clouds' own map. Shapes B2.
- **Blue shade is the sky's light.** Snow out of the sun is lit by the sky alone, so its shade is as
  blue as the sky is; deep snow also absorbs red as light travels through it, so hollows, trenches
  and the underside of a drift's lip go bluer. Snow is never pure white (it blows out), and light
  wraps past its terminator (Unreal's subsurface model: a wrapped N·L and a back-scatter term).
  Shapes B1.
- **Deformable snow, as shipped:** Batman: Arkham Origins (GDC 2014) blends a fresh-snow material
  into a flattened one by the trail's depth; God of War Ragnarök rebuilt its system for snow deep
  enough to wade (GDC 2023, Surricchio). Shapes B1's trails.

**Snow and plants**

- **Glints.** Wang and Bowles's sparkle (2016, shipped in a console game): a jittered 3D grid of
  seed points intersected with the surface, filtered so it sparkles without shimmering. The
  sparkle's size is a share of its cell, the grid scales with distance, the jitter moves the seeds
  (not each lookup), and an anisotropic shape keeps grazing views from aliasing; artists could
  shrink sparkles to about a pixel without flicker. Shapes B1.
- **Tracks.** RDR2 keeps a 2048 px displacement map of every footprint and wheel rut and reads it
  with parallax occlusion on the terrain; ours (`gfx/trails.ts`) presses the snow layer's vertices.
- **Leaf cards.** Cut to the shape of their leaves, cards cost a lot less than square ones at the same
  triangle count (an Unreal overdraw test); the extra vertices stop paying off far away, so cut cards
  belong to the near detail. Trees fade out inside the alpha test (a dither), never by blending,
  which would push them into the slow see-through path. Shapes A6.
- **Grass and wind.** Ghost of Tsushima draws about 83,000 blades in about 2.5 ms on a PS4
  (secondary source), widens the blades seen edge-on, and drives grass, bushes and trees from one gust
  noise so they move together; far off the grass gives way to a painted texture. Shapes B5.

Sources: Bauer, *Creating the Atmospheric World of Red Dead Redemption 2* (SIGGRAPH 2019 Advances);
imgeself's RDR2 frame study (2020); Salvi, *An Excursion in Temporal Supersampling* (GDC 2016);
Kaplanyan et al., *Filtering Distributions of Normals* (2016); Tokuyoshi and Kaplanyan (JCGT 2021);
Chermain et al., *Real-Time Geometric Glint Anti-Aliasing* (2021); Wang and Bowles, *A Robust and
Flexible Real-Time Sparkle Effect* (2016); Unreal Engine's documentation for auto exposure and
volumetric fog; Bend Studio, *Inside Bend Screen Space Shadows*; three.js issue #30560 and its forum;
Wohllaib, *Procedural Grass in Ghost of Tsushima* (GDC 2021).

### Targets

| Machine | Preset | Goal | Budget for one frame |
|---|---|---|---|
| RX 7600, 1440p | Ultra, 100% | 60 fps or more | shadows 1.5 ms, the scene 8, water 1, the lens 3, about 3 spare |
| Ryzen 7 with Vega 8, Linux, 720p to 1080p | Medium | 60 fps | set from A0's numbers |

### The order of work

As every planned pass: one step built, reviewed for feel and for over-engineering, committed to main
as a checkpoint and pushed; then the user's play test before the next (AGENTS.md). After each step
the bench (A0) runs on both machines and its table goes into *Frame budget*, and the user compares
frames at the nine viewpoints with the references.

**A. Foundations.** They make the frame fast and sharp, and change nothing on purpose in how the world
looks.

- **A0. Measure.** Done (checkpoint on main; `gfx/profile.ts`, `main.ts`): the `H` overlay shows the
  GPU time of each pass (three's timestamp queries, read through its `RendererInspector`, attached
  only while measuring), the CPU time of the update and of submitting the frame, the draw calls and
  the triangles. `__game.bench(scale)` visits the nine viewpoints at a pinned render scale, lets
  each settle 3 s, measures 3 s, and logs one Markdown table: frame rate and milliseconds per pass
  at each. The user runs it on both machines; the steps below are re-ranked by what it finds. Still
  to add: the slowest 1% of frames beside the average, since even frames matter more than fast ones.
- **A1. A sharp image.**
  - Dynamic resolution off by default (a play-test preference); saves from before take the new
    default once. When on, it aims for 60 fps or the cap, never the display's own rate. Done.
  - Real motion vectors. Found while building this: three takes a vertex's last position from the
    raw geometry, before the material's positionNode, and nearly everything here is placed in its
    positionNode (flora, the ground's chunks, grass, stones, the village). Their pixels read as
    flying in from the world's origin every frame, so the upscaler kept no history on them: the
    stair-stepped edges and the unsettled noise. Fixed once for every material (`gfx/post.ts`): the
    last position is taken after the positionNode, which leaves the camera's motion. Done. The wind's
    sway (a few millimetres a frame) is left out; leaves get their own last position only if they
    still smear.
  - The temporal resolve: a tighter colour clamp and better handling where hidden surfaces come into
    view.
  - The pepper on the snow found and removed at its source. First suspect: specular aliasing,
    answered by widening the snow's and the ice's roughness where the normal turns within a pixel.
- **A2. A pool of lights.** A fixed number of real point lights (4 on Ultra, 2 on Medium) given each
  frame to the nearest lit lanterns and the fire; the rest drawn as a glow and a bloom sprite. Their
  number never changes, so nothing recompiles. If later work needs many more (window light, step 4 of
  *The AAA pass*), three's `ClusteredLighting` (forward+) is the way, on WebGPU only.
- **A3. Cascaded shadows** (three's `CSMShadowNode`).
  - A near cascade over about 25 m, redrawn every frame: sharp at the body, figures' shadows live.
  - Penumbras that widen with distance from the caster, as real ones do.
  - Far cascades cached and redrawn in turn, one a frame.
- **A4. Reach and the CPU.**
  - The mood's visibility sets how far things are drawn, where impostors begin and the shadows'
    far end: in a white-out the far forest goes to impostors, then to nothing; on a clear day the
    full reach stays.
  - Props in a spatial grid; the lists rebuilt only when the camera moves or turns past a
    threshold; only the part of each instance buffer in use uploaded (done).
  - Fewer render items: meshes that never move and share a material merged into one, repeats
    drawn as instances, since three refreshes every item in full each frame under the upscaler.
- **A5. The lens.**
  - Ambient occlusion and sun shafts with fewer samples a frame and temporal noise, so the upscaler
    averages them over frames; the shafts at a quarter resolution.
  - The depth-of-field blur and the overlay merged into existing passes where they can be; bloom
    with only the levels it needs.
  - The whole chain held to 3 ms at 1440p.
- **A6. Overdraw.** Leaf cards cut to their alpha's outline in `tools/blender/trees.py` instead of
  whole quads (fewer wasted pixels, typically a third to a half fewer). A depth prepass for foliage
  only if A0 shows its shading, not its coverage, is the cost.
- **A7. Latency.** At most one frame waiting on the GPU while the next is built, so the screen trails
  the hands by about two frames, not four (*The third bench*): the same frame rate, the look and the
  walk answering sooner.

**What A0's first bench found, and the order now** (the table: *Frame budget*, *The first bench*).
The RX 7600 isn't the limit: at 1440p and 100% the GPU's passes add up to 4 to 17 ms, while
handing the frame to it takes the CPU 12 to 13.5 ms at every viewpoint, and the update 2.3 ms more;
the frame runs at 44 to 58 fps on the CPU's time. The likeliest cause is in `gfx/flora.ts` `update`:
every frame it re-uploads every instance buffer whole, each sized for every prop of its kind in the
world, though only the few in view are drawn. So the uploads half of A4 came first (done; what
followed: *Frame budget*, *The second bench*). On the GPU side the
scene pass leads where the woods are thick (10 to 13 ms at the mine's mouth and in Chernolesye),
which A4's reach and A6 answer, and sun shafts (up to 1.6 ms) and occlusion (up to 1.3 ms) lead the
lens, which A5 answers.

**B. Fidelity.** Spends what A frees, each item with its cost in milliseconds from the bench.

- **B1. Snow.** First pass done: glints on the ground's snow (`gfx/terrain.ts`), ice crystals in a
  3 cm lattice turned a few degrees each, with a mirror's roughness, so the lighting itself flashes
  them toward the sun and lanterns and none in the shade; gone past 26 m. Found on the way: three's
  `hash` takes an unsigned integer seed, so every random seeded from a negative world position was
  the same (half the trees' tints, the grass's tussocks in rows, the masonry's stones, a part of the
  night sky's stars) and every random seeded from another random collapsed to a hundred values; all
  now go through `gfx/rand.ts`. Still to do: glints on the trees' and roofs' snow; light scattered
  blue into its shade and through thin edges; crisp blue-grey shadows. As planned:
  Glints that sparkle as the view moves; light scattered blue into its shade and through
  thin edges; a fine grain in its normal; crisp blue-grey shadows; snow kept the brightest surface
  (docs/REFERENCES.md, *Deep snow*).
- **B2. The air.**
  - First pass done (`gfx/air.ts`): the air within 100 m of the camera is marched per pixel at half
    the scene's resolution (12, 18 or 24 steps by the old shafts setting, now "Névoa volumétrica"),
    through the same density the fog always had (two height layers, the mist's patches, the snow in
    the air, a haze), each step lit by the sky and by the sun where the shadow map lets it through,
    with a two-lobe Henyey-Greenstein phase: a tight glow round the sun and a broad brightening of
    the half of the sky it's in. Shafts, the dark under the crowns and the lit haze come out of the
    one march; each frame's steps are shifted for the upscaler to settle, and it's read back across
    depth edges without bleeding. Past 100 m the surfaces' fog integrates the same air analytically
    with the same phase, so the two meet without a seam. It replaces three's god rays pass and its
    blur (1.3 to 1.8 ms on the bench). The marched air is RDR2's near-field choice; a froxel grid
    (Crimson Desert's) waits on lanterns needing to light it.
  - Still to do: halos round lanterns in falling snow (the march lit by the lanterns too); the
    layers tuned per region so the ridges stand as flats one behind another.
- **B3. Indirect light.**
  - Occlusion of the land baked once from the heightmap: valleys darker, ridges open to the sky.
  - The sky's light held back where it can't reach.
  - A cheap bounce of light from the snow into the shade.
- **B4. Ground and rock.** Scree and snow-capped stones scattered near the camera (instanced and
  generated); strata and fine detail on the crags, projected from three sides (with step 6 of *The
  AAA pass*).
- **B5. Trees.** Heavier clumps of snow on the spruces' boughs; a better middle distance between the
  near meshes and the impostors.
- **B6. The lens.** First pass: AgX in place of Narkowicz's ACES fit (`gfx/post.ts`). The old
  curve pressed lit snow (two to four times middle grey) into one flat white, a large part of why
  our snow read flat beside RDR2's; AgX's longer shoulder keeps its gradients (snow at 3 and 6
  units reads about 0.86 and 0.93 on screen, where the old curve gave 0.98 to both). Given 1.3
  times the exposure, AgX puts middle grey where the old curve did, so the moods' exposures hold,
  and an eighth more saturation answers its paler colour. The user chose AgX; the old curve stays
  behind `T` under `H`, kept on purpose for its deeper blue night. Still to do: eye adaptation; bloom
  without a threshold; a subtle film grain (with step 8 of *The AAA pass*).
- **B7. The figures.** Step 7 of *The AAA pass*: normal and occlusion maps baked in Cycles, real
  mittens and hands, wet clothes darker.

### The AAA plan

Written December 2026, after the air and AgX, when the user judged the frame good but far below
the AAA references, and lifted the rule that everything be generated in code (AGENTS.md: the best
source that's ours to use wins). Goal: the most graphic quality the browser allows, measured
against `refs/` (RDR2's spruce valley, trench and Grizzlies; Crimson Desert's cliff and blizzard).

**Why we're short.** AAA isn't one effect. RDR2 and Crimson Desert stand on six things at once,
and we're weakest in the first three:

1. **Captured materials.** Their snow, rock, bark and wood are photographed from the real thing
   (photogrammetry) and shown at a high texel density: every surface carries the real world's
   micro-detail. Ours are noise in code, which reads as computer graphics at any quality.
2. **Light that holds together.** Bounce light (global illumination), crisp near shadows that soften
   with distance, occlusion at every scale, lanterns that light the air, a calibrated exposure and
   grade. Ours: one shadow map, a hemisphere and an environment map.
3. **Form at every scale.** Cliffs with strata and ledges, scree with a cap of snow on each stone,
   spruces under rounded loads of snow, log walls with notched corners. Ours: smooth domes, cones
   with white strips, boxes.
4. **Air and weather.** The marched air is a first step (B2); clouds are still a painted dome.
5. **People and motion.** Scanned or sculpted bodies, cloth, hair, motion capture.
6. **The camera.** Framing, eye adaptation, a graded look, a lens with character.

**What the browser gives us** (three r187, already installed): cascaded shadows
(`CSMShadowNode`), an irradiance probe grid (`LightProbeGrid`) and a light baker (`LightMapper`),
voxel cone traced GI (`VXGINode`) and screen-space GI (`SSGINode`), forward+ clustered lights
(`ClusteredLighting`), screen-space reflections (`SSRNode`), skin subsurface
(`MeshSSSNodeMaterial`), bokeh depth of field, 3D LUT grading (`Lut3DNode`), lens flare, film
grain, motion blur, KTX2 compressed textures (`KTX2Loader`), Draco and meshopt meshes. What it
lacks: hardware ray tracing (Crimson Desert's GI), mesh shaders (Nanite), async compute. Probes,
baking and screen-space light stand in for the first; LODs, impostors and GPU culling for the
second.

**Where assets come from** (each entered in `assets/LICENSES.md` before it ships):

- Poly Haven: CC0, photoscanned textures at 8K and up, scanned models (rocks, logs), HDRIs.
- ambientCG: CC0 scanned materials.
- Fab: its Standard licence covers any engine; its EULA is read for web redistribution before a
  Fab asset ships. Legacy Quixel downloads are Unreal-only and aren't used.
- MPFB2 (MakeHuman for Blender): CC0 bodies, the base of the survivor and villagers.
- Bought packs (spruces, conifers, clothing), only with a licence covering a web game on file.
- Our own Blender work: sculpts, bakes, kits; our generators where they're the best source.
- Never: another game's files (GTA VI's, RDR2's), MetaHuman (its licence is Unreal-only).

**The pipeline** (M1, built: `tools/blender/surfaces.py`, `gfx/surfaces.ts`). A list in the
script names each scan, its source (Poly Haven or ambientCG) and what it is; Blender headless
fetches the 2K sources once (cached, gitignored) and packs each into two layers: colour with its
occlusion multiplied in and its height in alpha, and its surface: the normal's x and y, levelled,
with the roughness beside them (a tiling scan's
slopes average out to flat; Poly Haven's snows came tilted 12 to 19 degrees). Khronos's `ktx` stacks
them into two KTX2 arrays, UASTC under Zstandard with mipmaps made there, beside `surfaces.json`
(layer order, real size in metres, mean colour and roughness) and the licence ledger
`assets/LICENSES.md`. three's KTX2 loader transcodes them to BC7 on desktop GPUs and ASTC on
phones, so twelve scans take about 84 MB of video memory (three took 130 uncompressed). The surface
array is at half the colour's size: a texel of it is still under a pixel a few metres off, and a
2K normal packs to over 4 MB a scan. Every scan costs a shader the same two textures, sampled at
its real size and divided by its mean colour, so it brings its variation and the game keeps its
calibrated tone. Download: about 64 MB for the twelve (UASTC holds these noisy scans' detail where
Basis's smaller ETC1S loses it: 43 against 29 dB on the soil). Still to come: models through the
same script, streaming by region. Budget: about 300 MB for the whole district.

**The steps**, in the order of what the eye gains for the work. Each is built, reviewed and pushed,
then played, as every pass here; each says its frame cost, and the performance steps (P) pay for
them as the budget (16.7 ms at Ultra, 1440p, RX 7600) asks.

*M. Materials: the largest single gain.*

- **M1. The pipeline and the licence ledger** (above), proven on one material.
- **M2. Snow, scanned.** Built (`gfx/terrain.ts`): Poly Haven's powder (`snow_02`) over the ground's
  snow, its trodden snow (`snow_01`) where the trails press, laid at their real two
  metres, turned off the world's axes and drifted by the slow noise so the repeat never lines up;
  their colour is the scan's variation over the mood's calibrated snow, their normal the snow's
  relief, and thin snow lies in the scan's hollows first. The glints, trails, drift banks and wind
  ripples sit on top. Then: ambientCG's wind-packed crust (`Snow008A`) on open ground that faces the
  wind and on the highlands, its dunes laid across the wind; Poly Haven's churned snow (`snow_03`)
  on the roads; and within 12 m of the eye, parallax occlusion over the snows' height (ten steps,
  `surfaces.ts` `parallax`, in a branch so the far ground pays nothing), each lump shading the snow
  behind it from the sun (six steps toward it, folded into the sun's shadow).
- **M3. Rock, scanned.** Built: Poly Haven's dark layered rock (`dark_rock_02`) from three sides
  (`surfaces.ts` `triplanar`, Golus's whiteout blend) on the land's steep faces (`gfx/terrain.ts`),
  the crags, boulders, slabs and graves (`gfx/flora.ts` `stoneMat`) and the mine's rock
  (`gfx/stone.ts` `makeCave`), its colour the scan's variation over each one's own grey, its relief
  the scan's; the rock and the ground meet by the rock's height, raggedly. Snow is decided from the
  rock's own relief, so it lies on every small shelf of a cliff with the dark face between (Crimson
  Desert's cliff, RDR2's Grizzlies). The procedural strata and their eight lookups are gone (the scan
  takes six). The ground's fragment stage was at sixteen textures with the scans, WebGPU's limit:
  the water's level and the ice moved to the vertex stage, leaving it at fourteen (thirteen since
  M5 dropped the coded stones).
- **M4. Bark and wood, scanned.** Built: Poly Haven's `pine_bark` on the spruces, `bark_brown_02`
  on the oaks, `rough_wood` on the dead trees and the village's logs, boards and trim (its grain
  turned to run along the walls), each from three sides in the shape's own frame (`gfx/flora.ts`
  `barkMat`, `gfx/village.ts`), so it stays on the trunk as the tree sways; moss in the furrows near
  the roots, snow caught on the plates.
- **M5. The rest of the ground.** Built (`gfx/terrain.ts`): `forest_ground_04` under every region's
  bare ground and the roads, `forest_leaves_04` for the forest's litter and under the crowns,
  `dry_river_pebbles` in the stream beds, on the roads and scattered, coming up through the soil by
  their own height; their normals replace the coded bump and stones. The river's bed seen through
  the water is the same pebbles, wet; the ice is ambientCG's `Ice003`, its plates' tone and the white
  planes of its old cracks (`gfx/water.ts`). Every scan's roughness is read per texel.

*L. Light.*

- **L1. Two cascades.** Built (`gfx/mood.ts`, `gfx/flora.ts`, `gfx/terrain.ts`). A near map drawn
  every frame over a box 40 m across the sun's way, centred 9 m ahead of the camera, with
  everything in it (the figures, the swaying crowns): 2 cm a texel at 2048. A low sun stretches each
  texel along its way over the ground by 1 / sin of its height (6.4 times at 9°), so the box is only
  as tall up the sun's way as 20 m of ground and 8 m of what stands on it need, and spends its texels
  there (4 to 7 cm on the ground along the sun's way, against 38 in the far map). Its filter is
  contact hardening (Fernando's PCSS: 8 taps find the blockers, 10 filter a disc 0.8 cm wide per metre
  between blocker and receiver, from 1.2 to 30 cm) with every tap compared at the receiver's own
  plane (Isidoro's receiver plane depth bias), so wide discs don't shadow ground the sun grazes. The
  far map stays held (95 or 120 m), its disc widened to 12 cm to meet the near one's penumbras; the
  near fades into it over the box's last fifth. Only the flora instances whose shadow can reach the
  box are drawn into it (laid first in each slot, `onBeforeShadow`), about a third of those near.
  Chosen over three's `CSMShadowNode` (three or four cascades fitted to the view, every one redrawn
  every frame): the CPU's 40 µs a draw makes each live cascade a few milliseconds, and the held map
  already serves the far ones. The marched air still reads the far map (its 100 m sit inside it).
  Not yet timed: the bench at viewpoints 6 and 7 says what the near map's draws cost.
- **L2. Occlusion at every scale.** Built. The land's sky: at load, for every 4 m of ground, along
  12 ways round, the highest the land rises within 270 m above the ground's own slope that way, the
  sky past it weighed as a flat receiver takes it (cos² of the horizon's height); about 50 million
  height reads, a fraction of a second (`gfx/textures.ts`, the canopy texture's G, so it costs no new
  binding). The ground, the grass and every flora instance read it per vertex into their occlusion
  (`gfx/terrain.ts`, `gfx/grass.ts`, `gfx/flora.ts` `at`): a valley floor between 30° walls takes
  three quarters of the overcast's light, a gully half, slopes and ridges all of it. The assets' own:
  the trees, the village and the survivor already carried theirs; the rocks now cast it from each
  vertex over the rock and the ground at its foot (`tools/blender/rocks.py`, 32 rays out to 1.6 m),
  the standing stones and graves darken toward their foot (`gfx/shapes.ts`). Occlusion reaches only
  the indirect light, and three turns it into specular occlusion (`PhysicalLightingModel`), so the
  shade stops shining. GTAO stays in the lens at 0.5 to 0.7 m, under the bakes' scale; it still
  multiplies the sun's light too (it's laid on the lit image), which a pass of depth and normals
  before the scene would cure. Left: the items and the ostrog's architecture carry no occlusion yet.
- **L3. Bounce light.** An irradiance probe grid round the camera, updated a few probes a frame:
  sunlit snow lighting the shade around it, the fire warming the walls near it, interiors lit
  through their windows. Screen-space GI for the last metre, if the budget allows.
- **L4. Local lights.** Forward+ clustered lights for every lantern, window and fire; the held
  lantern casting shadows (RDR2's lantern); lanterns lighting the marched air (halos in falling
  snow).
- **L5. Exposure and grade.** Eye adaptation from a luminance histogram (Unreal's rates: 3 stops a
  second brightening, 1 darkening); a 3D LUT per region, graded against the reference frames.

*F. Form.*

- **F1. Spruces and pines, rebuilt.** Built in Blender from scanned needle cards and bark (or a
  licensed pack as the base), snow-loaded variants with rounded clumps on each bough's upper face
  and the boughs drooping under them, a wind hierarchy (trunk, bough, twig), four LODs and
  octahedral impostors. Begun: each bough's snow is a rounded load over two fifths of its breadth,
  10 to 17 cm deep, its lumps rarely breaking (`tools/blender/trees.py` `snow_ridge`), where it was a
  narrow ridge of 7 to 12 cm, the white strips the eye read as drawn. The needles are still the
  atlas drawn in code (`gfx/textures.ts`); scanned sprays are the next of it.
- **F2. Rocks and cliffs as kits.** Scanned rock models placed where the world puts crags and
  boulders; a cliff kit with strata for the steep faces.
- **F3. Ground clutter.** Built in part: bare shrubs, hazel or willow, on one in three of the
  world's fern sites (the woods' understory; the ferns themselves lie flat under the snow): three
  variants of ten to fourteen straight stems fanning from a stool, arching a little, alternate twigs
  up their upper two thirds and twiglets off the longest (`tools/blender/trees.py` `shrub`, about
  6000 triangles near, 2400 from 10 to 18 m), drawn out to 35 to 65 m, swaying, the weathered wood
  scan on them and snow on their upper sides (`gfx/flora.ts`, the `fern` kind, `keep`). Twigs end
  at 1.4 cm across, as fine as stays steady under the upscaler a few metres off. Still to come:
  scree with a cap of snow on each stone, dry stalks, fallen branches, stumps; culled on the GPU.
- **F4. The land's shape** (`packages/world`): erosion that leaves ledges, outcrops and gullies at
  every scale where ours are smooth domes; a finer mesh near the camera.
- **F5. The village.** Izbas rebuilt in Blender: notched log corners, carved window frames, the
  roof's snow curling over the eave, icicles, lit interiors. Built in part: the logs already lock at
  the corners with their ends out and the windows wear carved, painted frames; now each slope of an
  izba's roof carries a blanket of snow a quarter metre deep in slow lumps, thinner toward the ridge
  and gone at the gable ends, its edge a rounded lip over the eave that sags a little, and under it
  icicles, mostly short, a few half a metre (`tools/blender/village.py` `roof_snow`; two material
  codes, snow 0.1 and ice 0.3, read by `gfx/village.ts`). Still to come: lit interiors, the porch's
  and shed's roofs.

*W. Weather and sky.*

- **W1. Volumetric clouds**, raymarched from a weather map (Horizon's Nubis, RDR2's cloud map), in
  place of the painted dome; their shadows sliding over the land (already analytic).
- **W2. The air, second pass.** Built in part (`gfx/air.ts`, `gfx/mood.ts`, `main.ts`
  `warmSnow`). The nearest four lights (your lantern, the fire, others' lanterns) light the marched
  air: each step's share of a lamp's inverse-square light integrated exactly along the ray (an
  atan of its closest approach), through the sun's phase, so a lantern is a smooth halo in the
  falling snow however coarse the steps; a lamp's intensity is three's, scaled as the sun's is in
  the air. The fog's banks and the mist's wisps are carried by the wind (a third and three fifths
  of its travel), and the mist thickens where the land closes round (the L2 sky bake: twice in a
  valley, three times in a gully; read per vertex on the surfaces). Still to come: fog over open
  water, and the fog stirred round the body.
- **W3. Snowfall.** Lit flakes, streaks at speed, near flakes soft in the lens, sheets of snow in
  the gusts.

*S. The snow's surface.*

- **S1. Trails.** A finer deformation map, soft rounded walls, a lip of clods, blue inside, packed
  snow darker (Batman: Arkham Origins, God of War Ragnarök).
- **S2. Snow on everything.** Built in part (`gfx/flora.ts` `placed`, `cap`): every rock, crag,
  standing stone and grave wears a pillow of snow as deep as the weather lays it (18 cm where all
  of it lies): its top pushed up in lumps, thinning to nothing down its shoulders, so it casts and
  silhouettes as snow, not a white stain. Still to come: logs, roofs' eaves, loot and the figures'
  shoulders; wet and melting by the fire.
- **S3. Snow's light.** Built in part: a lighting model (`gfx/snowlight.ts` `snowLit`) on the ground,
  every flora kind, the village, the ostrog's roofs and the banks' snow, which knows snow by its
  colour (bright and grey) and lights it as snow wherever it lies: the sky's light on it leans blue
  (kept 0.84, 0.95, 1.1 of red, green, blue, as light that wandered through snow; RDR2's shaded snow),
  and looking toward the sun the light its grains send forward lifts it (Barré-Brisebois's
  translucency on the sun's shadowed light, so only what the sun reaches glows). Light wrapped past
  the terminator was tried and left out: a shadow map darkens a form's far side by itself, so the
  wrap's light either dies in that shadow or, unshadowed, leaks into every cast shadow on ground the
  low sun grazes. The glints are one function (`snowlight.ts` `glint`), on the ground, the spruces'
  snow and the rocks' caps. Still to come: glints on the roofs' snow, the figures' snow.

*C. People.*

- **C1. The survivor and villagers, rebuilt.** MPFB2 bodies dressed in Blender (telogreika, ushanka,
  valenki, mittens), scanned fabric and leather, cloth simulated and baked, hair cards; skin with
  subsurface scattering. Begun: the boots, cut from the bare foot, showed its toes through the felt
  and leather; each boot's foot is now drawn out onto the hull of its own foot and eased into the
  shaft above the ankle, so it stands on a blunt last (`tools/blender/survivor.py` `boot`).
- **C2. Motion.** Motion capture for walking, wading, carrying; feet placed on the snow by IK; the
  pack and straps swinging; breath.
- **C3. Faces.** Blinks and expressions for the villagers in talk.

*K. The camera.*

- **K1. Framing.** Built (`player.ts`). Crimson Desert's play camera: close behind, a little above
  the head and right of it, the body left of centre (`BACK`, `SIDE`, `RISE`, the 62° lens in
  `stage.ts`); it hangs from a point that follows the head a beat late (0.09 s across, 0.16 s up
  and down, so the ground's bumps don't nod it: the body leads as it sets off and settles back as
  it stops, as a camera operator's would), draws back half a metre at a run, and drifts as a held
  camera does (three slow sines, a tenth of a degree, more at a run).
- **K2. The lens.** Built in part (`gfx/post.ts`, `graded`): the colours part toward the corners
  (red out, blue in, by the square of the distance from the middle: a few pixels at the very
  corner), motion blur from the upscaler's own motion vectors (seven taps along a third of the
  frame's travel, at most 2% of the screen: the camera's turns and anything quick smear a little,
  as a film shutter's would), and a film grain new each frame over the midtones (1.5% at grey, none
  in black or white). Still to come: bokeh depth of field in talk, a flare from the sun and lanterns.

*P. Performance, paying for the rest.*

- **P1.** The ground's shader paying only for what shows (built: *Where it stands*). **P2.** GPU culling and indirect draws for
  grass, clutter and flora. **P3.** Texture streaming and compression. **P4.** LODs and octahedral
  impostors everywhere. **P5.** The Quality mode (75% under the upscaler) for weaker GPUs.

**The order**, by what the eye gains: M1, M2, M3 (the world turns from drawn to real); L1, L2, L5
(light that holds together); F1, F2, F3 (form); W1, W2; L3, L4; S1 to S3; C1 to C3; F4, F5; K1,
K2. P steps whenever the frame passes its budget.

**C. Lock it in.**

- **C1. The presets.** Medium tuned on the Vega 8 itself: which backend its browser gives (WebGPU, or
  WebGL 2 where Linux lacks it; `H` shows it) and what fits in its budget. Ultra checked at 60 fps on
  the RX 7600.
- **C2. A Quality mode, optional.** Ultra's features at a 75% render scale under the temporal
  upscaler, as DLSS and FSR's Quality modes work: for weaker GPUs, off unless the user wants it.
- **C3. The budget written down.** The bench's tables for both machines and each pass's budget in
  *Frame budget*, replacing the old timings there.

Left out until the bench asks for them: GPU-driven occlusion culling, and baking the terrain's
shading into textures (a virtual texture). Either comes in only if A0 shows draw calls or the ground's
shader dominating the frame.

What can't be had in a browser today: hardware ray tracing, mesh shaders, async compute. The look
comes from art direction and the techniques above, not from the raw asset density of a studio
release; the references themselves hide most of their distance in fog.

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

### The first bench

A0's bench (`H`, then `B`), December 2026, on the dev machine: RX 7600, WebGPU, 2560x1440 at 100%,
Ultra with contact shadows on Finas (hence "custom"), dynamic resolution off. Milliseconds a frame;
"update" and "submit" are the CPU's (the game's update, and handing the frame to the GPU), the rest
the GPU's, pass by pass. The column three's inspector left unnamed is a pass drawn straight from a
mesh or a group, not a scene; it costs nothing measurable.

| view | fps | GPU ms | update ms | submit ms | draws | M tris | scene | Godrays | AO | TAAU | RTT | Bilateral Blur | Bloom | Gaussian Blur | SSS | Sharpen | Render Pipeline | overlay | ripples | unnamed | snow cover | sky light | shadows |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 44 | 3.92 | 2.34 | 13.34 | 180 | 11.29 | 0.05 | 1.29 | 0.76 | 0.48 | 0.28 | 0.26 | 0.22 | 0.16 | 0.13 | 0.11 | 0.10 | 0.04 | 0.03 | 0.00 | 0.00 | 0.00 | 0.00 |
| 2 | 46 | 7.26 | 2.39 | 12.36 | 122 | 9.37 | 2.99 | 1.52 | 0.74 | 0.46 | 0.27 | 0.25 | 0.20 | 0.15 | 0.14 | 0.11 | 0.08 | 0.30 | 0.03 | 0.02 | 0.00 | 0.00 | 0.00 |
| 3 | 51 | 3.85 | 2.30 | 12.99 | 141 | 9.54 | 0.01 | 0.59 | 1.27 | 0.46 | 0.28 | 0.26 | 0.23 | 0.17 | 0.19 | 0.14 | 0.15 | 0.04 | 0.02 | 0.02 | 0.00 | 0.00 | 0.00 |
| 4 | 58 | 10.15 | 2.14 | 11.65 | 114 | 9.21 | 6.84 | 0.67 | 0.72 | 0.49 | 0.25 | 0.28 | 0.20 | 0.14 | 0.26 | 0.11 | 0.09 | 0.04 | 0.02 | 0.04 | 0.01 | 0.00 | 0.00 |
| 5 | 46 | 4.39 | 2.38 | 12.93 | 149 | 9.89 | 0.41 | 1.61 | 0.56 | 0.47 | 0.27 | 0.25 | 0.21 | 0.16 | 0.12 | 0.09 | 0.08 | 0.04 | 0.02 | 0.08 | 0.00 | 0.00 | 0.00 |
| 6 | 46 | 16.69 | 2.37 | 11.95 | 146 | 10.20 | 13.37 | 0.70 | 0.91 | 0.44 | 0.27 | 0.25 | 0.20 | 0.16 | 0.16 | 0.09 | 0.07 | 0.04 | 0.02 | 0.00 | 0.00 | 0.00 | 0.00 |
| 7 | 51 | 14.19 | 2.41 | 12.79 | 162 | 11.00 | 10.38 | 1.57 | 0.62 | 0.42 | 0.27 | 0.26 | 0.21 | 0.15 | 0.09 | 0.09 | 0.08 | 0.04 | 0.02 | 0.00 | 0.00 | 0.00 | 0.00 |
| 8 | 50 | 3.80 | 2.26 | 13.38 | 133 | 9.27 | 0.02 | 1.35 | 0.58 | 0.47 | 0.29 | 0.25 | 0.23 | 0.18 | 0.11 | 0.13 | 0.13 | 0.04 | 0.03 | 0.00 | 0.00 | 0.00 | 0.00 |
| 9 | 46 | 3.58 | 2.55 | 13.50 | 150 | 10.02 | 0.01 | 1.13 | 0.60 | 0.49 | 0.26 | 0.26 | 0.20 | 0.14 | 0.12 | 0.08 | 0.07 | 0.18 | 0.03 | 0.00 | 0.00 | 0.00 | 0.00 |

Two readings to hold loosely. The scene pass's 0.01 to 0.41 ms at viewpoints 1, 3, 5, 8 and 9
can't be right for 9 to 11 million triangles at 1440p: its timestamps there are under-read (*The
second bench* says why), so the GPU total at those viewpoints is low. The shadows read 0 because the
map isn't redrawn while the camera stands still.

### The second bench

The same machine and settings, after `gfx/flora.ts` stopped re-uploading its instance buffers whole
(it uploads only the instances in view). Each pass's cell is now its GPU / CPU milliseconds; the CPU
column of a pass includes the passes drawn inside it, so RTT and Render Pipeline (the whole frame)
hold the scene's CPU time and don't add to it.

| view | fps | GPU ms | update ms | submit ms | draws | M tris | scene | Godrays | AO | TAAU | RTT | Bilateral Blur | Bloom | SSS | Gaussian Blur | Sharpen | Render Pipeline | overlay | ripples |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 50 | 3.68 | 1.91 | 8.14 | 180 | 11.29 | 0.05 / 5.80 | 1.18 / 0.07 | 0.70 / 0.08 | 0.47 / 0.11 | 0.27 / 7.97 | 0.24 / 0.26 | 0.21 / 0.79 | 0.12 / 0.06 | 0.15 / 0.13 | 0.10 / 0.05 | 0.11 / 8.14 | 0.04 / 0.37 | 0.02 / 0.08 |
| 2 | 50 | 7.46 | 1.99 | 9.09 | 122 | 9.37 | 3.02 / 6.66 | 1.47 / 0.07 | 0.86 / 0.07 | 0.46 / 0.11 | 0.27 / 8.91 | 0.25 / 0.27 | 0.19 / 0.84 | 0.24 / 0.07 | 0.15 / 0.13 | 0.10 / 0.06 | 0.09 / 9.09 | 0.32 / 0.39 | 0.03 / 0.08 |
| 3 | 61 | 3.83 | 1.85 | 8.72 | 141 | 9.54 | 0.01 / 6.21 | 0.58 / 0.08 | 1.26 / 0.08 | 0.46 / 0.10 | 0.29 / 8.54 | 0.26 / 0.30 | 0.22 / 0.86 | 0.19 / 0.07 | 0.17 / 0.15 | 0.15 / 0.06 | 0.17 / 8.71 | 0.04 / 0.40 | 0.02 / 0.07 |
| 4 | 70 | 9.64 | 1.79 | 9.57 | 114 | 9.21 | 6.37 / 7.25 | 0.61 / 0.07 | 0.79 / 0.08 | 0.48 / 0.11 | 0.24 / 9.39 | 0.27 / 0.25 | 0.20 / 0.78 | 0.26 / 0.07 | 0.13 / 0.13 | 0.11 / 0.06 | 0.09 / 9.56 | 0.04 / 0.38 | 0.02 / 0.06 |
| 5 | 52 | 4.23 | 2.07 | 9.54 | 149 | 9.88 | 0.36 / 6.78 | 1.56 / 0.08 | 0.57 / 0.08 | 0.46 / 0.12 | 0.27 / 9.35 | 0.25 / 0.36 | 0.21 / 0.92 | 0.11 / 0.07 | 0.16 / 0.13 | 0.08 / 0.07 | 0.07 / 9.54 | 0.04 / 0.44 | 0.02 / 0.08 |
| 6 | 50 | 16.60 | 2.08 | 8.41 | 146 | 10.21 | 13.31 / 6.08 | 0.69 / 0.07 | 0.90 / 0.07 | 0.43 / 0.11 | 0.27 / 8.23 | 0.25 / 0.26 | 0.20 / 0.77 | 0.16 / 0.07 | 0.15 / 0.12 | 0.09 / 0.06 | 0.08 / 8.39 | 0.04 / 0.37 | 0.02 / 0.07 |
| 7 | 58 | 13.97 | 2.02 | 8.44 | 162 | 11.00 | 10.19 / 5.88 | 1.53 / 0.08 | 0.62 / 0.08 | 0.42 / 0.12 | 0.27 / 8.27 | 0.25 / 0.27 | 0.23 / 0.89 | 0.10 / 0.07 | 0.15 / 0.13 | 0.09 / 0.07 | 0.08 / 8.45 | 0.04 / 0.44 | 0.02 / 0.06 |
| 8 | 53 | 3.85 | 1.92 | 10.29 | 134 | 9.28 | 0.06 / 7.69 | 1.35 / 0.09 | 0.57 / 0.08 | 0.48 / 0.12 | 0.30 / 10.07 | 0.25 / 0.29 | 0.23 / 0.86 | 0.12 / 0.08 | 0.17 / 0.14 | 0.13 / 0.06 | 0.14 / 10.25 | 0.04 / 0.42 | 0.02 / 0.07 |
| 9 | 53 | 3.52 | 2.20 | 8.50 | 151 | 10.04 | 0.06 / 6.02 | 1.09 / 0.07 | 0.59 / 0.08 | 0.49 / 0.11 | 0.26 / 8.30 | 0.25 / 0.27 | 0.21 / 0.84 | 0.12 / 0.08 | 0.14 / 0.12 | 0.08 / 0.07 | 0.07 / 8.48 | 0.15 / 0.39 | 0.03 / 0.07 |

(The passes that cost nothing measurable, the unnamed one, snow cover, shadows and sky light, are
left out.)

What it says:

- **The upload fix worked.** Handing the frame over fell from 11.7 to 13.5 ms to 8.1 to 10.3, the
  update from 2.1 to 2.6 ms to 1.8 to 2.2, and every viewpoint gained 4 to 12 fps.
- **The scene pass is most of what the CPU has left:** 5.8 to 7.7 ms of the submit, for 110 to 170
  draws, about 40 microseconds a draw. Part of it was meshes with nothing to draw: every flora mesh
  whose kind had no instance in view (graves and mushrooms far off, the far and impostor details up
  close) was still prepared each frame, its uniforms and bindings updated, and dropped only at the
  draw. They are hidden now when empty.
- **Why the scene's GPU time reads near zero by the water.** The water reads the frame behind it
  (`viewportSharedTexture` and `viewportDepthTexture` in `gfx/water.ts`), so three ends the scene's
  render pass to copy the frame, then begins it again with the same timestamp slots: only the part
  drawn after the copy is timed. Viewpoints 1, 3, 5, 8 and 9 see water. The copy itself is cheap;
  the reading is what's wrong. From now on the bench adds a *done* column, the time from the
  submit's start until the GPU finishes the frame, which no split can under-read.
- **The GPU now holds the frame.** At 50 to 53 fps a frame is 19 to 20 ms, while the CPU's update and
  submit come to about 10.5: the rest is the GPU, the scene pass first (13.3 ms at the mine's mouth,
  10.2 in Chernolesye, and by the frame rate about as much at the water's viewpoints). The lens
  comes to about 3.5 ms, inside its 3 ms budget but for the sun shafts (up to 1.6 ms) and occlusion
  (up to 1.3).

### The third bench

The same machine and settings, with empty flora meshes hidden. *Done* is the time from the submit's
start until the GPU finishes the frame.

| view | fps | GPU ms | done ms | update ms | submit ms | draws | M tris | scene |
|---|---|---|---|---|---|---|---|---|
| 1 | 50 | 3.65 | 74.88 | 1.97 | 7.33 | 180 | 11.29 | 0.05 / 5.11 |
| 2 | 51 | 7.17 | 75.25 | 1.74 | 5.94 | 122 | 9.37 | 2.97 / 3.68 |
| 3 | 63 | 3.68 | 60.00 | 1.67 | 6.62 | 142 | 9.55 | 0.05 / 4.42 |
| 4 | 82 | 9.43 | 45.29 | 1.48 | 5.28 | 114 | 9.19 | 6.09 / 3.10 |
| 5 | 53 | 4.19 | 70.59 | 1.79 | 6.81 | 149 | 9.88 | 0.35 / 4.59 |
| 6 | 50 | 16.71 | 75.32 | 1.80 | 6.53 | 146 | 10.20 | 13.39 / 4.28 |
| 7 | 59 | 13.67 | 64.10 | 1.82 | 7.05 | 162 | 11.00 | 9.83 / 4.74 |
| 8 | 57 | 3.75 | 66.45 | 1.70 | 6.45 | 133 | 9.27 | 0.02 / 4.24 |
| 9 | 53 | 3.42 | 70.59 | 2.06 | 7.19 | 150 | 10.02 | 0.01 / 4.91 |

(The lens's passes read as in the second bench, within a few hundredths.)

- **The CPU is out of the way.** The submit fell again, to 5.3 to 7.3 ms, the scene's share to 3.1
  to 5.1; the frame rate barely moved, so the GPU holds every viewpoint.
- **Frames queue up behind the GPU.** *Done* is about 3.7 frames long at every viewpoint (75 ms at
  50 fps, 45 ms at 82): the game runs three to four frames ahead of the screen, so what the hands do
  shows up 45 to 75 ms late. A limit on the frames in flight cuts that (A7).
- **The scene pass is the target:** 10 to 16 ms of a 20 ms frame. Where it goes inside comes from
  the bench by part (`N`), the last bench before the work: each part of the world hidden in turn,
  with the water hidden throughout so the scene's timestamps hold whole.

So the order: A1 now (it doesn't wait on numbers), then what the bench by part puts first on the
scene pass, A4's reach and A6's overdraw by its findings.

### The bench by part

The last bench before the work (`N`), same machine and settings, the water hidden throughout. Each
cell is the GPU time the frame saved with that part hidden, in milliseconds.

| view | fps | GPU ms | terrain | grass | oak near | oak far | oak impostors | pine near | pine far | pine impostors | dead | reed | rock | crag | stone | grave | shroom | buildings | figures |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 61 | 14.36 | 2.27 | 1.94 | 2.14 | 0.26 | 0.11 | 0.29 | 0.12 | 0.08 | 0.06 | 0.07 | 0.17 | 0.20 | 0.07 | 0.03 | 0.06 | 0.83 | n/a |
| 3 | 58 | 12.85 | 2.45 | 4.38 | 2.76 | 2.72 | 2.74 | 2.75 | 2.76 | 2.79 | 2.75 | 2.74 | 2.76 | 2.97 | 2.72 | 2.72 | 2.78 | 3.38 | 2.19 |
| 4 | 82 | 10.23 | 1.75 | 2.47 | 0.77 | 0.77 | 0.76 | 0.76 | 0.81 | 0.87 | 0.83 | 0.78 | 0.80 | 0.92 | -0.56 | 0.47 | 0.72 | 2.18 | 0.95 |
| 5 | 56 | 15.75 | 5.03 | 3.77 | 1.74 | 1.73 | 1.67 | 1.99 | 1.80 | 1.88 | 1.72 | 1.70 | 2.32 | 2.68 | 2.38 | 2.46 | 2.47 | 2.89 | 0.94 |
| 6 | 47 | 19.12 | 8.87 | 3.92 | 2.30 | 2.16 | 2.15 | 2.94 | 2.25 | 2.39 | 2.32 | 2.27 | 2.25 | 2.61 | 2.25 | 2.34 | 2.33 | 3.37 | 0.53 |
| 7 | 36 | 18.20 | 4.61 | 5.06 | 5.14 | 4.47 | 4.24 | 4.17 | 4.19 | 4.18 | 4.20 | 4.20 | 4.20 | 4.48 | 4.14 | 4.23 | 4.17 | 4.57 | 4.53 |
| 8 | 66 | 13.05 | 3.05 | 3.47 | 1.54 | 1.56 | 1.74 | 1.69 | 1.70 | 1.72 | 1.69 | 1.72 | 1.71 | 2.33 | 1.68 | 1.71 | 1.73 | 1.88 | 1.02 |
| 9 | 67 | 12.55 | 2.47 | 3.50 | 1.64 | 1.66 | 1.61 | 1.71 | 1.62 | 1.64 | 1.62 | 1.58 | 1.66 | 2.50 | 1.62 | 1.67 | 1.64 | 2.38 | 0.58 |

(Viewpoint 2 drew no frames while it was measured, the tab most likely hidden; it's left out.)

How to read it: at most viewpoints every part "saves" about the same 1.5 to 4 ms, graves and
mushrooms included, which can't be their cost. The frame was slower while its baseline was taken,
just after the move, than a second later; that common amount is the floor to subtract. Viewpoint 1
has no floor and reads directly.

- **The ground is the largest part:** 2.3 ms in the open (viewpoint 1), 3 to 7 over the floor in the
  woods and at the mine's mouth. Its shader fetches about 45 textures a pixel, every one of them
  even under full snow, where the bare ground, the rock's three projections and the stones don't
  show.
- **The grass is second:** about 2 ms. Its vertex shader ran for every clump of a 290 by 290
  lattice round the camera, behind it too, about 7.5 million vertices a frame (most of the 9 to 11
  million triangles the bench counts), though most cells stand empty.
- **The near oaks:** about 2 ms where they stand (viewpoint 1): their leaf cards (A6).
- **The buildings:** about 1 ms.
- **Everything far is cheap:** far trees, impostors, rocks, crags and small props each under half a
  millisecond. So A4's reach, cutting far detail, would buy little; the time is near, in the
  ground, the grass and the leaves.

What was done with it, without changing what's drawn:

- **The grass covers only what the camera sees** (`gfx/grass.ts`): its lattice a square 1.6 reaches
  across, half a reach ahead of the camera, instead of 2 reaches round it: 36% fewer clumps.
- **Occlusion and contact shadows settle under the upscaler** (`gfx/post.ts`): they now shade the
  scene before the temporal upscaler, so their noise, turned each frame, averages out like the edges
  do. Laid over the settled image, as before, it stayed the pepper of dark dots on the snow, and the
  blur over the contact shadows only smeared it. Settled over frames, the occlusion takes half the
  samples a frame, and the contact shadows drop their blur.

Next on the GPU: A6's leaf cards. (The ground's shader pays only for what shows since P1, *Where it
stands*.)
