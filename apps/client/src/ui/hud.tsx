// The HUD's pieces round the edges (DESIGN.md, HUD), after GTA VI's: what the keys do now on the right
// with who or what it's about under it; a conversation's options to scroll through; the callout over
// a thing lying about; what's in your hand and your roubles top right; what you just picked up coming
// in on the right; a tip on the left the first time something can be done; the belt along the bottom.
// Nothing over the world is framed: text, our glyphs and the things' pictures with a shadow under
// them. They read the store (store.ts) and never touch the world.
import { type CSSProperties, Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import { carried, KIND } from "../gear";
import { Glyph, HoldLine, Plate } from "./glyphs";
import { itemSrc, Item as Picture, TINT } from "./items";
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

/** How far the callout's elbow stands off the thing (px): out to its side, and up. */
const OUT = 22,
  UP = 30;
/** The thing last taken from its callout, and where its picture stood, for its flight (`Pickups`). */
let taking: { kind: string; rect: DOMRect; at: number } | null = null;
/** Draws a callout's line from the thing to the elbow. */
function leader(l: SVGLineElement | null, x1: number, y1: number, x2: number, y2: number) {
  l?.setAttribute("x1", String(x1));
  l?.setAttribute("y1", String(y1));
  l?.setAttribute("x2", String(x2));
  l?.setAttribute("y2", String(y2));
}

/**
 * The callout over a thing lying about, after a Soviet drawing's leader (ГОСТ 2.316): a rhombus on
 * the thing, a line up and out to a shelf; over the shelf the thing's picture, its name and the
 * Russian under it; under the shelf what to press, `E` and Pegar, GTA VI's prompt (placed each frame
 * from `live.tip`). It stands on the side away from the middle of the screen (the other when there's
 * no room), always on the screen; the rhombus is fixed to the thing and the rest follows on a spring,
 * so the line gives a little as the camera turns. Noticed from a few metres the key is dim; in reach
 * it lights with a beat and the thing glows (gfx/loot.ts). How it moves: style.css, *The callout*.
 */
export function Tip() {
  const [tip, out] = useLinger(useUI().tip);
  const root = useRef<HTMLDivElement>(null),
    dot = useRef<SVGGElement>(null),
    halo = useRef<SVGLineElement>(null),
    lead = useRef<SVGLineElement>(null),
    at = useRef<HTMLDivElement>(null),
    box = useRef<HTMLDivElement>(null),
    act = useRef<HTMLSpanElement>(null),
    pic = useRef<HTMLSpanElement>(null);
  /** the elbow (px) and which side the words stand (0 right, 1 left), as they glide; the last frame */
  const s = useRef({ x: 0, y: 0, f: 0, side: 1, i: -1, t: 0 });
  const place = () => {
    const r = root.current,
      b = box.current,
      now = ui.get().tip;
    // (gone: it goes back into the rhombus where it last stood)
    if (!r || !b || !now) return;
    const t = ui.live.tip,
      p = s.current;
    r.toggleAttribute("data-off", !t.on);
    if (!t.on || p.i !== now.i) {
      // (out of sight, or another thing: it comes back where it belongs, not gliding there)
      p.t = 0;
      p.i = now.i;
      if (!t.on) return;
    }
    const w = b.offsetWidth,
      mid = innerWidth / 2;
    // away from the middle of the screen, with some give so it doesn't flicker there; the other side
    // when this one has no room
    if (!p.t) p.side = t.x < mid ? -1 : 1;
    else if (p.side > 0 ? t.x < mid - 40 : t.x > mid + 40) p.side = -p.side;
    const side = p.side > 0 ? (t.x + OUT + w < innerWidth - 24 ? 1 : -1) : t.x - OUT - w > 24 ? -1 : 1;
    // (on the screen even when the thing itself is just off it, the line running out to it)
    const tx = Math.min(
        innerWidth - 24 - (side > 0 ? w : 0),
        Math.max(24 + (side < 0 ? w : 0), t.x + side * OUT),
      ),
      ty = Math.min(innerHeight - 56, Math.max(b.offsetHeight + 24, t.y - UP));
    const ms = performance.now(),
      k = p.t ? 1 - Math.exp(-((ms - p.t) / 1000) * 14) : 1;
    p.t = ms;
    p.x += (tx - p.x) * k;
    p.y += (ty - p.y) * k;
    p.f += ((side < 0 ? 1 : 0) - p.f) * k;
    dot.current?.setAttribute("transform", `translate(${t.x} ${t.y})`);
    leader(halo.current, t.x, t.y, p.x, p.y);
    leader(lead.current, t.x, t.y, p.x, p.y);
    if (at.current) at.current.style.transform = `translate(${p.x}px, ${p.y}px)`;
    b.style.translate = `${-100 * p.f}% 0`;
    if (act.current) act.current.style.translate = `${6 + p.f * (w - act.current.offsetWidth - 12)}px 0`;
    r.dataset.side = side > 0 ? "right" : "left";
  };
  useFrame(place);
  // biome-ignore lint/correctness/useExhaustiveDependencies: placed before it's first painted
  useLayoutEffect(place, [tip?.i]);
  // E in reach presses its key in, and marks where the picture stood for its flight to the pickups
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const now = ui.get().tip;
      if (e.code !== "KeyE" || e.repeat || !now?.reach || !pic.current) return;
      root.current?.setAttribute("data-press", "");
      taking = { kind: now.kind, rect: pic.current.getBoundingClientRect(), at: performance.now() };
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === "KeyE") root.current?.removeAttribute("data-press");
    };
    addEventListener("keydown", down);
    addEventListener("keyup", up);
    return () => {
      removeEventListener("keydown", down);
      removeEventListener("keyup", up);
    };
  }, []);
  if (!tip) return null;
  const { name, ru: russian } = found(tip.kind);
  return (
    <div
      key={tip.i}
      ref={root}
      className="callout"
      data-out={out || undefined}
      data-reach={tip.reach || undefined}
    >
      <svg className="callout-lines" aria-hidden="true">
        <line ref={halo} className="callout-halo" pathLength={1} />
        <line ref={lead} className="callout-lead" pathLength={1} />
        <g ref={dot}>
          <g className="callout-dot">
            <rect className="callout-dot-halo" x={-3.5} y={-3.5} width={7} height={7} />
            <rect className="callout-dot-face" x={-3.5} y={-3.5} width={7} height={7} />
          </g>
        </g>
      </svg>
      <div ref={at} className="callout-at">
        <div ref={box} className={`callout-box ${shadow}`} aria-live="polite">
          <p className="callout-row">
            <span ref={pic} className={`callout-pic ${lifted}`}>
              <Pic kind={tip.kind} size={40} />
            </span>
            <span className="callout-names">
              <span className="callout-name">{name}</span>
              {russian && (
                <span lang="ru" className="callout-ru">
                  {russian}
                </span>
              )}
            </span>
          </p>
          <i className="callout-shelf" />
          <span ref={act} className="callout-act">
            <Plate k="E" />
            Pegar
          </span>
        </div>
      </div>
    </div>
  );
}

/**
 * A thing just taken from its callout flies from there to its line in the pickups: a short arc up
 * and over, growing to its size there, landing with a small settle.
 */
function fly(el: HTMLElement, from: DOMRect) {
  const to = el.getBoundingClientRect();
  const dx = from.left + from.width / 2 - (to.left + to.width / 2),
    dy = from.top + from.height / 2 - (to.top + to.height / 2),
    s = from.width / Math.max(1, to.width);
  // a quadratic curve from the callout to here, through a point above the landing
  const cx = dx * 0.25,
    cy = Math.min(dy, 0) - 56;
  const frames: Keyframe[] = [];
  for (let k = 0; k <= 10; k++) {
    const t = k / 10,
      u = 1 - t;
    frames.push({
      transform: `translate(${u * u * dx + 2 * u * t * cx}px, ${u * u * dy + 2 * u * t * cy}px) scale(${s + (1 - s) * t})`,
    });
  }
  el.animate(frames, { duration: 440, easing: "cubic-bezier(0.65, 0, 0.35, 1)" })
    .finished.then(() =>
      el.animate([{ scale: 1.18 }, { scale: 1 }], {
        duration: 220,
        easing: "cubic-bezier(0.23, 1, 0.32, 1)",
      }),
    )
    .catch(() => {});
}

/** Top right: what's in your hand (and how it is), and your roubles. */
export function Gear() {
  const { money, pictures, kit, hand: now, lit } = useUI();
  const [hand, handOut] = useLinger(now);
  const it = kit && hand ? carried(kit).find((x) => x.kind === hand) : null;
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
            <span className="text-[15px] uppercase tracking-[0.06em]">{found(hand).name}</span>
            {hand === "hand_lantern" && <Lit lit={lit} />}
          </span>
          <span className={`grid size-12 place-items-center justify-self-center ${lifted}`}>
            {pic ? <img src={pic} alt="" className="max-h-12 max-w-12" /> : <Picture kind={hand} size={44} />}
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

/**
 * What was just picked up, coming in out of a blur on the right, a little above the middle. A thing
 * taken from its callout flies here from it (`fly`): its line is there at once to land in, its
 * words come after (style.css, *The callout*).
 */
export function Pickups() {
  const { pickups } = useUI();
  /** the newest line seen, and the ones still to fly in, from where */
  const seen = useRef(0),
    flights = useRef(new Map<number, DOMRect>());
  const last = pickups.at(-1);
  if (last && last.id > seen.current) {
    seen.current = last.id;
    if (
      taking?.kind === last.kind &&
      performance.now() - taking.at < 1500 &&
      !matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      flights.current.set(last.id, taking.rect);
    taking = null;
  }
  return (
    <ul
      className="absolute top-[30%] right-7 m-0 flex list-none flex-col items-end gap-1 p-0"
      aria-live="polite"
    >
      {pickups.map((p) => (
        <li
          key={p.id}
          data-fly={flights.current.has(p.id) || undefined}
          className={`hud-in flex items-center gap-2.5 font-display font-semibold text-[15px] text-frost uppercase tracking-[0.06em] ${shadow} ${p.out ? "is-out" : ""}`}
        >
          <span className="pickup-words">
            {p.kind === "rubles" ? `+ ${p.n} ₽` : `+ ${p.n > 1 ? `${p.n} ` : ""}${found(p.kind).name}`}
          </span>
          <span
            className={`inline-flex ${lifted}`}
            ref={(el) => {
              const from = flights.current.get(p.id);
              if (!el || !from) return;
              flights.current.delete(p.id);
              fly(el, from);
            }}
          >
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

/** The lantern lit (amber) or out (muted). */
function Lit({ lit }: { lit: boolean }) {
  return (
    <span
      className={`font-normal text-[11px] uppercase tracking-[0.22em] ${lit ? "text-amber" : "text-frost-muted"}`}
    >
      {lit ? "Aceso" : "Apagado"}
    </span>
  );
}

/**
 * The belt, bottom middle (gear.ts; GTA VI's weapon wheel laid flat): the lantern's hook and the four
 * pockets, five cells of dark glass edge to edge, each thing's picture over a wash of its own colour
 * (`TINT`) rising from a dark band with its count (the lantern's: lit or out), the keys under them.
 *
 * How it moves (style.css, *The belt*): the strip comes up as one out of a blur from a little below;
 * it holds 2.5 s after the last move (main.ts `showBelt`; 5 s for the first look on entering), then
 * sinks back into the blur, faster. The chosen thing, while it's in a hand, lifts with a small
 * overshoot, its colour at full strength, and its key is pressed; with something in a hand, what
 * isn't steps back, darker and greyer. Its name blurs in above. A thing to eat or use carries a faint track round its cell:
 * the left button held presses the picture in and runs a line round the track (`live.use`), drained
 * fast if let go; used up, the cell flashes. A key with nothing to take shakes its cell.
 */
export function Belt() {
  const { kit, belt, lit, pictures } = useUI();
  const [up, setUp] = useState(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: each move brings it up again
  useEffect(() => {
    if (!belt.n) return;
    setUp(true);
    // (the first look on entering holds longer, as the meters do)
    const t = setTimeout(() => setUp(false), belt.why === "look" ? 5000 : 2500);
    return () => clearTimeout(t);
  }, [belt.n]);
  const line = useRef<SVGRectElement>(null),
    using = useRef<HTMLDivElement>(null),
    shown = useRef(0);
  useFrame(() => {
    const want = ui.live.use,
      at = want >= shown.current ? want : shown.current + (want - shown.current) * 0.3;
    if (Math.abs(at - shown.current) < 1e-4) return;
    shown.current = at;
    line.current?.setAttribute("stroke-dasharray", `${at} 1`);
    using.current?.toggleAttribute("data-press", want > 0);
  });
  if (!kit) return null;
  const cells = [kit.worn.hook ?? kit.worn.secondary ?? null, ...kit.pockets];
  const held = (i: number) => (i === 0 ? !!kit.worn.secondary : !!cells[i] && cells[i]?.uid === kit.hand);
  const chosen = belt.sel >= 0 ? cells[belt.sel] : null;
  const k = chosen ? KIND.get(chosen.kind) : undefined;
  const [title, sub] =
    belt.why === "empty"
      ? [belt.sel === 0 ? "Sem lampião" : "Bolso vazio", ""]
      : belt.why === "look" && belt.sel < 0
        ? ["Cinto", "Пояс"]
        : k && belt.sel === 0
          ? [k.name, held(0) ? "Na mão" : "No gancho"]
          : k && held(belt.sel)
            ? [k.name, k.ru]
            : ["Mãos vazias", ""];
  const all = carried(kit);
  // (with something in a hand, what isn't steps back: darker, greyer)
  const busy = cells.some((_, i) => held(i));
  return (
    <div className="absolute inset-x-0 bottom-6 flex justify-center">
      <section
        aria-label="Cinto"
        aria-hidden={!up}
        className={`belt flex flex-col items-center ${up ? "belt-up" : "is-out"}`}
      >
        <p
          key={belt.n}
          className={`hud-in m-0 mb-2.5 flex flex-col items-center font-display uppercase ${shadow}`}
        >
          <span className="font-semibold text-[16px] text-frost leading-none tracking-[0.05em]">{title}</span>
          {sub && (
            <span
              className="mt-1.5 text-[11px] text-frost-soft leading-none tracking-[0.24em]"
              lang={sub === k?.ru || sub === "Пояс" ? "ru" : undefined}
            >
              {sub}
            </span>
          )}
        </p>
        <ol className="m-0 flex list-none items-end gap-0.5 p-0">
          {cells.map((it, i) => {
            const kind = it ? KIND.get(it.kind) : undefined;
            const src = it && (itemSrc(it.kind) ?? pictures[`${it.kind}.${it.tone}`]);
            const on = i === belt.sel && held(i);
            const use = held(i) && i > 0 && !!(kind?.food || kind?.drink || kind?.heal);
            const bad = i === belt.sel && belt.why === "empty";
            return (
              <li
                // biome-ignore lint/suspicious/noArrayIndexKey: the belt's fixed places
                key={i}
                className="belt-slot"
                aria-current={on}
                aria-label={`${i + 1}: ${kind ? `${kind.name}${held(i) ? ", na mão" : ""}` : "vazio"}`}
              >
                <div
                  // (a refusal or a thing used up plays again on each press)
                  key={bad ? belt.n : "cell"}
                  ref={use ? using : undefined}
                  data-on={on || undefined}
                  className={`belt-cell ${bad ? "belt-bad" : ""}`}
                  style={
                    it ? ({ "--tint": TINT[it.kind] ?? "var(--color-frost)" } as CSSProperties) : undefined
                  }
                >
                  {it && (
                    <span
                      className="belt-pic"
                      data-dim={(busy && !held(i)) || undefined}
                      data-lit={(i === 0 && lit) || undefined}
                    >
                      {src ? (
                        <img src={src} alt="" draggable={false} />
                      ) : (
                        <Picture kind={it.kind} size={36} />
                      )}
                    </span>
                  )}
                  {it && (
                    <span className="belt-band">
                      {i === 0 ? <Lit lit={lit} /> : all.filter((x) => x.kind === it.kind).length}
                    </span>
                  )}
                  {use && <HoldLine at={ui.live.use} className="belt-use" line={line} />}
                  {i === belt.sel && belt.why === "used" && <i key={belt.n} className="belt-flash" />}
                </div>
                <span aria-hidden="true" className="belt-key" data-on={i === belt.sel || undefined}>
                  <span key={i === belt.sel ? belt.n : "key"} className={i === belt.sel ? "belt-press" : ""}>
                    <Plate k={String(i + 1)} />
                  </span>
                </span>
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}
