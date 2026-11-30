// The map screen's land (ui/worldmap.tsx): the district in relief, drawn by the game's renderer in
// place of the world while the map is open (the world's clock runs on meanwhile). The real heightmap
// at 512 x 512 with the survey sheet draped over it (map.ts), shaded from the north-west, its
// contours printed in brown every 10 m and bolder every 50 m as the Soviet sheets print them (the
// loading screen's ink, gfx/survey.ts), the Column a glowing pillar. It's moved by the map screen's
// gestures and always glides to where it's sent. The tilt is the relief: seen from straight above
// the land lies flat as the paper sheet (2D), and tilting it raises the land out of the sheet (2.5D,
// 3D); opened, it tilts up and rises as the view comes in. The marks are the interface's: it puts
// each pin on the screen (`draw`) and finds the land under a point (`pick`).
import { HALF, heightAt, SIZE, type World } from "@zimovye/world";
import { Fn, mix, normalGeometry, normalize, positionGeometry, texture, uv, vec3 } from "three/tsl";
import * as THREE from "three/webgpu";
import { columnMesh, inkLine } from "./survey";

/** The heightmap's vertices a side, how much its heights are raised, the lens's field of view (°). */
const N = 512,
  RAISE = 1.4,
  FOV = 35;
/** How near and far the camera comes (m), how far it tilts from straight down (rad), and its tilt
 * when opened. */
const NEAREST = 220,
  FARTHEST = 2600,
  TILT = 1.08,
  OPEN_TILT = 0.87;

/** Something marked on the map: where (map 0..1), and where it is on the screen (px), in sight or not. */
export type Pin = { u: number; v: number; x: number; y: number; on: boolean };

export function makeRelief(renderer: THREE.WebGPURenderer, world: World, sheet: HTMLCanvasElement) {
  const H = world.ground.height;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0d1116);
  const camera = new THREE.PerspectiveCamera(FOV, innerWidth / innerHeight, 5, 12000);

  // the land, the sheet draped over it
  const geo = new THREE.PlaneGeometry(SIZE, SIZE, N - 1, N - 1).rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, heightAt(H, pos.getX(i), pos.getZ(i)));
  geo.computeVertexNormals();
  const tex = new THREE.CanvasTexture(sheet);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const mat = new THREE.MeshBasicNodeMaterial();
  mat.colorNode = Fn(() => {
    // (the shade keeps the land's own slopes, so laid flat it's still a shaded sheet)
    const shade = normalize(normalGeometry)
      .dot(normalize(vec3(-0.5, 0.75, -0.45)))
      .max(0);
    const y = positionGeometry.y;
    const ink = inkLine(y.div(10), 1)
      .mul(0.28)
      .max(inkLine(y.div(50), 1.5).mul(0.6));
    const land = texture(tex, uv()).rgb.mul(shade.mul(0.75).add(0.45));
    return mix(land, vec3(0.3, 0.17, 0.08), ink);
  })();
  const land = new THREE.Mesh(geo, mat);
  land.frustumCulled = false;
  // the Column, smaller than the sky's, so the district stays in view
  const { x: cx, z: cz } = world.layout.column;
  const columnY = heightAt(H, cx, cz) - 10;
  const column = columnMesh(cx, columnY, cz);
  scene.add(land, column);

  // the view as it's wanted, and as it glides there
  const want = { x: 0, z: 0, dist: 1100, yaw: 0, tilt: OPEN_TILT };
  const now = { ...want };
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const at = new THREE.Vector3(),
    ndc = new THREE.Vector2(),
    ray = new THREE.Raycaster();
  const clampX = (v: number) => Math.min(HALF, Math.max(-HALF, v));
  /** How far the land stands out of the sheet at a tilt: flat looking straight down, whole by 0.55. */
  const raised = (tilt: number) => {
    const t = Math.min(1, Math.max(0, (tilt - 0.04) / 0.51));
    return t * t * (3 - 2 * t);
  };

  return {
    /** Opened over (x, z): the view tilts up out of the flat sheet as it comes in, the land rising. */
    open(x: number, z: number) {
      want.x = x;
      want.z = z;
      Object.assign(now, want);
      if (reduced) return;
      now.dist = want.dist * 1.35;
      now.tilt = 0;
    },
    /** A drag: the land follows the pointer; `turn` (right drag) turns it (across) and tilts it (up
     * and down), from the flat sheet to the land in relief. */
    move(dx: number, dy: number, turn: boolean) {
      if (turn) {
        want.yaw += dx * 0.005;
        want.tilt = Math.min(TILT, Math.max(0, want.tilt - dy * 0.006));
        return;
      }
      const perPx = (2 * now.dist * Math.tan((FOV * Math.PI) / 360)) / innerHeight,
        lean = 1 / Math.max(0.45, Math.cos(now.tilt));
      const c = Math.cos(now.yaw),
        s = Math.sin(now.yaw);
      now.x = want.x = clampX(want.x + (-c * dx - s * dy * lean) * perPx);
      now.z = want.z = clampX(want.z + (s * dx - c * dy * lean) * perPx);
    },
    /** The wheel: nearer or further (`dy` its delta). */
    zoom(dy: number) {
      want.dist = Math.min(FARTHEST, Math.max(NEAREST, want.dist * Math.exp(dy * 0.0015)));
    },
    /** Back over (x, z). */
    centre(x: number, z: number) {
      want.x = x;
      want.z = z;
    },
    /** Looks straight down at the flat sheet (2D), or tilts back up into the relief. */
    flat() {
      want.tilt = want.tilt > 0.05 ? 0 : OPEN_TILT;
    },
    get isFlat() {
      return want.tilt <= 0.05;
    },
    /** Which way the view faces (rad, clockwise from north). */
    get yaw() {
      return now.yaw;
    },
    /** Draws a frame, gliding toward the view wanted, and puts each of `pins` on the screen. */
    draw(dt: number, pins: Pin[]) {
      const k = reduced ? 1 : 1 - Math.exp(-dt * 9);
      now.x += (want.x - now.x) * k;
      now.z += (want.z - now.z) * k;
      now.dist += (want.dist - now.dist) * k;
      now.yaw += (want.yaw - now.yaw) * k;
      now.tilt += (want.tilt - now.tilt) * k;
      // (never quite flat, so a ray still finds the land)
      const up = raised(now.tilt),
        s = RAISE * up + 0.002;
      land.scale.y = s;
      column.scale.set(0.3, 0.3 * up + 0.01, 0.3);
      column.position.y = columnY * s;
      const ty = heightAt(H, now.x, now.z) * s,
        st = Math.sin(now.tilt);
      camera.position.set(
        now.x + Math.sin(now.yaw) * st * now.dist,
        ty + Math.cos(now.tilt) * now.dist,
        now.z + Math.cos(now.yaw) * st * now.dist,
      );
      // (up the screen is the way the view faces, even looking straight down)
      camera.up.set(-Math.sin(now.yaw), 0, -Math.cos(now.yaw));
      camera.lookAt(now.x, ty, now.z);
      if (camera.aspect !== innerWidth / innerHeight && innerWidth && innerHeight) {
        camera.aspect = innerWidth / innerHeight;
        camera.updateProjectionMatrix();
      }
      camera.updateMatrixWorld();
      for (const p of pins) {
        const x = p.u * SIZE - HALF,
          z = p.v * SIZE - HALF;
        at.set(x, heightAt(H, x, z) * s, z).project(camera);
        p.on = at.z < 1 && Math.abs(at.x) < 1.1 && Math.abs(at.y) < 1.1;
        p.x = (at.x * 0.5 + 0.5) * innerWidth;
        p.y = (0.5 - at.y * 0.5) * innerHeight;
      }
      renderer.render(scene, camera);
    },
    /** The land under the screen's point (px), on the map (0..1), or null off it. */
    pick(px: number, py: number): [number, number] | null {
      ray.setFromCamera(ndc.set((px / innerWidth) * 2 - 1, 1 - (py / innerHeight) * 2), camera);
      const o = ray.ray.origin,
        d = ray.ray.direction,
        s = land.scale.y;
      const under = (t: number) => {
        const x = o.x + d.x * t,
          z = o.z + d.z * t;
        return Math.abs(x) <= HALF && Math.abs(z) <= HALF && o.y + d.y * t <= heightAt(H, x, z) * s;
      };
      for (let t = 0, last = 0; t < 12000; last = t, t += 3) {
        if (!under(t)) continue;
        // (then halved down to where it meets the land)
        let a = last,
          b = t;
        for (let i = 0; i < 10; i++) {
          const m = (a + b) / 2;
          if (under(m)) b = m;
          else a = m;
        }
        return [(o.x + d.x * b + HALF) / SIZE, (o.z + d.z * b + HALF) / SIZE];
      }
      return null;
    },
    /** Builds its pipelines ahead, so the first opening doesn't stall. */
    warm: () => renderer.compileAsync(scene, camera),
  };
}

export type Relief = ReturnType<typeof makeRelief>;
