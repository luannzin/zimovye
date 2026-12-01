// The ground: 32 x 32 chunks of 64 m, drawn as four instanced grids (1, 2, 4 and 8 m steps) that
// the vertex shader lifts from the height texture. Every grid vertex lands on a whole metre, so it
// reads one texel exactly. Skirts hide the cracks between levels. Shading reads the ground
// textures: region weights, roads, the normal, and the shared detail noise.
import { DRIFT, HALF, SIZE, WATER_Y, WELL_CELL, WELL_FLOOR, WELL_N } from "@zimovye/world";
import {
  cameraPosition,
  dFdx,
  dFdy,
  Fn,
  float,
  If,
  instancedDynamicBufferAttribute,
  int,
  ivec2,
  Loop,
  max,
  min,
  mix,
  normalize,
  positionLocal,
  positionWorld,
  select,
  smoothstep,
  sqrt,
  texture,
  textureLoad,
  time,
  transformNormalToView,
  varying,
  vec2,
  vec3,
} from "three/tsl";
import * as THREE from "three/webgpu";
import type { MoodState } from "./mood";
import { rand } from "./rand";
import { snowLit } from "./snowlight";
import type { Grad, Surfaces } from "./surfaces";
import { type GroundTex, WELL_ROW } from "./textures";
import type { Trails } from "./trails";

type Node1 = THREE.Node<"float">;
type Node2 = THREE.Node<"vec2">;
type Node3 = THREE.Node<"vec3">;
type Node4 = THREE.Node<"vec4">;

const CHUNK = 64,
  N = SIZE / CHUNK;
const LODS = [
  { seg: 64, far: 130 },
  { seg: 32, far: 330 },
  { seg: 16, far: 720 },
  { seg: 8, far: Infinity },
];

function grid(seg: number) {
  const s = CHUNK / seg,
    pos: number[] = [],
    idx: number[] = [];
  const v = (x: number, z: number, skirt: number) => pos.push(x, skirt, z) / 3 - 1;
  for (let j = 0; j <= seg; j++) for (let i = 0; i <= seg; i++) v(i * s, j * s, 0);
  const at = (i: number, j: number) => j * (seg + 1) + i;
  for (let j = 0; j < seg; j++)
    for (let i = 0; i < seg; i++) {
      const a = at(i, j),
        b = at(i + 1, j),
        c = at(i, j + 1),
        d = at(i + 1, j + 1);
      idx.push(a, c, b, b, c, d);
    }
  // skirts: each border edge drops a strip down
  const ring: number[] = [];
  for (let i = 0; i < seg; i++) ring.push(at(i, 0));
  for (let j = 0; j < seg; j++) ring.push(at(seg, j));
  for (let i = seg; i > 0; i--) ring.push(at(i, seg));
  for (let j = seg; j > 0; j--) ring.push(at(0, j));
  const low = ring.map((k) => v(pos[k * 3], pos[k * 3 + 2], 1));
  for (let k = 0; k < ring.length; k++) {
    const a = ring[k],
      b = ring[(k + 1) % ring.length],
      c = low[k],
      d = low[(k + 1) % ring.length];
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute(
    "normal",
    new THREE.Float32BufferAttribute(
      new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)),
      3,
    ),
  );
  g.setIndex(idx);
  return g;
}

/**
 * The snow layer's grid: `seg` x `seg` cells over the trails' square, positions local to its corner.
 * Its step divides the square's own step (trails.ts), so as the square moves each vertex lands where
 * another stood and the surface never swims.
 */
function sheet(seg: number, span: number) {
  const n = seg + 1,
    pos = new Float32Array(n * n * 3),
    idx = new Uint32Array(seg * seg * 6);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) pos.set([(i / seg) * span, 0, (j / seg) * span], (j * n + i) * 3);
  let k = 0;
  for (let j = 0; j < seg; j++)
    for (let i = 0; i < seg; i++) {
      const a = j * n + i;
      idx.set([a, a + n, a + 1, a + 1, a + n, a + n + 1], k);
      k += 6;
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute(
    "normal",
    new THREE.BufferAttribute(
      new Float32Array(n * n * 3).map((_, i) => (i % 3 === 1 ? 1 : 0)),
      3,
    ),
  );
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}

/** The ground's height at (x, z) exactly as the 1 m grid draws it: two triangles a cell, split b-c. */
export function gridHeight(height: THREE.DataTexture, x: Node1, z: Node1) {
  const fx = x.add(HALF),
    fz = z.add(HALF),
    i = fx.floor(),
    j = fz.floor(),
    u = fx.sub(i),
    v = fz.sub(j);
  const L = (di: number, dj: number) =>
    textureLoad(height, ivec2(int(i.add(di).clamp(0, SIZE - 1)), int(j.add(dj).clamp(0, SIZE - 1)))).x;
  const h00 = L(0, 0),
    h10 = L(1, 0),
    h01 = L(0, 1),
    h11 = L(1, 1);
  return select(
    u.add(v).lessThan(1),
    h00.add(h10.sub(h00).mul(u)).add(h01.sub(h00).mul(v)),
    h11.add(h01.sub(h11).mul(float(1).sub(u))).add(h10.sub(h11).mul(float(1).sub(v))),
  );
}

export function makeTerrain(
  tex: GroundTex,
  detail: THREE.Texture,
  mood: MoodState,
  /** the shadows setting (video.ts): long shadows over the land from High */
  shadows: number,
  trails: Trails,
  /** the view distance setting (video.ts): how finely the snow layer is meshed (40, 20 or 13 cm) */
  distance: number,
  /** the photographed surfaces: snows, rock, soil, litter, pebbles */
  surfaces: Surfaces,
) {
  const group = new THREE.Group();
  // the drifts banked against the walls stand up out of the ground, and round the big spruces' trunks
  // the snow falls away into a tree well (vertex stage; world: wind.ts)
  const lift = (x: Node1, z: Node1) =>
    driftAt(tex, vec2(x, z), 0, 0)
      .sub(1)
      .max(0)
      .mul(BANK)
      .mul(mood.u.snow)
      .sub(wellDip(tex, vec2(x, z)).dip);
  // a march along the sun over the height texture, with a penumbra that widens with distance
  const far = Fn(() => {
    const L = mood.u.sunDir;
    const o = positionWorld.add(vec3(0, 0.4, 0));
    const s = float(1).toVar(),
      t = float(3).toVar();
    Loop(15, () => {
      const p = o.add(L.mul(t));
      const h = textureLoad(
        tex.height,
        ivec2(int(p.x.add(HALF).clamp(0, SIZE - 1)), int(p.z.add(HALF).clamp(0, SIZE - 1))),
      ).x;
      s.assign(min(s, p.y.sub(h).mul(7).div(t)));
      t.mulAssign(1.4);
    });
    return smoothstep(0, 1, s);
  })();
  // per chunk: min and max height, for culling
  const hmin = new Float32Array(N * N),
    hmax = new Float32Array(N * N);
  const H = tex.height.image.data as Float32Array;
  for (let cz = 0; cz < N; cz++)
    for (let cx = 0; cx < N; cx++) {
      let lo = Infinity,
        hi = -Infinity;
      for (let j = 0; j <= CHUNK; j += 2)
        for (let i = 0; i <= CHUNK; i += 2) {
          const h = H[Math.min(cz * CHUNK + j, SIZE - 1) * SIZE + Math.min(cx * CHUNK + i, SIZE - 1)];
          if (h < lo) lo = h;
          if (h > hi) hi = h;
        }
      hmin[cz * N + cx] = lo - 6;
      hmax[cz * N + cx] = hi + 1;
    }

  const levels = LODS.map((lod) => {
    const attr = new THREE.InstancedBufferAttribute(new Float32Array(N * N * 2), 2);
    attr.setUsage(THREE.DynamicDrawUsage);
    const geo = grid(lod.seg);
    const step = CHUNK / lod.seg;
    const off = instancedDynamicBufferAttribute(attr, "vec2") as unknown as ReturnType<typeof vec2>;
    const position = Fn(() => {
      const wx = off.x.add(positionLocal.x),
        wz = off.y.add(positionLocal.z);
      const ij = ivec2(int(wx.add(HALF).clamp(0, SIZE - 1)), int(wz.add(HALF).clamp(0, SIZE - 1)));
      const h = textureLoad(tex.height, ij).x;
      // under the snow layer the grid steps down out of its way (it holds the surface there); the
      // first metre and a half inside its edge stays, where the two are the same surface
      const t = vec2(wx, wz).sub(trails.origin);
      const inside = min(min(t.x, t.y), min(float(trails.span).sub(t.x), float(trails.span).sub(t.y)));
      return vec3(
        wx,
        // (and a few centimetres under it at once: two surfaces at one height fight for each pixel,
        // a band of pepper and stair-steps round the layer's edge)
        h
          .add(lift(wx, wz))
          .sub(positionLocal.y.mul(step * 3 + 2))
          .sub(smoothstep(1.5, 4.5, inside).mul(0.9))
          .sub(smoothstep(-0.8, 0.0, inside).mul(0.05)),
        wz,
      );
    })();
    const mesh = new THREE.Mesh(geo, material(position, false));
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    return { lod, attr, mesh };
  });

  // --- the snow layer: the ground under the camera as a fine surface the trails press into. A trench
  // as deep as the snow takes a body, prints in its floor, and the snow it pushed aside heaped beside
  // it in a rim of clods. Drawn first, so the ground stepped down beneath it is never shaded.
  const seg = [128, 256, 384, 384][distance];
  const layerPos = Fn(() => {
    const wx = trails.origin.x.add(positionLocal.x),
      wz = trails.origin.y.add(positionLocal.z);
    const h = gridHeight(tex.height, wx, wz);
    const tuv = positionLocal.xz.div(trails.span);
    const press = texture(trails.texture, tuv).level(float(0)).r,
      blur = texture(trails.texture, tuv).level(float(3)).r;
    const edge = smoothstep(0, 0.06, tuv.x)
      .mul(smoothstep(1, 0.94, tuv.x))
      .mul(smoothstep(0, 0.06, tuv.y))
      .mul(smoothstep(1, 0.94, tuv.y));
    const rim = blur.sub(press).max(0);
    // clods: the rim's top broken up at a hand's scale
    const clod = texture(detail, vec2(wx, wz).div(0.7)).level(float(0)).x.sub(0.5).mul(rim).mul(0.9);
    const down = press.sub(rim.mul(0.55)).sub(clod).mul(trails.deepest).mul(edge);
    return vec3(wx, h.add(lift(wx, wz)).sub(down), wz);
  })();
  const layer = new THREE.Mesh(sheet(seg, trails.span), material(layerPos, true));
  layer.frustumCulled = false;
  layer.castShadow = layer.receiveShadow = true;
  layer.renderOrder = -1;
  group.add(layer);

  function material(position: THREE.Node<"vec3">, pressed: boolean) {
    const m = snowLit(new THREE.MeshStandardNodeMaterial());
    m.positionNode = position;
    const shade = groundShade(tex, detail, mood, surfaces, pressed ? trails : undefined);
    m.colorNode = shade.color;
    m.normalNode = shade.normal;
    m.roughnessNode = shade.rough;
    // under the trees the ground sees less sky; past the shadow map's box, the canopy stands in for
    // the leaves' own shadows
    const canopy = shade.canopy;
    m.aoNode = shade.ao.mul(float(1).sub(canopy.mul(0.65)));
    m.metalnessNode = float(0);
    const beyond = smoothstep(75, 105, positionWorld.sub(cameraPosition).length());
    const dapple = float(1).sub(canopy.mul(beyond).mul(0.8));
    // long shadows past the shadow map's box: hills and ridges shading the land beyond them
    // (inside the box the shadow map has it, and a 1 m heightmap would only add stair-steps)
    const longShadow = shadows > 1 ? mix(float(1), far, beyond) : float(1);
    // and near the eye, the snow's own lumps shading it from the sun (`lit`, groundShade's parallax)
    // (three calls this once for each of the sun's two shadow maps, near and far (mood.ts), which are
    // blended, not multiplied: each takes the whole factor)
    const own = dapple.mul(longShadow).mul(shade.lit);
    m.receivedShadowNode = Fn(([s]: [THREE.Node<"float">]) => s.mul(own)) as never;
    return m;
  }

  const frustum = new THREE.Frustum(),
    mat4 = new THREE.Matrix4(),
    box = new THREE.Box3();
  function update(camera: THREE.PerspectiveCamera) {
    mat4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(mat4);
    const counts = [0, 0, 0, 0];
    const cx0 = camera.position.x,
      cz0 = camera.position.z;
    for (let cz = 0; cz < N; cz++)
      for (let cx = 0; cx < N; cx++) {
        const x0 = cx * CHUNK - HALF,
          z0 = cz * CHUNK - HALF,
          k = cz * N + cx;
        const dx = Math.max(x0 - cx0, 0, cx0 - (x0 + CHUNK)),
          dz = Math.max(z0 - cz0, 0, cz0 - (z0 + CHUNK));
        const d = Math.hypot(dx, dz);
        box.min.set(x0, hmin[k], z0);
        box.max.set(x0 + CHUNK, hmax[k], z0 + CHUNK);
        // near chunks stay for the shadow pass even when out of view
        if (d > 110 && !frustum.intersectsBox(box)) continue;
        let l = 0;
        while (d > LODS[l].far) l++;
        const L = levels[l],
          a = L.attr.array as Float32Array,
          n = counts[l]++;
        a[n * 2] = x0;
        a[n * 2 + 1] = z0;
      }
    levels.forEach((L, i) => {
      L.mesh.count = counts[i];
      L.attr.needsUpdate = true;
    });
  }
  return { group, update };
}

/** How high a drift stands at its deepest (twice the snow's own depth), metres. */
const BANK = 0.7;

/** The drift (world: wind.ts) at `xz` plus (dx, dz) texels: 1 the snow's own depth, 0 bare. No mips. */
function driftAt(tex: GroundTex, xz: Node2, dx: number, dz: number) {
  return texture(tex.drift, xz.add(vec2(HALF + 0.5 + dx, HALF + 0.5 + dz)).div(SIZE))
    .level(float(0))
    .r.mul(255 / DRIFT);
}

/**
 * The tree well at `xz` (world: wind.ts, `wellAt`, the same profile): how far the snow's surface dips
 * there, metres, and its slope (rising outward, metres a metre). One fetch of the grid, one of the
 * well; exact at any scale, so the pit is as smooth on the fine snow layer as the CPU's.
 */
export function wellDip(tex: GroundTex, xz: Node2) {
  const cell = ivec2(
    int(
      xz.x
        .add(HALF)
        .div(WELL_CELL)
        .clamp(0, WELL_N - 1),
    ),
    int(
      xz.y
        .add(HALF)
        .div(WELL_CELL)
        .clamp(0, WELL_N - 1),
    ),
  );
  const id = textureLoad(tex.wellGrid, cell).x;
  const k = int(id.sub(1).max(0));
  const w = textureLoad(tex.wells, ivec2(k.mod(WELL_ROW), k.div(WELL_ROW)));
  const rel = xz.sub(w.xy);
  const d = rel.length().max(1e-4);
  const span = w.w.sub(WELL_FLOOR);
  const t = d.sub(WELL_FLOOR).div(span).clamp(0, 1);
  const on = select(id.greaterThan(0.5), float(1), float(0));
  const dip = w.z.mul(float(1).sub(t).pow(2)).mul(t.mul(2).add(1)).mul(on);
  const slope = rel
    .div(d)
    .mul(w.z.mul(6).mul(t).mul(float(1).sub(t)).div(span))
    .mul(on);
  return { dip, slope };
}

/** Albedo, normal (view space) and roughness of the ground at positionWorld. */
export function groundShade(
  tex: GroundTex,
  detail: THREE.Texture,
  mood: MoodState,
  surfaces: Surfaces,
  trails?: Trails,
) {
  const wp = positionWorld;
  const uv = wp.xz.add(HALF + 0.5).div(SIZE);
  const g0 = texture(tex.ground0, uv),
    g1 = texture(tex.ground1, uv),
    W = texture(tex.wear, uv);
  // the rain's marks: stream beds where water gathered, fans of silt where it slowed, bare
  // ground where it carried the soil off (world: erosion.ts)
  const channel = smoothstep(0.45, 0.85, W.x).toVar(),
    silt = smoothstep(0.04, 0.35, W.y),
    carved = smoothstep(0.08, 0.5, W.z);
  const nx = g1.z.mul(2).sub(1),
    nz = g1.w.mul(2).sub(1);
  const macro = vec3(nx, sqrt(max(float(1).sub(nx.mul(nx)).sub(nz.mul(nz)), 0.01)), nz);
  // the shared detail noise at four scales; the two middle ones are fetched twice, the second turned
  // and shifted, and blended by a slower noise, so no tile ever repeats on the ground
  const rot = (v: Node2) => vec2(v.x.mul(0.825).sub(v.y.mul(0.565)), v.x.mul(0.565).add(v.y.mul(0.825)));
  const A = texture(detail, wp.xz.div(41));
  const s1 = wp.xz.div(9.3),
    s2 = wp.xz.div(2.3);
  const B0 = texture(detail, s1),
    C0 = texture(detail, s2);
  const B = mix(B0, texture(detail, rot(wp.xz).div(9.3).add(0.37)), smoothstep(0.42, 0.58, A.y));
  const C = mix(C0, texture(detail, rot(wp.xz).div(2.3).add(0.61)), smoothstep(0.4, 0.6, B.y));
  // The bare ground, photographed (surfaces.ts): soil with its grit, a forest floor of leaves and
  // needles, river pebbles; and the snow's four kinds. Laid flat at their real sizes, turned off the
  // world's axes and drifted by the slow noise, so no repeat lines up into rows.
  // Each scan is read only where it can show (`surfaces.where`, in a branch), with the gradients of
  // its plain uv taken here, where every pixel runs: under full snow the bare ground and the rock cost
  // no fetch, and of the four snows only those lying there are read. So the rock is decided first,
  // then the snow by the most of it that could lie, then the bare ground by the least.
  const flatUV = rot(wp.xz).add(A.xy.sub(0.5).mul(0.8));
  const grad: Grad = [dFdx(flatUV), dFdy(flatUV)];
  // steepness: rock shows through
  const steep = smoothstep(0.84, 0.66, macro.y);
  const rockW = max(g1.x, steep).add(carved.mul(smoothstep(0.95, 0.8, macro.y)).mul(0.45));
  const field = fieldTint(wp.xz, g0, detail, false);
  // the mire's water line: black where it's wet, and no stones
  const wet = smoothstep(WATER_Y + 1.2, WATER_Y - 0.2, wp.y);
  // (how square the land faces each axis: the bare ground's relief leans on the top projection)
  const tw0 = macro.abs().pow(vec3(4));
  const tw = tw0.div(tw0.x.add(tw0.y).add(tw0.z));
  // The rock, photographed (surfaces.ts): dark layered rock laid from three sides so the cliffs aren't
  // smeared, at its real size; its colour the scan's variation over a weathered grey, its own relief
  // for the normal. Lichen, pale green and rust, on its raised parts where they see the sky.
  // How much shows is a height-blend: rock wins where its own relief `h` stands high, so the edge is
  // ragged, not a smear. It's read wherever it would show with its relief at the highest.
  const rockAt = (h: Node1) =>
    smoothstep(0.35, 0.65, rockW.add(B.x.sub(0.5).mul(0.3)).add(h.sub(0.5).mul(0.4)));
  const R = surfaces.triplanar("rock", wp, macro, false, {
    grad: [dFdx(wp), dFdy(wp)],
    weight: rockAt(float(1)),
  });
  const lichen = smoothstep(0.55, 0.8, R.height.mul(0.6).add(C.z.mul(0.5)).sub(0.1))
    .mul(smoothstep(-0.2, 0.6, macro.y))
    .mul(smoothstep(0.45, 0.6, A.y));
  const rock = mix(
    vec3(0.13, 0.125, 0.115).mul(R.color),
    mix(vec3(0.15, 0.16, 0.09), vec3(0.2, 0.1, 0.04), smoothstep(0.4, 0.7, A.x)),
    lichen.mul(0.55),
  );
  // the winter's snow on everything that faces the sky (mood.ts), and the peaks' own above 225 m
  const snow = smoothstep(225, 265, wp.y.add(A.x.mul(45)).add(B.x.mul(10)))
    .mul(smoothstep(0.55, 0.8, macro.y.add(B.y.mul(0.15))))
    .max(mood.snowOn(macro.y.add(B.y.sub(0.5).mul(0.12)), wp))
    .toVar();
  const sum = max(g0.x.add(g0.y).add(g0.z).add(g0.w), 0.001);
  const rk = rockAt(R.height);
  const rd = smoothstep(0.3, 0.6, g1.y.add(C.y.sub(0.5).mul(0.3)));
  // loose stones: gravel worked into the roads, a scatter on dry ground, none in the mire
  // (stream beds are cobbled: the water took the soil and left the stones)
  const pebDens = mix(
    g0.x.mul(0.12).add(g0.z.mul(0.4)).add(g0.w.mul(0.18)).div(sum),
    float(0.75),
    rd.mul(0.6).max(rk.mul(0.5)).max(channel.mul(0.85)).max(silt.mul(0.35)),
  ).mul(float(1).sub(wet));
  // the density drifts with a slow noise so they gather in drifts rather than spread evenly
  // (stones lie on ground that's near level: on a cliff they'd be smears; under deep snow they're
  // buried, and through thin snow their crowns come up dark, Crimson Desert's scree: `cover` below)
  const pebArea = pebDens
    .mul(smoothstep(0.3, 0.7, C.x.mul(0.6).add(B.w.mul(0.4))))
    .mul(smoothstep(0.88, 0.96, macro.y));
  // the photographed pebbles by their own height: where they're sparse only the highest stones'
  // crowns come up through the soil, where they're dense they cover it
  const pebTop = float(1).sub(pebArea.mul(1.25));
  // cloud shadows sliding over the land, along the sun
  const cs = texture(
    detail,
    wp.xz
      .sub(mood.u.sunDir.xz.mul(wp.y.div(mood.u.sunDir.y.max(0.1))))
      .div(1400)
      .add(vec2(time.mul(0.0035), time.mul(0.0012))),
  );
  const shade = mix(float(1), float(0.45), smoothstep(0.5, 0.62, cs.x).mul(mood.u.clouds));
  // under the crowns, a floor of fallen needles and leaves where the thin snow lets it show
  // (read per vertex: the canopy is 4 m a texel, and every fragment of the ground pays for a fetch;
  // with it how much of the sky the land leaves open, textures.ts)
  const over = varying(texture(tex.canopy, wp.xz.add(HALF).div(SIZE)).level(float(0)).xy);
  const canopy = over.x;
  const under = smoothstep(0.15, 0.6, canopy).mul(float(1).sub(rk));
  // snow: a little darker in the drifts' lee; on the roads it's churned grey with the soil showing in
  // the ruts; stones and the odd tussock break through where it's thin
  const drift = A.y.mul(0.5).add(C.x.mul(0.3)).add(0.55);
  const fresh = mood.SNOW.mul(drift.mul(0.12).add(0.9));
  // the road under snow: packed grey, and two wheel ruts along it (bands of the road mask's rise from
  // its edge to its middle), wet and dark where the soil comes through, broken up by the noise
  const roadW = rd.mul(float(1).sub(rk));
  const rutBand = g1.y.sub(0.72).div(0.08);
  const rut = rutBand
    .mul(rutBand)
    .negate()
    .exp()
    .mul(smoothstep(0.3, 0.65, C.y.add(B.x.mul(0.35))));
  const slush = mix(
    vec3(0.34, 0.35, 0.36).mul(B.y.mul(0.25).add(0.85)),
    vec3(0.085, 0.074, 0.058),
    rut.mul(0.85),
  );
  // Wind-packed where the wind has the snow: open ground facing it and the bare highlands, its low
  // dunes lying across the wind (never under the crowns, where the powder lies soft)
  const facing = smoothstep(0.0, 0.25, macro.x.mul(-tex.wind[0]).add(macro.z.mul(-tex.wind[1])));
  const windW = smoothstep(
    0.45,
    0.75,
    g0.w.div(sum).mul(0.5).add(facing.mul(0.5)).add(A.y.sub(0.5).mul(0.5)).add(B.x.sub(0.5).mul(0.3)),
  )
    .mul(float(1).sub(smoothstep(0.05, 0.4, canopy)))
    .mul(float(1).sub(roadW))
    .mul(0.9);
  // (its frame: x across the wind, y down it)
  const across = vec2(-tex.wind[1], tex.wind[0]);
  const windUV = vec2(wp.xz.dot(across), wp.xz.dot(vec2(tex.wind[0], tex.wind[1]))).add(
    A.xy.sub(0.5).mul(0.8),
  );
  // the drifts: none under the eaves, scoured thin in the lee of every wall, banked on its windward
  // side (the bank's own slope, read here, shades it as the mesh lifts it)
  const dr = driftAt(tex, wp.xz, 0, 0);
  // (the well too, per vertex: the snow layer's vertices are 13 to 40 cm apart, finer than the pit)
  const w0 = wellDip(tex, wp.xz);
  const well = { dip: varying(w0.dip), slope: varying(w0.slope) };
  // the splash line along open water (world: river.ts): the bank a hand to a forearm above it is wet
  // stone glazed with ice, no snow on it (where the water's frozen, the snow runs out onto the ice)
  // (both read per vertex, smooth as they are: the fragment stage holds sixteen textures and the
  // ground's already reads thirteen)
  const lvl = varying(texture(tex.level, wp.xz.add(HALF).div(SIZE)).level(float(0)).r);
  const iceNear = varying(texture(tex.ice, uv).level(float(2)).r);
  const splash = smoothstep(lvl.add(0.8), lvl.add(0.04), wp.y)
    .mul(smoothstep(0.03, 0.0, iceNear))
    .mul(smoothstep(-0.3, 0.1, wp.y.sub(lvl)))
    .toVar();
  // and under the water, the bed: no snow, wet stone and silt (seen through it: water.ts)
  const bed = smoothstep(lvl.add(0.02), lvl.sub(0.06), wp.y).toVar();
  // Snow on every ledge of the rock, the dark face showing between (Crimson Desert's cliffs, RDR2's
  // Grizzlies): decided by the rock's own relief, not the land's slope, so a cliff the slope would
  // leave bare holds snow on each small shelf that faces the sky.
  const ledge = mood.snowOn(R.normal.y.add(R.height.sub(0.5).mul(0.2)), wp).mul(rk);
  const bank = (dx: number, dz: number) => driftAt(tex, wp.xz, dx, dz).sub(1).max(0);
  const bankN = vec2(bank(1, 0).sub(bank(-1, 0)), bank(0, 1).sub(bank(0, -1)))
    .mul(mood.u.snow.mul(BANK * 0.5))
    // a tree well's walls, exactly (the pit is lowered in the vertex stage)
    .add(well.slope)
    .toVar();
  // trails (trails.ts), on the snow layer: the trench and its prints, the floor packed and in shade,
  // the rim heaped beside it. The surface itself is displaced (makeTerrain); here its slope is read
  // finer than the mesh can hold, so a print's edge is crisp. Only where the snow lies.
  let press: Node1 = float(0),
    heap: Node1 = float(0),
    hollow: Node1 = float(0),
    trailN: THREE.Node<"vec3"> = vec3(0, 0, 0);
  if (trails) {
    const tuv = wp.xz.sub(trails.origin).div(trails.span);
    const edge = smoothstep(0, 0.06, tuv.x)
      .mul(smoothstep(1, 0.94, tuv.x))
      .mul(smoothstep(0, 0.06, tuv.y))
      .mul(smoothstep(1, 0.94, tuv.y));
    const te = 1 / 1024;
    const at = (uv: Node2, dx: number, dz: number) => texture(trails.texture, uv.add(vec2(dx * te, dz * te)));
    // pressed depth and its blur (the third mip, 40 cm), as the layer's vertices read them
    const d0 = at(tuv, 0, 0).r,
      b0 = at(tuv, 0, 0).level(float(3)).r;
    const k = edge.toVar();
    press = smoothstep(0.02, 0.3, d0).mul(k);
    heap = b0.sub(d0).max(0).mul(k);
    // how far below its surroundings a point lies: the walls hide that much of the sky
    hollow = d0.sub(b0).max(0).mul(k);
    // the true slope: metres down over two texels (10 cm). Read only in or near a print, where the
    // depth or its blur is anything at all: elsewhere the snow lies level and its eight fetches wait
    const slope = Fn(() => {
      // (settled out of the branch, the derivatives where every pixel runs)
      const U = tuv.toVar(),
        gx = dFdx(tuv).toVar(),
        gy = dFdy(tuv).toVar();
      const s = vec2(0, 0).toVar();
      If(b0.max(d0).greaterThan(0), () => {
        const down = (dx: number, dz: number) => {
          const p = at(U, dx, dz).grad(gx, gy).r;
          return p.sub(at(U, dx, dz).level(float(3)).r.sub(p).max(0).mul(0.55));
        };
        s.assign(vec2(down(1, 0).sub(down(-1, 0)), down(0, 1).sub(down(0, -1))));
      });
      return s;
    })();
    trailN = vec3(slope.x, 0, slope.y).mul(k.mul(trails.deepest / 0.1));
  }
  // The snow itself, photographed (surfaces.ts): powder; wind-packed where the wind has it; churned on
  // the roads; trodden where the trails press it. Its colour the scan's variation over the mood's own
  // snow, its slope turned from the scan's frame back into the world's.
  let snowUV: Node2 = flatUV,
    lit: Node1 = float(1);
  if (trails) {
    // Near the eye the snow has depth (parallax occlusion over its height): powder's lumps, the
    // footprints in the trodden snow, the churned road's clods, a few centimetres deep, shifting
    // against each other as the eye moves, each lump shading the snow behind it from a low sun.
    // Faded out by 12 m, where it's under a pixel.
    // (into the flat layers' frame: x along their uv's x, y along its y, z up)
    const flatFrame = (d: Node3) =>
      vec3(d.x.mul(0.825).sub(d.z.mul(0.565)), d.x.mul(0.565).add(d.z.mul(0.825)), d.y);
    const view = flatFrame(cameraPosition.sub(wp).normalize());
    const worn = max(press, roadW);
    const depth = mix(float(0.035), float(0.06), worn)
      .mul(smoothstep(12, 6, wp.sub(cameraPosition).length()))
      .mul(snow)
      .mul(float(1).sub(windW))
      .mul(float(1).sub(bed));
    const other = select(
      press.greaterThan(roadW),
      surfaces.index("snow_trodden"),
      surfaces.index("snow_slush"),
    );
    const pom = surfaces.parallax("snow", other, worn, flatUV, grad, view, flatFrame(mood.u.sunDir), depth);
    snowUV = pom.xy;
    lit = pom.z;
  }
  // How much snow lies, given the height of its own relief and of the stones under it. Thin snow lies
  // in patches, not a grey film: the drift's edge is broken by the noise, and by the relief (thin snow
  // lies in its hollows first, and between the stones).
  const coverAt = (snowH: Node1, stonesH: Node1) =>
    snow
      .mul(float(1).sub(channel.mul(0.5)))
      .mul(
        smoothstep(
          0.12,
          0.55,
          dr
            .add(B.y.sub(0.5).mul(0.4))
            .add(C.x.sub(0.5).mul(0.15))
            .sub(snowH.sub(0.5).mul(0.2))
            .sub(stonesH.sub(0.5).mul(pebArea).mul(0.6)),
        ),
      )
      .max(ledge)
      .mul(float(1).sub(splash.mul(0.9)))
      .mul(float(1).sub(bed));
  // (the snows are read where the most snow could lie, both reliefs at their lowest; each where it
  // lies over the others)
  const most = coverAt(float(0), float(0));
  const Pw = surfaces.layer("snow"),
    Tr = surfaces.layer("snow_trodden"),
    Ch = surfaces.layer("snow_slush"),
    Pk = surfaces.layer("snow_wind");
  const [powder] = surfaces.where(most, snowUV, grad, Pw),
    [trodden] = surfaces.where(most.mul(press), snowUV, grad, Tr),
    [churned] = surfaces.where(most.mul(roadW), snowUV, grad, Ch),
    [packed] = surfaces.where(most.mul(windW), windUV, [dFdx(windUV), dFdy(windUV)], Pk);
  // (in the order they lie over each other: the wind's crust, the road over it, a trail over all)
  const snowH = mix(
    mix(mix(powder.height, packed.height, windW), churned.height, roadW),
    trodden.height,
    press,
  );
  // the bare ground, read where it shows through the least snow that could lie, the stones at their
  // highest
  const [soil, leaves, stones] = surfaces.where(
    float(1).sub(coverAt(snowH, float(1))),
    flatUV,
    grad,
    surfaces.layer("soil"),
    surfaces.layer("litter"),
    surfaces.layer("pebbles"),
  );
  // the soil's own grain, and the slow swell of the ground's tone
  const grain = soil.color.mul(C.y.mul(0.4).add(0.8));
  // region albedos (linear). Gloamwood: moss, and the fallen leaves in drifts, brown and rust
  const litterW = smoothstep(0.48, 0.68, A.x.add(B.y.mul(0.35)).add(leaves.height.sub(0.5).mul(0.3)));
  const litter = vec3(0.1, 0.062, 0.032).mul(leaves.color);
  const forest = mix(mix(vec3(0.03, 0.048, 0.017), field.mul(0.8), B.y).mul(grain), litter, litterW);
  // the mire: peat and algae, black where it's wet
  const mire = mix(
    mix(vec3(0.045, 0.039, 0.027), vec3(0.034, 0.05, 0.021), smoothstep(0.45, 0.65, B.y)),
    vec3(0.018, 0.02, 0.014),
    wet,
  ).mul(grain);
  // the keep: ash, straw and soot
  const keep = mix(
    mix(vec3(0.07, 0.065, 0.06), vec3(0.13, 0.105, 0.065), smoothstep(0.5, 0.66, A.x.add(C.y.mul(0.2)))),
    vec3(0.03, 0.028, 0.027),
    smoothstep(0.62, 0.75, B.w)
      .mul(0.6)
      .mul(smoothstep(0.85, 0.95, macro.y)),
  ).mul(grain);
  // the highlands: the meadow's own patches of green, straw and heather, thin soil between
  const high = mix(
    field,
    vec3(0.1, 0.085, 0.06),
    smoothstep(0.55, 0.8, C.x.add(soil.height.mul(0.3)).sub(0.15)),
  ).mul(grain);
  // packed dirt, the soil trodden dark and smooth
  const road = vec3(0.12, 0.092, 0.064).mul(B.x.mul(0.4).add(0.75)).mul(grain);
  const regional = forest.mul(g0.x).add(mire.mul(g0.y)).add(keep.mul(g0.z)).add(high.mul(g0.w)).div(sum);
  const peb = smoothstep(pebTop.sub(0.06), pebTop.add(0.04), stones.height).toVar();
  const pebble = vec3(0.15, 0.14, 0.125).mul(stones.color);
  // silt is pale and fine, a stream bed dark and damp; under the crowns the needles, rust and black
  const needles = vec3(0.06, 0.036, 0.022).mul(leaves.color);
  const ground = mix(
    mix(
      mix(regional, vec3(0.13, 0.115, 0.088).mul(grain), silt.mul(float(1).sub(rk)).mul(0.7)),
      regional.mul(0.55),
      channel.mul(0.6),
    ),
    needles,
    under,
  );
  // how much of the bare ground is the forest floor's leaves and needles (their relief, their sheen)
  const leafy = max(litterW.mul(g0.x).div(sum), under);
  const cover = coverAt(snowH, stones.height).toVar();
  const trail = press.mul(cover),
    rim = heap.mul(cover);
  // (the open snow kept clean, as RDR2's is: the scans' bits of debris and their darkest cavities
  // lifted, the hollows' depth left to the blue below and to the relief's own shading)
  const snowScan = mix(
    mix(mix(powder.color.max(vec3(0.7)), packed.color.max(vec3(0.7)), windW), churned.color, roadW),
    trodden.color,
    press,
  );
  // the wind's crust turned from its own frame (across the wind, down it), the rest from the flat one
  const flat = (n: Node3) => vec3(n.x.mul(0.825).add(n.y.mul(0.565)), 0, n.y.mul(0.825).sub(n.x.mul(0.565)));
  const crust = vec3(
    packed.normal.x.mul(across.x).add(packed.normal.y.mul(tex.wind[0])),
    0,
    packed.normal.x.mul(across.y).add(packed.normal.y.mul(tex.wind[1])),
  );
  const snowSlope = mix(
    flat(mix(mix(powder.normal, churned.normal, roadW), trodden.normal, press)),
    crust,
    windW.mul(float(1).sub(roadW)).mul(float(1).sub(press)),
  );
  const albedo = mix(
    mix(
      mix(mix(ground, rock, rk), road, rd.mul(float(1).sub(rk.mul(0.7)))),
      pebble.mul(channel.mul(-0.35).add(1)),
      peb,
    ),
    mix(fresh, slush, roadW)
      // packed snow is denser: a little greyer and bluer than the powder around it
      .mul(mix(vec3(1, 1, 1), vec3(0.84, 0.88, 0.94), trail))
      // and the light that reaches the bottom of a print or a hollow has come through snow, which
      // drinks the red first: blue in every low place of the snow's own relief (RDR2's trenches)
      .mul(mix(vec3(0.82, 0.9, 1), vec3(1, 1, 1), smoothstep(0.08, 0.5, snowH)))
      .mul(rim.mul(0.4).add(1))
      .mul(snowScan),
    cover,
  )
    // (wet stone is darker, under a glaze of clear ice; under the water darker still)
    .mul(float(1).sub(splash.mul(0.45)))
    .mul(float(1).sub(bed.mul(0.4)))
    .mul(shade);
  // under snow the grain and the stones are buried: the drifts' long swells remain, and the wind's
  // ripples, ridges a hand apart lying across it, broken and bent by the drift (the wind-packed
  // crust has its own dunes)
  const wd = vec2(tex.wind[0], tex.wind[1]);
  const ripple = wp.xz
    .dot(wd)
    .mul(5.5)
    .add(B.y.mul(9))
    .add(C.x.mul(5))
    .cos()
    .mul(smoothstep(0.35, 0.75, A.y.add(C.y.mul(0.4))))
    .mul(float(1).sub(windW))
    .mul(0.09);
  // bare: the ground's relief from the scans (soil, the forest floor, the stones), leaning on the top
  // projection, or the rock's own; under snow: the snow's relief and the wind's ripples over the
  // land's slope (over the rock's on a ledge, so the snow on a shelf faces up)
  const groundN = mix(mix(soil.normal, leaves.normal, leafy), stones.normal, peb);
  const bareN = mix(normalize(macro.add(flat(groundN).mul(tw.y.mul(0.7).add(0.3)))), R.normal, rk);
  const snowN0 = mix(macro, R.normal, rk)
    .add(snowSlope)
    .add(vec3(wd.x, 0, wd.y).mul(ripple).mul(float(1).sub(trail)));
  const n0 = normalize(
    mix(bareN, snowN0, cover)
      .add(vec3(bankN.x.negate(), 0, bankN.y.negate()))
      .add(trailN),
  );
  // the snow's roughness as the scans vary it round their own mean, over the sheen chosen for it
  const snowGrain = mix(
    mix(
      mix(powder.rough.div(Pw.rough), packed.rough.div(Pk.rough), windW),
      churned.rough.div(Ch.rough),
      roadW,
    ),
    trodden.rough.div(Tr.rough),
    press,
  );
  const rough0 = mix(
    mix(
      mix(mix(mix(soil.rough, leaves.rough, leafy), R.rough, rk), stones.rough, peb),
      float(0.25),
      wet.mul(g0.y).max(channel.mul(0.45)),
    ),
    // packed snow in the trails has a little sheen
    mix(float(0.62), float(0.4), rd.max(trail)).mul(snowGrain).clamp(0.25, 1),
    cover,
  ).mul(float(1).sub(splash.mul(0.8)));
  // Glints: ice crystals in the snow, each a tiny mirror turned its own way (after Wang and Bowles
  // 2016): seeds jittered through a 3 cm lattice, a crystal wherever the surface passes near one.
  // They're mirrors in the lighting itself, so one flashes only where the sun (or a lantern)
  // reflects off it into the eye, none in the shade, and the field of them shifts as the eye moves,
  // thickest looking toward a low sun. Turned only a little off the snow (a few degrees, so their
  // diffuse light doesn't change: no dots), and gone where a crystal would fall under a pixel, which
  // the upscaler would turn to crawling noise.
  const gq = wp.div(0.035),
    gc = gq.floor();
  const gk = rand(gc.x.add(rand(gc.y.add(rand(gc.z).mul(1000))).mul(1000)));
  const gr = (k: number) => rand(gk.add(k));
  const crystal = smoothstep(0.2, 0.08, gq.sub(gc.add(vec3(gr(1), gr(2), gr(3)))).length())
    .mul(select(gk.lessThan(0.45), float(1), float(0)))
    .mul(smoothstep(26, 7, wp.sub(cameraPosition).length()))
    .mul(cover)
    .mul(float(1).sub(trail.mul(0.5)));
  const facet = normalize(n0.add(vec3(gr(4), gr(5), gr(6)).sub(0.5).mul(0.5)));
  const n = normalize(mix(n0, facet, crystal));
  const rough = mix(rough0, float(0.12), crystal);
  // (the scans carry their own small occlusion in their colour; this is the ground's slow swell, and
  // the sky the land round it hides: valley floors and gullies take less of the overcast)
  const ao = mix(C.y.mul(0.3).add(0.75), float(1), cover.mul(0.7))
    .mul(over.y)
    // (snow is translucent and bright: a print is shaded, never a dark hole)
    .mul(float(1).sub(hollow.mul(0.9).min(0.25)))
    // down in a tree well the walls and the boughs hide the sky
    .mul(float(1).sub(smoothstep(0, 1.1, well.dip).mul(0.4)));
  return { color: albedo, normal: transformNormalToView(n), rough, ao, canopy, lit };
}

/**
 * The colour a field takes at `xz`: lush green, straw and heather in drifting patches in the
 * highlands, gold-green under the oaks. The ground under the grass and the blades both read it, so
 * the field doesn't change colour where the blades end. `level`: sample mip 0 (vertex stage).
 */
export function fieldTint(xz: Node2, g0: Node4, detail: THREE.Texture, level: boolean) {
  const at = (uv: Node2) => (level ? texture(detail, uv).level(float(0)) : texture(detail, uv));
  const P = at(xz.div(173).add(0.21)),
    Q = at(xz.div(37).add(0.63));
  const dry = smoothstep(0.38, 0.66, P.x.add(Q.y.mul(0.35)).sub(0.12));
  const heather = smoothstep(0.6, 0.74, P.y.add(Q.x.mul(0.1))).mul(0.55);
  // last summer's grass, dead: pale straw, rust and grey-brown in drifting patches
  const high = mix(
    mix(vec3(0.15, 0.118, 0.062), vec3(0.135, 0.07, 0.035), dry),
    vec3(0.085, 0.07, 0.058),
    heather,
  );
  const wood = mix(vec3(0.075, 0.055, 0.032), vec3(0.125, 0.092, 0.045), dry.mul(0.7));
  const mire = mix(vec3(0.12, 0.1, 0.058), vec3(0.16, 0.128, 0.068), dry);
  const keep = mix(vec3(0.1, 0.085, 0.06), vec3(0.14, 0.11, 0.06), dry);
  const sum = max(g0.x.add(g0.y).add(g0.z).add(g0.w), 0.001);
  return wood.mul(g0.x).add(mire.mul(g0.y)).add(keep.mul(g0.z)).add(high.mul(g0.w)).div(sum);
}
