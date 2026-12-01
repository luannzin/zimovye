// The air in front of the camera, marched (docs/PLAN.md, B2): each pixel's ray stepped out to REACH
// metres through the fog's own density (mood.ts `densityAt`, the same layers the surfaces' fog
// integrates beyond it), each step lit by the sky (the fog's colour) and by the sun where the shadow
// map says the sun reaches it, through a phase that brightens the air toward the sun. Shafts through
// the crowns, a lit haze down a valley, the dark under the trees and the glow round a low sun all come
// out of the one march, as RDR2's and Crimson Desert's volumetric air does (froxels there; here a
// march a pixel, which needs no compute). At half the scene's resolution, each frame's steps shifted
// a little so the upscaler settles them, and read back across depth edges without bleeding.
import {
  abs,
  exp,
  Fn,
  float,
  getViewPosition,
  int,
  interleavedGradientNoise,
  Loop,
  lightShadowMatrix,
  max,
  min,
  mix,
  perspectiveDepthToViewZ,
  rtt,
  screenCoordinate,
  screenUV,
  select,
  texture,
  uniform,
  vec2,
  vec3,
  vec4,
} from "three/tsl";
import * as THREE from "three/webgpu";
import type { MoodState } from "./mood";

/** Metres the march covers: inside the sun's shadow box, past it the surfaces' fog takes over. */
export const REACH = 100;

type Node1 = THREE.Node<"float">;
type Node2 = THREE.Node<"vec2">;

/** `steps` along each ray (the shafts setting, video.ts). */
export function makeAir(
  depth: THREE.TextureNode,
  mood: MoodState,
  camera: THREE.PerspectiveCamera,
  steps: number,
) {
  const projInv = uniform(new THREE.Matrix4()),
    camWorld = uniform(new THREE.Matrix4()),
    eye = uniform(new THREE.Vector3()),
    near = uniform(camera.near),
    far = uniform(camera.far),
    // each frame's shift of the steps (0..1, a golden-ratio sequence)
    shift = uniform(0),
    // 1 while the sun's shadow map is there to read
    shadowed = uniform(0);
  // (the map is three's, made at the first shadowed render and remade when its size changes: read
  // through a node whose texture is set each frame, never a stale one)
  const blank = new THREE.DepthTexture(1, 1);
  blank.compareFunction = THREE.LessEqualCompare;
  const shadowMap = texture(blank);
  const sunMatrix = lightShadowMatrix(mood.sun);

  const march = Fn(() => {
    const at = screenUV;
    const view = getViewPosition(at, depth.sample(at).r, projInv);
    const ray = camWorld.mul(vec4(view, 1)).xyz.sub(eye);
    const dist = ray.length();
    const rd = ray.div(dist);
    const end = min(dist, REACH);
    const light = mood.airLight(rd);
    const j = interleavedGradientNoise(screenCoordinate.xy).add(shift).fract();
    const T = float(1).toVar(),
      S = vec3(0, 0, 0).toVar();
    // steps bunched toward the eye, where the shafts are sharpest
    Loop(steps, ({ i }) => {
      const a = float(i).div(steps),
        b = float(i).add(1).div(steps);
      const t = mix(a, b, j).pow(2).mul(end);
      const dt = b.mul(b).sub(a.mul(a)).mul(end);
      const p = eye.add(rd.mul(t));
      const s = sunMatrix.mul(vec4(p, 1));
      const c = s.xyz.div(s.w);
      const sc = vec3(c.x, c.y.oneMinus(), c.z);
      const inside = sc.x
        .greaterThanEqual(0)
        .and(sc.x.lessThanEqual(1))
        .and(sc.y.greaterThanEqual(0))
        .and(sc.y.lessThanEqual(1))
        .and(sc.z.lessThanEqual(1));
      const lit = select(inside, shadowMap.sample(sc.xy).compare(sc.z).r, float(1));
      const sun = mix(float(1), lit, shadowed);
      const tr = exp(mood.densityAt(p).mul(dt).negate());
      S.addAssign(light.sun.mul(sun).add(light.sky).mul(T).mul(float(1).sub(tr)));
      T.mulAssign(tr);
    });
    return vec4(S, T);
  })();
  const target = rtt(march, null, null, { resolutionScale: 0.5 });
  target.name = "air";

  const viewZ = (d: Node1) => perspectiveDepthToViewZ(d, near, far).negate();
  /**
   * The air in front of the pixel at `p` (screen uv), `z` its depth: rgb the light it adds, a how
   * much of what's behind shows through. Of the four half-resolution texels round it, those whose
   * depth is near its own count (a joint bilateral upsample), so a trunk doesn't wear the sky's haze.
   */
  function at(p: Node2, z: Node1) {
    const size = vec2(target.size(int(0)) as unknown as THREE.Node<"ivec2">);
    const g = p.mul(size).sub(0.5);
    const g0 = g.floor(),
      f = g.sub(g0);
    const z0 = viewZ(z);
    const sum = vec4(0, 0, 0, 0).toVar(),
      wsum = float(0).toVar();
    for (const [dx, dy] of [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ]) {
      const q = g0.add(vec2(dx, dy)).add(0.5).div(size);
      const zq = viewZ(depth.sample(q).r);
      const bil = (dx ? f.x : f.x.oneMinus()).mul(dy ? f.y : f.y.oneMinus());
      const w = bil.mul(float(1).div(abs(zq.sub(z0)).div(z0.mul(0.03).add(0.1)).add(0.02))).max(1e-4);
      sum.addAssign(target.sample(q).mul(w));
      wsum.addAssign(w);
    }
    return sum.div(max(wsum, 1e-4));
  }

  let n = 0;
  return {
    at,
    target,
    /** Per frame, before the lens renders: the camera, the steps' shift, the sun's shadow map. */
    frame() {
      projInv.value.copy(camera.projectionMatrixInverse);
      camWorld.value.copy(camera.matrixWorld);
      eye.value.copy(camera.position);
      near.value = camera.near;
      far.value = camera.far;
      shift.value = (n++ * 0.618034) % 1;
      const map = mood.sun.castShadow ? mood.sun.shadow.map?.depthTexture : null;
      shadowMap.value = map ?? blank;
      shadowed.value = map ? 1 : 0;
    },
    dispose() {
      target.dispose();
      blank.dispose();
    },
  };
}
