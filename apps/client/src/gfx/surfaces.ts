// The scanned surfaces (tools/blender/surfaces.py: photographed materials, CC0, assets/LICENSES.md),
// as two compressed texture arrays, colour (height in alpha) and normal, so a shader reads every
// surface through the same two textures: WebGPU allows sixteen a shader stage, and the ground alone
// reads a dozen others. KTX2 files, turned by three's loader into BC7 on desktop GPUs and ASTC on
// phones. Sampled through `layer`, in world space, at each scan's real size.
import { KTX2Loader } from "three/addons/loaders/KTX2Loader.js";
import {
  Break,
  Fn,
  float,
  If,
  int,
  Loop,
  mix,
  smoothstep,
  struct,
  texture,
  vec2,
  vec3,
  vec4,
} from "three/tsl";
import * as THREE from "three/webgpu";

type Node1 = THREE.Node<"float">;
type Node2 = THREE.Node<"vec2">;
type Node3 = THREE.Node<"vec3">;
type Node4 = THREE.Node<"vec4">;
type NodeI = THREE.Node<"int">;

type Layer = { name: string; size: [number, number]; mean: [number, number, number]; rough: number };

/** A fetch's screen-space gradients of its plain uv, so a shifted one keeps the mip the surface had. */
export type Grad = [Node2, Node2];

/**
 * A weight under this counts as none: what it would change is under a step of 8-bit colour, even on
 * dark ground at the snow's edge.
 */
const EPS = 1 / 1024;

/**
 * Loads the surfaces (the public folder's `surfaces/`); the renderer says which compression its GPU
 * reads. `half`: the lowest textures setting, which drops each array's top level (about 84 MB of video
 * memory down to about 21), for integrated GPUs that share their memory.
 */
export async function loadSurfaces(renderer: THREE.WebGPURenderer, half = false) {
  const base = new URL("surfaces/", document.baseURI);
  const r = await fetch(new URL("surfaces.json", base));
  if (!r.ok) throw new Error(`surfaces: ${r.status} for surfaces.json`);
  const { layers } = (await r.json()) as { layers: Layer[] };
  // (its transcoder is three's own, served beside the page: vite.config.ts `basis`)
  const loader = new KTX2Loader().setTranscoderPath(new URL("basis/", document.baseURI).href);
  loader.detectSupport(renderer);
  const [color, surface] = (await Promise.all(
    ["color.ktx2", "surface.ktx2"].map((f) => loader.loadAsync(new URL(f, base).href)),
  )) as THREE.CompressedArrayTexture[];
  loader.dispose();
  for (const t of [color, surface]) {
    if (t.image.depth !== layers.length) throw new Error("surfaces: the arrays don't match surfaces.json");
    if (half && t.mipmaps.length > 1) {
      t.mipmaps.shift();
      t.image.width = t.mipmaps[0].width;
      t.image.height = t.mipmaps[0].height;
    }
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
  }

  const byName = new Map(layers.map((l, i) => [l.name, { ...l, index: i }]));
  const get = (name: string) => {
    const l = byName.get(name);
    if (!l) throw new Error(`surfaces: no layer "${name}"`);
    return l;
  };
  /**
   * One surface, `rough` its mean roughness, sampled at `uv` in metres on its plane: `color` its
   * scanned colour divided by its mean (the variation alone, to multiply a calibrated albedo by),
   * `normal` the tangent-space normal with +y along increasing `uv.y`, `height` 0..1, `rough` its
   * roughness there. `turned` lays it a quarter turn round (wood's grain along `uv.x`).
   */
  function layer(name: string, turned = false) {
    const l = get(name);
    const scale = vec2(1 / l.size[0], 1 / l.size[1]);
    const inv = vec3(1 / l.mean[0], 1 / l.mean[1], 1 / l.mean[2]);
    // (metres to the texture's repeats, a quarter turn round if asked)
    const place = (uv: Node2) => (turned ? uv.yx : uv).mul(scale);
    // (the two texels fetched, colour with height and the surface, as what the layer is there)
    const unpack = (c: Node4, s: Node4) => {
      // (the images' rows run top to bottom, so the OpenGL normal's y points along -uv.y)
      const nx = s.x.mul(2).sub(1),
        ny = s.y.mul(2).sub(1).negate();
      const nz = float(1).sub(nx.mul(nx)).sub(ny.mul(ny)).max(0).sqrt();
      return {
        color: c.rgb.mul(inv) as Node3,
        normal: (turned ? vec3(ny, nx, nz) : vec3(nx, ny, nz)) as Node3,
        height: c.w as Node1,
        rough: s.z as Node1,
      };
    };
    return {
      rough: l.rough,
      at(uv: Node2, grad?: Grad) {
        const p = place(uv);
        const read = (t: THREE.Texture) => {
          const s = texture(t, p).depth(int(l.index));
          return grad ? s.grad(place(grad[0]), place(grad[1])) : s;
        };
        return unpack(read(color) as Node4, read(surface) as Node4);
      },
      /** For `where`: the layer's two fetches as it reads where they're skipped, its mean, flat. */
      mean: [vec4(...l.mean, 0.5), vec4(0.5, 0.5, l.rough, 0)] as [Node4, Node4],
      fetch: (t: THREE.Texture, uv: Node2, grad: Grad) =>
        texture(t, place(uv)).depth(int(l.index)).grad(place(grad[0]), place(grad[1])) as Node4,
      unpack,
    };
  }
  type Read = ReturnType<typeof layer>;
  /**
   * Layers read at one uv in a branch, only where `weight` is over EPS; elsewhere each reads as its
   * own mean (colour 1, flat, height 0.5, its mean roughness), so a pixel pays nothing for layers
   * that don't show there. Whatever the caller makes of them must weigh no more than `weight`. The
   * gradients are the plain uv's, taken where every pixel runs, so a fetch keeps the mip it had.
   */
  function where(weight: Node1, uv: Node2, grad: Grad, ...layers: Read[]) {
    const Fetched = struct(
      Object.fromEntries(
        layers.flatMap((_, i) => [
          [`c${i}`, "vec4"],
          [`s${i}`, "vec4"],
        ]),
      ),
    );
    const f = Fn(() => {
      // (everything the branch reads is settled first, out of it, as in `parallax`)
      const U = uv.toVar(),
        gx = grad[0].toVar(),
        gy = grad[1].toVar();
      const out = layers.flatMap((L) => [L.mean[0].toVar(), L.mean[1].toVar()]);
      If(weight.greaterThan(EPS), () => {
        layers.forEach((L, i) => {
          out[i * 2].assign(L.fetch(color, U, [gx, gy]));
          out[i * 2 + 1].assign(L.fetch(surface, U, [gx, gy]));
        });
      });
      return Fetched(...out);
    })();
    return layers.map((L, i) => L.unpack(f.get(`c${i}`) as Node4, f.get(`s${i}`) as Node4));
  }
  /**
   * A surface laid on a shape from three sides (rock on cliffs and crags, bark, logs), at position
   * `p` with normal `n` in one frame: the colour and height blended by how square each side faces,
   * and the normal in that frame by Ben Golus's whiteout blend, each side's projection flipped where
   * it faces away so the grain isn't mirrored (its normal's x flipped with it). Given `branch`, `p`'s
   * gradients and a weight, each side is read only where it weighs (`where`): ground near level
   * reads only the top one, and none where the weight is nothing.
   */
  function triplanar(
    name: string,
    p: Node3,
    n: Node3,
    turned = false,
    branch?: { grad: [Node3, Node3]; weight: Node1 },
  ) {
    const L = layer(name, turned);
    const w0 = n.abs().pow(vec3(4));
    const w = w0.div(w0.x.add(w0.y).add(w0.z));
    const sx = n.x.greaterThanEqual(0).select(float(1), float(-1)),
      sy = n.y.greaterThanEqual(0).select(float(1), float(-1)),
      sz = n.z.greaterThanEqual(0).select(float(1), float(-1));
    // (each side's plane; its uv's gradients are the same map of `p`'s)
    const side = (on: (v: Node3) => Node2, wk: Node1) =>
      branch
        ? where(branch.weight.mul(wk), on(p), [on(branch.grad[0]), on(branch.grad[1])], L)[0]
        : L.at(on(p));
    const X = side((v) => vec2(v.z.mul(sx), v.y), w.x),
      Y = side((v) => vec2(v.x.mul(sy), v.z), w.y),
      Z = side((v) => vec2(v.x.mul(sz.negate()), v.y), w.z);
    const tX = vec3(X.normal.x.mul(sx).add(n.z), X.normal.y.add(n.y), X.normal.z.abs().mul(n.x)),
      tY = vec3(Y.normal.x.mul(sy).add(n.x), Y.normal.y.add(n.z), Y.normal.z.abs().mul(n.y)),
      tZ = vec3(Z.normal.x.mul(sz.negate()).add(n.x), Z.normal.y.add(n.y), Z.normal.z.abs().mul(n.z));
    return {
      color: X.color.mul(w.x).add(Y.color.mul(w.y)).add(Z.color.mul(w.z)) as Node3,
      height: X.height.mul(w.x).add(Y.height.mul(w.y)).add(Z.height.mul(w.z)) as Node1,
      rough: X.rough.mul(w.x).add(Y.rough.mul(w.y)).add(Z.rough.mul(w.z)) as Node1,
      normal: tX.zyx.mul(w.x).add(tY.xzy.mul(w.y)).add(tZ.mul(w.z)).normalize() as Node3,
    };
  }
  /**
   * Parallax occlusion over flat surfaces that share one size (the snows): the uv where the ray from
   * the eye first meets the height field, read as `a`'s height blended toward the layer `b` by `t`
   * (`b` may change from pixel to pixel). `view` points to the eye in the plane's frame (x along
   * uv.x, y along uv.y, z out of it), `depth` metres from the highest point to the lowest; nothing
   * is marched where it's 0. Fetches with the plain uv's gradients, so it may run in a branch.
   * Returns that uv, and in z how much of the sun reaches it there: `sun` points to it in the same
   * frame, and a lump of the relief between them shades the point, softly by how far under it lies.
   */
  function parallax(
    a: string,
    b: NodeI,
    t: Node1,
    uv: Node2,
    grad: Grad,
    view: Node3,
    sun: Node3,
    depth: Node1,
  ) {
    const A = get(a);
    const scale = vec2(1 / A.size[0], 1 / A.size[1]);
    const STEPS = 10,
      SUNWARD = 6;
    return Fn(() => {
      // (everything the branch reads is settled first, out of it: a node first built inside a branch
      // is declared there, and its derivatives must be taken where every pixel runs)
      const U = uv.toVar(),
        V = view.toVar(),
        S = sun.toVar(),
        D = depth.toVar(),
        L = b.toVar(),
        T = t.toVar(),
        gx = grad[0].mul(scale).toVar(),
        gy = grad[1].mul(scale).toVar();
      // (the second layer is read only where it weighs: open powder, most of the snow, marches one)
      const height = (q: Node2) => {
        const p = q.mul(scale).toVar();
        const h = texture(color, p).depth(int(A.index)).grad(gx, gy).w.toVar();
        If(T.greaterThan(EPS), () => {
          h.assign(mix(h, texture(color, p).depth(L).grad(gx, gy).w, T));
        });
        return h;
      };
      const out = U.toVar(),
        lit = float(1).toVar();
      If(D.greaterThan(0.002), () => {
        // (a ray at a grazing angle is held to a few times the depth: past that it only smears)
        const shift = V.xy.div(V.z.max(0.3)).mul(D).toVar();
        const was = float(0).toVar(),
          gapWas = float(1).sub(height(U)).toVar();
        Loop(STEPS, ({ i }) => {
          const f = float(i).add(1).div(STEPS).toVar();
          const q = U.sub(shift.mul(f)).toVar();
          const gap = float(1).sub(height(q)).sub(f).toVar();
          If(gap.lessThanEqual(0), () => {
            // between the last step above the surface and this one below it, where the line crosses
            const k = gapWas.div(gapWas.sub(gap).max(1e-4));
            out.assign(U.sub(shift.mul(was.add(f.sub(was).mul(k)))));
            Break();
          });
          was.assign(f);
          gapWas.assign(gap);
          out.assign(q);
        });
        // from the point found, up toward the sun until the ray clears the highest point: the most
        // any lump stands over it is how much it's shaded (Tatarchuk's soft self-shadowing)
        If(S.z.greaterThan(0.05), () => {
          const h0 = height(out).toVar();
          const rise = S.xy.div(S.z.max(0.2)).mul(D).toVar();
          const over = float(0).toVar();
          Loop(SUNWARD, ({ i }) => {
            const f = float(i).add(1).div(SUNWARD).mul(float(1).sub(h0));
            over.assign(over.max(height(out.add(rise.mul(f))).sub(h0.add(f))));
            // (past a quarter the shade is whole: the steps left can't change it)
            If(over.greaterThanEqual(0.25), () => {
              Break();
            });
          });
          lit.assign(float(1).sub(smoothstep(0, 0.25, over).mul(0.8)));
        });
      });
      return vec3(out, lit);
    })() as Node3;
  }
  // (kept for the page's life: nothing disposes them)
  return { layer, where, triplanar, parallax, index: (name: string) => int(get(name).index) };
}

export type Surfaces = Awaited<ReturnType<typeof loadSurfaces>>;
