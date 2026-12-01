// The lens, after abyssal-garden's composite: the scene, sun shafts marched through the shadow map
// and blurred, a soft bloom mixed in (a haze around light, not a glow on everything), exposure, a
// gentle vignette, a filmic curve, an S-curve on luminance, highlights that lose a little colour, and
// a triangular dither that kills banding in the fog. With depth of field on, the world past the body
// softens a little, the far ridges most (Crimson Desert's lens: the eye stays on the survivor).
//
// With upscaling on (video.ts) the scene renders below the output resolution with a jittered camera,
// and a temporal upscaler (TAAU: Karis 2014, FSR 2's resolve) rebuilds a full-resolution image from
// the last frames, so a frame rendered at 60% of the pixels reads sharper than native-plus-SMAA.
// The input scale is the resolution setting, which dynamic resolution may lower to hold the rate.

import { bilateralBlur } from "three/addons/tsl/display/BilateralBlurNode.js";
import { bloom } from "three/addons/tsl/display/BloomNode.js";
import { gaussianBlur } from "three/addons/tsl/display/GaussianBlurNode.js";
import { ao } from "three/addons/tsl/display/GTAONode.js";
import { sharpen } from "three/addons/tsl/display/SharpenNode.js";
import { sss } from "three/addons/tsl/display/SSSNode.js";
import { taau } from "three/addons/tsl/display/TAAUNode.js";
import {
  agxToneMapping,
  dot,
  Fn,
  float,
  interleavedGradientNoise,
  max,
  min,
  mix,
  mrt,
  normalView,
  output,
  pass,
  perspectiveDepthToViewZ,
  positionLocal,
  positionPrevious,
  pow,
  rtt,
  screenCoordinate,
  screenUV,
  select,
  smoothstep,
  texture,
  uniform,
  vec2,
  vec3,
  vec4,
  velocity,
} from "three/tsl";
import * as THREE from "three/webgpu";
import { SCALE_MIN, type Video } from "../video";
import { makeAir, REACH } from "./air";
import type { MoodState } from "./mood";
import { overlay, sceneDepth } from "./overlay";
import { rand } from "./rand";

type V3 = ReturnType<typeof vec3>;

// The upscaler's motion vectors compare where a vertex is with where it was, and three takes "where
// it was" from the raw geometry, before a material's positionNode. Nearly everything here places its
// vertices in its positionNode (every instance of flora, the ground's chunks, grass, stones, the
// village), so each of their pixels read as flying in from the world's origin every frame, and the
// upscaler threw away its history there: stair-stepped edges and unsettled noise on the trees, rocks,
// walls and snow. The last position is taken after the positionNode instead, which leaves only the
// camera's motion (and three's own skinning, kept): the wind's sway, a few millimetres a frame, is
// left out.
const setupPosition = THREE.NodeMaterial.prototype.setupPosition;
THREE.NodeMaterial.prototype.setupPosition = function (this: THREE.NodeMaterial, builder) {
  const p = setupPosition.call(this, builder);
  // (needsPreviousData: the pass writes motion vectors; three's typings leave it out)
  const moving = (builder as typeof builder & { needsPreviousData(): boolean }).needsPreviousData();
  if (moving && this.positionNode !== null && !(builder.object as THREE.SkinnedMesh).isSkinnedMesh)
    positionPrevious.assign(positionLocal);
  return p;
};

/** `c` where it's a real colour (no NaN, nothing past half-float range), black where it isn't. */
const finite = (c: THREE.Node<"vec4">) => {
  const s = c.x.add(c.y).add(c.z).add(c.w);
  return select(s.equal(s).and(s.abs().lessThan(6e4)), c, vec4(0, 0, 0, 1));
};

/** The lens for the video settings `v` (video.ts): upscaling, occlusion, shafts, contact shadows, scale. */
export function makePost(
  renderer: THREE.WebGPURenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  mood: MoodState,
  v: Video,
  /** the shared detail noise (textures.ts), for the frost's ice */
  detail: THREE.Texture,
) {
  const pipe = new THREE.RenderPipeline(renderer);
  pipe.outputColorTransform = false;
  const scenePass = pass(scene, camera);
  // (the passes' names in the H overlay: gfx/profile.ts)
  scenePass.name = "scene";
  // every stage that holds render targets, freed together when the settings change (main.ts)
  const owned: { dispose(): void }[] = [scenePass];
  const temporal = v.aa > 0;
  // what the later stages read besides the colour: normals for the occlusion, motion for the upscaler.
  // Every material's colour is scrubbed on the way out: one pixel of NaN or infinity (a stray
  // highlight past half-float range, a fog integral at a grazing angle) would be blurred by the bloom
  // over the whole frame, or kept by the upscaler's history, and the screen would flash black
  scenePass.setMRT(
    mrt({
      output: finite(output),
      ...(v.ao > 0 ? { normal: normalView } : {}),
      ...(temporal ? { velocity } : {}),
    }),
  );
  const raw = scenePass.getTextureNode("output");
  const depth = scenePass.getTextureNode("depth");
  // the specks and puffs, drawn over the settled image at the output's resolution (overlay.ts):
  // premultiplied colour, and how much they cover
  sceneDepth.value = scenePass.getTexture("depth");
  const fxPass = pass(overlay, camera);
  fxPass.name = "overlay";
  owned.push(fxPass);
  const fx = fxPass.getTextureNode("output");
  const u = mood.u;
  const aspect = uniform(1);
  const camNear = uniform(camera.near),
    camFar = uniform(camera.far);
  /** how cold the body is, 0 warm .. 1 freezing (main.ts, from the warmth) */
  const frost = uniform(0);
  /** metres from the lens to the body: what's held sharp (main.ts) */
  const focus = uniform(3);
  /** the tone curve: 1 AgX, 0 the old ACES fit (for comparing them) */
  const curve = uniform(1);

  // Occlusion and contact shadows shade the scene before the upscaler, so their noise, turned each
  // frame, settles over the frames as the edges do; laid over the settled image instead, it stayed a
  // pepper of dark dots on the snow, and blurring it only smeared the dots.
  let aoTex: THREE.TextureNode | null = null;
  if (v.ao > 0) {
    const a = ao(depth, scenePass.getTextureNode("normal"), camera);
    a.resolutionScale = 0.5;
    a.radius.value = v.ao > 2 ? 0.7 : 0.5;
    a.thickness.value = 1.5;
    // (settled over frames, half the samples a frame do)
    a.useTemporalFiltering = temporal;
    a.samples.value = (temporal ? [0, 4, 6, 8] : [0, 6, 12, 16])[v.ao];
    owned.push(a);
    aoTex = a.getTextureNode();
  }
  // the air near the camera, marched, lit and shadowed by the sun (air.ts): the shafts setting
  const air = v.shafts > 0 ? makeAir(depth, mood, camera, [0, 12, 18, 24][v.shafts]) : null;
  if (air) owned.push(air);
  // (the surfaces' fog begins where the march ends)
  mood.marched.value = air ? REACH : 0;
  // contact shadows: the short shadows the shadow map's texels are too coarse for, under stones, at
  // the foot of walls, between blades
  let contact: THREE.TextureNode | null = null;
  if (v.contact > 0) {
    const s = sss(depth, camera, mood.sun);
    s.maxDistance.value = 0.6;
    s.thickness.value = 0.06;
    s.quality.value = v.contact > 1 ? 0.6 : 0.4;
    s.resolutionScale = 0.5;
    s.useTemporalFiltering = temporal;
    owned.push(s);
    contact = s.getTextureNode();
    // (without the upscaler nothing settles its march's noise: blurred across depth edges instead)
    if (!temporal) {
      const sb = bilateralBlur(contact);
      owned.push(sb);
      contact = sb.getTextureNode();
    }
  }
  // the scene with its occlusion and the air in front of it, at the scene's own resolution (kept in
  // step with it: `apply`)
  let lit: THREE.TextureNode = raw;
  let occlusion: ReturnType<typeof rtt> | null = null;
  if (aoTex || contact || air) {
    const k = Fn(() => {
      const c = raw.rgb.toVar();
      const d = depth.sample(screenUV).r;
      // metres to what this pixel shows
      const z = perspectiveDepthToViewZ(d, camNear, camFar).negate();
      // on what's near only: past a few tens of metres (and on the sky) the screen-space search
      // reaches across a whole silhouette and shades the air beside it in a hard-edged wedge
      if (aoTex) c.mulAssign(mix(float(1), aoTex.sample(screenUV).r, smoothstep(80, 35, z).mul(0.8)));
      // near only: far off, the march is noise at the scale of a pixel
      if (contact) c.mulAssign(mix(float(1), contact.sample(screenUV).r, smoothstep(12, 5, z).mul(0.4)));
      // what's behind the air shows through it, and the light it holds is added
      if (air) {
        const a = air.at(screenUV, d);
        c.assign(c.mul(a.w).add(a.xyz));
      }
      return vec4(c, 1);
    })();
    occlusion = rtt(k);
    occlusion.name = "occlusion";
    owned.push(occlusion);
    lit = occlusion;
  }
  // the image every later stage reads: upscaled and settled over frames, or the lit pass on Low
  let col: THREE.TextureNode = lit;
  if (temporal) {
    const t = taau(lit, depth, scenePass.getTextureNode("velocity"), camera);
    owned.push(t);
    col = t.getTextureNode();
  }

  // the soft image depth of field mixes toward: the settled one blurred at half resolution
  // (ponytail: one blur crossfaded by depth, so a sharp edge in front bleeds a faint halo into the
  // soft distance behind it; a gather by circle of confusion if that ever shows)
  let soft: THREE.TextureNode | null = null;
  if (v.dof > 0) {
    const b = gaussianBlur(col, 1, 2.5, { resolutionScale: 0.5 });
    owned.push(b);
    soft = b.getTextureNode();
  }
  // (the bloom sees the embers in the air too; scrubbed, as the scene's colour is)
  const fxc = finite(fx);
  const bl = bloom(finite(vec4(col.rgb.mul(float(1).sub(fxc.a)).add(fxc.rgb), 1)), 1, 0.65, 0.25);
  owned.push(bl);

  // A lens with character (K2): the colours part a little toward the corners, as a real lens's do (a
  // few pixels at the very corner, none in the middle); what moves fast across the frame smears
  // along its way over a third of the frame's time (its motion vectors, the upscaler's own), up to
  // 2% of the screen, as a film camera's shutter would; and a fine grain lies over the midtones.
  const velocityTex = temporal ? scenePass.getTextureNode("velocity") : null;
  const grainSeed = uniform(0);
  const graded = Fn(() => {
    const q = screenUV.sub(0.5);
    const fringe = q.mul(dot(q, q)).mul(0.012);
    let sharp: THREE.Node<"vec3"> = vec3(
      col.sample(screenUV.add(fringe)).r,
      col.sample(screenUV).g,
      col.sample(screenUV.sub(fringe)).b,
    );
    if (velocityTex) {
      // (the vectors are in the image's NDC, y up: half of them is uv, y down)
      const v = velocityTex.sample(screenUV).xy.mul(vec2(0.5, -0.5)).mul(0.33);
      const vl = v.length();
      const sweep = v.mul(min(vl, 0.02).div(max(vl, 1e-5)));
      let sum = sharp;
      for (const s of [-0.5, -0.3, -0.1, 0.1, 0.3, 0.5])
        sum = sum.add(col.sample(screenUV.add(sweep.mul(s))).rgb);
      sharp = sum.div(7);
    }
    const c = sharp.toVar();
    // metres to what this pixel shows
    const z = perspectiveDepthToViewZ(depth.sample(screenUV).r, camNear, camFar).negate();
    if (soft) {
      // sharp to some way past the body, then softening into the distance (never fully: the far
      // ridges still read as ridges)
      c.assign(mix(c, soft.sample(screenUV).rgb, smoothstep(focus.add(14), focus.add(120), z).mul(0.85)));
    }
    // the air's specks over the world
    c.assign(c.mul(float(1).sub(fxc.a)).add(fxc.rgb));
    const b = bl.rgb;
    c.assign(mix(c, b, u.bloom.mul(0.3)).add(b.mul(u.bloom.mul(0.2))));
    c.mulAssign(u.exposure);
    const q2 = screenUV.sub(0.5);
    c.mulAssign(float(1).sub(dot(q2, q2).mul(0.55)));
    // The tone curve: AgX (Sobotka), whose shoulder is long enough that lit snow, two to four times
    // middle grey, keeps its gradients; Narkowicz's ACES fit, the curve before it, pressed all of
    // that into one flat white and turned bright colours toward yellow and cyan. Given a third of a
    // stop more, AgX puts middle grey where the old curve did, so the moods' exposures still hold.
    // (AgX chosen in December 2026; the old curve stays a key away, `curve` 0 under T with H up,
    // for its deeper blue night)
    const aces = c
      .mul(c.mul(2.51).add(0.03))
      .div(c.mul(c.mul(2.43).add(0.59)).add(0.14))
      .clamp(0, 1);
    const agx = agxToneMapping(c, float(1.3)) as unknown as V3;
    const t = mix(aces, agx, curve).toVar();
    const l0 = dot(t, vec3(0.2126, 0.7152, 0.0722));
    const l = mix(l0, l0.mul(l0).mul(float(3).sub(l0.mul(2))), u.contrast.sub(1).mul(4).add(0.3).clamp(0, 1));
    t.mulAssign(l.div(max(l0, 0.0001)));
    t.assign(mix(t, vec3(l), smoothstep(0.55, 1, l).mul(0.12)));
    // (AgX is less saturated by design: an eighth more colour keeps the moods' own)
    t.assign(
      mix(vec3(l), t, u.saturation.mul(mix(float(0.93), float(1.05), curve))).add(
        vec3(0, 0.002, 0.007).add(u.lift),
      ),
    );
    // split tone: shadows lean cold steel, highlights a little warm, so a fire or a lit window is
    // the warmest thing in a cold frame
    t.mulAssign(mix(vec3(0.93, 0.98, 1.06), vec3(1.03, 1.0, 0.96), smoothstep(0.06, 0.6, l)));
    // the cold, when the body is losing it: the colour drains a little toward steel, and a soft
    // milky rime gathers in the corners and along the edges, never over the middle of the view.
    // Faint ice in it: the ridge noise laid around the centre (angle, radius), three turns of it so
    // the seam matches (the angle nudged off the centre's undefined atan2)
    const sq = screenUV.sub(0.5).mul(vec2(aspect, 1));
    const r = sq.length();
    const ang = sq.y.atan(sq.x.add(1e-4)).div(Math.PI * 2);
    const needles = texture(detail, vec2(ang.mul(3), r.mul(0.7))).w;
    const milk = texture(detail, sq.mul(1.1)).x;
    const reach = r.mul(1.2).add(milk.sub(0.5).mul(0.25)).add(needles.mul(0.08));
    const rime = smoothstep(float(1.25).sub(frost.mul(0.3)), float(1.6).sub(frost.mul(0.3)), reach).mul(
      frost.min(1),
    );
    const iceCol = vec3(0.8, 0.86, 0.92).mul(needles.mul(0.12).add(milk.mul(0.1)).add(0.85));
    t.assign(mix(t, vec3(l).mul(vec3(0.92, 0.97, 1.04)), frost.mul(0.22)));
    t.assign(mix(t, iceCol, rime.mul(0.55)));
    return vec4(pow(t.max(0), vec3(1 / 2.2)), 1);
  })();
  // the upscaler's resolve is soft: a contrast-adaptive sharpen gives the detail back (more of it
  // the further the image was scaled up)
  const sharpness = uniform(0.6);
  let shown = graded as unknown as THREE.Node<"vec4">;
  if (temporal) {
    const sh = sharpen(graded, sharpness);
    owned.push(sh);
    shown = sh as unknown as THREE.Node<"vec4">;
  }
  // last, over the sharpened image (the sharpen would amplify them): a dither against banding, and
  // the grain, new each frame, strongest in the midtones (none in black or white), 1.5% at grey
  pipe.outputNode = Fn(() => {
    const s = shown.rgb;
    const n = interleavedGradientNoise(screenCoordinate.xy)
      .add(interleavedGradientNoise(screenCoordinate.xy.add(37)))
      .sub(1);
    const ls = dot(s, vec3(0.2126, 0.7152, 0.0722)).clamp(0, 1);
    const grain = rand(screenCoordinate.x.mul(1.618).add(screenCoordinate.y.mul(3001)).add(grainSeed))
      .sub(0.5)
      .mul(ls.mul(ls.oneMinus()).mul(0.12));
    return vec4(s.add(n.div(255)).add(grain), 1);
  })();

  // Resolution: `ratio` is the share of the display's own pixels the scene renders. With the
  // upscaler the canvas keeps the display's pixels (more, over 100%, which the page scales down) and
  // only the scene pass shrinks; without it the canvas itself is scaled. Dynamic resolution moves the
  // ratio between half the setting (never under 33%) and the setting to hold the frame time.
  const dpr = window.devicePixelRatio;
  let ceil = 1,
    lo = 1,
    out = 1,
    ratio = 1,
    dynamic = true,
    acc = 0,
    frames = 0,
    target = 1000 / 60,
    pinned = false;
  const apply = () => {
    if (temporal) {
      scenePass.setResolutionScale(ratio / out);
      occlusion?.setResolutionScale(ratio / out);
      air?.target.setResolutionScale((0.5 * ratio) / out);
    } else renderer.setPixelRatio(dpr * ratio);
  };
  /** The resolution scale (share of the display's pixels, 0.33..2) and whether it may drop. */
  function setScale(scale: number, dyn: boolean) {
    // the canvas can't pass the GPU's 8192 px texture limit
    ceil = Math.min(scale, 8192 / (Math.max(innerWidth, innerHeight) * dpr));
    lo = Math.min(ceil, Math.max(SCALE_MIN, ceil * 0.5));
    out = temporal ? Math.max(1, ceil) : 1;
    if (temporal) renderer.setPixelRatio(dpr * out);
    sharpness.value = ceil >= 1 ? 0.45 : 0.6;
    dynamic = dyn;
    ratio = ceil;
    acc = frames = 0;
    apply();
  }
  setScale(v.scale, v.dynamic);
  function adapt(dt: number) {
    if (pinned || !dynamic) return;
    acc += dt;
    frames++;
    if (acc < 0.75) return;
    const ms = (acc / frames) * 1000;
    acc = frames = 0;
    let next = ratio;
    if (ms > target * 1.12) next = Math.max(lo, ratio * Math.sqrt(target / ms));
    else if (ms < target * 0.85) next = Math.min(ceil, ratio * 1.06);
    if (Math.abs(next - ratio) > 0.02) {
      ratio = next;
      apply();
    }
  }
  let grains = 0;
  function frame() {
    aspect.value = camera.aspect;
    grainSeed.value = ((grains++ * 0.618034) % 1) * 1000;
    air?.frame();
  }
  return {
    pipe,
    adapt,
    frame,
    setScale,
    /** A light the marched air holds round it this frame (air.ts `lamp`): what matters most first. */
    lamp(p: THREE.Vector3, c: THREE.Color, intensity: number) {
      air?.lamp(p, c, intensity);
    },
    /** Share of the display's pixels the scene renders now. */
    get ratio() {
      return ratio;
    },
    /** Holds the resolution at `r` (for comparing frames at fixed poses), or frees it with null. */
    pin(r: number | null) {
      pinned = r !== null;
      if (r !== null) {
        ratio = r;
        apply();
      }
    },
    /** Frame time to hold: the display's refresh or the frame-rate cap, whichever is slower (main.ts). */
    set target(ms: number) {
      target = ms;
    },
    /** How cold the body is, 0..1: the frost over the view. */
    set frost(k: number) {
      frost.value = k;
    },
    /** Metres from the lens to what it holds sharp: the body. */
    set focus(m: number) {
      focus.value = m;
    },
    /** Which tone curve: AgX, or the old ACES fit to compare it with (T under H, main.ts). */
    get agx() {
      return curve.value > 0.5;
    },
    set agx(on: boolean) {
      curve.value = on ? 1 : 0;
    },
    dispose() {
      for (const o of owned) o.dispose();
      pipe.dispose();
    },
  };
}
