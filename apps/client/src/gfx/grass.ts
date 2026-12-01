// Grass: clumps of curved blades around the camera, after abyssal-garden's kelp. Each blade is a
// strip that bends along a circular arc (curvature from its seed plus the wind), tapers to a tip,
// twists a little, and carries a normal that follows the arc and rounds across its width. Clumps sit
// on a grid that follows the camera in whole cells, so a blade keeps its spot in the world, and most
// cells stand empty: the field grows in tussocks. Every blade is rooted under the snow as deep as it
// lies (the depth the legs sink to), so the short grass is mostly buried and how much of the tall
// sedge stands out of it says how deep the going is ahead.
import { DRIFT, HALF, SIZE, WELL_CELL } from "@zimovye/world";
import {
  attribute,
  cameraPosition,
  cos,
  dot,
  Fn,
  float,
  floor,
  instanceIndex,
  int,
  ivec2,
  max,
  mix,
  normalize,
  positionWorld,
  pow,
  select,
  sin,
  smoothstep,
  texture,
  textureLoad,
  time,
  transformNormalToView,
  uniform,
  varying,
  vec2,
  vec3,
} from "three/tsl";
import * as THREE from "three/webgpu";
import type { MoodState } from "./mood";
import { rand } from "./rand";
import { fieldTint } from "./terrain";
import type { GroundTex } from "./textures";
import type { Trails } from "./trails";

const ROWS = 5;
/** The snow's own depth in metres (as deep as a trench goes at depth 1: trails.ts). */
const DEEP = 0.42;
/** the clump lattice's turn off the world axes */
const TC = Math.cos(0.5),
  TS = Math.sin(0.5);

/** One clump: `BLADES` strips of ROWS rows. Attributes: blade index, row (0 root .. 1 tip), side (-1, 1). */
function clump(BLADES: number) {
  const blade: number[] = [],
    row: number[] = [],
    side: number[] = [],
    idx: number[] = [];
  for (let b = 0; b < BLADES; b++) {
    const base = blade.length;
    for (let r = 0; r < ROWS; r++) {
      // rows bunch toward the root, where the arc turns least
      const v = Math.sin((r / (ROWS - 1)) * Math.PI * 0.5);
      for (const s of [-1, 1]) {
        blade.push(b);
        row.push(v);
        side.push(s);
      }
    }
    for (let r = 0; r < ROWS - 1; r++) {
      const a = base + r * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  const n = blade.length;
  g.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute(
    "normal",
    new THREE.Float32BufferAttribute(
      new Float32Array(n * 3).map((_, i) => (i % 3 === 1 ? 1 : 0)),
      3,
    ),
  );
  g.setAttribute("blade", new THREE.Float32BufferAttribute(blade, 1));
  g.setAttribute("row", new THREE.Float32BufferAttribute(row, 1));
  g.setAttribute("side", new THREE.Float32BufferAttribute(side, 1));
  g.setIndex(idx);
  return g;
}

export function makeGrass(
  tex: GroundTex,
  detail: THREE.Texture,
  mood: MoodState,
  /** the grass setting (video.ts), 1..3: how far it reaches and how thick it stands */
  quality: number,
  trails: Trails,
) {
  const step = [0, 0.34, 0.27, 0.25][quality],
    reach = [0, 128, 220, 290][quality] * step * 0.5;
  // The lattice covers only what the camera can see: a square 1.6 reaches across, its centre half a
  // reach ahead, holds the view's wedge out to `reach` (up to a 117 degree wide view) at any heading.
  // A square round the camera ran the vertex shader for every clump behind it too: 36% more.
  const side = Math.ceil((reach * 1.6) / step);
  const origin = uniform(new THREE.Vector2());
  const ahead = new THREE.Vector3();
  const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide });

  // --- the clump: where it stands, how tall the ground lets it be
  // the lattice is turned off the world's axes (and the jitter is a whole cell), so no row of
  // clumps ever lines up with a road, a wall or the way the wind combs the field
  const id = float(instanceIndex);
  const gx = id.mod(side),
    gz = floor(id.div(side));
  const lx = origin.x.add(gx.sub(side / 2).mul(step)),
    lz = origin.y.add(gz.sub(side / 2).mul(step));
  const cell = vec2(floor(lx.div(step).add(0.5)), floor(lz.div(step).add(0.5)));
  // (nested, not a hash of a weighted sum: that one is constant along lines through the lattice)
  const hy = rand(cell.y.mul(1.618).add(0.31));
  const c1 = rand(cell.x.add(hy.mul(4096))),
    c2 = rand(cell.x.mul(1.37).add(hy.mul(8191)).add(7));
  const jx = lx.add(c1.sub(0.5).mul(step * 1.7)),
    jz = lz.add(
      rand(c1.mul(71.3).add(c2.mul(13.7)))
        .sub(0.5)
        .mul(step * 1.7),
    );
  const cx = jx.mul(TC).sub(jz.mul(TS)),
    cz = jx.mul(TS).add(jz.mul(TC));
  const guv = vec2(cx, cz)
    .add(HALF + 0.5)
    .div(SIZE);
  const g0 = texture(tex.ground0, guv).level(float(0)),
    g1 = texture(tex.ground1, guv).level(float(0));
  const nx = g1.z.mul(2).sub(1),
    nz = g1.w.mul(2).sub(1),
    ny = max(float(1).sub(nx.mul(nx)).sub(nz.mul(nz)), 0.05).sqrt();
  const tall = g0.x.mul(0.5).add(g0.y.mul(0.8)).add(g0.z.mul(0.55)).add(g0.w.mul(0.55));
  const allowed = float(1)
    .sub(g1.x)
    .mul(float(1).sub(smoothstep(0.12, 0.45, g1.y)))
    .mul(smoothstep(0.72, 0.88, ny));
  const fx = cx.add(HALF),
    fz = cz.add(HALF),
    ix = floor(fx),
    iz = floor(fz),
    u0 = fx.sub(ix),
    v0 = fz.sub(iz);
  const L = (dx: number, dz: number) => textureLoad(tex.height, ivec2(int(ix.add(dx)), int(iz.add(dz)))).x;
  const ground = mix(mix(L(0, 0), L(1, 0), u0), mix(L(0, 1), L(1, 1), u0), v0);
  const dist = vec2(cx, cz).sub(cameraPosition.xz).length();
  // the field grows in tussocks: drifts of clumps with bare snow between, the odd lone stem out in
  // it; little under the crowns (none on a spruce's needles). One fetch of the noise serves the
  // tussocks and the blades' length: this runs for every vertex of every clump
  const patch = texture(detail, vec2(cx, cz).div(23)).level(float(0));
  const over = texture(tex.canopy, guv).level(float(0));
  const shade = over.x;
  const tuft = smoothstep(0.5, 0.64, patch.y.mul(0.8).add(patch.z.mul(0.35)).sub(0.08)).max(
    select(c1.greaterThan(0.985), float(1), float(0)),
  );
  // (a big spruce's cell in the wells' grid: one load, no well's own)
  const nearWell = textureLoad(
    tex.wellGrid,
    ivec2(int(cx.add(HALF).div(WELL_CELL)), int(cz.add(HALF).div(WELL_CELL))),
  ).x;
  const keep = smoothstep(reach, reach * 0.62, dist)
    .mul(allowed)
    .mul(tuft)
    .mul(smoothstep(1.1, 0.7, shade))
    .mul(select(nearWell.greaterThan(0.5), float(0), float(1)))
    .mul(smoothstep(0.2, 0.5, c2.add(allowed.mul(0.5))));
  // how deep the snow lies here (as main.ts's snowDepth reads it), metres: the bottom of every blade
  // is under it, so how much of a tall sedge shows is how deep the going is
  const roadW = g1.y;
  const depth = mood.u.snow
    .mul(mood.u.open)
    .mul(smoothstep(0.75, 0.92, ny))
    .mul(float(1).sub(roadW))
    .mul(
      texture(
        tex.drift,
        vec2(cx, cz)
          .add(HALF + 0.5)
          .div(SIZE),
      )
        .level(float(0))
        .r.mul(255 / DRIFT),
    )
    .min(1)
    .mul(DEEP);
  // a third of the clumps are sedge: tall, stiff and pale, standing through snow the grass is under
  const sedge = select(
    rand(c2.mul(13.1).add(c1.mul(3.7))).lessThan(g0.y.mul(0.35).add(g0.w.mul(0.15)).add(0.25)),
    float(1),
    float(0),
  );

  // --- the blade
  const bi = attribute("blade", "float"),
    v = attribute("row", "float"),
    u = attribute("side", "float");
  const r1 = rand(c1.mul(91.7).add(bi.mul(1.731))),
    r2 = rand(c2.mul(53.3).add(bi.mul(4.117))),
    r3 = rand(c1.add(c2).mul(17.1).add(bi.mul(7.37)));
  // far away only the first blades of a clump stay, wider, so the field doesn't thin to noise
  const lod = smoothstep(reach * 0.35, reach * 0.7, dist);
  const shown = keep.mul(float(1).sub(lod.mul(smoothstep(1.5, 2.5, bi))));
  const a = r1.mul(6.2832),
    // (a sedge tussock grows from one base, its blades fanning out of it)
    rr = r2
      .sqrt()
      .mul(mix(float(step * 0.5), float(step * 1.2), rand(c1.mul(7.7))))
      .mul(sedge.mul(-0.82).add(1));
  const bx = cx.add(a.cos().mul(rr)),
    bz = cz.add(a.sin().mul(rr));
  // where someone has walked the snow is pressed down (trails.ts): the blades stand in the trench's
  // floor, trodden flat
  const pressed = texture(trails.texture, vec2(cx, cz).sub(trails.origin).div(trails.span)).level(float(0)).r;
  const by = ground
    .sub(
      nx
        .mul(a.cos().mul(rr))
        .add(nz.mul(a.sin().mul(rr)))
        .div(ny),
    )
    .sub(0.04)
    .sub(depth)
    .sub(pressed.mul(trails.deepest));
  // a few clumps flower: one stem each, a head at its tip (more in the highlands' meadows)
  const flowerP = g0.w.mul(0.09).add(g0.x.mul(0.035)).add(g0.z.mul(0.02));
  const flower = c2.greaterThan(float(1).sub(flowerP)).and(bi.lessThan(0.5)).select(float(1), float(0));
  const patchLen = patch.x.mul(0.9).add(0.55);
  const len = mix(
    tall.mul(mix(float(0.5), float(1.15), r3)).mul(patchLen),
    mix(float(0.55), float(0.95), r3),
    sedge,
  )
    .mul(flower.mul(0.15).add(1))
    // where someone has walked, it lies trodden flat
    .mul(float(1).sub(smoothstep(0.01, 0.2, pressed).mul(0.85)))
    .mul(shown);
  // the wind has combed the field: most blades lean its way, a few any way
  const az = mix(
    r2.mul(6.2832).add(r1.mul(2)),
    float(0.64).add(r2.sub(0.5).mul(1.6)),
    r1.greaterThan(0.3).select(float(0.75), float(0)),
  );
  const tilt = r3.mul(0.5).add(mix(float(0.12), float(0.2), sedge));
  const d = vec3(sin(tilt).mul(cos(az)), cos(tilt), sin(tilt).mul(sin(az)));
  const pe = vec3(cos(tilt).mul(cos(az)), sin(tilt).negate(), cos(tilt).mul(sin(az)));
  const sd = vec3(sin(az).negate(), 0, cos(az));
  // wind: a slow sway plus gusts that travel across the field
  const ph = bx.mul(0.031).add(bz.mul(0.017));
  const gust = sin(bx.mul(0.08).add(bz.mul(0.05)).sub(time.mul(1.4)))
    .mul(0.5)
    .add(0.5)
    .pow(2);
  const windK = gust
    .mul(1.4)
    .add(sin(time.mul(1.7).add(r1.mul(20)).add(ph)).mul(0.25))
    // windier where the snow is blowing
    .mul(mood.u.snowfall.mul(0.6).add(0.5));
  const wdir = vec2(0.8, 0.6);
  const k = r3
    .mul(1.1)
    .add(0.35)
    .add(
      windK.mul(
        dot(vec2(cos(az), sin(az)), wdir)
          .mul(0.8)
          .add(0.4),
      ),
    );
  // (sedge is stiff: it bends a third as far)
  const ka = max(k.mul(flower.mul(-0.6).add(1)).mul(sedge.mul(-0.65).add(1)), 0.06),
    sK = sin(ka.mul(v)),
    cK = cos(ka.mul(v));
  const centre = vec3(bx, by, bz).add(
    d
      .mul(sK.div(ka))
      .add(pe.mul(float(1).sub(cK).div(ka)))
      .mul(len),
  );
  const N = normalize(pe.mul(cK).sub(d.mul(sK)));
  // width: tapered, wider with distance so a blade never falls under a pixel; a flower's stem is
  // thin and swells into a head at the tip
  const taper = float(1).sub(v).pow(0.75);
  const head = smoothstep(0.78, 0.9, v).mul(float(1).sub(smoothstep(0.97, 1.0, v)));
  // (through deep snow only the thin dry stems stand: a blade's width would read as a dark spike)
  const width = mix(
    mix(mix(float(0.014), float(0.028), r2).mul(float(1).sub(mood.u.snow.mul(0.55))), float(0.009), sedge)
      .max(dist.mul(0.0011))
      .mul(taper),
    // (a head the width of a thumb: any more and above the snow it reads as a lollipop)
    float(0.006).add(head.mul(0.022)).max(dist.mul(0.0012)),
    flower,
  ).mul(shown);
  const tw = r1.sub(0.5).mul(1.4).mul(v);
  const S = sd.mul(cos(tw)).add(N.mul(sin(tw)));
  const sway = vec2(sin(time.mul(0.9).add(ph).add(r2)), cos(time.mul(0.7).add(ph.mul(1.3))))
    .mul(v.pow(1.25))
    .mul(len)
    .mul(0.08);
  m.positionNode = Fn(() => {
    const p = centre.add(S.mul(u.mul(width))).toVar();
    p.x.addAssign(sway.x);
    p.z.addAssign(sway.y);
    return p;
  })();
  // a rounded blade: the normal leans out toward each edge
  // mostly up, like the ground under it, so a field lights as one surface; the arc and the
  // rounding only lean it
  const n = normalize(
    N.mul(0.6)
      .add(S.mul(u.mul(0.3)))
      .add(vec3(0, 1.1, 0)),
  );
  m.normalNode = transformNormalToView(n);

  // --- colour: per region, darker at the root (the clump shades itself), lighter and drier at the tip
  const seed = varying(r3),
    vv = varying(v);
  // the field's own colour (shared with the ground under it), a little brighter in the blades
  // (above the snow it's bleached straw, paler the deeper the winter)
  // (sedge bleached paler still)
  const tint = mix(
    mix(fieldTint(vec2(cx, cz), g0, detail, true).mul(1.3), vec3(0.3, 0.25, 0.16), mood.u.snow.mul(0.55)),
    vec3(0.36, 0.3, 0.19),
    sedge.mul(0.7),
  );
  const dry = vec3(0.24, 0.2, 0.13);
  const tintV = varying(tint);
  // seed heads gone over in the cold: pale tufts, rust, a few black
  const fh = rand(c2.mul(31.7));
  const petal = mix(
    mix(vec3(0.42, 0.38, 0.3), vec3(0.26, 0.13, 0.05), smoothstep(0.3, 0.35, fh)),
    mix(vec3(0.2, 0.15, 0.09), vec3(0.09, 0.07, 0.05), smoothstep(0.85, 0.9, fh)),
    smoothstep(0.6, 0.65, fh),
  );
  const petalV = varying(petal),
    headV = varying(head.mul(flower));
  const albedo = Fn(() => {
    const base = mix(tintV, dry, seed.mul(seed).mul(0.5)).toVar();
    base.mulAssign(mix(float(0.62), float(1.2), vv.pow(0.7)));
    return mix(base.mul(mix(float(0.85), float(1.1), seed)), petalV, headV);
  })();
  // downwind of open water the sedge is furred white with hoarfrost, thickest toward the tips
  m.colorNode = mix(albedo, mood.SNOW.mul(0.85), mood.rime(positionWorld).mul(vv.mul(0.5).add(0.35)));
  // matte: a sky-blue sheen on every blade reads as plastic
  m.roughnessNode = float(0.82);
  // the sky reaches the tips, barely the roots, and less of it under the trees and down in a hollow
  const canopy = varying(shade);
  m.aoNode = vv
    .mul(0.6)
    .add(0.4)
    .mul(float(1).sub(canopy.mul(0.6)))
    .mul(varying(over.y));
  // light through the blades toward the sun
  const view = normalize(positionWorld.sub(cameraPosition));
  const back = pow(max(dot(view, mood.u.sunDir), 0), 3)
    .mul(0.85)
    .add(0.08);
  m.emissiveNode = albedo
    .mul(mood.u.sunColor)
    .mul(back.mul(mood.u.sunPower).mul(0.18))
    .mul(vv)
    .mul(float(1).sub(canopy.mul(0.5)));

  const mesh = new THREE.Mesh(clump(quality > 2 ? 9 : 7), m);
  mesh.count = side * side;
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  return {
    mesh,
    update(camera: THREE.Camera) {
      // half a reach ahead of the camera (less as it looks down, all of it round the feet), snapped
      // in the lattice's own (turned) frame, so a clump keeps its spot as the camera moves
      camera.getWorldDirection(ahead);
      const p = camera.position,
        x = p.x + ahead.x * reach * 0.5,
        z = p.z + ahead.z * reach * 0.5;
      const lx = x * TC + z * TS,
        lz = -x * TS + z * TC;
      origin.value.set(Math.round(lx / step) * step, Math.round(lz / step) * step);
    },
  };
}
