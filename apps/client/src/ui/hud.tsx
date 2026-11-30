// The HUD's pieces round the edges (DESIGN.md, HUD), after GTA VI's: what the keys do now on the right
// with who or what it's about under it; a conversation's options to scroll through; the tooltip over
// a thing to pick up; what's in your hand and your roubles top right; what you just picked up coming
// in on the right; a tip on the left the first time something can be done; the belt along the bottom.
// Nothing over the world is framed: text, our glyphs and the things' pictures with a shadow under
// them. They read the store (store.ts) and never touch the world.
import { type CSSProperties, Fragment, useEffect, useRef, useState } from "react";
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
 * pockets, five cells of dark glass edge to edge, each thing's picture over an arc of its own colour
 * (`TINT`) rising from a dark band with its count (the lantern's: lit or out), the keys under them.
 *
 * How it moves (style.css, *The belt*): the strip comes up out of a blur, its cells rising one after
 * another; it holds 2.5 s after the last move (main.ts `showBelt`), then blurs out at once. The chosen
 * thing, while it's in a hand, lifts with a small overshoot, its arc at full strength and a frost line
 * drawn out along its foot from the middle, and its key is pressed; another thing in a hand shows only
 * its outline. Its name blurs in above. A thing to eat or use carries a faint track round its cell:
 * the left button held presses the picture in and runs a line round the track (`live.use`), drained
 * fast if let go; used up, the cell flashes. A key with nothing to take shakes its cell.
 */
export function Belt() {
  const { kit, belt, lit, pictures } = useUI();
  const [up, setUp] = useState(false);
  useEffect(() => {
    if (!belt.n) return;
    setUp(true);
    const t = setTimeout(() => setUp(false), 2500);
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
      : k && belt.sel === 0
        ? [k.name, held(0) ? "Na mão" : "No gancho"]
        : k && held(belt.sel)
          ? [k.name, k.ru]
          : ["Mãos vazias", ""];
  const all = carried(kit);
  return (
    <div className="absolute inset-x-0 bottom-6 flex justify-center">
      <section
        aria-label="Cinto"
        aria-hidden={!up}
        className={`belt hud-in flex flex-col items-center ${up ? "belt-up" : "is-out"}`}
      >
        {/* a thing out in a hand: only its outline, a frost line round its shape */}
        <svg aria-hidden="true" className="absolute size-0">
          <filter id="belt-line">
            <feMorphology in="SourceAlpha" operator="dilate" radius="1.2" result="out" />
            <feComposite in="out" in2="SourceAlpha" operator="out" result="edge" />
            <feFlood floodColor="#e9eef2" floodOpacity="0.8" />
            <feComposite in2="edge" operator="in" />
          </filter>
        </svg>
        <p
          key={belt.n}
          className={`hud-in m-0 mb-3 flex flex-col items-center font-display uppercase ${shadow}`}
        >
          <span className="font-semibold text-[19px] text-frost leading-none tracking-[0.05em]">{title}</span>
          {sub && (
            <span
              className="mt-1.5 text-[11px] text-frost-soft leading-none tracking-[0.24em]"
              lang={sub === k?.ru ? "ru" : undefined}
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
                  data-tint={it ? "" : undefined}
                  className={`belt-cell ${bad ? "belt-bad" : ""}`}
                  style={{ "--tint": (it && TINT[it.kind]) ?? "var(--color-frost)" } as CSSProperties}
                >
                  {it && (
                    <span
                      className="belt-pic"
                      data-out={(held(i) && !on) || undefined}
                      data-lit={(i === 0 && lit) || undefined}
                    >
                      {src ? (
                        <>
                          <img src={src} alt="" draggable={false} />
                          <img src={src} alt="" draggable={false} className="belt-line" />
                        </>
                      ) : (
                        <Picture kind={it.kind} size={44} />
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
