// Boot, menu and the frame loop. The world builds on every core while the intro says what it's
// doing, then runs behind the menu, framed on you standing in it, so shaders compile and resolution
// settles before anyone walks in (DESIGN.md: the world is the menu).
import "./style.css";
import {
  DRIFT,
  HALF,
  heightAt,
  Land,
  type Layout,
  LOOT,
  LOOT_KINDS,
  NREG,
  RS,
  riverTangent,
  Shelter,
  SIZE,
  seedOf,
  wellAt,
} from "@zimovye/world";
import * as THREE from "three/webgpu";
import { randomName, randomSeed } from "@/lib/party";
import { makeBody } from "./body";
import { buildWorld } from "./build";
import {
  capacity,
  carried,
  draw,
  encode,
  type Item,
  inHand,
  KIND,
  type Loadout,
  lanternIn,
  load,
  parse,
  reach,
  SLOTS,
  type Slot,
  scroll,
  starting,
  windproof,
  without,
  wrapped,
} from "./gear";
import { makeBoughs } from "./gfx/boughs";
import { makeCabinet } from "./gfx/cabinet";
import { makeColumn } from "./gfx/column";
import { makeCover, roofs } from "./gfx/cover";
import { makeFire } from "./gfx/fire";
import { makeFlora } from "./gfx/flora";
import { makeGrass } from "./gfx/grass";
import { makeLoot } from "./gfx/loot";
import { loadModels, loadRig } from "./gfx/models";
import { FIGURES, makeMood } from "./gfx/mood";
import { overlay } from "./gfx/overlay";
import { makeParticles } from "./gfx/particles";
import { makePost } from "./gfx/post";
import { type Costs, costLines, costTable, makeProfile, partTable } from "./gfx/profile";
import { makePuffs } from "./gfx/puffs";
import { makeRelief } from "./gfx/relief";
import { makeRipples } from "./gfx/ripples";
import { makeSteam } from "./gfx/steam";
import { makeCave, makeRuins } from "./gfx/stone";
import { loadSurfaces } from "./gfx/surfaces";
import { makeSurvey, type SurveyView } from "./gfx/survey";
import { makeTerrain } from "./gfx/terrain";
import { detailTexture, foliageAtlas, groundTextures } from "./gfx/textures";
import { makeTowers } from "./gfx/towers";
import { makeTrails } from "./gfx/trails";
import { makeVillage } from "./gfx/village";
import { type Doing, makeWanderers } from "./gfx/wanderers";
import { makeWater } from "./gfx/water";
import { makeWind } from "./gfx/wind";
import { makeIce } from "./ice";
import { makeInteract } from "./interact";
import { drawMap, toMap } from "./map";
import { type Lobby, newSecret, openLobby, poseAt, type Remote, secretFromHash } from "./net";
import { makePlayer } from "./player";
import { type Saved, saves } from "./saves";
import { type Change, makeSession, playerId } from "./session";
import { dayOf, fresh as freshWorld, hourOf, nightAt, reply } from "./sim";
import { makeStage } from "./stage";
import { SEEN } from "./ui/intro";
import { mountUI } from "./ui/mount";
import { sound } from "./ui/sound";
import { type Lying, type Mark, type Person, type UIState, ui } from "./ui/store";
import {
  type Details,
  DRESS,
  differ,
  LENS,
  loadVideo,
  PRESET_NAMES,
  presetOf,
  SCALE_MAX,
  SCALE_MIN,
  saveVideo,
  type Video,
  withPreset,
} from "./video";

/** sessionStorage: the link of a world just begun with New world (the page reloads into it) */
const MADE = "zimovye:made";
/** Frames the world draws behind the loading screen before the menu: its first ones compile and stall. */
const WARM = 45;

const canvas = document.getElementById("c") as HTMLCanvasElement;
mountUI(document.getElementById("ui")!);
const say = (stage: string, progress: number) => ui.set({ stage, progress });

/** A first visit's preset: Low on a phone, Medium with 4 GB of memory or less, High otherwise. */
function firstPreset() {
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  if (matchMedia("(pointer: coarse)").matches) return 0;
  return mem <= 4 ? 1 : 2;
}

/**
 * The viewpoints, keys 1-9 (the same places in every world, wherever its layout puts them): x, z,
 * look-at x, y, z, and the eye's height when it isn't the ground's.
 */
function views(L: Layout): number[][] {
  const unit = (x: number, z: number) => {
    const l = Math.hypot(x, z) || 1;
    return [x / l, z / l];
  };
  const [cx, cz] = L.centre,
    wood = L.regions[0],
    mire = L.regions[1],
    fields = L.regions[4],
    { keep, hollow, column, cave } = L;
  const F = hollow.floor;
  const r0 = L.roads[0],
    r2 = L.roads[2];
  const [mx, mz] = unit(mire.x - cx, mire.z - cz);
  const [kx, kz] = unit(cx - keep.x, cz - keep.z);
  const [gx, gz] = unit(r2[r2.length - 4] - keep.x, r2[r2.length - 3] - keep.z);
  const [ox, oz] = unit(cave.road[0] - hollow.x, cave.road[1] - hollow.z);
  const t0 = cave.tunnels[0],
    c0 = cave.chambers[0];
  return [
    // 1: Zarechye, down the road through it
    [r0[2], r0[3], r0[4], 30, r0[5]],
    // 2: out across the marsh
    [mire.x - mx * 70, mire.z - mz * 70, mire.x + mx * 140, 2, mire.z + mz * 140],
    // 3: up at the ostrog from below its cliff
    [keep.x + kx * 125, keep.z + kz * 125, keep.x, keep.top + 13, keep.z],
    // 4: in the mine's big chamber, the light coming down
    [t0[t0.length - 4], t0[t0.length - 2], c0[0], F + 30, c0[2], F + 0.2],
    // 5: over the fields to the Column
    [fields.x, fields.z, column.x, 120, column.z],
    // 6: into the mine's mouth
    [cave.road[0] + ox * 30, cave.road[1] + oz * 30, cave.mouth[0], F + 6, cave.mouth[1]],
    // 7: through Chernolesye to the west, into the low sun
    [wood.x, wood.z, wood.x - 100, 40, wood.z],
    // 8: the ostrog's courtyard, toward the inner keep
    [keep.x + gx * 40, keep.z + gz * 40, keep.x - gx * 28, keep.top + 14, keep.z - gz * 28],
    // 9: the ostrog on its cliff, from the ford
    [L.ford[0], L.ford[1], keep.x, keep.top + 20, keep.z],
  ];
}

async function boot() {
  // the settings asked for; what's built from them catches up (`dressed`, `lensed` below)
  let want = loadVideo(firstPreset());
  ui.set({ video: want });
  // the water reads the frame under it and the world's maps besides its own (gfx/water.ts): ask for
  // more textures to a shader than WebGPU's floor of 16 where the GPU has them (nearly all do)
  const adapter = await (
    navigator as Navigator & {
      gpu?: { requestAdapter(o?: object): Promise<{ limits: Record<string, number> } | null> };
    }
  ).gpu?.requestAdapter({ powerPreference: "high-performance" });
  const most = adapter?.limits.maxSampledTexturesPerShaderStage ?? 16;
  const renderer = new THREE.WebGPURenderer({
    canvas,
    antialias: false,
    powerPreference: "high-performance",
    ...(most > 16 ? { requiredLimits: { maxSampledTexturesPerShaderStage: Math.min(most, 32) } } : {}),
  });
  await renderer.init();
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  // cleared to nothing: the overlay's pass (gfx/overlay.ts) is composited by how much it covers
  renderer.setClearColor(0x000000, 0);
  const backend = (renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend ? "WebGPU" : "WebGL 2";
  // what each frame costs, measured while H shows it or the bench runs (gfx/profile.ts)
  const profile = makeProfile(renderer);

  // the loading screen: the district raised from the fire to the horizon while it's built
  // (gfx/survey.ts), drawn until the title's black covers the cut to the world (ui/intro.tsx)
  let survey: SurveyView | null = null,
    surveyLast = performance.now(),
    // (a page loaded again for another world opens on the title: ui/intro.tsx)
    revealed = sessionStorage.getItem(SEEN) !== null;
  const drawSurvey = () => {
    const now = performance.now();
    survey?.frame(Math.min(0.1, (now - surveyLast) / 1000), ui.get().progress);
    surveyLast = now;
  };
  renderer.setAnimationLoop(drawSurvey);
  ui.actions.intro = () => {
    revealed = true;
    survey?.reveal();
  };
  /** Lets a frame of the loading screen be drawn between two long pieces of the build (none hidden). */
  const breathe = () =>
    document.hidden
      ? Promise.resolve()
      : new Promise<void>((r) => requestAnimationFrame(() => setTimeout(r)));

  // the display's refresh, measured while the workers build: dynamic resolution never aims past it
  const intervals: number[] = [];
  let probeLast = 0;
  const probe = (t: number) => {
    if (probeLast) intervals.push(t - probeLast);
    probeLast = t;
    if (intervals.length < 120) requestAnimationFrame(probe);
  };
  requestAnimationFrame(probe);

  // which world this page builds: the link's, else the last one played here, else a new one. Its
  // seed is its link's (layout.ts `seedOf`), so everyone who opens the link builds the same district,
  // and every world is a district of its own. Another world is another page load (`play` below).
  const stored = await saves.list();
  const linked = secretFromHash(location.hash);
  const secret = linked ?? stored[0]?.id ?? newSecret();
  /** begun here: a new world this player hosts (New world reloads into one, marked MADE) */
  const begun = (!linked && !stored.length) || sessionStorage.getItem(MADE) === secret;
  sessionStorage.removeItem(MADE);
  history.replaceState(null, "", `#${secret}`);
  const [world, models, survivor, surfaces] = await Promise.all([
    buildWorld(
      say,
      (s) => {
        survey = makeSurvey(renderer, s);
        if (revealed) survey.reveal();
      },
      seedOf(secret),
    ),
    loadModels(["rocks.glb", "trees.glb", "architecture.glb", "village.glb", "items.glb"]),
    loadRig("survivor.glb"),
    // the photographed surfaces: snow, rock, bark, wood and ground (gfx/surfaces.ts)
    loadSurfaces(renderer, want.textures === 0),
  ]);
  const refresh = intervals.length > 20 ? intervals.sort((a, b) => a - b)[intervals.length >> 1] : 1000 / 60;
  say("Iluminando o mundo…", 0.85);

  const land = new Land(world.seed);
  const label = (name: string, x: number, z: number) => {
    const [u, v] = toMap(x, z);
    return { name, u, v };
  };
  const { regions: REGIONS, column: COLUMN } = world.layout;
  const VIEWS = views(world.layout);
  const sheet = drawMap(world);
  ui.set({
    mapImage: sheet.toDataURL("image/png"),
    mapLabels: [...REGIONS.map((r) => label(r.name, r.x, r.z)), label("The Column", COLUMN.x, COLUMN.z + 40)],
  });
  {
    const [u, v] = toMap(COLUMN.x, COLUMN.z);
    Object.assign(ui.live.goal, { u, v });
  }
  await breathe();
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.1, 3200);
  camera.layers.enable(FIGURES);
  const tex = groundTextures(world);
  const detail = detailTexture();
  const wind = makeWind(world.seed);
  const mood = makeMood(land, world, detail, want.shadows, want.sky > 0, wind, tex.rime, tex.canopy);
  scene.add(mood.sun, mood.sun.target, mood.hemi, mood.dome);
  scene.fogNode = mood.fogNode;
  say("Acordando Zarechye…", 0.88);
  await breathe();
  const trails = makeTrails();
  const puffs = makePuffs(mood, wind);
  overlay.add(puffs.mesh);
  // the snow on the spruces' boughs, bough by bough (gfx/boughs.ts)
  const boughs = makeBoughs(world, models, puffs);
  // (the overlay isn't marched through: its fog runs the whole way, gfx/air.ts)
  overlay.fogNode = mood.fogAll;
  const wanderers = makeWanderers(
    camera,
    document.getElementById("tags")!,
    survivor,
    detail,
    mood,
    wind,
    puffs,
  );
  const village = makeVillage(world, models, detail, mood, surfaces);
  // (what roofs the ground keeps the snow off what's under it: gfx/cover.ts)
  const built = new THREE.Group().add(
    roofs(makeRuins(world, detail)),
    roofs(makeCave(world, detail, surfaces)),
    makeColumn(world, detail, mood),
    roofs(makeTowers(world, models, detail)),
    roofs(village.group),
  );
  built.name = "buildings";
  wanderers.group.name = "figures";
  scene.add(built, wanderers.group);
  // the village's fire, and the miners' first-aid cabinet down in Shaft No. 9, its door to the way in
  // (docs/GAME.md, The first playable)
  const fire = makeFire(world, detail, puffs);
  overlay.add(fire.flames);
  const [ax, az] = world.layout.cave.aid;
  // and what lies about to be picked up (gfx/loot.ts)
  const loot = makeLoot(world, models, puffs);
  // the map screen's land in relief, drawn in place of the world while the map is open (gfx/relief.ts)
  const relief = makeRelief(renderer, world, sheet);
  void relief.warm();
  scene.add(
    fire.group,
    makeCabinet(ax, heightAt(world.ground.height, ax, az), az, ...world.layout.cave.road, detail),
    loot.group,
  );
  const cover = makeCover(renderer, scene, wind);
  // the ice under everyone (ice.ts): its thickness, the cracks spreading in it, the holes broken in it
  const ice = makeIce(world);
  // the live water round the camera: wakes, rings, foam (gfx/ripples.ts)
  const ripples = makeRipples(renderer, tex);
  /**
   * Water thrown up at (x, y, z): the spray (puffs.ts), and the drops falling back, each ringing the
   * surface where it lands a moment later. `hard` 0..1; `broke`: a body going through the ice.
   */
  const drops = new Float32Array(48 * 3).fill(-1),
    dropAt = { n: 0, clock: 0 };
  function splash(x: number, y: number, z: number, fx: number, fz: number, hard: number, broke = false) {
    puffs.splash(x, y, z, fx, fz, hard, broke);
    ripples.kick(x, z, broke ? 1.8 : 0.3 + 0.2 * hard, broke ? 0.14 : 0.012 + 0.02 * hard);
    const n = broke ? 14 : 2 + Math.round(3 * hard);
    for (let i = 0; i < n; i++) {
      const o = dropAt.n * 3,
        a = Math.random() * 6.283,
        r = (broke ? 1 : 0.25) + Math.random() * (broke ? 2.2 : 0.9);
      drops[o] = x + Math.cos(a) * r + fx * r * 0.6;
      drops[o + 1] = z + Math.sin(a) * r + fz * r * 0.6;
      drops[o + 2] = dropAt.clock + 0.25 + Math.random() * (broke ? 0.7 : 0.35);
      dropAt.n = (dropAt.n + 1) % 48;
    }
  }

  // What the video details change (video.ts), built apart so a change rebuilds only this, in place,
  // the world and the models kept: the ground's shading, the props' reach, the grass, the weather,
  // the water's mirror and the light from the sky (the dressing); and the lens.
  const shared = new Set<THREE.BufferGeometry>(models.values());
  function dress(v: Details) {
    const atlas = foliageAtlas(v.textures > 0 ? 1024 : 512);
    const terrain = makeTerrain(tex, detail, mood, v.shadows, trails, v.distance, surfaces);
    const flora = makeFlora(
      world,
      { ground0: tex.ground0, detail, atlas, level: tex.level, canopy: tex.canopy, surfaces },
      mood,
      v.distance,
      models,
      renderer,
      boughs,
    );
    const grass = v.grass > 0 ? makeGrass(tex, detail, mood, v.grass, trails) : null;
    const particles = makeParticles(tex.height, mood, wind, v.effects, cover);
    const water = makeWater(
      world,
      land.noise,
      tex,
      detail,
      mood,
      wind,
      trails,
      // (the reflection's march reads the depth many times: only where the GPU has textures to spare)
      most > 16 ? v.reflections : 0,
      v.effects,
      ripples,
      surfaces,
    );
    const steam = makeSteam(world, mood, wind, v.effects);
    const group = new THREE.Group().add(terrain.group, flora.group, water.group);
    if (grass) group.add(grass.mesh);
    terrain.group.name = "terrain";
    if (grass) grass.mesh.name = "grass";
    const fx = new THREE.Group().add(particles.group, steam.mesh);
    // image-based light from the sky itself, redrawn when the sky has changed enough (mood.ts)
    const pmrem = v.sky > 0 ? new THREE.PMREMGenerator(renderer) : null;
    let envRT: THREE.RenderTarget | null = null;
    return {
      group,
      /** the specks and the steam off the water, drawn over the settled image (overlay.ts) */
      fx,
      particles,
      water,
      steam,
      /** what the bench hides one at a time to time it */
      parts: [terrain.group, ...(grass ? [grass.mesh] : []), ...flora.parts],
      sky() {
        if (pmrem && mood.envDue()) {
          envRT = pmrem.fromScene(mood.skyScene, 0, 1, 3000, { size: 256, renderTarget: envRT as never });
          scene.environment = envRT.texture;
        }
        scene.environmentIntensity = mood.envIntensity;
      },
      /** Lays out what's around the camera. */
      update() {
        terrain.update(camera);
        camera.updateMatrixWorld();
        flora.update(camera);
        grass?.update(camera);
        cover.update(camera.position);
        particles.update(camera, canvas.height);
        steam.face(camera);
      },
      dispose() {
        scene.remove(group);
        overlay.remove(fx);
        for (const g of [group, fx])
          g.traverse((o) => {
            const m = o as THREE.Mesh;
            if (!m.isMesh) return;
            if (!shared.has(m.geometry)) m.geometry.dispose();
            (m.material as THREE.Material).dispose();
          });
        atlas.dispose();
        flora.dispose();
        envRT?.dispose();
        pmrem?.dispose();
        scene.environment = null;
      },
    };
  }
  /** The frame time dynamic resolution holds: the cap, else 60 fps, never faster than the display.
   * (Chasing a 165 Hz display's own rate held the scale at its floor: docs/PLAN.md, A1.) */
  const budget = (fps: number) => Math.max(refresh, 1000 / (fps || 60));
  const lens = (v: Video) => {
    const p = makePost(renderer, scene, camera, mood, v, detail);
    p.target = budget(v.fps);
    // (the shadows' filter turns its taps each frame only where the upscaler averages them)
    mood.temporal = v.aa > 0;
    return p;
  };
  // what's built, and from which settings
  say("Crescendo a mata…", 0.9);
  await breathe();
  let d = dress(want),
    dressed = want,
    post = lens(want),
    lensed = want;
  scene.add(d.group);
  overlay.add(d.fx);

  // the lantern: warm, short, on F; lit to begin with, the warmest thing in the menu's shot. On the
  // hook it's a small light at the hip; in the left hand it lights the way (`hooked` eases between)
  const lantern = new THREE.PointLight(0xffb066, 0, 16, 1.6);
  scene.add(lantern);
  let lanternOn = true,
    hooked = 1;
  // what you wear and carry (gear.ts; filled in with yours once your seed is known, below), and the
  // pocket's thing in the right hand
  let kit: Loadout = { worn: {}, pockets: [], pack: [] },
    right: Item | null = null;
  /** Has the lantern on the hook or in the hand, to light. */
  const carrying = () => lanternIn(kit.worn) !== null;
  /** how much of the cold the clothes keep off, the wind they stop, the load against the limit (body.ts) */
  let clothed = 0,
    sealed = 0,
    burden = 0;

  // how deep the snow is under (x, z), 0..1: the mood's snow on ground that's near level, none on
  // the roads (trodden) or under the mine's rock, banked against walls and bare behind them (the
  // drifts: world wind.ts). The shader's patches aren't counted: close enough.
  const G1 = world.ground.ground1;
  const wq = new Float32Array(5);
  function snowDepth(x: number, z: number) {
    // on the water: none on open water, a wind-scoured dusting on the ice (quick going: the frozen
    // river is the road through a white-out)
    ice.water(x, z, wq);
    if (wq[0] > heightAt(world.ground.height, x, z) + 0.02)
      return wq[1] > 0 ? Math.min(0.18, 0.3 * mood.u.snow.value * mood.u.open.value) : 0;
    const i = Math.min(SIZE - 1, Math.max(0, Math.round(x + HALF))),
      j = Math.min(SIZE - 1, Math.max(0, Math.round(z + HALF))),
      o = (j * SIZE + i) * 4;
    const nx = G1[o + 2] / 127.5 - 1,
      nz = G1[o + 3] / 127.5 - 1;
    const ny = Math.sqrt(Math.max(0, 1 - nx * nx - nz * nz));
    const flat = Math.min(1, Math.max(0, (ny - 0.75) / 0.17));
    const drift = world.drift[j * SIZE + i] / DRIFT;
    return Math.min(1, mood.u.snow.value * mood.u.open.value * flat * (1 - G1[o + 1] / 255) * drift);
  }
  // what keeps the snow and the wind off a body at (x, y, z) (feet): cover, lee into `out`
  const shelter = new Shelter(world);
  const shelterAt = (x: number, y: number, z: number, out: Float32Array) => {
    shelter.at(x, y, z, wind.u.dir.value.x, wind.u.dir.value.y, wind.slant(), out);
  };
  const sheltered = new Float32Array(2);
  /**
   * How much fresh snow is in the way at (x, z), 0..1: the depth, less what's already pressed there
   * (a trench someone ploughed is firm going: trails.ts).
   */
  function fresh(x: number, z: number) {
    const d = snowDepth(x, z);
    if (d < 0.01) return 0;
    return d * (1 - 0.85 * Math.min(1, trails.depthAt(x, z) / (d * 0.36)));
  }
  const body = makeBody();
  /** what you weigh with all you carry, kg (the ice takes it: ice.ts) */
  const weight = () => 75 + load(kit);
  // someone standing at the ice's edge within reach of you in the water: a hand to pull you out
  let helper = "";
  function helping() {
    helper = "";
    if (!lobby) return 1;
    const t = performance.now() - 100;
    for (const r of lobby.people.values()) {
      if (!poseAt(r, t, pose)) continue;
      if (Math.hypot(pose[0] - player.pos.x, pose[2] - player.pos.z) > 2.6) continue;
      ice.water(pose[0], pose[2], wq);
      if (pose[1] < wq[0] - 0.3) continue;
      helper = r.name || "A survivor";
      return 3;
    }
    return 1;
  }
  const player = makePlayer(
    world,
    camera,
    canvas,
    () => body.canRun,
    // a stride ahead, where the next step goes
    (dx, dz) => fresh(player.pos.x + dx * 0.6, player.pos.z + dz * 0.6),
    () => trails.depthAt(player.pos.x, player.pos.z),
    // the wind on the body: its gusts, less in a wall's lee (what shelters you this frame), none
    // under rock
    (x, z, out) => {
      const s = wind.u.speed.value * wind.at(x, z) * mood.u.open.value * (1 - 0.8 * sheltered[1]);
      out[0] = wind.u.dir.value.x * s;
      out[1] = wind.u.dir.value.y * s;
    },
    {
      at: ice.water,
      edge: (x, z) => ice.edge(x, z, weight()),
      help: helping,
      stiff: () => body.stiff,
    },
  );
  const stage = makeStage(camera, (x, z) => heightAt(world.ground.height, x, z));

  // what warms the snow in the air near it (particles.ts): every lit lantern, then the lit windows
  // within 15 m of the camera (as many as fit); strongest in the dark
  const LAMP = new THREE.Color(0xffb066),
    PANE = new THREE.Color(1.0, 0.5, 0.2),
    FIRE = new THREE.Color(1.0, 0.5, 0.18);
  const W = village.windows,
    at = new THREE.Vector3();
  let dark = 1;
  const pushBody = (x: number, y: number, z: number) => d.particles.body(x, y, z, 1.8, 0.32);
  // (each lantern lights the air round it too, a halo in the falling snow: your own and the fire's
  // first, the marched air holds the nearest few, air.ts)
  const pushLamp = (p: THREE.Vector3, k: number) => {
    d.particles.light(p, 9, LAMP, 2.2 * k * dark);
    post.lamp(p, LAMP, 9 * k);
  };
  function warmSnow() {
    dark = Math.min(1, Math.max(0.2, 1.6 - mood.u.sunPower.value));
    if (lantern.intensity > 0.05) pushLamp(lantern.position, lantern.intensity / 9);
    wanderers.each(pushBody, pushLamp);
    // (the fire after the lanterns: the air holds four, and a lantern beside you outweighs it)
    if (fire.at.distanceToSquared(camera.position) < 80 * 80) post.lamp(fire.at, FIRE, fire.strength * 1.5);
    d.particles.light(fire.at, 8, FIRE, (fire.strength / 7) * 2.6 * dark);
    for (let i = 0; i < W.length; i += 3)
      if ((W[i] - camera.position.x) ** 2 + (W[i + 2] - camera.position.z) ** 2 < 225)
        d.particles.light(at.set(W[i], W[i + 1], W[i + 2]), 4.5, PANE, 1.2 * dark);
  }

  // where you stand at the start, and come to after the body gives out: by the fire, facing it
  const [fx, fy, fz] = world.village.fire;
  const byFire = () => player.teleport(fx + Math.cos(3.3) * 3.4, fz + Math.sin(3.3) * 3.4, fx, fy + 0.8, fz);
  byFire();
  // (dev: a camera held at an offset from the body, for looking at it: __game.look)
  const look = { on: false, ang: 0, dist: 2.5, h: 1.4, at: 1.1 };
  const chest = new THREE.Vector3();
  // the inventory's camera: it comes round in front of you (eased in over half a second) and holds
  // you large in the right third of the frame, the kit on the left (RE4's Leon in his corner); it
  // moves to what a slot dresses as the pointer finds it, and turns round you as you drag
  const inv = { k: 0, ang: -0.35, zoom: 1, at: 1.1, dist: 2.2, h: 1.32, turn: 0 };
  // (each glides there on a critically damped spring, Unity's SmoothDamp: it eases out of where it
  // was and into where it goes, never overshooting, and a change of mind midway stays smooth)
  const invV = { at: 0, dist: 0, h: 0, turn: 0 };
  function glide(key: keyof typeof invV, to: number, time: number, dt: number) {
    const w = 2 / time,
      x = w * dt,
      e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
    const change = inv[key] - to,
      t = (invV[key] + w * change) * dt;
    invV[key] = (invV[key] - w * t) * e;
    inv[key] = to + (change + t) * e;
  }
  const FRAMES: Partial<Record<Slot | "all", [number, number, number, number]>> = {
    // at (height looked at), distance, camera height, angle round from the front
    all: [1.1, 2.2, 1.32, 0],
    head: [1.62, 1.35, 1.68, 0],
    face: [1.6, 1.2, 1.64, 0],
    eyes: [1.68, 1.2, 1.74, 0],
    coat: [1.25, 2.0, 1.4, 0],
    hands: [1.0, 1.45, 1.15, 0.5],
    hook: [0.85, 1.5, 1.0, -1.0],
    secondary: [1.0, 1.45, 1.15, -0.7],
    legs: [0.75, 1.9, 0.95, 0],
    feet: [0.28, 1.45, 0.6, 0.15],
    back: [1.3, 2.1, 1.5, Math.PI],
    slung: [1.3, 2.2, 1.5, Math.PI - 0.4],
  };
  let invFocus: Slot | "all" = "all";
  // and its studio light: a soft warm key from in front of you and to your right, so you stand out
  // of the snow and the dark whatever the hour. (Always in the scene, dark while the kit is shut: a
  // light coming and going would rebuild every lit material.)
  const keyLight = new THREE.SpotLight(0xffeedd, 0, 8, 0.6, 0.7, 1.2);
  scene.add(keyLight, keyLight.target);
  const invEye = new THREE.Vector3(),
    invBody = new THREE.Vector3(),
    invAt = new THREE.Vector3(),
    invQ = new THREE.Quaternion(),
    invM = new THREE.Matrix4(),
    invSide = new THREE.Vector3();
  const tick = (dt: number, active: boolean) => {
    player.update(dt, active);
    stage.update(dt, player.pos.x, player.pos.y, player.pos.z, player.yaw, player.behind);
    if (look.on) {
      const a = player.yaw + look.ang,
        p = player.pos;
      camera.position.set(p.x - Math.sin(a) * look.dist, p.y + look.h, p.z - Math.cos(a) * look.dist);
      camera.lookAt(p.x, p.y + look.at, p.z);
    }
    inv.k += ((ui.get().invOpen ? 1 : 0) - inv.k) * Math.min(1, dt * 6);
    if (inv.k > 1e-3) {
      const [at, dist, h, ang] = FRAMES[invFocus] ?? FRAMES.all!;
      glide("at", at, 0.6, dt);
      glide("dist", dist * inv.zoom, 0.6, dt);
      glide("h", h, 0.6, dt);
      // (the slot's angle round you, the shorter way, a little slower: going round is a longer move)
      glide("turn", inv.turn + Math.atan2(Math.sin(ang - inv.turn), Math.cos(ang - inv.turn)), 0.8, dt);
      const want = inv.ang + inv.turn;
      const p = player.pos,
        y = p.y - player.sunk;
      // (as `look`: at no angle, in front of the body)
      const a = player.yaw + want;
      invEye.set(p.x - Math.sin(a) * inv.dist, y + inv.h, p.z - Math.cos(a) * inv.dist);
      invAt.set(p.x, y + inv.at, p.z);
      // you in the right third (RE4's case: the kit on the left): the camera looks past you, to its left
      invSide.set(-Math.cos(a), 0, Math.sin(a));
      const fovX = Math.atan(Math.tan((camera.fov * Math.PI) / 360) * camera.aspect);
      invAt.addScaledVector(invSide, -Math.tan(fovX) * inv.dist * 0.5);
      invM.lookAt(invEye, invAt, camera.up);
      invQ.setFromRotationMatrix(invM);
      const s = inv.k * inv.k * (3 - 2 * inv.k);
      camera.position.lerp(invEye, s);
      camera.quaternion.slerp(invQ, s);
      // (the light stands with the camera as it goes round you)
      keyLight.position.set(p.x - Math.sin(a - 0.7) * 2.4, y + 2.2, p.z - Math.cos(a - 0.7) * 2.4);
      keyLight.target.position.set(p.x, y + 1.1, p.z);
      keyLight.intensity = 14 * s;
      // nothing of the world may stand between the camera and you here (a wall, a fence, a spruce,
      // a rise of the ground, the falling snow): all that's nearer than you is cut away by the lens
      const near = Math.max(0.1, camera.position.distanceTo(invBody.set(p.x, y + 1, p.z)) - 0.9);
      if (Math.abs(camera.near - near) > 0.01) {
        camera.near = near;
        camera.updateProjectionMatrix();
      }
    } else {
      keyLight.intensity = 0;
      if (camera.near !== 0.1) {
        camera.near = 0.1;
        camera.updateProjectionMatrix();
      }
    }
    mood.update(camera, dt);
    wind.update(dt, mood.u.snowfall.value);
    d.sky();
    warmSnow();
    d.update();
    // the lens holds the body sharp (its chest; in first person, the eyes: the world past them softens;
    // in the inventory, what the camera looks at)
    chest.set(player.pos.x, player.pos.y - player.sunk + (inv.k > 0.5 ? inv.at : 1.3), player.pos.z);
    post.focus = camera.position.distanceTo(chest);
    post.frame();
    hooked += ((lanternIn(kit.worn) === "hook" ? 1 : 0) - hooked) * Math.min(1, dt * 7);
    lantern.position.set(
      camera.position.x + Math.sin(-player.yaw) * 0.4,
      camera.position.y - 0.35 - 0.45 * hooked,
      camera.position.z - Math.cos(player.yaw) * 0.4,
    );
    // (over the shoulder, the lantern on the body lights the way instead: wanderers.ts)
    lantern.distance = 16 - 8 * hooked;
    lantern.intensity +=
      ((lanternOn && carrying() ? (9 - 5 * hooked) * (1 - player.behind) : 0) - lantern.intensity) *
      Math.min(1, dt * 6);
  };
  tick(0, false);
  say("Acendendo os lampiões…", 0.93);
  await breathe();
  await renderer.compileAsync(scene, camera);
  await breathe();
  await renderer.compileAsync(overlay, camera);

  // --- the settings take effect as they change. The scale, dynamic resolution and the cap apply at
  // once; a lens detail rebuilds the lens at once; a world detail builds a new dressing and compiles
  // it beside the old one, which keeps the world moving meanwhile (seconds), then swaps it in ---
  let settling: Promise<void> | null = null;
  async function settle() {
    ui.set({ videoBusy: true });
    try {
      while (differ(want, dressed, DRESS)) {
        const v = want;
        const next = dress(v);
        next.update();
        await renderer.compileAsync(next.group, camera, scene);
        await renderer.compileAsync(next.fx, camera, overlay);
        d.dispose();
        mood.configure(v.shadows, v.sky > 0);
        d = next;
        dressed = v;
        scene.add(d.group);
        overlay.add(d.fx);
        // the new crowns are roofs too
        cover.invalidate();
      }
    } finally {
      settling = null;
      ui.set({ videoBusy: false });
    }
  }
  function apply(next: Video) {
    want = next;
    saveVideo(next);
    ui.set({ video: next });
    if (differ(next, lensed, LENS)) {
      post.dispose();
      // the upscaler's jitter stays on the camera otherwise
      camera.clearViewOffset();
      post = lens(next);
      lensed = next;
    } else {
      post.setScale(next.scale, next.dynamic);
      post.target = budget(next.fps);
    }
    // (a change asked for while one compiles is picked up by the same settle's loop)
    if (!settling && differ(next, dressed, DRESS)) settling = settle();
    return settling ?? Promise.resolve();
  }
  ui.actions.video = (next) => void apply(next);

  // --- finding what this machine holds: each preset in turn at 100%, every frame timed to the GPU's
  // finish (so the display's rate doesn't hide the headroom), until one costs more than the budget
  // (60 fps or the display's rate, whichever is slower, less a fifth for heavier places). The best
  // that fit is kept, its scale raised while it still would (Ultra, to 200%), or Low's lowered. ---
  let benching = false;
  const gpu = renderer.backend as {
    device?: { queue: { onSubmittedWorkDone(): Promise<void> }; lost: Promise<unknown> };
  } & {
    gl?: { finish(): void };
  };
  async function timeFrame() {
    const t = performance.now();
    tick(1 / 60, false);
    post.pipe.render();
    if (gpu.device) await gpu.device.queue.onSubmittedWorkDone();
    else gpu.gl?.finish();
    return performance.now() - t;
  }
  ui.actions.detect = async () => {
    if (benching || settling) return;
    benching = true;
    ui.set({ detecting: true });
    const keep = want,
      goal = Math.max(refresh, 1000 / 60) * 0.8;
    let best = -1,
      bestMs = 0,
      lowMs = 0;
    try {
      for (let p = 0; p < PRESET_NAMES.length; p++) {
        ui.set({ detect: `Testando ${PRESET_NAMES[p]}…` });
        await apply({ ...withPreset(keep, p), scale: 1, dynamic: false, fps: 0 });
        // the first frames compile the lens and draw the shadow map: not counted
        for (let i = 0; i < 12; i++) await timeFrame();
        const ms: number[] = [];
        for (let i = 0; i < 40; i++) ms.push(await timeFrame());
        const m = ms.sort((a, b) => a - b)[ms.length >> 1];
        if (p === 0) lowMs = m;
        if (m > goal) break;
        best = p;
        bestMs = m;
      }
      // pixels go with the square of the scale; snapped down to 5%
      const fit = (ms: number) => Math.floor(Math.sqrt(goal / ms) * 20) / 20;
      const p = Math.max(0, best);
      const scale =
        best < 0
          ? Math.max(SCALE_MIN, fit(lowMs))
          : p === PRESET_NAMES.length - 1
            ? Math.min(SCALE_MAX, Math.max(1, fit(bestMs)))
            : 1;
      await apply({ ...withPreset(keep, p), scale, dynamic: true, fps: keep.fps });
      ui.set({
        detect: `${PRESET_NAMES[p]} a ${Math.round(scale * 100)}%: ${(best < 0 ? lowMs : bestMs).toFixed(1)} ms por quadro a 100%`,
      });
    } catch (e) {
      console.error(e);
      await apply(keep);
      ui.set({ detect: "O teste não terminou: suas configurações ficaram como estavam." });
    } finally {
      benching = false;
      ui.set({ detecting: false });
    }
  };

  // --- the lobby: open when the page came from a link, or when someone asks for one. No name to
  // choose yet: everyone is given one ---
  const me: { name: string; seed: number; gear: string } = {
    name: localStorage.getItem("name") || randomName(),
    seed: Number(localStorage.getItem("seed")) || randomSeed(),
    gear: "",
  };
  localStorage.setItem("name", me.name);
  localStorage.setItem("seed", String(me.seed));
  let lobby: Lobby | null = null;
  // --- what you wear and carry: kept between visits, a seed's own kit the first time ---
  kit = parse(localStorage.getItem("kit")) ?? starting(me.seed);
  function wearKit(next: Loadout) {
    const was = me.gear;
    kit = next;
    right = inHand(kit);
    clothed = wrapped(kit);
    sealed = windproof(kit);
    burden = load(kit) / capacity(kit);
    me.gear = encode(kit.worn);
    localStorage.setItem("kit", JSON.stringify(kit));
    wanderers.wear(kit.worn);
    ui.set({ kit });
    if (me.gear !== was) lobby?.rename();
    if (ui.get().invOpen) void paint();
  }
  // each piece's picture, drawn the first time it's in the kit (gfx/wanderers.ts)
  let painting = false;
  async function paint() {
    if (painting) return;
    const have = ui.get().pictures;
    const all = [...Object.values(kit.worn), ...kit.pockets, ...kit.pack.map((p) => p.item)];
    const want = all.filter((it) => it && !have[`${it.kind}.${it.tone}`]) as { kind: string; tone: number }[];
    if (!want.length) return;
    painting = true;
    try {
      const got = await wanderers.portraits(renderer, want);
      ui.set({ pictures: { ...ui.get().pictures, ...got } });
    } catch (e) {
      console.error(e);
    } finally {
      painting = false;
    }
  }
  wearKit(kit);
  ui.actions.kit = wearKit;
  ui.actions.focus = (slot) => {
    invFocus = slot ?? "all";
  };
  ui.actions.orbit = (dx, dz) => {
    inv.ang -= dx * 0.008;
    inv.zoom = Math.min(1.4, Math.max(0.55, inv.zoom * (1 + dz * 0.08)));
  };
  ui.actions.inventory = (open) => {
    if (open === ui.get().invOpen || (open && phase() !== "playing")) return;
    if (open) {
      Object.assign(inv, { ang: -0.35, zoom: 1, turn: 0 });
      Object.assign(invV, { at: 0, dist: 0, h: 0, turn: 0 });
      invFocus = "all";
      ui.set({ invOpen: true, mapOpen: false });
      document.exitPointerLock();
      void paint();
    } else {
      ui.set({ invOpen: false });
      // (going to the map screen from the kit's tabs keeps the pointer free)
      if (!ui.get().mapOpen) Promise.resolve(canvas.requestPointerLock()).catch(() => {});
    }
  };
  // who was here last time, to say in the feed who came and who went
  let known = new Map<string, string>();
  const party = () => {
    const list: Person[] = [{ id: "me", name: me.name, seed: me.seed, you: true }];
    const now = new Map<string, string>();
    for (const r of lobby?.people.values() ?? []) {
      list.push({ id: r.id, name: r.name, seed: r.seed });
      now.set(r.id, r.name || "Um sobrevivente");
      if (!known.has(r.id)) ui.note(`${r.name || "Um sobrevivente"} chegou`, "warm");
    }
    for (const [id, name] of known)
      if (!now.has(id)) {
        ui.note(`${name} se foi`, "cold");
        trails.forget(id);
      }
    known = now;
    ui.set({ party: list });
    // someone said who hosts, came or went: when that changes who hosts here, tell them
    if (session.people()) lobby?.rename();
  };

  // --- the shared world (session.ts): its clock, what's been searched, the villagers, Ilya; kept as
  // save slots in this browser (saves.ts), each one a world with its own link ---
  const pid = playerId();
  const DAYS = ["primeiro", "segundo", "terceiro", "quarto", "quinto", "sexto", "sétimo"],
    DNI = ["первый", "второй", "третий", "четвёртый", "пятый", "шестой", "седьмой"];
  function changed(c: Change) {
    if (c.t === "dawn")
      ui.set({
        area: {
          name: c.day <= DAYS.length ? `O ${DAYS[c.day - 1]} dia` : `Dia ${c.day}`,
          ru: c.day <= DNI.length ? `День ${DNI[c.day - 1]}` : `День ${c.day}`,
          key: ++areaKey,
        },
      });
    else if (c.state === "well") ui.note("A febre do Ilya passou", "warm");
    else if (c.state === "dead") ui.note("O Ilya morreu ao anoitecer", "cold");
  }
  const session = makeSession(
    world.seed,
    pid,
    () => me.name,
    changed,
    (r) => interact.reply(r),
  );
  // what's in your pockets besides the kit: roubles and cartridges (yours, kept here; the cartridges
  // aren't shown until they're a gun's ammunition), and the papers found in this world (kept with it)
  const count = (key: string) => Number(localStorage.getItem(key)) || 0;
  ui.set({ money: count("money") });
  const papersKey = () => `papers:${session.slot?.id ?? ""}`;
  const loadPapers = () => {
    try {
      ui.set({ journal: JSON.parse(localStorage.getItem(papersKey()) ?? "[]") });
    } catch {
      ui.set({ journal: [] });
    }
  };
  /** Something picked up: shown sliding in on the right, and kept where it belongs. */
  function gain(kind: string, n: number, text?: string) {
    ui.pickup(kind, n);
    // (what was taken lifts off the snow at once, not at the next look round: `edges`)
    lyingT = 0;
    if (kind === "rubles" || kind === "cartridges") {
      const key = kind === "rubles" ? "money" : "ammo";
      const next = count(key) + n;
      localStorage.setItem(key, String(next));
      if (kind === "rubles") {
        ui.set({ money: next });
        sound.coins();
      }
    }
    if ((kind === "letter" || kind === "photo") && text) {
      const journal = [
        ...ui.get().journal,
        { kind: kind as "letter" | "photo", text, day: dayOf(session.state.time) },
      ];
      ui.set({ journal });
      localStorage.setItem(papersKey(), JSON.stringify(journal));
      sound.rustle();
      ui.hint("papers", "Os papéis que você acha ficam no diário: [M], depois [E] até a aba dele.");
    }
  }
  const interact = makeInteract(
    world,
    session,
    pid,
    { get: () => kit, set: wearKit },
    () => {
      body.use({ drink: 0.45 });
      body.v.warmth = Math.min(1, body.v.warmth + 0.12);
    },
    gain,
  );
  // what lies about to be picked up (gfx/loot.ts), and the list the radar and the map show
  const L = world.loot;
  let lyingKey = "";
  function lying() {
    const list: Lying[] = [];
    for (let i = 0; i < L.length / LOOT; i++) {
      const taken = session.state.taken[`loot:${i}`];
      if (taken?.length) continue;
      const [u, v] = toMap(L[i * LOOT], L[i * LOOT + 2]);
      list.push({ i, u, v, kind: LOOT_KINDS[L[i * LOOT + 3]] });
    }
    const key = list.map((l) => l.i).join();
    if (key === lyingKey) return;
    lyingKey = key;
    ui.set({ lying: list });
    loot.show((i) => !session.state.taken[`loot:${i}`]?.length);
  }
  // --- the belt (gear.ts): 1 the lantern between the hook and the left hand, 2 to 5 or the wheel a
  // pocket's thing into the right hand; the strip shows each change (ui/hud.tsx `Belt`) ---
  /** Brings the belt's strip up (again) with `sel` chosen, and what happened there. */
  const showBelt = (sel = ui.get().belt.sel, why?: UIState["belt"]["why"]) =>
    ui.set({ belt: { sel, n: ui.get().belt.n + 1, why } });
  /** The kit after a move along the belt (null: nothing there), shown on the strip with `sel` chosen. */
  function belt(next: Loadout | null, sel: number) {
    if (!next) {
      sound.refuse();
      showBelt(sel, "empty");
      return;
    }
    const was = right;
    wearKit(next);
    showBelt(sel);
    if (sel === 0) sound.hook(lanternIn(kit.worn) === "hand");
    else sound.draw(!!right && right !== was);
    const k = right && KIND.get(right.kind);
    if (k && (k.food || k.drink || k.heal)) ui.hint("use", "Segure o botão esquerdo para comer ou usar.");
  }
  // eaten, drunk or put on a wound from the kit, or from the right hand (held: below)
  ui.actions.use = (it) => {
    const k = KIND.get(it.kind);
    if (!k || !(k.food || k.drink || k.heal)) return;
    wearKit(without(kit, it));
    body.use(k);
    sound.eat();
    ui.note(k.heal ? `${k.name} no ferimento` : `${k.name}: acabou`, "warm");
  };

  /** The worlds kept here, as the menu lists them. */
  async function listWorlds() {
    const all = await saves.list();
    const ago = (ms: number) => {
      const m = Math.round((Date.now() - ms) / 60000);
      return m < 1
        ? "agora mesmo"
        : m < 60
          ? `há ${m} min`
          : m < 1440
            ? `há ${Math.round(m / 60)} h`
            : `há ${Math.round(m / 1440)} d`;
    };
    ui.set({
      worlds: all.map((w) => {
        const h = hourOf(w.state.time);
        const clock = `${String(Math.floor(h)).padStart(2, "0")}:${String(Math.floor((h % 1) * 60)).padStart(2, "0")}`;
        const ilya =
          w.state.ilya === "sick" ? "Ilya doente" : w.state.ilya === "well" ? "Ilya vivo" : "Ilya morto";
        return {
          id: w.id,
          title: `Dia ${dayOf(w.state.time)}, ${clock}`,
          sub: `${ilya} · ${w.joined ? "entrou por um link · " : ""}jogado ${ago(w.saved)}`,
        };
      }),
    });
    return all;
  }
  /**
   * Plays this page's world `w`: its lobby (its link) opens, the session takes it. `hosting`: a new
   * world, with nobody in its room yet; otherwise whoever's already in the room hosts it, or this
   * player does after a few seconds alone.
   */
  async function play(w: Saved, hosting: boolean) {
    ui.set({ invite: location.href, full: false, world: w.id });
    const l = await openLobby(
      w.id,
      () => ({ ...me, pid, host: session.host }),
      party,
      (x, z, r) => {
        ice.hole(x, z, r);
        ice.water(x, z, wq);
        splash(x, wq[0], z, 0, 0, 1, true);
      },
      {
        world: (s, peer) => session.world(s, peer),
        act: (x, peer) => session.act(x, peer),
        reply: (x) => interact.reply(reply(x)),
      },
    );
    lobby = l;
    const kept = session.open(w, l, hosting);
    loadPapers();
    party();
    void kept.then(listWorlds);
    // arrived to a room already at eight: say so and leave
    setTimeout(() => {
      if (lobby === l && l.crowded) {
        void l.leave();
        lobby = null;
        session.close();
        ui.set({ full: true, invite: null, party: [], world: null });
        history.replaceState(null, "", location.pathname);
      }
    }, 3000);
  }
  /** A world not played here before; `joined`: from someone else's link, filled from its host. */
  const blank = (id: string, joined = false): Saved => ({
    id,
    saved: Date.now(),
    state: freshWorld(world.seed),
    joined,
  });
  /** Another world is another district, built from its own link: the page loads again into it. */
  const goTo = (id: string) => {
    location.hash = id;
    location.reload();
  };
  ui.actions.newWorld = async () => {
    const id = newSecret();
    sessionStorage.setItem(MADE, id);
    goTo(id);
  };
  ui.actions.loadWorld = async (id) => {
    if (id !== secret || !session.slot) goTo(id);
  };
  ui.actions.removeWorld = async (id) => {
    if (id === session.slot?.id) return;
    await saves.remove(id);
    await listWorlds();
  };
  // this page's world: kept here if played before, else begun here, else a copy to fill from whoever
  // hosts it (a save from before worlds had districts of their own starts again)
  void listWorlds().then(async () => {
    const own = stored.find((w) => w.id === secret);
    await play(own && own.state.seed === world.seed ? own : blank(secret, !begun), begun);
  });

  // --- menu and play: the camera moves to your shoulder, then the controls are yours ---
  const phase = () => ui.get().phase;
  const toMenu = () => {
    void listWorlds();
    stage.go(false);
    document.body.classList.remove("playing");
    ui.set({ phase: "menu", mapOpen: false, invOpen: false });
  };
  ui.actions.enter = () => {
    if (phase() !== "menu") return;
    // where pointer lock is refused (an embedded page), play anyway: drag to look, Esc for the menu
    Promise.resolve(canvas.requestPointerLock()).catch(() => {});
    stage.go(true);
    document.body.classList.add("playing");
    ui.set({ phase: "entering", started: true });
  };
  // (letting go of the pointer goes to the menu, except to use it in the kit or on the map)
  document.addEventListener("pointerlockchange", () => {
    if (!document.pointerLockElement && phase() !== "menu" && !ui.get().invOpen && !ui.get().mapOpen)
      toMenu();
  });
  // the map screen (ui/worldmap.tsx): the pointer is let go to move the map, and taken back after
  ui.actions.map = (open) => {
    if (open === ui.get().mapOpen || (open && phase() !== "playing")) return;
    if (open) relief.open(player.pos.x, player.pos.z);
    ui.set({ mapOpen: open });
    if (open) document.exitPointerLock();
    else if (!ui.get().invOpen) Promise.resolve(canvas.requestPointerLock()).catch(() => {});
  };
  ui.actions.mapMove = relief.move;
  ui.actions.mapZoom = relief.zoom;
  ui.actions.mapCentre = () => relief.centre(player.pos.x, player.pos.z);
  ui.actions.mapFlat = relief.flat;
  ui.actions.mapPick = relief.pick;
  addEventListener("keydown", (e) => {
    const playing = phase() === "playing";
    const open = ui.get().invOpen,
      mapped = ui.get().mapOpen;
    if (e.code === "Escape" && mapped) ui.actions.map(false);
    else if (e.code === "Escape" && phase() !== "menu" && !document.pointerLockElement && !open) toMenu();
    // the kit on I or Tab, and Tab closes whichever screen is open: the kit, the map or the journal
    // (in play, Tab would walk the focus through the page)
    if (e.code === "Tab" && (playing || open)) e.preventDefault();
    if ((e.code === "KeyI" || e.code === "Tab") && playing && !e.repeat) {
      if (open) ui.actions.closeKit();
      else if (mapped) {
        if (e.code === "Tab") ui.actions.map(false);
      } else ui.actions.inventory(true);
    }
    // the district's map and the journal, until maps are paper (docs/GAME.md, Knowledge is paper)
    if (e.code === "KeyM" && playing && !open && !e.repeat) {
      ui.set({ mapTab: 1 });
      ui.actions.map(!mapped);
      marksT = 1;
    }
    if (open || mapped) return;
    const digit = /^Digit\d$/.test(e.code) ? Number(e.code[5]) : -1;
    // the belt: 1 the lantern, 2 to 5 the pockets
    if (playing && !e.altKey && !e.repeat && digit >= 1 && digit <= 5)
      belt(digit === 1 ? reach(kit) : draw(kit, digit - 2), digit - 1);
    // (dev) Alt and 1 to 9: the fixed viewpoints
    if (playing && e.altKey && digit >= 1 && digit <= VIEWS.length) {
      e.preventDefault();
      const p = VIEWS[digit - 1];
      player.teleport(p[0], p[1], p[2], p[3], p[4], p[5]);
    }
    // Alt and 0: on the river's bank at the ford, facing upstream across the open water (world: river.ts)
    if (playing && e.altKey && digit === 0) {
      e.preventDefault();
      const R = world.river,
        P = R.pts,
        o = R.ford * RS,
        up = (R.ford - 12) * RS;
      const [tx, tz] = riverTangent(R, R.ford, [0, 0]);
      const hw = P[o + 3] + 1.5;
      player.teleport(P[o] + tz * hw, P[o + 1] - tx * hw, P[up], P[o + 2], P[up + 1]);
    }
    if (e.code === "KeyH" && !benchRun) {
      showStats = !showStats;
      profile.measure(showStats);
      benchNote = "";
    }
    // with the costs shown, B runs the bench over the viewpoints, N what each part of the world costs
    if (e.code === "KeyB" && showStats && playing && !e.repeat) void bench();
    if (e.code === "KeyN" && showStats && playing && !e.repeat) void bench(1, true);
    // and T flips the tone curve between AgX and the old one, to compare them
    if (e.code === "KeyT" && showStats && playing && !e.repeat) post.agx = !post.agx;
    if (e.code === "KeyF" && playing) {
      if (!carrying()) ui.note("Sem lampião no cinto nem na mão");
      else if (wick > 0 && !lanternOn) ui.note("O pavio está molhado: ainda não pega");
      else {
        lanternOn = !lanternOn;
        ui.note(lanternOn ? "Lampião aceso" : "Lampião apagado", lanternOn ? "warm" : undefined);
      }
    }
  });
  // the wheel along the belt's pockets (a conversation's choice takes it instead: interact.ts); a
  // trackpad's small steps add up to one
  let scrolled = 0;
  addEventListener("wheel", (e) => {
    if (phase() !== "playing" || ui.get().invOpen || ui.get().mapOpen || interact.talking) return;
    scrolled += e.deltaMode ? e.deltaY * 40 : e.deltaY;
    if (Math.abs(scrolled) < 40) return;
    const i = scroll(kit, scrolled > 0 ? 1 : -1);
    scrolled = 0;
    belt(i < 0 ? { ...kit, hand: undefined } : draw(kit, i), i < 0 ? -1 : i + 1);
  });
  // eating or using what's in the right hand: the left button held for 0.6 s (in `frame`)
  let pressing = false,
    using = 0;
  addEventListener("mousedown", (e) => {
    if (e.button === 0) pressing = true;
  });
  addEventListener("mouseup", (e) => {
    if (e.button === 0) pressing = false;
  });
  addEventListener("resize", () => {
    // a window hidden to nothing keeps its last size (a 0 px canvas is an invalid GPU texture)
    if (!innerWidth || !innerHeight) return;
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight, false);
    // the scale's ceiling depends on the window's size (post.ts)
    post.setScale(want.scale, want.dynamic);
  });
  // the camera arrives into the menu's shot as the intro fades (ui/intro.tsx); the loading screen
  // gives way to the world once the title's black covers it
  ui.actions.arrive = () => {
    stage.arrive();
    setTimeout(() => {
      survey?.dispose();
      survey = null;
    }, 360);
  };
  // built: the world warms up behind the loading screen, and goes to the menu once it runs (below)
  say("Aquecendo o mundo…", 0.97);

  // --- area names, the way they appear when you cross into one ---
  const w = new Float32Array(NREG);
  let area = -1,
    areaKey = 0;
  function areaCheck() {
    const edge = land.weights(camera.position.x, camera.position.z, w);
    let best = 0;
    for (let i = 1; i < NREG; i++) if (w[i] > w[best]) best = i;
    if (edge > 0.6) best = 4;
    if (w[best] > 0.62 && best !== area) {
      area = best;
      ui.set({ area: { name: REGIONS[best].name, ru: REGIONS[best].ru, key: ++areaKey } });
    }
  }

  // --- the HUD's live channel: you every frame, everyone else ten times a second ---
  const pose = new Float32Array(5);
  function others() {
    const list: Mark[] = [];
    const t = performance.now() - 100;
    for (const r of lobby?.people.values() ?? []) {
      if (!poseAt(r, t, pose)) continue;
      const [ru, rv] = toMap(pose[0], pose[2]);
      list.push({ id: r.id, name: r.name, seed: r.seed, u: ru, v: rv, heading: -pose[3] });
    }
    ui.live.others = list;
  }
  {
    const [hu, hv] = toMap(world.village.fire[0], world.village.fire[2]);
    Object.assign(ui.live.home, { u: hu, v: hv });
  }
  // where you're headed: the medicine while Ilya's sick (then Nina's house, carrying it), else the
  // Column; your own marker over either
  let aimKey = "";
  function aim() {
    const s = session.state;
    const has = carried(kit).some((it) => it.kind === "item_antibiotics");
    const [x, z, title, text] =
      s.ilya === "sick"
        ? has
          ? [
              interact.ilya.x,
              interact.ilya.z,
              "Leve os antibióticos ao Ilya",
              "A casa da Nina, a mais perto da fogueira. Antes do anoitecer do terceiro dia.",
            ]
          : [
              world.layout.cave.aid[0],
              world.layout.cave.aid[1],
              "Remédio para o Ilya",
              "O Ilya está com febre. Os mineiros guardavam antibióticos no armário de primeiros socorros, lá embaixo na Mina nº 9. Leve-os à casa da Nina antes do anoitecer do terceiro dia.",
            ]
        : [
            COLUMN.x,
            COLUMN.z,
            "A Coluna",
            s.ilya === "well"
              ? "O Ilya vive. O que fez este inverno está ao norte, além da serra."
              : "O Ilya morreu. O que fez este inverno está ao norte, além da serra.",
          ];
    if (title !== aimKey) {
      aimKey = title;
      ui.set({ objective: { title, text } });
    }
    // the objective stays where it is; the distance is to your marker while there's one
    const g = ui.live.goal,
      mk = ui.live.marker;
    [g.u, g.v] = toMap(x, z);
    const to = mk.on ? mk : g;
    g.dist = Math.hypot(player.pos.x - (to.u * SIZE - HALF), player.pos.z - (to.v * SIZE - HALF));
  }
  function live() {
    const m = ui.live.me;
    m.u = (player.pos.x + HALF) / SIZE;
    m.v = (player.pos.z + HALF) / SIZE;
    m.heading = -player.yaw;
    aim();
  }
  // the HUD's edges: what's in hand, the callout over a thing lying near, what's still lying about,
  // the tips the first time night and the cold come
  const tipAt = new THREE.Vector3(),
    shoulder = new THREE.Vector3();
  let handKind: string | undefined,
    handLit = false,
    lyingT = 0;
  function edges(dt: number) {
    // the hand last chosen on the belt (the lantern on 1, a pocket's thing on 2 to 5), else whichever
    // hand holds something
    const left = kit.worn.secondary,
      h = (ui.get().belt.sel === 0 ? left : right) ?? right ?? left;
    if (h?.kind !== handKind || lanternOn !== handLit) {
      handKind = h?.kind;
      handLit = lanternOn;
      ui.set({ hand: h?.kind ?? null, lit: lanternOn });
    }
    // the callout: on the thing as it's drawn (shown while it's on the screen or just off its edge,
    // so one at your feet still has its prompt); the one in reach glows
    const t = interact.tip,
      tip = ui.live.tip;
    loot.aim(t?.reach ? t.spot.i : -1);
    if (t) {
      loot.at(t.spot.i, tipAt).project(camera);
      tip.on = tipAt.z < 1 && Math.abs(tipAt.x) < 1.15 && Math.abs(tipAt.y) < 1.5;
      tip.x = (tipAt.x * 0.5 + 0.5) * innerWidth;
      tip.y = (0.5 - tipAt.y * 0.5) * innerHeight;
    } else tip.on = false;
    // the one talked to: their chest, a little out past either shoulder as the camera sees them
    const who = interact.talking,
      talk = ui.live.talk;
    if (who) {
      shoulder.setFromMatrixColumn(camera.matrixWorld, 0).multiplyScalar(0.42);
      tipAt
        .set(who.x, who.y + 1.3, who.z)
        .add(shoulder)
        .project(camera);
      talk.on = tipAt.z < 1;
      talk.x = (tipAt.x * 0.5 + 0.5) * innerWidth;
      talk.y = (0.5 - tipAt.y * 0.5) * innerHeight;
      tipAt
        .set(who.x, who.y + 1.3, who.z)
        .sub(shoulder)
        .project(camera);
      talk.lx = (tipAt.x * 0.5 + 0.5) * innerWidth;
    } else talk.on = false;
    lyingT -= dt;
    if (lyingT <= 0) {
      lyingT = 0.5;
      lying();
    }
    if (mood.night > 0.5)
      ui.hint("night", "A noite é escura e mais fria. Aperte [F] para acender o lampião.");
    if (body.v.warmth < 0.35)
      ui.hint("cold", "Você está congelando. Vá até o fogo, ou saia do vento atrás de uma parede.");
  }

  // --- the body: the cold, the bad water, the lantern; when it gives out, you come to at the road ---
  const shown = { ...body.v };
  let vitalsT = 0;
  function vitals(dt: number) {
    const down = body.update(dt, {
      running: player.running,
      deep: player.deep,
      open: mood.u.open.value,
      // the night is colder: out in it, as cold as a blizzard by day
      cold: Math.min(1, mood.u.snowfall.value + 0.6 * mood.night),
      // (on the hook it lights the way a little, but warms nothing)
      lantern: lanternOn && lanternIn(kit.worn) === "hand",
      bad: mood.u.fireflies.value,
      cover: sheltered[0],
      lee: sheltered[1],
      wrapped: clothed,
      windproof: sealed,
      load: burden,
      immersed: player.swimming ? 1 : Math.min(1, player.wade / 1.3),
      swimming: player.swimming,
      climbing: player.climb > 0.02,
      dragged: player.dragged,
      // at arm's length 1, nothing past five metres
      fire: Math.min(1, Math.max(0, 1 - (Math.hypot(player.pos.x - fx, player.pos.z - fz) - 1.2) / 4)),
    });
    if (down) {
      body.reset();
      byFire();
      ui.note("Você acordou perto do fogo. Alguém arrastou você de volta", "cold");
    }
    const b = body.v;
    // the HUD hears about it at most ten times a second, and only when something moved
    vitalsT += dt;
    if (vitalsT < 0.1) return;
    vitalsT = 0;
    if (
      Math.abs(b.health - shown.health) +
        Math.abs(b.stamina - shown.stamina) +
        Math.abs(b.warmth - shown.warmth) +
        Math.abs(b.rad - shown.rad) +
        Math.abs(b.food - shown.food) +
        Math.abs(b.water - shown.water) >
      0.004
    ) {
      Object.assign(shown, b);
      ui.set({ vitals: { ...b } });
    }
  }

  /** Someone's feet at (x, z) facing `heading`: the trail, and snow kicked up at each print. */
  function step(id: string, x: number, z: number, heading: number, hard: number) {
    // wading, each stride throws water
    ice.water(x, z, wq);
    if (wq[0] > -100 && wq[1] === 0 && wq[2] > 0.15 && wq[2] < 1.3) {
      if (trails.walk(id, x, z, heading, 0.5))
        splash(x, wq[0], z, Math.sin(heading), -Math.cos(heading), Math.min(1, wq[2] + hard * 0.5));
      return;
    }
    const depth = snowDepth(x, z);
    if (!trails.walk(id, x, z, heading, depth) || depth < 0.25) return;
    const px = trails.print[0],
      pz = trails.print[1];
    const y =
      heightAt(world.ground.height, px, pz) -
      wellAt(world.wells.wells, world.wells.grid, px, pz) -
      trails.depthAt(px, pz) * 0.6;
    puffs.kick(px, y, pz, Math.sin(heading), -Math.cos(heading), depth, hard);
  }
  // --- the water round the bodies in it: legs wading push it aside and drag a wake behind them, a
  // swimmer churns it and each stroke rings it and throws spray, the air comes up in bubbles round
  // a body just gone in, drops thrown up fall back and ring it where they land, and the pans of ice
  // are shoved aside (gfx/ripples.ts, gfx/water.ts) ---
  const was = new THREE.Vector3(Number.NaN, 0, 0),
    push = new Float32Array(4),
    seen = new Map<string, Float32Array>();
  let stroke = 0,
    hand = 1,
    bubbling = 0;
  function stirWater(dt: number) {
    const p = player.pos;
    const vx = Number.isNaN(was.x) ? 0 : (p.x - was.x) / Math.max(dt, 1e-3),
      vz = Number.isNaN(was.x) ? 0 : (p.z - was.z) / Math.max(dt, 1e-3);
    was.copy(p);
    let pushing = false;
    const fx = -Math.sin(player.yaw),
      fz = -Math.cos(player.yaw),
      rx = Math.cos(player.yaw),
      rz = -Math.sin(player.yaw);
    if (player.swimming) {
      ripples.stir(p.x, p.z, 0.5, vx, vz, 1);
      // a stroke a stride: the hand going in ahead, left and right in turn
      stroke += dt * (0.4 + Math.min(1.2, Math.hypot(vx, vz)));
      if (stroke > 0.75) {
        stroke = 0;
        hand = -hand;
        const hx = p.x + fx * 0.55 + rx * 0.3 * hand,
          hz = p.z + fz * 0.55 + rz * 0.3 * hand;
        ice.water(hx, hz, wq);
        if (wq[1] === 0) splash(hx, wq[0], hz, fx, fz, 0.35);
      }
      pushing = true;
    } else if (player.wade > 0.08) {
      const k = Math.min(1, player.wade / 1.1);
      ripples.stir(p.x + rx * 0.15, p.z + rz * 0.15, 0.14 + 0.06 * k, vx, vz, 0.35 + 0.5 * k);
      ripples.stir(p.x - rx * 0.15, p.z - rz * 0.15, 0.14 + 0.06 * k, vx, vz, 0.35 + 0.5 * k);
      pushing = true;
    }
    if (pushing) push.set([p.x, p.z, vx, vz]);
    // the air comes up after a body's gone in, and now and then round a swimmer
    if (body.plunged) bubbling = 4;
    bubbling = Math.max(0, bubbling - dt);
    if (
      (bubbling > 0 && Math.random() < dt * 30 * (bubbling / 4)) ||
      (player.swimming && Math.random() < dt * 2)
    )
      ripples.kick(
        p.x + (Math.random() - 0.5) * 1.4,
        p.z + (Math.random() - 0.5) * 1.4,
        0.05 + Math.random() * 0.08,
        -0.012,
      );
    // the others in the water
    if (lobby) {
      const t = performance.now() - 100;
      for (const r of lobby.people.values()) {
        if (!poseAt(r, t, pose)) continue;
        let prev = seen.get(r.id);
        if (!prev) {
          prev = new Float32Array([pose[0], pose[2]]);
          seen.set(r.id, prev);
        }
        const ux = (pose[0] - prev[0]) / Math.max(dt, 1e-3),
          uz = (pose[2] - prev[1]) / Math.max(dt, 1e-3);
        prev[0] = pose[0];
        prev[1] = pose[2];
        ice.water(pose[0], pose[2], wq);
        if (wq[1] > 0 || pose[1] > wq[0] - 0.1) continue;
        ripples.stir(
          pose[0],
          pose[2],
          wq[0] - pose[1] > 1 ? 0.5 : 0.3,
          ux,
          uz,
          Math.min(1, (wq[0] - pose[1]) / 1.2),
        );
      }
    }
    // drops landing
    dropAt.clock += dt;
    for (let k = 0; k < 48; k++) {
      const o = k * 3;
      if (drops[o + 2] > 0 && drops[o + 2] <= dropAt.clock) {
        ripples.kick(drops[o], drops[o + 1], 0.09 + Math.random() * 0.06, 0.004);
        drops[o + 2] = -1;
      }
    }
    d.water.update(camera.position, dt, ice.rivers, pushing ? push : null);
    ripples.holes(ice.holes);
    ripples.update(dt, camera.position);
  }

  // --- the ice: what your weight does to it, what the others' does, going in and getting out ---
  let creaked = 0,
    wick = 0;
  /** when each note was last said, seconds */
  const said = new Map<string, number>();
  /** A note once (or again after `again` seconds). */
  const tell = (key: string, text: string, tone?: "warm" | "cold", again = Infinity) => {
    const now = performance.now() / 1000;
    if (now - (said.get(key) ?? -Infinity) < again) return;
    said.set(key, now);
    ui.note(text, tone);
  };
  function onIce(dt: number, playing: boolean) {
    ice.update(dt);
    const p = player.pos;
    if (playing && player.grounded && player.onIce > 0) {
      // standing, walking, running, landing a jump: each comes down harder
      const impact = player.landing > 3.5 ? 2.4 : player.running ? 1.35 : 1;
      const got = ice.load("me", p.x, p.z, weight(), impact, dt, true);
      if (got === 1) {
        creaked += dt;
        if (creaked > 0.2) tell("creak", "O gelo trinca debaixo de você", "cold", 25);
      } else creaked = 0;
      if (got === 2) {
        const h = ice.holes,
          o = ice.made * 4;
        lobby?.broke(h[o], h[o + 1], h[o + 2]);
        ice.water(p.x, p.z, wq);
        splash(p.x, wq[0], p.z, 0, 0, 1, true);
        tell("broke", "O gelo cede", "cold", 5);
      }
      // the first time on it, and the first time near ice too thin to bear you: what to read in it
      tell("ice", "Gelo: anda rápido, e escorrega");
      if (player.onIce < 0.09) tell("thin", "Gelo escuro, sem neve em cima, é gelo fino", "cold");
    }
    // the others' weight cracks the ice under them too (their breaks come over the wire)
    if (lobby) {
      const t = performance.now() - 100;
      for (const r of lobby.people.values())
        if (poseAt(r, t, pose)) {
          ice.water(pose[0], pose[2], wq);
          if (wq[1] > 0 && Math.abs(pose[1] - wq[0] - 0.03) < 0.1)
            ice.load(r.id, pose[0], pose[2], 90, 1, dt, false);
        }
    }
    if (!playing) return;
    // going in: the cold shock, a burst of breath, the lantern drowned
    if (body.plunged) {
      tell("in", "Na água: o frio tira o seu fôlego. Saia", "cold", 8);
      const f = Math.sin(-player.yaw),
        g = -Math.cos(player.yaw);
      for (let i = 0; i < 3; i++) puffs.breathe(p.x, p.y + 1.5, p.z, f, g, 1);
      if (lanternOn && carrying()) {
        lanternOn = false;
        wick = 25;
        tell("wick", "O lampião apagou na água", "cold", 8);
      }
    }
    wick = Math.max(0, wick - dt);
    if (player.climb > 0.05)
      tell("climb", "Force na borda: continue empurrando para cima do gelo", undefined, 30);
    if (player.climbedOut)
      tell("out", helper ? `${helper} puxa você para fora` : "Fora, em cima do gelo", "warm", 5);
    if (player.dragged > 0.3)
      tell("under", "A correnteza puxa você para baixo do gelo: nade contra ela", "cold", 10);
    if (body.stiff > 0.5) tell("stiff", "Suas roupas molhadas estão endurecendo de frio", "cold", 60);
  }

  let frost = 0,
    inWell = false;
  const doing: Doing = {
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    speed: 0,
    deep: 0,
    lit: true,
    cold: 0,
    pitch: 0,
    spent: 0,
    cover: 0,
    lee: 0,
    snow: 0,
  };

  const crowd = new Map<string, Remote>();
  let last = performance.now(),
    due = 0,
    statT = 0,
    frames = 0,
    sendT = 0,
    marksT = 0,
    showStats = false,
    // the bench owns the profile's window while it runs (`bench`), and says how far it is under H
    benchRun = false,
    benchNote = "";
  /** the world's frames drawn so far behind the loading screen */
  let warm = 0;
  /** frames handed to the GPU and not yet finished (WebGPU) */
  let inFlight = 0;
  renderer.setAnimationLoop(() => {
    // the loading screen stays until the world runs: its first frames compile what's left and stall,
    // so they're drawn behind it, and only then does the title let the world in (ui/intro.tsx)
    // (only frames drawn count toward the warm-up)
    if (warm < WARM) {
      if (frame() && ++warm === WARM) ui.set({ phase: "menu", progress: 1, stage: "A zona está pronta" });
    } else if (!survey) frame();
    if (survey) drawSurvey();
  });
  // (a lost device never finishes its frames: the count lets go, or drawing would stop for good)
  void gpu.device?.lost.then(() => {
    inFlight = 0;
  });
  /** Steps and draws a frame; false when it was skipped. */
  function frame() {
    // the detection test draws its own frames
    if (benching) return false;
    // at most one frame waits behind the one the GPU is drawing (A7): uncapped, the queue ran 3.7
    // frames deep, so what the hands did showed on screen 45 to 75 ms late
    if (inFlight > 1) return false;
    const now = performance.now();
    // the frame-rate cap: display frames are skipped until the next is due (a little early, so a cap
    // at the display's own rate keeps every frame); `due` keeps the average on the cap
    if (want.fps) {
      const gap = 1000 / want.fps;
      if (now < due - 1.5) return false;
      due = Math.max(due, now - gap) + gap;
    }
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    // the move into play has landed: the controls are yours
    if (phase() === "entering" && stage.k >= 1) {
      ui.set({ phase: "playing" });
      // (the belt shows a while, to see what's on it: what's in a hand chosen)
      showBelt(right ? kit.pockets.indexOf(right) + 1 : lanternIn(kit.worn) === "hand" ? 0 : -1, "look");
      ui.hint("belt", "[1] pega o lampião. [2] a [5], o que está nos bolsos.");
      ui.hint("kit", "[Tab] equipamento. [M] mapa e diário.");
    }
    const playing = phase() === "playing";
    // the left button held with bread, a tin or a bandage in the right hand: used at 0.6 s
    const usable = right && KIND.get(right.kind)!;
    if (
      playing &&
      pressing &&
      usable &&
      (usable.food || usable.drink || usable.heal) &&
      !ui.get().invOpen &&
      !ui.get().mapOpen
    ) {
      // (the strip comes up as the press starts, and again with the pocket emptied)
      if (using === 0) showBelt(kit.pockets.indexOf(right) + 1);
      using += dt / 0.6;
      if (using >= 1) {
        ui.actions.use(right!);
        showBelt(undefined, "used");
        using = 0;
        pressing = false;
      }
    } else using = 0;
    ui.live.use = using;
    // the world's clock runs on (session.ts), and the light with it
    session.update(dt);
    mood.night = nightAt(session.state.time);
    tick(dt, playing && !ui.get().invOpen);
    fire.update(dt, camera);
    interact.update(dt, player.pos.x, player.pos.z, player.yaw, playing && !ui.get().invOpen);
    // what's over you and upwind of you, for the snow on the coat and the cold
    shelterAt(player.pos.x, player.pos.y - player.sunk, player.pos.z, sheltered);
    onIce(dt, playing);
    if (playing) {
      areaCheck();
      vitals(dt);
      edges(dt);
    }
    stirWater(dt);
    // everyone's feet in the snow (trails.ts), remote ones where they're drawn: 100 ms ago; each step
    // in the drift kicks snow up
    if (player.grounded) step("me", player.pos.x, player.pos.z, -player.yaw, player.running ? 1 : 0);
    if (lobby) {
      const t = performance.now() - 100;
      for (const r of lobby.people.values())
        if (poseAt(r, t, pose)) {
          step(r.id, pose[0], pose[2], -pose[3], 0);
          // a friend pushing through a spruce knocks its snow off too
          boughs.brush(pose[0], pose[1], pose[2], 1);
        }
    }
    // down in a tree well: out of the wind, but its loose walls hold you (player.ts)
    const dip = wellAt(world.wells.wells, world.wells.grid, player.pos.x, player.pos.z);
    if (playing && dip > 0.5 && !inWell) ui.note("Um poço de neve ao pé da árvore: as paredes cedem", "cold");
    inWell = dip > 0.5 || (inWell && dip > 0.1);
    // the spruces' boughs: what you brush through, and what the gusts shake loose, falls on your coat
    body.snow = Math.min(
      1,
      body.snow +
        boughs.update(
          dt,
          player.pos.x,
          player.pos.y - player.sunk,
          player.pos.z,
          player.speed,
          mood.u.snowfall.value,
          wind.at,
          wind.u.speed.value,
        ),
    );
    puffs.update(dt, camera);
    loot.update(dt, camera);
    trails.update(dt, camera.position.x, camera.position.z, mood.u.snowfall.value);
    // the water: holes and cracks drawn, pans of ice carried along, steam off the open water
    d.water.marks(ice.holes, ice.cracks);
    d.steam.update(dt, camera.position);
    // your body: in the menu's shot and over the shoulder, gone once the camera is behind your eyes
    // (it breathes either way: you see your breath in first person too)
    doing.x = player.pos.x;
    // (swimming, the body rides the water up and down a little with each stroke)
    doing.y = player.pos.y - player.sunk + (player.swimming ? Math.sin(dropAt.clock * 2.6) * 0.05 : 0);
    doing.z = player.pos.z;
    doing.yaw = player.yaw;
    doing.speed = player.speed;
    doing.side = player.side;
    doing.ahead = player.ahead;
    doing.air = !player.grounded && stage.k >= 1;
    doing.deep = player.deep;
    doing.lit = lanternOn && carrying();
    doing.cold = Math.max(0, 1 - body.v.warmth / 0.4);
    doing.pitch = player.pitch;
    doing.spent = Math.max(1 - body.v.stamina, player.running ? 0.6 : 0);
    doing.cover = sheltered[0];
    doing.lee = sheltered[1];
    doing.snow = body.snow;
    wanderers.self(me.seed, doing, player.behind > 0.3 || stage.k < 0.75 || inv.k > 0.01);
    // in the inventory, where on the screen each slot dresses you (the hairline from a slot to you)
    if (inv.k > 0.01) {
      camera.updateMatrixWorld();
      for (const { slot } of SLOTS) {
        const a = ui.live.anchors[slot];
        if (!wanderers.anchor(slot, at)) continue;
        at.project(camera);
        a[0] = ((at.x + 1) / 2) * innerWidth;
        a[1] = ((1 - at.y) / 2) * innerHeight;
      }
    }
    live();
    marksT += dt;
    if (marksT > 0.1) {
      marksT = 0;
      others();
    }
    // everyone else's body: the players in the lobby and the villagers round the fire
    crowd.clear();
    for (const r of lobby?.people.values() ?? []) crowd.set(r.id, r);
    for (const r of interact.standing().values()) crowd.set(r.id, r);
    wanderers.update(crowd, trails.depthAt, fresh, shelterAt);
    if (lobby) {
      sendT += dt;
      if (sendT > 1 / 15) {
        sendT = 0;
        lobby.send(player.pos.x, player.pos.y, player.pos.z, player.yaw, lanternOn && carrying());
      }
    }
    // the cold, seen: frost over the view as the warmth runs out (gone in the menu's shot)
    frost += ((playing ? Math.max(0, 1 - body.v.warmth / 0.35) : 0) - frost) * Math.min(1, dt * 0.5);
    post.frost = frost;
    // the map open: its land drawn in the world's place (the world runs on underneath)
    if (ui.get().mapOpen) {
      const m = ui.live.map;
      relief.draw(dt, m.pins);
      m.yaw = relief.yaw;
      m.flat = relief.isFlat;
    } else {
      // (the warm-up's stalls say nothing about the frame rate: the scale holds until it's done)
      if (warm >= WARM) post.adapt(dt);
      const sent = performance.now();
      post.pipe.render();
      if (gpu.device) {
        inFlight++;
        void gpu.device.queue.onSubmittedWorkDone().then(() => inFlight--);
      }
      profile.frame(dt, sent - now, performance.now() - sent);
    }
    frames++;
    statT += dt;
    if (statT > 0.5) {
      const p = camera.position;
      ui.set({
        stats: !showStats
          ? null
          : benchRun
            ? benchNote
            : `${backend}  ${(frames / statT).toFixed(0)} fps  ${(post.ratio * 100).toFixed(0)}%  [T] ${post.agx ? "AgX" : "ACES (old)"}\n${p.x.toFixed(0)} ${p.y.toFixed(0)} ${p.z.toFixed(0)}\n${costLines(profile.take())}${benchNote ? `\n${benchNote}` : "\n[B] bench  [N] by part"}`,
      });
      statT = frames = 0;
    }
    return true;
  }
  /**
   * Visits the nine viewpoints with the render scale held at `scale`, lets each settle 3 s and
   * measures 3 s, then hands back a Markdown table of what a frame costs at each (docs/PLAN.md,
   * *The performance and fidelity pass*, A0): logged, copied, and in dev saved to shots/. `B` while
   * `H` shows the costs, or `__game.bench()`. Keep the tab in front meanwhile.
   *
   * `byPart` (`N`): at each viewpoint, with the water hidden (it splits the scene's pass, which hides
   * the scene's GPU time from the timestamps), the GPU time each part of the world costs: hidden one
   * at a time, the milliseconds the frame saves. About three and a half minutes.
   */
  async function bench(scale = 1, byPart = false) {
    if (phase() !== "playing" || benchRun) return "Enter the world first, and run one bench at a time.";
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const rows: Costs[] = [];
    const saved: Map<string, number>[] = [];
    const water = d.water.group;
    benchRun = true;
    profile.measure(true);
    post.pin(scale);
    try {
      for (const [i, p] of VIEWS.entries()) {
        benchNote = `Bench: viewpoint ${i + 1} of ${VIEWS.length}…`;
        player.teleport(p[0], p[1], p[2], p[3], p[4], p[5]);
        water.visible = !byPart;
        await wait(byPart ? 2000 : 3000);
        profile.take();
        await wait(byPart ? 1000 : 3000);
        const base = profile.take();
        rows.push(base);
        if (!byPart) continue;
        const row = new Map<string, number>();
        for (const part of [...d.parts, built, wanderers.group]) {
          benchNote = `Bench: viewpoint ${i + 1} of ${VIEWS.length}, without ${part.name}…`;
          part.visible = false;
          await wait(300);
          profile.take();
          await wait(800);
          row.set(part.name, base.gpu - profile.take().gpu);
          part.visible = true;
        }
        saved.push(row);
      }
    } finally {
      water.visible = true;
      post.pin(null);
      post.setScale(want.scale, want.dynamic);
      benchRun = false;
      profile.measure(showStats);
    }
    const preset = PRESET_NAMES[presetOf(want)] ?? "custom";
    const md = `${backend}, ${preset}, ${canvas.width}x${canvas.height} at ${Math.round(scale * 100)}%\n\n${byPart ? partTable(rows, saved) : costTable(rows)}\n`;
    console.log(md);
    const done: string[] = [];
    try {
      await navigator.clipboard.writeText(md);
      done.push("copied");
    } catch {
      // (the browser may refuse without a click: the console and the file still have it)
    }
    if (import.meta.env.DEV) {
      const name = `bench-${backend}-${preset}-${Date.now()}`.replace(/[^\w-]/g, "");
      const ok = await fetch(`/__shot?name=${name}&ext=md`, { method: "POST", body: md }).then(
        (r) => r.ok,
        () => false,
      );
      if (ok) done.push(`saved to shots/${name}.md`);
    }
    benchNote = `Bench done: ${done.length ? done.join(", ") : "in the console"}`;
    return md;
  }

  // a handle for poking at the running game from the dev tools (fixed poses, timings)
  if (import.meta.env.DEV)
    Object.assign(window, {
      __game: {
        get kit() {
          return kit;
        },
        player,
        camera,
        mood,
        VIEWS,
        scene,
        get post() {
          return post;
        },
        renderer,
        wanderers,
        body,
        ui,
        trails,
        stage,
        snowDepth,
        overlay,
        wind,
        look,
        world,
        boughs,
        ice,
        ripples,
        session,
        fire,
        interact,
        /** moves the world's clock on by `s` seconds (when hosting) */
        skip: (s: number) => session.skip(s),
        get water() {
          return d.water;
        },
        /** Draws a frame and saves it at full resolution as shots/<name>.png (vite.config.ts). */
        async shot(name: string) {
          post.pipe.render();
          const png = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));
          if (png) await fetch(`/__shot?name=${encodeURIComponent(name)}`, { method: "POST", body: png });
          return png?.size ?? 0;
        },
        bench,
      },
    });
}

boot().catch((e) => {
  console.error(e);
  ui.set({
    error: `Couldn't start the world: ${e instanceof Error ? e.message : e}. Reload the page to try again.`,
  });
});
