// The worlds kept in this browser (docs/GAME.md, How it's built): one save slot a world, in IndexedDB,
// keyed by the world's link (its lobby's secret), so loading a world and sharing its link again is
// the same act. A world joined from someone else's link is kept too: anyone who played in it can host
// it next time. The state inside is checked on the way out (sim.ts `parse`), never trusted.
import { parse, type State } from "./sim";

export type Saved = {
  /** the world's link secret (net.ts), and its key here */
  id: string;
  /** when it was last saved, ms */
  saved: number;
  state: State;
  /** first came from someone else's link */
  joined?: boolean;
};

const NAME = "zimovye",
  STORE = "worlds";
let opened: Promise<IDBDatabase> | null = null;

function db() {
  opened ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "id" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return opened;
}

/** Runs `fn` on the store and resolves with its request's result. */
async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>) {
  const d = await db();
  return new Promise<T>((resolve, reject) => {
    const req = fn(d.transaction(STORE, mode).objectStore(STORE));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function check(x: unknown): Saved | null {
  const o = x as Saved;
  const state = parse(o?.state);
  if (!state || typeof o.id !== "string" || !Number.isFinite(o.saved)) return null;
  return { id: o.id, saved: o.saved, state, joined: !!o.joined };
}

export const saves = {
  /** Every world kept here, the last played first. */
  async list() {
    try {
      const all = await run<unknown[]>("readonly", (s) => s.getAll());
      return all
        .map(check)
        .filter((w): w is Saved => !!w)
        .sort((a, b) => b.saved - a.saved);
    } catch {
      return [];
    }
  },
  async get(id: string) {
    try {
      return check(await run("readonly", (s) => s.get(id)));
    } catch {
      return null;
    }
  },
  /** Keeps `w` (a copy: the state goes on changing after). */
  async put(w: Saved) {
    try {
      await run("readwrite", (s) => s.put(structuredClone(w)));
    } catch {}
  },
  async remove(id: string) {
    try {
      await run("readwrite", (s) => s.delete(id));
    } catch {}
  },
};
