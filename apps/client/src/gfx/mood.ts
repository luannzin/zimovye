// Each region has a mood: its sun (or moon), sky, air and grade. The camera's position blends them,
// so walking from the woods into the mire turns afternoon into a moonlit night over a few hundred
// metres. Everything that reads the mood reads these uniforms.
import { HALF, HOLLOW_SUN, type Land, NREG, SIZE, underRock, type World } from "@zimovye/world";
import {
  abs,
  cameraPosition,
  cross,
  dFdx,
  dFdy,
  dot,
  exp,
  Fn,
  float,
  fog,
  int,
  interleavedGradientNoise,
  lightShadowMatrix,
  max,
  min,
  mix,
  normalize,
  positionWorld,
  pow,
  screenCoordinate,
  select,
  shadow,
  sin,
  smoothstep,
  step,
  texture,
  time,
  uniform,
  varying,
  vec2,
  vec3,
  vec4,
  vogelDiskSample,
} from "three/tsl";
import * as THREE from "three/webgpu";

/**
 * The layer the figures are drawn on: everything that moves and casts (wanderers.ts). The far shadow
 * map never sees it; the near one does.
 */
export const FIGURES = 4;

/** Half the near shadow box across the sun's way, metres (its texels: 2 cm at 2048). */
const NEAR = 20;
/** How far the near box reaches toward the sun for what casts into it, and past it, metres. */
const NEAR_BACK = 300,
  NEAR_DEPTH = 420;
/** The widest a near penumbra gets, metres: as wide as the blocker search reaches. */
const SOFT = 0.3;
/**
 * How much a penumbra widens per metre between what casts and what it falls on: a disc's radius.
 * The sun is half a degree across (0.0047); the winter haze round it blurs it to about twice that.
 */
const SPREAD = 0.008;

import { rand } from "./rand";
import type { Wind } from "./wind";

type Node3 = THREE.Node<"vec3">;
type Node1 = THREE.Node<"float">;
type Node2 = THREE.Node<"vec2">;

type Mood = {
  sun: [number, number, number];
  sunColor: number;
  sunPower: number;
  zenith: number;
  horizon: number;
  ground: number;
  ambient: number;
  fogColor: number;
  fogDensity: number;
  fogFalloff: number;
  fogBase: number;
  /** a second, thin layer that lies in hollows and drifts in patches */
  mist: number;
  mistBase: number;
  mistFalloff: number;
  scatter: number;
  clouds: number;
  cloudColor: number;
  stars: number;
  exposure: number;
  saturation: number;
  contrast: number;
  lift: number;
  bloom: number;
  fireflies: number;
  embers: number;
  dust: number;
  /** how much snow lies on what faces the sky (0 bare .. 1 everything flat is white) */
  snow: number;
  /** falling snow and falling ash, in the air around the camera */
  snowfall: number;
  ash: number;
};

const dir = (az: number, el: number): [number, number, number] => {
  const a = (az * Math.PI) / 180,
    e = (el * Math.PI) / 180;
  return [Math.cos(e) * Math.sin(a), Math.sin(e), -Math.cos(e) * Math.cos(a)];
};

// The winter after the flash (DESIGN.md): an overcast that never clears, a weak low sun under it,
// the sky doing most of the lighting and the snow taking its colour. Saturation is kept low so the
// warm lights (fires, lanterns, windows, the Column) are the only colour.
// region order: Chernolesye, Gniloye, the Ostrog, Shaft No. 9, Kolkhoz Zarya
const MOODS: Mood[] = [
  {
    // Chernolesye: a slit of low sun under the overcast, shafts between the pines, blue-grey air
    sun: dir(248, 9),
    sunColor: 0xffa266,
    sunPower: 1.7,
    zenith: 0x44505d,
    horizon: 0xb2b5b8,
    ground: 0x6a6e74,
    ambient: 0.72,
    fogColor: 0x8b949d,
    fogDensity: 0.0065,
    fogFalloff: 0.035,
    fogBase: 8,
    mist: 0.03,
    mistBase: 10,
    mistFalloff: 0.2,
    scatter: 1.5,
    clouds: 0.82,
    cloudColor: 0xb4b9c0,
    stars: 0,
    exposure: 0.95,
    saturation: 0.78,
    contrast: 1.1,
    lift: 0.004,
    bloom: 0.2,
    fireflies: 0,
    embers: 0,
    dust: 0.15,
    snow: 0.9,
    snowfall: 0.85,
    ash: 0.04,
  },
  {
    // Gniloye: moonlight on the ice through a tear in the cloud, white mist lying on the marsh
    sun: dir(135, 32),
    sunColor: 0x9fb8ff,
    sunPower: 0.7,
    zenith: 0x0e1729,
    horizon: 0x2a3850,
    ground: 0x1a222c,
    ambient: 0.36,
    fogColor: 0x263548,
    fogDensity: 0.01,
    fogFalloff: 0.09,
    fogBase: 4,
    mist: 0.08,
    mistBase: 3,
    mistFalloff: 0.45,
    scatter: 0.8,
    clouds: 0.55,
    cloudColor: 0x3a4a62,
    stars: 0.8,
    exposure: 1.5,
    saturation: 0.7,
    contrast: 1.12,
    lift: 0.012,
    bloom: 0.38,
    // green motes over the bad water
    fireflies: 0.5,
    embers: 0,
    dust: 0.05,
    snow: 0.95,
    snowfall: 0.5,
    ash: 0,
  },
  {
    // The Ostrog: red dusk under a storm, the fires inside still burning, embers and ash on the wind
    sun: dir(300, 7),
    sunColor: 0xff6a2a,
    sunPower: 2.6,
    zenith: 0x2a2630,
    horizon: 0xa8583e,
    ground: 0x2e2624,
    ambient: 0.42,
    fogColor: 0x5e4642,
    fogDensity: 0.005,
    fogFalloff: 0.03,
    fogBase: 20,
    mist: 0.02,
    mistBase: 24,
    mistFalloff: 0.12,
    scatter: 1.8,
    clouds: 0.86,
    cloudColor: 0x544850,
    stars: 0,
    exposure: 1.05,
    saturation: 0.86,
    contrast: 1.15,
    lift: 0.004,
    bloom: 0.3,
    fireflies: 0,
    embers: 1,
    dust: 0.3,
    snow: 0.5,
    snowfall: 0.3,
    ash: 0.85,
  },
  {
    // Shaft No. 9 outside: grey mountain white-out
    sun: HOLLOW_SUN,
    sunColor: 0xe8ecf0,
    sunPower: 1.4,
    zenith: 0x75808b,
    horizon: 0xc2c8cc,
    ground: 0x5c6268,
    ambient: 0.72,
    fogColor: 0xa8b0b7,
    fogDensity: 0.007,
    fogFalloff: 0.025,
    fogBase: 30,
    mist: 0.02,
    mistBase: 26,
    mistFalloff: 0.2,
    scatter: 0.6,
    clouds: 0.92,
    cloudColor: 0xd0d4d8,
    stars: 0,
    exposure: 0.92,
    saturation: 0.7,
    contrast: 1.05,
    lift: 0,
    bloom: 0.15,
    fireflies: 0,
    embers: 0,
    dust: 0.1,
    snow: 1,
    snowfall: 1,
    ash: 0,
  },
  {
    // Kolkhoz Zarya: wide pale overcast over the fields, reeds through the snow, blowing snow
    sun: dir(200, 14),
    sunColor: 0xffd2a0,
    sunPower: 1.8,
    zenith: 0x56626e,
    horizon: 0xc3c5c4,
    ground: 0x6c7076,
    ambient: 0.72,
    fogColor: 0xa1a8ae,
    fogDensity: 0.004,
    fogFalloff: 0.02,
    fogBase: 40,
    mist: 0.03,
    mistBase: 22,
    mistFalloff: 0.14,
    scatter: 1.0,
    clouds: 0.8,
    cloudColor: 0xd6d6d6,
    stars: 0,
    exposure: 0.95,
    saturation: 0.8,
    contrast: 1.08,
    lift: 0,
    bloom: 0.16,
    fireflies: 0,
    embers: 0,
    dust: 0.1,
    snow: 0.95,
    snowfall: 0.75,
    ash: 0.03,
  },
];
// under the mine's rock: dark, the shafts and the glowing caps do the lighting
const CAVE: Mood = {
  ...MOODS[3],
  snow: 0,
  snowfall: 0,
  ash: 0,
  sunPower: 4.2,
  ambient: 0.025,
  fogColor: 0x10161a,
  fogDensity: 0.012,
  fogFalloff: 0.0,
  fogBase: 0,
  mist: 0,
  scatter: 3.2,
  exposure: 1.6,
  saturation: 0.9,
  contrast: 1.1,
  lift: 0.004,
  bloom: 0.45,
  dust: 0.45,
};

const NUMS = [
  "sunPower",
  "ambient",
  "fogDensity",
  "fogFalloff",
  "fogBase",
  "mist",
  "mistBase",
  "mistFalloff",
  "scatter",
  "clouds",
  "stars",
  "exposure",
  "saturation",
  "contrast",
  "lift",
  "bloom",
  "fireflies",
  "embers",
  "dust",
  "snow",
  "snowfall",
  "ash",
] as const;
const COLS = ["sunColor", "zenith", "horizon", "ground", "fogColor", "cloudColor"] as const;

// The night, wherever you are (the clock: sim.ts `nightAt`): each region keeps its air, its weather
// and its colour, and the light goes the way the marsh's moonlight goes, the moon through a tear in
// the cloud. The lantern, the windows and the fire are what's left.
const MOON = dir(135, 32);
const NIGHT_NUMS: Partial<Record<(typeof NUMS)[number], number>> = {
  sunPower: 0.5,
  ambient: 0.26,
  exposure: 1.45,
  bloom: 0.38,
  stars: 0.8,
  scatter: 0.8,
};
const NIGHT_COLS: Record<(typeof COLS)[number], number> = {
  sunColor: 0x9fb8ff,
  zenith: 0x0b1322,
  horizon: 0x223047,
  ground: 0x161d26,
  fogColor: 0x1f2c3d,
  cloudColor: 0x34435a,
};

/** `shadows` and `sky`: the video settings (video.ts) for the sun's shadow map and the sky's light. */
export function makeMood(
  land: Land,
  world: World,
  detail: THREE.Texture,
  shadows: number,
  skyLight: boolean,
  wind: Wind,
  /** hoarfrost downwind of open water (textures.ts) */
  rimeMap: THREE.Texture,
  /** what's over the ground: its G how much sky the land leaves open (textures.ts) */
  over: THREE.Texture,
) {
  const cu = () => uniform(new THREE.Color()),
    fu = () => uniform(0);
  const u = {
    sunDir: uniform(new THREE.Vector3(0, 1, 0)),
    /** 1 under the open sky, 0 under the Hollow's rock */
    open: uniform(1),
    /** where the Column's fires light the air (column.ts) */
    glowAt: uniform(new THREE.Vector3(0, -1e6, 0)),
    ...(Object.fromEntries(COLS.map((k) => [k, cu()])) as Record<
      (typeof COLS)[number],
      ReturnType<typeof cu>
    >),
    ...(Object.fromEntries(NUMS.map((k) => [k, fu()])) as Record<
      (typeof NUMS)[number],
      ReturnType<typeof fu>
    >),
  };
  const cur = { ...MOODS[0], sun: [...MOODS[0].sun] as [number, number, number] };
  const tmp = new Float32Array(NREG),
    c = new THREE.Color(),
    acc = new THREE.Color();
  const right = new THREE.Vector3(),
    up2 = new THREE.Vector3();
  let cover = 0,
    first = true;
  // the image-based light (the sky setting)
  let useEnv = false,
    envIntensity = 0,
    envAge = 0;
  // sun power, clouds, cover and sun direction when the map was last drawn (NaN: never)
  const lastEnv = new Float32Array(6),
    nowEnv = new Float32Array(6);

  // The sun's shadow is two maps, a near one and a far one (docs/PLAN.md, L1), the near taking over
  // inside its box and fading into the far one at its edge.
  const sun = new THREE.DirectionalLight(0xffffff, 3);
  sun.castShadow = true;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  // The far map: everything but the figures, out to 95 or 120 m. It's redrawn only when its box moves
  // a few metres or the sun turns, because the CPU is the frame's limit (a draw costs about 40 µs);
  // swaying crowns keep the shadow of where they were, which nobody sees out there. So nothing that
  // moves may cast into it: a body under a held map would leave its shadow behind.
  sun.shadow.autoUpdate = false;
  // (the sun's shadow camera keeps a second layer, or three hands it the view's, figures and all)
  sun.shadow.camera.layers.enable(31);
  // The near map: the ground round you and ahead of you, drawn every frame with everything on it, the
  // figures and the swaying crowns too, at 2 cm a texel. Its box is 40 m across the sun's way and
  // shorter up it: a low sun stretches each texel along its way over the ground (six times at 9°), so
  // the map spends its texels there. Only what can cast into the box is drawn into it (flora.ts).
  const near = new THREE.DirectionalLight();
  near.castShadow = true;
  near.shadow.camera.layers.set(0);
  near.shadow.camera.layers.enable(FIGURES);
  // (slopes are handled in its filter, tap by tap: a small constant bias is enough)
  near.shadow.bias = -0.00004;
  near.shadow.normalBias = 0.02;
  Object.assign(near.shadow.camera, { left: -NEAR, right: NEAR, near: 1, far: NEAR_DEPTH });
  /** the near box: its centre, its axes across and up the sun's way, and half its size along each */
  const nearBox = {
    center: new THREE.Vector3(),
    // (the sun's own axes, laid each frame below)
    right,
    up: up2,
    hx: NEAR,
    hy: NEAR,
  };
  const nearU = {
    /** the box's size across and up the sun's way, metres */
    extent: uniform(new THREE.Vector2(2 * NEAR, 2 * NEAR)),
    /** a frame's turn of the filter's taps, so the upscaler averages them over frames */
    turn: uniform(0),
  };
  const RANGE = NEAR_DEPTH - 1;
  /**
   * The near map's filter: contact hardening (Fernando's PCSS). Eight taps find how far the blockers
   * stand in front of the receiver; ten more filter a disc whose radius grows with that distance (the
   * sun's blur, `SPREAD`), so a shadow is sharp where it meets what casts it (feet, a trunk's foot,
   * a post) and soft where it falls far from it (a head's, a crown's). Every tap compares at the depth
   * of the receiver's own plane there (Isidoro's receiver plane depth bias), so a wide disc on ground
   * the sun grazes doesn't shadow itself. WebGL can't read the map's depth raw: there the disc is fixed
   * and small.
   */
  const contact = Fn(
    (
      { depthTexture, shadowCoord }: { depthTexture: THREE.DepthTexture; shadowCoord: Node3 },
      builder: THREE.NodeBuilder,
    ) => {
      const z = shadowCoord.z;
      // the receiver's plane: how its depth runs across the map's uv
      const dx = dFdx(shadowCoord),
        dy = dFdy(shadowCoord);
      const det = dx.x.mul(dy.y).sub(dx.y.mul(dy.x));
      const safe = select(abs(det).lessThan(1e-14), float(1e-14), det);
      // (clamped: across an edge in the image the derivatives say nothing about the plane)
      const dzdu = dy.y.mul(dx.z).sub(dx.y.mul(dy.z)).div(safe).clamp(-2, 2);
      const dzdv = dx.x.mul(dy.z).sub(dy.x.mul(dx.z)).div(safe).clamp(-2, 2);
      const zAt = (o: Node2) => z.add(dzdu.mul(o.x)).add(dzdv.mul(o.y));
      const phi = interleavedGradientNoise(screenCoordinate.xy.add(nearU.turn)).mul(Math.PI * 2);
      const perM = vec2(1, 1).div(nearU.extent);
      const tap = (i: number, n: number, radius: Node1) =>
        vogelDiskSample(int(i), int(n), phi).mul(perM.mul(radius));
      const lit = (radius: Node1, n: number) => {
        let s: Node1 = float(0);
        for (let i = 0; i < n; i++) {
          const o = tap(i, n, radius);
          s = s.add(texture(depthTexture, shadowCoord.xy.add(o)).compare(zAt(o)).r);
        }
        return s.div(n);
      };
      if (!(builder.renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend)
        return lit(float(0.025), 8);
      // the map's depth read raw: a binding of its own without the comparison (not merged with the
      // compared reads, which would make its sampler a comparison one)
      const raw = texture(depthTexture);
      raw.mergeable = false;
      const reversed = builder.renderer.reversedDepthBuffer;
      const eps = float(0.03 / RANGE);
      let sum: Node1 = float(0),
        count: Node1 = float(0);
      for (let i = 0; i < 8; i++) {
        const o = tap(i, 8, float(SOFT));
        const d = raw.sample(shadowCoord.xy.add(o)).x;
        const zi = zAt(o);
        const blocks = reversed ? step(zi.add(eps), d) : step(d, zi.sub(eps));
        sum = sum.add(d.mul(blocks));
        count = count.add(blocks);
      }
      const apart = abs(z.sub(sum.div(count.max(1)))).mul(RANGE);
      return select(count.equal(0), float(1), lit(apart.mul(SPREAD).clamp(0.012, SOFT), 10));
    },
  );
  (near.shadow as unknown as { filterNode: unknown }).filterNode = contact;
  // inside the near box the shadow is the near map's; over its last fifth it fades into the far one
  const inBox = lightShadowMatrix(near).mul(vec4(positionWorld, 1));
  const edge = max(abs(inBox.x.sub(0.5)), abs(inBox.y.sub(0.5))).mul(2);
  (sun.shadow as unknown as { shadowNode: THREE.Node }).shadowNode = mix(
    shadow(sun) as never,
    shadow(near) as never,
    smoothstep(1, 0.8, edge).mul(step(inBox.z, float(1))),
  );
  const lastBox = new THREE.Vector3(),
    lastSun = new THREE.Vector3(),
    fwd = new THREE.Vector3(),
    look = new THREE.Vector3();
  let S = 95,
    frame = 0;
  /** The shadow maps' sizes and the far one's box (shadows 0..3), and whether the sky lights the scene. */
  function configure(shadows: number, skyLight: boolean) {
    useEnv = skyLight;
    lastEnv.fill(Number.NaN);
    envAge = 1;
    const size = [1024, 2048, 2048, 4096][shadows];
    S = shadows > 2 ? 120 : 95;
    // (the shadow node resizes its map to this on its next draw)
    sun.shadow.mapSize.set(size, size);
    // the far map's disc about as wide as the near map's penumbras where the two meet (12 cm)
    sun.shadow.radius = Math.max(1, 0.12 / ((2 * S) / size));
    near.shadow.mapSize.setScalar(shadows > 1 ? 2048 : 1024);
    Object.assign(sun.shadow.camera, { left: -S, right: S, top: S, bottom: -S, near: 1, far: 900 });
    sun.shadow.camera.updateProjectionMatrix();
    lastBox.set(1e9, 0, 0);
  }
  configure(shadows, skyLight);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x222222, 0.5);

  // the air seen along `d`, without clouds or the disc: a thin bright band at the horizon (the
  // exponential falloff of a real atmosphere, not a linear gradient), the horizon on the sun's
  // side warmed by it, and the forward (Mie) glow around the sun. The fog reads the same function,
  // so a far ridge fades into exactly the sky behind it.
  const air = Fn(([d]: [Node3]) => {
    const up = d.y;
    const h = max(up, 0);
    // the horizon takes the region's colour on the sun's side; away from the sun it's the zenith,
    // paled, so a blue sky and a gold horizon never meet in grey
    const flat = normalize(vec3(d.x, 0.0001, d.z)),
      sflat = normalize(vec3(u.sunDir.x, 0.0001, u.sunDir.z));
    const side = pow(dot(flat, sflat).mul(0.5).add(0.5), 1.6).mul(0.7).add(0.3);
    const pale = u.zenith
      .mul(1.35)
      .add(vec3(0.05, 0.055, 0.06))
      .add(u.horizon.mul(0.25));
    const hor = mix(pale, u.horizon, side);
    const base = mix(hor, u.zenith, float(1).sub(exp(h.mul(-3.4)))).toVar();
    // below the horizon the haze thickens toward the ground's colour
    base.assign(mix(base, mix(hor, u.ground, 0.55), smoothstep(0.0, -0.4, up)));
    const mu = dot(d, u.sunDir);
    const m = max(mu, 0);
    const band = exp(h.mul(-5));
    const warm = pow(mu.mul(0.5).add(0.5), 5).mul(band).mul(0.22);
    const mie = pow(m, 10).mul(0.16).add(pow(m, 90).mul(0.55)).add(pow(m, 900).mul(1.4));
    return base.add(u.sunColor.mul(u.sunPower.mul(0.25)).mul(warm.add(mie)));
  });

  // clouds on a plane overhead, from the shared detail texture (a few fetches, not procedural
  // noise: the sky covers half the screen on a phone too): a domain-warped fbm for the shapes,
  // lit by a second fetch offset toward the sun (dark bellies, bright tops, a silver edge where
  // they're thin against the sun), streaks of high cirrus, and both fading into the horizon's haze
  const cloudsAt = Fn(([d]: [Node3]) => {
    const up = d.y;
    const p = d.xz.div(up.add(0.11)).mul(0.5).toVar();
    const wind = vec2(time.mul(0.0016), time.mul(0.0006));
    const q = p.mul(0.16).add(wind).toVar();
    const w = texture(detail, q.mul(0.45).sub(wind.mul(0.5))).y.sub(0.5);
    q.addAssign(vec2(w, w.negate()).mul(0.12));
    const shape = Fn(([o]: [Node2]) =>
      texture(detail, q.add(o))
        .x.sub(0.5)
        .mul(2.4)
        .add(texture(detail, q.add(o).mul(3.3)).y.sub(0.5).mul(0.55))
        .add(0.5),
    );
    const n = shape(vec2(0));
    const lo = float(1).sub(u.clouds),
      dens = smoothstep(lo, lo.add(0.3), n).toVar();
    const ns = shape(u.sunDir.xz.normalize().mul(0.012));
    const lightK = exp(smoothstep(lo, lo.add(0.4), ns).mul(-2.4));
    const mu = max(dot(d, u.sunDir), 0);
    const amb = mix(u.zenith, u.horizon, 0.45).mul(0.8).add(u.ground.mul(0.15));
    const sunLit = u.sunColor.mul(u.sunPower.mul(0.32)).mul(lightK.mul(pow(mu, 3).mul(1.6).add(0.55)));
    const silver = u.sunColor
      .mul(u.sunPower.mul(0.5))
      .mul(pow(mu, 10))
      .mul(float(1).sub(dens).mul(dens).mul(4));
    const col = amb.add(sunLit).mul(u.cloudColor).add(silver).toVar();
    // cirrus: the stretched-ridge channel, long and thin, coloured by a low sun
    const ci = texture(detail, vec2(p.x.mul(0.035), p.y.mul(0.22)).add(wind.mul(2))).w;
    const cir = smoothstep(0.35, 0.9, ci).mul(0.3).mul(u.clouds.add(0.3));
    col.assign(
      mix(
        col,
        amb.mul(0.8).add(u.sunColor.mul(u.sunPower.mul(0.25)).mul(pow(mu, 2).add(0.3))),
        cir.mul(float(1).sub(dens)),
      ),
    );
    const a = dens
      .mul(0.95)
      .max(cir)
      .mul(smoothstep(0.0, 0.14, up));
    // far clouds sink into the haze
    col.assign(mix(col, air(d), smoothstep(0.3, 0.02, up).mul(0.65)));
    return vec4(col, a);
  });

  const sky = Fn(() => {
    const d = normalize(positionWorld.sub(cameraPosition)).toVar();
    const mu = max(dot(d, u.sunDir), 0);
    // the disc; at night it's the moon, mottled
    const mot = texture(detail, d.xy.mul(60)).x.sub(0.5).mul(0.5).mul(u.stars).add(1);
    const disc = u.sunColor.mul(smoothstep(0.99935, 0.99965, mu).mul(u.sunPower).mul(10)).mul(mot);
    const cl = cloudsAt(d);
    const sc = d.mul(380).floor();
    const st = rand(sc.x.add(sc.z.mul(761)).add(sc.y.mul(97)));
    const tw = sin(time.mul(st.mul(6).add(1)).add(st.mul(90)))
      .mul(0.3)
      .add(0.7);
    const stars = smoothstep(0.9965, 1.0, st)
      .mul(u.stars)
      .mul(tw)
      .mul(smoothstep(0.05, 0.3, d.y))
      .mul(float(1).sub(cl.w))
      .mul(2.5);
    // the Column's fires lighting the air over the ridge (column.ts places it): an ellipse 1300 by 700
    // m about `glowAt`, read as angles from the eye, so it has no edge anywhere
    const toG = u.glowAt.sub(cameraPosition);
    const D = toG.length().max(1);
    const gd = toG.div(D);
    const gr = normalize(cross(gd, vec3(0, 1, 0)));
    const gu = cross(gr, gd);
    const fw = dot(d, gd).max(0.001);
    const ex = dot(d, gr).div(fw).mul(D).div(650),
      ey = dot(d, gu).div(fw).mul(D).div(350);
    const flick = sin(time.mul(1.3))
      .mul(0.06)
      .add(sin(time.mul(3.7)).mul(0.04))
      .add(0.9);
    const glow = vec3(1.0, 0.42, 0.12)
      .mul(smoothstep(1.0, 0.0, vec2(ex, ey).length()).pow(2.2))
      .mul(smoothstep(0.0, 0.05, dot(d, gd)))
      .mul(flick)
      .mul(mix(float(0.35), float(0.9), smoothstep(2.0, 0.6, u.sunPower)));
    return mix(air(d).add(disc), cl.rgb, cl.w).add(stars).add(glow);
  });
  const skyMat = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false });
  skyMat.colorNode = sky();
  const domeGeo = new THREE.SphereGeometry(2600, 48, 24);
  const dome = new THREE.Mesh(domeGeo, skyMat);
  dome.frustumCulled = false;
  // drawn after everything opaque, so its noise is paid only where the sky shows
  dome.renderOrder = 10;
  // the same sky in a scene of its own, for the image-based light (see main.ts)
  const skyScene = new THREE.Scene();
  skyScene.name = "sky light";
  skyScene.add(new THREE.Mesh(domeGeo, skyMat));

  // The air: height fog in two layers (exp(-b y)), the region's air and a thin mist lying in the
  // hollows in drifting patches, plus the snow carried in the air in a blizzard and a thin haze.
  // Near the camera it's marched, lit and shadowed (air.ts); past that, on the surfaces, it's
  // Quilez's analytic integral, unshadowed. Both read the same density and the same light.
  /**
   * The fog's patches at `xz`: the main layer's and the mist's. Both are carried by the wind, slower
   * than it (banks a few hundred metres across, then smaller wisps), so fog moves across the land
   * as the snow does; and the mist gathers where the land closes round (the canopy texture's G,
   * textures.ts): in a valley twice as thick, in a gully three times.
   */
  const patches = (xz: Node2, lod: boolean) => {
    const at = (uv: Node2) => (lod ? texture(detail, uv).level(float(2)) : texture(detail, uv));
    const p1 = at(xz.sub(wind.u.travel.mul(0.35)).div(310)).x,
      p2 = at(xz.sub(wind.u.travel.mul(0.6)).div(83)).y;
    // (on surfaces read per vertex: the ground's fragment stage has no texture to spare)
    const openAt = texture(over, xz.add(HALF).div(SIZE)).level(float(0)).y;
    const open = lod ? openAt : varying(openAt);
    return {
      main: p1.mul(0.5).add(0.75),
      mist: smoothstep(0.3, 0.75, p1.add(p2.mul(0.45)).sub(0.12))
        .mul(1.6)
        .add(0.15)
        .mul(float(1).sub(open).mul(4).add(1)),
    };
  };
  /** The snow in the air itself, per metre: in a blizzard the near air is white, thickest in the
   * gusts, in sheets that the wind carries past (the specks are only the nearest of it). */
  const veilAt = (xz: Node2, lod: boolean) => {
    const at = (uv: Node2) => (lod ? texture(detail, uv).level(float(2)) : texture(detail, uv));
    const carried = xz.sub(wind.u.travel);
    const sheet = at(carried.div(70))
      .x.mul(0.7)
      .add(at(carried.div(19)).y.mul(0.5));
    return u.snowfall
      .mul(u.snowfall)
      .mul(u.open)
      .mul(smoothstep(0.45, 1.0, sheet).mul(0.9).add(0.25))
      .mul(0.011);
  };
  /** (a thin uniform haze, so a ridge a kilometre off is softened, not erased) */
  const HAZE = 0.00012;
  /** The air's density at `p`, per metre (its extinction): what air.ts marches through. */
  const densityAt = (p: Node3) => {
    const at = (dens: Node1, base: Node1, fall: Node1) => dens.mul(exp(min(base.sub(p.y).mul(fall), 2.5)));
    const pt = patches(p.xz, true);
    return at(u.fogDensity, u.fogBase, u.fogFalloff)
      .mul(pt.main)
      .add(at(u.mist, u.mistBase, u.mistFalloff).mul(pt.mist))
      .add(veilAt(p.xz, true))
      .add(HAZE);
  };
  /**
   * How much of the sun's light the air sends along `mu` (the cosine between the view and the sun),
   * 1 for an even spread: Henyey-Greenstein in two lobes, a tight glow round the disc and a broad
   * brightening of the whole half of the sky the sun is in (the haze of RDR2's and Crimson Desert's
   * mornings).
   */
  const phase = (mu: Node1) => {
    const hg = (g: number) => float(1 - g * g).div(pow(float(1 + g * g).sub(mu.mul(2 * g)), 1.5));
    return hg(0.8).mul(0.2).add(hg(0.35).mul(0.8));
  };
  /** The light the air holds along `rd` where the sun reaches it, and where it doesn't. */
  const airLight = (rd: Node3) => ({
    sky: u.fogColor,
    sun: u.sunColor
      .mul(u.scatter)
      .mul(phase(dot(rd, u.sunDir)))
      .mul(0.045),
  });
  /** Metres in front of the camera the march covers (0 when it's off): the surfaces' fog begins there. */
  const marched = uniform(0);
  /** The fog on surfaces from `from` metres out (the march has the nearer air) to the surface. */
  const fogBeyond = (from: Node1) =>
    Fn(() => {
      const wp = positionWorld;
      const v = wp.sub(cameraPosition);
      const d = v.length();
      const rd = v.div(d);
      const s0 = min(d, from);
      const ry = select(abs(rd.y).lessThan(0.0005), float(0.0005), rd.y);
      const layer = (dens: Node1, base: Node1, fall: Node1) => {
        const b = max(fall, 0.0001);
        return dens
          .mul(exp(min(base.sub(cameraPosition.y).mul(b), 2.5)))
          .mul(exp(s0.mul(ry).mul(b).negate()).sub(exp(d.mul(ry).mul(b).negate())))
          .div(ry.mul(b));
      };
      const pt = patches(wp.xz, false);
      const amount = layer(u.fogDensity, u.fogBase, u.fogFalloff)
        .mul(pt.main)
        .add(layer(u.mist, u.mistBase, u.mistFalloff).mul(pt.mist))
        .add(veilAt(wp.xz, false).mul(min(d, 260).sub(min(s0, 260))))
        .add(d.sub(s0).mul(HAZE));
      const k = float(1).sub(exp(amount.negate()));
      const light = airLight(rd);
      // near, the fog's own colour with the sun scattered into it; far, the sky behind it (aerial
      // perspective)
      const col = mix(light.sun.add(light.sky), air(rd), smoothstep(70, 900, d).mul(u.open).mul(0.7));
      return fog(col, k);
    })();
  const fogNode = fogBeyond(marched);
  /** The fog over the whole way, for what isn't marched through (the overlay's specks and puffs). */
  const fogAll = fogBeyond(float(0));

  /**
   * How square a face with world normal `n` stands into the wind, times how hard it blows, 0..1: the
   * side the snow is driven onto. Undersides take none.
   */
  const windward = (n: Node3) =>
    smoothstep(0.15, 0.85, n.x.mul(wind.u.dir.x).add(n.z.mul(wind.u.dir.y)).negate())
      .mul(smoothstep(-0.55, -0.1, n.y))
      .mul(smoothstep(1.5, 6, wind.u.speed));

  /**
   * How much snow lies on a surface at `wp` whose world normal points `up` (its y): all of it on the
   * flat, a rim on ledges, none on cliffs; where the mood has little, it lies in patches that drift
   * with the same noise as the mist. Given the whole normal `n`, a face turned into the wind is
   * plastered too, in ragged streaks: the windward side of every trunk, post and wall goes white and
   * the lee side stays dark, so the wind (and the shelter from it) reads in a white-out.
   */
  /**
   * Hoarfrost at `wp`, 0..1: the steam off open water freezes onto everything downwind of it, every
   * side alike (not only what faces up), in a fine fur that breaks up as it thins out.
   */
  const rime = (wp: Node3) => {
    const r = texture(rimeMap, wp.xz.add(HALF).div(SIZE)).r;
    const fur = texture(detail, wp.xz.mul(1.9).add(wp.y.mul(1.3))).y;
    return smoothstep(0.25, 0.75, r.add(fur.sub(0.5).mul(0.5))).mul(u.open);
  };

  const snowOn = (up: Node1, wp: Node3, n?: Node3) => {
    const patch = texture(detail, wp.xz.div(37)).x.add(texture(detail, wp.xz.div(7.3)).y.mul(0.35));
    const flat = smoothstep(0.42, 0.85, up);
    // (hoarfrost furs whatever's near open water, every side of it; on a bare cliff only a frosting)
    const lying = smoothstep(0.22, 0.42, flat.mul(u.snow.add(patch.sub(0.68).mul(0.75)))).max(
      rime(wp).mul(smoothstep(0.3, 0.75, up).mul(0.55)),
    );
    if (!n) return lying;
    // in streaks running down the face, never the whole of it: the wood or the bark still shows
    // through, so a wall keeps its dark shape against the snow
    // (the detail's stretched ridges, stood up the wall)
    const streak = texture(detail, vec2(wp.x.add(wp.z).mul(0.8), wp.y.mul(0.12))).w;
    const plaster = smoothstep(
      0.55,
      0.75,
      windward(n).mul(u.snow).mul(0.75).add(streak.sub(0.5).mul(0.8)).add(patch.sub(0.68).mul(0.3)),
    );
    return lying.max(plaster.mul(0.85));
  };

  /** Blends the moods for the camera's place and eases the uniforms toward them; lays the shadow boxes. */
  function update(camera: THREE.Camera, dt: number) {
    const p = camera.position;
    const edge = land.weights(p.x, p.z, tmp);
    tmp[4] += edge;
    const covered = underRock(world.field, p.x, p.y, p.z) ? 1 : 0;
    cover += (covered - cover) * Math.min(1, dt * 1.5);
    const k = first ? 1 : Math.min(1, dt * 2);
    first = false;
    const blend = (get: (m: Mood) => number) => {
      let s = 0;
      for (let i = 0; i < NREG; i++) s += tmp[i] * get(MOODS[i]);
      return s * (1 - cover) + get(CAVE) * cover;
    };
    for (const key of NUMS) cur[key] += (blend((m) => m[key]) - cur[key]) * k;
    for (let a = 0; a < 3; a++) cur.sun[a] += (blend((m) => m.sun[a]) - cur.sun[a]) * k;
    // the night, above ground only (it comes on over the dusk, so no easing of its own)
    const n = self.night * (1 - cover);
    u.sunDir.value
      .set(
        cur.sun[0] + (MOON[0] - cur.sun[0]) * n,
        cur.sun[1] + (MOON[1] - cur.sun[1]) * n,
        cur.sun[2] + (MOON[2] - cur.sun[2]) * n,
      )
      .normalize();
    for (const key of COLS) {
      acc.setRGB(0, 0, 0);
      for (let i = 0; i < NREG; i++) acc.add(c.setHex(MOODS[i][key]).multiplyScalar(tmp[i] * (1 - cover)));
      acc.add(c.setHex(CAVE[key]).multiplyScalar(cover));
      acc.lerp(c.setHex(NIGHT_COLS[key]), n * 0.85);
      u[key].value.lerp(acc, k);
    }
    for (const key of NUMS) {
      const to = NIGHT_NUMS[key];
      u[key].value = to === undefined ? cur[key] : cur[key] + (to - cur[key]) * n;
    }
    sun.color.copy(u.sunColor.value);
    // ground albedos are real-world dark (0.03 to 0.15), so the lights carry the brightness
    sun.intensity = u.sunPower.value * 2.3;
    u.open.value = 1 - cover;
    // the sky's own light comes from the environment map (main.ts); the hemisphere keeps only the
    // bounce off the ground, and all of the ambient where there's no environment (Low)
    hemi.color.copy(u.zenith.value).lerp(u.horizon.value, 0.4);
    hemi.groundColor.copy(u.ground.value);
    hemi.intensity = u.ambient.value * (useEnv ? 0.9 : 3.2);
    envIntensity = u.ambient.value * 2.6 * (0.15 + 0.85 * (1 - cover));
    envAge += dt;
    // shadow box follows the camera, snapped to its texels so edges don't crawl
    const L = u.sunDir.value,
      texel = (S * 2) / sun.shadow.mapSize.x;
    right.set(L.z, 0, -L.x).normalize();
    up2.crossVectors(L, right);
    const a = Math.round(p.dot(right) / texel) * texel,
      b2 = Math.round(p.dot(up2) / texel) * texel,
      c2 = p.dot(L);
    sun.target.position.copy(right).multiplyScalar(a).addScaledVector(up2, b2).addScaledVector(L, c2);
    sun.position.copy(sun.target.position).addScaledVector(L, 450);
    sun.target.updateMatrixWorld();
    if (sun.target.position.distanceToSquared(lastBox) > 9 || L.dot(lastSun) < 0.99995) {
      lastBox.copy(sun.target.position);
      lastSun.copy(L);
      sun.shadow.needsUpdate = true;
    } else {
      // hold the box where the map was drawn
      sun.target.position.copy(lastBox);
      sun.position.copy(lastBox).addScaledVector(lastSun, 450);
      sun.target.updateMatrixWorld();
    }
    // the near box every frame, along the sun as it is now: up the sun's way only as far as 20 m of
    // ground reaches (plus 8 m for what stands on it), centred 9 m ahead of the camera where it looks,
    // a little under it, snapped to its texels the same way
    const hy = Math.min(NEAR, NEAR * Math.max(L.y, 0) + 8);
    const cam = near.shadow.camera;
    if (cam.top !== hy) {
      cam.top = hy;
      cam.bottom = -hy;
      cam.updateProjectionMatrix();
    }
    const tx = (2 * NEAR) / near.shadow.mapSize.x,
      ty = (2 * hy) / near.shadow.mapSize.y;
    fwd.set(0, 0, -1).applyQuaternion(camera.quaternion).setY(0).normalize();
    look.copy(p).addScaledVector(fwd, NEAR * 0.45);
    look.y -= 1.5;
    nearBox.center
      .copy(right)
      .multiplyScalar(Math.round(look.dot(right) / tx) * tx)
      .addScaledVector(up2, Math.round(look.dot(up2) / ty) * ty)
      .addScaledVector(L, look.dot(L));
    nearBox.hy = hy;
    near.target.position.copy(nearBox.center);
    near.position.copy(nearBox.center).addScaledVector(L, NEAR_BACK);
    near.updateMatrixWorld();
    near.target.updateMatrixWorld();
    nearU.extent.value.set(2 * NEAR, 2 * hy);
    // (Jimenez's step for interleaved gradient noise over frames; still without the upscaler, where
    // nothing averages it and turning would shimmer)
    nearU.turn.value = self.temporal ? (frame++ % 64) * 5.588238 : 0;
    dome.position.copy(p);
  }

  /** True when the sky has changed enough since the environment map was drawn to draw it again. */
  function envDue() {
    if (envAge < 0.5) return false;
    // colours drift with the blend: redraw while walking between regions, and now and then for clouds
    const now = nowEnv;
    now[0] = u.sunPower.value * 0.3 + self.night;
    now[1] = cur.clouds;
    now[2] = cover;
    for (let i = 0; i < 3; i++) now[3 + i] = cur.sun[i] * 4;
    let drift = 0;
    for (let i = 0; i < 6; i++) drift += Math.abs(now[i] - lastEnv[i]);
    if (drift < 0.04 && envAge < 20) return false;
    envAge = 0;
    lastEnv.set(now);
    return true;
  }

  const self = {
    /** how far into the night it is, 0..1 (set from the clock: sim.ts `nightAt`) */
    night: 0,
    /** whether the upscaler settles the image over frames (the lens's setting, main.ts) */
    temporal: true,
    u,
    sun,
    /** the near shadow box (flora.ts draws into it only what can cast into it) and its camera */
    nearBox,
    nearCamera: near.shadow.camera,
    hemi,
    dome,
    fogNode,
    fogAll,
    densityAt,
    phase,
    airLight,
    marched,
    snowOn,
    rime,
    /** fresh snow's albedo (linear): a touch blue, it's lit by the sky */
    SNOW: vec3(0.7, 0.73, 0.78),
    update,
    configure,
    /** The sky alone, for the image-based light. */
    skyScene,
    envDue,
    get envIntensity() {
      return envIntensity;
    },
  };
  return self;
}

export type MoodState = ReturnType<typeof makeMood>;
