// Puffs: snow kicked up by each step in the drift (clods that fly and fall, and a cloud of powder
// that hangs and blows off), and breath steaming in the cold. A ring of quads: when one is made the
// CPU writes where, when, how fast and what it is; the GPU moves, grows and fades it from that alone,
// so nothing is uploaded between puffs.
import {
  attribute,
  exp,
  Fn,
  float,
  hash,
  instanceIndex,
  mix,
  positionLocal,
  select,
  smoothstep,
  uniform,
  uv,
  vec3,
} from "three/tsl";
import * as THREE from "three/webgpu";
import type { MoodState } from "./mood";
import { behindWorld } from "./overlay";
import type { Wind } from "./wind";

const N = 768;
/**
 * kinds: a clod of snow, a cloud of powder, a breath, a lump off a bough, powder sifting down off
 * one, spray off a leg wading or a body going in, a shard of broken ice, wood smoke, a spark
 */
const CLOD = 0,
  POWDER = 1,
  BREATH = 2,
  LUMP = 3,
  SIFT = 4,
  SPRAY = 5,
  SHARD = 6,
  SMOKE = 7,
  SPARK = 8;

export function makePuffs(mood: MoodState, wind: Wind) {
  // x, y, z, start time; vx, vy, vz, kind
  const a = new THREE.InstancedBufferAttribute(new Float32Array(N * 4).fill(-1e4), 4).setUsage(
    THREE.DynamicDrawUsage,
  );
  const b = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const g = new THREE.PlaneGeometry(1, 1);
  g.setAttribute("puffA", a);
  g.setAttribute("puffB", b);
  const now = uniform(0),
    right = uniform(new THREE.Vector3(1, 0, 0)),
    up = uniform(new THREE.Vector3(0, 1, 0));
  const A = attribute("puffA", "vec4"),
    B = attribute("puffB", "vec4");
  const kind = B.w;
  const isSpray = kind.greaterThan(4.5).and(kind.lessThan(5.5)),
    isShard = kind.greaterThan(5.5).and(kind.lessThan(6.5)),
    isSmoke = kind.greaterThan(6.5).and(kind.lessThan(7.5)),
    isSpark = kind.greaterThan(7.5);
  const isLump = kind.greaterThan(2.5).and(kind.lessThan(3.5)).or(isShard),
    isSift = kind.greaterThan(3.5).and(kind.lessThan(4.5));
  // (lumps, shards and spray fly like clods; sifting powder hangs like breath)
  const isClod = kind.lessThan(0.5).or(isLump).or(isSpray),
    isBreath = kind.greaterThan(1.5).and(kind.lessThan(2.5)).or(isSift);
  const life = select(
    isSmoke,
    float(7),
    select(
      isSpark,
      float(1.3),
      select(
        isSpray,
        float(0.7),
        select(
          isLump,
          float(1.8),
          select(isSift, float(2.6), select(isClod, float(0.75), select(isBreath, float(2.2), float(1.6)))),
        ),
      ),
    ),
  );
  const age = now.sub(A.w);
  const t = age.div(life);
  const alive = t.greaterThanEqual(0).and(t.lessThan(1));
  const s = hash(float(instanceIndex).mul(3.71));
  const w = wind.u;
  const air = vec3(w.dir.x, 0, w.dir.y).mul(w.speed);
  const centre = Fn(() => {
    const p = A.xyz.toVar();
    const v = B.xyz;
    // clods fly and fall; powder and breath slow in the air (drag) and drift off on the wind,
    // breath rising a little, warm
    const drag = select(isBreath, float(2.2), float(3.2));
    const coast = float(1)
      .sub(exp(age.mul(drag).negate()))
      .div(drag);
    // smoke rises off the fire and leans over in the wind, further the higher it gets; a spark rides
    // the heat up, wandering, and the wind takes it sideways
    const smoke = p
      .add(
        v.mul(
          float(1)
            .sub(exp(age.mul(-0.6)))
            .div(0.6),
        ),
      )
      .add(air.mul(age.mul(age).mul(0.08).add(age.mul(0.25))))
      .add(vec3(0, age.mul(0.35), 0));
    const spark = p
      .add(v.mul(age))
      .add(air.mul(age).mul(0.5))
      .add(vec3(age.mul(9).add(s.mul(6.28)).sin().mul(0.08), 0, age.mul(7).add(s.mul(3.1)).cos().mul(0.08)));
    p.assign(
      select(
        isSmoke,
        smoke,
        select(
          isSpark,
          spark,
          select(
            isClod,
            p.add(v.mul(age)).add(vec3(0, age.mul(age).mul(-4.2), 0)),
            select(
              isSift,
              // a curtain of powder off a bough: it falls at its own pace and the wind takes it
              p.add(v.mul(age)).add(air.mul(age).mul(0.55)),
              p
                .add(v.mul(coast))
                .add(air.mul(age).mul(select(isBreath, float(0.45), float(0.3))))
                .add(vec3(0, select(isBreath, age.mul(0.12), age.mul(-0.08)), 0)),
            ),
          ),
        ),
      ),
    );
    return p;
  })();
  const size = select(
    isSmoke,
    mix(float(0.35), float(2.6), t.pow(0.6)),
    select(
      isSpark,
      mix(float(0.018), float(0.032), s).mul(float(1).sub(t.mul(0.6))),
      select(
        isSpray,
        mix(float(0.012), float(0.035), s),
        select(
          isShard,
          mix(float(0.06), float(0.22), s),
          select(
            isLump,
            mix(float(0.05), float(0.13), s),
            select(
              isSift,
              mix(float(0.3), float(1.3), t.sqrt()),
              select(
                isClod,
                mix(float(0.025), float(0.055), s),
                select(
                  isBreath,
                  mix(float(0.07), float(0.5), t.sqrt()),
                  mix(float(0.18), float(0.7), t.sqrt()),
                ),
              ),
            ),
          ),
        ),
      ),
    ),
  ).mul(select(alive, float(1), float(0)));
  // drawn over the settled image, tested against the world's depth by hand (overlay.ts)
  const m = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: false,
    fog: true,
  });
  m.positionNode = centre.add(right.mul(positionLocal.x.mul(size))).add(up.mul(positionLocal.y.mul(size)));
  const r = uv().sub(0.5).length();
  const shape = select(isClod, smoothstep(0.5, 0.3, r), smoothstep(0.5, 0.0, r).pow(1.6));
  const fadeIn = smoothstep(0, select(isSmoke, float(0.12), float(0.08)), t);
  const opacity = select(
    isSmoke,
    float(1).sub(t).pow(1.6).mul(0.34),
    select(
      isSpark,
      float(1).sub(t),
      select(
        isClod,
        float(1).sub(t.mul(t)).mul(0.95),
        select(
          isSift,
          float(1).sub(t).pow(1.3).mul(0.3),
          select(isBreath, float(1).sub(t).pow(1.5).mul(0.28), float(1).sub(t).pow(1.2).mul(0.38)),
        ),
      ),
    ),
  ).mul(fadeIn);
  m.opacityNode = shape.mul(opacity).mul(behindWorld(select(isClod, float(0.05), float(0.35))));
  // lit as the snow on the ground is: the sky and a little sun; breath a shade greyer
  // (spray is water, greyer; a shard of ice is clear, a little blue; smoke grey-brown, the fire's
  // own glow in its foot; a spark is its own light)
  const lit = mood.u.horizon
    .mul(2.3)
    .add(mood.u.sunColor.mul(mood.u.sunPower.mul(0.25)))
    .mul(select(isBreath, float(0.85), float(1)))
    .mul(select(isSpray, vec3(0.55, 0.6, 0.62), select(isShard, vec3(0.62, 0.74, 0.82), vec3(1, 1, 1))))
    .mul(mood.u.open.mul(0.75).add(0.25));
  m.colorNode = select(
    isSpark,
    vec3(5, 1.9, 0.45),
    select(
      isSmoke,
      lit.mul(vec3(0.42, 0.4, 0.38)).add(vec3(0.9, 0.35, 0.08).mul(smoothstep(0.25, 0, t))),
      lit,
    ),
  );
  const mesh = new THREE.Mesh(g, m);
  mesh.count = N;
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;

  let next = 0,
    clock = 0;
  const rnd = () => Math.random() * 2 - 1;
  function emit(k: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, delay = 0) {
    const i = next;
    next = (next + 1) % N;
    a.array[i * 4] = x;
    a.array[i * 4 + 1] = y;
    a.array[i * 4 + 2] = z;
    a.array[i * 4 + 3] = clock + delay;
    b.array[i * 4] = vx;
    b.array[i * 4 + 1] = vy;
    b.array[i * 4 + 2] = vz;
    b.array[i * 4 + 3] = k;
    a.needsUpdate = b.needsUpdate = true;
  }

  return {
    mesh,
    /**
     * A foot pulled out of the drift at (x, y, z), walking along (fx, fz): clods thrown forward and
     * up, a cloud of powder. `depth` the snow's (0..1), `hard` 1 running.
     */
    kick(x: number, y: number, z: number, fx: number, fz: number, depth: number, hard: number) {
      const n = Math.round((3 + 5 * hard) * depth);
      for (let i = 0; i < n; i++) {
        const sp = 0.8 + Math.random() * (1 + 1.6 * hard);
        emit(
          CLOD,
          x + rnd() * 0.08,
          y + 0.05,
          z + rnd() * 0.08,
          fx * sp + rnd() * 0.5,
          1.1 + Math.random() * (1 + hard),
          fz * sp + rnd() * 0.5,
        );
      }
      if (depth > 0.3)
        emit(
          POWDER,
          x,
          y + 0.12,
          z,
          fx * (0.6 + hard) + rnd() * 0.2,
          0.35 + hard * 0.3,
          fz * (0.6 + hard) + rnd() * 0.2,
        );
    },
    /**
     * A bough's snow let go along it, from (x, y, z) to (x + dx, y + dy, z + dz): lumps that tumble
     * off it and a curtain of powder sifting down after them. `load` how much lay there (0..1).
     */
    shed(x: number, y: number, z: number, dx: number, dy: number, dz: number, load: number) {
      // (the tip lets go first, the rest after it within a fifth of a second, scattered)
      const n = Math.round(4 + 8 * load);
      for (let i = 0; i < n; i++) {
        const t = 0.15 + Math.random() * 0.85;
        emit(
          LUMP,
          x + dx * t + rnd() * 0.35,
          y + dy * t + Math.random() * 0.1,
          z + dz * t + rnd() * 0.35,
          rnd() * 0.6,
          Math.random() * 1.1 - 0.2,
          rnd() * 0.6,
          (1 - t) * 0.15 + Math.random() * 0.08,
        );
      }
      for (let i = 0; i < Math.round(2 + 3 * load); i++) {
        const t = 0.2 + Math.random() * 0.8;
        emit(
          SIFT,
          x + dx * t + rnd() * 0.2,
          y + dy * t,
          z + dz * t + rnd() * 0.2,
          rnd() * 0.25,
          -1.4 - Math.random() * 0.8,
          rnd() * 0.25,
          Math.random() * 0.2,
        );
      }
    },
    /**
     * Water thrown up at (x, y, z) (the surface): a leg wading along (fx, fz), `hard` 0..1, or a body
     * breaking through the ice (`broke`): spray, and shards of the ice flung up round the hole.
     */
    splash(x: number, y: number, z: number, fx: number, fz: number, hard: number, broke = false) {
      const n = broke ? 26 : Math.round(2 + 5 * hard);
      for (let i = 0; i < n; i++) {
        const sp = broke ? 1 + Math.random() * 2.5 : 0.4 + Math.random() * (0.8 + hard);
        const a = Math.random() * 6.283;
        emit(
          SPRAY,
          x + rnd() * 0.15,
          y + 0.03,
          z + rnd() * 0.15,
          (broke ? Math.cos(a) : fx) * sp + rnd() * 0.4,
          (broke ? 2.2 : 0.9) + Math.random() * (broke ? 2.5 : 1 + hard),
          (broke ? Math.sin(a) : fz) * sp + rnd() * 0.4,
        );
      }
      if (broke)
        for (let i = 0; i < 12; i++) {
          const a = Math.random() * 6.283,
            sp = 0.6 + Math.random() * 1.6;
          emit(
            SHARD,
            x + Math.cos(a) * 0.5,
            y + 0.05,
            z + Math.sin(a) * 0.5,
            Math.cos(a) * sp,
            1 + Math.random() * 2,
            Math.sin(a) * sp,
          );
        }
    },
    /** A puff of wood smoke off a fire's flames at (x, y, z). */
    smoke(x: number, y: number, z: number) {
      emit(SMOKE, x + rnd() * 0.15, y, z + rnd() * 0.15, rnd() * 0.1, 0.5 + Math.random() * 0.3, rnd() * 0.1);
    },
    /** `n` sparks off a fire at (x, y, z), riding its heat up. */
    sparks(x: number, y: number, z: number, n: number) {
      for (let i = 0; i < n; i++)
        emit(
          SPARK,
          x + rnd() * 0.25,
          y,
          z + rnd() * 0.25,
          rnd() * 0.3,
          1.2 + Math.random() * 1.6,
          rnd() * 0.3,
        );
    },
    /** A breath out of a mouth at (x, y, z) facing (fx, fz); `heavy` 1 out of breath. */
    breathe(x: number, y: number, z: number, fx: number, fz: number, heavy: number) {
      const sp = 0.5 + heavy * 0.5;
      emit(BREATH, x, y, z, fx * sp, -0.05, fz * sp);
      emit(BREATH, x, y, z, fx * sp * 0.7 + rnd() * 0.1, 0, fz * sp * 0.7 + rnd() * 0.1);
    },
    update(dt: number, camera: THREE.Camera) {
      clock += dt;
      now.value = clock;
      right.value.setFromMatrixColumn(camera.matrixWorld, 0);
      up.value.setFromMatrixColumn(camera.matrixWorld, 1);
    },
  };
}

export type Puffs = ReturnType<typeof makePuffs>;
