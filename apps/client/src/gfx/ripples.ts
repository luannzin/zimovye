// The water moves when something moves in it. A wave simulation on the GPU over the 32 m round the
// camera, 12.5 cm a cell: every body wading or swimming pushes the water aside and drags a wake, a
// foot coming down or a body going in throws a ring out, drops falling back from a splash ring the
// surface where they land, pans of ice bob and rock it. The waves run out at about a metre a second,
// reflect off the ice's edge and the banks (where the water stops, the surface is held), and the
// current carries them: a wake in the river streams away downstream. Foam is churned where the
// water's broken and drifts off with it, thinning. The surface (water.ts) reads the waves for its
// normals, its foam and the bend of the bed seen through it.
//
// The cells are a ring over the world: each world cell has a fixed slot (its coordinates modulo the
// window), so the window follows the camera without anything copied; a slot remembers which lap of
// the ring it was written for, and a slot that's come round from the other side reads as still water.
// WebGPU only: on WebGL 2 the water keeps its own ripples and nothing more.
import { HALF, LEVEL, SIZE } from "@zimovye/world";
import {
  Fn,
  float,
  floor,
  If,
  instancedArray,
  instanceIndex,
  int,
  ivec2,
  Loop,
  max,
  mix,
  select,
  smoothstep,
  textureLoad,
  uniform,
  uniformArray,
  vec2,
  vec4,
} from "three/tsl";
import * as THREE from "three/webgpu";
import { HOLES } from "./water";

/** Cells a side, metres a cell. */
const RN = 256,
  RT = 0.125;
/** Bodies stirring the water, and one-off impulses (a foot, a body going in, a drop landing). */
const STIRS = 16,
  KICKS = 24;
/** Seconds a step: the wave runs at about a metre a second at this rate. */
const STEP = 1 / 60;
/** (c dt / dx)^2 for c = 1.1 m/s */
const ALPHA = ((1.1 * STEP) / RT) ** 2;

type N1 = THREE.Node<"float">;
type N2 = THREE.Node<"vec2">;

export function makeRipples(
  renderer: THREE.WebGPURenderer,
  tex: { height: THREE.Texture; ice: THREE.Texture; level: THREE.Texture; flow: THREE.Texture },
) {
  const on = !!(renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend;
  // state: height, the height a step ago, foam, and which lap of the ring the slot was written for;
  // and the surface's slope (x, z) and foam, written each step for the surface to read, with the lap
  const sA = instancedArray(RN * RN, "vec4"),
    sB = instancedArray(RN * RN, "vec4"),
    sG = instancedArray(RN * RN, "vec4");
  /** the window's lowest corner, in world cells (whole numbers) */
  const origin = uniform(new THREE.Vector2());
  const stirData = Array.from({ length: STIRS * 2 }, () => new THREE.Vector4(0, 0, -1, 0));
  const kickData = Array.from({ length: KICKS }, () => new THREE.Vector4(0, 0, -1, 0));
  const holeData = Array.from({ length: HOLES }, () => new THREE.Vector4(0, 0, -1, 0));
  const stirs = uniformArray(stirData, "vec4"),
    kicks = uniformArray(kickData, "vec4"),
    holes = uniformArray(holeData, "vec4");

  const pmod = (x: N1, n: number) => x.sub(floor(x.div(n)).mul(n));
  /** The slot of world cell (wx, wz), and the lap it belongs to. */
  const slot = (wx: N1, wz: N1) => int(pmod(wx, RN).add(pmod(wz, RN).mul(RN)));
  const lap = (wx: N1, wz: N1) => floor(wx.div(RN)).add(floor(wz.div(RN)).mul(1000));
  const inside = (wx: N1, wz: N1) =>
    wx
      .greaterThanEqual(origin.x)
      .and(wx.lessThan(origin.x.add(RN)))
      .and(wz.greaterThanEqual(origin.y))
      .and(wz.lessThan(origin.y.add(RN)));

  /** A cell's state in `buf`, still water if it's outside the window or left over from another lap. */
  const read = (buf: typeof sA, ax: N1, az: N1) => {
    const s = buf.element(slot(ax, az)) as unknown as THREE.Node<"vec4">;
    return select(inside(ax, az).and(s.w.equal(lap(ax, az))), s, vec4(0, 0, 0, 0));
  };
  /** The level and flow maps' 4 m texel under world (x, z) metres. */
  const cell4 = (x: N1, z: N1) =>
    ivec2(
      int(
        x
          .add(HALF)
          .div(4)
          .clamp(0, LEVEL - 1),
      ),
      int(
        z
          .add(HALF)
          .div(4)
          .clamp(0, LEVEL - 1),
      ),
    );

  /** Open water at world (x, z) metres: water over the ground, no ice (but in a hole). */
  const open = (x: N1, z: N1) => {
    const t = ivec2(int(x.add(HALF).clamp(0, SIZE - 1)), int(z.add(HALF).clamp(0, SIZE - 1)));
    const g = textureLoad(tex.height, t).x;
    const lv = textureLoad(tex.level, cell4(x, z)).x;
    const ice = textureLoad(tex.ice, t).x;
    return lv.greaterThan(g.add(0.03)).and(ice.lessThan(0.004));
  };

  const step = (R: typeof sA, W: typeof sA) =>
    Fn(() => {
      const ci = float(instanceIndex.mod(RN)),
        cj = float(instanceIndex.div(RN));
      // the world cell this slot holds now
      const wx = origin.x.add(pmod(ci.sub(origin.x), RN)),
        wz = origin.y.add(pmod(cj.sub(origin.y), RN));
      const x = wx.add(0.5).mul(RT),
        z = wz.add(0.5).mul(RT);
      const myLap = lap(wx, wz);
      const get = (ax: N1, az: N1) => read(R, ax, az);
      // carried by the current: this cell's water came from upstream (bilinear over four cells)
      const fl = textureLoad(tex.flow, cell4(x, z)).xy;
      const src = vec2(wx, wz).sub(fl.mul(STEP / RT));
      const s0 = floor(src),
        f = src.sub(s0);
      const c00 = get(s0.x, s0.y),
        c10 = get(s0.x.add(1), s0.y),
        c01 = get(s0.x, s0.y.add(1)),
        c11 = get(s0.x.add(1), s0.y.add(1));
      const c = mix(mix(c00, c10, f.x), mix(c01, c11, f.x), f.y);
      const n = get(wx, wz.sub(1)).x,
        s = get(wx, wz.add(1)).x,
        e = get(wx.add(1), wz).x,
        w = get(wx.sub(1), wz).x;
      // the wave equation, damped (small waves die over a few seconds)
      const h = c.x
        .mul(2)
        .sub(c.y)
        .add(n.add(s).add(e).add(w).sub(c.x.mul(4)).mul(ALPHA))
        .mul(0.994)
        .toVar();
      const foam = c.z.mul(0.985).toVar();
      // what's in the water pushes it: a body sinks it round itself and heaps it in front as it
      // goes; a kick throws a ring out
      Loop(STIRS, ({ i }) => {
        const P = stirs.element(i.mul(2)) as unknown as THREE.Node<"vec4">,
          V = stirs.element(i.mul(2).add(1)) as unknown as THREE.Node<"vec4">;
        const d = vec2(x, z).sub(P.xy);
        const r = d.length();
        If(r.lessThan(P.z.mul(2.2)), () => {
          // the body's dent in the water, and (ahead of it, along its motion) the water it heaps up as
          // it goes: the surface is drawn toward that shape where the body is, and left to run off
          // as waves where it's been
          const inner = smoothstep(P.z, P.z.mul(0.3), r);
          const ahead = d.dot(V.xy).div(r.max(0.01));
          const ring = smoothstep(P.z.mul(2.2), P.z, r).mul(smoothstep(P.z.mul(0.6), P.z, r));
          const target = inner.mul(P.w).mul(-0.05).add(ring.mul(ahead).mul(0.018));
          h.assign(mix(h, target, inner.max(ring.mul(0.5)).mul(0.25)));
          foam.addAssign(inner.mul(V.xy.length().mul(0.05).add(P.w.mul(0.006))));
        });
      });
      Loop(KICKS, ({ i }) => {
        const K = kicks.element(i) as unknown as THREE.Node<"vec4">;
        const r = vec2(x, z).sub(K.xy).length();
        If(r.lessThan(K.z), () => {
          // (a kick below nothing is only foam: bubbles breaking the surface)
          const k = smoothstep(K.z, float(0), r);
          h.subAssign(k.mul(K.w.max(0)));
          foam.addAssign(k.mul(K.w.abs()).mul(select(K.w.lessThan(0), float(60), float(6))));
        });
      });
      // the water stops at the ice's edge and the bank: held there, the waves come back off it
      const free = select(open(x, z), float(1), float(0)).toVar();
      Loop(HOLES, ({ i }) => {
        const H = holes.element(i) as unknown as THREE.Node<"vec4">;
        If(vec2(x, z).sub(H.xy).length().lessThan(H.z), () => {
          free.assign(1);
        });
      });
      h.assign(h.clamp(-0.4, 0.4).mul(free));
      foam.assign(foam.min(1.5).mul(free));
      (W.element(instanceIndex) as unknown as THREE.Node<"vec4">).assign(vec4(h, c.x, foam, myLap));
      (sG.element(instanceIndex) as unknown as THREE.Node<"vec4">).assign(
        vec4(w.sub(e).div(RT * 2), n.sub(s).div(RT * 2), foam, myLap),
      );
    })().compute(RN * RN);
  const AtoB = step(sA, sB),
    BtoA = step(sB, sA);
  // (the dispatch's name in the H overlay: gfx/profile.ts)
  AtoB.name = BtoA.name = "ripples";

  /**
   * The waves at world `xz` for the surface: slope (x, z), foam, and how much of the simulation
   * there is there (0 outside the window: fall back to the water's own ripples).
   */
  const at = (xz: N2) => {
    const c = xz.div(RT).sub(0.5);
    const c0 = floor(c),
      f = c.sub(c0);
    const g = (ax: N1, az: N1) => read(sG, ax, az);
    const v = mix(
      mix(g(c0.x, c0.y), g(c0.x.add(1), c0.y), f.x),
      mix(g(c0.x, c0.y.add(1)), g(c0.x.add(1), c0.y.add(1)), f.x),
      f.y,
    );
    // (faded out over the window's last few metres)
    const rel = xz.div(RT).sub(origin);
    const edge = smoothstep(
      0,
      24,
      max(float(0), rel.x.min(rel.y).min(float(RN).sub(rel.x)).min(float(RN).sub(rel.y))),
    );
    return { slope: v.xy.mul(edge), foam: v.z.mul(edge), here: edge };
  };

  let acc = 0,
    pingA = true,
    nStirs = 0,
    nKicks = 0;
  const clear = (d: THREE.Vector4[], from: number) => {
    for (let i = from; i < d.length; i++) d[i].set(0, 0, -1, 0);
  };
  return {
    on,
    at,
    /** Where the holes are (ice.ts: x, z, radius, ...), so the water in them moves. */
    holes(h: Float32Array) {
      for (let i = 0; i < HOLES; i++) holeData[i].set(h[i * 4], h[i * 4 + 1], h[i * 4 + 2], 0);
    },
    /**
     * A body in the water at (x, z), `r` round, moving at (vx, vz) m/s, pressing on it `weight`
     * (0..1: a wading leg a little, a swimmer most). For this frame.
     */
    stir(x: number, z: number, r: number, vx: number, vz: number, weight: number) {
      if (nStirs >= STIRS) return;
      stirData[nStirs * 2].set(x, z, r, weight);
      stirData[nStirs * 2 + 1].set(vx, vz, 0, 0);
      nStirs++;
    },
    /**
     * A blow on the water at (x, z): a ring `r` across, `amp` metres deep (below nothing: only
     * foam, bubbles breaking the surface). For the next step.
     */
    kick(x: number, z: number, r: number, amp: number) {
      if (nKicks >= KICKS) return;
      kickData[nKicks].set(x, z, r, amp);
      nKicks++;
    },
    /** Steps the water (at 60 a second, at most two a frame) round `at`. */
    update(dt: number, at: THREE.Vector3) {
      if (!on) return;
      origin.value.set(Math.floor(at.x / RT) - RN / 2, Math.floor(at.z / RT) - RN / 2);
      acc = Math.min(acc + dt, STEP * 2);
      while (acc >= STEP) {
        acc -= STEP;
        clear(stirData, nStirs * 2);
        renderer.compute(pingA ? AtoB : BtoA);
        pingA = !pingA;
        // (kicks land once; bodies stay until the next frame says where they are)
        nKicks = 0;
        clear(kickData, 0);
      }
      nStirs = 0;
    },
  };
}

export type Ripples = ReturnType<typeof makeRipples>;
