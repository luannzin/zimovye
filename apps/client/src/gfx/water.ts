// The water and its ice: the Studyonaya from its spring to Gniloye, and the marsh (world: river.ts).
// One surface shades both, drawn after everything solid so it can read the frame under it. Open
// water is dark and clear: through it the bed, the stones and the legs of whoever's wading, bent by
// the waves and drunk by the depth (red first); on it the banks, the trees and the bodies over it,
// found by marching the depth (screen-space reflection), the sky where nothing's found. It runs with
// the current (two phases of the same ripples, sliding along the flow), moves where anything moves
// in it (ripples.ts: wakes, rings, foam), white in the rapids, slush and pans of ice riding it, a
// line of foam where it meets the ice. The ice is the world's map (river.ts): white and snowed over
// where it's thick, grey, then black and bare where it thins (thin ice holds no snow: the dark is
// the warning), clear enough to see the bed through, gas bubbles frozen in it in layers over the
// seeps, the wind scouring the snow off it in tongues, footprints showing the black ice through the
// dusting. Holes broken in it and cracks spreading under a weight (ice.ts) are drawn from a short
// list. The fall is an ice curtain with water running behind the gaps; snow pillows hang over the
// banks of open water, icicles under them.
import {
  HALF,
  heightAt,
  iceAt,
  type Noise,
  RIVER_STEP,
  RS,
  riverField,
  riverTangent,
  SIZE,
  WATER_Y,
  type World,
} from "@zimovye/world";
import {
  abs,
  attribute,
  cameraFar,
  cameraNear,
  cameraPosition,
  cameraProjectionMatrix,
  cos,
  dot,
  Fn,
  float,
  fract,
  If,
  Loop,
  max,
  mix,
  normalize,
  perspectiveDepthToViewZ,
  positionView,
  positionWorld,
  pow,
  reflect,
  screenUV,
  select,
  sin,
  smoothstep,
  texture,
  time,
  transformNormalToView,
  uniformArray,
  vec2,
  vec3,
  vec4,
  viewportDepthTexture,
  viewportSharedTexture,
} from "three/tsl";
import * as THREE from "three/webgpu";
import { bump } from "./bump";
import type { MoodState } from "./mood";
import type { Ripples } from "./ripples";
import { snowLit } from "./snowlight";
import type { Surfaces } from "./surfaces";
import { gridHeight } from "./terrain";
import type { GroundTex } from "./textures";
import type { Trails } from "./trails";
import type { Wind } from "./wind";

type Node1 = THREE.Node<"float">;
type Node2 = THREE.Node<"vec2">;
type Node3 = THREE.Node<"vec3">;

/** Holes broken in the ice and cracks spreading in it, at most this many of each (ice.ts). */
export const HOLES = 8,
  CRACKS = 16;

type Shade = {
  tex: GroundTex;
  detail: THREE.Texture;
  mood: MoodState;
  wind: Wind;
  trails: Trails;
  holes: ReturnType<typeof uniformArray>;
  cracks: ReturnType<typeof uniformArray>;
  /** the current here, m/s on the ground (the marsh: none) */
  flow: Node2;
  /** running water (the river), or still (the marsh: no current, but gas frozen in its ice) */
  running: boolean;
  /** steps of the screen-space reflection's march (the reflections setting), 0 for none */
  ssr: number;
  /** the live waves at a point (ripples.ts), or none (WebGL 2) */
  waves: Ripples["at"] | null;
  /** the photographed ice and the bed's pebbles */
  surfaces: Surfaces;
};

/** The water's (and the ice's) material. */
function surfaceMaterial(o: Shade) {
  const { tex, detail, mood, wind, trails } = o;
  const m = new THREE.MeshStandardNodeMaterial();
  const wp = positionWorld;
  const v = normalize(cameraPosition.sub(wp));
  const level = wp.y;
  const depth = level.sub(gridHeight(tex.height, wp.x, wp.z)).max(0);
  const uvW = wp.xz.add(HALF + 0.5).div(SIZE);
  const I = texture(tex.ice, uvW);
  // the ice a few metres round, blurred: open water near ice has its foam line
  const near = texture(tex.ice, uvW).level(float(3)).r;
  const speed = o.flow.length();
  const dist = wp.sub(cameraPosition).length();

  // --- holes and cracks (ice.ts): a hole is open water, a skin of new ice forming in it; a crack
  // is a star of white lines round where a weight stands, rings where it has started to give
  // (a broken edge: ragged at a hand's scale and a stride's, never in the cells' straight lines)
  const jag = texture(detail, wp.xz.mul(0.9))
    .x.sub(0.5)
    .mul(0.22)
    .add(texture(detail, wp.xz.mul(3.7)).y.sub(0.5).mul(0.08));
  const marks = Fn(() => {
    const hole = float(0).toVar(),
      skin = float(0).toVar(),
      crack = float(0).toVar(),
      give = float(0).toVar();
    Loop(HOLES, ({ i }) => {
      const H = o.holes.element(i) as unknown as THREE.Node<"vec4">;
      const d = wp.xz.sub(H.xy).length().add(jag);
      const inside = smoothstep(H.z.add(0.05), H.z.sub(0.05), d);
      If(inside.greaterThan(hole), () => {
        hole.assign(inside);
        skin.assign(H.w);
      });
    });
    Loop(CRACKS, ({ i }) => {
      const C = o.cracks.element(i) as unknown as THREE.Node<"vec4">;
      const rel = wp.xz.sub(C.xy);
      const d = rel.length();
      If(d.lessThan(C.z), () => {
        const fade = smoothstep(C.z, C.z.mul(0.6), d);
        // seven arms, each wandering a little
        for (let k = 0; k < 7; k++) {
          const a = C.w.mul(6.283).add(k * 0.897 + Math.sin(k * 7.1) * 0.25);
          const dir = vec2(cos(a), sin(a));
          const along = rel.dot(dir);
          const off = rel.x
            .mul(dir.y)
            .sub(rel.y.mul(dir.x))
            .add(sin(along.mul(4.3).add(k)).mul(along).mul(0.06));
          crack.assign(
            crack.max(
              smoothstep(0.014, 0.003, off.abs())
                .mul(smoothstep(-0.02, 0.05, along))
                .mul(fade),
            ),
          );
        }
        // rings where the plate has flexed
        const ring = smoothstep(0.02, 0.004, d.sub(C.z.mul(0.42)).abs()).add(
          smoothstep(0.02, 0.004, d.sub(C.z.mul(0.78)).abs()).mul(0.7),
        );
        crack.assign(crack.max(ring.mul(fade).mul(smoothstep(0.35, 0.55, texture(detail, rel.mul(0.7)).y))));
        give.assign(give.max(smoothstep(C.z.mul(0.35), float(0), d).mul(smoothstep(0.6, 1.4, C.z))));
      });
    });
    return vec4(hole, skin, crack, give);
  })().toVar();
  const hole = marks.x,
    skin = marks.y,
    give = marks.w;
  // (cracks are hairlines: past a few tens of metres they'd only shimmer)
  const crack = marks.z.mul(smoothstep(30, 12, dist));
  // the ice here, metres: the world's, or a hole's new skin
  const th = mix(I.r.mul(2.55), skin, hole).toVar();
  // where the ice ends: read a little blurred (the map's metre texels would scallop the edge) and
  // broken up by the noise, so the lead's edge is ragged as a broken plate's is
  const thE = mix(texture(tex.ice, uvW).level(float(1.2)).r.mul(2.55), skin, hole)
    .add(jag.mul(0.03))
    .toVar();
  const iceK = smoothstep(0.008, 0.018, thE).toVar();

  // --- open water. Two phases of the same ripples, each sliding along the current and reset in turn
  // (a flow map), so the water runs without the pattern ever stretching
  const T = 2.6;
  const p0 = fract(time.div(T)),
    p1 = fract(time.div(T).add(0.5));
  const w0 = float(1).sub(p0.mul(2).sub(1).abs());
  const ripple = (shift: Node2) => {
    const q = wp.xz.sub(shift);
    const a = texture(detail, q.mul(0.21)),
      b = texture(detail, q.mul(0.53).add(0.31)),
      c = texture(detail, q.mul(1.7).add(0.62));
    return vec3(a.x.add(b.y.mul(0.6)).add(c.x.mul(0.35)), a.y.add(b.x.mul(0.6)).add(c.y.mul(0.35)), c.z);
  };
  // (the marsh's water is still: one phase of it, and none of what the current does below)
  const running = o.running;
  const rA = ripple(running ? o.flow.mul(p0.mul(T)) : vec2(0, 0));
  const r = running ? mix(ripple(o.flow.mul(p1.mul(T)).add(vec2(0.37, 0.71))), rA, w0) : rA;
  // the wind's own ripples on still water, cat's paws running downwind in the gusts
  const gust = wind.gust(wp.xz);
  const paws = texture(detail, wp.xz.sub(wind.u.travel.mul(0.35)).mul(0.09)).xy.sub(0.5);
  const rough = smoothstep(0.2, 2.6, speed);
  // standing waves in the rapids: still, while the water runs through them
  const fdir = o.flow.div(speed.max(0.01));
  const along = wp.xz.dot(fdir),
    across = wp.xz.dot(vec2(fdir.y.negate(), fdir.x));
  // (in patches: where the bed shoals or a stone breaks the surface, never in rows bank to bank)
  const patch = texture(detail, wp.xz.div(9.5)).x.add(texture(detail, wp.xz.div(3.1)).y.mul(0.4));
  const shoal = smoothstep(0.9, 0.25, depth);
  const stand = sin(
    along
      .mul(2.4)
      .add(sin(across.mul(0.9)).mul(1.4))
      .add(patch.mul(6)),
  );
  const calm = r.xy
    .sub(0.95)
    .mul(mix(float(0.26), float(0.75), rough))
    .add(paws.mul(smoothstep(1.5, 8, wind.u.speed.mul(gust))).mul(0.4));
  // the live waves (ripples.ts): what's moving in the water, its wakes and rings, off the ice's edge
  const live = o.waves ? o.waves(wp.xz) : null;
  const slope = (
    running
      ? calm.add(
          fdir.mul(
            stand
              .mul(smoothstep(1.4, 2.8, speed))
              .mul(smoothstep(0.45, 0.8, patch))
              .mul(0.18),
          ),
        )
      : calm
  )
    .add(live ? live.slope.mul(3) : vec2(0, 0))
    .toVar();
  // whitewater: fast and shallow, torn along the current (two phases sliding with it, as the ripples)
  const tornAt = (shift: Node2) => {
    const q = wp.xz.sub(shift);
    return texture(detail, vec2(q.dot(vec2(fdir.y.negate(), fdir.x)).mul(0.8), q.dot(fdir).mul(0.18))).x;
  };
  const white = running
    ? smoothstep(
        0.7,
        1.0,
        mix(mix(tornAt(o.flow.mul(p1.mul(T))), tornAt(o.flow.mul(p0.mul(T))), w0), r.z, 0.35)
          .add(speed.mul(0.12))
          .add(shoal.mul(0.35))
          .add(patch.sub(0.6).mul(0.6)),
      )
        .mul(smoothstep(1.2, 2.4, speed))
        .toVar()
    : float(0);
  // foam gathered along the ice's edge, and slush (frazil) riding the slow water in clots
  const edge = smoothstep(0.0, 0.12, near.mul(2.55)).mul(float(1).sub(iceK));
  const clot = r.x.mul(0.6).add(texture(detail, wp.xz.sub(o.flow.mul(p0.mul(T))).mul(0.37)).y.mul(0.5));
  const slush = smoothstep(0.85, 1.0, clot.add(edge.mul(0.35)))
    .mul(smoothstep(2.2, 0.6, speed))
    .mul(float(1).sub(white))
    .toVar();
  // (and the foam the live water churns: broken by the ripple noise into lace, not a flat white)
  const churn = live ? smoothstep(0.05, 0.6, live.foam.mul(r.y.mul(0.9).add(0.4))) : float(0);
  const foam = smoothstep(0.75, 0.95, r.y.add(edge.mul(0.45)))
    .mul(edge)
    .max(white)
    .max(churn.mul(float(1).sub(iceK)));

  // the bed, seen through the water: stones and silt, shifted by the refraction and the ripples
  const vy = v.y.max(0.22);
  const bedXZ = wp.xz.sub(v.xz.div(vy).mul(depth.mul(0.7))).add(slope.mul(depth.mul(0.25)));
  // (the photographed pebbles, wet: darker, and their colour deeper, than the same stones dry)
  const pebbles = o.surfaces.layer("pebbles").at(bedXZ);
  const bedTone = texture(detail, bedXZ.div(5.3)).x;
  const bed = vec3(0.06, 0.054, 0.042)
    .mul(pebbles.color.mul(pebbles.color).mul(0.6).add(pebbles.color.mul(0.4)))
    .mul(bedTone.mul(0.6).add(0.6));
  // the water drinks the light: red first, the bed gone into tea-black below a metre or two
  const path = depth.div(vy);
  const absorb = vec3(path.mul(-2.3).exp(), path.mul(-1.3).exp(), path.mul(-1.1).exp());
  const deep = mix(
    vec3(0.004, 0.009, 0.01),
    vec3(0.016, 0.016, 0.008),
    smoothstep(WATER_Y + 0.1, WATER_Y, level),
  );
  // (under the shelf's edge, its shadow on the water)
  const shelfShade = smoothstep(0.0, 0.08, near.mul(2.55)).mul(float(1).sub(iceK)).mul(0.45);
  const water = mix(deep, bed, absorb).mul(float(1).sub(shelfShade)).toVar();

  // --- the ice. Its body: milky grey where it's thick and old, clear (and so as black as the water
  // under it) where it's thin and new. The photographed ice (surfaces.ts) gives the plates their
  // tone and the old cracks their white planes (its brightest tenth), turned off the world's axes
  const Ice = o.surfaces.layer("ice");
  const ice = Ice.at(vec2(wp.x.mul(0.8).sub(wp.z.mul(0.6)), wp.x.mul(0.6).add(wp.z.mul(0.8))));
  const iceL = ice.color.dot(vec3(0.3, 0.59, 0.11));
  const planes = smoothstep(1.3, 2.4, iceL);
  const clear = smoothstep(0.32, 0.06, th);
  const body0 = mix(
    vec3(0.3, 0.34, 0.37).mul(smoothstep(0.45, 1.1, iceL).mul(0.3).add(0.85)),
    water.mul(0.85).add(vec3(0.004, 0.006, 0.008)),
    clear,
  );
  // gas frozen in layers over the marsh's seeps: white discs, each layer deeper, seen through the
  // clear ice (the river has none)
  const gas = I.g;
  let discs: Node1 = float(0);
  for (const [dk, sc, a] of running
    ? []
    : ([
        [0.03, 1.9, 1],
        [0.09, 2.7, 0.75],
        [0.17, 3.6, 0.5],
      ] as const)) {
    const off = v.xz.div(vy).mul(-dk);
    const D = texture(
      tex.stones,
      wp.xz
        .add(off)
        .mul(sc / 3.2)
        .add(dk * 7),
    );
    discs = discs.max(
      smoothstep(0.08, 0.2, D.x)
        .mul(smoothstep(gas.add(0.02), gas.sub(0.05), D.y))
        .mul(a),
    );
  }
  const body1 = mix(body0, vec3(0.62, 0.66, 0.7), discs.mul(smoothstep(0.08, 0.3, gas)).mul(0.85));
  // the ice's own cracks: white planes in it, the old ones healed grey (fewer in the thinnest, newest)
  const old = planes
    .mul(smoothstep(0.03, 0.12, th))
    .mul(clear.mul(-0.5).add(1))
    .mul(smoothstep(60, 20, dist));
  const body2 = mix(body1, vec3(0.5, 0.55, 0.6), old.max(crack).mul(0.8));
  // frost flowers on the new ice: white rosettes growing on thin, still black ice
  const flower = smoothstep(
    0.62,
    0.78,
    texture(detail, wp.xz.mul(2.3))
      .y.add(texture(detail, wp.xz.mul(0.4)).x.mul(0.4))
      .sub(0.2),
  )
    .mul(smoothstep(0.012, 0.03, th))
    .mul(smoothstep(0.1, 0.05, th));
  // (and where it's started to give, water seeps up through the cracks and darkens it)
  const body = mix(body2, vec3(0.7, 0.73, 0.77), flower.mul(0.7))
    .mul(float(1).sub(give.mul(0.55)))
    .toVar();

  // snow on the ice: as much as lies anywhere, but none on thin ice (it slushes and sinks), scoured
  // off in tongues lying along the wind, and pressed through to the ice in every footprint
  const wd = wind.u.dir;
  const wAlong = wp.xz.dot(wd),
    wAcross = wp.xz.dot(vec2(wd.y.negate(), wd.x));
  const tongue = texture(detail, vec2(wAcross.div(11), wAlong.div(47)))
    .x.add(texture(detail, vec2(wAcross.div(2.6), wAlong.div(13))).y.mul(0.45))
    .toVar();
  const scour = smoothstep(0.74, 0.6, tongue);
  const tuv = wp.xz.sub(trails.origin).div(trails.span);
  const inSq = smoothstep(0, 0.04, tuv.x)
    .mul(smoothstep(1, 0.96, tuv.x))
    .mul(smoothstep(0, 0.04, tuv.y))
    .mul(smoothstep(1, 0.96, tuv.y));
  const print = smoothstep(0.03, 0.12, texture(trails.texture, tuv).r).mul(inSq);
  const snow = mood
    .snowOn(float(1), wp)
    .mul(smoothstep(0.06, 0.18, th))
    .mul(float(1).sub(scour.mul(0.85)))
    .mul(float(1).sub(print.mul(0.9)))
    .mul(float(1).sub(give))
    .toVar();
  // the edge of the open water: a dark wet band on the ice, a pale lip where its broken edge catches
  // the light
  const rim = smoothstep(0.05, 0.018, thE).mul(iceK);
  const lip = smoothstep(0.016, 0.022, thE).mul(smoothstep(0.036, 0.022, thE));

  // --- together
  const openCol = mix(mix(water, vec3(0.55, 0.58, 0.6), slush.mul(0.85)), vec3(0.82, 0.85, 0.88), foam);
  const iceCol2 = mix(mix(body, body.mul(0.5), rim), vec3(0.6, 0.66, 0.72), lip.mul(0.6));
  m.colorNode = mix(mix(openCol, iceCol2, iceK), mood.SNOW, snow);

  // the normal: ripples on the water, a bare ice's faint undulation and the scan's cracked relief
  // (its tilt turned back from its frame, as a slope: downhill is where the normal leans), the snow's
  // wind ripples
  const iceN = texture(detail, wp.xz.mul(0.13))
    .xy.sub(0.5)
    .mul(0.06)
    .sub(
      vec2(
        ice.normal.x.mul(0.8).add(ice.normal.y.mul(0.6)),
        ice.normal.y.mul(0.8).sub(ice.normal.x.mul(0.6)),
      ).mul(0.35),
    );
  const snowN = vec2(wd.x, wd.y).mul(cos(wAlong.mul(5.5).add(tongue.mul(9))).mul(0.06));
  const sl = mix(mix(slope, iceN, iceK), snowN, snow);
  const nUp = normalize(vec3(sl.x.negate(), 1, sl.y.negate()));
  m.normalNode = transformNormalToView(nUp);
  m.roughnessNode = mix(
    mix(
      mix(mix(float(0.05), float(0.18), rough), float(0.6), slush.max(foam)),
      mix(float(0.07), float(0.35), smoothstep(0.1, 0.4, th).max(old)).mul(ice.rough.div(Ice.rough)),
      iceK,
    ),
    float(0.72),
    snow,
  );
  m.metalnessNode = float(0);

  // --- what's under the water and what it mirrors, read from the frame itself (the water is drawn
  // after everything solid). Through the open water and through clear ice: the bed, the stones, the
  // legs of whoever's wading, bent by the waves and drunk by the depth. On it: the banks, the trees,
  // the bodies standing over it, marched for in the depth (screen-space reflection), the sky where
  // nothing's found.
  const nV = transformNormalToView(nUp);
  const sceneZ = (uv: Node2) =>
    perspectiveDepthToViewZ(viewportDepthTexture(uv, float(0)).x, cameraNear, cameraFar);
  const fragZ = positionView.z;
  const bentUV = screenUV.add(nV.xy.mul(vec2(1, -1)).mul(float(0.06).div(positionView.length().max(1))));
  const t0 = fragZ.sub(sceneZ(bentUV));
  // (where the bend reaches something in front of the water, look straight through instead)
  const throughUV = select(t0.greaterThan(0), bentUV, screenUV);
  const thick = fragZ.sub(sceneZ(throughUV)).max(0);
  const behind = viewportSharedTexture(throughUV, float(0)).rgb;
  const pass = vec3(thick.mul(-2.2).exp(), thick.mul(-1.25).exp(), thick.mul(-1.0).exp());
  const murk = mix(
    vec3(0.006, 0.013, 0.014),
    vec3(0.02, 0.019, 0.01),
    smoothstep(WATER_Y + 0.1, WATER_Y, level),
  ).mul(mood.u.horizon.mul(1.4).add(0.04));
  m.backdropNode = behind.mul(pass).add(murk.mul(vec3(1, 1, 1).sub(pass)));
  // how much of the surface is clear: open water, and thin clear ice, but not foam, slush or snow
  const clearIce = smoothstep(0.25, 0.04, th).mul(iceK).mul(0.75);
  const seeThrough = float(1)
    .sub(iceK)
    .max(clearIce)
    .mul(float(1).sub(snow))
    .mul(float(1).sub(foam))
    .mul(float(1).sub(slush.mul(0.85)))
    .mul(float(1).sub(old.max(crack).mul(0.8)))
    .mul(float(1).sub(discs.mul(0.9)));
  m.backdropAlphaNode = seeThrough;
  m.transparent = true;
  m.depthWrite = true;

  const fres = pow(float(1).sub(max(dot(nUp, v), 0)), 5)
    .mul(0.97)
    .add(0.03);
  let emissive: Node3 = vec3(0, 0, 0);
  let found: Node1 = float(0);
  if (o.ssr > 0) {
    // (the mirror's own normal: the long swell of the surface, the small ripples only wobbling it, so
    // the banks come back whole and bent, not scattered into patches)
    const nMirror = transformNormalToView(normalize(vec3(sl.x.mul(-0.3), 1, sl.y.mul(-0.3))));
    const R = reflect(positionView.normalize(), nMirror);
    const toUV = (p: Node3) => {
      const clip = cameraProjectionMatrix.mul(vec4(p, 1));
      return clip.xy.div(clip.w).mul(vec2(0.5, -0.5)).add(0.5);
    };
    const march = Fn(() => {
      const hitUV = vec2(0, 0).toVar(),
        hit = float(0).toVar(),
        t = float(0.3).toVar(),
        lo = float(0).toVar(),
        hi = float(0).toVar();
      Loop(o.ssr, () => {
        const p = positionView.add(R.mul(t));
        const uv = toUV(p);
        const z = sceneZ(uv);
        const onScreen = uv.x
          .greaterThan(0)
          .and(uv.x.lessThan(1))
          .and(uv.y.greaterThan(0))
          .and(uv.y.lessThan(1));
        If(
          hit
            .equal(0)
            .and(onScreen)
            .and(p.z.lessThan(z))
            .and(z.sub(p.z).lessThan(t.mul(0.3).add(0.5))),
          () => {
            hit.assign(1);
            hi.assign(t);
          },
        );
        If(hit.equal(0), () => {
          lo.assign(t);
        });
        t.mulAssign(o.ssr > 12 ? 1.28 : 1.5);
      });
      // closed in on the surface it crossed, halving the step each time
      for (let k = 0; k < 5; k++) {
        const mid = lo.add(hi).mul(0.5);
        const p = positionView.add(R.mul(mid));
        const behindIt = p.z.lessThan(sceneZ(toUV(p)));
        hi.assign(select(behindIt, mid, hi));
        lo.assign(select(behindIt, lo, mid));
      }
      hitUV.assign(toUV(positionView.add(R.mul(hi))));
      // (faded toward the screen's edges, and where the ray turns back toward the eye)
      const edgeFade = smoothstep(0, 0.08, hitUV.x)
        .mul(smoothstep(1, 0.92, hitUV.x))
        .mul(smoothstep(0, 0.08, hitUV.y))
        .mul(smoothstep(1, 0.92, hitUV.y));
      return vec3(hitUV, hit.mul(edgeFade).mul(smoothstep(0.3, -0.1, R.z)));
    })().toVar();
    found = march.z
      .mul(float(1).sub(snow))
      .mul(float(1).sub(foam))
      .mul(float(1).sub(iceK.mul(0.5)));
    emissive = viewportSharedTexture(march.xy, float(0)).rgb.mul(fres).mul(found);
  }
  // open water down in its banks sees less sky than the sky map thinks, and none where something
  // stands in the reflection: the sun's glints off the ripples are what's left bright on it
  const low = smoothstep(0.55, 0.12, v.y);
  m.aoNode = mix(mix(float(0.75), float(0.38), low), float(1), iceK.max(snow).max(foam)).mul(
    float(1).sub(found.mul(0.9)),
  );
  m.emissiveNode = emissive;
  return m;
}

/**
 * The river as a ribbon: a row of vertices across it at every sample, a little past its water's
 * edges on either side (the banks rise through the ends), level across, with the current on each
 * vertex: fastest down its line, slack at its edges. At the fall the ribbon turns down over the lip
 * in more rows, a curtain to the plunge pool, flaring at its foot where the ice has built a cone.
 */
function riverGeometry(world: World, noise: Noise) {
  const R = world.river,
    P = R.pts;
  /** A strip of rows of K + 1 vertices across, joined row to row. */
  const strip = (K: number) => {
    const pos: number[] = [],
      flow: number[] = [],
      cols: number[] = [];
    const idx: number[] = [];
    let rows = 0;
    return {
      row(
        x: number,
        y: number,
        z: number,
        tx: number,
        tz: number,
        hw: number,
        sp: number,
        /** how far the curtain's ice columns stand out of it here (0 on the river) */
        bulge = 0,
      ) {
        const nx = -tz,
          nz = tx;
        for (let k = 0; k <= K; k++) {
          const u = (k / K) * 2 - 1;
          const lat = u * (hw + 1.2);
          // (columns: where the spray froze thickest the ice stands out in rounded pillars)
          const c = bulge ? Math.max(0, noise.n2(lat * 0.55, 7.3) + 0.35) : 0;
          const col = bulge * c ** 1.5;
          pos.push(x + nx * lat + tx * col, y, z + nz * lat + tz * col);
          cols.push(Math.min(1, c));
          const prof = Math.max(0.12, 1 - (lat / Math.max(hw, 0.5)) ** 2);
          flow.push(tx * sp * prof, tz * sp * prof);
        }
        if (rows > 0)
          for (let k = 0; k < K; k++) {
            const a = (rows - 1) * (K + 1) + k,
              b = a + 1,
              c = a + K + 1,
              d = c + 1;
            idx.push(a, c, b, b, c, d);
          }
        rows++;
      },
      /** The next row starts the strip afresh, unjoined to the last. */
      cut() {
        rows = 0;
      },
      geometry() {
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute("flow", new THREE.Float32BufferAttribute(flow, 2));
        g.setAttribute("col", new THREE.Float32BufferAttribute(cols, 1));
        g.setIndex(idx);
        g.computeVertexNormals();
        g.computeBoundingSphere();
        return g;
      },
    };
  };
  const river = strip(14),
    curtain = strip(40),
    t = [0, 0];
  for (let i = 0; i < R.n; i++) {
    const o = i * RS;
    const [tx, tz] = riverTangent(R, i, t);
    river.row(P[o], P[o + 2], P[o + 1], tx, tz, P[o + 3], P[o + 5]);
    if (i === R.falls) {
      // (the river breaks off at the lip: the curtain takes it down)
      river.cut();
      // the curtain, a mesh of its own: over the lip, down, and out over its cone of ice
      const o2 = (i + 1) * RS;
      const top = P[o + 2],
        foot = P[o2 + 2];
      const M = 26;
      for (let s = 0; s <= M; s++) {
        const u = s / M;
        // (falls away steeply after a rounded lip; the last quarter flares out into the cone of ice
        // the spray has built at its foot)
        const drop = u < 0.12 ? (u / 0.12) ** 2 * 0.06 : 0.06 + ((u - 0.12) / 0.88) ** 1.1 * 0.94;
        const outward = u < 0.75 ? 0.4 * Math.sin(u * Math.PI * 0.65) : 0.4 + ((u - 0.75) / 0.25) ** 2 * 3.2;
        const x = P[o] + tx * outward,
          z = P[o + 1] + tz * outward;
        // the columns swell toward the foot, where the ice is oldest
        const bulge = (0.35 + 1.1 * u) * Math.sin(Math.min(1, u * 6) * Math.PI * 0.5);
        curtain.row(x, top - (top - foot) * drop, z, tx, tz, P[o + 3] * (1 + 0.1 * u), 0, bulge);
      }
    }
  }
  return { river: river.geometry(), curtain: R.falls >= 0 ? curtain.geometry() : null };
}

/**
 * The fall's curtain: old ice in columns where the spray froze (the mesh's own bulges), white where
 * it's full of air and a deep cold blue-green in its grooves; between the columns the black water
 * runs on behind in white threads.
 */
function curtainMaterial(detail: THREE.Texture, mood: MoodState) {
  const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide });
  const wp = positionWorld;
  const col = attribute("col", "float");
  const across = wp.x.add(wp.z);
  const ribs = texture(detail, vec2(across.mul(1.3), wp.y.mul(0.07))).w;
  // (the cone at its foot is all ice, whatever the columns above it)
  // (whichever way the strip is wound)
  const up = attribute("normal", "vec3").y.abs();
  const column = smoothstep(0.12, 0.45, col.add(ribs.sub(0.5).mul(0.25))).max(smoothstep(0.15, 0.55, up));
  const threads = smoothstep(
    0.55,
    0.85,
    texture(detail, vec2(across.mul(2.2), wp.y.mul(0.09).add(time.mul(0.9)))).x.add(
      texture(detail, vec2(across.mul(5.1), wp.y.mul(0.3).add(time.mul(2.3)))).y.mul(0.4),
    ),
  );
  const groove = smoothstep(0.35, 0.75, ribs);
  const ice = mix(
    vec3(0.08, 0.2, 0.24),
    mix(
      vec3(0.5, 0.6, 0.66),
      vec3(0.8, 0.84, 0.87),
      texture(detail, vec2(across.mul(0.4), wp.y.mul(0.15))).x,
    ),
    groove.mul(0.75).add(col.mul(0.25)),
  );
  const fallCol = mix(mix(vec3(0.012, 0.016, 0.018), vec3(0.7, 0.74, 0.77), threads.mul(0.85)), ice, column);
  // snow on whatever ledge of it faces up
  m.colorNode = mix(fallCol, mood.SNOW, mood.snowOn(up, wp).mul(column));
  m.normalNode = bump(
    transformNormalToView(attribute("normal", "vec3")) as never,
    ribs.mul(0.06).mul(column).add(threads.mul(0.015)),
  );
  m.roughnessNode = mix(float(0.08), float(0.3), groove);
  // (light through the clear ice: the sky's glow in it)
  m.emissiveNode = mood.u.horizon.mul(float(1).sub(groove).mul(column).mul(0.06));
  return m;
}

/**
 * The snow pillows along the banks, where the snow on the bank rounds over the water and is cut
 * under by it (refs/water/: the creeks' banks), lumpy along their length, low where the river is
 * frozen and the snow just runs out onto the ice. Each bank's water's edge is found on the ground
 * itself. With them, the icicles that hang under the overhang where the water's open below.
 */
function bankGeometry(world: World, noise: Noise) {
  const R = world.river,
    P = R.pts,
    H = world.ground.height;
  const pos: number[] = [],
    idx: number[] = [];
  const icicles: number[] = [];
  // the profile, outward (away from the water) and up, as shares of the pillow's height / overhang
  const prof: [number, number][] = [
    [1.6, -0.45],
    [1.0, 0.92],
    [0.5, 1.0],
    [0.12, 0.88],
    [-1.0, 0.55],
    [-0.8, 0.18],
    [-0.15, 0.0],
  ];
  const NP = prof.length;
  const t = [0, 0];
  for (const side of [1, -1]) {
    let rows = 0;
    const last = R.falls >= 0 ? R.falls : -1;
    for (let f = 1; f < R.n - 2; f += 0.25) {
      // (none over the lip of the fall, where the curtain is)
      if (last >= 0 && Math.abs(f - last) < 1.5) {
        rows = 0;
        continue;
      }
      const x = riverField(R, f, 0),
        z = riverField(R, f, 1),
        surf = riverField(R, f, 2),
        hw = riverField(R, f, 3);
      const [tx, tz] = riverTangent(R, f, t);
      const ox = -tz * side,
        oz = tx * side;
      // the water's edge on this bank
      let lat = hw * 0.4;
      while (lat < hw + 4 && heightAt(H, x + ox * lat, z + oz * lat) < surf + 0.03) lat += 0.08;
      if (lat >= hw + 4 || surf <= WATER_Y + 0.05) {
        rows = 0;
        continue;
      }
      const ex = x + ox * lat,
        ez = z + oz * lat;
      const s = f * RIVER_STEP;
      const open = iceAt(world.water.ice, ex - ox * 0.6, ez - oz * 0.6) < 0.01;
      // lumps: a pillow a metre or two long, then the next
      const lump = 0.5 + 0.5 * Math.abs(noise.n2(s / 1.7 + side * 13.1, 3.3));
      const hgt = (open ? 0.28 + 0.42 * lump : 0.12 + 0.18 * lump) * (0.85 + 0.3 * noise.n2(s / 9, side * 7));
      const over = open ? 0.12 + 0.38 * lump : 0.05;
      for (let k = 0; k < NP; k++) {
        const [po, py] = prof[k];
        const out = po < 0 ? po * over : po * (0.3 + hgt);
        pos.push(ex + ox * out, surf + py * hgt + 0.02, ez + oz * out);
      }
      if (rows > 0) {
        const base = pos.length / 3 - 2 * NP;
        for (let k = 0; k < NP - 1; k++) {
          const p0 = base + k,
            p1 = base + k + 1,
            q0 = p0 + NP,
            q1 = p1 + NP;
          // (wound so the pillow's outside faces out whichever bank it's on)
          if (side > 0) idx.push(p0, q0, p1, p1, q0, q1);
          else idx.push(p0, p1, q0, p1, q1, q0);
        }
      }
      rows++;
      // icicles under the overhang, where the water's open
      if (open && over > 0.2 && Math.abs(noise.n2(s * 3.1, side * 5.7)) > 0.35) {
        const len = Math.min(hgt * 0.45, 0.06 + 0.45 * Math.abs(noise.n2(s * 7.3, side)));
        icicles.push(
          ex - ox * over * 0.75,
          surf + hgt * 0.5,
          ez - oz * over * 0.75,
          len,
          0.012 + 0.03 * lump,
        );
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  // the fall's columns: hanging off its lip, the long ones down to the cone, and spray-ice on the
  // gorge walls either side
  if (R.falls >= 0) {
    const o = R.falls * RS;
    const [x, z, top, hw] = [P[o], P[o + 1], P[o + 2], P[o + 3]];
    const drop = top - P[(R.falls + 1) * RS + 2];
    const [tx, tz] = riverTangent(R, R.falls, t);
    // a drapery: a few great pillars where the columns are (the same noise as the curtain's bulges),
    // reaching to the cone, and shorter, thinner ones between them, clustered, none in a row
    for (let k = 0; k < 46; k++) {
      const u = ((k + 0.5) / 46) * 2 - 1 + (noise.n2(k * 2.3, 1.7) * 0.6) / 46;
      const lat = u * (hw + 1.4);
      const col = Math.max(0, noise.n2(lat * 0.55, 7.3) + 0.35);
      const n1 = Math.abs(noise.n2(k * 0.73, 19.1));
      if (col < 0.15 && n1 < 0.35) continue;
      const pillar = col > 0.55;
      const len = drop * (pillar ? 0.75 + 0.27 * n1 : 0.12 + 0.45 * n1 ** 1.4);
      const rad = pillar ? 0.3 + 0.45 * col : 0.06 + 0.2 * n1;
      const fw = 0.25 + 0.6 * col ** 1.5 + 0.15 * Math.abs(noise.n2(k * 1.9, 4.4));
      icicles.push(x - tz * lat + tx * fw, top + 0.1, z + tx * lat + tz * fw, len, rad);
    }
  }
  return { g, icicles: new Float32Array(icicles) };
}

/** A tapered, slightly knobbly icicle a metre long, its root at the origin, hanging down -y. */
function icicleGeometry() {
  const g = new THREE.CylinderGeometry(1, 0.02, 1, 7, 6, true);
  g.translate(0, -0.5, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    const k = 1 + 0.18 * Math.sin(y * 23) * (1 + y);
    p.setX(i, p.getX(i) * k);
    p.setZ(i, p.getZ(i) * k);
  }
  g.computeVertexNormals();
  return g;
}

/** A pancake of ice: a disc, its rim turned up where it has knocked against the others. */
function panGeometry() {
  const pts = [
    new THREE.Vector2(0, 0.05),
    new THREE.Vector2(0.75, 0.05),
    new THREE.Vector2(0.92, 0.1),
    new THREE.Vector2(1.0, 0.06),
    new THREE.Vector2(0.98, -0.04),
  ];
  return new THREE.LatheGeometry(pts, 14);
}

export function makeWater(
  world: World,
  noise: Noise,
  tex: GroundTex,
  detail: THREE.Texture,
  mood: MoodState,
  wind: Wind,
  trails: Trails,
  /** the reflections setting (video.ts): none, a short screen-space march, a long one */
  reflections: number,
  /** the weather setting: how many pans of ice ride the river */
  effects: number,
  /** the live waves (ripples.ts) */
  ripples: Ripples,
  surfaces: Surfaces,
) {
  const group = new THREE.Group();
  const holeData = Array.from({ length: HOLES }, () => new THREE.Vector4(0, 0, -1, 0));
  const crackData = Array.from({ length: CRACKS }, () => new THREE.Vector4(0, 0, -1, 0));
  const holes = uniformArray(holeData, "vec4"),
    cracks = uniformArray(crackData, "vec4");
  // (the reflections setting: how far the screen-space march looks)
  const ssr = [0, 10, 18][reflections];
  const base = {
    tex,
    detail,
    mood,
    wind,
    trails,
    holes,
    cracks,
    waves: ripples.on ? ripples.at : null,
    ssr,
    surfaces,
  };

  // the marsh: frozen but for its leads and seeps
  const lakeMat = surfaceMaterial({ ...base, flow: vec2(0, 0), running: false });
  const lake = new THREE.Mesh(new THREE.PlaneGeometry(760, 760, 1, 1).rotateX(-Math.PI / 2), lakeMat);
  lake.position.set(360, WATER_Y, 360);
  lake.receiveShadow = true;
  // the river (drawn behind the marsh where they overlap at its mouth)
  const riverMat = surfaceMaterial({ ...base, flow: attribute("flow", "vec2"), running: true });
  // (the ribbon is wound downward: drawn from both sides, it's the shading's own normal that counts)
  riverMat.side = THREE.DoubleSide;
  riverMat.polygonOffset = true;
  riverMat.polygonOffsetFactor = 1;
  riverMat.polygonOffsetUnits = 1;
  const geos = riverGeometry(world, noise);
  const river = new THREE.Mesh(geos.river, riverMat);
  river.receiveShadow = true;
  group.add(lake, river);
  // and the fall's curtain
  if (geos.curtain) {
    const curtain = new THREE.Mesh(geos.curtain, curtainMaterial(detail, mood));
    curtain.castShadow = curtain.receiveShadow = true;
    group.add(curtain);
  }

  // the banks' snow pillows: packed, bright on top, blue in the shade under the overhang
  const { g: bankGeo, icicles } = bankGeometry(world, noise);
  const snowMat = snowLit(new THREE.MeshStandardNodeMaterial());
  const n1 = texture(detail, positionWorld.xz.mul(0.7).add(positionWorld.y.mul(0.4))),
    n2 = texture(detail, positionWorld.xz.mul(2.9).add(positionWorld.y));
  snowMat.colorNode = mood.SNOW.mul(n2.x.mul(0.08).add(0.92));
  snowMat.normalNode = bump(
    transformNormalToView(attribute("normal", "vec3")) as never,
    n1.y.mul(0.05).add(n2.x.mul(0.012)),
  );
  snowMat.roughnessNode = float(0.72);
  const banks = new THREE.Mesh(bankGeo, snowMat);
  banks.castShadow = banks.receiveShadow = true;
  group.add(banks);

  // icicles: clear ice, a cold glow where the sky comes through them
  const iceMat = new THREE.MeshStandardNodeMaterial();
  const vv = normalize(cameraPosition.sub(positionWorld));
  iceMat.colorNode = vec3(0.42, 0.52, 0.58);
  iceMat.roughnessNode = float(0.12);
  iceMat.emissiveNode = mood.u.horizon
    .mul(0.18)
    .mul(
      pow(float(1).sub(abs(dot(transformNormalToView(attribute("normal", "vec3")), vec3(0, 0, 1)))), 2).add(
        0.3,
      ),
    )
    .mul(smoothstep(-1, 1, vv.y).add(0.5));
  const nI = icicles.length / 5;
  const icicleMesh = new THREE.InstancedMesh(icicleGeometry(), iceMat, Math.max(1, nI));
  {
    const mtx = new THREE.Matrix4(),
      q = new THREE.Quaternion(),
      e = new THREE.Euler(),
      p = new THREE.Vector3(),
      sc = new THREE.Vector3();
    for (let i = 0; i < nI; i++) {
      const o = i * 5;
      e.set(Math.sin(i * 7.3) * 0.06, i * 2.4, Math.cos(i * 3.1) * 0.06);
      q.setFromEuler(e);
      mtx.compose(
        p.set(icicles[o], icicles[o + 1], icicles[o + 2]),
        q,
        sc.set(icicles[o + 4], icicles[o + 3], icicles[o + 4]),
      );
      icicleMesh.setMatrixAt(i, mtx);
    }
    icicleMesh.count = nI;
    icicleMesh.instanceMatrix.needsUpdate = true;
    icicleMesh.computeBoundingSphere();
  }
  icicleMesh.castShadow = true;
  group.add(icicleMesh);

  // pans of ice riding the open water down the river: kept near the camera, each carried by the
  // current where it is, turning slowly, held off the shelf ice
  const NPAN = effects > 0 ? 60 : 30;
  // (slush frozen into a plate: grey-white, snow dusted in patches, a wet dark edge at the water)
  // (the lathe winds its top facing down: drawn from both sides)
  const panMat = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide });
  const pn = texture(detail, positionWorld.xz.mul(1.3));
  panMat.colorNode = mix(vec3(0.5, 0.55, 0.6), mood.SNOW.mul(0.92), smoothstep(0.3, 0.6, pn.x)).mul(
    mix(float(0.45), float(1), smoothstep(-0.02, 0.05, attribute("position", "vec3").y)),
  );
  panMat.roughnessNode = float(0.6);
  const pans = new THREE.InstancedMesh(panGeometry(), panMat, NPAN);
  pans.frustumCulled = false;
  pans.receiveShadow = true;
  group.add(pans);
  const R = world.river;
  const pan = new Float32Array(NPAN * 4); // s (sample, fractional), across (m), size, spin
  const tk = new Float32Array(2),
    tq = new Float32Array(2);
  const ok = (f: number, across: number) => {
    if (f < 1 || f > R.n - 2 || (R.falls >= 0 && Math.abs(f - R.falls) < 2)) return false;
    const o = Math.floor(f) * RS;
    riverTangent(R, f, tk);
    const x = R.pts[o] - tk[1] * across,
      z = R.pts[o + 1] + tk[0] * across;
    return iceAt(world.water.ice, x, z) === 0 && riverField(R, f, 5) < 2.4;
  };
  const spawn = (k: number, around: number) => {
    for (let t = 0; t < 12; t++) {
      const f = around + (Math.random() * 2 - 1) * 55;
      const hw = riverField(R, Math.max(0, Math.min(R.n - 1, f)), 3);
      const across = (Math.random() * 2 - 1) * hw * 0.8;
      if (ok(f, across)) {
        pan[k * 4] = f;
        pan[k * 4 + 1] = across;
        pan[k * 4 + 2] = 0.15 + 0.5 * Math.random() ** 2;
        pan[k * 4 + 3] = Math.random() * 6.28;
        return;
      }
    }
    pan[k * 4] = -1;
  };
  const mtx = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    p = new THREE.Vector3(),
    sc = new THREE.Vector3(),
    up = new THREE.Vector3(0, 1, 0);
  const rq = new Float32Array(3);
  let started = false;

  return {
    group,
    /** The holes and cracks to draw (ice.ts): x, z, radius, and a hole's new ice (m) or a crack's seed. */
    marks(h: Float32Array, c: Float32Array) {
      for (let i = 0; i < HOLES; i++) holeData[i].fromArray(h, i * 4);
      for (let i = 0; i < CRACKS; i++) crackData[i].fromArray(c, i * 4);
    },
    /**
     * Carries the pans along, near `at`. `index` finds where `at` is on the river. A body in the
     * water at `push` (x, z, and its speed along x and z, or null) shoves the pans it wades into;
     * a pan near the camera rocks the water round it as it goes.
     */
    update(
      at: THREE.Vector3,
      dt: number,
      index: { near(x: number, z: number, out: Float32Array): Float32Array },
      push: Float32Array | null,
    ) {
      index.near(at.x, at.z, rq);
      const here = rq[0] < 160 ? rq[1] : -1;
      for (let k = 0; k < NPAN; k++) {
        let f = pan[k * 4];
        if (!started || f < 0 || here < 0 || Math.abs(f - here) > 60) {
          if (here >= 0) spawn(k, here);
          else pan[k * 4] = -1;
          f = pan[k * 4];
        }
        if (f < 0) {
          mtx.makeScale(0, 0, 0);
          pans.setMatrixAt(k, mtx);
          continue;
        }
        const speed = riverField(R, f, 5);
        f += (speed * 0.85 * dt) / RIVER_STEP;
        // held off the shelf: if the current carries it under the ice, it's pushed back to the lead
        if (!ok(f, pan[k * 4 + 1])) pan[k * 4 + 1] *= 1 - Math.min(1, dt * 2);
        if (!ok(f, pan[k * 4 + 1]) && !ok(f, 0)) {
          spawn(k, here);
          continue;
        }
        pan[k * 4] = f;
        pan[k * 4 + 3] += dt * 0.15 * (k % 2 ? 1 : -1);
        riverTangent(R, f, tq);
        const tx = tq[0],
          tz = tq[1],
          s = pan[k * 4 + 2];
        // shoved by a body wading into it: across the current, and along it, spinning off
        if (push) {
          const cx = riverField(R, f, 0) - tz * pan[k * 4 + 1],
            cz = riverField(R, f, 1) + tx * pan[k * 4 + 1];
          const dx = cx - push[0],
            dz = cz - push[1],
            d = Math.hypot(dx, dz);
          const reach = s + 0.55;
          if (d < reach && d > 1e-3) {
            const shove = (reach - d) * 2 + Math.hypot(push[2], push[3]) * 0.4;
            // (the push's part across the river moves it across; its part along, along)
            pan[k * 4 + 1] += ((-dx * tz + dz * tx) / d) * shove * dt * 3;
            pan[k * 4] += ((dx * tx + dz * tz) / d) * ((shove * dt * 3) / RIVER_STEP);
            pan[k * 4 + 3] += (push[2] * dz - push[3] * dx) * dt * 0.8;
            ripples.kick(cx, cz, s * 1.1, 0.002 * shove);
          }
        }
        const across = pan[k * 4 + 1];
        const rock = Math.sin(f * 3.1 + k + performance.now() * 0.0021) * 0.012;
        p.set(
          riverField(R, f, 0) - tz * across,
          riverField(R, f, 2) + 0.01 + rock,
          riverField(R, f, 1) + tx * across,
        );
        q.setFromAxisAngle(up, pan[k * 4 + 3]);
        mtx.compose(p, q, sc.set(s, s, s));
        pans.setMatrixAt(k, mtx);
        // (the near ones rock the water)
        if (Math.abs(p.x - at.x) + Math.abs(p.z - at.z) < 14) ripples.stir(p.x, p.z, s * 0.8, 0, 0, 0.15);
      }
      started = true;
      pans.instanceMatrix.needsUpdate = true;
    },
  };
}

export type Water = ReturnType<typeof makeWater>;
