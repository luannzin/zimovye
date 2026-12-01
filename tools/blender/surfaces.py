"""The scanned surfaces: photographed materials from Poly Haven (CC0), packed for the game.

Run headless:
    blender -b --factory-startup -t 4 --python tools/blender/surfaces.py -- apps/client/public/surfaces

Each surface's 2K sources are fetched once into tools/blender/out/surfaces (gitignored), then packed
into two images the game stacks into texture arrays (gfx/surfaces.ts), so every surface costs a
shader the same two textures however many there are:

    <name>.color.webp    the colour (sRGB) with the scan's ambient occlusion multiplied in
    <name>.surface.webp  the normal's x and y (OpenGL convention) in red and green, height in blue

and surfaces.json beside them: the order of the layers, each surface's size on the ground in metres,
its mean colour (linear) and its mean roughness. assets/LICENSES.md, the ledger of every outside asset, is written from the
same list. Edit SURFACES here and rerun; never the outputs.
"""

import json
import os
import sys
import urllib.request

import bpy
import numpy as np

# name in the game, Poly Haven id, what it is (the order is the arrays' layer order)
SURFACES = [
    ("snow", "snow_02", "Fresh powder snow"),
    ("snow_trodden", "snow_01", "Snow trodden into footprints and trails"),
    ("rock", "dark_rock_02", "Dark layered rock, fractured into ledges"),
]
RES = "2k"
SOURCE = "https://dl.polyhaven.org/file/ph-assets/Textures/png/{res}/{id}/{id}_{map}_{res}.png"
INFO = "https://api.polyhaven.com/info/{id}"
PAGE = "https://polyhaven.com/a/{id}"
# (a plain client name: the API asks for one, and nothing about the project goes out with it)
AGENT = {"User-Agent": "asset-fetch/1.0"}

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CACHE = os.path.join(ROOT, "tools", "blender", "out", "surfaces")
LEDGER = os.path.join(ROOT, "assets", "LICENSES.md")


def fetch(url, path):
    if os.path.exists(path):
        return path
    os.makedirs(os.path.dirname(path), exist_ok=True)
    req = urllib.request.Request(url, headers=AGENT)
    with urllib.request.urlopen(req, timeout=120) as r, open(path + ".part", "wb") as f:
        f.write(r.read())
    os.replace(path + ".part", path)
    return path


def info(pid):
    path = os.path.join(CACHE, pid, "info.json")
    fetch(INFO.format(id=pid), path)
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def pixels(path):
    """The image's pixels as stored (no colour transform), float32 h x w x 4, top row first."""
    img = bpy.data.images.load(path, check_existing=False)
    img.colorspace_settings.name = "Non-Color"
    w, h = img.size
    px = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    bpy.data.images.remove(img)
    # (Blender's rows run bottom to top)
    return px.reshape(h, w, 4)[::-1]


def write(path, rgb, quality):
    """RGB float 0..1, top row first, as WebP (quality 100 is lossless)."""
    h, w, _ = rgb.shape
    img = bpy.data.images.new(os.path.basename(path), w, h, alpha=False)
    img.colorspace_settings.name = "Non-Color"
    out = np.ones((h, w, 4), dtype=np.float32)
    out[..., :3] = np.clip(rgb, 0.0, 1.0)
    img.pixels.foreach_set(out[::-1].ravel())
    img.filepath_raw = path
    img.file_format = "WEBP"
    img.save(filepath=path, quality=quality)
    bpy.data.images.remove(img)


def to_linear(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def to_srgb(c):
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(c, 1 / 2.4) - 0.055)


def build(out_dir):
    os.makedirs(out_dir, exist_ok=True)
    layers = []
    ledger = []
    for name, pid, what in SURFACES:
        meta = info(pid)

        def source(m):
            return pixels(fetch(SOURCE.format(res=RES, id=pid, map=m), os.path.join(CACHE, pid, f"{m}.png")))

        diff = source("diff")[..., :3]
        ao = source("ao")[..., :1]
        nor = source("nor_gl")[..., :2]
        disp = source("disp")[..., :1]
        rough = source("rough")[..., 0]
        # occlusion multiplied in light, not in the stored sRGB values
        color = to_srgb(to_linear(diff) * ao)
        # the height stretched to its full range, so the blend by height has all 8 bits
        lo, hi = float(disp.min()), float(disp.max())
        height = (disp - lo) / max(hi - lo, 1e-6)
        write(os.path.join(out_dir, f"{name}.color.webp"), color, 90)
        write(os.path.join(out_dir, f"{name}.surface.webp"), np.concatenate([nor, height], axis=2), 100)
        size = [round(d / 1000, 3) for d in meta.get("dimensions", [2000, 2000])]
        # the mean colour in light: the game divides by it, keeping the scan's variation and its
        # own calibrated tone
        mean = [round(float(c), 4) for c in to_linear(color).reshape(-1, 3).mean(axis=0)]
        layers.append({"name": name, "size": size, "mean": mean, "rough": round(float(rough.mean()), 3)})
        authors = ", ".join(meta.get("authors", {}).keys()) or "Poly Haven"
        ledger.append(
            f"| `surfaces/{name}` | [{meta.get('name', pid)}]({PAGE.format(id=pid)}) ({what}) | "
            f"{authors} | CC0 |"
        )
        print(f"surface {name}: {pid}, {size[0]} x {size[1]} m, roughness {layers[-1]['rough']}")
    with open(os.path.join(out_dir, "surfaces.json"), "w", encoding="utf-8", newline="\n") as f:
        json.dump({"layers": layers}, f, indent=2)
        f.write("\n")
    os.makedirs(os.path.dirname(LEDGER), exist_ok=True)
    with open(LEDGER, "w", encoding="utf-8", newline="\n") as f:
        f.write(
            "# Outside assets\n\n"
            "Every asset the game ships that wasn't made here: where it's from, who made it, its\n"
            "licence. Written by `tools/blender/surfaces.py` from its list; edit the list and rerun.\n"
            "Nothing from another game's files is ever used.\n\n"
            "| In the game | Source | Author | Licence |\n|---|---|---|---|\n"
        )
        f.write("\n".join(ledger) + "\n")


if __name__ == "__main__":
    args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    build(os.path.abspath(args[0]) if args else os.path.join(ROOT, "apps", "client", "public", "surfaces"))
