// The shared world's rules hold (sim.ts): `bun apps/client/src/sim.check.ts` prints ok.
import { LOOT_KINDS } from "@zimovye/world";
import { KIND } from "./gear";
import {
  act,
  contents,
  DAY,
  DEADLINE,
  dayOf,
  fresh,
  hourOf,
  intent,
  left,
  nightAt,
  paper,
  parse,
  reply,
  say,
  step,
  topics,
} from "./sim";

const assert = (ok: unknown, what: string) => {
  if (!ok) throw new Error(what);
};

// what a place holds is the seed's, and real kit
const seed = 20261127;
let found = 0;
for (let i = 0; i < 200; i++)
  for (const box of [`izba:${i}`, `shed:${i}`, `car:${i}`, `burnt:${i}`]) {
    const a = contents(seed, box);
    assert(JSON.stringify(a) === JSON.stringify(contents(seed, box)), `${box} isn't the same twice`);
    for (const f of a) assert(KIND.has(f.kind), `${box}: ${f.kind} isn't kit`);
    found += a.length;
  }
assert(found > 400, "the houses are nearly empty");
assert(
  contents(seed, "nope:1").length === 0 && contents(seed, "izba:x").length === 0,
  "a made-up place holds things",
);
assert(contents(seed, "aid")[0].kind === "item_antibiotics", "the first-aid room has no antibiotics");

// a thing taken is gone for everyone, once
const s = fresh(seed);
const box = Array.from({ length: 50 }, (_, i) => `izba:${i}`).find((b) => contents(seed, b).length)!;
assert(act(s, "a", "Anna", { t: "take", box, i: 0 })?.t === "got", "can't take");
assert(act(s, "b", "Boris", { t: "take", box, i: 0 }) === null, "taken twice");
assert(act(s, "b", "Boris", { t: "take", box, i: 99 }) === null, "took what wasn't there");
assert(
  left(s, box).every((f) => f.i !== 0),
  "still there after it was taken",
);

// Nina asks whoever she tells; the antibiotics make Ilya well, once, and she remembers who
assert(say(s, "nina", "a").length === 2, "Nina doesn't tell");
act(s, "a", "Anna", { t: "talk", who: "nina" });
act(s, "a", "Anna", { t: "talk", who: "nina" });
assert(s.memory.filter((m) => m.what === "asked").length === 1, "asked twice");
assert(act(s, "b", "Boris", { t: "give", kind: "item_tin" })?.t === "back", "Ilya took a tin");
assert(
  act(s, "b", "Boris", { t: "give", kind: "item_antibiotics" }) === null && s.ilya === "well",
  "not cured",
);
assert(act(s, "a", "Anna", { t: "give", kind: "item_antibiotics" })?.t === "back", "cured twice");
assert(say(s, "nina", "b")[0].startsWith("Você desceu"), "Nina forgot who brought it");
assert(say(s, "nina", "a")[0].startsWith("Boris"), "Nina doesn't say who brought it");

// left alone, he dies at dusk on the third day, and Nina remembers whom she asked
const t = fresh(seed);
act(t, "a", "Anna", { t: "talk", who: "nina" });
for (let i = 0; i < DEADLINE / 10 - 1; i++) step(t, 10);
assert(t.ilya === "sick", "died early");
step(t, 20);
assert(t.ilya === "dead" && dayOf(t.time) === 3 && Math.abs(hourOf(t.time) - 20) < 0.1, "not at dusk, day 3");
assert(say(t, "nina", "a")[0].startsWith("Eu pedi a você"), "Nina forgot she asked");

// the clock: day at noon, night at midnight
assert(
  nightAt(DAY * (4.5 / 24)) === 0 && nightAt(DAY * (16.5 / 24)) === 1,
  "noon isn't day or midnight night",
);

// a save reads back; nonsense doesn't
const back = parse(JSON.parse(JSON.stringify(s)));
assert(back && JSON.stringify(back) === JSON.stringify(s), "a save doesn't read back");
assert(parse({ ...s, ilya: "zombie" }) === null && parse(null) === null, "a bad save read");
assert(intent({ t: "take", box, i: 1 }) && !intent({ t: "take", box: 3, i: 1 }), "a take");

// what lies about is one thing each, taken once, and its reply says how many
const lying = contents(seed, "loot:3");
assert(
  lying.length === 1 && (LOOT_KINDS as readonly string[]).includes(lying[0].kind),
  "a thing lying about",
);
const u = fresh(seed);
assert(act(u, "a", "Anna", { t: "take", box: "loot:3", i: 0 })?.t === "got", "can't pick it up");
assert(act(u, "b", "Boris", { t: "take", box: "loot:3", i: 0 }) === null, "picked up twice");
assert(reply({ t: "got", kind: "rubles", tone: 0, n: 50 })?.t === "got", "a reply with roubles");
assert(reply({ t: "got", kind: "rubles", tone: 0, n: 5000 }) === null, "a reply with a fortune");
assert(reply({ t: "back", kind: "letter" }) === null, "a paper handed back");
assert(topics(s, "pyotr", "a").at(-1)?.lines.length === 0, "a conversation ends with goodbye");
assert(paper(seed, 1, "letter").length > 20, "a letter says something");
assert(!intent({ t: "give", kind: "item_gold" }) && !intent({ t: "talk", who: "ilya" }), "a bad intent");
console.log("ok");
