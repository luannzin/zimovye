// The HUD's pieces round the edges (DESIGN.md, HUD), after GTA VI's: what the keys do now on the right
// with who or what it's about under it; a conversation's options to scroll through; the tooltip over
// a thing to pick up; what's in your hand and your roubles top right; what you just picked up coming
// in on the right; a tip on the left the first time something can be done; the item wheel on a held
// R. Nothing over the world is framed: text, our glyphs and the things' pictures with a shadow under
// them. They read the store (store.ts) and never touch the world.
import { Fragment, type ReactNode, useEffect, useRef, useState } from "react";
import { carried, type Item, KIND, type Kind } from "../gear";
import { Glyph, Plate } from "./glyphs";
import { itemSrc, Item as Picture } from "./items";
import { sound } from "./sound";
import { ui, useUI } from "./store";

/** Text over the world without a panel: a soft dark shadow under it. */
export const shadow = "[text-shadow:0_1px_2px_rgb(0_0_0/0.9),0_1px_8px_rgb(0_0_0/0.6)]";
/** A picture over the world: the same shadow under it. */
const lifted = "drop-shadow-[0_2px_5px_rgb(0_0_0/0.65)]";

/** A thing as the HUD shows it: money as its glyph, like the meters'; anything else as its picture. */
function Pic({ kind, size }: { kind: string; size: number }) {
  if (kind === "rubles")
    return (
      <span className="text-[#8fd18a]">
        <Glyph name="rubles" size={Math.round(size * 0.62)} />
      </span>
    );
  return <Picture kind={kind} size={size} />;
}

/** Re-renders every `ms`, for views of `ui.live` that don't need the display's full rate. */
export function useTick(ms: number) {
  const [, set] = useState(0);
  useEffect(() => {
    const id = setInterval(() => set((n) => n + 1), ms);
    return () => clearInterval(id);
  }, [ms]);
}

/** Runs `f` every animation frame while mounted. */
export function useFrame(f: () => void) {
  const ref = useRef(f);
  ref.current = f;
  useEffect(() => {
    let id = 0;
    const loop = () => {
      ref.current();
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, []);
}

/**
 * Keeps the last value the 180 ms of its exit after it goes, and says it's leaving, so a piece of
 * the HUD can blur out (`.hud-in.is-out`) instead of vanishing.
 */
export function useLinger<T>(v: T | null): [T | null, boolean] {
  const [last, setLast] = useState(v);
  useEffect(() => {
    if (v !== null) {
      setLast(v);
      return;
    }
    const t = setTimeout(() => setLast(null), 180);
    return () => clearTimeout(t);
  }, [v]);
  return [v ?? last, v === null && last !== null];
}

/** The villagers' voices: their names on the subtitles and the right-hand list, each its own colour. */
export const VOICES: Record<string, string> = { nina: "#ffb347", pyotr: "#7fd1b9", vera: "#c4a7ff" };

/** Things found that aren't kit (world: loot.ts): their names; kit is named by gear.ts. */
const FOUND: Record<string, { name: string; ru: string }> = {
  rubles: { name: "Rublos", ru: "Рубли" },
  cartridges: { name: "Cartuchos", ru: "Патроны" },
  letter: { name: "Carta", ru: "Письмо" },
  photo: { name: "Fotografia", ru: "Фотография" },
};
export function found(kind: string) {
  const f = FOUND[kind],
    k = KIND.get(kind);
  return { name: f?.name ?? k?.name ?? kind, ru: f?.ru ?? k?.ru ?? "" };
}

/** Text with its keys drawn as keys: `[E]` becomes the E key. */
export function Keys({ text }: { text: string }) {
  return text.split(/(\[[^\]]+\])/).map((p, i) =>
    p.startsWith("[") ? (
      // biome-ignore lint/suspicious/noArrayIndexKey: the parts of one fixed sentence
      <Plate key={i} k={p.slice(1, -1)} />
    ) : (
      // biome-ignore lint/suspicious/noArrayIndexKey: the parts of one fixed sentence
      <Fragment key={i}>{p}</Fragment>
    ),
  );
}

/** What the keys do now, bottom right, and who or what it's about under a rule (GTA VI's). */
export function Actions() {
  const [a, out] = useLinger(useUI().actions);
  if (!a) return null;
  const color = a.voice ? VOICES[a.voice] : undefined;
  return (
    <section
      aria-label="O que dá para fazer"
      className={`hud-in absolute right-7 bottom-7 flex flex-col items-end gap-2.5 font-display uppercase ${shadow} ${out ? "is-out" : ""}`}
    >
      {a.list.map((x) => (
        <p
          key={x.label}
          className={`m-0 flex items-center gap-3 font-semibold text-[15px] text-frost tracking-[0.06em] ${x.off ? "opacity-45" : ""}`}
        >
          {x.label}
          {!x.off && <Plate k={x.key} hold={x.hold} />}
        </p>
      ))}
      <i className="my-0.5 block h-px w-48 bg-[linear-gradient(90deg,transparent,rgb(233_238_242/0.4))]" />
      <p
        className="m-0 flex items-center gap-2.5 font-semibold text-sm text-frost tracking-[0.1em]"
        style={{ color }}
      >
        {a.name}
        <i className="block size-[7px] rotate-45" style={{ background: color ?? "var(--color-frost)" }} />
      </p>
    </section>
  );
}

/**
 * A conversation, beside the one talked to: out past their right shoulder (their left when the right
 * has no room), gliding after them as the camera moves (placed each frame from `live.talk`). Their
 * name, then the questions in one column with the bullets and the chosen one's key; a question
 * already asked is dimmed with a tick, and can be asked again.
 */
export function Talk() {
  const [talk, out] = useLinger(useUI().talk);
  const el = useRef<HTMLElement>(null);
  const at = useRef({ x: 0, y: 0, t: 0, right: true });
  useFrame(() => {
    const e = el.current,
      t = ui.live.talk;
    // (gone: it blurs out where it last stood)
    if (!e || !t.on) return;
    const p = at.current,
      now = performance.now(),
      w = e.offsetWidth;
    // the right shoulder while there's room, with some give so it doesn't flicker at the edge
    p.right = t.x + w + (p.right ? 24 : 72) < innerWidth;
    const tx = p.right ? t.x : t.lx - w,
      ty = t.y - e.offsetHeight * 0.3;
    // a spring: snapped on the first frame, then easing after the shoulder
    const k = p.t ? 1 - Math.exp(-((now - p.t) / 1000) * 12) : 1;
    p.x += (tx - p.x) * k;
    p.y += (ty - p.y) * k;
    p.t = now;
    e.style.transform = `translate(${p.x}px, ${p.y}px)`;
  });
  if (!talk) return null;
  return (
    <section
      ref={el}
      aria-label={`Conversando com ${talk.name}`}
      className={`hud-talk hud-in absolute top-0 left-0 flex max-w-[360px] flex-col gap-2 font-display uppercase ${shadow} ${out ? "is-out" : ""}`}
    >
      <span className="font-semibold text-[13px] tracking-[0.14em]" style={{ color: VOICES[talk.who] }}>
        {talk.name}
      </span>
      <ol className="m-0 grid list-none grid-cols-[26px_1fr] items-center gap-x-2.5 gap-y-2.5 p-0 text-[16px] tracking-[0.05em]">
        {talk.options.map((o, i) => {
          const on = i === talk.sel,
            done = talk.asked[i];
          return (
            <li key={o} aria-current={on} className="contents">
              {on ? (
                <Plate k="E" />
              ) : done ? (
                <svg viewBox="0 0 12 12" className="mx-auto size-3 text-frost/45" aria-hidden="true">
                  <path d="M2 6.5 5 9.5 10.5 3" fill="none" stroke="currentColor" strokeWidth="1.6" />
                </svg>
              ) : (
                <i className="mx-auto block size-[7px] rotate-45 border border-frost/70" />
              )}
              <span
                className={`transition-[color,translate] duration-150 ease-out ${on ? "translate-x-1 font-semibold text-frost" : done ? "text-frost/45" : "text-frost-soft"}`}
              >
                {o}
                {done && <span className="sr-only"> (já perguntado)</span>}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** Over a thing lying in reach: its key, its picture, its name (placed each frame from `live.tip`). */
export function Tip() {
  const [tip, out] = useLinger(useUI().tip);
  const el = useRef<HTMLDivElement>(null);
  useFrame(() => {
    const t = ui.live.tip;
    // (gone: it blurs out where it last stood)
    if (!el.current || !ui.get().tip) return;
    el.current.style.transform = `translate(${t.x}px, ${t.y}px)`;
    el.current.style.opacity = t.on ? "1" : "0";
  });
  if (!tip) return null;
  return (
    <div ref={el} className="absolute top-0 left-0 transition-opacity duration-150" aria-live="polite">
      {/* (centred over the thing by its own wrapper: the entrance moves `translate` on the line) */}
      <div className="-translate-x-1/2 -translate-y-full">
        <p
          className={`hud-in m-0 flex items-center gap-2.5 whitespace-nowrap font-display font-semibold text-[15px] text-frost uppercase tracking-[0.06em] ${shadow} ${out ? "is-out" : ""}`}
        >
          <Plate k="E" />
          <span className={lifted}>
            <Pic kind={tip} size={30} />
          </span>
          {found(tip).name}
        </p>
      </div>
    </div>
  );
}

/** Top right: what's in your hand (and how it is), and your roubles. */
export function Gear() {
  const { money, pictures, kit, hand: now } = useUI();
  const [hand, handOut] = useLinger(now);
  const it = kit && hand ? carried(kit).find((x) => x.kind === hand.kind) : null;
  const pic = it ? (itemSrc(it.kind) ?? pictures[`${it.kind}.${it.tone}`]) : null;
  // the roubles speak up only when they change, counting up to the new sum, then go quiet
  const shown = useCountUp(money);
  const [recent, setRecent] = useState(false);
  const first = useRef(true);
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-runs when the sum changes
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    setRecent(true);
    const t = setTimeout(() => setRecent(false), 4000);
    return () => clearTimeout(t);
  }, [money]);
  // one right edge, the text right-aligned against a column the pictures centre in
  const row = `col-span-2 grid grid-cols-subgrid items-center font-display font-semibold text-frost tabular-nums ${shadow}`;
  return (
    <div className="grid grid-cols-[auto_48px] justify-items-end gap-x-3 gap-y-1">
      {hand && (
        <div className={`${row} hud-in ${handOut ? "is-out" : ""}`}>
          <span className="flex flex-col items-end leading-tight">
            <span className="text-[15px] uppercase tracking-[0.06em]">{found(hand.kind).name}</span>
            {hand.kind === "hand_lantern" && (
              <span
                className={`font-normal text-[11px] uppercase tracking-[0.22em] ${hand.lit ? "text-amber" : "text-frost-muted"}`}
              >
                {hand.lit ? "Aceso" : "Apagado"}
              </span>
            )}
          </span>
          <span className={`grid size-12 place-items-center justify-self-center ${lifted}`}>
            {pic ? (
              <img src={pic} alt="" className="max-h-12 max-w-12" />
            ) : (
              <Picture kind={hand.kind} size={44} />
            )}
          </span>
        </div>
      )}
      <p
        className={`${row} hud-in m-0 text-xl ${recent ? "" : "is-out"}`}
        aria-live="polite"
        aria-hidden={!recent}
      >
        {shown.toLocaleString("ru-RU")} ₽
        <span className={`justify-self-center ${lifted}`}>
          <Pic kind="rubles" size={34} />
        </span>
      </p>
    </div>
  );
}

/** A number that runs up (or down) to `to` over 0.7 s, easing out, rather than jumping. */
function useCountUp(to: number) {
  const [now, setNow] = useState(to);
  const from = useRef(to);
  useEffect(() => {
    const start = performance.now(),
      a = from.current;
    let id = 0;
    const step = () => {
      const t = Math.min(1, (performance.now() - start) / 700);
      const v = Math.round(a + (to - a) * (1 - (1 - t) ** 3));
      from.current = v;
      setNow(v);
      if (t < 1) id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [to]);
  return now;
}

/** What was just picked up, coming in out of a blur on the right, a little above the middle. */
export function Pickups() {
  const { pickups } = useUI();
  return (
    <ul
      className="absolute top-[30%] right-7 m-0 flex list-none flex-col items-end gap-1 p-0"
      aria-live="polite"
    >
      {pickups.map((p) => (
        <li
          key={p.id}
          className={`hud-in flex items-center gap-2.5 font-display font-semibold text-[15px] text-frost uppercase tracking-[0.06em] ${shadow} ${p.out ? "is-out" : ""}`}
        >
          {p.kind === "rubles" ? `+ ${p.n} ₽` : `+ ${p.n > 1 ? `${p.n} ` : ""}${found(p.kind).name}`}
          <span className={lifted}>
            <Pic kind={p.kind} size={32} />
          </span>
        </li>
      ))}
    </ul>
  );
}

/** A tip on the left, the first time something can be done: how, with its keys (GTA VI's help box). */
export function Hint() {
  const [hint, out] = useLinger(useUI().hint);
  if (!hint) return null;
  return (
    <p
      key={hint.id}
      role="status"
      className={`hud-in tip-box absolute top-[40%] left-7 m-0 max-w-[380px] px-5 py-4 text-[16px] text-frost leading-[1.65] ${out ? "is-out" : ""}`}
    >
      <Keys text={hint.text} />
    </p>
  );
}

// --- the item wheel (the belt replaces it: docs/PLAN.md, the interface pass) -------------------------

type Slot = { key: string; item: Item | null; k: Kind | null; count: number };
const PLACES = 8;
/** what a thing does, as bars 0..1 on the wheel's card */
function traits(k: Kind | null): [string, number][] {
  if (!k) return [];
  if (k.id === "hand_lantern")
    return [
      ["Luz", 0.8],
      ["Calor", 0.35],
      ["Peso", Math.min(1, (k.kg ?? 0) / 4)],
    ];
  const out: [string, number][] = [];
  if (k.food) out.push(["Comida", k.food]);
  if (k.drink) out.push(["Água", k.drink]);
  if (k.heal) out.push(["Cura", k.heal]);
  out.push(["Peso", Math.min(1, (k.kg ?? 0) / 4)]);
  return out;
}

/**
 * The item wheel, while R is held (GTA VI's weapon wheel): two sides, what goes in the hand and what
 * can be eaten, drunk or used, round a ring; the mouse leans toward one, letting go of R takes it.
 * A card on the right says what the chosen thing does.
 */
export function Wheel() {
  const { kit } = useUI();
  const [side, setSide] = useState(0);
  const [sel, setSel] = useState(0);
  const lean = useRef({ x: 0, y: 0 });
  const all = kit ? carried(kit) : [];
  const hand: Slot[] = [
    { key: "empty", item: null, k: null, count: 0 },
    ...all
      .filter((it) => KIND.get(it.kind)?.slot === "hand")
      .map((it) => ({ key: `${it.uid}`, item: it, k: KIND.get(it.kind) ?? null, count: 1 })),
  ];
  const kinds = new Map<string, Slot>();
  for (const it of all) {
    const k = KIND.get(it.kind);
    if (!k || !(k.food || k.drink || k.heal)) continue;
    const s = kinds.get(it.kind);
    if (s) s.count++;
    else kinds.set(it.kind, { key: it.kind, item: it, k, count: 1 });
  }
  const slots = (side === 0 ? hand : [...kinds.values()]).slice(0, PLACES);
  const chosen = slots[sel] ?? null;
  // the latest, for the listeners below
  const now = useRef({ slots, sel, side });
  now.current = { slots, sel, side };

  useEffect(() => {
    const move = (e: MouseEvent) => {
      const v = lean.current;
      v.x += e.movementX;
      v.y += e.movementY;
      const l = Math.hypot(v.x, v.y);
      if (l > 70) {
        v.x *= 70 / l;
        v.y *= 70 / l;
      }
      if (l < 20) return;
      const n = now.current.slots.length;
      const i =
        Math.round(((Math.atan2(v.x, -v.y) + Math.PI * 2) % (Math.PI * 2)) / ((Math.PI * 2) / PLACES)) %
        PLACES;
      if (i < n && i !== now.current.sel) {
        setSel(i);
        sound.hover();
      }
    };
    const key = (e: KeyboardEvent) => {
      if (e.code === "KeyQ" || e.code === "KeyE") {
        setSide((s) => 1 - s);
        setSel(0);
        lean.current = { x: 0, y: 0 };
        sound.turn();
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code !== "KeyR") return;
      const { slots, sel, side } = now.current;
      const s = slots[sel];
      if (s && side === 0) ui.actions.hold(s.item);
      else if (s?.item) ui.actions.use(s.item);
      ui.set({ wheel: false });
    };
    addEventListener("mousemove", move);
    addEventListener("keydown", key);
    addEventListener("keyup", up);
    sound.open();
    return () => {
      removeEventListener("mousemove", move);
      removeEventListener("keydown", key);
      removeEventListener("keyup", up);
    };
  }, []);

  const name = (s: Slot | null) => (s?.k ? s.k.name : "Mãos vazias");
  const R = 170;
  return (
    <section
      aria-label="Roda de itens"
      className="hud-wheel fixed inset-0 grid place-items-center bg-soot/40 backdrop-blur-[6px]"
    >
      <header className="absolute top-[12%] flex items-center gap-3 font-display text-sm uppercase tracking-[0.12em]">
        <Plate k="Q" />
        {["Na mão", "Itens"].map((t, i) => (
          <span
            key={t}
            className={`border-b-2 px-1 py-1 ${i === side ? "border-frost font-semibold text-frost" : "border-transparent text-frost-soft"}`}
          >
            {t}
          </span>
        ))}
        <Plate k="E" />
      </header>
      <div className="relative size-[460px] max-w-[92vw]">
        {Array.from({ length: PLACES }, (_, i) => {
          const s = slots[i];
          const a = (i / PLACES) * Math.PI * 2;
          const on = i === sel && !!s;
          return (
            <div
              // biome-ignore lint/suspicious/noArrayIndexKey: the wheel's fixed places
              key={i}
              className={`absolute flex h-[78px] w-[118px] -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center overflow-hidden rounded-[2px] border backdrop-blur-sm transition-[scale,border-color,background-color] duration-150 ease-out ${on ? "scale-110 border-frost bg-soot/70" : "border-rule bg-soot/45"}`}
              style={{ left: `calc(50% + ${Math.sin(a) * R}px)`, top: `calc(50% - ${Math.cos(a) * R}px)` }}
            >
              {s ? (
                <>
                  <Picture kind={s.item ? s.item.kind : "hand"} size={52} />
                  {s.count > 1 && (
                    <span className="absolute right-2 bottom-1 font-display font-semibold text-frost text-xs tabular-nums">
                      ×{s.count}
                    </span>
                  )}
                </>
              ) : (
                <span className="text-frost-muted/60 text-xl">+</span>
              )}
            </div>
          );
        })}
        <div className="absolute inset-0 grid place-items-center text-center">
          <p className={`m-0 flex flex-col gap-1 ${shadow}`}>
            <span className="font-display font-semibold text-amber text-xl uppercase tracking-[0.06em]">
              {name(chosen)}
            </span>
            <span className="font-display text-frost-soft text-xs uppercase tracking-[0.2em]">
              {side === 0 ? "Na mão" : chosen ? `Usar · ${chosen.count} consigo` : "Nada para usar"}
            </span>
          </p>
        </div>
      </div>
      {chosen?.k && <Traits k={chosen.k} />}
      <p
        className={`absolute right-7 bottom-7 m-0 flex items-center gap-2 font-display text-frost text-sm uppercase tracking-[0.08em] ${shadow}`}
      >
        Solte <Plate k="R" /> para {side === 0 ? "segurar" : "usar"}
      </p>
    </section>
  );
}

/** The wheel's card: what the chosen thing is and does, as bars. */
function Traits({ k }: { k: Kind }): ReactNode {
  return (
    <aside className="tip-box absolute top-1/2 right-7 w-[280px] -translate-y-1/2 p-4">
      <h2 className="m-0 flex items-center gap-2 font-display font-semibold text-amber text-base uppercase tracking-[0.06em]">
        <Picture kind={k.id} size={30} />
        {k.name}
      </h2>
      <p className="m-0 mt-1 text-frost-soft text-xs leading-relaxed">{k.about}</p>
      <ul className="m-0 mt-3 flex list-none flex-col gap-2.5 p-0">
        {traits(k).map(([label, v]) => (
          <li key={label} className="flex flex-col gap-1">
            <span className="flex justify-between font-display text-frost text-xs uppercase tracking-[0.1em]">
              {label}
              <span className="tabular-nums">{(v * 10).toFixed(1)}</span>
            </span>
            <span className="inv-meter relative block h-1 bg-frost/15">
              <i className="absolute inset-y-0 left-0 block bg-frost" style={{ width: `${v * 100}%` }} />
            </span>
          </li>
        ))}
      </ul>
    </aside>
  );
}
