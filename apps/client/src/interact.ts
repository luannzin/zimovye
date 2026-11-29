// What E does where you stand (docs/GAME.md, The first playable): search a house, a shed, a car or the
// mine's first-aid room (a held E, then E takes what fits and Q leaves it); talk to a villager; look
// in on Ilya and give him what he needs; drink tea at the fire. And the villagers themselves, standing
// round the fire for the bodies to draw (gfx/wanderers.ts). Knows the world's places, the session and
// the kit; draws nothing: the HUD shows the prompt, the place searched and the lines (ui/app.tsx).
import { HOLLOW, HOUSE, HOUSES, heightAt, PROP, type World } from "@zimovye/world";
import { carried, KIND, type Loadout, stow, without } from "./gear";
import type { Remote } from "./net";
import type { Session } from "./session";
import { dayOf, ilyaSays, left, nightAt, type Reply, say, VILLAGERS, type Who } from "./sim";
import { sound } from "./ui/sound";
import { ui } from "./ui/store";

type Place =
  | { t: "box"; box: string; title: string; ru: string; verb: string }
  | { t: "talk"; who: Who }
  | { t: "ilya" }
  | { t: "fire" };
type Spot = Place & { x: number; y: number; z: number; r: number };

/** How long a search takes, held, seconds. */
const SEARCH = 1.4;
/** Where the miners' first-aid room is: down in Shaft No. 9, on the Hollow's floor. */
export const AID = { x: HOLLOW.x + 8, z: HOLLOW.z + 52 };

// who stands round the fire, where (the angle round it) and in what (gear.ts `encode`)
const STANDING: { who: Who | "ilya"; a: number; gear: string }[] = [
  {
    who: "nina",
    a: 0.7,
    gear: "head=hat_hood.0,face=face_scarf.0,coat=coat_tulup.1,hands=hands_mittens.0,legs=legs_quilted.0,feet=feet_valenki.0",
  },
  {
    who: "pyotr",
    a: 2.4,
    gear: "head=hat_ushanka.2,coat=coat_tulup.0,hands=hands_gauntlets.1,legs=legs_breeches.0,feet=feet_unty.2,back=back_frame.1,slung=slung_rifle.0",
  },
  {
    who: "vera",
    a: 4.2,
    gear: "head=hat_knit.1,face=face_scarf.3,coat=coat_telogreika.2,hands=hands_mittens.0,legs=legs_quilted.2,feet=feet_valenki.0",
  },
  {
    who: "ilya",
    a: 5.5,
    gear: "head=hat_knit.2,face=face_scarf.1,coat=coat_telogreika.4,legs=legs_canvas.0,feet=feet_valenki.0",
  },
];
const RING = 2.3;

// what each kind of place is called, and what E does there
const BOXES: Record<string, [title: string, ru: string, verb: string]> = {
  izba: ["House", "Изба", "Search the house"],
  burnt: ["Burnt house", "Пепелище", "Search the ashes"],
  shed: ["Shed", "Сарай", "Search the shed"],
  car: ["Car", "Машина", "Search the car"],
  aid: ["First-aid room", "Медпункт", "Search the first-aid cabinet"],
};

// what the kettle gives, said as it's poured (one after another)
const TEA = [
  "Vera pours from the kettle on the coals: birch leaves and snow-water, scalding.",
  "Pyotr hands you the mug without a word. It burns your fingers through the mittens.",
  'Nina fills the mug to the brim. "Drink it all. You\'re grey."',
];

export function makeInteract(
  world: World,
  session: Session,
  pid: string,
  kit: { get: () => Loadout; set: (k: Loadout) => void },
  /** a drink from the kettle: thirst and the cold taken off */
  tea: () => void,
) {
  const G = world.ground.height;
  const [fx, fy, fz] = world.village.fire;
  const spots: Spot[] = [];
  /** a place to search: `box` its id (sim.ts `contents`), named by its kind */
  const box = (box: string, at: { x: number; y: number; z: number; r: number }) => {
    const [title, ru, verb] = BOXES[box.split(":")[0]];
    spots.push({ t: "box", box, title, ru, verb, ...at });
  };
  // the houses (the one nearest the fire is Nina's, where Ilya lies), their doors on the street side
  const H = world.village.houses;
  let nina = -1,
    near = Infinity;
  for (let i = 0; i < H.length; i += HOUSE) {
    const d = Math.hypot(H[i] - fx, H[i + 2] - fz);
    if (H[i + 4] !== 3 && d < near) {
      near = d;
      nina = i;
    }
  }
  for (let i = 0; i < H.length; i += HOUSE) {
    const kind = H[i + 4],
      yaw = H[i + 3],
      D = HOUSES[kind];
    const c = Math.cos(yaw),
      s = Math.sin(yaw);
    const out = D.d / 2 + 0.9;
    const x = H[i] + s * (D.oz + out),
      z = H[i + 2] + c * (D.oz + out);
    const at = { x, y: heightAt(G, x, z), z, r: 2.4 };
    const n = i / HOUSE;
    if (i === nina) spots.push({ t: "ilya", ...at });
    else box(`${kind === 3 ? "burnt" : "izba"}:${n}`, at);
  }
  // the sheds and the cars
  const P = world.village.props;
  for (let i = 0; i < P.length; i += PROP) {
    const kind = P[i + 4],
      at = { x: P[i], y: P[i + 1], z: P[i + 2], r: 3.2 };
    if (kind === 2) box(`shed:${i / PROP}`, at);
    if (kind === 4) box(`car:${i / PROP}`, at);
  }
  box("aid", { x: AID.x, y: heightAt(G, AID.x, AID.z), z: AID.z, r: 2.4 });
  spots.push({ t: "fire", x: fx, y: fy, z: fz, r: 3.1 });

  // the villagers, as the bodies draw people: a pose that faces the fire (or whoever they talk to)
  const people = new Map<string, Remote>();
  const villager = new Map<string, Remote>();
  for (const v of STANDING) {
    const x = fx + Math.cos(v.a) * RING,
      z = fz + Math.sin(v.a) * RING;
    const name = v.who === "ilya" ? "Ilya" : VILLAGERS[v.who].name;
    const r: Remote = {
      id: `v:${v.who}`,
      name,
      seed: 1000 + Math.round(v.a * 100),
      gear: v.gear,
      pid: "",
      host: "",
      poses: [[0, x, heightAt(G, x, z), z, Math.atan2(x - fx, z - fz), 0]],
      cold: 0.8,
    };
    villager.set(v.who, r);
    if (v.who !== "ilya") spots.push({ t: "talk", who: v.who, x, y: r.poses[0][2], z, r: 2.2 });
  }
  /** who's at the fire now: Nina keeps to the house once Ilya's gone; Ilya comes out the day after he's well */
  function standing() {
    const s = session.state;
    const cured = s.memory.find((m) => m.what === "brought");
    people.clear();
    for (const [who, r] of villager) {
      if (who === "nina" && s.ilya === "dead") continue;
      if (who === "ilya" && !(s.ilya === "well" && cured && dayOf(s.time) > cured.day)) continue;
      people.set(r.id, r);
    }
    return people;
  }

  // --- the prompt, the held search, the place open, the lines being said ---
  let target: Spot | null = null,
    held = 0,
    holding = false,
    open: Extract<Spot, { t: "box" }> | null = null,
    teaT = 0,
    teaN = 0,
    talking: Who | null = null,
    lineKey = 0;
  const timers: number[] = [];
  let shown = "";

  /** Says `lines` one after another, each long enough to read; `who` "" for what you see, not hear. */
  function speak(who: string, ru: string, lines: string[]) {
    for (const t of timers.splice(0)) clearTimeout(t);
    let at = 0;
    for (const text of lines) {
      timers.push(window.setTimeout(() => ui.set({ line: { who, ru, text, key: ++lineKey } }), at * 1000));
      at += Math.max(3, text.split(" ").length * 0.33);
    }
    timers.push(
      window.setTimeout(() => {
        ui.set({ line: null });
        talking = null;
      }, at * 1000),
    );
  }

  const antibiotics = () => carried(kit.get()).find((it) => it.kind === "item_antibiotics") ?? null;

  function verb(s: Spot): { verb: string; off?: boolean } {
    if (s.t === "box") {
      const searched = session.state.taken[s.box] !== undefined && left(session.state, s.box).length === 0;
      return searched ? { verb: "Searched: nothing left", off: true } : { verb: s.verb };
    }
    if (s.t === "talk") return { verb: `Talk to ${VILLAGERS[s.who].name}` };
    if (s.t === "ilya")
      return {
        verb:
          antibiotics() && session.state.ilya === "sick" ? "Give Ilya the antibiotics" : "Look in on Ilya",
      };
    return teaT > 0 ? { verb: "The kettle's on the coals", off: true } : { verb: "Drink tea by the fire" };
  }

  function showBox() {
    if (!open) return;
    const items = left(session.state, open.box).map(({ kind, tone }) => ({ kind, tone }));
    const key = `${open.box}:${items.map((f) => f.kind).join()}`;
    if (key === shown) return;
    shown = key;
    ui.set({ box: { title: open.title, ru: open.ru, items } });
  }
  function close() {
    if (!open) return;
    open = null;
    shown = "";
    ui.set({ box: null });
    sound.open();
  }

  /** Takes everything from the open place that fits, asking the host for each. */
  function takeAll() {
    if (!open) return;
    let k = kit.get(),
      full = false;
    const there = left(session.state, open.box);
    if (!there.length) {
      close();
      return;
    }
    for (const f of there) {
      const next = stow(k, f.kind, f.tone);
      if (!next) {
        full = true;
        continue;
      }
      k = next;
      if (!session.ask({ t: "take", box: open.box, i: f.i })) {
        ui.note("Nobody's holding the world yet: wait a moment", "cold");
        return;
      }
    }
    if (full) ui.note("No room for the rest", "cold");
  }

  function use(s: Spot) {
    if (s.t === "talk") {
      const v = VILLAGERS[s.who];
      talking = s.who;
      speak(v.name, v.ru, say(session.state, s.who, pid));
      session.ask({ t: "talk", who: s.who });
    } else if (s.t === "ilya") {
      const a = antibiotics();
      if (a && session.state.ilya === "sick") {
        kit.set(without(kit.get(), a));
        session.ask({ t: "give", kind: a.kind });
        speak("", "", [
          "You break an ampoule into a spoon of water and get it past his teeth. Nina holds his head.",
        ]);
      } else speak("", "", [ilyaSays(session.state)]);
    } else if (s.t === "fire" && teaT <= 0) {
      teaT = 25;
      tea();
      sound.pour();
      speak("", "", [TEA[teaN++ % TEA.length]]);
    }
  }

  addEventListener("keydown", (e) => {
    if (ui.get().phase !== "playing" || ui.get().invOpen || e.repeat) return;
    if (e.code === "KeyQ") close();
    if (e.code !== "KeyE") return;
    if (open) {
      takeAll();
      return;
    }
    if (!target || verb(target).off) return;
    if (target.t === "box") {
      holding = true;
      held = 0;
      sound.rummage();
    } else use(target);
  });
  addEventListener("keyup", (e) => {
    if (e.code === "KeyE") holding = false;
  });

  return {
    /** the villagers standing round the fire, for the bodies (gfx/wanderers.ts) */
    standing,
    /** The host answered: a found thing goes into the kit, a refused one comes back. */
    reply(r: Reply) {
      if (!r) return;
      const k = kit.get();
      const next = stow(k, r.kind, r.t === "got" ? r.tone : 0);
      if (next) {
        kit.set(next);
        if (r.t === "got") {
          sound.found(1);
          ui.note(`${KIND.get(r.kind)?.name ?? "Something"} put away`, "warm");
        }
      } else ui.note(`No room: the ${KIND.get(r.kind)?.name.toLowerCase()} is left behind`, "cold");
    },
    /** Each frame: what's in reach, the held search, the place open, the villagers turned to whoever talks. */
    update(dt: number, x: number, z: number, yaw: number, playing: boolean) {
      teaT = Math.max(0, teaT - dt);
      const fxd = -Math.sin(yaw),
        fzd = -Math.cos(yaw);
      // the nearest place in reach, the one faced most
      let best: Spot | null = null,
        score = Infinity;
      if (playing)
        for (const s of spots) {
          if (s.t === "talk" && !people.has(`v:${s.who}`)) continue;
          const dx = s.x - x,
            dz = s.z - z,
            d = Math.hypot(dx, dz);
          if (d > s.r) continue;
          const face = d > 0.01 ? (dx * fxd + dz * fzd) / d : 1;
          const sc = d - 1.5 * face;
          if (sc < score) {
            score = sc;
            best = s;
          }
        }
      if (best !== target) holding = false;
      target = best;
      // walked away from the place open: it closes
      if (open && Math.hypot(open.x - x, open.z - z) > open.r + 1.5) close();
      if (holding && target?.t === "box") {
        held += dt / SEARCH;
        if (held >= 1) {
          holding = false;
          held = 0;
          open = target;
          sound.open();
          showBox();
          if (!left(session.state, open.box).length) ui.note("Nothing here worth taking", "cold");
        }
      } else held = 0;
      showBox();
      // the prompt, only when it changes
      const p = ui.get().prompt;
      const want = target && !open ? { ...verb(target), hold: target.t === "box" ? held : 0 } : null;
      if (
        (want === null) !== (p === null) ||
        (want && p && (want.verb !== p.verb || Math.abs(want.hold - p.hold) > 0.01 || !!want.off !== !!p.off))
      )
        ui.set({ prompt: want });
      // whoever's talking turns to you; the rest face the fire, a little restless
      for (const [who, r] of villager) {
        const q = r.poses[0];
        const want =
          who === talking
            ? Math.atan2(q[1] - x, q[3] - z)
            : Math.atan2(q[1] - fx, q[3] - fz) + 0.15 * Math.sin(performance.now() / 2900 + q[1]);
        let d = want - q[4];
        d = Math.atan2(Math.sin(d), Math.cos(d));
        q[4] += d * Math.min(1, dt * 3);
        // shivering away from the fire at night, easier by day
        r.cold = 0.55 + 0.35 * nightAt(session.state.time);
      }
    },
  };
}

export type Interact = ReturnType<typeof makeInteract>;
