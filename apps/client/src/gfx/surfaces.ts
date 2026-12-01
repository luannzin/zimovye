// The scanned surfaces (tools/blender/surfaces.py: photographed materials, CC0, assets/LICENSES.md),
// stacked into two texture arrays, colour and surface (the normal's x and y, height), so a shader reads
// every surface through the same two textures: WebGPU allows sixteen a shader stage, and the ground
// alone reads a dozen others. Sampled through `layer`, in world space, at each scan's real size.
import { float, texture, vec2, vec3 } from "three/tsl";
import * as THREE from "three/webgpu";

type Node1 = THREE.Node<"float">;
type Node2 = THREE.Node<"vec2">;
type Node3 = THREE.Node<"vec3">;

type Layer = { name: string; size: [number, number]; mean: [number, number, number]; rough: number };

/** Loads the surfaces (the public folder's `surfaces/`). */
export async function loadSurfaces() {
  const base = new URL("surfaces/", document.baseURI);
  const get = async (file: string) => {
    const r = await fetch(new URL(file, base));
    if (!r.ok) throw new Error(`surfaces: ${r.status} for ${file}`);
    return r;
  };
  const { layers } = (await (await get("surfaces.json")).json()) as { layers: Layer[] };
  // (as stored: no colour conversion, nothing premultiplied; every image here is opaque)
  const decode = async (file: string) =>
    createImageBitmap(await (await get(file)).blob(), {
      colorSpaceConversion: "none",
      premultiplyAlpha: "none",
    });
  const images = await Promise.all(
    layers.flatMap((l) => [decode(`${l.name}.color.webp`), decode(`${l.name}.surface.webp`)]),
  );
  const size = images[0].width;
  const canvas = new OffscreenCanvas(size, size);
  const g = canvas.getContext("2d", { willReadFrequently: true });
  if (!g) throw new Error("surfaces: no 2D canvas to decode into");
  const stack = (k: 0 | 1) => {
    const data = new Uint8Array(size * size * 4 * layers.length);
    for (let i = 0; i < layers.length; i++) {
      g.drawImage(images[i * 2 + k], 0, 0, size, size);
      data.set(g.getImageData(0, 0, size, size).data, i * size * size * 4);
    }
    const t = new THREE.DataArrayTexture(data, size, size, layers.length);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 8;
    t.needsUpdate = true;
    return t;
  };
  const color = stack(0);
  color.colorSpace = THREE.SRGBColorSpace;
  const surface = stack(1);
  for (const b of images) b.close();

  const byName = new Map(layers.map((l, i) => [l.name, { ...l, index: i }]));
  /**
   * One surface, sampled at `uv` in metres on its plane: `color` its scanned colour divided by its
   * mean (the variation alone, to multiply a calibrated albedo by), `normal` the tangent-space normal
   * with +y along increasing `uv.y`, `height` 0..1, `rough` the scan's mean roughness.
   */
  function layer(name: string) {
    const l = byName.get(name);
    if (!l) throw new Error(`surfaces: no layer "${name}"`);
    const scale = vec2(1 / l.size[0], 1 / l.size[1]);
    const inv = vec3(1 / l.mean[0], 1 / l.mean[1], 1 / l.mean[2]);
    return {
      rough: l.rough,
      at(uv: Node2) {
        const p = uv.mul(scale);
        const c = texture(color, p).depth(float(l.index));
        const s = texture(surface, p).depth(float(l.index));
        // (the images' rows run top to bottom, so the OpenGL normal's green points along -uv.y)
        const nx = s.x.mul(2).sub(1),
          ny = s.y.mul(2).sub(1).negate();
        const nz = float(1).sub(nx.mul(nx)).sub(ny.mul(ny)).max(0).sqrt();
        return {
          color: c.rgb.mul(inv) as Node3,
          normal: vec3(nx, ny, nz) as Node3,
          height: s.z as Node1,
        };
      },
    };
  }
  return {
    layer,
    dispose() {
      color.dispose();
      surface.dispose();
    },
  };
}

export type Surfaces = Awaited<ReturnType<typeof loadSurfaces>>;
