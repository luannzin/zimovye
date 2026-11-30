// The kit's rules hold (gear.ts): `bun apps/client/src/gear.check.ts` prints ok.
import {
  decode,
  draw,
  encode,
  fits,
  inHand,
  KIND,
  type Loadout,
  parse,
  reach,
  refuse,
  repack,
  room,
  type Slot,
  scroll,
  starting,
  stow,
  without,
} from "./gear";

const assert = (ok: unknown, what: string) => {
  if (!ok) throw new Error(what);
};

for (let seed = 1; seed < 400; seed++) {
  const k = starting(seed * 7919);
  // a seed's kit survives being saved, and every worn piece goes where it's worn
  assert(parse(JSON.stringify(k)), `seed ${seed}: its own kit doesn't read back`);
  assert(k.worn.hook?.kind === "hand_lantern", `seed ${seed}: no lantern on the hook`);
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

// --- the belt ---
const belt: Loadout = {
  worn: { hook: { uid: 1, kind: "hand_lantern", tone: 0 } },
  pockets: [{ uid: 2, kind: "item_tin", tone: 0 }, null, { uid: 3, kind: "item_bandage", tone: 0 }, null],
  pack: [],
};
const tin = belt.pockets[0]!;
// the hook takes only the lantern, and the left hand only what hangs there
assert(refuse(belt, tin, "hook"), "a tin on the hook");
assert(refuse(belt, tin, "secondary"), "a tin in the left hand");
assert(
  !refuse(belt, belt.worn.hook!, "hook") && !refuse(belt, belt.worn.hook!, "secondary"),
  "the lantern refused",
);
// 1 takes the lantern into the left hand and hangs it back
const lit = reach(belt)!;
assert(lit.worn.secondary?.kind === "hand_lantern" && !lit.worn.hook, "the lantern not in hand");
assert(reach(lit)!.worn.hook?.kind === "hand_lantern", "the lantern not hung back");
// a pocket's thing into the right hand, and back to the same pocket
const drawn = draw(belt, 0)!;
assert(inHand(drawn) === tin && drawn.pockets[0] === tin, "the tin not drawn, or its pocket lost");
assert(inHand(draw(drawn, 2)!)?.uid === 3 && draw(drawn, 2)!.pockets[0] === tin, "drawing another");
assert(!inHand(draw(drawn, 0)!) && draw(drawn, 0)!.pockets[0] === tin, "the tin not put back");
assert(draw(belt, 1) === null, "an empty pocket drawn");
// the wheel: the pockets with something in them, then empty hands
assert(scroll(belt, 1) === 0 && scroll(drawn, 1) === 2 && scroll(draw(belt, 2)!, 1) === -1, "the wheel down");
assert(scroll(belt, -1) === 2 && scroll(drawn, -1) === -1, "the wheel up");
// a pickup skips the held thing's pocket
const found = stow(drawn, "item_potato", 0)!;
assert(
  found.pockets[0] === tin && found.pockets[1]?.kind === "item_potato" && inHand(found) === tin,
  "pickup",
);
// a used thing is gone, and its pocket free
const eaten = without(drawn, tin);
assert(eaten.pockets[0] === null && !inHand(eaten) && eaten.hand === undefined, "the tin not gone");
// the hand is saved; a hand pointing at no pocket isn't; a kit from before the belt hangs its lantern
assert(parse(JSON.stringify(drawn))?.hand === 2, "the hand not saved");
assert(parse(JSON.stringify({ ...drawn, hand: 1 }))?.hand === undefined, "a hand on the hook kept");
const old = { ...belt, worn: { primary: belt.worn.hook } };
assert(parse(JSON.stringify(old))?.worn.hook?.kind === "hand_lantern", "an old kit's lantern lost");
console.log("ok");
