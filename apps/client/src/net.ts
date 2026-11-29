// The lobby: a link is `#<secret>`, the secret is the room password, a hash of it is the room
// name, and the relays never see either (Sightline's link shape, over the same public Nostr
// relays through Trystero). Up to eight people; each sends its own pose 15 times a second and
// draws everyone else's 100 ms in the past, between the two poses around that moment.
import { joinRoom } from "trystero";

const APP_ID = "luannzin/zimovye";
const BASE62 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
export const MAX_PLAYERS = 8;

export function newSecret() {
  let out = "";
  while (out.length < 22)
    for (const b of crypto.getRandomValues(new Uint8Array(32)))
      if (b < 248 && out.length < 22) out += BASE62[b % 62];
  return out;
}

export function secretFromHash(hash: string) {
  const s = hash.replace(/^#/, "");
  return /^[0-9A-Za-z]{22}$/.test(s) ? s : null;
}

async function roomName(secret: string) {
  const h = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`zimovye:${secret}`)),
  );
  return Array.from(h.subarray(0, 16), (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Who someone is, and what they wear (gear.ts `encode`: checked again where it's drawn); `pid`, the
 * player's own id (kept in their browser), and `host`, the pid of whoever they know hosts the world
 * ("" when they don't know yet: session.ts).
 */
export type Profile = { name: string; seed: number; gear?: string; pid: string; host: string };
export type Remote = Profile & {
  id: string;
  /** pose history: t, x, y, z, yaw, lantern; newest last */
  poses: number[][];
  /** how cold they stand, 0..1 (villagers by the fire, blowing into their hands; players 0) */
  cold?: number;
};

const isProfile = (p: unknown): p is Profile =>
  !!p &&
  typeof (p as Profile).name === "string" &&
  (p as Profile).name.length <= 18 &&
  Number.isInteger((p as Profile).seed) &&
  ((p as Profile).gear === undefined ||
    (typeof (p as Profile).gear === "string" && (p as Profile).gear!.length <= 400)) &&
  typeof (p as Profile).pid === "string" &&
  (p as Profile).pid.length <= 32 &&
  typeof (p as Profile).host === "string" &&
  (p as Profile).host.length <= 32;

/** Plain data, as it goes over the wire. */
type Json = string | number | boolean | null | Json[] | { [k: string]: Json };

/** What the shared world's host and players say to each other (session.ts); checked where it's read. */
export type WorldHandlers = {
  /** the host's state of the world */
  world: (state: unknown, peerId: string) => void;
  /** a player asks the host for something (sim.ts `Intent`) */
  act: (intent: unknown, peerId: string) => void;
  /** the host answers what this player asked (sim.ts `Reply`) */
  reply: (reply: unknown) => void;
};

export async function openLobby(
  secret: string,
  me: () => Profile,
  onChange: (people: Map<string, Remote>) => void,
  /** someone broke through the ice at (x, z), a hole `r` across */
  onHole: (x: number, z: number, r: number) => void,
  on: WorldHandlers,
) {
  const room = joinRoom({ appId: APP_ID, password: secret }, await roomName(secret));
  const people = new Map<string, Remote>();
  const hello = room.makeAction<Profile>("hello");
  const world = room.makeAction<Json>("world");
  const act = room.makeAction<Json>("act");
  const reply = room.makeAction<Json>("reply");
  world.onMessage((m, { peerId }) => {
    if (people.has(peerId)) on.world(m, peerId);
  });
  act.onMessage((m, { peerId }) => {
    if (people.has(peerId)) on.act(m, peerId);
  });
  reply.onMessage((m, { peerId }) => {
    if (people.has(peerId)) on.reply(m);
  });
  // binary payloads arrive as a Uint8Array (trystero 0.27), never as an ArrayBuffer
  const pose = room.makeAction<Uint8Array>("pose");
  // a break in the ice: rare, so everyone's holes are the same holes
  const hole = room.makeAction<Uint8Array>("hole");
  hole.onMessage((buf, { peerId }) => {
    if (!people.has(peerId) || !(buf instanceof Uint8Array) || buf.byteLength !== 12) return;
    const f = new Float32Array(buf.slice().buffer);
    if (!f.every(Number.isFinite) || Math.abs(f[0]) > 1024 || Math.abs(f[1]) > 1024 || f[2] <= 0 || f[2] > 4)
      return;
    onHole(f[0], f[1], f[2]);
  });

  room.onPeerJoin(({ peerId }) => void hello.send(me(), { target: peerId }));
  room.onPeerLeave(({ peerId }) => {
    people.delete(peerId);
    onChange(people);
  });
  hello.onMessage((p, { peerId }) => {
    if (!isProfile(p)) return;
    // past eight, newcomers are not drawn: the room is full for them
    if (!people.has(peerId) && people.size >= MAX_PLAYERS - 1) return;
    const r = people.get(peerId) ?? { id: peerId, name: "", seed: 0, poses: [], pid: "", host: "" };
    r.name = p.name;
    r.seed = p.seed;
    r.gear = p.gear;
    r.pid = p.pid;
    r.host = p.host;
    people.set(peerId, r);
    onChange(people);
  });
  pose.onMessage((buf, { peerId }) => {
    const r = people.get(peerId);
    if (!r || !(buf instanceof Uint8Array) || buf.byteLength !== 20) return;
    // copied: the view may sit at an offset a Float32Array can't start on
    const f = new Float32Array(buf.slice().buffer);
    if (!f.every(Number.isFinite)) return;
    r.poses.push([performance.now(), f[0], f[1], f[2], f[3], f[4]]);
    if (r.poses.length > 8) r.poses.shift();
  });

  const out = new Float32Array(5),
    outBytes = new Uint8Array(out.buffer);
  return {
    people,
    /** Sends this player's pose. */
    send(x: number, y: number, z: number, yaw: number, lantern: boolean) {
      if (!people.size) return;
      out[0] = x;
      out[1] = y;
      out[2] = z;
      out[3] = yaw;
      out[4] = lantern ? 1 : 0;
      void pose.send(outBytes.slice());
    },
    /** Tells everyone the ice broke under you at (x, z), a hole `r` across. */
    broke(x: number, z: number, r: number) {
      if (people.size) void hole.send(new Uint8Array(new Float32Array([x, z, r]).buffer));
    },
    /** Tells everyone who you are again (a new name, or a change of clothes). */
    rename() {
      void hello.send(me());
    },
    /** The host's state of the world, to everyone. */
    sendWorld(state: object) {
      if (people.size) void world.send(state as Json);
    },
    /** Asks the host (`host`, a peer id) for something. */
    sendAct(intent: object, host: string) {
      void act.send(intent as Json, { target: host });
    },
    /** Answers the player `peerId`. */
    sendReply(r: object, peerId: string) {
      void reply.send(r as Json, { target: peerId });
    },
    /** True when the room already had eight when this one arrived. */
    get crowded() {
      return Object.keys(room.getPeers()).length >= MAX_PLAYERS;
    },
    leave: () => room.leave(),
  };
}

export type Lobby = Awaited<ReturnType<typeof openLobby>>;

/** Pose of `r` at `t` (ms), interpolated; writes x, y, z, yaw, lantern into `o`. */
export function poseAt(r: Remote, t: number, o: Float32Array) {
  const p = r.poses;
  if (!p.length) return false;
  let i = p.length - 1;
  while (i > 0 && p[i - 1][0] > t) i--;
  const a = p[Math.max(0, i - 1)],
    b = p[i];
  const k = b[0] === a[0] ? 1 : Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0])));
  for (let j = 0; j < 3; j++) o[j] = a[j + 1] + (b[j + 1] - a[j + 1]) * k;
  let dy = b[4] - a[4];
  dy = Math.atan2(Math.sin(dy), Math.cos(dy));
  o[3] = a[4] + dy * k;
  o[4] = b[5];
  return true;
}
