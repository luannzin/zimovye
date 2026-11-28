// Far trees as impostors. Each variant of a kind is drawn once from eight sides into an atlas, in its
// own frame and unlit: albedo (snow and all) in one, the normal in the other. Far off, a quad turned
// to the camera about the vertical shows the two views nearest the camera's bearing, blended, and is
// lit by the scene's sun, sky and fog like any other surface, so a far wood keeps the time of day.
// It fades in over a band (a screen-door dither) while the mesh it stands for is still drawn.
import {
  atan,
  cameraPosition,
  cos,
  dFdx,
  dFdy,
  dot,
  Fn,
  float,
  floor,
  fract,
  log2,
  max,
  mix,
  normalize,
  normalLocal,
  screenCoordinate,
  sin,
  texture,
  transformNormalToView,
  uv,
  varying,
  vec2,
  vec3,
} from "three/tsl";
import * as THREE from "three/webgpu";

/** Views round each variant: one every 45 degrees, level with it. */
export const VIEWS = 8;
/** How many metres an impostor fades in over, the mesh still drawn. */
export const BAND = 18;

type Node1 = THREE.Node<"float">;
type Node3 = THREE.Node<"vec3">;

export type Bake = {
  albedo: THREE.Texture;
  normal: THREE.Texture;
  rows: number;
  /** a view's size in metres (across, up) and where its foot sits under the tree's origin */
  w: number;
  h: number;
  bottom: number;
  dispose(): void;
};

/**
 * Draws `variants` (each a list of [geometry, material for the albedo pass, material for the normal
 * pass]) from VIEWS sides into two atlases: a row per variant, `px` x `py` pixels a view, `w` x `h`
 * metres, the tree's origin `bottom` metres above a view's foot. The albedo is stored as its square
 * root (8 bits keep the dark needles from banding); the normal in the tree's frame, 0..1.
 */
export function bakeImpostors(
  renderer: THREE.WebGPURenderer,
  variants: [THREE.BufferGeometry, THREE.Material, THREE.Material][][],
  w: number,
  h: number,
  bottom: number,
  px: number,
  py: number,
): Bake {
  const rows = variants.length;
  const make = () => {
    const t = new THREE.RenderTarget(VIEWS * px, rows * py, {
      depthBuffer: true,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
    });
    return t;
  };
  const targets = [make(), make()];
  const scene = new THREE.Scene();
  const cam = new THREE.OrthographicCamera((-VIEWS * w) / 2, (VIEWS * w) / 2, rows * h, 0, 1, 200);
  cam.position.set(0, 0, 100);
  cam.lookAt(0, 0, 0);
  cam.updateMatrixWorld();
  // each view a copy, turned so the side seen from bearing θ (in the tree's frame) faces the camera
  const copies: THREE.Mesh[][] = [[], []];
  variants.forEach((parts, v) => {
    for (const [g, a, n] of parts)
      for (let k = 0; k < VIEWS; k++)
        [a, n].forEach((m, pass) => {
          const o = new THREE.Mesh(g, m);
          o.rotation.y = -(k / VIEWS) * Math.PI * 2;
          o.position.set((k + 0.5) * w - (VIEWS * w) / 2, (rows - 1 - v) * h + bottom, 0);
          o.frustumCulled = false;
          o.updateMatrixWorld();
          copies[pass].push(o);
        });
  });
  const prev = renderer.getRenderTarget(),
    clear = new THREE.Color(),
    alpha = renderer.getClearAlpha();
  renderer.getClearColor(clear);
  targets.forEach((t, pass) => {
    scene.clear();
    for (const o of copies[pass]) scene.add(o);
    // the empty texels carry the needles' own colour (and a level normal), so the small mips don't
    // fringe the trees in black
    renderer.setClearColor(pass ? 0x808080 : 0x2a3328, 0);
    renderer.setRenderTarget(t);
    renderer.render(scene, cam);
  });
  renderer.setRenderTarget(prev);
  renderer.setClearColor(clear, alpha);
  scene.clear();
  for (const parts of variants)
    for (const [, a, n] of parts) {
      a.dispose();
      n.dispose();
    }
  return {
    albedo: targets[0].texture,
    normal: targets[1].texture,
    rows,
    w,
    h,
    bottom,
    dispose() {
      for (const t of targets) t.dispose();
    },
  };
}

/** The bake's two passes for one part: its own colour (and alpha), and its normal, unlit. */
export function bakeMaterials(m: THREE.MeshStandardNodeMaterial): [THREE.Material, THREE.Material] {
  const pass = (color: Node3) => {
    const b = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, alphaTest: m.alphaTest, fog: false });
    b.colorNode = color;
    if (m.opacityNode) b.opacityNode = (m.opacityNode as Node1).min(1);
    b.toneMapped = false;
    return b;
  };
  return [pass((m.colorNode as Node3).max(0).sqrt()), pass(normalize(normalLocal).mul(0.5).add(0.5))];
}

/**
 * A far tree's quad: `inst` (x, y, z, yaw) and `scale` place it, `fade` 0..1 how far it has faded in;
 * `row` the variant's row in the bake.
 */
export function impostorMaterial(
  bake: Bake,
  row: number,
  inst: THREE.Node<"vec4">,
  scale: Node1,
  fade: Node1,
) {
  const m = new THREE.MeshStandardNodeMaterial({ alphaTest: 0.5, side: THREE.DoubleSide });
  const yaw = inst.w,
    c = cos(yaw),
    s = sin(yaw);
  // the bearing of the camera from the tree, in the world and in the tree's frame
  const d = normalize(cameraPosition.xz.sub(inst.xz).add(vec2(1e-4, 0)));
  const lx = c.mul(d.x).sub(s.mul(d.y)),
    lz = s.mul(d.x).add(c.mul(d.y));
  const q = uv();
  m.positionNode = Fn(() => {
    const right = vec3(d.y, 0, d.x.negate());
    return inst.xyz
      .add(right.mul(q.x.sub(0.5).mul(bake.w).mul(scale)))
      .add(vec3(0, q.y.mul(bake.h).sub(bake.bottom).mul(scale), 0));
  })();
  // the two nearest views and how far between them
  const view = fract(
    atan(lx, lz)
      .div(Math.PI * 2)
      .add(1),
  ).mul(VIEWS);
  const f0 = varying(floor(view)),
    k = varying(fract(view));
  const at = (f: Node1) =>
    vec2(
      f.mod(VIEWS).add(q.x).div(VIEWS),
      float(bake.rows - 1 - row)
        .add(q.y)
        .div(bake.rows),
    );
  const a0 = texture(bake.albedo, at(f0)),
    a1 = texture(bake.albedo, at(f0.add(1))),
    n0 = texture(bake.normal, at(f0)),
    n1 = texture(bake.normal, at(f0.add(1)));
  const a = mix(a0, a1, k);
  m.colorNode = a.rgb.mul(a.rgb);
  // the normal, from the tree's frame into the world's (turned by its yaw)
  const nl = mix(n0.xyz, n1.xyz, k).mul(2).sub(1);
  const nw = normalize(vec3(c.mul(nl.x).add(s.mul(nl.z)), nl.y, s.negate().mul(nl.x).add(c.mul(nl.z))));
  m.normalNode = transformNormalToView(nw);
  // the small mips average the gaps in: lift alpha by the mip level (as the leaves do), and fade in
  // by a screen-door dither (interleaved gradient noise)
  const img = bake.albedo.image as { width: number; height: number };
  const tuv = at(f0).mul(vec2(img.width, img.height));
  const lod = max(log2(max(dot(dFdx(tuv), dFdx(tuv)), dot(dFdy(tuv), dFdy(tuv)))).mul(0.5), 0);
  const ign = fract(fract(dot(screenCoordinate.xy, vec2(0.06711056, 0.00583715))).mul(52.9829189));
  m.opacityNode = a.a.mul(lod.mul(0.2).add(1)).mul(ign.lessThan(fade).select(float(1), float(0)));
  m.roughnessNode = float(0.85);
  return m;
}
