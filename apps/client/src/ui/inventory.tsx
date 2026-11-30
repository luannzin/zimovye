// The inventory (`I`) (DESIGN.md: Kit). You, turned to face the camera, on the left, the world going
// on behind; your kit on the right. In the middle, what you wear laid out as a body (Misery's paper
// doll): head, face and eyes at the top, the pack and what's slung either side of the coat, a hand
// either side of the gloves, the pockets at the hips, the trousers and boots below; an empty slot
// shows the outline of what goes there. Beside it the pack, a grid where each thing takes its own
// block of cells, laid out by hand (Resident Evil's attaché case), and what the kit adds up to.
//
// Pick a thing up (a click, or drag it), turn it (R, a right click), put it down where it fits: a
// cell, a slot, a pocket, or yourself to wear it; on one other thing, they change places. A double
// click or Shift and a click moves a thing at once (wears what's packed, packs what's worn); a right
// click on a thing offers what can be done with it. Holding something, the arrows move it over the
// pack and Enter puts it down; Esc puts it back. A hairline runs from the slot under the pointer to
// what it dresses on you, and the camera goes there. Every change is the game's at once: the body
// changes as you dress it.
import {
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  capacity,
  fits,
  gridOf,
  type Item,
  KIND,
  type Kind,
  type Loadout,
  load,
  POCKETS,
  refuse,
  repack,
  room,
  SLOTS,
  type Slot,
  size,
  small,
  under,
  windproof,
  without,
  wrapped,
} from "../gear";
import { Plate } from "./glyphs";
import { itemSrc } from "./items";
import { sound } from "./sound";
import { ui, useUI, type Vitals } from "./store";
import { Tabs } from "./worldmap";

/** A cell of the pack, in pixels. */
const CELL = 42;

type From =
  | { at: "pack"; x: number; y: number; turned: boolean }
  | { at: "slot"; slot: Slot }
  | { at: "pocket"; i: number };
/** What's in the hand: the thing, which way it lies, where it came from, which of its cells you hold it by. */
type Held = { item: Item; turned: boolean; from: From; gx: number; gy: number };

const kindOf = (it: Item) => KIND.get(it.kind) as Kind;
const slotName = (s: Slot) => SLOTS.find((x) => x.slot === s)?.name ?? s;
const pic = (pictures: Record<string, string>, it: Item) => pictures[`${it.kind}.${it.tone}`];

/** Where a thing goes on the body (a hand thing: the free hand, the right first). */
function slotFor(k: Loadout, it: Item): Slot | null {
  const s = kindOf(it).slot;
  if (!s) return null;
  if (s !== "hand") return s;
  return !k.worn.primary ? "primary" : !k.worn.secondary ? "secondary" : "primary";
}

/** The doll: each slot's place (grid area) and size. */
const DOLL: { slot: Slot; area: string; tall?: boolean }[] = [
  { slot: "eyes", area: "eyes" },
  { slot: "head", area: "head" },
  { slot: "face", area: "face" },
  { slot: "back", area: "back", tall: true },
  { slot: "coat", area: "coat", tall: true },
  { slot: "slung", area: "slung", tall: true },
  { slot: "primary", area: "rhand" },
  { slot: "hands", area: "hands" },
  { slot: "secondary", area: "lhand" },
  { slot: "legs", area: "legs" },
  { slot: "feet", area: "feet" },
];

export function Inventory() {
  const s = useUI();
  const kit = s.kit;
  const [held, setHeld] = useState<Held | null>(null);
  const [tip, setTip] = useState<{ item: Item; from: From } | null>(null);
  const [lead, setLead] = useState<Slot | null>(null);
  const [cell, setCell] = useState<[number, number] | null>(null);
  const [bad, setBad] = useState<{ text: string; n: number } | null>(null);
  const [settled, setSettled] = useState<{ uid: number; n: number } | null>(null);
  const [menu, setMenu] = useState<{ item: Item; from: From; x: number; y: number } | null>(null);
  const ghost = useRef<HTMLDivElement>(null);
  const tipEl = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const down = useRef<{ x: number; y: number; picked: boolean } | null>(null);
  /** the last thing picked up and when (a second press soon after on the spot: a double click) */
  const picked = useRef<{ uid: number; t: number; x: number; y: number } | null>(null);
  const pointer = useRef({ x: 0, y: 0 });
  const counter = useRef(0);
  // the latest of everything for the window's listeners
  const now = useRef({ kit, held, cell, menu });
  now.current = { kit, held, cell, menu };

  const wear = (next: Loadout) => ui.actions.kit(next);
  const refuseWith = (text: string) => {
    setBad({ text, n: ++counter.current });
    sound.refuse();
  };
  const settle = (it: Item, worn = false) => {
    setSettled({ uid: it.uid, n: ++counter.current });
    if (worn) sound.wear();
    else sound.drop();
  };

  /** Puts the held thing back where it came from, or anywhere it goes (null: nowhere). */
  function stash(k: Loadout, h: Held): Loadout | null {
    const f = h.from;
    if (f.at === "pack" && fits(k, h.item, f.x, f.y, f.turned))
      return { ...k, pack: [...k.pack, { item: h.item, x: f.x, y: f.y, turned: f.turned }] };
    if (f.at === "slot" && !k.worn[f.slot] && !refuse(k, h.item, f.slot))
      return { ...k, worn: { ...k.worn, [f.slot]: h.item } };
    if (f.at === "pocket" && !k.pockets[f.i]) {
      const pockets = [...k.pockets];
      pockets[f.i] = h.item;
      return { ...k, pockets };
    }
    const p = room(k, h.item);
    if (p) return { ...k, pack: [...k.pack, p] };
    const free = k.pockets.indexOf(null);
    if (free >= 0 && small(kindOf(h.item))) {
      const pockets = [...k.pockets];
      pockets[free] = h.item;
      return { ...k, pockets };
    }
    return null;
  }

  /** Esc, the thing in the hand: back where it came from. */
  function putBack() {
    const { kit: k, held: h } = now.current;
    if (!k || !h) return;
    const next = stash(k, h);
    if (!next) return refuseWith(`${kindOf(h.item).name} não cabe: vista ou abra espaço`);
    wear(next);
    settle(h.item, next.worn !== k.worn && Object.values(next.worn).includes(h.item));
    now.current = { ...now.current, kit: next, held: null };
    setHeld(null);
  }

  /** Closes, the thing in the hand put away first; when there's nowhere for it, it stays open. */
  function close() {
    const { kit: k, held: h } = now.current;
    if (k && h) {
      const next = stash(k, h);
      if (!next) return refuseWith(`${kindOf(h.item).name} não cabe: vista ou abra espaço`);
      wear(next);
      // (so closing doesn't put it away a second time)
      now.current = { ...now.current, kit: next, held: null };
    }
    setHeld(null);
    ui.actions.focus(null);
    sound.open();
    ui.actions.inventory(false);
  }
  // I closes through here too (main.ts)
  useEffect(() => {
    ui.actions.closeKit = close;
    return () => {
      ui.actions.closeKit = () => ui.actions.inventory(false);
    };
  });
  // biome-ignore lint/correctness/useExhaustiveDependencies: on open and close only
  useEffect(() => {
    sound.open();
    // closed from outside (the menu) or the page going away: what's in the hand goes back (the kit
    // is saved as it changes, and the hand isn't in it), or it's left behind
    const away = () => {
      const { kit: k, held: h } = now.current;
      if (!k || !h) return;
      now.current = { ...now.current, held: null };
      const next = stash(k, h);
      if (next) ui.actions.kit(next);
      else ui.note(`${kindOf(h.item).name} ficou na neve`, "cold");
    };
    addEventListener("pagehide", away);
    return () => {
      removeEventListener("pagehide", away);
      away();
    };
  }, []);

  /** Picks up the thing at `from` (clicked at its cell gx, gy). */
  function pick(it: Item, from: From, gx = 0, gy = 0) {
    if (!kit) return;
    if (from.at === "slot" && from.slot === "back" && kit.pack.length)
      return refuseWith("Esvazie a mochila primeiro");
    wear(without(kit, it));
    setHeld({ item: it, turned: from.at === "pack" ? from.turned : false, from, gx, gy });
    setTip(null);
    setMenu(null);
    sound.pick();
  }

  function dropOnCell(cx: number, cy: number) {
    if (!kit || !held) return;
    const [w, h] = size(held);
    const x = cx - held.gx,
      y = cy - held.gy;
    if (fits(kit, held.item, x, y, held.turned)) {
      wear({ ...kit, pack: [...kit.pack, { item: held.item, x, y, turned: held.turned }] });
      settle(held.item);
      setHeld(null);
      return;
    }
    const [cols, rows] = gridOf(kit);
    const hit = under(kit, x, y, w, h);
    if (x >= 0 && y >= 0 && x + w <= cols && y + h <= rows && hit.length === 1) {
      // on one thing: they change places, and that one's in the hand
      const other = hit[0];
      const next = without(kit, other.item);
      next.pack.push({ item: held.item, x, y, turned: held.turned });
      wear(next);
      settle(held.item);
      setHeld({ item: other.item, turned: other.turned, from: { at: "pack", ...other }, gx: 0, gy: 0 });
      return;
    }
    refuseWith(x < 0 || y < 0 || x + w > cols || y + h > rows ? "Não cabe aí" : "Tem algo no caminho");
  }

  function dropOnSlot(slot: Slot) {
    if (!kit || !held) return;
    const why = refuse(kit, held.item, slot);
    if (why) return refuseWith(why);
    const prev = kit.worn[slot];
    const next: Loadout = { ...kit, worn: { ...kit.worn, [slot]: held.item } };
    if (slot === "back") {
      // a pack for a pack: what was in the old one goes into the new one
      const packed = repack(next, kit.pack);
      if (!packed) return refuseWith(`Não cabe tudo em: ${kindOf(held.item).name}`);
      next.pack = packed;
    }
    wear(next);
    settle(held.item, true);
    setHeld(prev ? { item: prev, turned: false, from: { at: "slot", slot }, gx: 0, gy: 0 } : null);
  }

  function dropInPocket(i: number) {
    if (!kit || !held) return;
    if (!small(kindOf(held.item))) return refuseWith("Grande demais para um bolso");
    const prev = kit.pockets[i];
    const pockets = [...kit.pockets];
    pockets[i] = held.item;
    wear({ ...kit, pockets });
    settle(held.item);
    setHeld(prev ? { item: prev, turned: false, from: { at: "pocket", i }, gx: 0, gy: 0 } : null);
  }

  function dropOnBody() {
    if (!kit || !held) return;
    const slot = slotFor(kit, held.item);
    if (!slot) return refuseWith(`${kindOf(held.item).name}: não é de vestir`);
    dropOnSlot(slot);
  }

  /** Wears `it` (from the pack or a pocket) in `slot`: what was there goes where it lay, or anywhere. */
  function wearNow(k: Loadout, it: Item, from: From, slot = slotFor(k, it)) {
    if (!slot) return;
    const why = refuse(k, it, slot);
    if (why) return refuseWith(why);
    let next = without(k, it);
    const prev = next.worn[slot];
    next.worn[slot] = it;
    if (slot === "back") {
      const packed = repack(next, next.pack);
      if (!packed) return refuseWith(`Não cabe tudo em: ${kindOf(it).name}`);
      next.pack = packed;
    }
    if (prev) {
      const p =
        from.at === "pack" && fits(next, prev, from.x, from.y, from.turned)
          ? { ...from, item: prev }
          : room(next, prev);
      if (!p) {
        // no room for what came off: it's in the hand, to put somewhere (or back on)
        wear(next);
        settle(it, true);
        setHeld({ item: prev, turned: false, from: { at: "slot", slot }, gx: 0, gy: 0 });
        setTip(null);
        setBad({ text: `Ache um lugar para: ${kindOf(prev).name}`, n: ++counter.current });
        return;
      }
      next = { ...next, pack: [...next.pack, { item: prev, x: p.x, y: p.y, turned: p.turned }] };
    }
    wear(next);
    settle(it, true);
  }

  /** Into the pack (from a slot or a pocket). */
  function packNow(k: Loadout, it: Item, from: From) {
    if (from.at === "slot" && from.slot === "back" && k.pack.length)
      return refuseWith("Esvazie a mochila primeiro");
    const next = without(k, it);
    const p = room(next, it);
    if (!p) return refuseWith(gridOf(next)[0] ? "Sem espaço na mochila" : "Sem mochila para guardar");
    wear({ ...next, pack: [...next.pack, p] });
    settle(it);
  }

  /** Into a free pocket (from the pack). */
  function pocketNow(k: Loadout, it: Item) {
    const i = k.pockets.indexOf(null);
    if (i < 0) return refuseWith("Os bolsos estão cheios");
    const next = without(k, it);
    next.pockets[i] = it;
    wear(next);
    settle(it);
  }

  /** A double click, or Shift and a click: wear what's packed, pack what's worn or pocketed. */
  function quick(k: Loadout, it: Item, from: From) {
    if (from.at === "pack") {
      if (slotFor(k, it)) wearNow(k, it, from);
      else if (small(kindOf(it))) pocketNow(k, it);
    } else packNow(k, it, from);
  }

  /** Lays the pack out again, the biggest first (everything flies to its new place). */
  function sortPack() {
    if (!kit) return;
    const sorted = repack(
      { ...kit, pack: [] },
      kit.pack.map((p) => ({ ...p, x: -99, y: -99 })),
    );
    if (sorted) {
      wear({ ...kit, pack: sorted });
      sound.drop();
    }
  }

  function turn() {
    const h = now.current.held;
    if (!h) return;
    const k = kindOf(h.item);
    if (k.w === k.h) return;
    setHeld({ ...h, turned: !h.turned, gx: h.gy, gy: h.gx });
    sound.turn();
  }

  // the keys: R turns what's in the hand; the arrows move it over the pack and Enter puts it down;
  // Esc shuts a menu, puts back what's in the hand, or closes
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const { held: h, cell: c, kit: k, menu: m } = now.current;
      if (e.code === "Escape") {
        e.preventDefault();
        if (m) setMenu(null);
        else if (h) putBack();
        else close();
      } else if (e.code === "KeyR") turn();
      else if (h && k && e.key.startsWith("Arrow")) {
        e.preventDefault();
        const [cols, rows] = gridOf(k);
        if (!cols) return;
        const [x, y] = c ?? [0, 0];
        const dx = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0,
          dy = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
        const next: [number, number] = [
          Math.min(cols - 1, Math.max(0, x + dx)),
          Math.min(rows - 1, Math.max(0, y + dy)),
        ];
        setCell(next);
        // the thing in the hand goes over that cell
        const r = grid.current?.getBoundingClientRect();
        if (r && ghost.current) {
          pointer.current.x = r.left + (next[0] + 0.5) * CELL;
          pointer.current.y = r.top + (next[1] + 0.5) * CELL;
          ghost.current.style.transform = `translate(${pointer.current.x - (h.gx + 0.5) * CELL}px, ${pointer.current.y - (h.gy + 0.5) * CELL}px)`;
        }
      } else if (h && c && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        dropOnCell(c[0], c[1]);
      }
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  });

  // a refusal says why for a moment
  useEffect(() => {
    if (!bad) return;
    const t = setTimeout(() => setBad(null), 2600);
    return () => clearTimeout(t);
  }, [bad]);

  // the thing in the hand and the tooltip follow the pointer
  useEffect(() => {
    const move = (e: PointerEvent) => {
      pointer.current.x = e.clientX;
      pointer.current.y = e.clientY;
      const h = now.current.held;
      if (ghost.current && h)
        ghost.current.style.transform = `translate(${e.clientX - (h.gx + 0.5) * CELL}px, ${e.clientY - (h.gy + 0.5) * CELL}px)`;
      if (tipEl.current) placeTip(tipEl.current, e.clientX, e.clientY);
      if (grid.current && h) {
        const r = grid.current.getBoundingClientRect();
        const c: [number, number] = [
          Math.floor((e.clientX - r.left) / CELL),
          Math.floor((e.clientY - r.top) / CELL),
        ];
        setCell((o) => (o && o[0] === c[0] && o[1] === c[1] ? o : c));
      }
    };
    addEventListener("pointermove", move);
    return () => removeEventListener("pointermove", move);
  }, []);

  /**
   * A press: with nothing in hand, pick the thing up (Shift: move it at once); with something, put it
   * there; a second press on the spot a moment after picking a thing up is a double click: it goes
   * back, then moves at once.
   */
  function onDown(e: ReactPointerEvent, target: () => void, it?: Item, from?: From, gx = 0, gy = 0) {
    if (e.button !== 0) return;
    e.stopPropagation();
    setMenu(null);
    const last = picked.current;
    const twice =
      held &&
      last &&
      last.uid === held.item.uid &&
      performance.now() - last.t < 340 &&
      Math.hypot(e.clientX - last.x, e.clientY - last.y) < 6;
    pointer.current.x = e.clientX;
    pointer.current.y = e.clientY;
    if (held && kit) {
      down.current = null;
      if (twice) {
        picked.current = null;
        const back = stash(kit, held);
        setHeld(null);
        if (back) quick(back, held.item, held.from);
        return;
      }
      target();
      return;
    }
    if (!it || !from || !kit) return;
    if (e.shiftKey) {
      quick(kit, it, from);
      return;
    }
    down.current = { x: e.clientX, y: e.clientY, picked: true };
    picked.current = { uid: it.uid, t: performance.now(), x: e.clientX, y: e.clientY };
    pick(it, from, gx, gy);
  }
  // a drag: let go somewhere else than it was picked up and it's put down there, as a press would
  const dropAt = useRef((_e: PointerEvent) => {});
  dropAt.current = (e) => {
    const to = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-drop]")?.dataset;
    const r = grid.current?.getBoundingClientRect();
    if (to?.drop === "body") dropOnBody();
    else if (to?.drop === "slot") dropOnSlot(to.slotTile as Slot);
    else if (to?.drop === "pocket") dropInPocket(Number(to.pocket));
    else if (to?.drop === "pack" && r)
      dropOnCell(Math.floor((e.clientX - r.left) / CELL), Math.floor((e.clientY - r.top) / CELL));
  };
  useEffect(() => {
    const up = (e: PointerEvent) => {
      const d = down.current;
      down.current = null;
      if (d?.picked && Math.hypot(e.clientX - d.x, e.clientY - d.y) >= 8) dropAt.current(e);
    };
    addEventListener("pointerup", up);
    return () => removeEventListener("pointerup", up);
  }, []);
  // the pointer leaving a slot lets the camera and the hairline go back to the whole body only after
  // a moment: crossing from one slot to the next goes straight there, never home and out again
  const leave = useRef(0);
  function hover(it: Item | null, from?: From, slot?: Slot | null) {
    if (held) return;
    setTip(it && from ? { item: it, from } : null);
    clearTimeout(leave.current);
    if (slot) {
      setLead(slot);
      ui.actions.focus(slot);
    } else
      leave.current = window.setTimeout(() => {
        setLead(null);
        ui.actions.focus(null);
      }, 260);
  }
  useEffect(() => () => clearTimeout(leave.current), []);

  if (!kit) return null;
  const [cols, rows] = gridOf(kit);
  const pack = kit.worn.back && kindOf(kit.worn.back);
  const kg = load(kit, held?.item),
    max = capacity(kit);
  const cellAt = (x: number, y: number): [number, number] => {
    const r = grid.current!.getBoundingClientRect();
    return [Math.floor((x - r.left) / CELL), Math.floor((y - r.top) / CELL)];
  };
  // where the thing in the hand would go, and whether it fits there
  let foot: { x: number; y: number; w: number; h: number; ok: boolean; swap: boolean } | null = null;
  if (held && cell && cell[0] >= 0 && cell[1] >= 0 && cell[0] < cols && cell[1] < rows) {
    const [w, h] = size(held);
    const x = cell[0] - held.gx,
      y = cell[1] - held.gy;
    const inside = x >= 0 && y >= 0 && x + w <= cols && y + h <= rows;
    const ok = fits(kit, held.item, x, y, held.turned);
    foot = { x, y, w, h, ok, swap: !ok && inside && under(kit, x, y, w, h).length === 1 };
  }
  const heldSlot = held ? slotFor(kit, held.item) : null;
  const leading = lead ?? heldSlot;

  return (
    <section
      aria-label="Equipamento"
      className="inv fixed inset-0 select-none"
      onContextMenu={(e) => {
        e.preventDefault();
        turn();
      }}
    >
      {/* the body: drag to turn round it, scroll to come nearer, drop a thing on it to wear it */}
      <div
        data-drop="body"
        className={`absolute inset-y-0 right-0 w-[34%] cursor-grab active:cursor-grabbing ${held && heldSlot ? "inv-body-hot" : ""}`}
        onPointerDown={(e) => {
          setMenu(null);
          if (held) {
            onDown(e, dropOnBody);
            return;
          }
          const el = e.currentTarget;
          el.setPointerCapture(e.pointerId);
          let lx = e.clientX;
          const move = (m: PointerEvent) => {
            ui.actions.orbit(m.clientX - lx, 0);
            lx = m.clientX;
          };
          const stop = () => {
            el.removeEventListener("pointermove", move);
            el.removeEventListener("pointerup", stop);
          };
          el.addEventListener("pointermove", move);
          el.addEventListener("pointerup", stop);
        }}
        onWheel={(e) => ui.actions.orbit(0, Math.sign(e.deltaY))}
      >
        {held && heldSlot && (
          <p className="inv-hint absolute top-1/2 left-1/2 m-0 -translate-x-1/2 font-display text-frost text-sm uppercase tracking-[0.2em] [text-shadow:0_1px_10px_rgb(0_0_0/0.9)]">
            Drop to wear
          </p>
        )}
      </div>

      <div className="inv-veil pointer-events-none absolute inset-y-0 left-0 w-[72%] bg-[linear-gradient(270deg,transparent,rgb(11_13_16/0.74)_22%,rgb(11_13_16/0.92))]" />
      <Lead slot={leading} />
      <Tabs at={0} />

      <div className="inv-panel absolute top-[58px] bottom-0 left-0 flex w-[min(880px,66vw)] flex-col gap-4 overflow-y-auto py-[clamp(14px,3vh,30px)] pr-3 pl-[clamp(18px,3vw,48px)]">
        <header className="flex items-end gap-6 border-rule border-b pb-3">
          <Title en="Equipamento" ru="Снаряжение" big />
          <button
            type="button"
            onClick={close}
            className="ml-auto flex cursor-pointer items-center gap-2 font-display text-frost-soft text-sm uppercase tracking-[0.14em] outline-none hover:text-frost focus-visible:text-frost"
          >
            <Plate k="I" /> Fechar
          </button>
        </header>

        <div className="flex flex-wrap items-start gap-x-7 gap-y-5">
          {/* what's worn, laid out as a body */}
          <section aria-label="No corpo" className="flex flex-col gap-2.5">
            <Title en="No corpo" ru="На себе" />
            <div
              className="inv-doll grid gap-2"
              style={{
                gridTemplateColumns: "74px 112px 74px",
                gridTemplateRows: "64px 64px 64px 64px 60px 60px",
                gridTemplateAreas: `"eyes head face" "back coat slung" "back coat slung" "rhand hands lhand" "pk0 legs pk2" "pk1 feet pk3"`,
              }}
            >
              {DOLL.map(({ slot, area, tall }, i) => {
                const it = kit.worn[slot];
                const from: From = { at: "slot", slot };
                return (
                  <SlotTile
                    key={slot}
                    i={i}
                    slot={slot}
                    area={area}
                    tall={tall}
                    item={it}
                    pictures={s.pictures}
                    hot={!!held && !refuse(kit, held.item, slot)}
                    dim={!!held && !!refuse(kit, held.item, slot)}
                    flash={settled && it?.uid === settled.uid ? settled.n : 0}
                    onDown={(e) => onDown(e, () => dropOnSlot(slot), it, from)}
                    onMenu={(e) => {
                      if (held || !it) return;
                      e.preventDefault();
                      e.stopPropagation();
                      setMenu({ item: it, from, x: e.clientX, y: e.clientY });
                    }}
                    onHover={(on) => (on ? hover(it ?? null, from, slot) : hover(null))}
                  />
                );
              })}
              {Array.from({ length: POCKETS }, (_, i) => {
                const it = kit.pockets[i];
                const from: From = { at: "pocket", i };
                return (
                  <button
                    // biome-ignore lint/suspicious/noArrayIndexKey: pockets are places, not things
                    key={i}
                    type="button"
                    data-drop="pocket"
                    data-pocket={i}
                    aria-label={it ? `Bolso ${i + 1}: ${kindOf(it).name}` : `Bolso ${i + 1}, vazio`}
                    onPointerDown={(e) => onDown(e, () => dropInPocket(i), it ?? undefined, from)}
                    onContextMenu={(e) => {
                      if (held || !it) return;
                      e.preventDefault();
                      e.stopPropagation();
                      setMenu({ item: it, from, x: e.clientX, y: e.clientY });
                    }}
                    onPointerEnter={() => hover(it ?? null, from)}
                    onPointerLeave={() => hover(null)}
                    style={{ gridArea: `pk${i}` }}
                    className={`inv-tile inv-slot relative grid cursor-pointer place-items-center self-center justify-self-center rounded-md border bg-soot/60 outline-none transition-[border-color,box-shadow,opacity] duration-150 focus-visible:border-frost ${held ? (small(kindOf(held.item)) ? "border-frost/50 shadow-[inset_0_0_0_1px_rgb(233_238_242/0.16)]" : "opacity-40 border-rule") : "border-rule hover:border-frost/30"}`}
                  >
                    <span className="size-[50px]" />
                    {it ? (
                      <Picture
                        src={pic(s.pictures, it)}
                        k={kindOf(it)}
                        box={[50, 50]}
                        settle={settled?.uid === it.uid ? settled.n : 0}
                      />
                    ) : (
                      <Glyph slot="pocket" />
                    )}
                    <span className="pointer-events-none absolute -bottom-0.5 left-1 font-display text-[8px] text-frost-muted/70 uppercase tracking-[0.14em]">
                      Bolso
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* the pack, and what the kit adds up to */}
          <section aria-label="Mochila" className="flex min-w-0 flex-col gap-2.5">
            <div className="flex items-end gap-3">
              <Title en={pack ? pack.name : "Sem mochila"} ru={pack ? pack.ru : "Без рюкзака"} />
              {pack && (
                <>
                  <span className="pb-0.5 font-display text-frost-muted text-xs tabular-nums tracking-[0.12em]">
                    {kit.pack.reduce((n, p) => n + kindOf(p.item).w * kindOf(p.item).h, 0)} / {cols * rows}
                  </span>
                  <button
                    type="button"
                    onClick={sortPack}
                    className="press ml-auto cursor-pointer rounded-sm border border-rule px-2 py-0.5 font-display text-[11px] text-frost-soft uppercase tracking-[0.16em] outline-none hover:border-frost/40 hover:text-frost focus-visible:border-frost"
                  >
                    Arrumar
                  </button>
                </>
              )}
            </div>
            {pack ? (
              // the pack's own cloth, its leather rim sewn round it (RE4's case: the grid is the bag)
              <div className="inv-case" data-pack={kit.worn.back?.kind}>
                <div
                  ref={grid}
                  data-drop="pack"
                  className="inv-grid relative"
                  style={{
                    width: cols * CELL + 2,
                    height: rows * CELL + 2,
                    backgroundSize: `${CELL}px ${CELL}px, ${CELL}px ${CELL}px, auto, auto`,
                  }}
                  onPointerDown={(e) => {
                    if (held) onDown(e, () => dropOnCell(...cellAt(e.clientX, e.clientY)));
                  }}
                  onPointerLeave={() => setCell(null)}
                >
                  {foot && (
                    <i
                      aria-hidden="true"
                      className={`pointer-events-none absolute block rounded-[3px] transition-[left,top] duration-75 ${foot.ok ? "bg-frost/14 ring-1 ring-frost/60" : foot.swap ? "bg-amber/12 ring-1 ring-amber/60" : "bg-health/14 ring-1 ring-health/60"}`}
                      style={{
                        left: foot.x * CELL + 1,
                        top: foot.y * CELL + 1,
                        width: foot.w * CELL,
                        height: foot.h * CELL,
                      }}
                    />
                  )}
                  {kit.pack.map((p) => {
                    const k = kindOf(p.item);
                    const [w, h] = size(p);
                    const from: From = { at: "pack", x: p.x, y: p.y, turned: p.turned };
                    return (
                      <button
                        key={p.item.uid}
                        type="button"
                        aria-label={`${k.name}, ${w} by ${h}`}
                        onPointerDown={(e) => {
                          if (held) return;
                          const r = e.currentTarget.getBoundingClientRect();
                          const gx = Math.min(w - 1, Math.floor((e.clientX - r.left) / CELL)),
                            gy = Math.min(h - 1, Math.floor((e.clientY - r.top) / CELL));
                          onDown(e, () => {}, p.item, from, gx, gy);
                        }}
                        onContextMenu={(e) => {
                          if (held) return;
                          e.preventDefault();
                          e.stopPropagation();
                          setMenu({ item: p.item, from, x: e.clientX, y: e.clientY });
                        }}
                        onPointerEnter={() => hover(p.item, from, slotFor(kit, p.item))}
                        onPointerLeave={() => hover(null)}
                        className={`inv-item group absolute cursor-pointer rounded-[4px] border border-frost/10 bg-[radial-gradient(ellipse_at_40%_30%,rgb(233_238_242/0.07),transparent_70%)] outline-none transition-[left,top,border-color,background-color] duration-200 ease-out hover:border-frost/35 hover:bg-frost/[0.05] focus-visible:border-frost ${held ? "pointer-events-none" : ""}`}
                        style={{
                          left: p.x * CELL + 1,
                          top: p.y * CELL + 1,
                          width: w * CELL,
                          height: h * CELL,
                        }}
                      >
                        <Picture
                          src={pic(s.pictures, p.item)}
                          k={k}
                          box={[w * CELL, h * CELL]}
                          turned={p.turned}
                          settle={settled?.uid === p.item.uid ? settled.n : 0}
                        />
                        {k.warmth ? (
                          <Ticks
                            value={k.warmth}
                            className="absolute right-1 bottom-1 opacity-0 group-hover:opacity-100"
                          />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <p className="m-0 max-w-64 text-frost-muted text-sm">
                Wear a pack to carry more than your pockets hold.
              </p>
            )}
            <Stats kit={kit} kg={kg} max={max} />
            <Condition v={s.vitals} />
          </section>
        </div>

        <footer className="mt-auto flex flex-wrap items-center gap-x-5 gap-y-1.5 border-rule border-t pt-3 font-display text-[11px] text-frost-soft uppercase tracking-[0.14em]">
          {held ? (
            <>
              <Prompt k="Clique">Largar</Prompt>
              <Prompt k="R">Girar</Prompt>
              <Prompt k="↑↓←→">Mover</Prompt>
              <Prompt k="Enter">Colocar</Prompt>
              <Prompt k="Esc">Devolver</Prompt>
            </>
          ) : (
            <>
              <Prompt k="Clique">Pegar</Prompt>
              <Prompt k="Clique duplo">Vestir · tirar</Prompt>
              <Prompt k="Shift+clique">Mover rápido</Prompt>
              <Prompt k="Botão direito">Opções</Prompt>
              <Prompt k="Esc">Voltar</Prompt>
            </>
          )}
          {bad && (
            <span key={bad.n} className="inv-bad ml-auto text-health tracking-[0.12em]">
              {bad.text}
            </span>
          )}
        </footer>
      </div>

      {held && (
        <div
          ref={ghost}
          aria-hidden="true"
          className="inv-held pointer-events-none fixed top-0 left-0 z-20"
          style={{
            width: size(held)[0] * CELL,
            height: size(held)[1] * CELL,
            transform: `translate(${pointer.current.x - (held.gx + 0.5) * CELL}px, ${pointer.current.y - (held.gy + 0.5) * CELL}px)`,
          }}
        >
          <div className="inv-lift size-full rounded-[4px] border border-frost/50 bg-soot/45 shadow-[0_14px_40px_rgb(0_0_0/0.55)]">
            <Picture
              src={pic(s.pictures, held.item)}
              k={kindOf(held.item)}
              box={[size(held)[0] * CELL, size(held)[1] * CELL]}
              turned={held.turned}
            />
          </div>
        </div>
      )}
      {tip && !menu && (
        <Tip
          place={(el) => {
            tipEl.current = el;
            if (el) placeTip(el, pointer.current.x, pointer.current.y);
          }}
          item={tip.item}
          from={tip.from}
          kit={kit}
          pictures={s.pictures}
        />
      )}
      {menu && (
        <Menu
          x={menu.x}
          y={menu.y}
          onClose={() => setMenu(null)}
          actions={actionsFor(kit, menu.item, menu.from, {
            wear: (slot) => wearNow(kit, menu.item, menu.from, slot),
            pack: () => packNow(kit, menu.item, menu.from),
            pocket: () => pocketNow(kit, menu.item),
            use: () => ui.actions.use(menu.item),
            turn: () => {
              if (menu.from.at !== "pack") return;
              const f = menu.from;
              const next = without(kit, menu.item);
              if (fits(next, menu.item, f.x, f.y, !f.turned))
                wear({
                  ...next,
                  pack: [...next.pack, { item: menu.item, x: f.x, y: f.y, turned: !f.turned }],
                });
              else refuseWith("Sem espaço para girar aí");
            },
          })}
        />
      )}
      <p className="sr-only" aria-live="assertive">
        {bad?.text ?? ""}
      </p>
    </section>
  );
}

/** What can be done with a thing, for its menu. */
function actionsFor(
  kit: Loadout,
  it: Item,
  from: From,
  run: {
    wear: (slot: Slot) => void;
    pack: () => void;
    pocket: () => void;
    turn: () => void;
    use: () => void;
  },
) {
  const k = kindOf(it);
  const out: { label: string; hint?: string; run: () => void; off?: string | null }[] = [];
  // what's eaten, drunk or put on a wound comes first
  if (k.food || k.drink || k.heal)
    out.push({ label: k.heal ? "Fazer curativo" : k.food ? "Comer" : "Beber", run: run.use });
  if (from.at === "slot") out.push({ label: "Tirar", hint: "Clique duplo", run: run.pack });
  else {
    if (k.slot === "hand") {
      for (const slot of ["primary", "secondary"] as Slot[]) {
        const there = kit.worn[slot];
        out.push({
          label: `Segurar na mão ${slot === "primary" ? "direita" : "esquerda"}`,
          hint: there ? `no lugar de: ${kindOf(there).name}` : undefined,
          run: () => run.wear(slot),
          off: refuse(kit, it, slot),
        });
      }
    } else if (k.slot) {
      const slot = k.slot as Slot;
      const there = kit.worn[slot];
      out.push({
        label: there ? `Vestir no lugar de: ${kindOf(there).name}` : "Vestir",
        hint: "Clique duplo",
        run: () => run.wear(slot),
        off: refuse(kit, it, slot),
      });
    }
    if (from.at === "pack" && small(k))
      out.push({
        label: "Para um bolso",
        run: run.pocket,
        off: kit.pockets.includes(null) ? null : "Os bolsos estão cheios",
      });
    if (from.at === "pocket")
      out.push({ label: "Para a mochila", run: run.pack, off: gridOf(kit)[0] ? null : "Sem mochila" });
    if (from.at === "pack" && k.w !== k.h) out.push({ label: "Girar", hint: "R", run: run.turn });
  }
  return out;
}

/** The menu a right click opens on a thing: at the pointer, arrows and Enter, Esc or a click away shuts it. */
function Menu({
  x,
  y,
  actions,
  onClose,
}: {
  x: number;
  y: number;
  actions: ReturnType<typeof actionsFor>;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus();
    const away = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    addEventListener("pointerdown", away, true);
    return () => removeEventListener("pointerdown", away, true);
  }, [onClose]);
  const left = Math.min(x, innerWidth - 248),
    top = Math.min(y, innerHeight - 40 - actions.length * 36);
  return (
    <div
      ref={ref}
      role="menu"
      tabIndex={-1}
      className="inv-menu fixed z-30 flex w-60 flex-col rounded-md border border-rule bg-soot/92 p-1 shadow-[0_12px_40px_rgb(0_0_0/0.6)] backdrop-blur-md"
      style={{ left, top }}
      onKeyDown={(e) => {
        if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
        e.preventDefault();
        const items = [...(ref.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? [])];
        const i = items.indexOf(document.activeElement as HTMLButtonElement);
        items[(i + (e.key === "ArrowDown" ? 1 : items.length - 1)) % items.length]?.focus();
      }}
    >
      {actions.length ? (
        actions.map((a) => (
          <button
            key={a.label}
            type="button"
            role="menuitem"
            disabled={!!a.off}
            title={a.off ?? undefined}
            onClick={() => {
              a.run();
              onClose();
            }}
            className="flex cursor-pointer items-baseline gap-3 rounded-sm px-2.5 py-1.5 text-left font-display text-frost text-sm uppercase tracking-[0.1em] outline-none hover:bg-frost/10 focus-visible:bg-frost/10 disabled:cursor-default disabled:text-frost-muted/60 disabled:hover:bg-transparent"
          >
            <span className="flex-1">{a.label}</span>
            {a.off ? (
              <span className="text-[10px] normal-case tracking-normal">{a.off}</span>
            ) : a.hint ? (
              <span className="text-[10px] text-frost-muted normal-case tracking-normal">{a.hint}</span>
            ) : null}
          </button>
        ))
      ) : (
        <span className="px-2.5 py-1.5 text-frost-muted text-sm">Nada a fazer com isso ainda</span>
      )}
    </div>
  );
}

/** Keeps the tooltip by the pointer, flipped away from the edges. */
function placeTip(el: HTMLElement, x: number, y: number) {
  const w = el.offsetWidth,
    h = el.offsetHeight;
  const left = x + 20 + w > innerWidth - 12 ? x - 20 - w : x + 20;
  const top = Math.min(innerHeight - h - 12, Math.max(12, y + 14));
  el.style.transform = `translate(${left}px, ${top}px)`;
}

/** A thing's card by the pointer: its picture and names, what it's for, what it adds, and how that
 * compares with what's worn in its place. */
function Tip({
  place,
  item,
  from,
  kit,
  pictures,
}: {
  place: (el: HTMLDivElement | null) => void;
  item: Item;
  from: From;
  kit: Loadout;
  pictures: Record<string, string>;
}) {
  const k = kindOf(item);
  const slot = slotFor(kit, item);
  const worn = from.at !== "slot" && slot ? kit.worn[slot] : undefined;
  const w = worn && kindOf(worn);
  const rows: [string, number, number | undefined, (v: number) => string, boolean][] = [];
  if (k.warmth || w?.warmth)
    rows.push(["Calor", k.warmth ?? 0, w?.warmth, (v) => `${Math.round(v * 100)}`, true]);
  if (k.wind || w?.wind)
    rows.push(["Corta-vento", k.wind ?? 0, w?.wind, (v) => `${Math.round(v * 100)}`, true]);
  if (k.carry) rows.push(["Carrega mais", k.carry, w?.carry, (v) => `${v} kg`, true]);
  rows.push(["Peso", k.kg ?? 0, w?.kg, (v) => `${v.toFixed(v < 1 ? 2 : 1)} kg`, false]);
  return (
    <div
      ref={place}
      role="tooltip"
      className="inv-tip pointer-events-none fixed top-0 left-0 z-30 flex w-[300px] flex-col gap-2.5 rounded-md border border-rule bg-soot/90 p-3 shadow-[0_16px_44px_rgb(0_0_0/0.6)] backdrop-blur-md"
    >
      <div className="flex gap-3">
        <div className="relative size-[64px] shrink-0 rounded-sm border border-rule bg-frost/[0.03]">
          <Picture src={pic(pictures, item)} k={k} box={[64, 64]} />
        </div>
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="m-0 font-display font-semibold text-base text-frost uppercase leading-tight tracking-[0.08em]">
            {k.name}
          </p>
          <p
            className="m-0 font-display text-frost-soft/70 text-[11px] uppercase tracking-[0.18em]"
            lang="ru"
          >
            {k.ru}
          </p>
          <p className="m-0 font-display text-[10px] text-frost-muted uppercase tracking-[0.16em]">
            {k.slot ? (k.slot === "hand" ? "Qualquer mão" : slotName(k.slot as Slot)) : "Bolso"} · {k.w}×{k.h}
            {k.grid ? ` · holds ${k.grid[0]}×${k.grid[1]}` : ""}
          </p>
        </div>
      </div>
      <p className="m-0 text-frost-soft text-[13px] leading-snug text-pretty">{k.about}</p>
      <dl className="m-0 grid grid-cols-[1fr_auto_auto] items-center gap-x-3 gap-y-1 border-rule border-t pt-2">
        {rows.map(([label, v, was, fmt, more]) => {
          const d = was === undefined ? null : v - was;
          const good = d !== null && (more ? d > 0 : d < 0);
          return (
            <div key={label} className="contents">
              <dt className="font-display text-[11px] text-frost-muted uppercase tracking-[0.14em]">
                {label}
              </dt>
              <dd className="m-0 text-right font-display text-frost text-xs tabular-nums">{fmt(v)}</dd>
              <dd
                className={`m-0 min-w-12 text-right font-display text-[11px] tabular-nums ${d === null || Math.abs(d) < 1e-6 ? "text-frost-muted/0" : good ? "text-rad" : "text-health"}`}
              >
                {d === null || Math.abs(d) < 1e-6 ? "·" : `${d > 0 ? "▲" : "▼"} ${fmt(Math.abs(d))}`}
              </dd>
            </div>
          );
        })}
      </dl>
      {w && (
        <p className="m-0 font-display text-[10px] text-frost-muted uppercase tracking-[0.14em]">
          Against the {w.name.toLowerCase()} you wear
        </p>
      )}
    </div>
  );
}

/**
 * A hairline from a slot to what it dresses on you, with a ring where it lands. It fades in and out,
 * and going from one slot to another it glides across (both ends eased), following you as the
 * camera moves.
 */
function Lead({ slot }: { slot: Slot | null }) {
  const svg = useRef<SVGSVGElement>(null),
    path = useRef<SVGPathElement>(null),
    dot = useRef<SVGCircleElement>(null),
    ring = useRef<SVGCircleElement>(null);
  const want = useRef(slot);
  want.current = slot;
  useEffect(() => {
    let id = 0,
      last = performance.now(),
      shown: Slot | null = null,
      alpha = 0;
    // where each end is drawn now (x, y of the slot's side, x, y on the body)
    const at = [0, 0, 0, 0];
    const loop = () => {
      const t = performance.now(),
        dt = Math.min(0.1, (t - last) / 1000);
      last = t;
      const target = want.current;
      // (fading out, it stays where it was)
      if (target) shown = target;
      alpha += ((target ? 1 : 0) - alpha) * (1 - Math.exp(-dt * 7));
      const tile = shown && document.querySelector(`[data-slot-tile="${shown}"]`)?.getBoundingClientRect();
      if (shown && tile && path.current && dot.current && ring.current && svg.current) {
        // (from the slot's right side out to the body, which stands to the right of the kit)
        const [ax, ay] = ui.live.anchors[shown];
        const sx = tile.right + 4,
          sy = tile.top + tile.height / 2;
        const goal = [sx, sy, Math.max(ax, sx + 30), ay];
        // (appearing from nothing, it starts in place; otherwise it glides)
        const k = alpha < 0.02 ? 1 : 1 - Math.exp(-dt * 9);
        for (let i = 0; i < 4; i++) at[i] += (goal[i] - at[i]) * k;
        path.current.setAttribute("d", `M ${at[0]} ${at[1]} H ${at[0] + 18} L ${at[2]} ${at[3]}`);
        for (const c of [dot.current, ring.current]) {
          c.setAttribute("cx", String(at[2]));
          c.setAttribute("cy", String(at[3]));
        }
        svg.current.style.opacity = String(alpha);
      }
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <svg ref={svg} aria-hidden="true" className="pointer-events-none fixed inset-0 z-10 size-full opacity-0">
      <path ref={path} fill="none" stroke="rgb(233 238 242 / 0.55)" strokeWidth="1" />
      <circle ref={dot} r="2.5" fill="rgb(233 238 242 / 0.9)" />
      <circle ref={ring} r="7" fill="none" stroke="rgb(233 238 242 / 0.45)" className="inv-ring" />
    </svg>
  );
}

function Title({ en, ru, big }: { en: string; ru: string; big?: boolean }) {
  return (
    <div className="flex flex-col gap-0.5">
      <h2
        className={`m-0 font-display uppercase leading-none ${big ? "font-semibold text-2xl text-frost tracking-[0.14em]" : "font-normal text-frost-soft text-xs tracking-[0.22em]"}`}
      >
        {en}
      </h2>
      <span
        className={`font-display uppercase ${big ? "text-frost-soft/70 text-xs tracking-[0.24em]" : "text-[9px] text-frost-muted/70 tracking-[0.2em]"}`}
        lang="ru"
      >
        {ru}
      </span>
    </div>
  );
}

function Prompt({ k, children }: { k: string; children: ReactNode }) {
  return (
    <span className="flex items-center gap-1.5">
      <Plate k={k} />
      {children}
    </span>
  );
}

/** Segments in a bar, Misery's meters: `value` of `of` lit, in `tone`. */
function Meter({
  label,
  ru,
  value,
  text,
  tone,
  over,
  hover,
}: {
  label: string;
  ru: string;
  value: number;
  text: string;
  tone: string;
  over?: boolean;
  /** the number only while the pointer's on the row */
  hover?: boolean;
}) {
  return (
    <div
      className="group grid grid-cols-[96px_1fr_auto] items-center gap-3"
      title={hover ? `${label}: ${text}` : undefined}
    >
      <span className="flex flex-col">
        <span className="font-display text-[11px] text-frost-soft uppercase tracking-[0.16em]">{label}</span>
        <span className="font-display text-[8px] text-frost-muted/70 uppercase tracking-[0.2em]" lang="ru">
          {ru}
        </span>
      </span>
      <span className="inv-meter relative block h-2.5 overflow-hidden">
        <i className="absolute inset-0 block bg-frost/[0.09]" />
        <i
          className={`absolute inset-y-0 left-0 block w-full origin-left transition-transform duration-500 ease-out ${tone} ${over ? "inv-over" : ""}`}
          style={{ transform: `scaleX(${Math.min(1, value)})` }}
        />
      </span>
      <span
        className={`min-w-20 text-right font-display text-xs tabular-nums transition-opacity ${over ? "text-health" : "text-frost"} ${hover ? "opacity-0 group-hover:opacity-100" : ""}`}
      >
        {text}
      </span>
    </div>
  );
}

/** How the body is: the HUD's meters, all of them, each number shown with the pointer on its row. */
function Condition({ v }: { v: Vitals }) {
  const rows: [keyof Vitals, string, string, string][] = [
    ["health", "Vida", "Здоровье", "bg-health"],
    ["stamina", "Fôlego", "Дыхание", "bg-stamina"],
    ["warmth", "Calor do corpo", "Тепло тела", "bg-warmth"],
    ["food", "Comida", "Еда", "bg-food"],
    ["water", "Água", "Вода", "bg-water"],
    ["rad", "Radiação", "Радиация", "bg-rad"],
  ];
  return (
    <section aria-label="Como você está" className="mt-1 flex flex-col gap-2 border-rule border-t pt-3">
      <p className="m-0 flex items-baseline gap-2 font-display text-[11px] text-frost uppercase tracking-[0.16em]">
        Como você está
        <span className="text-[8px] text-frost-muted/70 tracking-[0.2em]" lang="ru">
          Состояние
        </span>
      </p>
      {rows.map(([key, label, ru, tone]) => (
        <Meter
          key={key}
          label={label}
          ru={ru}
          value={v[key]}
          text={`${Math.round(v[key] * 100)}%`}
          tone={tone}
          over={key === "rad" ? v[key] > 0.7 : v[key] < 0.2}
          hover
        />
      ))}
    </section>
  );
}

function Stats({ kit, kg, max }: { kit: Loadout; kg: number; max: number }) {
  const warm = wrapped(kit),
    wind = windproof(kit);
  return (
    <section
      aria-label="O que o equipamento soma"
      className="mt-1 flex flex-col gap-2 border-rule border-t pt-3"
    >
      <Meter label="Calor" ru="Тепло" value={warm} text={`${Math.round(warm * 100)}%`} tone="bg-warmth" />
      <Meter
        label="Corta-vento"
        ru="Ветер"
        value={wind}
        text={`${Math.round(wind * 100)}%`}
        tone="bg-frost-soft"
      />
      <Meter
        label="Carga"
        ru="Груз"
        value={kg / max}
        text={`${kg.toFixed(1)} / ${max} kg`}
        tone={kg > max ? "bg-health" : "bg-stamina"}
        over={kg > max}
      />
      {kg > max && (
        <p className="m-0 font-display text-[10px] text-health uppercase tracking-[0.14em]">
          Carga demais: correr cansa rápido
        </p>
      )}
    </section>
  );
}

const TICKS = ["a", "b", "c", "d", "e"];
/** Five ticks under a worn piece: how warm it keeps you. */
function Ticks({ value, className = "" }: { value: number; className?: string }) {
  const n = Math.max(1, Math.round(value / 0.08));
  return (
    <span aria-hidden="true" className={`flex gap-[2px] transition-opacity ${className}`}>
      {TICKS.map((t, i) => (
        <i
          key={t}
          className={`block h-[3px] w-[7px] rounded-[1px] ${i < n ? "bg-warmth/85" : "bg-frost/12"}`}
        />
      ))}
    </span>
  );
}

function SlotTile(p: {
  i: number;
  slot: Slot;
  area: string;
  tall?: boolean;
  item?: Item;
  pictures: Record<string, string>;
  hot: boolean;
  dim: boolean;
  flash: number;
  onDown: (e: ReactPointerEvent) => void;
  onMenu: (e: ReactMouseEvent) => void;
  onHover: (on: boolean) => void;
}) {
  const k = p.item && kindOf(p.item);
  return (
    <button
      type="button"
      data-drop="slot"
      data-slot-tile={p.slot}
      aria-label={k ? `${slotName(p.slot)}: ${k.name}` : `${slotName(p.slot)}, empty`}
      onPointerDown={p.onDown}
      onContextMenu={p.onMenu}
      onPointerEnter={() => p.onHover(true)}
      onPointerLeave={() => p.onHover(false)}
      onFocus={() => p.onHover(true)}
      onBlur={() => p.onHover(false)}
      style={{ gridArea: p.area, animationDelay: `${p.i * 24}ms` }}
      className={`inv-tile inv-slot group relative cursor-pointer overflow-hidden rounded-md border bg-soot/60 outline-none transition-[border-color,box-shadow,background-color,opacity] duration-150 focus-visible:border-frost ${p.hot ? "border-frost/60 bg-frost/[0.05] shadow-[inset_0_0_0_1px_rgb(233_238_242/0.22),0_0_18px_rgb(233_238_242/0.1)]" : p.dim ? "border-rule opacity-35" : "border-rule hover:border-frost/35 hover:bg-frost/[0.04]"}`}
    >
      <span className="pointer-events-none absolute top-1 left-1.5 z-[1] font-display text-[8px] text-frost-muted/80 uppercase tracking-[0.16em] transition-colors group-hover:text-frost-soft">
        {slotName(p.slot)}
      </span>
      {p.item && k ? (
        <Picture
          src={pic(p.pictures, p.item)}
          k={k}
          box={[p.tall ? 112 : 74, p.tall ? 136 : 64]}
          settle={p.flash}
        />
      ) : (
        <Glyph slot={p.slot} />
      )}
      {k?.warmth ? <Ticks value={k.warmth} className="absolute bottom-1 left-1/2 -translate-x-1/2" /> : null}
      {p.flash > 0 && (
        <i
          key={p.flash}
          aria-hidden="true"
          className="inv-flash pointer-events-none absolute inset-0 rounded-md"
        />
      )}
    </button>
  );
}

/** What an empty slot holds, in outline (the shape of what goes there). */
function Glyph({ slot }: { slot: Slot | "pocket" }) {
  const paths: Record<Slot | "pocket", ReactNode> = {
    head: (
      <>
        <path d="M8 17c0-6 3.6-10 8-10s8 4 8 10" />
        <path d="M6.5 17h19v3h-19z" />
        <path d="M8 20v5.5l3 1.5v-7M24 20v5.5l-3 1.5v-7" />
      </>
    ),
    face: (
      <>
        <path d="M10 9.5c3-2.4 9-2.4 12 0 1.8 3 1.8 9 0 11.6-1.5 2-3.5 3-6 3s-4.5-1-6-3c-1.8-2.6-1.8-8.6 0-11.6z" />
        <circle cx="13" cy="14" r="2.2" />
        <circle cx="19" cy="14" r="2.2" />
        <path d="M14 24h4v4.5h-4z" />
      </>
    ),
    eyes: (
      <>
        <circle cx="11" cy="16" r="4" />
        <circle cx="21" cy="16" r="4" />
        <path d="M15 16h2M7 16H3.5M25 16h3.5" />
      </>
    ),
    coat: <path d="M12 5.5 6.5 8.5 4 19l3.2 1 2-6.4V27h13.6V13.6l2 6.4 3.2-1-2.5-10.5L20 5.5 16 9z" />,
    hands: (
      <path d="M11 26.5V15c0-2.2 1.2-3.6 3-3.6V8.5c0-1.2.9-2 2-2s2 .8 2 2v6l2.2-3c.8-1 2-1.1 2.8-.3.7.7.6 1.8-.1 2.7L19.5 20v6.5z" />
    ),
    legs: <path d="M10 5h12l2 23h-5.2L16 13.5 13.2 28H8z" />,
    feet: <path d="M12 4.5h7.5V18l5.5 2.8c1.8 1 2.5 2.6 2.5 4.7H9.5V19z" />,
    back: (
      <>
        <path d="M11 10c0-2.8 2.2-4.8 5-4.8s5 2 5 4.8" />
        <path d="M8 11.5h16v16H8z" />
        <path d="M11 18.5h10v5H11z" />
      </>
    ),
    slung: <path d="M5 27.5 24 8.5M22 5.5l4.5 4.5M7.5 22l3 3M11.5 18.5l-3.5 5.5" />,
    primary: (
      <>
        <path d="M12.5 7.5a3.5 3.5 0 0 1 7 0" />
        <path d="M11 10.5h10M12 10.5l-1 3v10l1 2h8l1-2v-10l-1-3M10 27.5h12M13 15h6" />
      </>
    ),
    secondary: (
      <>
        <path d="M12.5 7.5a3.5 3.5 0 0 1 7 0" />
        <path d="M11 10.5h10M12 10.5l-1 3v10l1 2h8l1-2v-10l-1-3M10 27.5h12M13 15h6" />
      </>
    ),
    pocket: <path d="M9 9h14v14H9z" strokeDasharray="2.5 2.5" />,
  };
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 32 32"
      className="pointer-events-none absolute top-1/2 left-1/2 size-[34px] -translate-x-1/2 -translate-y-1/2 text-frost/22"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.25"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[slot]}
    </svg>
  );
}

/** A thing's picture, fitted to `box`, turned a quarter if it lies turned. */
function Picture({
  src,
  k,
  box,
  turned = false,
  settle = 0,
}: {
  src?: string;
  k: Kind;
  box: [number, number];
  turned?: boolean;
  settle?: number;
}) {
  // the small things have their own rendered pictures (ui/items.tsx); the worn gear its portrait
  src = itemSrc(k.id) ?? src;
  // the picture is drawn at the thing's own w:h; fit it inside the box (turned: inside the box on its side)
  const [bw, bh] = turned ? [box[1], box[0]] : box;
  const s = Math.min(bw / k.w, bh / k.h) * 0.9;
  const w = k.w * s,
    h = k.h * s;
  return (
    <span key={settle} className={`pointer-events-none absolute inset-0 ${settle ? "inv-settle" : ""}`}>
      {src ? (
        <img
          src={src}
          alt=""
          draggable={false}
          className="absolute top-1/2 left-1/2 max-w-none drop-shadow-[0_4px_10px_rgb(0_0_0/0.6)]"
          style={{ width: w, height: h, transform: `translate(-50%, -50%)${turned ? " rotate(90deg)" : ""}` }}
        />
      ) : (
        <span className="inv-loading absolute inset-2 rounded-sm" />
      )}
    </span>
  );
}
