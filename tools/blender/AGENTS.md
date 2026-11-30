# tools/blender

## Purpose

The scripts that make every model, run headless. Their outputs are committed to
`apps/client/public/models` and loaded as geometry only by `apps/client/src/gfx/models.ts`; the
item pictures go to `apps/client/public/items` and are shown by `apps/client/src/ui/items.tsx`.

## Ownership

| File | Makes |
|---|---|
| `trees.py` | Spruces bough by bough with their snow, winter oaks, dead trees |
| `rocks.py` | Crags and boulders |
| `village.py` | Zarechye's houses and props |
| `architecture.py` | The ostrog's roofs, finials and banners |
| `survivor.py` | The survivor: body, clothes and gear variants, motion |
| `mocap.py` | Retargeting motion capture onto the survivor |
| `items.py` | The small things' pictures for the HUD: each Soviet object modelled, lit and outlined, rendered in Cycles to a 256 px PNG (`-- apps/client/public/items [kind ...]`; a list of kinds renders only those). Given `-- apps/client/public/models/items.glb` instead, the things that lie about as models at their real size and a quarter of the detail, each part's colour in COLOR_0 (`gfx/loot.ts`) |
| `setup.sh` | Fetches what `survivor.py` needs into `out/` (gitignored) |

## Local contracts

- **Edit the generator and rerun it, never the output.**
- Run headless with four threads: `blender -b --factory-startup -t 4 --python tools/blender/<script>.py -- apps/client/public/models/<name>.glb`.
- **The survivor is the one model that starts from outside data:** MPFB's CC0 human (anatomy), CMU
  motion capture and Mixamo's locomotion (`setup.sh` says where each goes). Build it with
  `BLENDER_USER_RESOURCES` pointing at `tools/blender/out/blender-user` (the header of `setup.sh`).
  Clothes and gear are still cut in code.

## Verification

The script runs and writes its `.glb`. The user checks the model in the game.
