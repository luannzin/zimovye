// What the interface shows, set by the game and read by React. The game never renders UI and the UI
// never touches the world: they meet here.
import { useSyncExternalStore } from "react";
import { type Item, type Loadout, SLOTS, type Slot } from "../gear";
import { type Video, withPreset } from "../video";

/** `entering`: the menu's camera is moving to your shoulder (stage.ts); play starts when it lands */
export type Phase = "loading" | "menu" | "entering" | "playing";
export type Person = { id: string; name: string; seed: number; you?: boolean };
/** Someone on the map: map position (0..1, north up) and heading (radians, clockwise from north). */
export type Mark = Person & { u: number; v: number; heading: number };
/** The body, 0..1 each: full health, stamina and warmth are 1; no radiation is 0; fed and watered 1. */
export type Vitals = {
  health: number;
  stamina: number;
  warmth: number;
  rad: number;
  food: number;
  water: number;
};
/** A line in the feed: how many times it was said while showing, and whether it's leaving. */
export type Note = { id: number; text: string; tone?: "warm" | "cold"; n: number; out?: boolean };
/** Something the keys do now, on the right-hand list: what, which key, how far a held key has got. */
export type Action = { label: string; key: string; hold?: number; off?: boolean };
/** A thing just picked up, on its way up the right side: its kind (gear or loot), how many. */
export type Pickup = { id: number; kind: string; n: number; out?: boolean };
/** A paper found: what it is, what's written on it, the day it was found. */
export type Paper = { kind: "letter" | "photo"; text: string; day: number };
/** A thing lying about, on the map and the radar: where (map 0..1), its kind, its place in world.loot. */
export type Lying = { i: number; u: number; v: number; kind: string };
/** Something marked on the map screen: where (map 0..1), and where the land puts it on the screen (px). */
export type MapPin = { u: number; v: number; x: number; y: number; on: boolean };

export type UIState = {
  phase: Phase;
  stage: string;
  progress: number;
  /** the video settings asked for (video.ts) */
  video: Video;
  /** a world detail is being rebuilt (seconds: the old one keeps drawing meanwhile) */
  videoBusy: boolean;
  /** the detection test is running (the world is held still), and what it's doing or found */
  detecting: boolean;
  detect: string | null;
  /** played once already: the menu offers to continue */
  started: boolean;
  /** the place being revealed, and a counter so the same place can reveal twice */
  area: { name: string; ru: string; key: number } | null;
  party: Person[];
  invite: string | null;
  full: boolean;
  stats: string | null;
  error: string | null;
  /** the map (a data URL, drawn once from the world) and the place names on it */
  mapImage: string | null;
  mapLabels: { name: string; u: number; v: number }[];
  mapOpen: boolean;
  vitals: Vitals;
  /** the feed above the minimap, newest last */
  notes: Note[];
  /** the inventory (`I`): open, what you wear and carry, and each piece's picture (`kind.tone`) */
  invOpen: boolean;
  kit: Loadout | null;
  pictures: Record<string, string>;
  /** what the keys do here (interact.ts), on the right, and who or what it's about (`voice`: a villager's id) */
  actions: { list: Action[]; name: string; voice?: string } | null;
  /**
   * the thing lying about the callout points at: its kind, its place in world.loot, and whether it's
   * in reach or only noticed (where it is on the screen: `live.tip`)
   */
  tip: { kind: string; i: number; reach: boolean } | null;
  /** a conversation: with whom (a villager's id and name), what can be asked, which is chosen */
  talk: { who: string; name: string; options: string[]; asked: boolean[]; sel: number } | null;
  /** a place being searched: what it's called and what's still in it */
  box: { title: string; ru: string; items: { kind: string; tone: number }[] } | null;
  /** someone speaking: who (and whose voice: a villager's id, for the colour), the line (a counter so the same line can be said twice) */
  line: { who: string; ru: string; voice: string; text: string; key: number } | null;
  /** roubles in your pockets */
  money: number;
  /** what's in your hands (a gear kind: the right's, else the left's), and the lantern lit or not */
  hand: string | null;
  lit: boolean;
  /** what was just picked up, newest last */
  pickups: Pickup[];
  /** the papers found in this world */
  journal: Paper[];
  /** the things still lying about */
  lying: Lying[];
  /**
   * the belt's last move, for its strip (ui/hud.tsx `Belt`): the cell chosen (0 the lantern's hook,
   * 1 to 4 the pockets, -1 empty hands), a counter that brings the strip up again, and what happened
   * there besides a move (its thing used up, nothing there to take, or a first look on entering)
   */
  belt: { sel: number; n: number; why?: "used" | "empty" | "look" };
  /** which of the map screen's tabs shows (worldmap.tsx TABS: 1 the map, 2 the journal) */
  mapTab: number;
  /** what's to be done now (the journal, the map's marker where you're headed) */
  objective: { title: string; text: string } | null;
  /** a tip on the left, how to do what's at hand (keys as `[E]`), shown once ever each */
  hint: { id: number; text: string } | null;
  /** the world being played (its save slot and link: saves.ts), null before one is chosen */
  world: string | null;
  /** the worlds kept in this browser, the last played first, as the menu lists them */
  worlds: { id: string; title: string; sub: string }[];
};

let state: UIState = {
  phase: "loading",
  stage: "Acordando…",
  progress: 0,
  // (the game sets the saved settings before anything shows them)
  video: withPreset({ dynamic: true, fps: 0 } as Video, 2),
  videoBusy: false,
  detecting: false,
  detect: null,
  started: false,
  area: null,
  party: [],
  invite: null,
  full: false,
  stats: null,
  error: null,
  mapImage: null,
  mapLabels: [],
  mapOpen: false,
  vitals: { health: 1, stamina: 1, warmth: 1, rad: 0, food: 1, water: 1 },
  notes: [],
  invOpen: false,
  kit: null,
  pictures: {},
  actions: null,
  tip: null,
  talk: null,
  box: null,
  line: null,
  money: 0,
  hand: null,
  lit: true,
  pickups: [],
  journal: [],
  lying: [],
  belt: { sel: -1, n: 0 },
  mapTab: 1,
  objective: null,
  hint: null,
  world: null,
  worlds: [],
};
const listeners = new Set<() => void>();
let noteId = 0;
/** the tips waiting their turn, and the ones already shown (kept: each is shown once ever) */
const hints: string[] = [];
const seen = new Set<string>(
  (() => {
    try {
      return JSON.parse(localStorage.getItem("hints") ?? "[]") as string[];
    } catch {
      return [];
    }
  })(),
);
/** The feed's and the pickups' lines leave on their own: blurred out over the last 0.4 s of 4 s. */
const leaving = new Map<number, number[]>();
function expire(key: "notes" | "pickups", id: number) {
  for (const t of leaving.get(id) ?? []) clearTimeout(t);
  const list = () => state[key] as { id: number; out?: boolean }[];
  leaving.set(id, [
    window.setTimeout(
      () => ui.set({ [key]: list().map((x) => (x.id === id ? { ...x, out: true } : x)) }),
      3600,
    ),
    window.setTimeout(() => {
      leaving.delete(id);
      ui.set({ [key]: list().filter((x) => x.id !== id) });
    }, 4000),
  ]);
}
function nextHint() {
  const text = hints.shift();
  ui.set({ hint: text ? { id: ++noteId, text } : null });
  if (text) setTimeout(nextHint, Math.max(5000, text.length * 70));
}

export const ui = {
  get: () => state,
  set(patch: Partial<UIState>) {
    state = { ...state, ...patch };
    for (const l of listeners) l();
  },
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  /** Adds a line to the feed; one already showing is renewed with a count instead. Leaves after 4 s. */
  note(text: string, tone?: Note["tone"]) {
    const same = state.notes.find((x) => x.text === text && !x.out);
    const n: Note = same ? { ...same, n: same.n + 1 } : { id: ++noteId, text, tone, n: 1 };
    ui.set({ notes: [...state.notes.filter((x) => x !== same).slice(-3), n] });
    expire("notes", n.id);
  },
  /** Shows a tip on the left (keys as `[E]`), once ever for `key`, after any tip already showing. */
  hint(key: string, text: string) {
    if (seen.has(key)) return;
    seen.add(key);
    try {
      localStorage.setItem("hints", JSON.stringify([...seen]));
    } catch {}
    hints.push(text);
    if (!state.hint) nextHint();
  },
  /** Shows a thing picked up on the right; it leaves on its own after 4 s. */
  pickup(kind: string, n: number) {
    const p = { id: ++noteId, kind, n };
    ui.set({ pickups: [...state.pickups.slice(-3), p] });
    expire("pickups", p.id);
  },
  /**
   * Written by the game every frame and read by the HUD in its own animation frame, so the minimap
   * turns at the display's rate without a React render per frame. `others` changes ten times a second.
   */
  live: {
    me: { u: 0.5, v: 0.5, heading: 0 },
    others: [] as Mark[],
    /** where you're headed on the map (the objective, or your own marker), and how far it is (m) */
    goal: { u: 0.5, v: 0, dist: 0 },
    /** the fire at home, on the map */
    home: { u: 0.5, v: 0.5 },
    /** your marker on the map (set there: `on`) */
    marker: { u: 0.5, v: 0.5, on: false },
    /** the thing the callout points at, on the screen (px), whether it's in sight, and how near it
     * is (0 just noticed, 1 in reach) */
    tip: { x: 0, y: 0, on: false, near: 0 },
    /** the one talked to, on the screen (px): beside their right shoulder, and beside their left
     * (`lx`, for when the right has no room) */
    talk: { x: 0, y: 0, lx: 0, on: false },
    /** how far the left button's been held to use what's in the right hand, 0..1 */
    use: 0,
    /** the map screen: its marks (put on the screen each frame by the land in relief), which way the
     * view faces (rad, the land's turn), and whether it's laid flat */
    map: { pins: [] as MapPin[], yaw: 0, flat: false },
    /** in the inventory: where on the screen (px) each slot dresses the body */
    anchors: Object.fromEntries(SLOTS.map(({ slot }) => [slot, [0, 0]])) as Record<Slot, [number, number]>,
  },
  /** Filled in by the game once it can act on them. */
  actions: {
    enter: () => {},
    video: (_v: Video) => {},
    /** times the presets here and keeps the best this machine holds */
    detect: () => {},
    /** the title is up: the loading screen starts raising the land */
    intro: () => {},
    /** the intro is fading: the camera arrives into the menu's shot (stage.ts) */
    arrive: () => {},
    /** opens or closes the inventory: the camera comes round to face you */
    inventory: (_open: boolean) => {},
    /** closes it as its own Close does (what's in the hand put away first, or it stays open) */
    closeKit: () => ui.actions.inventory(false),
    /** a new kit, already checked (gear.ts): worn, saved, told to the others */
    kit: (_k: Loadout) => {},
    /** the camera looks at what that slot dresses (null: the whole body) */
    focus: (_slot: Slot | null) => {},
    /** turns the camera round the body by `dx` pixels dragged, `dz` wheel steps nearer */
    orbit: (_dx: number, _dz: number) => {},
    /** eats, drinks or uses a thing from the kit (it's gone after) */
    use: (_it: Item) => {},
    /** opens or closes the map (the pointer is freed to move it) */
    map: (_open: boolean) => {},
    /** the map's land: dragged `dx`, `dy` px (`turn`: turned and tilted instead), the wheel's `dy`,
     * back over you, laid flat or raised */
    mapMove: (_dx: number, _dy: number, _turn: boolean) => {},
    mapZoom: (_dy: number) => {},
    mapCentre: () => {},
    mapFlat: () => {},
    /** the place on the map (0..1) under the screen's point (px), or null off the land */
    mapPick: (_x: number, _y: number): [number, number] | null => null,
    /** begins a new world (a new save slot and link) and plays it */
    newWorld: async () => {},
    /** plays a world kept here, by its id (its link opens again) */
    loadWorld: async (_id: string) => {},
    /** forgets a world kept here */
    removeWorld: async (_id: string) => {},
  },
};

export function useUI() {
  return useSyncExternalStore(ui.subscribe, ui.get);
}
