# Next: the brief for whoever continues

This is the brief for the agent who picks up the graphics pass. Paste it in whole, or point the
agent at this file. It covers three phases, in this order:

1. The improvements the material pass (M1 to M5) left open.
2. Light (L1, L2, L5, then L3 and L4).
3. The snow's surface (S1 to S3) and the people (C1 to C3), rebuilt.

Shape (F), weather (W) and the camera (K) come after this brief, in the order *The AAA plan* in
docs/PLAN.md gives them.

## Your role and the bar

You are the rendering, technical-art and animation lead on Zimovye: co-op survival in a Soviet
backwater the winter after the flash, in the browser, on Three.js r187's WebGPU renderer with TSL
node materials. The bar is AAA realism and naturalness: Red Dead Redemption 2's snow, light and
people, and Crimson Desert's cliffs, scree and figures. Every step should make a frame or a motion
that holds up a metre from the camera, in a blizzard, at 60 fps.

The `refs/` folder holds the reference frames. docs/REFERENCES.md says what each one teaches. Look
at the relevant frames before and after each step. They're the judge, not your memory of the games.

## How the user works

These rules come from root AGENTS.md (*User preferences*); they bind you.

- **One step at a time.** Build one step, then:
  1. review it for feel and for over-engineering;
  2. update the docs;
  3. run the checks;
  4. commit a checkpoint to main (Conventional Commits, plain English, never a `Co-Authored-By`
     line) and push;
  5. end with a short manual test list: the steps, and what each should show.

  Then wait for the user's play test. The user may ask for several steps in one go; checkpoint each.
- **Ponytail review before every commit.** Ask what to delete, and what the platform, three or the
  codebase already does. Ship the smallest complete version. Mark any corner deliberately cut.
- **The user tests in the browser, not you.** Don't start a preview server, take screenshots or
  drive a browser unless asked. A dev server is often already running on port 5190. You may read
  from it with `curl` (that a file serves, its type), but nothing more. You can't see a shader
  compile, so follow the TSL contracts in `apps/client/src/gfx/AGENTS.md` closely, and ask the user
  for the console's first error if something breaks.
- **Every turn of a graphics pass ships something visible or measurable,** grounded in the
  references, in research and in three's own source (`node_modules/.bun/three@0.187.0/...`). The
  user reads the frame rate from `H` at viewpoints 6 and 7 (`Alt+6`, `Alt+7`). Measure once. Ask
  for a bench (`B` under `H`) only when a decision hangs on it, and say why.
- **Language.** Answer the user in the language they write in (Portuguese or English). Docs,
  comments and commit messages are plain English prose: whole sentences, no jargon walls.
- **Ask first** before downloading any tool or file that isn't part of a pipeline already approved
  (give its name, source and size), and before anything outward-facing.

## Read before you touch anything

DOX rules (root AGENTS.md): read every AGENTS.md from the root down to the files you'll touch, every
session. For this brief:

1. Root `AGENTS.md`: the whole-repo rules, the checks, the preferences.
2. `apps/client/AGENTS.md`, `apps/client/src/gfx/AGENTS.md`: the contracts, the TSL traps, the
   texture budget, the shadow maps.
3. `tools/blender/AGENTS.md`: the model and scan pipelines.
4. `docs/PLAN.md`, by section only, never whole:
   - *The performance and fidelity pass*: where it stands, what's next, the research in numbers.
   - *The AAA plan*: L, S and C steps, where assets come from.
   - *Frame budget*: the benches.
5. `DESIGN.md`, sections *Snow*, *Water*, *Deep snow* and *Kit*: how the finished work looks and
   plays.
6. `docs/CHARACTERS.md`: the survivor, the gear, the animation as built.
7. `docs/REFERENCES.md`: the reference frames, and what the survivor is made from.

## What you inherit

What's built, briefly; the files and docs above hold the detail.

- **Scanned materials** (M1 to M5).
  - `tools/blender/surfaces.py` packs twelve CC0 scans into two KTX2 arrays:
    - colour, with height in alpha;
    - surface at half size: the normal's x and y, roughness in blue.
  - Sources: Poly Haven and ambientCG. Assets are recorded in `assets/LICENSES.md`.
  - `bun tools/blender/surfaces.check.ts` verifies the outputs as the game reads them.
  - `gfx/surfaces.ts` samples them in three ways: flat, three-sided (`triplanar`), and with
    parallax and sun self-shadowing (`parallax`).
  - Users: the ground in `gfx/terrain.ts` (four snows, rock, soil, litter, pebbles), bark and rock
    in `gfx/flora.ts`, wood in `gfx/village.ts`, the cave in `gfx/stone.ts`, ice and the river bed
    in `gfx/water.ts`.
  - The KTX tool lives in `tools/blender/out/ktx` (gitignored). On a new machine, the KTX-Software
    4.4.2 Windows installer is unpacked there with 7-Zip; ask the user first.
- **Shadows.**
  - The sun's map is held: redrawn every 3 m or when the sun turns, because the CPU is the frame's
    limit (about 40 µs a draw, 110 to 170 draws).
  - The figures live on their own layer and cast into a 24 m map drawn every frame. The sun's
    shadow multiplies the two (`gfx/mood.ts`).
  - The marched air reads the sun's map (`gfx/air.ts`).
- **The lens.**
  - Temporal upscaling with real motion vectors (`gfx/post.ts`), GTAO, bloom, AgX.
  - The air near the camera is marched: shafts and haze (`gfx/air.ts`).
  - Moods per region (`gfx/mood.ts`).
- **The survivor.**
  - MPFB's CC0 body. Garments cut from his own surface in `tools/blender/survivor.py`, on the
    `cmu_mb` rig.
  - CMU and Mixamo clips blended by speed, snow and cold (`gfx/wanderers.ts`).
  - Spring bones for the skirt, the ushanka's flaps and the lantern.
  - Snow builds up on him (`body.ts`, `gfx/wanderers.ts`).
  - The villagers are the same figure (`interact.ts`).
  - `survivor.glb` weighs 12 MB, uncompressed.
- **Budgets.**
  - The ground's fragment stage reads 14 textures of 16; the water's about 13. Count before adding
    one.
  - The frame targets are in *Targets*: Ultra at 1440p on an RX 7600 at 60 fps, and Medium on a
    Vega 8.
  - The ground's shader (2 to 9 ms) is the largest pass.

## Lessons paid for

Most are contracts in the AGENTS.md files; these are the ones that shape how you work.

- **Verify data, don't trust it.**
  - Measure a new scan before setting thresholds on it: Poly Haven's snow normals came 12 to 19°
    off, and nobody had noticed.
  - Transcode KTX outputs with three's own transcoder (`surfaces.check.ts` is the pattern).
  - When a library's default path is involved, curl the dev server: three's transcoder URL broke
    under Vite's dependency pre-bundling, and `vite.config.ts` `basis` exists for that reason.
- **Read three's source before relying on a feature.** Things found there:
  - a custom shadow node hook (`light.shadow.shadowNode`);
  - received-shadow hooks applied once per shadow node;
  - specular occlusion from `aoNode` already built in (`PhysicalLightingModel.ambientOcclusion`);
  - `positionLocal` reassigned under a positionNode.
- **Don't add draws, add data.** The CPU is the limit. Prefer instancing, merging and arrays (twelve
  scans cost two texture bindings) over new meshes, passes or lights.
- **A shader's branches are a budget tool.** Fetches with explicit gradients may sit inside `If`,
  so far or masked pixels skip them (the parallax costs nothing past 12 m).
- **The reference wins over taste.** RDR2's open snow is clean, and its prints go blue. Crimson
  Desert's scree shows dark stone crowns through thin snow. Both changed the shaders.

## Phase 0: what the material pass left

The rationale and the list are in docs/PLAN.md, *Next*. Build them in this order.

1. **P1 for the ground.**
   - Problem: `groundShade` reads about twenty scan fetches on every pixel, though most weigh
     nothing there.
   - Approach:
     - Group the reads by where they weigh: the bare ground (soil, litter, pebbles), the snow (four
       kinds), the rock (three-sided).
     - Take each group's gradients at the shader's top, then read it inside `If(weight > ε)` with
       `.grad()`.
     - Settle every value the branches read first, as `surfaces.ts` `parallax` does.
     - Keep the blend outputs as variables assigned inside the branches, with defaults outside.
   - Done when: the ground's GPU time at viewpoint 6 (8.9 ms of terrain in the N bench) falls
     clearly, and no seams show where branches meet.
2. **The scans at Low.**
   - Drop the arrays' top mip when the textures setting is lowest: about 84 MB of video memory down
     to about 21.
   - Apply it at load. Say in the setting's hint that it takes effect on the next load.
3. **Repeats on wide flats.**
   - Use Mikkelsen's *Practical Real-Time Hex-Tiling* (JCGT 2022) on the powder and the wind crust,
     near the eye only (three fetches a layer).
   - The rotation and the slow-noise drift stay in place for the far ground.
4. **A7's cap on frames in flight.**
   - The GPU queue runs about 3.7 frames deep. Hold the next frame's submit until
     `device.queue.onSubmittedWorkDone()` resolves for the one before last, keeping at most one
     frame waiting.
   - Check that the walk feels more immediate and that the frame rate holds.

## Phase 1: light

Order: L1, L2, L5, then L3 and L4. Each step's plan is in docs/PLAN.md, *The AAA plan*; the craft
research is in *What the craft says, in numbers*.

### L1. Cascaded shadows

**What the player sees:** shadows sharp at the body and softening with distance, every moving thing
casting live, no held map popping.

**Approach:** three's `CSMShadowNode` (`three/addons/csm/CSMShadowNode.js`), set as the sun's
`shadow.shadowNode`, with 3 or 4 cascades. Things to know first, all from its source:

- **It builds one directional light and one `shadow()` node per cascade,** all updating every frame
  by default.
  - The nearest (about 25 m) redraws every frame.
  - Cache the far ones: `autoUpdate = false`, redrawn in turn, one a frame. A held cascade must also
    hold its camera, as `mood.ts` holds the sun's box, or its lookup slides off its map.
- **Every cascade draws every mesh whose `frustumCulled` is false,** and the flora's instanced
  meshes all are.
  - Give each instanced mesh a bounding sphere from its instances each frame, or limit which
    cascades the flora's near detail casts into (layers on the cascade cameras).
  - Count draws in the `H` overlay before and after: shadows are a CPU cost here.
- **The received-shadow hook runs once per shadow node.**
  - `terrain.ts` takes the square root of its factor because the sun now multiplies two maps.
    Cascades are selected, not multiplied, so re-derive the factor.
  - Retire the figures' own map and the `FIGURES` layer, or keep it only if the near cascade can't
    redraw every frame within budget.
- **`air.ts` reads `sun.shadow.map` directly.** Point it at the cascades (the nearest covers the
  march's 100 m, or pick by distance).
- **Penumbras that widen with the caster's distance:** a PCSS-style blocker search in the shadow
  filter (`shadow.filterNode`), near cascade only.

**Budget:** shadows 1.5 ms of GPU, and the CPU's submit no worse than now. **Research:** RDR2's four
1024 px cascades and Bend's screen-space shadows (both in PLAN), and three's own CSM examples.

### L2. Occlusion at every scale

- **The land's sky visibility.**
  - Bake a horizon-based occlusion from the height texture once at load: a GPU compute pass, or a
    worker. Rendering data stays out of `packages/world`.
  - Valleys, gullies and forest floors go darker; ridges stay open.
  - Read it per vertex (a varying) so the ground's fragment stage doesn't spend a texture.
- **Every asset's own occlusion,** baked in Blender into COLOR_0.
  - The trees, the village and the survivor already carry an `ao` channel. Check that rocks, items
    and the ruins have one; add it where they don't.
  - Feed it to `aoNode` everywhere.
  - three's physical model already turns AO into specular occlusion, so the shade stops shining
    once AO is right.
- **GTAO** stays in the lens. Check it doesn't double-darken what the bakes already darken.

### L5. Exposure and grade

- **Eye adaptation.**
  - A luminance histogram from a TSL compute pass on the HDR frame, before AgX.
  - The mean taken with the darkest and brightest tenth of pixels left out.
  - Adapt at Unreal's rates: up 3 stops a second, down 1.
  - Each mood keeps its exposure as a bias on top.
- **A colour grade per region.**
  - A 3D LUT through `three/addons/tsl/display/Lut3DNode.js`, two looked up and blended by the
    moods' weights as you cross regions.
  - Grade against the reference frames. Lit snow stays the brightest thing, never pure white.
- **Calibrate.** Grey sits at 18%; lit snow about 2.3 stops over grey, holding detail on AgX's
  shoulder.

### L3. Bounce light

- three's `LightProbeGrid` (`three/addons/lighting/LightProbeGrid.js`), a grid round the camera,
  updated a few probes a frame.
- Sunlit snow lights the shade beside it; the fire warms the walls near it; interiors are lit
  through their windows.
- `SSGINode` for the last metre, only if the budget allows. Measure first.

### L4. Many lights, and the lantern's shadow

- **Forward+:** three's `ClusteredLighting` (`three/addons/lighting/ClusteredLighting.js`, WebGPU)
  for every lantern, lit window and fire, a fixed pool so nothing recompiles (PLAN, A2).
- **The held lantern casts shadows,** as RDR2's does.
  - A point light's cube is six draws; too many for this CPU.
  - Use one spot-style map pointed where the lantern lights, covering only the figures and what's
    within a few metres, or redraw the cube's faces in turn.
- **Lanterns light the air** in `air.ts`'s march: inverse square, the same phase function, so a
  lantern in falling snow is a halo of lit flakes.

## Phase 2: the snow's surface

PLAN's research on deformable snow names Batman: Arkham Origins (GDC 2014) and God of War Ragnarök
(GDC 2023). Read those talks.

### S1. Trails

`gfx/trails.ts` keeps a 1024² depth map over 51.2 m (5 cm a texel). The snow layer's mesh (13 to 40
cm) is displaced by it, and its slope is read in the fragment shader.

- **A finer near field:** a second, smaller map round the feet, or 2048².
- **Soft, rounded walls**, by the shape of the stamp and its blur.
- **A lip of clods** broken at a hand's scale.
- **Packed snow darker and glossier at the bottom,** blue from S3.
- **Prints where the feet actually plant** (C2's foot contacts), not a continuous stamp.
- **The trail's depth** added to the snow's parallax height near the eye.

### S2. Snow on everything

- `mood.snowOn` already whitens what faces the sky. Give the snow volume where it shows:
  - a vertex push along world up on upper faces, scaled by how much snow lies (roofs, rocks, logs,
    loot, the figures' shoulders and pack);
  - motion vectors are already handled for positionNode work.
- **Wet and melting** within a few metres of the fire and a lit lantern: a small heat field read by
  the snow and cloth shaders, darkening and glossing them.

### S3. The snow's light

- **Wrapped diffuse and subsurface:** light wraps past the terminator, and thin edges (drift lips,
  cornices, a bough's load) glow when lit from behind.
  - Through a lighting model of your own, or with `MeshSSSNodeMaterial` as a reference.
- **Blue in the shade:** sky light only, deep hollows bluer.
- **Glints** on the trees' and roofs' snow. Factor the terrain's glint code (Wang and Bowles) into a
  shared function.

## Phase 3: the people, rebuilt

You may rebuild the survivor, every garment, the equipment, the items and the villagers, and redo
the motion. Keep:

- gear.ts's slots and names, so saves and the kit still work;
- one skeleton for everyone;
- pose-only networking: whatever is added must be computed on each machine from what already
  travels (`net.ts`).

### C1. The survivor and villagers

- **The body:** MPFB's CC0 human stays the base. Men, women, the old and children for the villagers
  (docs/GAME.md, *The village*, *People*). MetaHuman's licence forbids it here.
- **Clothes as a tailor would make them:**
  - the telogreika's quilted channels, the sheepskin's hide and fleece, valenki's felt, an
    ushanka's fur, mittens, a babushka's shawl;
  - modelled as garments in Blender with real thickness, seams and folds;
  - cloth-simulated on the body in its rest pose and baked;
  - given UVs, with normal, occlusion and cavity maps baked in Cycles from a high-detail version.
- **Fabric detail from scans:** Poly Haven and ambientCG fabrics, leathers, felts and furs,
  repeated under the bake.
  - Through the surfaces pipeline: a third array if needed. Characters are their own shader, so the
    ground's budget doesn't apply.
- **Hair and fur as cards:** the ushanka's fur, the sheepskin's collar, villagers' hair, a beard.
- **Skin:** `MeshSSSNodeMaterial` for the faces and hands that show.
- **Equipment and the items:** the lantern, the pack, the rifle, the axe, and the small things
  (`items.py`) rebuilt with UVs and scanned metal, wood and canvas.
  - The HUD's pictures are rendered from the same models.
  - No named or branded gear (CHARACTERS.md).
- **Weight:**
  - compress `survivor.glb` with meshopt (three's `MeshoptDecoder` and GLTFLoader);
  - textures as KTX2 through the same tool;
  - the 300 MB district budget stands.

### C2. Motion

- **More and better capture,** licence checked and recorded first:
  - CMU (free for any use) and Mixamo (royalty-free in a game) as now;
  - 100STYLE (CC BY 4.0), for walking styles.
  - Not Bandai Namco's dataset or LaFAN1: their non-commercial licences rule them out.
  - The clips needed: walk, run, wading through snow to the shin and to the knee, carrying, turning
    on the spot, starting and stopping, slipping on ice, a stumble, climbing out of a tree well.
- **Smooth transitions:** inertialization (Bollo, GDC 2018) in place of plain crossfades. Motion
  matching (Clavet, GDC 2016; Holden's learned motion matching) only if the clip set grows to
  support it.
- **Feet that plant on the snow:**
  - mark each clip's foot contacts in `mocap.py`;
  - in the game, two-bone IK for each leg to the ground the feet stand on: `heightAt`, the drift's
    lift, the snow layer's depth and the trench;
  - lower the pelvis by the lower foot, and lock a planted foot where it fell until it lifts;
  - tilt the sole to the slope;
  - in deep snow the feet sink to the firm layer and the legs vanish into it at the shin (RDR2);
  - each plant stamps its print (S1).
- **Secondary motion:** spring chains for the scarf, straps, skirt and the pack's bedroll, driven by
  the same wind field (`gfx/wind.ts`), so the gust that bends the reeds lifts the scarf. Then:
  - breath and the chest rising with it;
  - hands to the lantern's bail and the rifle's sling (IK);
  - a lean into the wind (it exists; keep it).

### C3. Faces

- Blinks, eyes that look at who's talking, and a few expressions from MPFB's shape keys.
- Lips that move with the villagers' lines.

## Research

You may search the web (search and fetch) for talks, papers, source, open datasets and assets. Use
the Context7 tools for three.js and other library docs, and read three's own source and examples
for anything you build on.

- Cite what shaped a step in docs/PLAN.md's research section, one line each, with the number it
  gave you.
- Fetch reference frames only into `refs/` (gitignored), and list them in docs/REFERENCES.md.
- Never ship another game's files.

## Each step's definition of done

- It shows, measured where it costs: the frame rate at viewpoints 6 and 7, or the bench when a
  decision needs it.
- The checks pass: `bun run check`, `bun run typecheck`, `bun run lint`, `sim.check.ts`,
  `gear.check.ts`, and `surfaces.check.ts` when the scans changed.
- The docs say what is:
  - the files' AGENTS.md;
  - PLAN's step moved to built, naming its files;
  - DESIGN.md's section for how it looks and plays;
  - `assets/LICENSES.md` for anything from outside.
- It's committed and pushed as a checkpoint, with a manual test list for the user.
