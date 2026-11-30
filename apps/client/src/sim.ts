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
            "Você desceu naquela mina por ele. Senta perto do fogo. Come alguma coisa.",
            "Eu não vou esquecer. Não enquanto eu viver.",
          ]
        : [
            `${brought?.name ?? "Alguém"} trouxe o remédio. Ele está dormindo. Dormindo de verdade, pela primeira vez em dias.`,
          ];
    if (s.ilya === "dead")
      return knows(s, pid, "asked")
        ? ["Eu pedi a você. Você tinha pernas, e tinha três dias."]
        : ["Ele se foi. Me deixa em paz."];
    if (!knows(s, pid, "asked"))
      return [
        "O Ilya está ardendo em febre. Faz duas noites que ele conversa com gente que não está aqui.",
        "O Pyotr diz que os mineiros guardavam remédio na Mina nº 9. Eu não aguento andar até lá. Você aguenta.",
      ];
    if (day >= 3) return ["Esta noite, diz o Pyotr. Se nada chegar até esta noite..."];
    if (day === 2) return ["Ele piorou. Hoje de manhã me chamou pelo nome da mãe."];
    return ["Vai enquanto está claro. O Pyotr sabe o caminho."];
  }
  if (who === "pyotr") {
    if (night) return ["Fica perto do fogo. Ninguém anda lá fora no escuro. Não mais."];
    if (s.ilya === "well") return ["O menino vai viver. Agora precisamos de carne, ou nenhum de nós vai."];
    if (s.ilya === "dead") return ["A Nina não disse uma palavra desde então. Deixa ela quieta um tempo."];
    return [
      "Os mineiros tinham uma enfermaria lá embaixo, na Mina nº 9. Pega a estrada até a encruzilhada, depois a estrada que acaba no pé da montanha. Da encruzilhada você vê a montanha.",
      "Leva luz. Lá dentro é escuro feito porão, e mais frio que aqui fora.",
    ];
  }
  if (s.ilya === "dead") return ["Agora somos três. Escrevi o nome dele ontem à noite, e depois risquei."];
  if (brought?.pid === pid) return ["A Nina me contou o que você fez. Já está no caderno."];
  if (s.ilya === "well") return ["Ainda somos quatro. Escrevi isso também, e sublinhei."];
  return [
    "Sobramos quatro em Zarechye, contando o Ilya. E você. Eu anoto isso toda noite.",
    "Revista as casas. O povo delas não vai mais precisar de nada.",
  ];
}

/** Something to ask a villager: what the option says, and what's said back (none: goodbye). */
export type Topic = { label: string; lines: string[] };

/** What `who` can be asked now, by player `pid`; the last is always goodbye. */
export function topics(s: State, who: Who, pid: string): Topic[] {
  const out: Topic[] = [];
  if (who === "nina")
    out.push({ label: s.ilya === "dead" ? "Nina…" : "Como está o Ilya?", lines: say(s, who, pid) });
  if (who === "pyotr") {
    if (s.ilya === "sick")
      out.push({
        label: "Onde teria remédio?",
        lines: say({ ...s, time: DAY / 2 }, who, pid),
      });
    out.push({ label: "Como andam as coisas?", lines: say(s, who, pid).slice(0, 1) });
    out.push({
      label: "O que tem lá fora?",
      lines: [
        "Lobos, à noite, em bando, e mais ousados a cada semana.",
        "E uma coisa maior. Rastros perto do ostrog como os de um urso, mas mais largos que os de qualquer urso.",
      ],
    });
  }
  if (who === "vera") {
    out.push({ label: "Quantos sobraram?", lines: say(s, who, pid) });
    out.push({
      label: "O que você escreve nesse caderno?",
      lines: [
        "Quem ficou, e quem se foi. Alguém tem que lembrar de quem morava aqui.",
        "O povo do distrito, todo ele. Não só os que o rádio contou.",
      ],
    });
  }
  out.push({ label: "Até logo", lines: [] });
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
        `${name(1)} e ${name(2)} à beira de um lago, no verão. No verso: "Antes do turno, o último dia bom."`,
        `Uma foto de turma em frente à escola. Um rosto está circulado a lápis: ${name(3)}.`,
        `Mineiros na boca da Mina nº 9, apertando os olhos contra o sol. Alguém escreveu a data: a semana anterior.`,
        `Um casamento: ${name(4)}, rindo, com neve no cabelo. "Vamos voltar para buscar você", no verso.`,
      ],
      5,
    );
  return pick(
    [
      `${name(1)}, estão levando primeiro as famílias do outro lado do rio. Dizem que as nossas vão amanhã. — ${name(2)}`,
      `A quem encontrar isto: a ordem de evacuação chegou um dia ANTES do clarão. Pergunte por quê. — ${name(3)}`,
      `Mamãe, os soldados mandaram os ônibus voltarem no posto de controle. Estamos voltando a pé para Zarechye. — ${name(4)}`,
      `${name(1)}, os relógios da cidade fechada pararam às 4:12. Os nossos pararam às 4:40. Pense nisso. — ${name(2)}`,
      `Lista de famílias para o segundo comboio: ${name(1)}, ${name(3)}, ${name(4)}... (o resto está queimado)`,
    ],
    6,
  );
}

/** What Ilya's door says. */
export function ilyaSays(s: State) {
  if (s.ilya === "well") return "O Ilya dorme. A febre passou.";
  if (s.ilya === "dead") return "A cama está vazia. A Nina dobrou o cobertor.";
  const day = dayOf(s.time);
  return day >= 3
    ? "O Ilya não acorda quando você entra. A respiração dele chia."
    : day === 2
      ? "Os lábios do Ilya estão rachados. Ele não reconhece você."
      : "O Ilya está debaixo de três cobertores, tremendo, ardendo ao toque.";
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
