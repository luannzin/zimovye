// Everything that stands on the ground, drawn as instanced fields. Each frame a field keeps only the
// instances in view (plus everything near enough to cast a shadow into view), splits them into near
// and far detail (and, for the trees, an impostor far off: impostor.ts), and uploads that list. Wind
// bends each shape by its `sway`; a spruce's boughs also spring as their snow lets go (boughs.ts).
import { HALF, type Kind, SIZE, type World } from "@zimovye/world";
import {
  attribute,
  cameraPosition,
  color,
  cos,
  cross,
  dFdx,
  dFdy,
  dot,
  exp,
  Fn,
  float,
  instancedDynamicBufferAttribute,
  int,
  ivec2,
  log2,
  max,
  mix,
  mul,
  normalize,
  normalLocal,
  positionGeometry,
  positionLocal,
  positionWorld,
  pow,
  select,
  sin,
  smoothstep,
  texture,
  textureLoad,
  time,
  transformNormalToView,
  uv,
  varying,
  vec2,
  vec3,
} from "three/tsl";
import * as THREE from "three/webgpu";
import { BOUGHS, type Boughs, ROWS } from "./boughs";
import { bump } from "./bump";
import { COVER } from "./cover";
import { BAND, type Bake, bakeImpostors, bakeMaterials, impostorMaterial } from "./impostor";
import { type Models, model } from "./models";
import type { MoodState } from "./mood";
import { rand } from "./rand";
import * as S from "./shapes";
import { glint, snowLit } from "./snowlight";
import type { Surfaces } from "./surfaces";

type Node1 = THREE.Node<"float">;
type Node3 = ReturnType<typeof vec3>;
type Node2 = THREE.Node<"vec2">;
type Tex = {
  ground0: THREE.Texture;
  detail: THREE.Texture;
  atlas: THREE.Texture;
  level: THREE.Texture;
  /** what's over the ground: the canopy, and how much sky the land leaves open (textures.ts) */
  canopy: THREE.Texture;
  /** the photographed surfaces: rock, bark, wood */
  surfaces: Surfaces;
};

/**
 * Instance attributes for one (variant, detail) pair, and the TSL that places a vertex with them:
 * x, y, z, yaw; scale and `aux` (a spruce's row in the boughs' texture, an impostor's fade).
 */
function slot(n: number) {
  const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const b = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2).setUsage(THREE.DynamicDrawUsage);
  const inst = instancedDynamicBufferAttribute(a, "vec4") as unknown as ReturnType<typeof vec3> & {
    w: Node3["x"];
  };
  const sb = instancedDynamicBufferAttribute(b, "vec2") as unknown as Node2;
  return {
    a,
    b,
    inst,
    sc: sb.x as unknown as Node3["x"],
    aux: sb.y as unknown as Node3["x"],
    /** the instances laid out this frame */
    count: 0,
    /** of them, those first whose shadow can fall in the near shadow box (mood.ts `nearBox`) */
    boxed: 0,
    /** where the rest are laid this frame, from the slot's end down, before they follow the boxed */
    back: n,
    n,
  };
}
type Slot = ReturnType<typeof slot>;

/**
 * Draws a slot's meshes with the instances laid out this frame, and uploads only those: each slot is
 * sized for every prop of its kind in the world, and sending it whole every frame cost the CPU
 * about 4 ms handing the frame over (docs/PLAN.md, *The first bench*). A mesh with nothing to draw is
 * hidden, or three would still prepare it every frame and only skip it at the draw.
 */
function show(s: Slot, meshes: THREE.Mesh[]) {
  // the instances laid from the end follow the boxed ones
  const rest = s.n - s.back;
  if (rest) {
    s.a.array.copyWithin(s.boxed * 4, s.back * 4, s.n * 4);
    s.b.array.copyWithin(s.boxed * 2, s.back * 2, s.n * 2);
  }
  s.count = s.boxed + rest;
  for (const m of meshes) {
    m.count = s.count;
    m.visible = s.count > 0;
  }
  if (!s.count) return;
  s.a.addUpdateRange(0, s.count * 4);
  s.b.addUpdateRange(0, s.count * 2);
  s.a.needsUpdate = s.b.needsUpdate = true;
}

/** Where a vertex is and which way it faces: placed by an instance, or (baking) as the model stands. */
type Place = {
  position: THREE.Node<"vec3"> | null;
  normal: THREE.Node<"vec3">;
  world: THREE.Node<"vec3">;
  /**
   * The vertex in the model's own frame at its placed size, still in the wind: what a texture laid on
   * the shape follows. (Under a positionNode three hands `positionLocal` the placed position.)
   */
  local: THREE.Node<"vec3">;
  /** A direction in the model's own frame turned as the instance stands. */
  turn: (v: THREE.Node<"vec3">) => THREE.Node<"vec3">;
  seed: Node1;
  /** how loaded this vertex's bough is with snow (1 off the spruces) */
  load: Node1;
  /** how much of the sky the land round it leaves open (textures.ts, the canopy's G) */
  sky: Node1;
};

/** The model as it stands in its own frame, for the impostors' bake. */
function still(): Place {
  return {
    position: null,
    normal: transformNormalToView(normalLocal),
    world: normalLocal,
    local: positionGeometry,
    turn: (v) => v,
    seed: float(0.5),
    load: float(1),
    sky: float(1),
  };
}

type Cap = (wp: THREE.Node<"vec3">, up: Node1) => Node1;

/**
 * `cap(wp, up)`: metres of snow lying at `wp` on a face whose normal's height is `up` (S2): its top
 * pushed up by that much, in lumps, so a rock wears a rounded pillow, not a white stain; read per
 * vertex as the colour reads it per pixel, so the pillow is where the white is.
 */
function placed(
  s: Slot,
  wind: number,
  flutter: number,
  over: THREE.Texture,
  boughs?: Boughs,
  cap?: Cap,
): Place {
  const { inst, sc } = s;
  const c = cos(inst.w),
    sn = sin(inst.w);
  let load: Node1 = float(1);
  let spring: Node1 | null = null;
  if (boughs) {
    // this vertex's bough (COLOR_0.b: trees.py) and its spruce's row: how loaded it is, and how long
    // since it let go. Bare, it stands a little higher; just let go, it bounces
    const id = attribute("extra", "float").mul(BOUGHS).sub(1).floor();
    const ok = id.greaterThanEqual(0).and(s.aux.greaterThanEqual(0));
    const st = textureLoad(boughs.tex, ivec2(int(id.clamp(0, BOUGHS - 1)), int(s.aux.clamp(0, ROWS - 1))));
    const l = select(ok, st.x, float(1));
    const age = boughs.now.sub(st.y);
    const bounce = select(
      ok,
      exp(age.mul(-2.6))
        .mul(sin(age.mul(15)))
        .mul(0.18),
      float(0),
    );
    spring = float(1).sub(l).mul(bounce.add(0.09));
    load = varying(l);
  }
  const position = Fn(() => {
    const lp = positionLocal.mul(sc).toVar();
    const sw = attribute("sway", "float");
    if (spring) lp.y.addAssign(spring.mul(positionLocal.xz.length()).mul(sw).mul(sc));
    if (cap) {
      const lumps = sin(lp.x.mul(4.1).add(inst.x))
        .mul(sin(lp.z.mul(3.7).add(inst.z)))
        .mul(0.35)
        .add(1);
      // (where it stands, unturned: the snow's patches are metres across)
      lp.y.addAssign(cap(inst.xyz.add(lp), normalLocal.y).mul(lumps));
    }
    if (wind > 0) {
      const ph = inst.x.mul(0.071).add(inst.z.mul(0.053));
      const gust = sin(time.mul(0.8).add(ph))
        .mul(0.6)
        .add(sin(time.mul(2.1).add(ph.mul(1.7))).mul(0.25))
        .add(0.35);
      const bend = vec2(0.8, 0.6).mul(gust).mul(sw.mul(sw)).mul(wind);
      lp.x.addAssign(bend.x);
      lp.z.addAssign(bend.y);
      if (flutter > 0)
        lp.y.addAssign(
          sin(time.mul(6.5).add(lp.x.mul(3)).add(lp.z.mul(2.3)).add(ph))
            .mul(flutter)
            .mul(sw),
        );
    }
    return vec3(c.mul(lp.x).add(sn.mul(lp.z)), lp.y, sn.negate().mul(lp.x).add(c.mul(lp.z))).add(inst.xyz);
  })();
  const turn = (v: THREE.Node<"vec3">) =>
    vec3(c.mul(v.x).add(sn.mul(v.z)), v.y, sn.negate().mul(v.x).add(c.mul(v.z)));
  const world = turn(normalLocal);
  const normal = transformNormalToView(world);
  return {
    position,
    normal,
    world,
    local: positionGeometry.mul(sc),
    turn,
    seed: rand(inst.x.mul(0.37).add(inst.z.mul(1.71))),
    load,
    sky: varying(texture(over, inst.xz.add(HALF).div(SIZE)).level(float(0)).y),
  };
}

/**
 * Bark, photographed (surfaces.ts: `skin`), laid from three sides in the tree's own frame (Blender's
 * skinned trunks have no UVs), so it runs up the trunk and stays put as the tree sways; its colour the
 * scan's variation over the kind's own tone, its relief and roughness the scan's. `near`: the full
 * shader; past the near detail, the scan's colour and height alone (half the fetches) on the shape's
 * own normal, at its mean roughness. `crown`: the height (the model's own) above which the limbs are
 * inside a crown, out of most of the driven snow.
 */
function barkMat(
  P: Place,
  t: Tex,
  mood: MoodState,
  skin: string,
  near: boolean,
  tint: number,
  moss: number,
  crown = Infinity,
) {
  const m = snowLit(new THREE.MeshStandardNodeMaterial());
  if (P.position) m.positionNode = P.position;
  const B = t.surfaces.triplanar(skin, P.local, normalLocal);
  const nw = near ? P.turn(B.normal) : P.world;
  m.normalNode = near ? transformNormalToView(nw) : P.normal;
  // (deep in a spruce's crown the trunk is in the boughs' shade)
  const shut = attribute("ao", "float");
  // (the wind's side of a limb in the crown is turned from it: the crown breaks the wind)
  const lee = crown < Infinity ? float(1).sub(smoothstep(crown, crown + 2.5, P.local.y).mul(0.7)) : float(1);
  const nWind = vec3(P.world.x.mul(lee), P.world.y, P.world.z.mul(lee));
  const base = B.color.mul(color(tint)).mul(shut.mul(0.6).add(0.4));
  // moss in the furrows near the roots and on what faces up, the plates between them bare
  const up = smoothstep(0.35, 0.85, nw.y.add(B.height.sub(0.5).mul(0.6)));
  const low = smoothstep(1.8, 0.2, P.local.y).mul(smoothstep(0.7, 0.35, B.height));
  // over it, snow along the tops of the boughs and caught on the bark's plates, plastered up the side
  // of the trunk that faces the wind, where nothing keeps it off (`ao`: a spruce's own crown shelters
  // its trunk; off a bough that's let its snow go, less)
  m.colorNode = mix(
    mix(base, vec3(0.05, 0.085, 0.025).mul(B.color), max(up, low).mul(moss)),
    mood.SNOW,
    mood
      .snowOn(nw.y.add(B.height.sub(0.5).mul(0.3)), positionWorld, nWind)
      .mul(0.9)
      // (squared: a little snow on dark bark already reads pale)
      .mul(shut.pow(2))
      .mul(P.load.mul(0.7).add(0.3)),
  );
  m.roughnessNode = near ? B.rough : float(t.surfaces.layer(skin).rough);
  return m;
}

/** The Golus lift: the small mips average the gaps into the leaves, and an alpha test eats them. */
function mipLift(t: Tex) {
  const tuv = uv().mul((t.atlas.image as HTMLCanvasElement).width);
  return max(log2(max(dot(dFdx(tuv), dFdx(tuv)), dot(dFdy(tuv), dFdy(tuv)))).mul(0.5), 0)
    .mul(0.25)
    .add(1);
}

/** An oak's dead leaves: they hold little snow (they hang and curl), a dusting on the outer ones. */
function leafMat(P: Place, t: Tex, mood: MoodState, colA: number, colB: number) {
  // (an alpha test, not a hashed alpha: the hash's dither freezes into the cached shadow map)
  const m = snowLit(new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, alphaTest: 0.42 }));
  if (P.position) m.positionNode = P.position;
  m.normalNode = P.normal;
  const tx = texture(t.atlas, uv());
  const tint = mix(color(colA), color(colB), P.seed.mul(1.2).min(1));
  // deep in the crown the leaves see less sky
  const ao = attribute("ao", "float");
  const albedo = tx.rgb.mul(tint).mul(2.2);
  // a dusting, in specks, on the outer leaves of the crown's top: never a whole card (a card's one
  // normal would turn it white, a ghost of the crown beside it)
  const speck = texture(t.detail, positionWorld.xz.mul(1.7).add(positionWorld.y.mul(0.9))).y;
  const snow = mood
    .snowOn(P.world.y, positionWorld)
    .mul(smoothstep(0.55, 0.75, speck))
    .mul(smoothstep(0.55, 0.9, ao))
    .mul(0.6)
    .toVar();
  m.colorNode = mix(
    mix(albedo.mul(ao), mood.SNOW.mul(0.85), snow),
    mood.SNOW.mul(0.8),
    mood.rime(positionWorld).mul(0.65),
  );
  // and cards right at the eye are cut away: a card that passes the camera (standing under a crown)
  // would fill half the frame with one flat magnified leaf
  const nearEye = smoothstep(1.2, 2.6, positionWorld.sub(cameraPosition).length());
  m.opacityNode = tx.a.mul(mipLift(t)).mul(nearEye);
  // light through the leaves when looking toward the sun, mostly through the outer ones
  const v = normalize(positionWorld.sub(cameraPosition));
  const back = pow(max(dot(v, mood.u.sunDir), 0), 3);
  m.emissiveNode = albedo
    .mul(mood.u.sunColor)
    .mul(back.mul(mood.u.sunPower).mul(0.14))
    .mul(ao.mul(ao))
    .mul(float(1).sub(snow));
  m.roughnessNode = float(0.75);
  return m;
}

/**
 * A spruce's needles. The spray's snow is keyed white in the atlas: shown on the top side (the
 * ribbons are wound up, trees.py) as much as the weather has laid it and the bough still holds; under
 * a bough, and off a bare one, those texels are needles. The underside is darker: the layers read
 * with dark gaps between them.
 */
function needleMat(P: Place, t: Tex, mood: MoodState) {
  const m = snowLit(new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, alphaTest: 0.42 }));
  if (P.position) m.positionNode = P.position;
  m.normalNode = P.normal;
  const tx = texture(t.atlas, uv());
  const ao = attribute("ao", "float");
  // (linear in how much of a texel is snow, so a far spray's mips keep the same share)
  const key = tx.rgb
    .dot(vec3(0.3, 0.55, 0.15))
    .sub(0.13)
    .div(0.65)
    .clamp(0, 1);
  // (the atlas's needles are drawn dark: lifted to a spruce's own blue-green, 0.03 to 0.07)
  const tint = mix(color(0x9ab8a4), color(0xa8bc9c), P.seed);
  // (any texel the snow touches at all is needles once it's gone: its soft edge would ring the dab)
  const needles = mix(tx.rgb, vec3(0.012, 0.022, 0.014), smoothstep(0.02, 0.3, key))
    .mul(tint)
    .mul(3.4);
  // the side seen is the top when the card's own face, turned to the eye, faces up (a flank spray
  // rolled on its side, or any spray seen from under the bough, shows its needles)
  const flat = normalize(cross(dFdx(positionWorld), dFdy(positionWorld))).toVar();
  const seen = select(dot(flat, positionWorld.sub(cameraPosition)).greaterThan(0), flat.negate(), flat);
  const top = smoothstep(0.15, 0.45, seen.y);
  const lying = mood.snowOn(float(1), positionWorld);
  const snow = key.mul(top).mul(lying).mul(P.load).toVar();
  // downwind of open water every needle is furred with hoarfrost, under the boughs too
  const frost = mood.rime(positionWorld).mul(float(1).sub(snow)).mul(ao.mul(0.4).add(0.6));
  m.colorNode = mix(
    mix(needles.mul(ao).mul(mix(float(0.5), float(1), top)), mood.SNOW.mul(0.92), snow),
    mood.SNOW.mul(0.8),
    frost.mul(0.8),
  );
  const nearEye = smoothstep(1.0, 2.2, positionWorld.sub(cameraPosition).length());
  m.opacityNode = tx.a.mul(mipLift(t)).mul(nearEye);
  const v = normalize(positionWorld.sub(cameraPosition));
  const back = pow(max(dot(v, mood.u.sunDir), 0), 4);
  m.emissiveNode = needles
    .mul(mood.u.sunColor)
    .mul(back.mul(mood.u.sunPower).mul(0.1))
    .mul(ao)
    .mul(float(1).sub(snow));
  m.roughnessNode = float(0.8);
  return m;
}

/**
 * The snow lying along a spruce's boughs (its own geometry, trees.py). Packed and bright, lumpy
 * under a fine relief; plastered on the side the wind comes from. Off a bough that's let it go it
 * isn't there; as the snowfall lays it back it comes in patches.
 */
function snowMat(P: Place, t: Tex, mood: MoodState) {
  const m = snowLit(new THREE.MeshStandardNodeMaterial({ alphaTest: 0.5 }));
  if (P.position) m.positionNode = P.position;
  const wp = positionWorld;
  const n1 = texture(t.detail, wp.xz.mul(0.9).add(wp.y.mul(0.37))),
    n2 = texture(t.detail, wp.xy.mul(3.1).add(wp.z.mul(0.5)));
  // where the weather has little, the ridges break up; the wind's side holds more
  const lies = mood.snowOn(P.world.y.add(0.55), wp, P.world);
  const patch = n1.x.mul(0.7).add(n2.y.mul(0.3));
  m.opacityNode = lies.mul(smoothstep(patch.sub(0.08), patch.add(0.02), P.load));
  const ao = attribute("ao", "float");
  m.colorNode = mood.SNOW.mul(ao.mul(0.25).add(0.75)).mul(n2.x.mul(0.08).add(0.94));
  // its crystals glint as the ground's do (snowlight.ts); the tilts are random, so view space serves
  const nb = bump(P.normal as never, n1.y.mul(0.03).add(n2.x.mul(0.012)));
  const G = glint(wp, nb, float(0.62), float(1));
  m.normalNode = G.normal;
  m.roughnessNode = G.rough;
  return m;
}

/** Reeds: no texture, a green-to-straw blade; uv.x past 0.05 marks a cattail head. */
function bladeMat(P: Place, mood: MoodState) {
  const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide });
  if (P.position) m.positionNode = P.position;
  m.normalNode = P.normal;
  const sw = attribute("sway", "float");
  const blade = mix(vec3(0.05, 0.07, 0.025), mix(vec3(0.22, 0.2, 0.09), vec3(0.16, 0.17, 0.07), P.seed), sw);
  m.colorNode = mix(blade, vec3(0.09, 0.05, 0.025), smoothstep(0.05, 0.055, uv().x));
  const v = normalize(positionWorld.sub(cameraPosition));
  m.emissiveNode = blade.mul(mood.u.sunColor).mul(
    pow(max(dot(v, mood.u.sunDir), 0), 4)
      .mul(mood.u.sunPower)
      .mul(0.1),
  );
  m.roughnessNode = float(0.7);
  return m;
}

/**
 * Stone: the photographed rock (surfaces.ts) laid from three sides in world space, so big rocks,
 * their neighbours and the cliffs behind them share one grain; its colour the scan's variation over
 * the kind's own tone, its relief the scan's. Lichen on its raised parts, moss (where it's damp) on
 * what faces the sky, and snow on every small ledge of its relief, not only on the top.
 */
/** `near`: the full shader; far off, the scan's colour alone, the shape's own normal. */
function stoneMat(P: Place, t: Tex, mood: MoodState, tint: number, mossy: boolean, near: boolean) {
  const m = snowLit(new THREE.MeshStandardNodeMaterial());
  if (P.position) m.positionNode = P.position;
  // its joints, the hollows under its beds and its foot in the ground see less sky (rocks.py casts it)
  m.aoNode = attribute("ao", "float");
  const wp = positionWorld;
  const nw = P.world;
  const R = t.surfaces.triplanar("rock", wp, nw);
  // (a small noise breaking the edges of the moss, lichen and snow)
  const g = texture(t.detail, wp.xz.mul(1.4).add(wp.y.mul(0.17))).y;
  const h = near ? R.height : g,
    upward = near ? R.normal.y : nw.y;
  const base = color(tint).mul(0.75).mul(R.color).mul(P.seed.mul(0.25).add(0.85));
  m.normalNode = near ? transformNormalToView(R.normal) : P.normal;
  const up = smoothstep(0.45, 0.85, upward.add(g.sub(0.5).mul(0.5)));
  const lichen = smoothstep(0.62, 0.8, h.mul(0.7).add(g.mul(0.4))).mul(up.add(0.25).min(1));
  const stone = mix(base, mix(vec3(0.16, 0.16, 0.1), vec3(0.2, 0.11, 0.05), P.seed), lichen.mul(0.4));
  // standing in the river: dark and wet up to a forearm over the water, glazed with clear ice, a
  // collar of white ice where the water laps it; no snow on the wet part (a cap of it on top)
  const lvl = texture(t.level, wp.xz.add(HALF).div(SIZE)).r;
  const above = wp.y.sub(lvl);
  const splash = smoothstep(0.7, 0.05, above).mul(smoothstep(-0.6, -0.2, above));
  const collar = smoothstep(0.09, 0.0, above.abs()).mul(smoothstep(0.35, 0.6, g.add(h.mul(0.3))));
  m.roughnessNode = mix(near ? R.rough : float(t.surfaces.layer("rock").rough), float(0.15), splash);
  // snow caps on every top and on each ledge of the rock's relief, plastered on the face to the wind
  const snow = mood
    .snowOn(upward.add(h.sub(0.5).mul(0.3)).add(g.sub(0.5).mul(0.2)), wp, nw)
    .mul(float(1).sub(splash));
  if (near) {
    // its snow's crystals glint as the ground's do (snowlight.ts)
    const G = glint(wp, R.normal, m.roughnessNode as Node1, snow);
    m.normalNode = transformNormalToView(G.normal);
    m.roughnessNode = G.rough;
  }
  const wetStone = mix(stone.mul(float(1).sub(splash.mul(0.55))), vec3(0.55, 0.62, 0.68), collar.mul(0.8));
  if (!mossy) {
    m.colorNode = mix(wetStone, mood.SNOW, snow);
    return m;
  }
  const g0 = texture(t.ground0, wp.xz.add(HALF + 0.5).div(SIZE));
  const wet = g0.x.add(g0.y);
  m.colorNode = mix(
    mix(wetStone, vec3(0.04, 0.07, 0.022).mul(g.add(0.5)), up.mul(wet.mul(0.85).add(0.1))),
    mood.SNOW,
    snow,
  );
  return m;
}

function shroomMat(P: Place, mood: MoodState) {
  const m = new THREE.MeshStandardNodeMaterial();
  if (P.position) m.positionNode = P.position;
  m.normalNode = P.normal;
  const cap = uv().x;
  const hue = mix(vec3(0.15, 0.95, 0.85), vec3(0.45, 0.55, 1.0), P.seed);
  const pulse = sin(time.mul(0.7).add(P.seed.mul(40)))
    .mul(0.25)
    .add(0.85);
  m.colorNode = mix(vec3(0.5, 0.48, 0.42), hue.mul(0.3), cap);
  // brighter in the dark: the cave's mood lifts them
  m.emissiveNode = hue
    .mul(cap)
    .mul(pulse)
    .mul(
      float(1.2)
        .add(mood.u.fireflies.mul(1.5))
        .add(float(1).sub(mood.u.ambient.mul(4)).max(0).mul(3)),
    );
  m.roughnessNode = float(0.5);
  return m;
}

/** A part's material, placed by an instance slot, or (`null`: the impostors' bake) as it stands. */
type Part = (s: Slot | null) => THREE.MeshStandardNodeMaterial;
type Variant = { near: [THREE.BufferGeometry, Part][]; far?: [THREE.BufferGeometry, Part][] };
type Spec = {
  kind: Kind;
  variants: Variant[];
  reach: number;
  lodAt: number;
  radius: number;
  shadow: boolean;
  /** its crown keeps the snow off what's under it (cover.ts) */
  roof?: boolean;
  /** far off, an impostor baked from the near detail (impostor.ts): where it begins to fade in, and its frame */
  impostor?: { at: number; w: number; h: number; bottom: number; px: number; py: number };
  /** each instance's row in the boughs' texture (the spruces near you: boughs.ts) */
  rows?: Int16Array;
  /** only one of this many of the world's sites is drawn */
  keep?: number;
};

/** `distance`: the view distance setting (video.ts), 0..3: how far each kind reaches and keeps detail */
export function makeFlora(
  world: World,
  t: Tex,
  mood: MoodState,
  distance: number,
  models: Models,
  renderer: THREE.WebGPURenderer,
  boughs: Boughs,
) {
  const group = new THREE.Group();
  const q = distance;
  /**
   * A part's material on an instance, or as it stands for the bake; down in a hollow it takes as
   * little of the sky as the ground round it. (What carries snow is lit as snow, snowlight.ts: the
   * bark, leaves, needles, boughs' snow and stone; not the reeds or the caps.)
   */
  const at =
    (
      wind: number,
      flutter: number,
      mat: (P: Place) => THREE.MeshStandardNodeMaterial,
      b?: Boughs,
      cap?: Cap,
    ): Part =>
    (s) => {
      const P = s ? placed(s, wind, flutter, t.canopy, b, cap) : still();
      const m = mat(P);
      m.aoNode = m.aoNode ? mul(m.aoNode as Node1, P.sky) : P.sky;
      return m;
    };
  const bark = (
    skin: string,
    near: boolean,
    tint: number,
    wind: number,
    moss: number,
    b?: Boughs,
    crown?: number,
  ): Part => at(wind, 0, (P) => barkMat(P, t, mood, skin, near, tint, moss, crown), b);
  const leaf = (a: number, c: number, wind: number): Part => at(wind, 0.05, (P) => leafMat(P, t, mood, a, c));
  // a pillow of snow on every stone's top, 18 cm where all of it lies, as the colour lays it
  // (`snowOn`, read per vertex), none where the water keeps the stone wet (stoneMat's splash line)
  const cap: Cap = (wp, up) => {
    const above = wp.y.sub(texture(t.level, wp.xz.add(HALF).div(SIZE)).level(float(0)).r);
    return mood
      .snowOn(up, wp)
      .mul(smoothstep(0.05, 0.7, above))
      .mul(0.18);
  };
  const stone = (tint: number, mossy: boolean, near = true): Part =>
    at(0, 0, (P) => stoneMat(P, t, mood, tint, mossy, near && q > 0), undefined, cap);
  const range = (n: number) => Array.from({ length: n }, (_, i) => i);

  const specs: Spec[] = [
    {
      kind: "oak",
      reach: [700, 900, 1100, 1300][q],
      lodAt: [35, 45, 70, 110][q],
      radius: 14,
      shadow: true,
      roof: true,
      impostor: { at: [110, 150, 220, 300][q], w: 15, h: 15, bottom: 0.6, px: 256, py: 256 },
      // grown in Blender (tools/blender/trees.py)
      variants: range(4).map((i) => {
        const g = (part: string, lod: number) => model(models, `oak${i}_${part}_lod${lod}`);
        return {
          near: [
            // oaks keep their dead leaves through the winter
            [g("bark", 0), bark("bark_oak", true, 0x5a4a3c, 0.25, 1, undefined, 4)],
            [g("leaves", 0), leaf(0xb3967a, 0xc49a6c, 0.3)],
          ],
          far: [
            [g("bark", 1), bark("bark_oak", false, 0x5a4a3c, 0.25, 1, undefined, 4)],
            [g("leaves", 1), leaf(0xb3967a, 0xc49a6c, 0.3)],
          ],
        };
      }),
    },
    {
      kind: "pine",
      reach: [700, 900, 1100, 1300][q],
      lodAt: [40, 50, 80, 110][q],
      radius: 10,
      shadow: true,
      roof: true,
      impostor: { at: [75, 90, 150, 220][q], w: 10, h: 21, bottom: 1.2, px: 128, py: 320 },
      rows: boughs.rowOf,
      // built bough by bough in Blender (tools/blender/trees.py), each bough's snow its own
      variants: range(3).map((i) => {
        const g = (part: string, lod: number) => model(models, `spruce${i}_${part}_lod${lod}`);
        const parts = (lod: number): [THREE.BufferGeometry, Part][] => [
          [g("bark", lod), bark("bark_spruce", lod === 0, 0x4a3d33, 0.12, 0.25, boughs)],
          [g("leaves", lod), at(0.15, 0.03, (P) => needleMat(P, t, mood), boughs)],
          [g("snow", lod), at(0.15, 0.03, (P) => snowMat(P, t, mood), boughs)],
        ];
        return { near: parts(0), far: parts(1) };
      }),
    },
    {
      kind: "dead",
      reach: 900,
      lodAt: 90,
      radius: 9,
      shadow: true,
      variants: range(3).map((i) => ({
        near: [[model(models, `dead${i}_bark_lod0`), bark("wood", true, 0x6a655e, 0.12, 0.35)]],
        far: [[model(models, `dead${i}_bark_lod1`), bark("wood", false, 0x6a655e, 0.12, 0.35)]],
      })),
    },
    // the ferns are laid flat under the snow; one of their sites in three holds a bare shrub, hazel
    // or willow, the understory of the woods (tools/blender/trees.py `shrub`)
    {
      kind: "fern",
      keep: 3,
      reach: [35, 45, 55, 65][q],
      lodAt: [10, 12, 15, 18][q],
      radius: 1.8,
      shadow: true,
      variants: range(3).map((i) => ({
        near: [[model(models, `shrub${i}_bark_lod0`), bark("wood", true, 0x5a4a40, 0.35, 0.2)]],
        far: [[model(models, `shrub${i}_bark_lod1`), bark("wood", false, 0x5a4a40, 0.35, 0.2)]],
      })),
    },
    {
      kind: "reed",
      reach: q > 1 ? 90 : 60,
      lodAt: Infinity,
      radius: 1.5,
      shadow: false,
      variants: range(2).map((i) => ({
        near: [[S.reeds(500 + i), at(0.25, 0.02, (P) => bladeMat(P, mood))]],
      })),
    },
    {
      kind: "rock",
      reach: [200, 300, 450, 600][q],
      lodAt: [40, 50, 70, 90][q],
      radius: 3,
      shadow: true,
      variants: range(4).map((i) => ({
        near: [[model(models, `boulder${i}_lod0`), stone(0x6e6a64, true)]],
        far: [[model(models, `boulder${i}_lod1`), stone(0x6e6a64, true, false)]],
      })),
    },
    {
      kind: "crag",
      reach: [450, 650, 900, 1200][q],
      lodAt: [60, 80, 120, 150][q],
      radius: 9,
      shadow: true,
      variants: range(4).map((i) => ({
        near: [[model(models, `crag${i}_lod0`), stone(0x72695e, true)]],
        far: [[model(models, `crag${i}_lod1`), stone(0x72695e, true, false)]],
      })),
    },
    {
      kind: "stone",
      reach: 1200,
      lodAt: Infinity,
      radius: 4,
      shadow: true,
      variants: range(2).map((i) => ({ near: [[S.slab(700 + i), stone(0x8a8780, true)]] })),
    },
    {
      kind: "grave",
      reach: 220,
      lodAt: Infinity,
      radius: 1.2,
      shadow: true,
      variants: range(4).map((i) => ({ near: [[S.grave(800 + i), stone(0x6a6660, false)]] })),
    },
    {
      kind: "shroom",
      reach: 140,
      lodAt: Infinity,
      radius: 1.2,
      shadow: false,
      variants: range(3).map((i) => ({ near: [[S.shrooms(900 + i), at(0, 0, (P) => shroomMat(P, mood))]] })),
    },
  ];
  const bakes: Bake[] = [];
  const parts: THREE.Group[] = [];
  const quad = new THREE.PlaneGeometry(1, 1).translate(0.5, 0.5, 0);
  const fields = specs.map((spec) => {
    const data = world.props[spec.kind],
      n = data.length / 5;
    const nv = spec.variants.length;
    // far off, each variant as the bake drew it from its near detail
    const imp = spec.impostor;
    const bake = imp
      ? bakeImpostors(
          renderer,
          spec.variants.map((v) =>
            v.near.map(
              ([g, part]) =>
                [g, ...bakeMaterials(part(null))] as [THREE.BufferGeometry, THREE.Material, THREE.Material],
            ),
          ),
          imp.w,
          imp.h,
          imp.bottom,
          imp.px,
          imp.py,
        )
      : null;
    if (bake) bakes.push(bake);
    // a group a kind, the trees' each detail its own, for the bench to hide one at a time
    const part = (name: string) => {
      const g = new THREE.Group();
      g.name = name;
      group.add(g);
      parts.push(g);
      return g;
    };
    const nearPart = part(bake ? `${spec.kind} near` : spec.kind),
      farPart = bake ? part(`${spec.kind} far`) : nearPart,
      flatPart = bake ? part(`${spec.kind} impostors`) : nearPart;
    const castFar = spec.shadow && spec.lodAt < 40;
    const lists = spec.variants.map((v, vi) => {
      const near = slot(n),
        far = v.far ? slot(n) : null,
        flat = bake ? slot(n) : null;
      // the near detail casts (the far shadow box, 95 m, sits inside the near range), and the far
      // too where it begins inside the near shadow box, or a shadow would come and go at the swap
      const mk = (parts: [THREE.BufferGeometry, Part][], sl: Slot, near: boolean) =>
        parts.map(([g, part]) => {
          const mesh = new THREE.Mesh(g, part(sl));
          mesh.frustumCulled = false;
          mesh.castShadow = near ? spec.shadow : castFar;
          if (mesh.castShadow) {
            // into the near shadow map, drawn every frame, only the instances that can cast into it
            // (at least two: three keys a mesh's draw on whether it has more than one instance)
            mesh.onBeforeShadow = (_r, _o, _c, cam) => {
              if (cam === mood.nearCamera) mesh.count = Math.min(sl.count, Math.max(2, sl.boxed));
            };
            mesh.onAfterShadow = () => {
              mesh.count = sl.count;
            };
          }
          mesh.receiveShadow = true;
          // (the cover map's 24 m reach sits inside every near range)
          if (spec.roof && near) mesh.layers.enable(COVER);
          mesh.count = 0;
          (near ? nearPart : farPart).add(mesh);
          return mesh;
        });
      const flatMesh =
        bake && flat
          ? new THREE.Mesh(quad, impostorMaterial(bake, vi, flat.inst as never, flat.sc, flat.aux))
          : null;
      if (flatMesh) {
        flatMesh.frustumCulled = false;
        flatMesh.receiveShadow = true;
        flatMesh.count = 0;
        flatPart.add(flatMesh);
      }
      return {
        near,
        far,
        flat,
        nearMeshes: mk(v.near, near, true),
        farMeshes: v.far && far ? mk(v.far, far, false) : [],
        flatMeshes: flatMesh ? [flatMesh] : [],
      };
    });
    return { spec, data, n, nv, lists, castFar };
  });

  const sphere = new THREE.Sphere(),
    frustum = new THREE.Frustum(),
    m4 = new THREE.Matrix4();
  /** Lays an instance in a slot: among the boxed ones at the front, or else from the end down. */
  function put(s: Slot, data: Float32Array, o: number, aux: number, boxed = true) {
    const k = boxed ? s.boxed++ : --s.back,
      A = s.a.array as Float32Array,
      B = s.b.array as Float32Array;
    A[k * 4] = data[o];
    A[k * 4 + 1] = data[o + 1];
    A[k * 4 + 2] = data[o + 2];
    A[k * 4 + 3] = data[o + 3];
    B[k * 2] = data[o + 4];
    B[k * 2 + 1] = aux;
  }
  /**
   * Whether an instance's shadow can fall in the near shadow box: its bounds, a sphere about its
   * middle reaching past its top, seen along the sun overlap the box.
   */
  const box = mood.nearBox;
  function castsNear(x: number, y: number, z: number, r: number) {
    const dx = x - box.center.x,
      dy = y + r - box.center.y,
      dz = z - box.center.z,
      R = r * 1.2;
    return (
      Math.abs(dx * box.right.x + dz * box.right.z) < box.hx + R &&
      Math.abs(dx * box.up.x + dy * box.up.y + dz * box.up.z) < box.hy + R
    );
  }
  const empty = (s: Slot | null) => {
    if (!s) return;
    s.count = s.boxed = 0;
    s.back = s.n;
  };
  function update(camera: THREE.PerspectiveCamera) {
    m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(m4);
    const cx = camera.position.x,
      cz = camera.position.z;
    for (const f of fields) {
      for (const l of f.lists) {
        empty(l.near);
        empty(l.far);
        empty(l.flat);
      }
      const { data, spec } = f,
        reach2 = spec.reach * spec.reach,
        lod2 = spec.lodAt * spec.lodAt,
        rows = spec.rows;
      // the impostor fades in from `at` over BAND metres; the mesh goes once it's whole
      const i0 = spec.impostor ? spec.impostor.at ** 2 : Infinity,
        i1 = spec.impostor ? (spec.impostor.at + BAND) ** 2 : Infinity,
        keep = spec.keep ?? 1;
      for (let i = 0; i < f.n; i += keep) {
        const o = i * 5,
          x = data[o],
          z = data[o + 2],
          dx = x - cx,
          dz = z - cz,
          d2 = dx * dx + dz * dz;
        if (d2 > reach2) continue;
        if (d2 > 9000) {
          sphere.center.set(x, data[o + 1] + spec.radius * 0.5 * data[o + 4], z);
          sphere.radius = spec.radius * data[o + 4];
          if (!frustum.intersectsSphere(sphere)) continue;
        }
        const l = f.lists[(i / keep) % f.nv];
        if (d2 >= i0 && l.flat) put(l.flat, data, o, Math.min(1, (Math.sqrt(d2) - spec.impostor!.at) / BAND));
        if (d2 >= i1) continue;
        const near = !(d2 > lod2 && l.far);
        put(
          near ? l.near : l.far!,
          data,
          o,
          near && rows ? rows[i] : -1,
          !(near ? spec.shadow : f.castFar) || castsNear(x, data[o + 1], z, spec.radius * data[o + 4]),
        );
      }
      for (const l of f.lists) {
        show(l.near, l.nearMeshes);
        if (l.far) show(l.far, l.farMeshes);
        if (l.flat) show(l.flat, l.flatMeshes);
      }
    }
  }
  return {
    group,
    /** one group a kind (a tree's near, far and impostors apart), named as the bench shows them */
    parts,
    update,
    /** The impostors' atlases (the meshes and materials go with the group). */
    dispose() {
      for (const b of bakes) b.dispose();
      quad.dispose();
    },
  };
}
