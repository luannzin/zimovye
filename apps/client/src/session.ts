// The shared world between players (docs/GAME.md, How it's built): one of them hosts it, runs its
// rules (sim.ts) and tells the others each second; the rest ask the host for what they do and keep a
// copy of what it tells them. Every world is a lobby (its link) and a save slot (saves.ts) in each
// browser that played it, so anyone who played it can load it, host it, and share the link again.
//
// Who hosts: whoever is already hosting when you arrive (a newcomer takes the room's world, never
// brings its own); alone in the room for a few seconds, you host your own copy; when the host leaves,
// the lowest player id left carries on from its copy. Two hosts that meet (two groups in one room)
// settle on the lower id. Knows the network and the rules, nothing of rendering.
import type { Lobby } from "./net";
import { type Saved, saves } from "./saves";
import { act, dayOf, fresh, hourOf, type Intent, intent, parse, type Reply, type State, step } from "./sim";

/** Something that changed in the world, for the game to show: Ilya's fate, a new day at dawn. */
export type Change = { t: "ilya"; state: State["ilya"] } | { t: "dawn"; day: number };

/** Seconds alone in a lobby before hosting your own copy (time to hear of a host already there). */
const ALONE = 4;

const BASE62 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
/** This player's own id, made once and kept. */
export function playerId() {
  // (dev: `?as=<12 letters>` plays as someone else, to try two players in one browser)
  const as = import.meta.env.DEV ? new URLSearchParams(location.search).get("as") : null;
  if (as && /^[0-9A-Za-z]{12}$/.test(as)) return as;
  let id = localStorage.getItem("pid");
  if (!id || !/^[0-9A-Za-z]{12}$/.test(id)) {
    id = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => BASE62[b % 62]).join("");
    localStorage.setItem("pid", id);
  }
  return id;
}

export function makeSession(
  seed: number,
  pid: string,
  name: () => string,
  /** something changed (on every copy, host or not) */
  onChange: (c: Change) => void,
  /** the host answered what this player asked */
  onReply: (r: Reply) => void,
) {
  /** the world played (null: none chosen yet, the menu's own clock runs on a fresh one) */
  let slot: Saved | null = null;
  let state = fresh(seed);
  let lobby: Lobby | null = null;
  /** the pid of whoever hosts; null while not known yet (just arrived in a lobby) */
  let host: string | null = pid;
  let alone = 0,
    sendT = 0;

  const save = () => (slot ? saves.put({ ...slot, state, saved: Date.now() }) : Promise.resolve());
  addEventListener("pagehide", () => void save());

  /** What changed between two copies of the world, said once. */
  function compare(was: { ilya: State["ilya"]; time: number }, now: State) {
    if (now.ilya !== was.ilya) onChange({ t: "ilya", state: now.ilya });
    // dawn: the clock passes six in the morning (counted in days since one, so midnight doesn't hide it)
    const sixes = (t: number) => Math.floor((dayOf(t) * 24 + hourOf(t) - 6) / 24);
    if (now.time > was.time && now.time - was.time < 3600 && sixes(now.time) > sixes(was.time))
      onChange({ t: "dawn", day: dayOf(now.time) });
  }

  const present = (p: string) => p === pid || [...(lobby?.people.values() ?? [])].some((r) => r.pid === p);
  const peerOf = (p: string) => [...(lobby?.people.values() ?? [])].find((r) => r.pid === p)?.id ?? null;

  function broadcast() {
    lobby?.sendWorld(state);
    void save();
  }

  function handle(from: { pid: string; name: string }, x: Intent): Reply {
    const was = { ilya: state.ilya, time: state.time };
    const r = act(state, from.pid, from.name, x);
    compare(was, state);
    broadcast();
    return r;
  }

  return {
    get state() {
      return state;
    },
    /** the world being played, or null in the menu before one is chosen */
    get slot() {
      return slot;
    },
    get hosting() {
      return host === pid;
    },
    /** the pid of whoever hosts, "" while not known (told to others in `hello`) */
    get host() {
      return host ?? "";
    },
    /**
     * Plays the world `w` in lobby `l` (its link). `hosting`: this player loaded it from their own
     * saves and hosts it; otherwise they came by a link and take the world of whoever hosts there
     * (or, alone for a few seconds, host their own copy).
     */
    open(w: Saved, l: Lobby, hosting: boolean) {
      const was = save();
      slot = w;
      state = w.state;
      lobby = l;
      host = hosting ? pid : null;
      alone = 0;
      // (resolves once both the world left and the world taken are kept)
      return Promise.all([was, save()]);
    },
    /** Leaves the world played (a room already full): its clock stops, nothing more is saved. */
    close() {
      slot = null;
      lobby = null;
    },
    /**
     * The lobby's people changed: someone said who hosts, came, or went (maybe the host). True when
     * who hosts changed here (tell the others: `hello`).
     */
    people() {
      const was = host;
      for (const r of lobby?.people.values() ?? []) {
        if (!r.host || !present(r.host)) continue;
        // arriving, take the room's host; two hosts meeting settle on the lower id, and whoever
        // follows a host follows it to the one it now follows
        if (host === null || (host === pid && r.host < host) || (r.pid === host && r.host !== host))
          host = r.host;
      }
      if (host !== null && !present(host)) {
        // the host has gone: the lowest id left carries on from its copy
        let next = pid;
        for (const r of lobby?.people.values() ?? []) if (r.pid && r.pid < next) next = r.pid;
        host = next;
      }
      if (host === pid) broadcast();
      return host !== was;
    },
    /** The world from a peer: taken as ours when that peer hosts. */
    world(s: unknown, peerId: string) {
      if (host === null || peerOf(host) !== peerId) return;
      const next = parse(s);
      if (!next || next.seed !== seed) return;
      const was = { ilya: state.ilya, time: state.time };
      state = next;
      compare(was, state);
      void save();
    },
    /** A peer asks: only the host answers. */
    act(x: unknown, peerId: string) {
      const r = lobby?.people.get(peerId),
        i = intent(x);
      if (host !== pid || !r || !i) return;
      const out = handle({ pid: r.pid, name: r.name || "A survivor" }, i);
      if (out) lobby!.sendReply(out, peerId);
    },
    /** This player asks the world for something: done here when hosting, else sent to the host. */
    ask(x: Intent) {
      if (!slot) return false;
      if (host === pid) {
        const out = handle({ pid, name: name() }, x);
        if (out) onReply(out);
        return true;
      }
      const to = host && peerOf(host);
      if (!to) return false;
      lobby!.sendAct(x, to);
      return true;
    },
    /** Time passes: the host runs the world and tells everyone each second; the rest run its clock on. */
    update(dt: number) {
      if (!slot) return;
      if (host === null) {
        alone += dt;
        if (alone > ALONE) host = pid;
      }
      const was = { ilya: state.ilya, time: state.time };
      if (host === pid) {
        step(state, dt);
        sendT += dt;
        if (sendT >= 1) {
          sendT = 0;
          broadcast();
        }
      } else state.time += dt;
      compare(was, state);
    },
    /** (dev) moves the clock on by `s` seconds, when hosting. */
    skip(s: number) {
      if (host !== pid) return;
      const was = { ilya: state.ilya, time: state.time };
      step(state, s);
      compare(was, state);
      broadcast();
    },
  };
}

export type Session = ReturnType<typeof makeSession>;
