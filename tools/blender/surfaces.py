"""The scanned surfaces: photographed materials (CC0), packed for the game as compressed textures.

Run headless:
    blender -b --factory-startup -t 4 --python tools/blender/surfaces.py -- apps/client/public/surfaces

Each surface's 2K sources are fetched once into tools/blender/out/surfaces (gitignored), from Poly
Haven or ambientCG, then packed as one layer of each of two texture arrays, so every surface costs a
shader the same two textures however many there are (gfx/surfaces.ts):

    color.ktx2    the colour (sRGB) with the scan's ambient occlusion multiplied in, height in alpha
    surface.ktx2  at half the size: the normal's x and y (OpenGL convention) in red and green, the
                  roughness in blue

Both are KTX2 files, UASTC with Zstandard over it, mipmapped here: the game's KTX2 loader turns them
into BC7 on desktop GPUs and ASTC on phones, a quarter of the memory of plain RGBA. They're encoded
by Khronos's `ktx` tool (KTX-Software 4.4): on the PATH, or unpacked into tools/blender/out/ktx.

surfaces.json goes beside them: the order of the layers, each surface's size on the ground in
metres, its mean colour (linear) and its mean roughness. assets/LICENSES.md, the ledger of every
outside asset, is written from the same list. Edit SURFACES here and rerun; never the outputs.
"""

import json
import os
import shutil
import struct
import subprocess
import sys
import urllib.request
import zipfile
import zlib

import bpy
import numpy as np

# name in the game, source, its id there, size in metres (None: the source's own), what it is.
# The order is the arrays' layer order.
SURFACES = [
    ("snow", "polyhaven", "snow_02", None, "Fresh powder snow"),
    ("snow_trodden", "polyhaven", "snow_01", None, "Snow trodden into footprints and trails"),
    ("rock", "polyhaven", "dark_rock_02", None, "Dark layered rock, fractured into ledges"),
    ("snow_slush", "polyhaven", "snow_03", None, "Snow churned into lumps and dirt by feet and runners"),
    ("snow_wind", "ambientcg", "Snow008A", (3.0, 3.0), "Snow packed by the wind into low dunes"),
    ("bark_spruce", "polyhaven", "pine_bark", None, "Conifer bark in plates"),
    ("bark_oak", "polyhaven", "bark_brown_02", None, "Deeply furrowed broadleaf bark"),
    ("wood", "polyhaven", "rough_wood", None, "Weathered grey wood, split along its grain"),
    ("litter", "polyhaven", "forest_leaves_04", None, "Fallen leaves and needles on a forest floor"),
    ("soil", "polyhaven", "forest_ground_04", None, "Bare soil with grit and small stones"),
    ("pebbles", "polyhaven", "dry_river_pebbles", None, "River pebbles, dry"),
    ("ice", "ambientcg", "Ice003", (4.0, 4.0), "Lake ice, dark, with the white planes of old cracks"),
]
RES = "2k"
SIZE = 2048
PH_FILE = "https://dl.polyhaven.org/file/ph-assets/Textures/png/{res}/{id}/{id}_{map}_{res}.png"
PH_INFO = "https://api.polyhaven.com/info/{id}"
PH_PAGE = "https://polyhaven.com/a/{id}"
ACG_ZIP = "https://ambientcg.com/get?file={id}_2K-PNG.zip"
ACG_PAGE = "https://ambientcg.com/view?id={id}"
# each map's file in an ambientCG zip, by the end of its name
ACG_MAPS = {
    "diff": "_Color.png",
    "nor_gl": "_NormalGL.png",
    "disp": "_Displacement.png",
    "rough": "_Roughness.png",
    "ao": "_AmbientOcclusion.png",
}
# (a plain client name: the APIs ask for one, and nothing about the project goes out with it)
AGENT = {"User-Agent": "asset-fetch/1.0"}

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CACHE = os.path.join(ROOT, "tools", "blender", "out", "surfaces")
LEDGER = os.path.join(ROOT, "assets", "LICENSES.md")
KTX = shutil.which("ktx") or os.path.join(ROOT, "tools", "blender", "out", "ktx", "bin", "ktx.exe")
# UASTC at a high level, then rate-distortion tuning so Zstandard packs it; normals are kept closer
ENCODE = ["--encode", "uastc", "--uastc-quality", "3", "--uastc-rdo", "--zstd", "20"]
MIPS = ["--generate-mipmap", "--mipmap-wrap", "wrap"]


def fetch(url, path):
    if os.path.exists(path):
        return path
    os.makedirs(os.path.dirname(path), exist_ok=True)
    req = urllib.request.Request(url, headers=AGENT)
    with urllib.request.urlopen(req, timeout=300) as r, open(path + ".part", "wb") as f:
        f.write(r.read())
    os.replace(path + ".part", path)
    return path


def pixels(path):
    """The image's pixels as stored (no colour transform), float32 h x w x 4, top row first."""
    img = bpy.data.images.load(path, check_existing=False)
    img.colorspace_settings.name = "Non-Color"
    w, h = img.size
    if (w, h) != (SIZE, SIZE):
        img.scale(SIZE, SIZE)
        w, h = SIZE, SIZE
    px = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    bpy.data.images.remove(img)
    # (Blender's rows run bottom to top)
    return px.reshape(h, w, 4)[::-1]


def sources(site, sid):
    """The maps of one surface (diff, nor_gl, disp, rough, ao: paths, ao possibly None) and its credit."""
    folder = os.path.join(CACHE, sid)
    if site == "polyhaven":
        path = fetch(PH_INFO.format(id=sid), os.path.join(folder, "info.json"))
        with open(path, encoding="utf-8") as f:
            meta = json.load(f)
        maps = {
            m: fetch(PH_FILE.format(res=RES, id=sid, map=m), os.path.join(folder, f"{m}.png"))
            for m in ("diff", "nor_gl", "disp", "rough", "ao")
        }
        size = [d / 1000 for d in meta.get("dimensions", [2000, 2000])]
        credit = (
            meta.get("name", sid),
            PH_PAGE.format(id=sid),
            ", ".join(meta.get("authors", {}).keys()) or "Poly Haven",
        )
        return maps, size, credit
    zpath = fetch(ACG_ZIP.format(id=sid), os.path.join(folder, f"{sid}_2K-PNG.zip"))
    maps = {}
    with zipfile.ZipFile(zpath) as z:
        for m, end in ACG_MAPS.items():
            names = [n for n in z.namelist() if n.endswith(end)]
            if not names:
                maps[m] = None
                continue
            out = os.path.join(folder, f"{m}.png")
            if not os.path.exists(out):
                with z.open(names[0]) as src, open(out, "wb") as dst:
                    dst.write(src.read())
            maps[m] = out
    return maps, None, (sid, ACG_PAGE.format(id=sid), "ambientCG")


def write_png(path, px):
    """8-bit RGB or RGBA from floats 0..1 (h x w x c, top row first), with no colour chunks."""
    h, w, c = px.shape
    raw = np.clip(np.round(px * 255), 0, 255).astype(np.uint8).reshape(h, w * c)
    # (each row starts with its filter type, 0: none)
    rows = np.concatenate([np.zeros((h, 1), np.uint8), raw], axis=1)

    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))

    head = struct.pack(">IIBBBBB", w, h, 8, {3: 2, 4: 6}[c], 0, 0, 0)
    with open(path, "wb") as f:
        f.write(b"\x89PNG\r\n\x1a\n")
        f.write(chunk(b"IHDR", head) + chunk(b"IDAT", zlib.compress(rows.tobytes(), 1)) + chunk(b"IEND", b""))


def to_linear(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def to_srgb(c):
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(c, 1 / 2.4) - 0.055)


def ktx(args):
    print("ktx", " ".join(os.path.basename(a) if os.path.isabs(a) else a for a in args))
    subprocess.run([KTX, *args], check=True)


def build(out_dir):
    if not os.path.exists(KTX):
        sys.exit("surfaces: no ktx tool (KTX-Software 4.4) on the PATH or in tools/blender/out/ktx")
    os.makedirs(out_dir, exist_ok=True)
    work = os.path.join(CACHE, "packed")
    os.makedirs(work, exist_ok=True)
    layers, ledger, colors, surfaces = [], [], [], []
    for name, site, sid, size, what in SURFACES:
        maps, own, (title, page, author) = sources(site, sid)
        size = list(size or own)
        diff = pixels(maps["diff"])[..., :3]
        ao = pixels(maps["ao"])[..., :1] if maps["ao"] else 1.0
        # the normal levelled: a tiling scan's slopes average out to flat, but some come tilted
        # (Poly Haven's snows by about ten degrees), which would light a whole field as if it leaned
        nor = pixels(maps["nor_gl"])[..., :3] * 2 - 1
        tilt = nor[..., :2].mean(axis=(0, 1))
        nor[..., :2] -= tilt
        nor /= np.linalg.norm(nor, axis=2, keepdims=True)
        disp = pixels(maps["disp"])[..., :1]
        rough = pixels(maps["rough"])[..., 0]
        # occlusion multiplied in light, not in the stored sRGB values
        color = to_srgb(to_linear(diff) * ao)
        # the height stretched to its full range, so the blend by height has all 8 bits
        lo, hi = float(disp.min()), float(disp.max())
        height = (disp - lo) / max(hi - lo, 1e-6)
        colors.append(os.path.join(work, f"{name}.color.png"))
        surfaces.append(os.path.join(work, f"{name}.surface.png"))
        write_png(colors[-1], np.concatenate([color, height], axis=2))
        write_png(surfaces[-1], np.concatenate([nor[..., :2] * 0.5 + 0.5, rough[..., None]], axis=2))
        # the mean colour in light: the game divides by it, keeping the scan's variation and its
        # own calibrated tone
        mean = [round(float(c), 4) for c in to_linear(color).reshape(-1, 3).mean(axis=0)]
        layers.append(
            {
                "name": name,
                "size": [round(d, 3) for d in size],
                "mean": mean,
                "rough": round(float(rough.mean()), 3),
            }
        )
        ledger.append(f"| `surfaces/{name}` | [{title}]({page}) ({what}) | {author} | CC0 |")
        print(
            f"surface {name}: {sid}, {size[0]:.2f} x {size[1]:.2f} m, roughness {layers[-1]['rough']}, "
            f"normal levelled by {tilt[0]:+.3f}, {tilt[1]:+.3f}"
        )
    n = ["--layers", str(len(SURFACES))]
    ktx(
        ["create", "--format", "R8G8B8A8_SRGB", "--assign-tf", "srgb", "--assign-primaries", "srgb", *n, *MIPS]
        + [*ENCODE, "--uastc-rdo-l", "1.0", *colors, os.path.join(out_dir, "color.ktx2")]
    )
    # the normals and roughness at half the size: a texel of them is still under a pixel a few metres
    # off, and they cost a quarter of the download (a scan's 2K normal packs to over 4 MB)
    ktx(
        ["create", "--format", "R8G8B8_UNORM", "--assign-tf", "linear", "--assign-primaries", "none", *n]
        + ["--width", str(SIZE // 2), "--height", str(SIZE // 2), *MIPS]
        + [*ENCODE, "--uastc-rdo-l", "0.5", *surfaces, os.path.join(out_dir, "surface.ktx2")]
    )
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
