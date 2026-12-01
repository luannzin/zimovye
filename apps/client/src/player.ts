// First person on foot. The body is a vertical capsule that walks on the heightmap, stands on rocks,
// rubble and wall tops, slides around trunks and stone, and is pushed out of the Hollow's rock by its
// distance field. Movement runs in short substeps so nothing thin can be walked through.
//
// On the water (world: river.ts, ice.ts): the ice is stood on, and slick (a step takes longer to
// start and stop, the wind's shove carries further); open water is waded, slower the deeper, the
// current pushing at the legs; past chest deep the body swims, low in it, carried by the current.
// From the water the ice is a wall: climbing out takes a few heaves on its edge (quicker with a
// hand from someone standing by it), and an edge too thin breaks away under them.
import { BLOCK, caveAt, HALF, heightAt, type World, wellAt } from "@zimovye/world";
import * as THREE from "three/webgpu";

const R = 0.38,
  EYE = 1.62,
  // over the shoulder, after Crimson Desert's framing (refs/crimson-desert/white-mountains-cliff-*.webp)
  // but with the whole body in frame: close behind, a little above the head and to the right, so
  // the body stands just left of centre and low, the feet just above the bottom edge when looking
  // level, with the world it faces above it
  BACK = 3.5,
  SIDE = 0.5,
  RISE = 0.26,
  STEP = 0.5,
  CELL = 8,
  NC = (HALF * 2) / CELL,
  /** past this deep the body swims, this far under the surface */
  SWIM = 1.3,
  FLOAT = 1.22;

/** The water as the body meets it (ice.ts). */
export type PlayerWater = {
  /** at (x, z) into `out`: level (-1000 dry), ice thickness (m, 0 open), depth (m), current x, z (m/s) */
  at(x: number, z: number, out: Float32Array): Float32Array;
  /** a heave on the ice's edge at (x, z) from the water: true when it holds (else it broke away) */
  edge(x: number, z: number): boolean;
  /** how much faster a climb out goes (a hand from someone standing by: 1 alone) */
  help(): number;
  /** how stiff the clothes are, frozen wet (0..1: slows every step) */
  stiff(): number;
};

type Obstacles = {
  /** circles: x, z, radius, top (Infinity: a trunk) */
  circles: Float32Array;
  /** cell index -> circle ids and block ids */
  cells: Map<number, { c: number[]; b: number[] }>;
};

function index(w: World): Obstacles {
  const list: number[] = [];
  const add = (k: keyof World["props"], r: number, top: (y: number, s: number) => number) => {
    const p = w.props[k];
    for (let i = 0; i < p.length; i += 5) list.push(p[i], p[i + 2], r * p[i + 4], top(p[i + 1], p[i + 4]));
  };
  add("oak", 0.75, () => Infinity);
  add("pine", 0.35, () => Infinity);
  add("dead", 0.4, () => Infinity);
  add("rock", 1.05, (y, s) => y + 0.7 * s);
  add("crag", 1.7, (y, s) => y + 0.75 * s);
  add("stone", 0.55, () => Infinity);
  const circles = new Float32Array(list);
  const cells = new Map<number, { c: number[]; b: number[] }>();
  const cell = (cx: number, cz: number) => {
    const k = cz * NC + cx;
    let e = cells.get(k);
    if (!e) {
      e = { c: [], b: [] };
      cells.set(k, e);
    }
    return e;
  };
  const span = (x: number, z: number, r: number, f: (e: { c: number[]; b: number[] }) => void) => {
    for (let cz = Math.floor((z - r + HALF) / CELL); cz <= Math.floor((z + r + HALF) / CELL); cz++)
      for (let cx = Math.floor((x - r + HALF) / CELL); cx <= Math.floor((x + r + HALF) / CELL); cx++)
        f(cell(cx, cz));
  };
  for (let i = 0; i < circles.length / 4; i++)
    span(circles[i * 4], circles[i * 4 + 1], circles[i * 4 + 2], (e) => e.c.push(i));
  const B = w.solid;
  for (let i = 0; i < B.length / BLOCK; i++) {
    if (!B[i * BLOCK + 8]) continue;
    const o = i * BLOCK,
      r = Math.hypot(B[o + 3], B[o + 5]) / 2;
    span(B[o], B[o + 2], r, (e) => e.b.push(i));
  }
  return { circles, cells };
}

/**
 * `canRun`: whether the body has the breath for it (body.ts); `footing`: how much fresh snow is in
 * the way of the next step, 0..1 (it slows the walk to a trudge); `pressed`: how far the snow under
 * the feet is pressed down, metres (the feet stand on the trench's floor: trails.ts).
 */
export function makePlayer(
  world: World,
  camera: THREE.PerspectiveCamera,
  dom: HTMLElement,
  canRun: () => boolean,
  footing: (dx: number, dz: number) => number,
  pressed: () => number,
  /** the wind on a body at (x, z): m/s along x and z into `out` (its gusts, less in a wall's lee) */
  blow: (x: number, z: number, out: Float32Array) => void,
  waters: PlayerWater,
) {
  const obs = index(world);
  const pos = new THREE.Vector3(world.spawn[0], world.spawn[1], world.spawn[2]);
  const vel = new THREE.Vector3();
  let yaw = 0,
    pitch = 0,
    onGround = false,
    fly = false,
    running = false,
    bob = 0,
    breath = 0,
    // the view: 0 through your own eyes, 1 over your shoulder (V), eased between. Over the shoulder
    // first: it's where the menu's camera lands (stage.ts)
    behind = 1,
    wantBehind = true;
  const keys = new Set<string>();
  // the ruins' solid stones and the village's walls (world: index.ts)
  const B = world.solid;

  addEventListener("keydown", (e) => {
    keys.add(e.code);
    if (e.code === "KeyV" && e.shiftKey) fly = !fly;
    else if (e.code === "KeyV" && !e.repeat) wantBehind = !wantBehind;
  });
  addEventListener("keyup", (e) => keys.delete(e.code));
  addEventListener("blur", () => keys.clear());
  let drag = false;
  dom.addEventListener("mousedown", () => (drag = true));
  addEventListener("mouseup", () => (drag = false));
  dom.addEventListener("mousemove", (e) => {
    if (document.pointerLockElement !== dom && !drag) return;
    yaw -= e.movementX * 0.0022;
    pitch = Math.max(-1.5, Math.min(1.5, pitch - e.movementY * 0.0022));
  });

  /** The snow's surface at (x, z): the ground, down into a tree well round a big spruce. */
  const W = world.wells;
  const surface = (x: number, z: number) =>
    heightAt(world.ground.height, x, z) - wellAt(W.wells, W.grid, x, z);

  const wq = new Float32Array(5);
  /** Highest thing to stand on under (x, z) that the feet at y can step onto. */
  function ground(x: number, z: number, y: number) {
    let g = surface(x, z);
    waters.at(x, z, wq);
    if (wq[0] > g + 0.02) {
      // on the ice (unless in the water under its edge: from there it's climbed, not stepped onto),
      // swimming low in deep open water, wading on the bed in the shallows
      if (wq[1] > 0) {
        if (!(y < wq[0] - 0.3)) g = wq[0] + 0.03;
      } else if (wq[2] > SWIM) g = wq[0] - FLOAT;
    }
    const e = obs.cells.get(Math.floor((z + HALF) / CELL) * NC + Math.floor((x + HALF) / CELL));
    if (!e) return g;
    for (const i of e.c) {
      const top = obs.circles[i * 4 + 3];
      if (top === Infinity || top > y + STEP || top <= g) continue;
      if (Math.hypot(x - obs.circles[i * 4], z - obs.circles[i * 4 + 1]) < obs.circles[i * 4 + 2] * 0.85)
        g = top;
    }
    for (const i of e.b) {
      const o = i * BLOCK,
        top = B[o + 1] + B[o + 4] / 2;
      if (top > y + STEP || top <= g) continue;
      const c = Math.cos(-B[o + 6]),
        s = Math.sin(-B[o + 6]),
        dx = x - B[o],
        dz = z - B[o + 2];
      const lx = dx * c - dz * s,
        lz = dx * s + dz * c;
      if (Math.abs(lx) < B[o + 3] / 2 + 0.1 && Math.abs(lz) < B[o + 5] / 2 + 0.1) g = top;
    }
    return g;
  }

  /** Pushes the body out of trunks, stones and walls it can't step onto. */
  function push() {
    const e = obs.cells.get(Math.floor((pos.z + HALF) / CELL) * NC + Math.floor((pos.x + HALF) / CELL));
    if (!e) return;
    for (const i of e.c) {
      const top = obs.circles[i * 4 + 3];
      if (top <= pos.y + STEP) continue;
      const dx = pos.x - obs.circles[i * 4],
        dz = pos.z - obs.circles[i * 4 + 1],
        d = Math.hypot(dx, dz),
        m = obs.circles[i * 4 + 2] + R;
      if (d < m && d > 1e-4) {
        pos.x += (dx / d) * (m - d);
        pos.z += (dz / d) * (m - d);
      }
    }
    for (const i of e.b) {
      const o = i * BLOCK,
        top = B[o + 1] + B[o + 4] / 2,
        bottom = B[o + 1] - B[o + 4] / 2;
      if (top <= pos.y + STEP || bottom > pos.y + 1.8) continue;
      const yawB = B[o + 6],
        c = Math.cos(-yawB),
        s = Math.sin(-yawB),
        dx = pos.x - B[o],
        dz = pos.z - B[o + 2];
      const lx = dx * c - dz * s,
        lz = dx * s + dz * c,
        hx = B[o + 3] / 2,
        hz = B[o + 5] / 2;
      const qx = Math.max(-hx, Math.min(hx, lx)),
        qz = Math.max(-hz, Math.min(hz, lz));
      let ox = lx - qx,
        oz = lz - qz;
      const d = Math.hypot(ox, oz);
      if (d >= R) continue;
      if (d < 1e-4) {
        // inside: leave by the nearest face
        const ex = hx - Math.abs(lx),
          ez = hz - Math.abs(lz);
        if (ex < ez) {
          ox = Math.sign(lx) * (ex + R);
          oz = 0;
        } else {
          oz = Math.sign(lz) * (ez + R);
          ox = 0;
        }
      } else {
        ox = (ox / d) * (R - d);
        oz = (oz / d) * (R - d);
      }
      const cr = Math.cos(yawB),
        sr = Math.sin(yawB);
      pos.x += ox * cr - oz * sr;
      pos.z += ox * sr + oz * cr;
    }
  }

  /** Out of the Hollow's rock, along the field's gradient. Returns true when standing on it. */
  function rock() {
    let standing = false;
    for (const up of [0.45, 1.0, 1.45]) {
      const x = pos.x,
        y = pos.y + up,
        z = pos.z;
      const d = caveAt(world.field, x, y, z);
      if (d >= R + 0.1) continue;
      const e = 0.4;
      let gx = caveAt(world.field, x + e, y, z) - caveAt(world.field, x - e, y, z);
      let gy = caveAt(world.field, x, y + e, z) - caveAt(world.field, x, y - e, z);
      let gz = caveAt(world.field, x, y, z + e) - caveAt(world.field, x, y, z - e);
      const l = Math.hypot(gx, gy, gz);
      if (l < 1e-5) continue;
      gx /= l;
      gy /= l;
      gz /= l;
      const m = R + 0.1 - d;
      pos.x += gx * m;
      pos.y += gy * m;
      pos.z += gz * m;
      const vn = vel.x * gx + vel.y * gy + vel.z * gz;
      if (vn < 0) {
        vel.x -= gx * vn;
        vel.y -= gy * vn;
        vel.z -= gz * vn;
      }
      if (gy > 0.55 && up < 0.5) standing = true;
    }
    return standing;
  }

  const fwd = new THREE.Vector3(),
    right = new THREE.Vector3(),
    head = new THREE.Vector3(),
    look = new THREE.Vector3(),
    eye = new THREE.Vector3(),
    // what the camera over the shoulder hangs from: the head, followed a beat late
    pivot = new THREE.Vector3(Number.NaN, 0, 0);
  let deep = 0,
    sunk = 0,
    moving = 0,
    camReach = BACK,
    // how much of a run the framing has taken up, 0..1
    pace = 0,
    // the wind: its speed last frame, a gust's extra shove (m/s, dying away), the wait before another,
    // and the drag it puts on the body (m/s along x and z: the feet slide, they don't walk)
    gale = 0,
    stagger = 0,
    braced = 0,
    slideX = 0,
    slideZ = 0,
    // the water: swimming, how deep the wading is (m), the ice underfoot (m), the current on the body
    // (m/s), a climb out in progress (0..1) and the wait to the next heave, pressed against the ice's
    // edge from the water (and where), being dragged under it (0..1), the last landing's speed
    swimming = false,
    wade = 0,
    onIce = 0,
    flowX = 0,
    flowZ = 0,
    climb = 0,
    heave = 0,
    atEdge = false,
    edgeX = 0,
    edgeZ = 0,
    dragged = 0,
    landing = 0,
    climbedOut = false;
  const air = new Float32Array(2);

  /** Whether a point (the camera) is inside a trunk, a stone or a wall, with a margin. */
  function inside(p: THREE.Vector3) {
    const e = obs.cells.get(Math.floor((p.z + HALF) / CELL) * NC + Math.floor((p.x + HALF) / CELL));
    if (!e) return false;
    for (const i of e.c) {
      if (obs.circles[i * 4 + 3] < p.y) continue;
      if (Math.hypot(p.x - obs.circles[i * 4], p.z - obs.circles[i * 4 + 1]) < obs.circles[i * 4 + 2] + 0.3)
        return true;
    }
    for (const i of e.b) {
      const o = i * BLOCK;
      if (Math.abs(p.y - B[o + 1]) > B[o + 4] / 2 + 0.2) continue;
      const c = Math.cos(-B[o + 6]),
        s = Math.sin(-B[o + 6]),
        dx = p.x - B[o],
        dz = p.z - B[o + 2];
      if (Math.abs(dx * c - dz * s) < B[o + 3] / 2 + 0.2 && Math.abs(dx * s + dz * c) < B[o + 5] / 2 + 0.2)
        return true;
    }
    return false;
  }
  function update(dt: number, active: boolean) {
    const k = (c: string) => (active && keys.has(c) ? 1 : 0);
    fwd.set(-Math.sin(yaw), 0, -Math.cos(yaw));
    right.set(Math.cos(yaw), 0, -Math.sin(yaw));
    const mx = k("KeyD") - k("KeyA"),
      mz = k("KeyW") - k("KeyS");
    const run = (k("ShiftLeft") || k("ShiftRight")) && (fly || canRun());
    if (fly) {
      const sp = run ? 60 : 18;
      pos.addScaledVector(fwd, mz * sp * dt).addScaledVector(right, mx * sp * dt);
      pos.y += (k("Space") - k("KeyC")) * sp * dt + mz * Math.sin(pitch) * sp * dt;
      vel.set(0, 0, 0);
    } else {
      // the water at the feet
      waters.at(pos.x, pos.z, wq);
      const level = wq[0];
      const inWater = level > -100 && pos.y < level - 0.25;
      swimming = inWater && wq[1] === 0 && wq[2] > SWIM - 0.05;
      wade = inWater && !swimming ? Math.min(1.3, level - pos.y) : 0;
      onIce = !inWater && wq[1] > 0 && pos.y >= level - 0.05 && pos.y < level + 0.2 ? wq[1] : 0;
      flowX = inWater ? wq[3] : 0;
      flowZ = inWater ? wq[4] : 0;
      const stiff = waters.stiff();
      const len = Math.hypot(mx, mz) || 1;
      const dx = (fwd.x * mz + right.x * mx) / len,
        dz = (fwd.z * mz + right.z * mx) / len;
      // down in a tree well the snow is loose: the walls' slope here (rising outward) and how deep
      const dip = wellAt(W.wells, W.grid, pos.x, pos.z);
      let ox = 0,
        oz = 0,
        wall = 0;
      if (dip > 0.02) {
        ox =
          (wellAt(W.wells, W.grid, pos.x - 0.2, pos.z) - wellAt(W.wells, W.grid, pos.x + 0.2, pos.z)) / 0.4;
        oz =
          (wellAt(W.wells, W.grid, pos.x, pos.z - 0.2) - wellAt(W.wells, W.grid, pos.x, pos.z + 0.2)) / 0.4;
        wall = Math.hypot(ox, oz);
        if (wall > 1e-4) {
          ox /= wall;
          oz /= wall;
        }
      }
      // a walk at a walker's pace and a run at a runner's (the body's clips are motion capture: these
      // keep its feet from sliding). Deep snow takes half of either; a trodden trail or a road gives
      // it back (footing reads the snow a stride ahead, where the next step goes); a well's loose
      // snow holds like the deepest drift
      deep +=
        ((onGround
          ? Math.max(footing(mx || mz ? dx : 0, mx || mz ? dz : 0), Math.min(1, dip / 0.45))
          : deep) -
          deep) *
        Math.min(1, dt * 3);
      // and each step is pulled out of the drift: the pace surges as a foot lands and sags as the
      // other drags through
      const surge = 1 - 0.25 * deep * (0.5 + 0.5 * Math.cos(bob * 2));
      // each way at the pace its clip was captured at, so the feet keep to the ground: forward 1.6 m/s
      // (4.3 running), back 1.05 (no running back), a sidestep 1.65 (4.3 running)
      const ahead = mz > 0 ? (run ? 4.3 : 1.6) : mz < 0 ? 1.05 : 0;
      const aside = run && mz >= 0 ? 4.3 : 1.65;
      const pace = mz && mx ? (ahead + aside) / 2 : mz ? ahead : aside;
      // the wind leans on the body: a headwind holds the walk back and a following one helps it; past
      // a strong blow the body is dragged downwind, the feet sliding where they stand (never walked:
      // `slide` is apart from the walk, so the legs don't step for it), a little more as a hard gust
      // comes on. Gently: a blizzard's gusts slide you a hand's breadth or two a second. The lee of a
      // wall keeps it off (`blow`); a drift round the legs holds them.
      blow(pos.x, pos.z, air);
      const gust = Math.hypot(air[0], air[1]);
      const ux = gust > 1e-3 ? air[0] / gust : 0,
        uz = gust > 1e-3 ? air[1] / gust : 0;
      const hard = Math.min(1, Math.max(0, (gust - 4) / 9));
      const against = mx || mz ? -(dx * ux + dz * uz) : 0;
      const into = 1 - 0.22 * hard * Math.max(0, against) + 0.06 * hard * Math.max(0, -against);
      let shove = active && onGround ? Math.max(0, gust - 6) ** 2 * 0.006 * (1 - 0.7 * deep) : 0;
      braced = Math.max(0, braced - dt);
      if (active && onGround && gust > 11 && (gust - gale) / Math.max(dt, 1e-3) > 3 && braced === 0) {
        stagger = 0.2 + Math.random() * 0.15;
        braced = 4;
      }
      gale = gust;
      stagger *= Math.exp(-dt * 2);
      shove += stagger;
      // on bare ice nothing holds the feet: the same gust slides the body much further
      if (onIce) shove *= 2.6;
      if (inWater) shove = 0;
      // (eased: the drag takes hold and lets go over a second)
      const ease = Math.min(1, dt * 1.5);
      slideX += (ux * shove - slideX) * ease;
      slideZ += (uz * shove - slideZ) * ease;
      // wading, the deeper the slower; swimming, a slow crawl; frozen clothes stiffen every step
      const speed = swimming
        ? (run ? 1.15 : 0.75) * into
        : pace * (1 - 0.5 * deep) * (1 - 0.55 * Math.min(1, wade / 1.1)) * surge * into * (1 - 0.22 * stiff);
      // and the current carries what's in it: the legs in a ford, the whole body swimming (hard
      // swimming holds against a river's run, barely)
      let wx = dx * speed + flowX * (swimming ? 0.55 : wade * 0.4),
        wz = dz * speed + flowZ * (swimming ? 0.55 : wade * 0.4);
      // the well's walls give under a foot going up them and slide back to the trunk: walking out of
      // a deep one stalls halfway (run, or jump, to scramble out)
      if (wall > 0.1 && onGround) {
        const up = wx * ox + wz * oz;
        if (up > 0) {
          const give = Math.min(0.75, wall * 0.85) * up;
          wx -= ox * give;
          wz -= oz * give;
        }
        wx -= ox * wall * 0.4;
        wz -= oz * wall * 0.4;
      }
      // starting, stopping and turning are slow in a drift (the snow holds the legs), slower on bare
      // ice (nothing does), and in the water
      const acc = onGround ? 14 * (1 - 0.65 * deep) * (onIce ? 0.2 : 1) * (inWater ? 0.35 : 1) : 2.5;
      vel.x += (wx - vel.x) * Math.min(1, acc * dt);
      vel.z += (wz - vel.z) * Math.min(1, acc * dt);
      vel.y -= 22 * dt;
      if (onGround && k("Space") && !inWater) {
        vel.y = 6.4;
        onGround = false;
      }
      const n = Math.ceil(((Math.hypot(vel.x, vel.y, vel.z) + Math.hypot(slideX, slideZ)) * dt) / 0.25) || 1;
      const was = onGround,
        falling = Math.max(0, -vel.y);
      onGround = false;
      atEdge = false;
      for (let i = 0; i < n; i++) {
        const px = pos.x,
          pz = pos.z;
        pos.addScaledVector(vel, dt / n);
        pos.x += (slideX * dt) / n;
        pos.z += (slideZ * dt) / n;
        push();
        // from the water, the ice's edge is a wall (climbed, below)
        if (inWater && waters.at(pos.x, pos.z, wq)[1] > 0) {
          edgeX = pos.x;
          edgeZ = pos.z;
          pos.x = px;
          pos.z = pz;
          atEdge = true;
        }
        if (rock()) onGround = true;
        const g = ground(pos.x, pos.z, pos.y);
        if (pos.y <= g + 0.02 || (was && vel.y <= 0 && pos.y - g < 0.4)) {
          pos.y = g;
          if (vel.y < 0) vel.y = 0;
          onGround = true;
        }
      }
      landing = onGround && !was ? falling : 0;
      // climbing out: heaving on the edge, pressed into it; a heave on ice too thin breaks it away
      // (ice.ts widens the hole) and the climb starts again further on
      climbedOut = false;
      if (atEdge && (mx || mz)) {
        heave -= dt;
        if (heave <= 0) {
          heave = 0.6;
          if (!waters.edge(edgeX, edgeZ)) climb = 0;
        }
        climb += (dt / 2.6) * waters.help();
        if (climb >= 1) {
          const ex = edgeX - pos.x,
            ez = edgeZ - pos.z,
            el = Math.hypot(ex, ez) || 1;
          pos.x = edgeX + (ex / el) * 0.45;
          pos.z = edgeZ + (ez / el) * 0.45;
          pos.y = waters.at(pos.x, pos.z, wq)[0] + 0.03;
          vel.set(0, 0, 0);
          climb = 0;
          climbedOut = true;
        }
      } else climb = Math.max(0, climb - dt * 0.6);
      // pinned by the current against the ice downstream of a hole and doing nothing about it (not
      // heaving at the edge, not swimming off it), the body is dragged under
      const cur = Math.hypot(flowX, flowZ);
      const into2 = atEdge ? ((edgeX - pos.x) * flowX + (edgeZ - pos.z) * flowZ) / Math.max(cur, 1e-3) : 0;
      dragged =
        atEdge && cur > 0.55 && into2 > 0 && !(mx || mz)
          ? Math.min(1, dragged + dt * 0.3 * (cur - 0.35))
          : Math.max(0, dragged - dt * 0.6);
      pos.x = Math.max(-HALF + 40, Math.min(HALF - 40, pos.x));
      pos.z = Math.max(-HALF + 40, Math.min(HALF - 40, pos.z));
      moving = Math.hypot(vel.x, vel.z);
      // a step every half turn of `bob`; in deep snow the stride is short (trails.ts) and each step a
      // high, slow one
      if (onGround && moving > 0.3) bob += (dt * moving * Math.PI) / (0.75 - 0.25 * deep);
      running = !!run && moving > (swimming ? 0.5 : 2.4 * (1 - 0.5 * deep));
      // the feet stand on the trench's floor (not in the water, nor on the ice)
      sunk += ((onGround && !inWater && !onIce ? pressed() : 0) - sunk) * Math.min(1, dt * 2.5);
    }
    breath += dt;
    // a body breathing and walking: two slow sines and a small step bob, a little more trudging.
    // Over the shoulder the camera rides steady (a follow camera, not a head): the body does the
    // moving, the bob is mostly gone
    behind += ((wantBehind ? 1 : 0) - behind) * Math.min(1, dt * 7);
    const e = behind * behind * (3 - 2 * behind);
    const calm = 1 - 0.8 * e;
    const by = Math.abs(Math.sin(bob)) * 0.02 * (1 + 0.3 * deep) * calm + Math.sin(breath * 1.3) * 0.006;
    const bx = Math.cos(bob) * 0.01 * (1 + 0.3 * deep) * calm;
    // (the sinking is eased too: steps in and out of a trench don't jolt the view)
    head.set(pos.x + right.x * bx, pos.y - sunk + EYE + by, pos.z + right.z * bx);
    // Over the shoulder the camera hangs from a point that follows the head a beat late, as a
    // camera operator's would (RDR2's, Crimson Desert's): the body leads, moving a little in the frame
    // as it sets off and settling back as it stops; up and down slower still, so the ground's bumps
    // don't nod the view. A run draws the camera back half a metre (a cut snaps it).
    if (!(pivot.distanceToSquared(head) < 4)) pivot.copy(head);
    const lag = 1 - Math.exp(-dt / 0.09),
      lagY = 1 - Math.exp(-dt / 0.16);
    pivot.set(
      pivot.x + (head.x - pivot.x) * lag,
      pivot.y + (head.y - pivot.y) * lagY,
      pivot.z + (head.z - pivot.z) * lag,
    );
    pace += ((running ? 1 : 0) - pace) * Math.min(1, dt * 1.5);
    if (e > 0.001) {
      look.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
      const back = BACK + 0.5 * pace;
      // pulled in where the ground, a trunk, a stone or a wall would come between (fast in, slowly
      // back out, so passing a tree doesn't snap the view)
      let reach = back;
      for (let s = 1; s <= 12; s++) {
        const d = (back * s) / 12;
        eye
          .copy(pivot)
          .addScaledVector(look, -d)
          .addScaledVector(right, SIDE * (s / 12));
        eye.y += RISE * (s / 12);
        // (the water's surface is as solid to the camera as the ground: it never goes under)
        if (eye.y < Math.max(surface(eye.x, eye.z), waters.at(eye.x, eye.z, wq)[0]) + 0.35 || inside(eye)) {
          reach = Math.max(0.5, d - 0.45);
          break;
        }
      }
      camReach += (reach - camReach) * Math.min(1, dt * (reach < camReach ? 18 : 2.5));
      const near = Math.min(1, camReach / back);
      eye
        .copy(pivot)
        .addScaledVector(look, -camReach)
        .addScaledVector(right, SIDE * near);
      eye.y += RISE * near;
      camera.position.lerpVectors(head, eye, e);
    } else camera.position.copy(head);
    const top = waters.at(camera.position.x, camera.position.z, wq)[0];
    if (camera.position.y < top + 0.2) camera.position.y = top + 0.2;
    // the breath through the eyes; over the shoulder a held camera's slow drift (three slow sines
    // that never line up, a tenth of a degree, more out of breath at a run)
    const hand = 0.0016 * e * (1 + 0.8 * pace);
    camera.rotation.set(
      pitch +
        Math.sin(breath * 0.9) * 0.002 +
        (Math.sin(breath * 0.37) + 0.6 * Math.sin(breath * 0.91 + 1.3) + 0.3 * Math.sin(breath * 2.1)) * hand,
      yaw +
        Math.sin(breath * 0.63) * 0.002 +
        (Math.sin(breath * 0.29 + 2.1) + 0.6 * Math.sin(breath * 0.77 + 0.4)) * hand,
      Math.cos(bob) * 0.004 * (1 - e) + Math.sin(breath * 0.23 + 0.7) * hand * 0.6,
      "YXZ",
    );
  }

  function teleport(x: number, z: number, tx: number, ty: number, tz: number, y?: number) {
    pos.set(x, y ?? ground(x, z, 1e4), z);
    vel.set(0, 0, 0);
    slideX = slideZ = stagger = 0;
    yaw = Math.atan2(-(tx - x), -(tz - z));
    pitch = Math.atan2(ty - (pos.y + EYE), Math.hypot(tx - x, tz - z));
  }

  return {
    pos,
    update,
    teleport,
    get yaw() {
      return yaw;
    },
    get running() {
      return running && !fly;
    },
    /** how far the feet have sunk into the snow, metres */
    get sunk() {
      return sunk;
    },
    /** how much fresh snow the legs push through, 0..1 */
    get deep() {
      return deep;
    },
    /** speed over the ground, m/s (walked: the wind's drag isn't counted) */
    get speed() {
      return moving;
    },
    /** which way the body is going, in its own frame: x to the right, y ahead (m/s) */
    get side() {
      return vel.x * right.x + vel.z * right.z;
    },
    get ahead() {
      return vel.x * fwd.x + vel.z * fwd.z;
    },
    /** where the eyes look, radians up */
    get pitch() {
      return pitch;
    },
    /** the stride's phase: a step lands every half turn */
    get stride() {
      return bob;
    },
    get grounded() {
      return onGround && !fly;
    },
    /** 0 first person .. 1 over the shoulder */
    get behind() {
      return behind;
    },
    /** in water past the chest, swimming */
    get swimming() {
      return swimming && !fly;
    },
    /** how deep the water at the feet is, wading (m; 0 out of it, and swimming) */
    get wade() {
      return fly ? 0 : wade;
    },
    /** the ice underfoot, metres thick (0 off it) */
    get onIce() {
      return fly ? 0 : onIce;
    },
    /** a climb out onto the ice under way, 0..1 */
    get climb() {
      return climb;
    },
    /** true the frame the body got out onto the ice */
    get climbedOut() {
      return climbedOut;
    },
    /** pinned under the ice's edge by the current, 0..1 */
    get dragged() {
      return dragged;
    },
    /** how fast the body came down, the frame it landed (m/s; 0 otherwise) */
    get landing() {
      return landing;
    },
  };
}
