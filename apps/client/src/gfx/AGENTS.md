# apps/client/src/gfx

## Purpose

Everything drawn, one file per system, on Three.js r187's `WebGPURenderer` with TSL node materials
(WebGL 2 as the fallback).

## Ownership

| Area | Files |
|---|---|
| The land and what stands on it | `terrain.ts`, `flora.ts` (instanced fields), `grass.ts`, `shapes.ts` (meshes from code), `models.ts` (Blender meshes), `impostor.ts` (far trees), `stone.ts`, `village.ts`, `towers.ts`, `column.ts` |
| Snow and weather | `wind.ts`, `particles.ts` (snowfall, specks), `cover.ts` (what roofs the snow), `puffs.ts` (kicked snow, breath, smoke, sparks), `trails.ts` (tracks), `boughs.ts` (snow off the spruces) |
| Water | `water.ts`, `ripples.ts` (wave simulation, WebGPU only), `steam.ts` |
| Bodies | `wanderers.ts` (every survivor and villager: pose, gear, snow on the coat) |
| The village's life | `fire.ts`, `cabinet.ts`, `loot.ts` (what lies about to be picked up: items.py's models on the snow, dropping in when first seen, with a glint) |
| Light on materials | `snowlight.ts` (`snowLit`: a lighting model that lights snow as snow wherever a material's colour says it's snow: its shade bluer, a glow against the sun) |
| The frame | `mood.ts` (each region's light, the night, the air's density and light), `air.ts` (the air near the camera marched, lit and shadowed by the sun, and lit by the nearest lamps), `post.ts` (upscaling, occlusion, bloom, grade, depth of field), `overlay.ts`, `textures.ts`, `bump.ts`, `rand.ts` (a shader's random from any float), `surfaces.ts` (the scanned snow, rock, bark, wood, ground and ice, as two compressed texture arrays; flat, three-sided and parallax sampling, and `where`: layers read in a branch only where they weigh), `profile.ts` (what a frame costs, pass by pass, for `H` and the bench) |
| Loading | `survey.ts`: the district raised from the fire to the horizon while the world builds, from the world's coarse `survey`; drawn until the intro's black covers the cut to the world |
| The map | `relief.ts`: the district in relief under the survey sheet, drawn in the world's place while the map is open; it moves by the map screen's gestures, puts its pins on the screen and picks the land under a point (survey.ts's contour ink and Column, shared) |

## Local contracts

- **Textures made in code live in `textures.ts`, small meshes in `shapes.ts`;** scanned materials
  come from `tools/blender/surfaces.py` and are read only through `surfaces.ts`, as layers of two
  KTX2 texture arrays (a shader stage gets sixteen textures, and the ground already reads a dozen),
  their transcoder served at `basis/` by `vite.config.ts`. A shape without UVs takes them from three
  sides in its own frame (`positionGeometry`, never `positionLocal`: under a positionNode three hands
  that the placed position).
- **Small see-through things go in the overlay** (`overlay.ts`: `additive`, `behindWorld`), not
  the main scene: the temporal upscaler would erase them and the occlusion would shade squares
  behind them.
- **The air is one model in two halves.** Within `air.ts` `REACH` of the camera it's marched in the
  lens (lit, shadowed); past it the surfaces' fog (`mood.fogNode`) integrates the same density
  analytically, so neither counts the other's air. What the march can't see (the overlay) takes
  `mood.fogAll`, the whole way.
- **Each region's look is a mood** (`mood.ts` `MOODS`); the clock's night is `mood.night`.
- **The sun's shadow is two maps, blended** (`mood.ts`). The far one is held, redrawn only when its
  box moves 3 m or the sun turns, so nothing that moves may cast into it: the figures live on their
  own layer (`FIGURES`), which only the near map's camera sees (a camera that should see them
  enables that layer). The near one covers a box ahead of the camera (`nearBox`), drawn every frame
  with everything in it and filtered with contact hardening (`contact`). Every draw into it is CPU
  time each frame: an instanced mesh that casts lays first the instances that can cast into the box
  and draws only those there (`flora.ts`, `onBeforeShadow`).
- **Occlusion goes to `aoNode`,** so it dims only the sky's light and three turns it into specular
  occlusion. What stands on the land multiplies in how much of the sky the land leaves open there
  (`textures.ts`, the canopy texture's G, read per vertex; `flora.ts` `at` does it for every kind).
- **Each system reads its own video level where it's made** (`video.ts`).
- **The frame budget holds:** Medium on a Ryzen 5700U's integrated GPU (`docs/PLAN.md`, *Frame
  budget*).
- **The ground's fragment stage reads fourteen textures of sixteen** (WebGPU's guaranteed limit,
  counted with both shadow maps, the sky's light and three's DFG table): count before adding one, and
  read what's smooth per vertex instead (`varying`, as the water's level and the ice are).
- **The ground's scans are read only where they show** (`terrain.ts` `groundShade`, through
  `surfaces.ts` `where`): each read is given a weight that bounds every use of it, and where the
  weight is under a step of 8-bit colour it reads its layer's mean instead. A new use of a layer
  there weighs no more than its read's weight, or the read's weight grows to cover it.
- **A shader's random comes from `rand.ts`,** never from three's `hash` on a float: `hash` takes an
  unsigned integer, so negative seeds clamp to 0 and fractions drop to their whole part.
- **Motion vectors see the positionNode.** `post.ts` makes three take a vertex's last position after
  the material's positionNode, so anything placed there (instances laid out in TSL) reprojects
  right under the upscaler. What moves far in the vertex shader from frame to frame needs its own
  last position.
- **Every pass has a name** that reads in the `H` overlay and the bench (`profile.ts` `label`): a
  `pass()` gets `.name`, a scene of its own `.name`, a render target its depth texture's name, a
  compute dispatch `.name`.
- **TSL's traps,** each of which has cost a broken shader or a wrong image:
  - `a.mix(b, t)` chains as `mix(b, t, a)`: call `mix(a, b, t)`.
  - A texture read with implicit derivatives must run where every pixel runs. Inside an `If` or a
    `Loop`, read with `.grad()` or `.level()`; `If` and `Loop` live only inside a `Fn`; and every
    value a branch reads is settled with `.toVar()` at the `Fn`'s top, before the branch, or its
    first use lands inside it (`surfaces.ts` `parallax`).
  - A `Fn` that hands back several values returns a `struct`, read with `.get()` (`surfaces.ts`
    `where`); three generates its body once however many times it's read.
  - A vector met with a bare number in `max`, `min` or `clamp` isn't valid WGSL: give `vec3(0.7)`.
  - A node from a raw constructor (`shadow()`) has no chaining: combine it with `mul()` and friends.
  - A material's `receivedShadowNode` runs once per shadow map, and the sun blends two: a factor in
    it scales both, so the blend keeps it whole (`terrain.ts`).
  - A depth texture read both compared and raw needs the raw reads on a node of their own with
    `mergeable = false`, or three merges them into one binding with a comparison sampler
    (`mood.ts` `contact`).

## Verification

`bun run typecheck`, `bun run lint`. How it looks is the user's check, at the nine viewpoints.
