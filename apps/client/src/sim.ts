// The shared world's rules (docs/GAME.md, The first playable): the clock, the places searched, the
// villagers, what they remember, and Ilya. Plain data and pure functions, no rendering and no
// network: the host runs `step` and `act` (session.ts), every player keeps a copy of the `State`,
// and a save is the state as JSON. What a place holds is rolled from the seed, so the state only
// says what was taken from it.
import { hash2, LOOT_KINDS, lootKind } from "@zimovye/world";
import { KIND, TONES } from "./gear";

/** Seconds of play in a day (docs/GAME.md: about 48 minutes). */
export const DAY = 2880;
/** The hour the first morning starts at. */
const START = 7.5;
/** When Ilya dies if nothing has come: dusk (20:00) on the third day, seconds in. */
export const DEADLINE = ((2 * 24 + 20 - START) / 24) * DAY;

/** The hour of the day at `t` seconds in, 0..24. */
export const hourOf = (t: number) => (START + (t / DAY) * 24) % 24;
/** Which day it is at `t` (the first is 1). */
export const dayOf = (t: number) => Math.floor((START + (t / DAY) * 24) / 24) + 1;
const smooth = (a: number, b: number, x: number) => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
/** 0 by day, 1 by night: the light goes from 18:30 to 20:30 and comes back from 5:00 to 7:00. */
export function nightAt(t: number) {
  const h = hourOf(t);
  return 1 - smooth(5, 7, h) * (1 - smooth(18.5, 20.5, h));
}

export const VILLAGERS = {
  nina: { name: "Nina Petrovna", ru: "Нина Петровна" },
  pyotr: { name: "Pyotr", ru: "Пётр" },
  vera: { name: "Vera Ivanovna", ru: "Вера Ивановна" },
};
export type Who = keyof typeof VILLAGERS;

/** Something the village remembers about a player: Nina asked them for help, or they brought it. */
export type Memory = { pid: string; name: string; what: "asked" | "brought"; day: number };
/** How many memories the village keeps (the oldest asks go first). */
const KEEP = 24;

export type State = {
  v: 1;
  seed: number;
  /** seconds since the first morning began */
  time: number;
  /** each searched place's id and the indexes taken from what it held */
  taken: Record<string, number[]>;
  ilya: "sick" | "well" | "dead";
  memory: Memory[];
};

export function fresh(seed: number): State {
  return { v: 1, seed, time: 0, taken: {}, ilya: "sick", memory: [] };
}

// --- what a place holds ------------------------------------------------------------------------------

/** A thing found: a kind of kit (gear.ts) or of loot (world: loot.ts), its dye, how many (notes, cartridges). */
export type Found = { kind: string; tone: number; n?: number };
/** Anything that can be found: kit, or loot that isn't kit (money, cartridges, papers). */
const FINDABLE = (k: unknown): k is string =>
  typeof k === "string" && (KIND.has(k) || (LOOT_KINDS as readonly string[]).includes(k));
/** What each kind of place can hold: how many things, and what, weighted. */
const TABLES: Record<string, { n: [number, number]; from: [string, number][] }> = {
  izba: {
    n: [1, 3],
    from: [
      ["item_tin", 3],
      ["item_bread", 3],
      ["item_pickles", 2],
      ["item_potato", 3],
      ["item_matches", 1],
      ["item_bandage", 0.6],
      ["hat_knit", 0.4],
      ["face_scarf", 0.4],
      ["hands_mittens", 0.4],
      ["feet_valenki", 0.25],
    ],
  },
  burnt: { n: [0, 1], from: [["item_tin", 1]] },
  shed: {
    n: [0, 2],
    from: [
      ["item_potato", 3],
      ["item_tin", 1],
      ["slung_axe", 0.3],
    ],
  },
  car: {
    n: [0, 2],
    from: [
      ["item_tin", 1],
      ["item_matches", 1],
      ["item_compass", 0.6],
      ["item_bandage", 0.6],
      ["face_mask", 0.4],
    ],
  },
};

/**
 * What the place `box` held before anyone searched it (ids: `izba:3`, `shed:12`, `car:20`, `aid`, and
 * `loot:7`, the 7th thing lying about: world/loot.ts).
 */
export function contents(seed: number, box: string): Found[] {
  if (box === "aid")
    return [
      { kind: "item_antibiotics", tone: 0 },
      { kind: "item_bandage", tone: 0 },
    ];
  const m = /^([a-z]+):(\d{1,4})$/.exec(box);
  if (m?.[1] === "loot") return [{ ...lootKind(seed, Number(m[2])), tone: 0 }];
  const t = m && TABLES[m[1]];
  if (!m || !t) return [];
  const k = Number(m[2]),
    salt = m[1].charCodeAt(0) * 131 + m[1].length;
  const r = (i: number) => hash2(k * 37 + i, salt, seed);
  const n = t.n[0] + Math.floor(r(0) * (t.n[1] - t.n[0] + 1));
  const total = t.from.reduce((s, [, w]) => s + w, 0);
  const out: Found[] = [];
  for (let i = 0; i < n; i++) {
    let x = r(i + 1) * total,
      kind = t.from[t.from.length - 1][0];
    for (const [id, w] of t.from) {
      x -= w;
      if (x < 0) {
        kind = id;
        break;
      }
    }
    const dye = KIND.get(kind)?.dye;
    out.push({ kind, tone: dye ? Math.floor(r(i + 50) * TONES[dye].length) : 0 });
  }
  return out;
}

/** What's still there: each thing with its index in `contents`. */
export function left(s: State, box: string) {
  const gone = new Set(s.taken[box] ?? []);
  return contents(s.seed, box)
    .map((f, i) => ({ ...f, i }))
    .filter((f) => !gone.has(f.i));
}

// --- what players ask of the world ---------------------------------------------------------------------

export type Intent =
  | { t: "take"; box: string; i: number }
  | { t: "give"; kind: string }
  | { t: "talk"; who: Who };
/** The host's answer to the one who asked: a thing found (`n` of it), or one handed back. */
export type Reply = { t: "got"; kind: string; tone: number; n?: number } | { t: "back"; kind: string } | null;

/** An intent off the network, or null when it isn't one. */
export function intent(x: unknown): Intent | null {
  if (!x || typeof x !== "object") return null;
  const o = x as Record<string, unknown>;
  if (o.t === "take" && typeof o.box === "string" && o.box.length <= 16 && Number.isInteger(o.i))
    return { t: "take", box: o.box, i: o.i as number };
  if (o.t === "give" && typeof o.kind === "string" && KIND.has(o.kind)) return { t: "give", kind: o.kind };
  if (o.t === "talk" && typeof o.who === "string" && Object.hasOwn(VILLAGERS, o.who))
    return { t: "talk", who: o.who as Who };
  return null;
}

/** A reply off the network, or null when it isn't one. */
export function reply(x: unknown): Reply {
  const o = x as Record<string, unknown>;
  if (!o || !FINDABLE(o.kind)) return null;
  if (o.t === "back" && KIND.has(o.kind)) return { t: "back", kind: o.kind };
  const n = o.n === undefined ? 1 : o.n;
  if (
    o.t === "got" &&
    Number.isInteger(o.tone) &&
    (o.tone as number) >= 0 &&
    (o.tone as number) < 8 &&
    Number.isInteger(n) &&
    (n as number) >= 1 &&
    (n as number) <= 1000
  )
    return { t: "got", kind: o.kind, tone: o.tone as number, n: n as number };
  return null;
}

function remember(s: State, m: Memory) {
  s.memory.push(m);
  if (s.memory.length > KEEP)
    s.memory.splice(
      Math.max(
        0,
        s.memory.findIndex((x) => x.what === "asked"),
      ),
      1,
    );
}
const knows = (s: State, pid: string, what: Memory["what"]) =>
  s.memory.some((m) => m.pid === pid && m.what === what);

/** Applies what player `pid` (called `name`) asked for; returns what to tell them. */
export function act(s: State, pid: string, name: string, x: Intent): Reply {
  if (x.t === "take") {
    // (a place that holds nothing, or a thing that isn't there, leaves no mark: nothing off the
    // network grows the save)
    const there = contents(s.seed, x.box);
    const gone = s.taken[x.box] ?? [];
    if (x.i < 0 || x.i >= there.length || gone.includes(x.i)) return null;
    s.taken[x.box] = [...gone, x.i];
    return { t: "got", ...there[x.i] };
  }
  if (x.t === "give") {
    if (x.kind !== "item_antibiotics" || s.ilya !== "sick") return { t: "back", kind: x.kind };
    s.ilya = "well";
    remember(s, { pid, name, what: "brought", day: dayOf(s.time) });
    return null;
  }
  // the first time Nina tells someone about Ilya, she has asked them
  if (x.who === "nina" && s.ilya === "sick" && !knows(s, pid, "asked"))
    remember(s, { pid, name, what: "asked", day: dayOf(s.time) });
  return null;
}

/** Time passes; Ilya dies at the deadline if nothing came. */
export function step(s: State, dt: number) {
  s.time += dt;
  if (s.ilya === "sick" && s.time >= DEADLINE) s.ilya = "dead";
}

// --- what the villagers say ------------------------------------------------------------------------------

/** What `who` says to player `pid` now, line by line. */
export function say(s: State, who: Who, pid: string): string[] {
  const day = dayOf(s.time),
    night = nightAt(s.time) > 0.5;
  const brought = s.memory.find((m) => m.what === "brought");
  if (who === "nina") {
    if (s.ilya === "well")
      return brought?.pid === pid
        ? [
            "You went down that mine for him. Sit by the fire. Eat something.",
            "I won't forget it. Not while I live.",
          ]
        : [
            `${brought?.name ?? "Someone"} brought it. He's sleeping. Really sleeping, the first time in days.`,
          ];
    if (s.ilya === "dead")
      return knows(s, pid, "asked")
        ? ["I asked you. You had legs, and you had three days."]
        : ["He's gone. Leave me be."];
    if (!knows(s, pid, "asked"))
      return [
        "Ilya's burning up. Two nights now he's been talking to people who aren't there.",
        "Pyotr says the miners kept medicine at Shaft No. 9. I can't walk that far. You can.",
      ];
    if (day >= 3) return ["Tonight, Pyotr says. If nothing comes by tonight..."];
    if (day === 2) return ["He's worse. He called me by his mother's name this morning."];
    return ["Go while it's light. Pyotr knows the way."];
  }
  if (who === "pyotr") {
    if (night) return ["Stay by the fire. Nobody walks out there in the dark. Not anymore."];
    if (s.ilya === "well") return ["The boy will live. Now we need meat, or none of us will."];
    if (s.ilya === "dead") return ["Nina hasn't said a word since. Leave her be a while."];
    return [
      "The miners kept a first-aid room down in Shaft No. 9. Down the road to the crossroads, then the road that ends under the mountain. You'll see the mountain from the crossroads.",
      "Take a light. It's black as a cellar in there, and colder than out here.",
    ];
  }
  if (s.ilya === "dead") return ["Three of us now. I wrote his name last night, and then I crossed it out."];
  if (brought?.pid === pid) return ["Nina told me what you did. It's in the book now."];
  if (s.ilya === "well") return ["Still four of us. I wrote that down too, and underlined it."];
  return [
    "Four of us left in Zarechye, counting Ilya. And you. I write it down every evening.",
    "Search the houses. Their people won't be needing any of it.",
  ];
}

/** Something to ask a villager: what the option says, and what's said back (none: goodbye). */
export type Topic = { label: string; lines: string[] };

/** What `who` can be asked now, by player `pid`; the last is always goodbye. */
export function topics(s: State, who: Who, pid: string): Topic[] {
  const out: Topic[] = [];
  if (who === "nina")
    out.push({ label: s.ilya === "dead" ? "Nina…" : "How is Ilya?", lines: say(s, who, pid) });
  if (who === "pyotr") {
    if (s.ilya === "sick")
      out.push({
        label: "Where would there be medicine?",
        lines: say({ ...s, time: DAY / 2 }, who, pid),
      });
    out.push({ label: "How are things?", lines: say(s, who, pid).slice(0, 1) });
    out.push({
      label: "What's out there?",
      lines: [
        "Wolves, at night, in packs, and bolder every week.",
        "And something bigger. Tracks by the ostrog like a bear's, but wider than any bear's.",
      ],
    });
  }
  if (who === "vera") {
    out.push({ label: "How many are left?", lines: say(s, who, pid) });
    out.push({
      label: "What do you write in that book?",
      lines: [
        "Who's left, and who's gone. Somebody has to remember who lived here.",
        "The district's people, all of them. Not just the ones the radio counted.",
      ],
    });
  }
  out.push({ label: "Goodbye", lines: [] });
  return out;
}

/** What's written on a paper found lying about (`kind` letter or photo), the `i`th: the seed's. */
export function paper(seed: number, i: number, kind: "letter" | "photo") {
  const NAMES = [
    "Galina",
    "Anatoly",
    "Lyuba",
    "Semyon",
    "Tamara",
    "Viktor",
    "Zoya",
    "Grigory",
    "Olga",
    "Mikhail",
  ];
  const name = (k: number) => NAMES[Math.floor(hash2(i, k, seed) * NAMES.length)];
  const pick = <T>(list: T[], k: number) => list[Math.floor(hash2(i, k, seed) * list.length)];
  if (kind === "photo")
    return pick(
      [
        `${name(1)} and ${name(2)} by a lake in summer. On the back: "Before the shift, the last good day."`,
        `A class photograph outside the school. One face is circled in pencil: ${name(3)}.`,
        `Miners at the head of Shaft No. 9, squinting into the sun. Someone has written the date: the week before.`,
        `A wedding: ${name(4)}, laughing, snow in her hair. "We'll come back for you," on the back.`,
      ],
      5,
    );
  return pick(
    [
      `${name(1)}, they're taking the families from the other side of the river first. They say ours come tomorrow. — ${name(2)}`,
      `To whoever finds this: the evacuation order came the day BEFORE the flash. Ask why. — ${name(3)}`,
      `Mama, the soldiers turned the buses round at the checkpoint. We are walking back to Zarechye. — ${name(4)}`,
      `${name(1)}, the clocks in the closed city stopped at 4:12. Ours stopped at 4:40. Think about that. — ${name(2)}`,
      `List of families for the second convoy: ${name(1)}, ${name(3)}, ${name(4)}... (the rest is burnt)`,
    ],
    6,
  );
}

/** What Ilya's door says. */
export function ilyaSays(s: State) {
  if (s.ilya === "well") return "Ilya sleeps. The fever's broken.";
  if (s.ilya === "dead") return "The bed is empty. Nina has folded the blanket.";
  const day = dayOf(s.time);
  return day >= 3
    ? "Ilya doesn't wake when you come in. His breath rattles."
    : day === 2
      ? "Ilya's lips are cracked. He doesn't know you."
      : "Ilya lies under three blankets, shivering, burning to the touch.";
}

// --- kept and sent --------------------------------------------------------------------------------------

/** A state read back from storage or the network, or null when it isn't one. */
export function parse(x: unknown): State | null {
  if (!x || typeof x !== "object") return null;
  const o = x as State;
  if (o.v !== 1 || !Number.isInteger(o.seed) || !Number.isFinite(o.time) || o.time < 0) return null;
  if (!["sick", "well", "dead"].includes(o.ilya) || !o.taken || typeof o.taken !== "object") return null;
  const taken: State["taken"] = {};
  for (const [box, list] of Object.entries(o.taken)) {
    if (box.length > 16 || !Array.isArray(list) || !list.every((i) => Number.isInteger(i))) return null;
    taken[box] = list.slice(0, 16);
  }
  if (!Array.isArray(o.memory)) return null;
  const memory: Memory[] = [];
  for (const m of o.memory.slice(-KEEP))
    if (
      m &&
      typeof m.pid === "string" &&
      m.pid.length <= 32 &&
      typeof m.name === "string" &&
      m.name.length <= 18 &&
      ["asked", "brought"].includes(m.what) &&
      Number.isInteger(m.day)
    )
      memory.push({ pid: m.pid, name: m.name, what: m.what, day: m.day });
  return { v: 1, seed: o.seed, time: o.time, taken, ilya: o.ilya, memory };
}
