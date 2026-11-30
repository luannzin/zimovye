// What E does where you stand (docs/GAME.md, The first playable): search a house, a shed, a car or the
// mine's first-aid room (a held E, then E takes what fits and Q leaves it); pick up what lies about
// (world: loot.ts); talk to a villager (options to scroll through, E to ask, Q to leave); look in on
// Ilya and give him what he needs; drink tea at the fire. And the villagers themselves, standing
// round the fire for the bodies to draw (gfx/wanderers.ts). Knows the world's places, the session and
// the kit; draws nothing: the HUD shows what you can do on the right, the place searched, the
// conversation, the lines and the callout over a thing to pick up (ui/hud.tsx `Tip`).
import { HOUSE, HOUSES, heightAt, LOOT, LOOT_KINDS, PROP, type World } from "@zimovye/world";
import { carried, KIND, type Loadout, stow, without } from "./gear";
import type { Remote } from "./net";
import type { Session } from "./session";
import {
  dayOf,
  ilyaSays,
  left,
  nightAt,
  paper,
  type Reply,
  type Topic,
  topics,
  VILLAGERS,
  type Who,
} from "./sim";
import { sound } from "./ui/sound";
import { type Action, ui } from "./ui/store";

type Place =
  | { t: "box"; box: string; title: string; ru: string; verb: string }
  | { t: "loot"; i: number; kind: string }
  | { t: "talk"; who: Who }
  | { t: "ilya" }
  | { t: "fire" };
type Spot = Place & { x: number; y: number; z: number; r: number };
type Loot = Extract<Spot, { t: "loot" }>;

/** How long a search takes, held, seconds. */
const SEARCH = 1.4;
/** How near a thing lying about is noticed (m): its callout shows, its prompt dim until it's in reach. */
const NOTICE = 5;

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
  izba: ["Casa", "Изба", "Revistar"],
  burnt: ["Casa queimada", "Пепелище", "Revirar as cinzas"],
  shed: ["Galpão", "Сарай", "Revistar"],
  car: ["Carro", "Машина", "Revistar"],
  aid: ["Armário de primeiros socorros", "Медпункт", "Revistar"],
};

// the tip the first time each kind of place is in reach (ui/store.ts `hint`)
const HINTS: Record<Place["t"], string> = {
  box: "Segure [E] para revistar. O que você leva some para todo mundo.",
  loot: "Aperte [E] para pegar. Rublos, cartuchos e papéis vão para os bolsos.",
  talk: "Aperte [E] para conversar. Use a rodinha ou [↑] [↓] para escolher o que perguntar, [Q] para sair.",
  ilya: "Aperte [E] para ver como o Ilya está.",
  fire: "Aperte [E] para tomar chá junto ao fogo. Ficar perto dele aquece e seca você.",
};

// what the kettle gives, said as it's poured (one after another)
const TEA = [
  "Vera serve da chaleira nas brasas: folhas de bétula e água de neve, pelando.",
  "Pyotr passa a caneca sem dizer nada. Ela queima os dedos através das luvas.",
  'Nina enche a caneca até a boca. "Bebe tudo. Você está cinza."',
];

export function makeInteract(
  world: World,
  session: Session,
  pid: string,
  kit: { get: () => Loadout; set: (k: Loadout) => void },
  /** a drink from the kettle: thirst and the cold taken off */
  tea: () => void,
  /** something picked up that isn't kit: money, cartridges, a paper (with what's written on it) */
  gain: (kind: string, n: number, text?: string) => void,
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
  // the miners' first-aid room, down in Shaft No. 9 (layout.ts `cave.aid`)
  const [ax, az] = world.layout.cave.aid;
  box("aid", { x: ax, y: heightAt(G, ax, az), z: az, r: 2.4 });
  spots.push({ t: "fire", x: fx, y: fy, z: fz, r: 3.1 });
  // what lies about
  const L = world.loot;
  for (let o = 0; o < L.length; o += LOOT)
    spots.push({
      t: "loot",
      i: o / LOOT,
      kind: LOOT_KINDS[L[o + 3]],
      x: L[o],
      y: L[o + 1],
      z: L[o + 2],
      r: 1.7,
    });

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

  // --- what's in reach, the held search, the place open, the conversation, the lines being said ---
  let target: Spot | null = null,
    /** the nearest thing lying about within NOTICE, in reach or not */
    noticed: Loot | null = null,
    held = 0,
    holding = false,
    open: Extract<Spot, { t: "box" }> | null = null,
    teaT = 0,
    teaN = 0,
    lineKey = 0;
  /** the conversation: who with, what can be asked, which is chosen */
  let talk: { spot: Extract<Spot, { t: "talk" }>; options: Topic[]; sel: number } | null = null;
  /** the things asked for that are papers, to know which one came (the reply says only its kind) */
  const asked: number[] = [];
  /**
   * What's been asked in this world, kept in this browser: who, the question, and how Ilya was then
   * (his fever breaking, or his death, makes every question new again; the answers themselves can't
   * be the mark, as asking Nina changes hers).
   */
  const heardKey = () => `asked:${session.slot?.id ?? ""}`;
  const heardOf = (who: string, o: Topic) => `${who}|${o.label}|${session.state.ilya}`;
  /** this world's, read once (and kept here even where the browser won't store it) */
  let heardIn = "",
    heardSet = new Set<string>();
  function heard(): Set<string> {
    const key = heardKey();
    if (key === heardIn) return heardSet;
    heardIn = key;
    try {
      const v: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
      heardSet = new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
    } catch {
      heardSet = new Set();
    }
    return heardSet;
  }
  const timers: number[] = [];
  let shown = "",
    said = "";

  /** Says `lines` one after another, each long enough to read; `who` "" for what you see, not hear. */
  function speak(who: string, ru: string, lines: string[], voice = "") {
    for (const t of timers.splice(0)) clearTimeout(t);
    let at = 0;
    for (const text of lines) {
      timers.push(
        window.setTimeout(() => ui.set({ line: { who, ru, voice, text, key: ++lineKey } }), at * 1000),
      );
      at += Math.max(3, text.split(" ").length * 0.33);
    }
    timers.push(window.setTimeout(() => ui.set({ line: null }), at * 1000));
  }

  const antibiotics = () => carried(kit.get()).find((it) => it.kind === "item_antibiotics") ?? null;
  const gone = (s: Spot) =>
    (s.t === "box" || s.t === "loot") &&
    session.state.taken[s.t === "box" ? s.box : `loot:${s.i}`] !== undefined &&
    left(session.state, s.t === "box" ? s.box : `loot:${s.i}`).length === 0;

  /** What E does at a spot, and what the spot is called on the right-hand list. */
  function verb(s: Spot): { verb: string; name: string; off?: boolean } {
    if (s.t === "box")
      return gone(s) ? { verb: "Nada sobrou", name: s.title, off: true } : { verb: s.verb, name: s.title };
    if (s.t === "talk") return { verb: "Conversar", name: VILLAGERS[s.who].name };
    if (s.t === "loot") return { verb: "Pegar", name: s.kind };
    if (s.t === "ilya")
      return {
        verb: antibiotics() && session.state.ilya === "sick" ? "Dar os antibióticos" : "Ver como está",
        name: "Casa do Ilya",
      };
    return teaT > 0
      ? { verb: "A chaleira está nas brasas", name: "A fogueira", off: true }
      : { verb: "Tomar chá", name: "A fogueira" };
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
    if (talk) {
      // leaving the conversation cuts it short: the line being said stops too
      talk = null;
      for (const t of timers.splice(0)) clearTimeout(t);
      ui.set({ talk: null, line: null });
    }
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
        ui.note("Ninguém está segurando o mundo ainda: espere um pouco", "cold");
        return;
      }
    }
    if (full) ui.note("Sem espaço para o resto", "cold");
  }

  /** The conversation, as the HUD shows it. */
  function showTalk() {
    if (!talk) return;
    const { who } = talk.spot;
    const known = heard();
    ui.set({
      talk: {
        who,
        name: VILLAGERS[who].name,
        options: talk.options.map((o) => o.label),
        asked: talk.options.map((o) => known.has(heardOf(who, o))),
        sel: talk.sel,
      },
    });
  }
  /** Asks the chosen thing (or says goodbye). */
  function ask() {
    if (!talk) return;
    const { spot, options, sel } = talk;
    const o = options[sel];
    if (!o.lines.length) {
      close();
      return;
    }
    const v = VILLAGERS[spot.who];
    speak(v.name, v.ru, o.lines, spot.who);
    const known = heard();
    known.add(heardOf(spot.who, o));
    try {
      localStorage.setItem(heardKey(), JSON.stringify([...known]));
    } catch {}
    // the first time Nina tells someone about Ilya, she has asked them (sim.ts `act`)
    session.ask({ t: "talk", who: spot.who });
    talk.options = topics(session.state, spot.who, pid);
    // asked, it's dimmed at once, and the choice moves on to the next question not yet asked (or
    // goodbye, which is never marked)
    const at = Math.max(
      0,
      talk.options.findIndex((t) => t.label === o.label),
    );
    const next = talk.options.findIndex((t, i) => i > at && !known.has(heardOf(spot.who, t)));
    talk.sel = next < 0 ? talk.options.length - 1 : next;
    sound.hover();
    showTalk();
  }

  function use(s: Spot) {
    if (s.t === "talk") {
      talk = { spot: s, options: topics(session.state, s.who, pid), sel: 0 };
      sound.open();
      showTalk();
    } else if (s.t === "loot") {
      if (session.ask({ t: "take", box: `loot:${s.i}`, i: 0 })) {
        if (s.kind === "letter" || s.kind === "photo") asked.push(s.i);
      } else ui.note("Ninguém está segurando o mundo ainda: espere um pouco", "cold");
    } else if (s.t === "ilya") {
      const a = antibiotics();
      if (a && session.state.ilya === "sick") {
        kit.set(without(kit.get(), a));
        session.ask({ t: "give", kind: a.kind });
        speak("", "", [
          "Você quebra uma ampola numa colher d'água e a faz passar pelos dentes dele. Nina segura a cabeça do menino.",
        ]);
      } else speak("", "", [ilyaSays(session.state)]);
    } else if (s.t === "fire" && teaT <= 0) {
      teaT = 25;
      tea();
      sound.pour();
      speak("", "", [TEA[teaN++ % TEA.length]]);
    }
  }

  const move = (by: number) => {
    if (!talk) return;
    talk.sel = (talk.sel + by + talk.options.length) % talk.options.length;
    sound.hover();
    showTalk();
  };
  const busy = () => ui.get().phase !== "playing" || ui.get().invOpen || ui.get().mapOpen;
  addEventListener("keydown", (e) => {
    if (busy() || e.repeat) return;
    if (e.code === "KeyQ") close();
    if (talk && (e.code === "ArrowUp" || e.code === "ArrowDown")) move(e.code === "ArrowUp" ? -1 : 1);
    if (e.code !== "KeyE") return;
    if (talk) return ask();
    if (open) return takeAll();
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
  addEventListener("wheel", (e) => {
    if (talk && !busy()) move(Math.sign(e.deltaY));
  });

  /** The right-hand list: what the keys do here, and who or what it's about. */
  function actions(): { list: Action[]; name: string; voice?: string } | null {
    if (talk)
      return {
        list: [
          { label: "Perguntar", key: "E" },
          { label: "Sair", key: "Q" },
        ],
        name: VILLAGERS[talk.spot.who].name,
        voice: talk.spot.who,
      };
    if (open)
      return {
        list: [
          { label: "Pegar tudo", key: "E" },
          { label: "Sair", key: "Q" },
        ],
        name: open.title,
      };
    if (!target || target.t === "loot") return null;
    const v = verb(target);
    return {
      list: [{ label: v.verb, key: "E", hold: target.t === "box" ? held : undefined, off: v.off }],
      name: v.name,
      voice: target.t === "talk" ? target.who : undefined,
    };
  }

  return {
    /** the villagers standing round the fire, for the bodies (gfx/wanderers.ts) */
    standing,
    /** Nina's house, where Ilya lies */
    ilya: spots.find((s) => s.t === "ilya") ?? { x: fx, z: fz },
    /** who's being talked to, for the options beside them (main.ts puts them on the screen) */
    get talking() {
      return talk?.spot ?? null;
    },
    /**
     * The thing lying about the callout points at (main.ts puts it on the screen): the one in reach,
     * else the nearest noticed while nothing else is in reach and no place or conversation is open.
     */
    get tip(): { spot: Loot; reach: boolean } | null {
      if (open || talk) return null;
      if (target?.t === "loot") return gone(target) ? null : { spot: target, reach: true };
      return !target && noticed && !gone(noticed) ? { spot: noticed, reach: false } : null;
    },
    /** The host answered: a found thing goes into the kit (or the wallet, the cartridges, the journal), a refused one comes back. */
    reply(r: Reply) {
      if (!r) return;
      if (r.t === "got" && !KIND.has(r.kind)) {
        let text: string | undefined;
        if (r.kind === "letter" || r.kind === "photo") {
          const k = asked.findIndex((i) => LOOT_KINDS[L[i * LOOT + 3]] === r.kind);
          text = paper(world.seed, k >= 0 ? asked.splice(k, 1)[0] : 0, r.kind);
        }
        sound.found(1);
        gain(r.kind, r.n ?? 1, text);
        return;
      }
      const next = stow(kit.get(), r.kind, r.t === "got" ? r.tone : 0);
      if (next) {
        kit.set(next);
        if (r.t === "got") {
          sound.found(1);
          gain(r.kind, 1);
        }
      } else ui.note(`Sem espaço: ${KIND.get(r.kind)?.name ?? r.kind} ficou para trás`, "cold");
    },
    /** Each frame: what's in reach, the held search, the place open, the villagers turned to whoever talks. */
    update(dt: number, x: number, z: number, yaw: number, playing: boolean) {
      teaT = Math.max(0, teaT - dt);
      const fxd = -Math.sin(yaw),
        fzd = -Math.cos(yaw);
      // the nearest place in reach, the one faced most
      let best: Spot | null = null,
        score = Infinity,
        near = NOTICE;
      noticed = null;
      if (playing)
        for (const s of spots) {
          if (s.t === "talk" && !people.has(`v:${s.who}`)) continue;
          const dx = s.x - x,
            dz = s.z - z,
            d = Math.hypot(dx, dz);
          if (s.t === "loot" && d < near && !gone(s)) {
            noticed = s;
            near = d;
          }
          if (d > s.r || (s.t === "loot" && gone(s))) continue;
          const face = d > 0.01 ? (dx * fxd + dz * fzd) / d : 1;
          const sc = d - 1.5 * face;
          if (sc < score) {
            score = sc;
            best = s;
          }
        }
      if (best !== target) {
        holding = false;
        // a thing coming into reach: a faint click as its key arrives
        if (best?.t === "loot") sound.hover();
      }
      target = best;
      if (target) ui.hint(`near:${target.t}`, HINTS[target.t]);
      // walked away from the place open, or out of earshot of the one talked to: it closes
      if (open && Math.hypot(open.x - x, open.z - z) > open.r + 1.5) close();
      if (talk && Math.hypot(talk.spot.x - x, talk.spot.z - z) > talk.spot.r + 0.6) close();
      if (holding && target?.t === "box") {
        held += dt / SEARCH;
        if (held >= 1) {
          holding = false;
          held = 0;
          open = target;
          sound.open();
          showBox();
          if (!left(session.state, open.box).length) ui.note("Nada aqui que valha a pena levar", "cold");
        }
      } else held = 0;
      showBox();
      // the right-hand list and the callout, only when they change
      const a = playing ? actions() : null;
      const t = this.tip,
        tip = t && { kind: t.spot.kind, i: t.spot.i, reach: t.reach };
      const key = JSON.stringify([a, tip]);
      if (key !== said) {
        said = key;
        ui.set({ actions: a, tip });
      }
      // whoever's talking turns to you; the rest face the fire, a little restless
      const speaking = ui.get().line?.voice;
      for (const [who, r] of villager) {
        const q = r.poses[0];
        const facing = who === talk?.spot.who || who === speaking;
        const want = facing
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
