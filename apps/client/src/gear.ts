// What a survivor wears and carries (docs/CHARACTERS.md): every piece of kit, where it goes, how much
// room it takes in a pack, how warm it keeps you. Plain data and rules, shared by the game (which
// dresses the figure from it: gfx/wanderers.ts), the lobby (net.ts sends what you wear) and the
// inventory screen (ui/inventory.tsx).
//
// A pack is a grid, Resident Evil's attaché case: each thing takes a block of cells, turned or not,
// and is laid out by hand. Pockets hold one small thing each. Clothes left off show the layer under
// them (a telnyashka, long johns, wool socks, bare hands): nobody strips in this cold, and the cold
// knows what you took off (`wrapped`).
//
// The belt is what you reach without taking the pack off (Escape from Tarkov's rule): a hook at the
// hip for the lantern, which the left hand takes off it and hangs back (`reach`), and the four
// pockets, whose things the right hand draws (`draw`). A drawn thing keeps its pocket: the right hand
// only points at it (`Loadout.hand`), so nothing else can fill that pocket meanwhile.

export type Slot =
  | "head"
  | "face"
  | "eyes"
  | "coat"
  | "hands"
  | "legs"
  | "feet"
  | "back"
  | "slung"
  | "hook"
  | "secondary";

/** The dyes a seed picks from (linear albedo stays real: dyed cotton 0.05 to 0.12, never black). */
export const TONES = {
  jacket: [0x46503a, 0x4a4c49, 0x323c52, 0x4f3e2a, 0x2a2a2a],
  trousers: [0x222222, 0x34372f, 0x262c3a],
  fur: [0x2a2420, 0x4a3524, 0x5a554e, 0x6e5e48],
  canvas: [0x2c2c18, 0x4a3a24, 0x0c0c0c],
  scarf: [0x3e0a0a, 0x7a5410, 0x333333, 0x1a2612],
};
export type Dye = keyof typeof TONES;

export type Kind = {
  /** the mesh in survivor.glb that shows it (worn, or only in its picture) */
  id: string;
  name: string;
  ru: string;
  about: string;
  /** where it's worn; what hangs on the hook is held in the left hand */
  slot?: Exclude<Slot, "secondary">;
  /** cells it takes in a pack, laid flat */
  w: number;
  h: number;
  dye?: Dye;
  /** how much of the cold it keeps off, worn (a whole good kit is about 0.75) */
  warmth?: number;
  /** a pack: the cells it holds */
  grid?: [number, number];
  /** what it weighs, kg (WEIGHT below) */
  kg?: number;
  /** how much of the wind it stops, worn (WIND below: the outer layer counts most) */
  wind?: number;
  /** a pack: how much more you carry with it before the load tells, kg */
  carry?: number;
  /** eaten or drunk: how much of the hunger and the thirst it takes away (body.ts), 0..1 */
  food?: number;
  drink?: number;
  /** used on a wound: how much health it gives back */
  heal?: number;
};

export const KINDS: Kind[] = [
  // head
  {
    id: "hat_ushanka",
    name: "Ushanka",
    ru: "Ушанка",
    about: "Pele, com abas que se amarram no calor e descem quando o frio aperta.",
    slot: "head",
    w: 2,
    h: 2,
    dye: "fur",
    warmth: 0.1,
  },
  {
    id: "hat_hood",
    name: "Capuz acolchoado",
    ru: "Капюшон",
    about: "Cortado de um casaco velho. Não deixa a neve entrar pela gola.",
    slot: "head",
    w: 2,
    h: 2,
    warmth: 0.06,
  },
  {
    id: "hat_tankist",
    name: "Capacete de tanquista",
    ru: "Танкошлем",
    about: "Nervuras de couro acolchoado, os fones mortos há muito tempo.",
    slot: "head",
    w: 2,
    h: 2,
    warmth: 0.07,
  },
  {
    id: "hat_knit",
    name: "Gorro de lã",
    ru: "Вязаная шапка",
    about: "Lã, com pompom. Enrola pequeno o bastante para caber num bolso.",
    slot: "head",
    w: 1,
    h: 1,
    dye: "scarf",
    warmth: 0.05,
  },
  {
    id: "hat_helmet",
    name: "Capacete de aço",
    ru: "Каска",
    about: "Aço do exército sobre um forro de lã. Frio na cabeça, mas aguenta um galho caindo.",
    slot: "head",
    w: 2,
    h: 2,
    warmth: 0.02,
  },
  // face and eyes
  {
    id: "face_scarf",
    name: "Cachecol",
    ru: "Шарф",
    about: "Enrolado até os olhos. O hálito congela nele.",
    slot: "face",
    w: 1,
    h: 2,
    dye: "scarf",
    warmth: 0.05,
  },
  {
    id: "face_mask",
    name: "Máscara de gás",
    ru: "Противогаз",
    about: "Borracha e um filtro. Respirar por ela é trabalho lento.",
    slot: "face",
    w: 2,
    h: 2,
    warmth: 0.03,
  },
  {
    id: "eyes_goggles",
    name: "Óculos de proteção",
    ru: "Очки",
    about: "Erguidos sobre um chapéu de aba, para quando a nevasca deixa tudo branco.",
    slot: "eyes",
    w: 2,
    h: 1,
    warmth: 0.01,
  },
  // the coat
  {
    id: "coat_telogreika",
    name: "Telogreika",
    ru: "Телогрейка",
    about: "Algodão acolchoado em gomos. Todo trabalhador do distrito tinha uma.",
    slot: "coat",
    w: 3,
    h: 3,
    dye: "jacket",
    warmth: 0.3,
  },
  {
    id: "coat_tulup",
    name: "Casaco de pele de carneiro",
    ru: "Полушубок",
    about: "Couro por fora, lã por dentro. A coisa mais quente do distrito, e a mais volumosa.",
    slot: "coat",
    w: 3,
    h: 4,
    dye: "fur",
    warmth: 0.4,
  },
  {
    id: "coat_anorak",
    name: "Anoraque",
    ru: "Анорак",
    about: "Lona justa puxada por cima de tudo. Fino, mas o vento não passa.",
    slot: "coat",
    w: 2,
    h: 3,
    dye: "jacket",
    warmth: 0.18,
  },
  // hands, legs, feet
  {
    id: "hands_mittens",
    name: "Luvas de lã",
    ru: "Варежки",
    about: "Costas de tricô, palmas de couro gastas de tanto uso.",
    slot: "hands",
    w: 1,
    h: 2,
    warmth: 0.06,
  },
  {
    id: "hands_gauntlets",
    name: "Manoplas de pele",
    ru: "Краги",
    about: "Luvas de couro com punhos longos sobre as mangas, pele no pulso.",
    slot: "hands",
    w: 2,
    h: 2,
    dye: "fur",
    warmth: 0.09,
  },
  {
    id: "legs_quilted",
    name: "Calça acolchoada",
    ru: "Ватные штаны",
    about: "Enchimento de algodão em anéis, enfiada nas botas.",
    slot: "legs",
    w: 2,
    h: 3,
    dye: "trousers",
    warmth: 0.16,
  },
  {
    id: "legs_breeches",
    name: "Culote de montaria",
    ru: "Галифе",
    about: "Lã, larga na coxa, justa no joelho. Já foi de um oficial.",
    slot: "legs",
    w: 2,
    h: 3,
    dye: "trousers",
    warmth: 0.1,
  },
  {
    id: "legs_canvas",
    name: "Calça de trabalho",
    ru: "Рабочие брюки",
    about: "Lona, remendada nos joelhos. Seca rápido.",
    slot: "legs",
    w: 2,
    h: 2,
    dye: "trousers",
    warmth: 0.07,
  },
  {
    id: "feet_kirza",
    name: "Botas de kirza",
    ru: "Кирзачи",
    about: "Canos de couro sintético até abaixo do joelho, solas de borracha.",
    slot: "feet",
    w: 2,
    h: 3,
    warmth: 0.08,
  },
  {
    id: "feet_valenki",
    name: "Valenki",
    ru: "Валенки",
    about: "Feltro até o joelho, borracha na ponta. Quentes enquanto estão secas.",
    slot: "feet",
    w: 2,
    h: 3,
    warmth: 0.14,
  },
  {
    id: "feet_unty",
    name: "Botas de pele",
    ru: "Унты",
    about: "Botas de couro forradas de pele, do jeito que os caçadores do norte fazem.",
    slot: "feet",
    w: 2,
    h: 3,
    dye: "fur",
    warmth: 0.12,
  },
  // what's carried on the back
  {
    id: "back_sack",
    name: "Saco de lona",
    ru: "Вещмешок",
    about: "Um saco de lona numa corda. Dobra achatado.",
    slot: "back",
    w: 2,
    h: 2,
    dye: "canvas",
    grid: [6, 4],
  },
  {
    id: "back_pack",
    name: "Mochila",
    ru: "Рюкзак",
    about: "Lona com bolsos laterais e um colchonete amarrado por cima.",
    slot: "back",
    w: 3,
    h: 3,
    dye: "canvas",
    grid: [8, 6],
  },
  {
    id: "back_frame",
    name: "Mochila de armação",
    ru: "Станковый рюкзак",
    about:
      "Uma armação de amieiro amarrada com corda, um rolo de barraca e uma chaleira. Aguenta um inverno.",
    slot: "back",
    w: 3,
    h: 5,
    dye: "canvas",
    grid: [10, 7],
  },
  {
    id: "slung_rifle",
    name: "Fuzil",
    ru: "Винтовка",
    about: "De ferrolho, na bandoleira. Sem munição.",
    slot: "slung",
    w: 1,
    h: 6,
  },
  {
    id: "slung_axe",
    name: "Machado",
    ru: "Топор",
    about: "Um machado de lenhador preso nas alças da mochila.",
    slot: "slung",
    w: 1,
    h: 3,
  },
  // in the hands
  {
    id: "hand_lantern",
    name: "Lampião",
    ru: "«Летучая мышь»",
    about:
      "Querosene atrás do vidro, aceso com F. No cinto ilumina pouco; na mão, o caminho, e aquece as mãos.",
    slot: "hook",
    w: 2,
    h: 2,
  },
  // small things for a pocket
  {
    id: "item_matches",
    name: "Fósforos",
    ru: "Спички",
    about: "Uma caixa, pela metade. Mantenha secos.",
    w: 1,
    h: 1,
  },
  {
    id: "item_compass",
    name: "Bússola",
    ru: "Компас",
    about: "A agulha ainda acha o norte. A Coluna é mais fácil.",
    w: 1,
    h: 1,
  },
  {
    id: "item_tin",
    name: "Carne enlatada",
    ru: "Тушёнка",
    about: "Carne na própria gordura. Congelada feito pedra.",
    w: 1,
    h: 1,
    food: 0.35,
  },
  // what the houses still hold (sim.ts rolls it)
  {
    id: "item_bread",
    name: "Pão",
    ru: "Хлеб",
    about: "Um pão duro feito madeira. Amolece na boca, devagar.",
    w: 1,
    h: 2,
    food: 0.3,
  },
  {
    id: "item_pickles",
    name: "Pepinos em conserva",
    ru: "Соленья",
    about: "Um pote de pepinos que não estourou ao congelar. Salgados, e a salmoura dá para beber.",
    w: 1,
    h: 2,
    food: 0.15,
    drink: 0.2,
  },
  {
    id: "item_potato",
    name: "Batatas",
    ru: "Картошка",
    about: "Congeladas por dentro. Melhor cozidas, mas enchem a barriga.",
    w: 1,
    h: 1,
    food: 0.12,
  },
  {
    id: "item_bandage",
    name: "Atadura",
    ru: "Бинт",
    about: "Um rolo de gaze, ainda lacrado no papel.",
    w: 1,
    h: 1,
    heal: 0.25,
  },
  {
    id: "item_antibiotics",
    name: "Antibióticos",
    ru: "Антибиотики",
    about: "Uma caixa de ampolas da enfermaria dos mineiros. Na tampa, com letra de enfermeira: para febre.",
    w: 1,
    h: 1,
  },
];

// what each thing weighs (kg), how much wind it stops worn, and what a pack lets you carry more
const WEIGHT: Record<string, number> = {
  hat_ushanka: 0.4,
  hat_hood: 0.3,
  hat_tankist: 0.6,
  hat_knit: 0.15,
  hat_helmet: 1.3,
  face_scarf: 0.2,
  face_mask: 0.9,
  eyes_goggles: 0.2,
  coat_telogreika: 2.2,
  coat_tulup: 4,
  coat_anorak: 1,
  hands_mittens: 0.25,
  hands_gauntlets: 0.6,
  legs_quilted: 1.6,
  legs_breeches: 0.9,
  legs_canvas: 1,
  feet_kirza: 2.2,
  feet_valenki: 2.4,
  feet_unty: 1.8,
  back_sack: 0.5,
  back_pack: 1.6,
  back_frame: 3.2,
  slung_rifle: 4,
  slung_axe: 1.6,
  hand_lantern: 1.1,
  item_matches: 0.05,
  item_compass: 0.1,
  item_tin: 0.4,
  item_bread: 0.5,
  item_pickles: 1,
  item_potato: 0.2,
  item_bandage: 0.05,
  item_antibiotics: 0.1,
};
const WIND: Record<string, number> = {
  coat_anorak: 0.6,
  coat_tulup: 0.4,
  coat_telogreika: 0.25,
  hat_hood: 0.12,
  hat_ushanka: 0.08,
  hat_tankist: 0.08,
  hat_knit: 0.03,
  face_mask: 0.15,
  face_scarf: 0.1,
  eyes_goggles: 0.04,
  hands_gauntlets: 0.04,
  hands_mittens: 0.02,
  legs_canvas: 0.04,
  legs_quilted: 0.03,
};
const CARRY: Record<string, number> = { back_sack: 4, back_pack: 10, back_frame: 18 };
for (const k of KINDS) {
  k.kg = WEIGHT[k.id] ?? 0;
  k.wind = WIND[k.id] ?? 0;
  if (CARRY[k.id]) k.carry = CARRY[k.id];
}

export const KIND = new Map(KINDS.map((k) => [k.id, k]));
export const SLOTS: { slot: Slot; name: string }[] = [
  { slot: "head", name: "Cabeça" },
  { slot: "face", name: "Rosto" },
  { slot: "eyes", name: "Olhos" },
  { slot: "coat", name: "Casaco" },
  { slot: "hands", name: "Mãos" },
  { slot: "legs", name: "Pernas" },
  { slot: "feet", name: "Pés" },
  { slot: "back", name: "Costas" },
  { slot: "slung", name: "A tiracolo" },
  { slot: "hook", name: "Gancho" },
  { slot: "secondary", name: "Mão esquerda" },
];
export const POCKETS = 4;

export type Item = { uid: number; kind: string; tone: number };
export type Placed = { item: Item; x: number; y: number; turned: boolean };
export type Loadout = {
  worn: Partial<Record<Slot, Item>>;
  pockets: (Item | null)[];
  /** laid out in the worn pack's grid */
  pack: Placed[];
  /** the uid of the pocket's thing in the right hand (it stays in its pocket meanwhile) */
  hand?: number;
};

/** What can go in a pocket: anything one cell big. */
export const small = (k: Kind) => k.w === 1 && k.h === 1;
/** A thing's footprint as it lies. */
export const size = (p: { item: Item; turned: boolean }) => {
  const k = KIND.get(p.item.kind)!;
  return p.turned ? [k.h, k.w] : [k.w, k.h];
};

export function gridOf(l: Loadout): [number, number] {
  const b = l.worn.back && KIND.get(l.worn.back.kind);
  return b?.grid ?? [0, 0];
}

/** Whether `item` lies at (x, y) in the pack, clear of everything but `except`. */
export function fits(l: Loadout, item: Item, x: number, y: number, turned: boolean, except?: Item) {
  const [cols, rows] = gridOf(l);
  const [w, h] = size({ item, turned });
  if (x < 0 || y < 0 || x + w > cols || y + h > rows) return false;
  return !l.pack.some((p) => {
    if (p.item === except || p.item === item) return false;
    const [pw, ph] = size(p);
    return x < p.x + pw && p.x < x + w && y < p.y + ph && p.y < y + h;
  });
}

/** What lies under the block at (x, y), w by h. */
export function under(l: Loadout, x: number, y: number, w: number, h: number) {
  return l.pack.filter((p) => {
    const [pw, ph] = size(p);
    return x < p.x + pw && p.x < x + w && y < p.y + ph && p.y < y + h;
  });
}

/** The first place `item` lies in the pack, row by row (flat first, then turned). */
export function room(l: Loadout, item: Item): Placed | null {
  const [cols, rows] = gridOf(l);
  for (const turned of [false, true])
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++) if (fits(l, item, x, y, turned)) return { item, x, y, turned };
  return null;
}

/**
 * Everything in `items` laid into the pack `l` wears now, keeping each one's place where it still
 * fits and packing the rest biggest first. Null when it doesn't all go in.
 */
export function repack(l: Loadout, items: Placed[]): Placed[] | null {
  const out: Loadout = { ...l, pack: [] };
  const rest: Item[] = [];
  for (const p of items)
    if (fits(out, p.item, p.x, p.y, p.turned)) out.pack.push({ ...p });
    else rest.push(p.item);
  rest.sort((a, b) => {
    const ka = KIND.get(a.kind)!,
      kb = KIND.get(b.kind)!;
    return kb.w * kb.h - ka.w * ka.h;
  });
  for (const it of rest) {
    const p = room(out, it);
    if (!p) return null;
    out.pack.push(p);
  }
  return out.pack;
}

/** The kit with `it` gone from wherever it was (worn, a pocket, the pack, the right hand). */
export function without(k: Loadout, it: Item): Loadout {
  const worn = { ...k.worn };
  for (const s of Object.keys(worn) as Slot[]) if (worn[s]?.uid === it.uid) delete worn[s];
  return {
    worn,
    pockets: k.pockets.map((p) => (p?.uid === it.uid ? null : p)),
    pack: k.pack.filter((p) => p.item.uid !== it.uid),
    hand: k.hand === it.uid ? undefined : k.hand,
  };
}

/** The pocket's thing in the right hand, if there's one. */
export const inHand = (k: Loadout) =>
  k.hand === undefined ? null : (k.pockets.find((p) => p?.uid === k.hand) ?? null);

/**
 * The kit with pocket `i`'s thing drawn into the right hand, or put back if it's there already (the
 * one in the hand before goes back to its own pocket). Null when the pocket is empty.
 */
export function draw(k: Loadout, i: number): Loadout | null {
  const it = k.pockets[i];
  if (!it) return null;
  return { ...k, hand: it.uid === k.hand ? undefined : it.uid };
}

/**
 * The mouse wheel along the belt: the pocket `by` steps on from the one in the right hand (empty
 * pockets skipped), with empty hands (-1) after the last and before the first.
 */
export function scroll(k: Loadout, by: 1 | -1) {
  const ring = [-1, ...k.pockets.flatMap((p, i) => (p ? [i] : []))];
  const at = ring.indexOf(k.pockets.findIndex((p) => p && p.uid === k.hand));
  return ring[(at + by + ring.length) % ring.length];
}

/**
 * The kit with the lantern taken off the hook into the left hand, or hung back on it. Null when
 * there's nothing to move (no lantern, or one in both places).
 */
export function reach(k: Loadout): Loadout | null {
  const { hook, secondary, ...rest } = k.worn;
  if (hook && !secondary) return { ...k, worn: { ...rest, secondary: hook } };
  if (secondary && !hook) return { ...k, worn: { ...rest, hook: secondary } };
  return null;
}

/** Everything carried (worn, pockets, pack), each once. */
export const carried = (k: Loadout) =>
  [...Object.values(k.worn), ...k.pockets, ...k.pack.map((p) => p.item)].filter(Boolean) as Item[];

/**
 * The kit with a found thing of `kind` put away: a free pocket for a small thing, else the first
 * place it lies in the pack. Null when there's no room. The new thing's uid is one past the highest.
 */
export function stow(k: Loadout, kind: string, tone: number): Loadout | null {
  const item: Item = { uid: Math.max(0, ...carried(k).map((it) => it.uid)) + 1, kind, tone };
  const free = k.pockets.indexOf(null);
  if (free >= 0 && small(KIND.get(kind)!))
    return { ...k, pockets: k.pockets.map((p, i) => (i === free ? item : p)) };
  const p = room(k, item);
  return p ? { ...k, pack: [...k.pack, p] } : null;
}

/** Why `item` can't be worn in `slot` (null: it can). The left hand takes what hangs on the hook. */
export function refuse(l: Loadout, item: Item, slot: Slot): string | null {
  const k = KIND.get(item.kind)!;
  if (k.slot !== (slot === "secondary" ? "hook" : slot)) return `${k.name}: não vai aí`;
  if (slot === "eyes" && !BRIMS.has(l.worn.head?.kind ?? ""))
    return "Os óculos ficam sobre um chapéu com aba";
  if (slot === "head" && l.worn.eyes && !BRIMS.has(item.kind)) return "Tire os óculos primeiro";
  return null;
}
const BRIMS = new Set(["hat_ushanka", "hat_tankist", "hat_knit", "hat_helmet"]);

/** `field` of each of `items`, added up. */
const sum = (items: (Item | null | undefined)[], field: "warmth" | "wind" | "kg") =>
  items.reduce((n, it) => n + ((it && KIND.get(it.kind)?.[field]) ?? 0), 0);

/** How much of the cold the clothes keep off, 0..~1 (body.ts). */
export const wrapped = (l: Loadout) => Math.min(1, sum(Object.values(l.worn), "warmth"));

/** How much of the wind the clothes stop, 0..1 (body.ts: the blizzard's share of the chill). */
export const windproof = (l: Loadout) => Math.min(1, sum(Object.values(l.worn), "wind"));

/** Everything carried, kg: worn, in the hands, the pockets and the pack (and `extra`, in the hand). */
export const load = (l: Loadout, extra?: Item | null) =>
  sum([...Object.values(l.worn), ...l.pockets, ...l.pack.map((p) => p.item), extra], "kg");

/** How much a body carries before the load tells (running costs more past it): more with a pack. */
export function capacity(l: Loadout) {
  return 14 + ((l.worn.back && KIND.get(l.worn.back.kind)?.carry) ?? 0);
}

/**
 * The meshes a figure shows in this kit (survivor.py's names): the head, each worn piece, and the
 * layer under whatever's left off. The lantern is the left hand's, on the hook or in the hand
 * (gfx/wanderers.ts moves it to the hip).
 */
export function meshes(worn: Loadout["worn"]) {
  const out = new Set(["head"]);
  for (const it of Object.values(worn))
    if (it) out.add(it.kind === "hand_lantern" ? "hand_lantern_l" : it.kind);
  if (!worn.coat) out.add("base_top");
  if (!worn.legs) out.add("base_legs");
  if (!worn.feet) out.add("base_feet");
  if (!worn.hands) out.add("base_hands");
  return out;
}

/** Where the lantern is: in the left hand, on the hook, or not on you. */
export const lanternIn = (worn: Loadout["worn"]) =>
  worn.secondary?.kind === "hand_lantern" ? "hand" : worn.hook?.kind === "hand_lantern" ? "hook" : null;

// --- a seed's own kit ---------------------------------------------------------------------------------

function random(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function pick<T>(r: () => number, items: T[], weights?: number[]) {
  let x = r() * (weights ? weights.reduce((s, w) => s + w, 0) : items.length);
  for (let i = 0; i < items.length; i++) {
    x -= weights ? weights[i] : 1;
    if (x < 0) return items[i];
  }
  return items[items.length - 1];
}

/** What each slot is drawn from, and how often (the district's wardrobe: docs/CHARACTERS.md). */
const WARDROBE: [Slot, string[], number[]][] = [
  ["head", ["hat_ushanka", "hat_hood", "hat_tankist", "hat_knit", "hat_helmet"], [0.4, 0.2, 0.15, 0.15, 0.1]],
  ["face", ["face_scarf", "face_mask", ""], [0.45, 0.3, 0.25]],
  ["coat", ["coat_telogreika", "coat_tulup", "coat_anorak"], [0.55, 0.25, 0.2]],
  ["hands", ["hands_mittens", "hands_gauntlets"], [0.6, 0.4]],
  ["legs", ["legs_quilted", "legs_breeches", "legs_canvas"], [0.55, 0.25, 0.2]],
  ["feet", ["feet_kirza", "feet_valenki", "feet_unty"], [0.5, 0.3, 0.2]],
  ["back", ["back_pack", "back_sack", "back_frame"], [0.55, 0.25, 0.2]],
  ["slung", ["slung_rifle", "slung_axe", ""], [0.55, 0.3, 0.15]],
];

/** The default tone of each dye for a seed (what shows where nothing worn sets it). */
export function tonesOf(seed: number) {
  const r = random(seed * 2246822519);
  const out = {} as Record<Dye, number>;
  for (const d of Object.keys(TONES) as Dye[]) out[d] = Math.floor(r() * TONES[d].length);
  return out;
}

/**
 * The kit a survivor with this seed starts with: dressed from the wardrobe, the lantern on the hook,
 * small things in two pockets, and a spare of a few slots in the pack to change into.
 */
export function starting(seed: number): Loadout {
  const r = random(seed * 2654435761);
  const tone = tonesOf(seed);
  let uid = 1;
  const make = (kind: string): Item => {
    const k = KIND.get(kind)!;
    return { uid: uid++, kind, tone: k.dye ? tone[k.dye] : 0 };
  };
  const l: Loadout = { worn: {}, pockets: Array(POCKETS).fill(null), pack: [] };
  for (const [slot, kinds, w] of WARDROBE) {
    const k = pick(r, kinds, w);
    if (k) l.worn[slot] = make(k);
  }
  if (l.worn.head && r() < 0.45 && BRIMS.has(l.worn.head.kind)) l.worn.eyes = make("eyes_goggles");
  l.worn.hook = make("hand_lantern");
  l.pockets[0] = make("item_matches");
  l.pockets[1] = make(r() < 0.5 ? "item_compass" : "item_tin");
  // spares: another of each of these, the biggest first, as many as the pack takes
  const spares: string[] = [];
  for (const [slot, kinds] of WARDROBE) {
    if (slot === "back" || slot === "slung" || slot === "face") continue;
    const others = kinds.filter((k) => k && k !== l.worn[slot]?.kind);
    spares.push(pick(r, others));
  }
  spares.push(l.worn.face ? (l.worn.face.kind === "face_scarf" ? "face_mask" : "face_scarf") : "face_scarf");
  spares.push(r() < 0.5 ? "item_tin" : "item_compass");
  const items = spares.map(make);
  items.sort((a, b) => KIND.get(b.kind)!.w * KIND.get(b.kind)!.h - KIND.get(a.kind)!.w * KIND.get(a.kind)!.h);
  for (const it of items) {
    const p = room(l, it);
    if (p) l.pack.push(p);
  }
  return l;
}

// --- kept between visits, and told to the others ------------------------------------------------------

const isItem = (x: unknown): x is Item =>
  !!x &&
  typeof x === "object" &&
  Number.isInteger((x as Item).uid) &&
  KIND.has((x as Item).kind) &&
  Number.isInteger((x as Item).tone) &&
  (x as Item).tone >= 0 &&
  (x as Item).tone < 8;

/**
 * A kit read back from storage, or null when it isn't one (a stale or hand-edited save). A kit from
 * before the belt carries its lantern in the right hand: it goes on the hook.
 */
export function parse(json: string | null): Loadout | null {
  if (!json) return null;
  try {
    const o = JSON.parse(json) as Loadout & { worn: { primary?: Item } };
    if (!o || typeof o !== "object" || !o.worn || !Array.isArray(o.pockets) || !Array.isArray(o.pack))
      return null;
    if (o.worn.primary?.kind === "hand_lantern" && !o.worn.hook) o.worn.hook = o.worn.primary;
    const l: Loadout = { worn: {}, pockets: Array(POCKETS).fill(null), pack: [] };
    for (const { slot } of SLOTS) {
      const it = o.worn[slot];
      if (it === undefined || it === null) continue;
      if (!isItem(it) || refuse(l, it, slot)) return null;
      l.worn[slot] = it;
    }
    for (let i = 0; i < POCKETS; i++) {
      const it = o.pockets[i];
      if (it === null || it === undefined) continue;
      if (!isItem(it) || !small(KIND.get(it.kind)!)) return null;
      l.pockets[i] = it;
    }
    for (const p of o.pack) {
      if (!p || !isItem(p.item) || !Number.isInteger(p.x) || !Number.isInteger(p.y)) return null;
      if (!fits(l, p.item, p.x, p.y, !!p.turned)) return null;
      l.pack.push({ item: p.item, x: p.x, y: p.y, turned: !!p.turned });
    }
    // every uid once
    const uids = [...Object.values(l.worn), ...l.pockets, ...l.pack.map((p) => p.item)]
      .filter(Boolean)
      .map((it) => (it as Item).uid);
    if (new Set(uids).size !== uids.length) return null;
    // the right hand points at a pocket's thing, or at nothing
    if (l.pockets.some((p) => p && p.uid === o.hand)) l.hand = o.hand;
    return l;
  } catch {
    return null;
  }
}

/** What others need to draw you: each worn piece and its dye, `slot=kind.tone` joined by commas. */
export function encode(worn: Loadout["worn"]) {
  return SLOTS.flatMap(({ slot }) => {
    const it = worn[slot];
    return it ? [`${slot}=${it.kind}.${it.tone}`] : [];
  }).join(",");
}

/** Someone else's worn kit from `encode`, keeping only what makes sense (it came off the network). */
export function decode(s: unknown): Loadout["worn"] | null {
  if (typeof s !== "string" || s.length > 400) return null;
  const l: Loadout = { worn: {}, pockets: [], pack: [] };
  for (const part of s.split(",")) {
    const m = /^([a-z]+)=([a-z_]+)\.(\d)$/.exec(part);
    if (!m) continue;
    const slot = m[1] as Slot;
    if (!SLOTS.some((x) => x.slot === slot)) continue;
    const it: Item = { uid: 0, kind: m[2], tone: Number(m[3]) };
    if (!isItem(it) || refuse(l, it, slot)) continue;
    l.worn[slot] = it;
  }
  return l.worn;
}
