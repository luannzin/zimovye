// The survivors (tools/blender/survivor.py, docs/CHARACTERS.md): you over your shoulder, and everyone
// in the lobby with their name over them. Each is a copy of one skinned figure, in the gear and the
// colours their seed gives them, moved by motion capture: idle, walk, run, a trudge through deep snow,
// and cold (hunched, blowing into the hands). The clips' phase is the ground covered, so the feet keep
// pace with the body; their weights follow the speed, the snow and the cold. On top of the clips: the
// lantern hangs from the left hand or the belt's hook on its own swinging bone, the head follows where
// you look, the body shivers when it's freezing. The weather stays on them: snow builds on everything
// that faces up, cakes the legs after deep snow, frost greys the fur; the wind stirs whatever is loose.

import { clone as cloneRig } from "three/addons/utils/SkeletonUtils.js";
import {
  attribute,
  Fn,
  float,
  mix,
  normalViewGeometry,
  normalWorldGeometry,
  positionGeometry,
  positionLocal,
  sin,
  smoothstep,
  texture,
  time,
  uniform,
  vec3,
} from "three/tsl";
import * as THREE from "three/webgpu";
import { partyColor } from "@/lib/party";
import { settle } from "../body";
import {
  type Dye,
  decode,
  KIND,
  type Loadout,
  lanternIn,
  meshes,
  type Slot,
  starting,
  TONES,
  tonesOf,
} from "../gear";
import { poseAt, type Remote } from "../net";
import { bump } from "./bump";
import type { Rig } from "./models";
import type { MoodState } from "./mood";
import type { Puffs } from "./puffs";
import type { Wind } from "./wind";

type Node1 = THREE.Node<"float">;
type Node3 = THREE.Node<"vec3">;

/** What a figure is doing this frame (feet at x, y, z). */
export type Doing = {
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** speed over the ground, m/s (remote: measured from the poses) */
  speed?: number;
  /** which way he's going in his own frame, m/s (x right, ahead): worked out from the poses if unset */
  side?: number;
  ahead?: number;
  /** off the ground (a jump) */
  air?: boolean;
  /** fresh snow the legs push through, 0..1 */
  deep: number;
  lit: boolean;
  /** how cold, 0..1 (yours; others' is guessed from the weather) */
  cold: number;
  /** where the eyes look, radians up */
  pitch: number;
  /** 0 rested .. 1 out of breath */
  spent: number;
  /** how much is overhead against the falling snow, and how far out of the wind, 0..1 (world: wind.ts) */
  cover: number;
  lee: number;
  /** snow settled on the body, 0..1 (yours, from body.ts; others' builds up here from `cover`) */
  snow?: number;
};

/** Metres covered in one cycle (two steps) of each gait clip, as the capture walked them (survivor.py). */
const CYCLE = {
  walk: 1.66,
  run: 3.12,
  trudge: 1.5,
  back: 1.27,
  left: 1.72,
  right: 1.72,
  run_left: 2.9,
  run_right: 2.9,
};
const GAITS = ["walk", "run", "trudge", "back", "left", "right", "run_left", "run_right"] as const;
/** how far into the jump clip he leaves the ground, hangs in the air (held there while falling), has landed */
const TAKEOFF = 0.34,
  AIRBORNE = 0.55,
  LANDED = 0.85;

/** Which worn piece sets each dye, first found first (the one that shows it most). */
const DYED: [Dye, Slot[]][] = [
  ["jacket", ["coat"]],
  ["trousers", ["legs"]],
  ["fur", ["head", "coat", "hands", "feet"]],
  ["canvas", ["back"]],
  ["scarf", ["face", "head", "feet"]],
];

/**
 * The cloth's colours for this seed and kit: each dye from the piece that wears it, or the seed's
 * own. The coat leans a quarter of the way toward the party colour, so a friend reads at a distance.
 */
function dyes(seed: number, worn: Loadout["worn"], out: Record<Dye, { value: THREE.Color }>) {
  const t = tonesOf(seed);
  for (const [dye, slots] of DYED)
    for (const s of slots) {
      const it = worn[s];
      if (it && KIND.get(it.kind)?.dye === dye) {
        t[dye] = it.tone % TONES[dye].length;
        break;
      }
    }
  for (const dye of Object.keys(TONES) as Dye[]) out[dye].value.setHex(TONES[dye][t[dye]]);
  out.jacket.value.lerp(new THREE.Color(partyColor(seed)).multiplyScalar(0.12), 0.25);
}

/** The skirt's bones: name, and which way each hangs out from the hips in the figure's space (x left, z front). */
const SKIRT: [string, number, number][] = [
  ["skirt_l", 1, 0],
  ["skirt_f", 0, 1],
  ["skirt_r", -1, 0],
  ["skirt_b", 0, -1],
];
/** The hat's flaps: name, which way out (x left, z front), and the sign that swings it out about its own z. */
const FLAPS: [string, number, number, number][] = [
  ["flap_l", 1, 0, 1],
  ["flap_r", -1, 0, -1],
  ["flap_b", 0, -1, 1],
];
/** The bone each slot dresses, and how far above it the hairline lands (the inventory's). */
const ANCHORS: Record<Slot, [string, number]> = {
  head: ["Head", 0.16],
  face: ["Head", 0.02],
  eyes: ["Head", 0.08],
  coat: ["Spine1", 0],
  hands: ["RightHand", 0],
  legs: ["LeftLeg", 0.12],
  feet: ["LeftFoot", 0.02],
  back: ["LeftShoulder", 0.02],
  slung: ["RightShoulder", 0.05],
  hook: ["LeftUpLeg", 0.06],
  secondary: ["LeftHand", 0],
};
/** The belt's hook, from the hips in the figure's space (x left, y up, z front), metres. */
const HOOK = new THREE.Vector3(0.21, 0.02, 0.05);
/** How far the flaps fold up when tied (radians): over, and leaning in against the crown. */
const TIED = Math.PI + 0.22;

type Figure = {
  root: THREE.Group;
  inner: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  acts: Record<string, THREE.AnimationAction>;
  bones: Record<string, THREE.Bone>;
  meshes: THREE.SkinnedMesh[];
  /** the ushanka and its ties (shown while its flaps are down) */
  hat?: THREE.SkinnedMesh;
  ties?: THREE.SkinnedMesh;
  seed: number;
  /** what it wears as the lobby last told it (gear.ts `encode`: to see when it changes) */
  sent?: string;
  /** where the lantern is: the left hand, the hook */
  hand: "hand" | "hook" | null;
  /** 0 in the hand .. 1 on the hook, eased: the lantern glides between them */
  hooked: number;
  /** the left lantern's grip, where it sits in the hand (its bone's rest, under the hand) */
  gripRest: THREE.Vector3;
  /** each lantern's rest orientation relative to the figure */
  lanternRest: Record<string, THREE.Quaternion>;
  light: THREE.PointLight;
  u: ReturnType<typeof uniforms>;
  tag: HTMLElement;
  last: THREE.Vector3;
  speed: number;
  deep: number;
  phase: number;
  idleT: number;
  /** the lantern's swing (radians about the figure's x and z) and how fast */
  swing: THREE.Vector4;
  grip: THREE.Vector3;
  gripVel: THREE.Vector3;
  breathT: number;
  /** where it was last frame, its heading, which way it's going (eased), its lean into turns */
  prevX: number;
  prevZ: number;
  prevYaw: number;
  dirX: number;
  dirY: number;
  lean: number;
  /** each clip's weight, eased (crossfades) */
  w: Record<string, number>;
  /**
   * the turn clip's place, the turn's rate (eased), the jump clip's place (-1 not jumping) and the
   * last place it reached (held while it fades out, so the fade never shows the clip's start)
   */
  turnT: number;
  turnRate: number;
  jumpT: number;
  jumpAt: number;
  wasAir: boolean;
  /** the skirt's panels and the hat's flaps: each angle out from where it hangs, and how fast */
  skirt: Float32Array;
  flaps: Float32Array;
  /** the hips' velocity in the figure's frame last frame (x, z), for the cloth's swing */
  hipVel: THREE.Vector2;
  /** leaning into the wind, radians (eased: a gust tips it, it catches itself) */
  brace: number;
  braceVel: number;
};

function uniforms() {
  return {
    /** the cloth's dyes */
    dye: {
      jacket: uniform(new THREE.Color()),
      trousers: uniform(new THREE.Color()),
      fur: uniform(new THREE.Color()),
      canvas: uniform(new THREE.Color()),
      scarf: uniform(new THREE.Color()),
    },
    lit: uniform(0),
    /** snow built up on what faces the sky, 0..1 */
    snow: uniform(0.3),
    /** snow caked on the legs, 0..1 */
    caked: uniform(0),
    frost: uniform(0),
    /** the air on the figure, in its own space, m/s */
    air: uniform(new THREE.Vector3()),
    /**
     * where the snow was driven from while it fell, in the figure's own space (length 0..1): the side
     * it's plastered on, which stays put when the figure turns
     */
    plaster: uniform(new THREE.Vector3()),
  };
}

const MAT = (name: string) =>
  [
    "jacket",
    "trousers",
    "fur",
    "canvas",
    "leather",
    "wool",
    "iron",
    "wood",
    "glass",
    "rubber",
    "brass",
    "lens",
    "stripe",
    "rope",
    "scarf",
    "skin",
    "eye",
    "felt",
    "suede",
    "paint",
  ].indexOf(name);

function material(u: ReturnType<typeof uniforms>, detail: THREE.Texture, mood: MoodState) {
  // physical, for cloth's sheen: the soft bright rim fibres give a coat at a grazing angle
  const m = new THREE.MeshPhysicalNodeMaterial();
  const sway = attribute("sway", "float"),
    kind = attribute("mat", "float"),
    ao = attribute("ao", "float");
  const id = kind.mul(31).round();
  const is = (name: string) => float(1).sub(id.sub(MAT(name)).abs().min(1));
  // the wind and the walk stir what's loose (after skinning, in the figure's own space)
  m.positionNode = Fn(() => {
    const p = positionLocal.toVar();
    const flutter = sin(time.mul(7.3).add(p.y.mul(9)).add(p.x.mul(5)))
      .mul(0.25)
      .add(1);
    p.addAssign(u.air.mul(sway.mul(sway).mul(0.012)).mul(flutter));
    return p;
  })();

  // fabric and wear, laid on the bind pose (so they stay on the cloth as it moves): three projections
  // of the shared noise, blended by the normal
  const P = positionGeometry,
    N = normalViewGeometry;
  const tri = (s: number, c: "x" | "y" | "z" | "w") => {
    const w = vec3(attribute("normal", "vec3").abs().pow(vec3(4)));
    const ws = w.x.add(w.y).add(w.z);
    return texture(detail, P.yz.mul(s))
      [c].mul(w.x)
      .add(texture(detail, P.xz.mul(s).add(0.3))[c].mul(w.y))
      .add(texture(detail, P.xy.mul(s).add(0.6))[c].mul(w.z))
      .div(ws);
  };
  const weave = tri(38, "y"),
    grain = tri(9, "x"),
    blotch = tri(2.2, "x");
  const cloth = is("jacket")
    .add(is("trousers"))
    .add(is("canvas"))
    .add(is("wool"))
    .add(is("scarf"))
    .add(is("felt"))
    .add(is("stripe"));
  const dyed = u.dye.jacket
    .mul(is("jacket"))
    .add(u.dye.trousers.mul(is("trousers")))
    .add(u.dye.fur.mul(is("fur")))
    .add(u.dye.canvas.mul(is("canvas")))
    // felt: grey-white, a little warm; the hide tanned pale; the helmet's olive paint
    .add(vec3(0.24, 0.22, 0.2).mul(is("felt")))
    .add(vec3(0.21, 0.12, 0.06).mul(is("suede")))
    .add(vec3(0.05, 0.06, 0.035).mul(is("paint")))
    .add(vec3(0.045, 0.028, 0.018).mul(is("leather")))
    .add(vec3(0.06, 0.058, 0.055).mul(is("wool")))
    .add(vec3(0.07, 0.07, 0.072).mul(is("iron")))
    .add(vec3(0.14, 0.065, 0.028).mul(is("wood")))
    .add(vec3(0.4, 0.3, 0.2).mul(is("glass")))
    .add(vec3(0.03, 0.035, 0.03).mul(is("rubber")))
    .add(vec3(0.4, 0.28, 0.08).mul(is("brass")))
    .add(vec3(0.02, 0.025, 0.03).mul(is("lens")))
    .add(
      mix(vec3(0.6, 0.6, 0.62), vec3(0.02, 0.03, 0.09), smoothstep(0.45, 0.55, P.y.mul(55).fract())).mul(
        is("stripe"),
      ),
    )
    .add(vec3(0.16, 0.13, 0.08).mul(is("rope")))
    .add(u.dye.scarf.mul(is("scarf")))
    .add(vec3(0.32, 0.2, 0.15).mul(is("skin")))
    .add(vec3(0.015, 0.012, 0.01).mul(is("eye")));
  // cloth: the weave, worn paler in patches, dirtier low down where it's been through the snow and
  // the mud; leather: scuffed paler on its edges (where the grain is high). (Built as one expression:
  // an assign outside a Fn() is dropped.)
  const woven = dyed.mul(mix(float(1), weave.mul(0.35).add(0.82).mul(blotch.mul(0.3).add(0.85)), cloth));
  const low = smoothstep(0.75, 0.15, P.y).mul(blotch.add(0.4).min(1));
  const dirty = mix(woven, woven.mul(vec3(0.62, 0.56, 0.5)), low.mul(cloth.add(is("leather"))).mul(0.6));
  const scuffed = mix(dirty, dirty.mul(1.6), smoothstep(0.62, 0.8, grain).mul(is("leather")).mul(0.5));

  // the weather: snow on what faces up, in drifting patches that grow as it builds; caked on the
  // legs after deep snow; frost greying the fur and the wool
  const up = normalWorldGeometry.y;
  const patch = tri(4.5, "x").add(weave.mul(0.15));
  // (on top above the knees: the feet kick it off, and a white toe reads as a bare foot)
  const onTop = smoothstep(0.15, 0.7, up.add(patch.sub(0.5).mul(0.7)))
    .mul(smoothstep(float(1).sub(u.snow), float(1.25).sub(u.snow), patch.add(up.mul(0.3))))
    .mul(smoothstep(0.45, 0.65, P.y))
    .toVar();
  // caked on the legs to the depth they went in: an even crust with a ragged top edge, thinner
  // on the leather that sheds it
  const crust = u.caked.mul(0.45).add(0.08).add(patch.sub(0.5).mul(0.12));
  const legs = smoothstep(crust, crust.sub(0.06), P.y)
    .mul(smoothstep(0.2, 0.5, patch.add(grain.mul(0.2)).add(0.15)))
    .mul(u.caked.min(1).mul(float(1).sub(is("leather").mul(0.5))));
  // driven onto the side that faced the wind while it fell: a coat with a ragged edge, thinning
  // round the sides; it builds there sooner than on top (a blizzard whitens your back first)
  const nb = attribute("normal", "vec3");
  const driven = smoothstep(
    0.35,
    0.6,
    nb.xz
      .dot(u.plaster.xz)
      .mul(smoothstep(-0.5, 0, nb.y))
      .mul(u.snow.mul(3).min(1))
      .add(patch.sub(0.5).mul(0.3))
      .add(grain.sub(0.5).mul(0.15)),
  ).mul(smoothstep(0.35, 0.55, P.y));
  const exposed = float(1).sub(is("glass")).sub(is("lens")).sub(is("eye")).sub(is("skin"));
  const snowK = onTop.max(legs).max(driven).mul(exposed).mul(mood.u.open.mul(0.7).add(0.3)).toVar();
  const fuzzy = is("fur").add(is("wool")).add(is("scarf"));
  const base = mix(scuffed, vec3(0.5, 0.53, 0.58), u.frost.mul(0.35).mul(fuzzy).mul(patch)).toVar();
  m.colorNode = mix(base, mood.SNOW.mul(grain.mul(0.12).add(0.92)), snowK);

  const rough = float(0.92)
    .sub(is("leather").mul(0.3))
    .sub(is("iron").mul(0.5))
    .sub(is("brass").mul(0.55))
    .sub(is("rubber").mul(0.35))
    .sub(is("glass").mul(0.8))
    .sub(is("lens").mul(0.84))
    .sub(is("eye").mul(0.75))
    .sub(is("wood").mul(0.3));
  m.roughnessNode = mix(rough, float(0.65), snowK);
  m.metalnessNode = is("iron").mul(0.55).add(is("brass").mul(0.8)).mul(float(1).sub(snowK));
  // fibre: cloth, fur and wool catch a soft rim of light; snow on them a brighter one
  const fibre = cloth.add(is("fur")).min(1);
  m.sheenNode = mix(base.mul(1.6).add(0.06), vec3(0.4, 0.42, 0.45), snowK).mul(fibre.max(snowK));
  m.sheenRoughnessNode = mix(float(0.55), float(0.35), is("fur"));
  // relief: the weave on cloth, the grain on leather, clumps in the snow
  const h = weave
    .mul(0.0012)
    .mul(cloth)
    .add(grain.mul(0.0015).mul(is("leather")))
    .add(patch.mul(0.004).mul(snowK))
    .add(tri(16, "z").mul(0.0025).mul(is("fur")));
  m.normalNode = bump(N as Node3, h as Node1);
  m.aoNode = ao.mul(0.85).add(0.15);
  // the lantern's globe glows when it's lit
  m.emissiveNode = vec3(1.0, 0.6, 0.28).mul(is("glass")).mul(u.lit.mul(7));
  return m;
}

export function makeWanderers(
  camera: THREE.Camera,
  tags: HTMLElement,
  rig: Rig,
  detail: THREE.Texture,
  mood: MoodState,
  wind: Wind,
  puffs: Puffs,
) {
  const group = new THREE.Group();
  const figures = new Map<string, Figure>();
  const o = new Float32Array(5),
    v = new THREE.Vector3(),
    q = new THREE.Quaternion(),
    q2 = new THREE.Quaternion(),
    qRoot = new THREE.Quaternion(),
    e = new THREE.Euler(),
    axis = new THREE.Vector3(),
    fwd = new THREE.Vector3(),
    head = new THREE.Vector3(),
    s = {
      x: 0,
      y: 0,
      z: 0,
      yaw: 0,
      speed: 0,
      deep: 0,
      lit: false,
      cold: 0,
      pitch: 0,
      spent: 0,
      cover: 0,
      lee: 0,
    } as Doing,
    sheltered = new Float32Array(2);
  const clipNames = [
    "idle",
    "cold",
    "walk",
    "run",
    "trudge",
    "back",
    "left",
    "right",
    "run_left",
    "run_right",
    "turn_left",
    "turn_right",
    "jump",
  ] as const;

  function figure(id: string, seed: number, worn: Loadout["worn"]): Figure {
    const u = uniforms();
    const mat = material(u, detail, mood);
    const inner = cloneRig(rig.scene);
    // the file faces +z; the game's figures face -z at no yaw
    inner.rotation.y = Math.PI;
    const bones: Record<string, THREE.Bone> = {};
    const meshes: THREE.SkinnedMesh[] = [];
    inner.traverse((n) => {
      const sk = n as THREE.SkinnedMesh;
      if ((n as THREE.Bone).isBone) bones[n.name] = n as THREE.Bone;
      if (!sk.isMesh) return;
      sk.material = mat;
      sk.castShadow = sk.receiveShadow = true;
      sk.frustumCulled = false;
      meshes.push(sk);
    });
    const root = new THREE.Group();
    root.add(inner);
    const light = new THREE.PointLight(0xffb066, 0, 14, 1.6);
    root.add(light);
    group.add(root);
    const mixer = new THREE.AnimationMixer(inner);
    const acts: Record<string, THREE.AnimationAction> = {};
    for (const name of clipNames) {
      const clip = rig.clips.find((c) => c.name === name);
      if (!clip) continue;
      const a = mixer.clipAction(clip);
      a.setEffectiveWeight(0);
      a.play();
      acts[name] = a;
    }
    // each lantern's rest, relative to the figure (before any clip moves the hand)
    root.updateMatrixWorld(true);
    const lanternRest: Record<string, THREE.Quaternion> = {};
    for (const name of ["lantern", "lantern_l"]) {
      if (!bones[name]) continue;
      lanternRest[name] = bones[name].getWorldQuaternion(new THREE.Quaternion());
      root.getWorldQuaternion(q);
      lanternRest[name].premultiply(q.invert());
    }
    const tag = document.createElement("span");
    tag.className =
      "pointer-events-none fixed top-0 left-0 whitespace-nowrap font-display text-frost text-sm tracking-wide [text-shadow:0_1px_6px_#000]";
    tags.append(tag);
    const f: Figure = {
      root,
      inner,
      mixer,
      acts,
      bones,
      meshes,
      hat: meshes.find((m) => m.name === "hat_ushanka"),
      ties: meshes.find((m) => m.name === "hat_ushanka_ties"),
      seed,
      hand: null,
      hooked: 1,
      gripRest: bones.lantern_l?.position.clone() ?? new THREE.Vector3(),
      lanternRest,
      light,
      u,
      tag,
      last: new THREE.Vector3(Number.NaN, 0, 0),
      speed: 0,
      deep: 0,
      phase: 0,
      idleT: Math.random() * 6,
      swing: new THREE.Vector4(),
      grip: new THREE.Vector3(Number.NaN, 0, 0),
      gripVel: new THREE.Vector3(),
      breathT: Math.random() * 2,
      prevX: 0,
      prevZ: 0,
      prevYaw: 0,
      dirX: 0,
      dirY: 1,
      lean: 0,
      w: { idle: 1 },
      turnT: 0,
      turnRate: 0,
      jumpT: -1,
      jumpAt: TAKEOFF,
      wasAir: false,
      skirt: new Float32Array(8),
      flaps: new Float32Array(6),
      hipVel: new THREE.Vector2(),
      brace: 0,
      braceVel: 0,
    };
    figures.set(id, f);
    dress(f, worn);
    f.hooked = f.hand === "hand" ? 0 : 1;
    return f;
  }

  /** Dresses `f` in `worn`: the meshes it shows, the cloth's dyes, which hand the lantern's in. */
  function dress(f: Figure, worn: Loadout["worn"]) {
    const show = meshes(worn);
    for (const m of f.meshes) m.visible = show.has(m.name);
    dyes(f.seed, worn, f.u.dye);
    f.hand = lanternIn(worn);
  }

  const Z = new THREE.Vector3(0, 0, 1),
    qInner = new THREE.Quaternion(),
    thigh = new THREE.Vector3();
  /** How far a thigh swings ahead (radians) and out to its side, in the figure's frame. */
  function swingOf(bone: THREE.Bone | undefined, side: number) {
    if (!bone) return 0;
    bone.getWorldQuaternion(q);
    thigh.set(0, 1, 0).applyQuaternion(q).applyQuaternion(qInner);
    return side ? Math.atan2(thigh.x * side, -thigh.y) : Math.atan2(thigh.z, -thigh.y);
  }

  /**
   * The coat's skirt and the hat's flaps: springs about their own hinges, pushed out by the thighs,
   * swung by the hips' starts and stops, lifted on the lee side by the wind and pressed flat on the
   * windward; the flaps tied up in the warm and down when the cold bites (or the snow blows).
   */
  function cloth(
    f: Figure,
    d: Doing,
    dt: number,
    ws: number,
    wdx: number,
    wdz: number,
    fall: number,
    open: number,
  ) {
    const b = f.bones;
    if (!b.skirt_f || dt <= 0) return;
    f.inner.getWorldQuaternion(qInner).invert();
    // the air and the hips' acceleration in the figure's frame (x his left, z ahead)
    const ang = d.yaw + Math.PI;
    const ax = (wdx * Math.cos(ang) - wdz * Math.sin(ang)) * ws,
      az = (wdx * Math.sin(ang) + wdz * Math.cos(ang)) * ws;
    const vx = -f.dirX * f.speed,
      vz = f.dirY * f.speed;
    const accX = (vx - f.hipVel.x) / dt,
      accZ = (vz - f.hipVel.y) / dt;
    f.hipVel.set(vx, vz);
    const flutter = Math.sin(f.idleT * 9.7) * 0.5 + Math.sin(f.idleT * 6.1 + 1.3) * 0.5;
    const ahead = Math.max(swingOf(b.LeftUpLeg, 0), swingOf(b.RightUpLeg, 0));
    const behind = Math.max(-swingOf(b.LeftUpLeg, 0), -swingOf(b.RightUpLeg, 0));
    const outL = swingOf(b.LeftUpLeg, 1),
      outR = swingOf(b.RightUpLeg, -1);
    for (let i = 0; i < SKIRT.length; i++) {
      const [name, ox, oz] = SKIRT[i];
      const bone = b[name];
      if (!bone) continue;
      const air = ox * ax + oz * az;
      // the thigh under it pushes it out; the wind lifts the lee side, presses the windward
      const legs = oz > 0 ? ahead * 0.9 : oz < 0 ? behind * 0.75 : Math.max(0, ox > 0 ? outL : outR) * 0.8;
      const target =
        legs +
        0.011 * Math.max(0, air) +
        0.004 * Math.min(0, air) +
        flutter * 0.004 * ws * (air > 0 ? 1 : 0.3);
      const k = i * 2;
      f.skirt[k + 1] +=
        ((target - f.skirt[k]) * 110 - f.skirt[k + 1] * 10 - (ox * accX + oz * accZ) * 0.06) * dt;
      f.skirt[k] = THREE.MathUtils.clamp(f.skirt[k] + f.skirt[k + 1] * dt, -0.12, 1.1);
      q.setFromAxisAngle(Z, -f.skirt[k]);
      bone.quaternion.multiply(q);
    }
    // the flaps: down when it's cold enough to bite or the snow blows, tied up otherwise
    const want = THREE.MathUtils.smoothstep(Math.max(d.cold * 1.5, fall * open), 0.35, 0.6);
    for (let i = 0; i < FLAPS.length; i++) {
      const [name, ox, oz, sign] = FLAPS[i];
      const bone = b[name];
      if (!bone) continue;
      const air = ox * ax + oz * az;
      const target = TIED * (1 - want) + 0.02 * Math.max(0, air) + flutter * 0.006 * ws;
      const k = i * 2;
      f.flaps[k + 1] +=
        ((target - f.flaps[k]) * 45 - f.flaps[k + 1] * 5 - (ox * accX + oz * accZ) * 0.08) * dt;
      f.flaps[k] = THREE.MathUtils.clamp(f.flaps[k] + f.flaps[k + 1] * dt, -0.1, TIED + 0.2);
      q.setFromAxisAngle(Z, sign * f.flaps[k]);
      bone.quaternion.multiply(q);
    }
    // the ties hang only from flaps that are down
    if (f.ties) f.ties.visible = !!f.hat?.visible && f.flaps[0] < 1;
  }

  /** Turns `bone` by `turn` (a world-space rotation) about its own place. */
  function turnWorld(bone: THREE.Bone, turn: THREE.Quaternion) {
    bone.getWorldQuaternion(q2);
    q2.premultiply(turn);
    (bone.parent as THREE.Object3D).getWorldQuaternion(q);
    bone.quaternion.copy(q.invert().multiply(q2));
    bone.updateMatrixWorld(true);
  }

  function drive(f: Figure, d: Doing, dt: number, self: boolean) {
    // someone else's moves are measured from their poses, less what the wind dragged them this frame
    // (as player.ts drags yours: it slides the feet, it isn't walked)
    let mx = 0,
      mz = 0;
    if (d.speed === undefined) {
      const g = wind.u.speed.value * wind.at(d.x, d.z) * mood.u.open.value * (1 - 0.8 * d.lee);
      const drag = Math.max(0, g - 6) ** 2 * 0.006 * (1 - 0.7 * d.deep) * dt;
      mx = wind.u.dir.value.x * drag;
      mz = wind.u.dir.value.y * drag;
    }
    // speed along the ground, measured, eased
    let sp = d.speed ?? 0;
    if (d.speed === undefined)
      sp = Number.isNaN(f.last.x)
        ? 0
        : Math.hypot(d.x - f.last.x - mx, d.z - f.last.z - mz) / Math.max(dt, 1e-3);
    f.last.set(d.x, d.y, d.z);
    f.speed += (Math.min(sp, 8) - f.speed) * Math.min(1, dt * 8);
    f.deep += (d.deep - f.deep) * Math.min(1, dt * 3);
    const speed = f.speed;
    f.root.position.set(d.x, d.y, d.z);
    f.root.rotation.y = d.yaw;

    // which way he's going in his own frame (x right, y ahead), eased: told for you, worked out from
    // the poses for the others
    let side = d.side,
      ahead = d.ahead;
    if (side === undefined || ahead === undefined) {
      const vx = d.x - f.prevX - mx,
        vz = d.z - f.prevZ - mz;
      side = vx * Math.cos(d.yaw) - vz * Math.sin(d.yaw);
      ahead = -vx * Math.sin(d.yaw) - vz * Math.cos(d.yaw);
    }
    f.prevX = d.x;
    f.prevZ = d.z;
    const len = Math.hypot(side, ahead);
    if (len > 1e-4) {
      const k = Math.min(1, dt * 10);
      f.dirX += (side / len - f.dirX) * k;
      f.dirY += (ahead / len - f.dirY) * k;
    }
    const fw = Math.max(0, f.dirY),
      bk = Math.max(0, -f.dirY),
      rt = Math.max(0, f.dirX),
      lt = Math.max(0, -f.dirX),
      sum = Math.max(1e-3, fw + bk + rt + lt);
    // --- the clips' weights: idle or cold standing; moving, a blend of the ways he goes (ahead: walk,
    // trudge or run)
    const move = THREE.MathUtils.smoothstep(speed, 0.15, 0.5);
    const run = THREE.MathUtils.smoothstep(speed, 2.4, 3.8);
    const trudge = THREE.MathUtils.smoothstep(f.deep, 0.15, 0.45) * (1 - run);
    const cold = THREE.MathUtils.smoothstep(d.cold, 0.55, 0.9);
    // turning: how fast, and stepping round on the spot when standing (the feet step through the turn
    // clip a quarter turn a loop)
    const dYaw = Math.atan2(Math.sin(d.yaw - f.prevYaw), Math.cos(d.yaw - f.prevYaw));
    const turnRate = dYaw / Math.max(dt, 1e-3);
    f.prevYaw = d.yaw;
    f.turnT = (f.turnT + Math.abs(dYaw) / (Math.PI / 2)) % 1;
    f.turnRate += (turnRate - f.turnRate) * Math.min(1, dt * 8);
    const turning = (1 - move) * THREE.MathUtils.smoothstep(Math.abs(f.turnRate), 0.6, 1.6);
    // in the air: the jump, from where he leaves the ground, its airborne pose held for as long as the
    // fall lasts; landed, it gives way at once if he moves on (else the clip's legs slide over the
    // ground under a walking body), or plays its landing out standing
    if (d.air && !f.wasAir) f.jumpT = TAKEOFF;
    f.wasAir = !!d.air;
    if (f.jumpT >= 0) {
      f.jumpT += dt / (f.acts.jump?.getClip().duration ?? 2);
      if (d.air) f.jumpT = Math.min(f.jumpT, AIRBORNE);
      else if (move > 0.2 || f.jumpT >= LANDED) f.jumpT = -1;
      if (f.jumpT >= 0) f.jumpAt = f.jumpT;
    }
    const air = f.jumpT >= 0 ? 1 : 0;
    const m = (move / sum) * (1 - air);
    const still = (1 - move) * (1 - turning) * (1 - air);
    const want: Record<(typeof clipNames)[number], number> = {
      idle: still * (1 - cold),
      cold: still * cold,
      walk: m * fw * (1 - run) * (1 - trudge),
      trudge: m * fw * trudge,
      run: m * fw * run,
      back: m * bk,
      left: m * lt * (1 - run),
      right: m * rt * (1 - run),
      run_left: m * lt * run,
      run_right: m * rt * run,
      turn_left: (1 - air) * turning * (f.turnRate > 0 ? 1 : 0),
      turn_right: (1 - air) * turning * (f.turnRate > 0 ? 0 : 1),
      jump: air,
    };
    // crossfaded: each weight eases toward what it should be (a fifth of a second), and they're kept
    // summing to one so the bind pose never shows through a change of gait. The jump comes in fast
    // (the body leaves the ground at once) and goes out slower, the landing folding into the stride
    let total = 0;
    for (const name of clipNames) {
      const cur = f.w[name] ?? 0;
      const rate = name === "jump" ? (want[name] > cur ? 18 : 6) : 10;
      f.w[name] = cur + (want[name] - cur) * Math.min(1, dt * rate);
      total += f.w[name];
    }
    // the gait's phase is the ground covered over the blended cycle's length (every gait starts as
    // the left foot lands, so they blend foot for foot; standing still, the phase waits)
    if (move > 1e-3) {
      let cycle = 0,
        gw = 0;
      for (const k of GAITS) {
        cycle += CYCLE[k] * f.w[k];
        gw += f.w[k];
      }
      if (gw > 1e-3) f.phase = (f.phase + (speed * dt) / Math.max(0.4, cycle / gw)) % 1;
    }
    // leaning into a turn, the more the faster he goes
    f.lean += (THREE.MathUtils.clamp(f.turnRate * speed * 0.035, -0.14, 0.14) - f.lean) * Math.min(1, dt * 6);
    f.inner.rotation.z = f.lean;
    f.idleT += dt;
    for (const name of clipNames) {
      const a = f.acts[name];
      if (!a) continue;
      a.setEffectiveWeight(f.w[name] / Math.max(total, 1e-3));
      const len = a.getClip().duration;
      a.time =
        name === "idle" || name === "cold"
          ? f.idleT % len
          : name === "turn_left" || name === "turn_right"
            ? f.turnT * len
            : name === "jump"
              ? f.jumpAt * len
              : f.phase * len;
    }
    f.mixer.update(0);
    f.root.updateMatrixWorld(true);

    // --- on top of the clips
    const b = f.bones;
    f.root.getWorldQuaternion(qRoot);
    // the air on the body: the wind (less in a wall's lee, none under rock), its gusts
    const open = mood.u.open.value,
      fall = mood.u.snowfall.value;
    const ws = wind.u.speed.value * wind.at(d.x, d.z) * open * (1 - 0.7 * d.lee);
    const wdx = wind.u.dir.value.x,
      wdz = wind.u.dir.value.y;
    // leaning into it: past a fresh breeze the body tips upwind about the hips, the harder it
    // blows the more; a gust tips it before it catches itself (a spring, a little under-damped)
    const leanTo = Math.min(0.24, Math.max(0, ws - 3.5) ** 1.4 * 0.011);
    f.braceVel += ((leanTo - f.brace) * 26 - f.braceVel * 6.5) * dt;
    f.brace += f.braceVel * dt;
    if (b.LowerBack && Math.abs(f.brace) > 1e-3) {
      // (about the axis across the wind: the top goes upwind)
      axis.set(-wdz, 0, wdx);
      q.setFromAxisAngle(axis, f.brace * 0.6);
      turnWorld(b.LowerBack, q);
      if (b.Spine1) {
        q.setFromAxisAngle(axis, f.brace * 0.4);
        turnWorld(b.Spine1, q);
      }
    }
    // the head follows where the eyes look (half of it; the neck does the rest), and ducks into a
    // headwind
    const facing = -Math.sin(d.yaw) * wdx - Math.cos(d.yaw) * wdz;
    const duck = Math.max(0, -facing) * Math.min(1, Math.max(0, ws - 4) / 6) * 0.3;
    if (b.Head && (self || duck > 1e-3)) {
      axis.set(1, 0, 0).applyQuaternion(qRoot);
      q.setFromAxisAngle(axis, (self ? d.pitch * 0.45 : 0) - duck);
      turnWorld(b.Head, q);
    }
    // freezing: a fine shiver through the chest, the shoulders and the head
    if (d.cold > 0.4 && b.Spine1) {
      const k = (d.cold - 0.4) * 0.06;
      const t = f.idleT * 31;
      e.set(Math.sin(t) * k, Math.sin(t * 1.3 + 1) * k * 0.6, Math.sin(t * 0.7 + 2) * k);
      q.setFromEuler(e);
      turnWorld(b.Spine1, q);
    }
    // the lantern: hangs straight from the grip whatever the hand does, swinging as the hand moves
    // and as the wind pushes it (a damped pendulum about the figure's x and z). On the belt's hook it
    // hangs at the left hip instead, the thigh knocking it on with each stride, and settles when you
    // stop; taken off or hung back, it glides between hip and hand
    const lb = f.hand ? b.lantern_l : undefined;
    if (lb) {
      f.hooked += ((f.hand === "hook" ? 1 : 0) - f.hooked) * Math.min(1, dt * 7);
      const k = f.hooked * f.hooked * (3 - 2 * f.hooked);
      let knock = 0;
      lb.position.copy(f.gripRest);
      if (k > 1e-3 && b.Hips) {
        const hand = lb.parent as THREE.Object3D;
        hand.localToWorld(v.copy(f.gripRest));
        f.inner.getWorldQuaternion(q);
        b.Hips.getWorldPosition(head).add(fwd.copy(HOOK).applyQuaternion(q));
        hand.worldToLocal(lb.position.copy(v.lerp(head, k)));
        qInner.copy(q).invert();
        knock = swingOf(b.LeftUpLeg, 0) * 0.6 * k;
      }
      lb.getWorldPosition(v);
      if (!Number.isNaN(f.grip.x) && dt > 0) {
        fwd.copy(v).sub(f.grip).divideScalar(dt);
        const ax = (fwd.x - f.gripVel.x) / dt,
          az = (fwd.z - f.gripVel.z) / dt;
        f.gripVel.copy(fwd);
        // the hand's acceleration and the wind, in the figure's frame
        const c = Math.cos(d.yaw),
          sn = Math.sin(d.yaw);
        const lx = ax * c - az * sn,
          lz = ax * sn + az * c;
        const wx = wdx * ws,
          wz = wdz * ws;
        const fx = wx * c - wz * sn,
          fz = wx * sn + wz * c;
        const sw = f.swing;
        // (x: swinging forward and back, z: side to side; on the hook the coat drags on it, and the
        // leg keeps it from swinging far)
        const drag = 3.2 + 2.5 * k,
          far = 0.7 - 0.35 * k;
        sw.z += ((knock - sw.x) * 26 - sw.z * drag + lz * 0.9 - fz * 0.05) * dt;
        sw.w += (-sw.y * 26 - sw.w * drag - lx * 0.9 + fx * 0.05) * dt;
        sw.x = THREE.MathUtils.clamp(sw.x + sw.z * dt, -far, far);
        sw.y = THREE.MathUtils.clamp(sw.y + sw.w * dt, -far, far);
      }
      f.grip.copy(v);
      e.set(f.swing.x, 0, f.swing.y);
      q.setFromEuler(e);
      q2.copy(qRoot).multiply(q).multiply(f.lanternRest[lb.name]);
      (lb.parent as THREE.Object3D).getWorldQuaternion(q);
      lb.quaternion.copy(q.invert().multiply(q2));
      lb.updateMatrixWorld(true);
      // its light, in the globe
      head.set(0, -0.16, 0);
      lb.localToWorld(head);
      f.root.worldToLocal(head);
      f.light.position.copy(head);
    }
    cloth(f, d, dt, ws, wdx, wdz, fall, open);
    // (on the hook a small light round the legs; in the hand the way ahead)
    const lit = d.lit && !!lb;
    f.light.intensity += ((lit ? 9 - 5 * f.hooked : 0) - f.light.intensity) * 0.15;
    f.light.distance = 14 - 6 * f.hooked;
    f.u.lit.value += ((lit ? 1 : 0) - f.u.lit.value) * 0.15;

    // --- the weather on them
    const u = f.u;
    u.snow.value = d.snow === undefined ? settle(u.snow.value, dt, fall, open, d.cover, lit) : d.snow;
    u.caked.value = THREE.MathUtils.clamp(u.caked.value + dt * (f.deep * speed * 0.05 - 0.004), 0, 1);
    u.frost.value += ((self ? d.cold : fall * 0.4) - u.frost.value) * Math.min(1, dt * 0.2);
    // the air on them: the wind, and the walk's own draught, turned into the figure's space (the
    // file's +z is the figure's front: turned by yaw and the half turn)
    const wx = wdx * ws + Math.sin(d.yaw) * speed,
      wz = wdz * ws + Math.cos(d.yaw) * speed;
    // (world to figure: undo the root's yaw and the inner half turn)
    const ang = d.yaw + Math.PI;
    u.air.value.set(wx * Math.cos(ang) - wz * Math.sin(ang), 0, wx * Math.sin(ang) + wz * Math.cos(ang));
    // the side the snow is driven onto: upwind, in the figure's space, gathered over half a minute of
    // snowfall (so a turn doesn't move it; settle above sheds it under cover)
    const from = Math.min(1, ws / 6),
      fx = -wdx * from,
      fz = -wdz * from;
    const k = Math.min(1, dt * fall * open * 0.04);
    const pl = u.plaster.value;
    pl.x += (fx * Math.cos(ang) - fz * Math.sin(ang) - pl.x) * k;
    pl.z += (fx * Math.sin(ang) + fz * Math.cos(ang) - pl.z) * k;

    // --- breath, steaming from under the hat: quicker and harder out of breath
    f.breathT -= dt;
    if (f.breathT <= 0 && b.Head) {
      f.breathT = 2.9 - 1.6 * Math.max(d.spent, run * 0.6) + Math.random() * 0.6;
      head.set(0, 0.07, 0.11);
      b.Head.localToWorld(head);
      const fx = -Math.sin(d.yaw),
        fz = -Math.cos(d.yaw);
      puffs.breathe(head.x + fx * 0.08, head.y, head.z + fz * 0.08, fx, fz, d.spent);
    }
  }

  let selfT = performance.now();
  let mine: Loadout["worn"] | null = null;
  /** Dresses your own body in `worn` (when it changes: the inventory). */
  function wear(worn: Loadout["worn"]) {
    mine = worn;
    const f = figures.get("me");
    if (f) dress(f, worn);
  }
  /** Your own body, drawn only when the camera is behind it (third person); no name over it. */
  function self(seed: number, d: Doing, show: boolean) {
    let f = figures.get("me");
    if (!f) {
      f = figure("me", seed, mine ?? starting(seed).worn);
      f.tag.remove();
    }
    f.root.visible = show;
    const t = performance.now(),
      dt = Math.min(0.1, Math.max(0.001, (t - selfT) / 1000));
    selfT = t;
    drive(f, d, dt, true);
  }

  let lastT = performance.now();
  /**
   * `sunk`: how far the feet sink into the snow at (x, z), metres; `deep`: fresh snow there, 0..1;
   * `shelter`: what's overhead and upwind of a body at (x, y, z) (cover, lee into `out`).
   */
  function update(
    people: Map<string, Remote>,
    sunk: (x: number, z: number) => number,
    deep: (x: number, z: number) => number,
    shelter: (x: number, y: number, z: number, out: Float32Array) => void,
  ) {
    const t = performance.now(),
      dt = Math.min(0.1, Math.max(0.001, (t - lastT) / 1000));
    lastT = t;
    const now = t - 100;
    for (const [id, f] of figures)
      if (id !== "me" && !people.has(id)) {
        group.remove(f.root);
        f.tag.remove();
        f.mixer.stopAllAction();
        figures.delete(id);
      }
    for (const r of people.values()) {
      if (!poseAt(r, now, o)) continue;
      let f = figures.get(r.id);
      // what they wear, as they told it (or their seed's kit, from someone who doesn't say)
      if (!f || f.sent !== r.gear) {
        const worn = decode(r.gear) ?? starting(r.seed).worn;
        if (!f) f = figure(r.id, r.seed, worn);
        else dress(f, worn);
        f.sent = r.gear;
      }
      s.x = o[0];
      s.y = o[1] - sunk(o[0], o[2]);
      s.z = o[2];
      s.yaw = o[3];
      s.lit = o[4] > 0.5;
      s.speed = s.side = s.ahead = undefined;
      s.deep = deep(o[0], o[2]);
      s.cold = r.cold ?? 0;
      s.pitch = 0;
      s.spent = 0;
      shelter(s.x, s.y, s.z, sheltered);
      s.cover = sheltered[0];
      s.lee = sheltered[1];
      drive(f, s, dt, false);
      // the name, above the hat, while in front and within 160 m (fading over the last 40)
      v.set(o[0], o[1] + 2.15, o[2]).project(camera);
      const dd = Math.hypot(o[0] - camera.position.x, o[2] - camera.position.z);
      const show = v.z < 1 && dd < 160;
      const name = r.name || "Survivor";
      if (f.tag.textContent !== name) f.tag.textContent = name;
      f.tag.style.opacity = show ? String(Math.min(1, (160 - dd) / 40)) : "0";
      f.tag.style.transform = `translate(calc(${((v.x + 1) / 2) * innerWidth}px - 50%), ${((1 - v.y) / 2) * innerHeight}px)`;
    }
  }
  /** Each body drawn, as `body(x, y, z)` (feet), and each lit lantern, as `lamp(position, strength)`. */
  function each(
    body: (x: number, y: number, z: number) => void,
    lamp: (p: THREE.Vector3, k: number) => void,
  ) {
    for (const f of figures.values()) {
      if (!f.root.visible) continue;
      f.root.getWorldPosition(v);
      body(v.x, v.y, v.z);
      if (f.light.intensity > 0.05) {
        f.light.getWorldPosition(v);
        lamp(v, f.light.intensity / 9);
      }
    }
  }
  /**
   * Pictures of kit for the inventory (ui/inventory.tsx), keyed `kind.tone`: each piece alone in
   * its rest pose, drawn by the same material as on the body, lit like a studio still (a warm key
   * from the front-left, a cold rim behind), turned so its long side runs along its tile, `cell`
   * pixels to a cell. Drawn once each into a small target, read back and tone mapped here.
   */
  async function portraits(
    renderer: THREE.WebGPURenderer,
    want: { kind: string; tone: number }[],
    cell = 96,
  ) {
    const out: Record<string, string> = {};
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xdde6ee, 0x302a24, 1.6));
    const key = new THREE.DirectionalLight(0xfff0dc, 3.4);
    const rim = new THREE.DirectionalLight(0xa8c4dc, 2.6);
    scene.add(key, rim);
    const u = uniforms();
    // (clean: no snow on a picture)
    u.snow.value = -0.5;
    u.lit.value = 0.25;
    const mat = material(u, detail, mood);
    const inner = cloneRig(rig.scene);
    const parts = new Map<string, THREE.SkinnedMesh>();
    inner.traverse((n) => {
      const sk = n as THREE.SkinnedMesh;
      if (!sk.isMesh) return;
      sk.material = mat;
      sk.frustumCulled = false;
      sk.visible = false;
      parts.set(sk.name, sk);
    });
    scene.add(inner);
    inner.updateMatrixWorld(true);
    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 20);
    const target = new THREE.RenderTarget(cell, cell, { type: THREE.HalfFloatType });
    const prevTarget = renderer.getRenderTarget();
    const prevClear = renderer.getClearColor(new THREE.Color()),
      prevAlpha = renderer.getClearAlpha();
    const box = new THREE.Box3(),
      c = new THREE.Vector3(),
      p = new THREE.Vector3(),
      right = new THREE.Vector3(),
      up = new THREE.Vector3(),
      view = new THREE.Vector3();
    const flipped = !(renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend;
    try {
      for (const { kind, tone } of want) {
        const id = `${kind}.${tone}`;
        const k = KIND.get(kind),
          mesh = parts.get(kind);
        if (!k || !mesh || out[id]) continue;
        for (const m of parts.values()) m.visible = m === mesh;
        // its dye (the rest at the first tone)
        for (const dye of Object.keys(TONES) as Dye[])
          u.dye[dye].value.setHex(TONES[dye][k.dye === dye ? tone : 0]);
        // where it is (a pair of gloves: one of them, the other left out of the frame)
        const pos = mesh.geometry.attributes.position;
        const step = Math.max(1, Math.floor(pos.count / 2000));
        const pts: THREE.Vector3[] = [];
        for (let i = 0; i < pos.count; i += step) {
          mesh.getVertexPosition(i, p);
          if (k.slot === "hands" && p.x < 0) continue;
          pts.push(p.clone().applyMatrix4(mesh.matrixWorld));
        }
        box.setFromPoints(pts);
        box.getCenter(c);
        // packs and what's slung are seen from behind, the rest from the front, a little from the left
        // and above (the file's front is +z)
        const back = k.slot === "back" || k.slot === "slung";
        view.set(back ? -0.45 : 0.45, 0.35, back ? -1 : 1).normalize();
        cam.position.copy(c).addScaledVector(view, 5);
        cam.up.set(0, 1, 0);
        cam.lookAt(c);
        cam.updateMatrixWorld();
        right.setFromMatrixColumn(cam.matrixWorld, 0);
        up.setFromMatrixColumn(cam.matrixWorld, 1);
        // a long thing (the rifle, the axe, the scarf) turned so it runs along its tile: its long axis
        // on the screen from the vertices' spread
        if (Math.max(k.w, k.h) >= 2 * Math.min(k.w, k.h)) {
          let sxx = 0,
            syy = 0,
            sxy = 0;
          for (const q of pts) {
            const x = p.copy(q).sub(c).dot(right),
              y = p.dot(up);
            sxx += x * x;
            syy += y * y;
            sxy += x * y;
          }
          const roll = 0.5 * Math.atan2(2 * sxy, sxx - syy) - (k.h > k.w ? Math.PI / 2 : 0);
          cam.up.copy(up).applyAxisAngle(view, roll);
          cam.lookAt(c);
          cam.updateMatrixWorld();
          right.setFromMatrixColumn(cam.matrixWorld, 0);
          up.setFromMatrixColumn(cam.matrixWorld, 1);
        }
        let hx = 0,
          hy = 0;
        for (const q of pts) {
          p.copy(q).sub(c);
          hx = Math.max(hx, Math.abs(p.dot(right)));
          hy = Math.max(hy, Math.abs(p.dot(up)));
        }
        const s = Math.max(hx / k.w, hy / k.h) * 1.16;
        cam.left = -s * k.w;
        cam.right = s * k.w;
        cam.top = s * k.h;
        cam.bottom = -s * k.h;
        cam.updateProjectionMatrix();
        key.position.copy(c).addScaledVector(right, -2).addScaledVector(up, 2.5).addScaledVector(view, 3);
        key.target.position.copy(c);
        rim.position.copy(c).addScaledVector(right, 2.5).addScaledVector(up, 1).addScaledVector(view, -3);
        rim.target.position.copy(c);
        key.target.updateMatrixWorld();
        rim.target.updateMatrixWorld();
        const W = cell * k.w,
          H = cell * k.h;
        target.setSize(W, H);
        renderer.setRenderTarget(target);
        renderer.setClearColor(0x000000, 0);
        renderer.clear();
        // (compiled as it's drawn: a compileAsync here would race the game's own)
        renderer.render(scene, cam);
        const px = (await renderer.readRenderTargetPixelsAsync(target, 0, 0, W, H)) as Uint16Array;
        out[id] = picture(px, W, H, flipped);
      }
    } finally {
      renderer.setRenderTarget(prevTarget);
      renderer.setClearColor(prevClear, prevAlpha);
      target.dispose();
      mat.dispose();
    }
    return out;
  }

  /** Where on your own body `slot` dresses it (world, into `out`); false before it's drawn. */
  function anchor(slot: Slot, out: THREE.Vector3) {
    const f = figures.get("me");
    const [bone, up] = ANCHORS[slot];
    const b = f?.bones[bone] ?? f?.bones.Spine1;
    if (!b) return false;
    b.getWorldPosition(out);
    out.y += up;
    return true;
  }

  return { group, update, self, each, wear, portraits, anchor };
}

/** Half floats (linear light, premultiplied by nothing) to a PNG: ACES-fitted, sRGB. */
function picture(px: Uint16Array, W: number, H: number, flipped: boolean) {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  const img = ctx.createImageData(W, H);
  const tone = (x: number) => {
    const v = Math.max(0, x * 1.1);
    const a = (v * (2.51 * v + 0.03)) / (v * (2.43 * v + 0.59) + 0.14);
    const l = Math.min(1, Math.max(0, a));
    return Math.round(255 * (l <= 0.0031308 ? l * 12.92 : 1.055 * l ** (1 / 2.4) - 0.055));
  };
  // (a row of a GPU readback can be padded to 256 bytes)
  const stride = px.length / H / 4;
  for (let y = 0; y < H; y++) {
    const sy = flipped ? H - 1 - y : y;
    for (let x = 0; x < W; x++) {
      const i = (sy * stride + x) * 4,
        o = (y * W + x) * 4;
      img.data[o] = tone(THREE.DataUtils.fromHalfFloat(px[i]));
      img.data[o + 1] = tone(THREE.DataUtils.fromHalfFloat(px[i + 1]));
      img.data[o + 2] = tone(THREE.DataUtils.fromHalfFloat(px[i + 2]));
      img.data[o + 3] = Math.round(255 * Math.min(1, Math.max(0, THREE.DataUtils.fromHalfFloat(px[i + 3]))));
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL("image/png");
}
