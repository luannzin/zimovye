// The loading screen (DESIGN.md, The world is the menu): the district raised while it's built. A
// coarse look at the land (world/src/index.ts `survey`) starts as a flat surveyor's grid in the dark;
// from the village's fire outward a front runs to the horizon, and behind it the land rises into
// place, its contour lines inked in frost, a line of ember heat at the front itself; further behind,
// the snow settles over it. The Column burns on the northern horizon from the first frame. The
// camera starts at the fire looking north and cranes up and back as the front runs out, so the whole
// district is under it by the end. How far the front has run follows the real build, never ahead of
// it, eased over at least SHOW seconds so it runs out rather than jumps; the menu comes the moment
// the world is built, wherever the front has got to.
import { SIZE, type Survey } from "@zimovye/world";
import {
  abs,
  attribute,
  cameraPosition,
  exp,
  Fn,
  float,
  fract,
  fwidth,
  max,
  mix,
  normalize,
  positionGeometry,
  positionLocal,
  positionWorld,
  sin,
  smoothstep,
  time,
  uniform,
  varying,
  vec2,
  vec3,
} from "three/tsl";
import * as THREE from "three/webgpu";

/** How far the front runs (metres from the fire), to past the farthest corner. */
const REACH = 1750;
/** The fewest seconds the land takes to be raised once the title is up. */
const SHOW = 9;
/** How far behind the front the land takes to rise, and the snow to settle (m). */
const RISE = 150,
  SNOW = [260, 620];

const easeInOut = (t: number) => 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, t)));
const easeOut = (t: number) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3;

/** A line where `v` crosses a whole number, `w` pixels wide (the contours; the map's too). */
export const inkLine = (v: THREE.Node<"float">, w: number) =>
  float(1).sub(smoothstep(0, fwidth(v).mul(w), abs(fract(v.sub(0.5)).sub(0.5))));

/**
 * The Column, standing on (x, y, z): a trunk over the fires spreading into an anvil, lit from
 * beneath, soft at its edges (the map's too, smaller).
 */
export function columnMesh(x: number, y: number, z: number) {
  const geo = new THREE.CylinderGeometry(1, 1, 1, 48, 24, true);
  const m = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const g = positionGeometry;
  const t = g.y.add(0.5);
  const r = float(60)
    .add(t.mul(50))
    .add(smoothstep(0.7, 1, t).mul(380));
  m.positionNode = vec3(g.x.mul(r).add(t.mul(t).mul(140)), t.mul(1400), g.z.mul(r));
  const view = normalize(cameraPosition.sub(positionWorld));
  const facing = abs(normalize(vec3(g.x, 0, g.z)).dot(normalize(vec3(view.x, 0, view.z))));
  const flick = sin(time.mul(1.3))
    .mul(0.08)
    .add(sin(time.mul(3.1).add(t.mul(9))).mul(0.06))
    .add(0.9);
  m.colorNode = mix(vec3(1.0, 0.36, 0.09).mul(1.4), vec3(0.18, 0.1, 0.07), smoothstep(0.0, 0.55, t))
    .mul(facing.pow(1.5))
    .mul(float(1).sub(smoothstep(0.85, 1, t)))
    .mul(flick);
  const col = new THREE.Mesh(geo, m);
  col.position.set(x, y, z);
  col.frustumCulled = false;
  return col;
}

export function makeSurvey(renderer: THREE.WebGPURenderer, s: Survey) {
  const { n, height } = s;
  const [ox, oz] = s.fire;
  const COLUMN = s.column;
  const step = SIZE / (n - 1);
  /** the coarse height at (x, z), bilinear */
  const hAt = (x: number, z: number) => {
    const fx = Math.min(n - 1.001, Math.max(0, (x + SIZE / 2) / step)),
      fz = Math.min(n - 1.001, Math.max(0, (z + SIZE / 2) / step));
    const i = Math.floor(fx),
      j = Math.floor(fz),
      u = fx - i,
      v = fz - j;
    const a = height[j * n + i],
      b = height[j * n + i + 1],
      c = height[(j + 1) * n + i],
      d = height[(j + 1) * n + i + 1];
    return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
  };
  const oy = hAt(ox, oz);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(52, innerWidth / innerHeight, 1, 9000);
  const front = uniform(0),
    snowAt = uniform(0);

  // the sky, and the air everything fades into: a dark cold band at the horizon, the Column's glow
  // low in the north
  const colDir = new THREE.Vector2(COLUMN.x - ox, COLUMN.z - oz).normalize();
  const sky = (dir: THREE.Node<"vec3">) => {
    const up = dir.y;
    const band = mix(vec3(0.03, 0.037, 0.05), vec3(0.003, 0.004, 0.006), smoothstep(0.0, 0.45, up));
    const below = mix(band, vec3(0.004, 0.005, 0.006), smoothstep(0.0, -0.25, up));
    const toward = max(0, normalize(vec2(dir.x, dir.z)).dot(vec2(colDir.x, colDir.y)));
    const glow = toward.pow(24).mul(exp(abs(up.sub(0.03)).mul(-9)));
    return below.add(vec3(1.0, 0.34, 0.08).mul(glow.mul(0.32)));
  };
  {
    const m = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false });
    m.colorNode = sky(normalize(positionLocal));
    const dome = new THREE.Mesh(new THREE.SphereGeometry(8000, 32, 16), m);
    dome.renderOrder = -1;
    dome.onBeforeRender = () => dome.position.copy(camera.position);
    scene.add(dome);
  }

  // the land: the grid's rows are the survey's (z = j * step - SIZE / 2, as rotated)
  {
    const geo = new THREE.PlaneGeometry(SIZE, SIZE, n - 1, n - 1).rotateX(-Math.PI / 2);
    const normal = new Float32Array(n * n * 3);
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const hx = height[j * n + Math.min(i + 1, n - 1)] - height[j * n + Math.max(i - 1, 0)];
        const hz = height[Math.min(j + 1, n - 1) * n + i] - height[Math.max(j - 1, 0) * n + i];
        const l = Math.hypot(hx, 2 * step, hz);
        normal.set([-hx / l, (2 * step) / l, -hz / l], (j * n + i) * 3);
      }
    geo.setAttribute("h", new THREE.BufferAttribute(height, 1));
    geo.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
    const m = new THREE.MeshBasicNodeMaterial();
    const g = positionGeometry;
    const d = g.xz.sub(vec2(ox, oz)).length();
    const behind = front.sub(d);
    // risen behind the front, with a little overshoot as it settles (an ease-out-back)
    const k = smoothstep(0, RISE, behind);
    const q = k.sub(1);
    const lift = q.mul(q).mul(q.mul(2.2).add(1.2)).add(1);
    const y = attribute("h", "float").sub(oy).mul(lift).add(oy);
    m.positionNode = vec3(g.x, y, g.z);
    const Y = varying(y),
      B = varying(behind),
      K = varying(k),
      D = varying(d);
    const N = varying(attribute("normal", "vec3"));
    m.colorNode = Fn(() => {
      const nrm = normalize(mix(vec3(0, 1, 0), N, K));
      const shade = nrm
        .dot(normalize(vec3(-0.45, 0.55, 0.35)))
        .mul(0.5)
        .add(0.5);
      const minor = inkLine(Y.div(10), 1.1),
        major = inkLine(Y.div(50), 1.6);
      const P = positionWorld;
      const grid = max(inkLine(P.x.div(64), 1), inkLine(P.z.div(64), 1));
      // ahead of the front: the plan, a faint grid on the flat dark, fading out ahead
      const plan = vec3(0.32, 0.38, 0.44)
        .mul(grid.mul(0.22))
        .mul(smoothstep(-700, 0, B));
      // behind it: relief in the dark, the contours inked in frost
      const relief = vec3(0.012, 0.016, 0.022)
        .mul(shade.mul(1.6).add(0.3))
        .add(vec3(0.55, 0.64, 0.72).mul(minor.mul(0.22).add(major.mul(0.55))));
      // further behind: the snow settles over it, white on what faces up, the rock dark on the steep
      const snowK = smoothstep(SNOW[0], SNOW[1], snowAt.sub(D));
      const snowy = mix(vec3(0.05, 0.055, 0.06), vec3(0.42, 0.47, 0.53), smoothstep(0.6, 0.88, nrm.y))
        .mul(shade.mul(0.8).add(0.35))
        .add(vec3(0.5, 0.58, 0.66).mul(major.mul(0.12)));
      const land = mix(relief, snowy, snowK);
      const ground = mix(plan, land, smoothstep(-2, 6, B));
      // the front: a thin frost line on a band of ember heat
      const heat = vec3(1.0, 0.38, 0.1)
        .mul(exp(abs(B).mul(-0.06)).mul(0.9))
        .add(vec3(0.9, 0.95, 1.0).mul(exp(abs(B).mul(-0.9)).mul(0.8)));
      // the fire it all starts from, and the Column's fires lighting the land under them
      const spark = vec3(1.0, 0.45, 0.12).mul(exp(D.mul(-0.25)).mul(sin(time.mul(5)).mul(0.25).add(1.2)));
      const under = vec3(1.0, 0.3, 0.06).mul(
        exp(
          P.xz
            .sub(vec2(COLUMN.x, COLUMN.z))
            .length()
            .mul(-1 / 160),
        ).mul(0.5),
      );
      const lit = ground
        .add(heat.mul(smoothstep(-60, 0, B)))
        .add(spark)
        .add(under.mul(K));
      // the air: everything far fades into the sky behind it
      const toEye = positionWorld.sub(cameraPosition);
      const fog = float(1).sub(exp(toEye.length().mul(-1 / 1500)));
      return mix(lit, sky(normalize(toEye)), fog);
    })();
    const land = new THREE.Mesh(geo, m);
    land.frustumCulled = false;
    scene.add(land);
  }

  scene.add(columnMesh(COLUMN.x, hAt(COLUMN.x, COLUMN.z) - 30, COLUMN.z));

  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  // the camera: from the fire looking north at the Column, craning up and back over the district
  const north = new THREE.Vector3(colDir.x, 0, colDir.y);
  const side = new THREE.Vector3(-north.z, 0, north.x);
  const eye = new THREE.Vector3(),
    look = new THREE.Vector3();
  let clock = 0,
    shown = -1;

  /** Draws a frame; `progress`: how far the build has got, 0..1. */
  function frame(dt: number, progress: number) {
    clock += dt;
    if (shown >= 0) shown += dt;
    // the front: no further than the build has got, and no faster than SHOW allows
    const allowed = progress >= 1 ? 1 : 0.12 + 0.82 * progress;
    const paced = shown < 0 ? 0 : easeOut(shown / SHOW);
    const target = REACH * Math.min(allowed, paced);
    front.value += Math.max(0, target - front.value) * (1 - Math.exp(-dt * 1.4));
    snowAt.value += Math.max(0, front.value - snowAt.value) * (1 - Math.exp(-dt * 0.9));
    // the crane: up and back as the front runs out, turning a little, breathing
    const e = reduced ? 1 : easeInOut(front.value / (REACH * 0.8));
    const turn = reduced ? 0 : Math.sin(clock * 0.05) * 0.25 + e * 0.35;
    const back = 10 + 430 * e,
      up = 2.6 + 250 * e;
    const c = Math.cos(turn),
      sn = Math.sin(turn);
    const fx = north.x * c + side.x * sn,
      fz = north.z * c + side.z * sn;
    eye.set(ox - fx * back, 0, oz - fz * back);
    eye.y = Math.max(oy + up, hAt(eye.x, eye.z) + 3 + 9 * e) + (reduced ? 0 : Math.sin(clock * 0.4) * 1.2);
    look.set(ox + fx * (240 + 260 * e), oy + 18 - 40 * e, oz + fz * (240 + 260 * e));
    camera.position.copy(eye);
    camera.lookAt(look);
    // (the window's resizes are the game's to follow once it's built: until then, here)
    if (camera.aspect !== innerWidth / innerHeight && innerWidth && innerHeight) {
      camera.aspect = innerWidth / innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(innerWidth, innerHeight, false);
    }
    renderer.render(scene, camera);
  }

  return {
    frame,
    /** The title is up: the land starts to rise. */
    reveal() {
      if (shown < 0) shown = 0;
    },
    dispose() {
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          (o.material as THREE.Material).dispose();
        }
      });
    },
  };
}

export type SurveyView = ReturnType<typeof makeSurvey>;
