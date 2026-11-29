// The HUD's pieces round the edges (DESIGN.md, HUD), after GTA VI's: what the keys do now on the right
// with who or what it's about under it; a conversation's options to scroll through; the tooltip over
// a thing to pick up; what's in your hand and your roubles top right; what you just picked up sliding
// in on the right; a tip on the left the first time something can be done; the item wheel on a held
// R. They read the store (store.ts) and never touch the world.
import {
  Backpack,
  Banknote,
  Crosshair,
  Flame,
  Hand,
  Image,
  Lamp,
  type LucideIcon,
  Mail,
  Soup,
  Wallet,
} from "lucide-react";
import { Fragment, type ReactNode, useEffect, useRef, useState } from "react";
import { Kbd } from "@/components/ui/kbd";
import { carried, type Item, KIND, type Kind } from "../gear";
import { sound } from "./sound";
import { ui, useUI } from "./store";

/** Text over the world without a panel: a soft dark shadow under it. */
export const shadow = "[text-shadow:0_1px_8px_rgb(0_0_0/0.85)]";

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

/** The villagers' voices: their names on the subtitles and the right-hand list, each its own colour. */
export const VOICES: Record<string, string> = { nina: "#ffb347", pyotr: "#7fd1b9", vera: "#c4a7ff" };

/** Things found: an icon and a colour each (world: loot.ts), the name gear.ts's where it's kit. */
const FOUND: Record<string, { name?: string; ru?: string; icon: LucideIcon; color: string }> = {
  rubles: { name: "Roubles", ru: "Рубли", icon: Banknote, color: "#8fd18a" },
  cartridges: { name: "Cartridges", ru: "Патроны", icon: Crosshair, color: "#e3b55c" },
  item_tin: { icon: Soup, color: "#c9a46a" },
  item_matches: { icon: Flame, color: "#ff9a3c" },
  letter: { name: "Letter", ru: "Письмо", icon: Mail, color: "#9ec5ff" },
  photo: { name: "Photograph", ru: "Фотография", icon: Image, color: "#f2a7c3" },
  hand_lantern: { icon: Lamp, color: "#ffb347" },
};
export function found(kind: string) {
  const f = FOUND[kind],
    k = KIND.get(kind);
  return {
    name: f?.name ?? k?.name ?? kind,
    ru: f?.ru ?? k?.ru ?? "",
    icon: f?.icon ?? Backpack,
    color: f?.color ?? "#aeb6bd",
  };
}

/** A thing's badge: its icon on a disc of its colour. */
export function Badge({ kind, size = 24 }: { kind: string; size?: number }) {
  const f = found(kind);
  const Icon = f.icon;
  return (
    <span
      className="grid shrink-0 place-items-center rounded-full ring-1 ring-black/30"
      style={{ width: size, height: size, background: `${f.color}33`, color: f.color }}
    >
      <Icon style={{ width: size * 0.55, height: size * 0.55 }} strokeWidth={2.2} />
    </span>
  );
}

/** Text with its keys drawn as keys: `[E]` becomes the E key. */
function Keys({ text }: { text: string }) {
  return text.split(/(\[[^\]]+\])/).map((p, i) =>
    p.startsWith("[") ? (
      // biome-ignore lint/suspicious/noArrayIndexKey: the parts of one fixed sentence
      <Kbd key={i} className="mx-0.5 align-[1px]">
        {p.slice(1, -1)}
      </Kbd>
    ) : (
      // biome-ignore lint/suspicious/noArrayIndexKey: the parts of one fixed sentence
      <Fragment key={i}>{p}</Fragment>
    ),
  );
}

/** A key, and a ring filling round it while it's held. */
function Key({ k, hold }: { k: string; hold?: number }) {
  return (
    <span className="relative grid place-items-center">
      <Kbd>{k}</Kbd>
      {hold !== undefined && hold > 0 && (
        <svg
          className="-inset-1.5 pointer-events-none absolute size-[calc(100%+12px)]"
          viewBox="0 0 36 36"
          aria-hidden
        >
          <circle cx="18" cy="18" r="16" fill="none" stroke="rgb(233 238 242 / 0.2)" strokeWidth="2" />
          <circle
            cx="18"
            cy="18"
            r="16"
            fill="none"
            stroke="var(--color-frost)"
            strokeWidth="2"
            strokeDasharray={`${hold * 100.5} 100.5`}
            transform="rotate(-90 18 18)"
            strokeLinecap="round"
          />
        </svg>
      )}
    </span>
  );
}

/** What the keys do now, bottom right, and who or what it's about under a rule (GTA VI's). */
export function Actions() {
  const { actions: a } = useUI();
  if (!a) return null;
  const color = a.voice ? VOICES[a.voice] : undefined;
  return (
    <section
      aria-label="What you can do"
      className="hud-actions absolute right-7 bottom-7 flex flex-col items-end gap-2.5"
    >
      {a.list.map((x) => (
        <p
          key={x.label}
          className={`m-0 flex items-center gap-3 font-display font-semibold text-[15px] text-frost uppercase tracking-[0.06em] ${shadow} ${x.off ? "opacity-45" : ""}`}
        >
          {x.label}
          {!x.off && <Key k={x.key} hold={x.hold} />}
        </p>
      ))}
      <i className="my-0.5 block h-px w-48 bg-[linear-gradient(90deg,transparent,rgb(233_238_242/0.4))]" />
      <p
        className={`m-0 flex items-center gap-2.5 font-display font-semibold text-sm text-frost uppercase tracking-[0.1em] ${shadow}`}
        style={{ color }}
      >
        {a.name}
        <i className="block size-2 rounded-full" style={{ background: color ?? "var(--color-frost)" }} />
      </p>
    </section>
  );
}

/** A conversation: what can be asked, a line threading the choices, the chosen one on its key. */
export function Talk() {
  const { talk } = useUI();
  if (!talk) return null;
  return (
    <section
      aria-label={`Talking to ${talk.name}`}
      className="hud-talk absolute top-[44%] left-[max(24px,22%)] max-w-[min(520px,70vw)]"
    >
      <ol className="relative m-0 flex list-none flex-col gap-3.5 p-0 before:absolute before:top-3 before:bottom-3 before:left-[13px] before:w-px before:bg-frost/25">
        {talk.options.map((o, i) => {
          const on = i === talk.sel;
          return (
            <li
              key={o}
              aria-current={on}
              className={`relative flex items-center gap-3.5 transition-[color,translate] duration-150 ease-out ${shadow} ${on ? "translate-x-1 text-frost" : "text-frost-soft/70"}`}
            >
              <span className="grid w-7 place-items-center">
                {on ? (
                  <Kbd>E</Kbd>
                ) : (
                  <i className="block size-3 rounded-full border-2 border-frost/60 bg-soot/70" />
                )}
              </span>
              <span className="font-display font-semibold text-[16px] uppercase tracking-[0.05em]">{o}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** Over a thing lying in reach: its key, its badge, its name (placed each frame from `live.tip`). */
export function Tip() {
  const { tip } = useUI();
  const el = useRef<HTMLDivElement>(null);
  useFrame(() => {
    const t = ui.live.tip;
    if (!el.current) return;
    el.current.style.transform = `translate(${t.x}px, ${t.y}px)`;
    el.current.style.opacity = t.on ? "1" : "0";
  });
  if (!tip) return null;
  return (
    <div ref={el} className="absolute top-0 left-0 transition-opacity duration-150" aria-live="polite">
      <p
        className={`hud-tip m-0 flex -translate-x-1/2 -translate-y-full items-center gap-2 whitespace-nowrap font-display font-semibold text-[15px] text-frost uppercase tracking-[0.06em] ${shadow}`}
      >
        <Kbd>E</Kbd>
        <Badge kind={tip} size={22} />
        {found(tip).name}
      </p>
    </div>
  );
}

/** Top right: what's in your hand (and how it is), your cartridges, your roubles. */
export function Gear() {
  const { hand, ammo, money, pictures, kit } = useUI();
  const it = kit && hand ? carried(kit).find((x) => x.kind === hand.kind) : null;
  const pic = it ? pictures[`${it.kind}.${it.tone}`] : null;
  const rifle = kit?.worn.slung?.kind === "slung_rifle";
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
  // one right edge, the text right-aligned against a column the pictures and icons centre in
  const row = `col-span-2 grid grid-cols-subgrid items-center font-display font-semibold text-frost tabular-nums ${shadow}`;
  return (
    <div className="grid grid-cols-[auto_44px] justify-items-end gap-x-3 gap-y-1.5">
      {hand && (
        <div className={row}>
          <span className="flex flex-col items-end leading-tight">
            <span className="text-[15px] uppercase tracking-[0.06em]">{found(hand.kind).name}</span>
            {hand.kind === "hand_lantern" && (
              <span
                className={`font-normal text-[11px] uppercase tracking-[0.2em] ${hand.lit ? "text-amber" : "text-frost-muted"}`}
              >
                {hand.lit ? "Lit" : "Out"}
              </span>
            )}
          </span>
          <span className="grid size-11 place-items-center justify-self-center">
            {pic ? (
              <img src={pic} alt="" className="max-h-11 max-w-11 drop-shadow-[0_2px_6px_rgb(0_0_0/0.7)]" />
            ) : (
              <Badge kind={hand.kind} size={30} />
            )}
          </span>
        </div>
      )}
      {(rifle || ammo > 0) && (
        <p className={`${row} m-0 text-lg`}>
          {ammo}
          <span className="justify-self-center">
            <Badge kind="cartridges" size={22} />
          </span>
        </p>
      )}
      <p
        className={`${row} m-0 text-xl transition-[opacity,translate] duration-500 ease-out ${recent ? "translate-x-0 opacity-100" : "invisible translate-x-2 opacity-0"}`}
        aria-live="polite"
      >
        {shown.toLocaleString("ru-RU")} ₽
        <span className="grid size-[22px] place-items-center justify-self-center rounded-full bg-[#8fd18a33] text-[#8fd18a] ring-1 ring-black/30">
          <Wallet className="size-3" strokeWidth={2.2} />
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

/** What was just picked up, sliding in on the right a little above the middle. */
export function Pickups() {
  const { pickups } = useUI();
  return (
    <ul
      className="absolute top-[30%] right-7 m-0 flex list-none flex-col items-end gap-2 p-0"
      aria-live="polite"
    >
      {pickups.map((p) => (
        <li
          key={p.id}
          className={`hud-pickup flex items-center gap-2.5 font-display font-semibold text-[15px] text-frost uppercase tracking-[0.06em] ${shadow}`}
        >
          {p.kind === "rubles" ? `+ ${p.n} ₽` : `+ ${p.n > 1 ? `${p.n} ` : ""}${found(p.kind).name}`}
          <Badge kind={p.kind} size={24} />
        </li>
      ))}
    </ul>
  );
}

/** A tip on the left, the first time something can be done: how, with its keys. */
export function Hint() {
  const { hint } = useUI();
  if (!hint) return null;
  return (
    <p
      key={hint.id}
      role="status"
      className="hud-hint absolute top-[40%] left-7 m-0 max-w-[330px] rounded-md bg-soot/85 px-4 py-3 text-[15px] text-frost leading-relaxed shadow-[0_8px_30px_rgb(0_0_0/0.45)]"
    >
      <Keys text={hint.text} />
    </p>
  );
}

// --- the item wheel ---------------------------------------------------------------------------------

type Slot = { key: string; item: Item | null; k: Kind | null; count: number };
const PLACES = 8;
/** what a thing does, as bars 0..1 on the wheel's card */
function traits(k: Kind | null): [string, number][] {
  if (!k) return [];
  if (k.id === "hand_lantern")
    return [
      ["Light", 0.8],
      ["Warmth", 0.35],
      ["Weight", Math.min(1, (k.kg ?? 0) / 4)],
    ];
  const out: [string, number][] = [];
  if (k.food) out.push(["Food", k.food]);
  if (k.drink) out.push(["Water", k.drink]);
  if (k.heal) out.push(["Healing", k.heal]);
  out.push(["Weight", Math.min(1, (k.kg ?? 0) / 4)]);
  return out;
}

/**
 * The item wheel, while R is held (GTA VI's weapon wheel): two sides, what goes in the hand and what
 * can be eaten, drunk or used, round a ring; the mouse leans toward one, letting go of R takes it.
 * A card on the right says what the chosen thing does.
 */
export function Wheel() {
  const { kit, pictures } = useUI();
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

  const name = (s: Slot | null) => (s?.k ? s.k.name : "Empty hands");
  const R = 170;
  return (
    <section
      aria-label="Item wheel"
      className="hud-wheel fixed inset-0 grid place-items-center bg-soot/40 backdrop-blur-[6px]"
    >
      <header className="absolute top-[12%] flex items-center gap-3 font-display text-sm uppercase tracking-[0.12em]">
        <Kbd>Q</Kbd>
        {["In hand", "Items"].map((t, i) => (
          <span
            key={t}
            className={`rounded-sm px-2.5 py-1 ${i === side ? "bg-frost font-semibold text-soot" : "text-frost-soft"}`}
          >
            {t}
          </span>
        ))}
        <Kbd>E</Kbd>
      </header>
      <div className="relative size-[460px] max-w-[92vw]">
        {Array.from({ length: PLACES }, (_, i) => {
          const s = slots[i];
          const a = (i / PLACES) * Math.PI * 2;
          const on = i === sel && !!s;
          const pic = s?.item ? pictures[`${s.item.kind}.${s.item.tone}`] : null;
          return (
            <div
              // biome-ignore lint/suspicious/noArrayIndexKey: the wheel's fixed places
              key={i}
              className={`absolute flex h-[78px] w-[118px] -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center overflow-hidden rounded-[3px] border backdrop-blur-sm transition-[scale,border-color,background-color] duration-150 ease-out ${on ? "scale-110 border-frost bg-soot/70" : "border-rule bg-soot/45"}`}
              style={{ left: `calc(50% + ${Math.sin(a) * R}px)`, top: `calc(50% - ${Math.cos(a) * R}px)` }}
            >
              {s ? (
                <>
                  {pic ? (
                    <img src={pic} alt="" className="max-h-10 max-w-16" />
                  ) : s.item ? (
                    <Badge kind={s.item.kind} size={30} />
                  ) : (
                    <Hand className="size-7 text-frost-soft" />
                  )}
                  {s.count > 1 && (
                    <span className="absolute right-2 bottom-1 font-display font-semibold text-frost text-xs tabular-nums">
                      ×{s.count}
                    </span>
                  )}
                  <i
                    className="absolute inset-x-6 bottom-0 h-1 rounded-t-full"
                    style={{ background: s.item ? found(s.item.kind).color : "var(--color-frost-muted)" }}
                  />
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
              {side === 0 ? "In hand" : chosen ? `Use · ${chosen.count} carried` : "Nothing to use"}
            </span>
          </p>
        </div>
      </div>
      {chosen?.k && <Traits k={chosen.k} />}
      <p
        className={`absolute right-7 bottom-7 m-0 flex items-center gap-2 font-display text-frost text-sm uppercase tracking-[0.08em] ${shadow}`}
      >
        Let go of <Kbd>R</Kbd> to {side === 0 ? "hold it" : "use it"}
      </p>
    </section>
  );
}

/** The wheel's card: what the chosen thing is and does, as bars. */
function Traits({ k }: { k: Kind }): ReactNode {
  return (
    <aside className="absolute top-1/2 right-7 w-[280px] -translate-y-1/2 rounded-[3px] border border-rule bg-soot/75 p-4 backdrop-blur-md">
      <h2 className="m-0 flex items-center gap-2 font-display font-semibold text-amber text-base uppercase tracking-[0.06em]">
        <Badge kind={k.id} size={22} />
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
            <span className="relative block h-1 rounded-full bg-frost/15">
              <i
                className="absolute inset-y-0 left-0 block rounded-full bg-frost"
                style={{ width: `${v * 100}%` }}
              />
            </span>
          </li>
        ))}
      </ul>
    </aside>
  );
}
