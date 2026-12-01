# tools/blender

## Purpose

The scripts that make every model, run headless. Their outputs are committed to
`apps/client/public/models` and loaded as geometry only by `apps/client/src/gfx/models.ts`; the
item pictures go to `apps/client/public/items` and are shown by `apps/client/src/ui/items.tsx`.

## Ownership

| File | Makes |
|---|---|
| `trees.py` | Spruces bough by bough with their snow, winter oaks, dead trees, bare shrubs (many stems from one stool, twigs no finer than 1.4 cm) |
| `rocks.py` | Crags and boulders, with occlusion cast from each vertex over the rock and the ground at its foot (COLOR_0 g) |
| `village.py` | Zarechye's houses and props; the izbas' roofs under a blanket of snow with its lip over the eaves, and icicles (COLOR_0 r: the material, the snow and the ice among them) |
| `architecture.py` | The ostrog's roofs, finials and banners |
| `survivor.py` | The survivor: body, clothes and gear variants, motion |
| `mocap.py` | Retargeting motion capture onto the survivor |
| `castao.py` | Occlusion cast from each vertex, shared by `survivor.py` and `rocks.py` |
| `items.py` | The small things' pictures for the HUD: each Soviet object modelled, lit and outlined, rendered in Cycles to a 256 px PNG (`-- apps/client/public/items [kind ...]`; a list of kinds renders only those). Given `-- apps/client/public/models/items.glb` instead, the things that lie about as models at their real size and a quarter of the detail, each part's colour in COLOR_0 (`gfx/loot.ts`) |
| `surfaces.py` | The scanned surfaces (CC0, from Poly Haven and ambientCG): four snows, rock, two barks, weathered wood, leaf litter, soil, pebbles, lake ice. Fetched into `out/surfaces` (gitignored), packed into two KTX2 texture arrays in `apps/client/public/surfaces` (`color.ktx2` with height in alpha; `surface.ktx2` at half size, the normal's x and y and the roughness) and `surfaces.json`; writes `assets/LICENSES.md` from its list. Encodes with Khronos's `ktx` (KTX-Software 4.4: on the PATH, or its Windows installer unpacked with 7-Zip into `out/ktx`); about 12 minutes |
| `surfaces.check.ts` | Checks `surfaces.py`'s outputs as the game reads them (Verification) |
| `setup.sh` | Fetches what `survivor.py` needs into `out/` (gitignored) |

## Local contracts

- **Edit the generator and rerun it, never the output.**
- Run headless with four threads: `blender -b --factory-startup -t 4 --python tools/blender/<script>.py -- apps/client/public/models/<name>.glb`.
- **Outside data comes in through two scripts.** The survivor starts from MPFB's CC0 human
  (anatomy), CMU motion capture and Mixamo's locomotion (`setup.sh` says where each goes; build it
  with `BLENDER_USER_RESOURCES` pointing at `tools/blender/out/blender-user`, the header of
  `setup.sh`). The surfaces start from Poly Haven's and ambientCG's CC0 scans (`surfaces.py`). Every
  outside asset is in `assets/LICENSES.md`.
- **A new scan is measured before it's trusted:** its normal's mean tilt (the pipeline levels it and
  prints it; Poly Haven's snows came 12 to 19 degrees off) and its colour's percentiles before any
  threshold is set on them (the ice's crack planes are its brightest tenth).

## Verification

The script runs and writes its `.glb`. A model's form can be looked at before the game: a few lines
of Blender Python that import the `.glb`, keep the named meshes, set them on a snow-white plane
under a low sun and render a still with Cycles show its silhouette (the game's own shading isn't
there: cards render as solid quads). The user checks the model in the game. After `surfaces.py`,
`bun tools/blender/surfaces.check.ts` transcodes both arrays with three's own Basis transcoder (the
one the game ships) and checks every layer against `surfaces.json`: the normal level, the
roughness in blue, the height in the colour's alpha. It prints `ok`.
