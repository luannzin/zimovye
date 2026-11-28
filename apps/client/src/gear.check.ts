// The kit's rules hold (gear.ts): `bun apps/client/src/gear.check.ts` prints ok.
import {
  decode,
  encode,
  fits,
  KIND,
  type Loadout,
  parse,
  refuse,
  repack,
  room,
  type Slot,
  starting,
} from "./gear";

const assert = (ok: unknown, what: string) => {
  if (!ok) throw new Error(what);
};

for (let seed = 1; seed < 400; seed++) {
  const k = starting(seed * 7919);
  // a seed's kit survives being saved, and every worn piece goes where it's worn
  assert(parse(JSON.stringify(k)), `seed ${seed}: its own kit doesn't read back`);
  assert(k.worn.primary?.kind === "hand_lantern", `seed ${seed}: no lantern in hand`);
  // what others are told is what's worn
  const told = decode(encode(k.worn))!;
  for (const [slot, it] of Object.entries(k.worn))
    assert(told[slot as Slot]?.kind === it?.kind, `seed ${seed}: ${slot} lost`);
  // nothing in the pack overlaps (each lies clear of the rest)
  for (const p of k.pack)
    assert(fits(k, p.item, p.x, p.y, p.turned, p.item), `seed ${seed}: ${p.item.kind} overlaps`);
  // a bigger pack takes everything the worn one holds
  const big = { ...k, worn: { ...k.worn, back: { uid: 999, kind: "back_frame", tone: 0 } } };
  assert(repack(big, k.pack)?.length === k.pack.length, `seed ${seed}: the frame pack won't take it all`);
}
// goggles need a brim; nonsense off the network is dropped
const bare = starting(1);
bare.worn.head = { uid: 1, kind: "hat_hood", tone: 0 };
delete bare.worn.eyes;
assert(refuse(bare, { uid: 2, kind: "eyes_goggles", tone: 0 }, "eyes"), "goggles on a hood");
assert(
  Object.keys(decode("head=hat_nope.1,coat=coat_tulup.9,feet=feet_kirza.0")!).join() === "feet",
  "bad gear kept",
);
// a full pack says so
const sack: Loadout = { worn: { back: { uid: 1, kind: "back_sack", tone: 0 } }, pockets: [], pack: [] };
for (let i = 0; i < 30; i++) {
  const p = room(sack, { uid: 10 + i, kind: "item_tin", tone: 0 });
  if (!p) break;
  sack.pack.push(p);
}
assert(
  sack.pack.length === KIND.get("back_sack")!.grid![0] * KIND.get("back_sack")!.grid![1],
  "the sack's cells",
);
console.log("ok");
