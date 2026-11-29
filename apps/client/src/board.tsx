// The interface board (docs/PLAN.md, The interface pass): the HUD as it is, nudged toward the
// references, over a frame of the game; our glyphs and item pictures; paper. Development only:
// `bun run dev`, then /board.html. Not part of the build.
import { type ReactNode, useState } from "react";
import { createRoot } from "react-dom/client";
import card6 from "../../../refs/gta6-hud/map-card.png?url";
import tip6 from "../../../refs/gta6-hud/tip.png?url";
import wheel6 from "../../../refs/gta6-hud/wheel.webp?url";
import topo from "../../../refs/materials/topo-n-45-028.jpg?url";
import misery from "../../../refs/misery-inventory/annotated.webp?url";
import feedNow from "../../../refs/ui-now/feed-radar.png?url";
import hudNow from "../../../refs/ui-now/hud-play.webp?url";
import talkNow from "../../../refs/ui-now/talk-nina.webp?url";
import tipNow from "../../../refs/ui-now/tip-loot.webp?url";
import walk from "../../../shots/walk1.png?url";
import "./style.css";
import { Glyph, GROUPS, Place, Plate } from "./ui/glyphs";
import { shadow } from "./ui/hud";
import { DRAWN, Item, TINT } from "./ui/items";

const BEFORE: [string, string][] = [
  [hudNow, "refs/ui-now/hud-play.webp"],
  [tipNow, "refs/ui-now/tip-loot.webp"],
  [talkNow, "refs/ui-now/talk-nina.webp"],
  [feedNow, "refs/ui-now/feed-radar.png"],
  [tip6, "refs/gta6-hud/tip.png"],
  [wheel6, "refs/gta6-hud/wheel.webp"],
  [card6, "refs/gta6-hud/map-card.png"],
  [misery, "refs/misery-inventory/annotated.webp"],
];

/** What each thing is called in the game (Portuguese, PRODUCT.md). */
const NAMES: Record<string, string> = {
  hand_lantern: "Lampião",
  item_matches: "Fósforos",
  item_bread: "Pão",
  item_tin: "Carne em lata",
  item_pickles: "Pepinos",
  item_potato: "Batata",
  item_bandage: "Atadura",
  item_antibiotics: "Antibióticos",
  item_compass: "Bússola",
  rubles: "Rublos",
  cartridges: "Cartuchos",
  letter: "Carta",
  photo: "Fotografia",
  hand: "Mãos vazias",
  pack: "Mochila",
  fire: "Fogueira",
  house: "Casa",
  well: "Poço",
  mine: "Mina",
  ruin: "Ruína",
  goal: "Destino",
  marker: "Marcador",
  health: "Vida",
  stamina: "Fôlego",
  warmth: "Calor",
  freezing: "Congelando",
  rad: "Radiação",
  food: "Comida",
  water: "Água",
};
const METER_COLOR: Record<string, string> = {
  health: "var(--color-health)",
  stamina: "var(--color-stamina)",
  warmth: "var(--color-warmth)",
  freezing: "var(--color-frost)",
  rad: "var(--color-rad)",
  food: "var(--color-food)",
  water: "var(--color-water)",
};
const PLACE_COLOR: Record<string, string> = { fire: "var(--color-ember)", goal: "var(--color-amber)" };

/** Text with its keys drawn as plates: `[E]` becomes the E plate. */
function Keys({ text }: { text: string }) {
  return text.split(/(\[[^\]]+\])/).map((p, i) =>
    // biome-ignore lint/suspicious/noArrayIndexKey: the parts of one fixed sentence
    p.startsWith("[") ? <Plate key={i} k={p.slice(1, -1)} /> : <span key={i}>{p}</span>,
  );
}

/** A meter: its glyph in its colour, a segmented bar, a notch where it turns dangerous. */
function Meter({ glyph, v, notch = 0.25 }: { glyph: string; v: number; notch?: number }) {
  return (
    <div
      className="flex items-center gap-2.5 drop-shadow-[0_1px_2px_rgb(0_0_0/0.8)]"
      style={{ color: METER_COLOR[glyph] }}
    >
      <Glyph name={glyph} size={16} />
      <span className="relative block h-[6px] w-[150px]">
        <span className="inv-meter absolute inset-0 bg-current opacity-25" />
        <span className="inv-meter absolute inset-y-0 left-0 bg-current" style={{ width: `${v * 100}%` }} />
        <i className="absolute -top-[3px] block h-3 w-px bg-frost/70" style={{ left: `${notch * 100}%` }} />
      </span>
    </div>
  );
}

/** A line over the world that comes in out of a blur, holds, and goes back into it (looped here). */
function Said({
  children,
  delay = 0,
  className = "",
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  return (
    <p
      className={`board-said m-0 flex items-center gap-2.5 font-display text-frost ${shadow} ${className}`}
      style={{ animationDelay: `${delay}ms` }}
    >
      {children}
    </p>
  );
}

/** The belt: the lantern's hook on 1, the pockets on 2 to 5, edge to edge; the chosen one lit from below. */
function Belt() {
  const slots: [string, string, number][] = [
    ["1", "hand_lantern", 0],
    ["2", "item_matches", 0],
    ["3", "item_bread", 2],
    ["4", "item_bandage", 0],
    ["5", "", 0],
  ];
  const sel = 2;
  const [, kind, count] = slots[sel];
  return (
    <div className="flex flex-col items-center gap-2">
      <p
        className={`m-0 font-display font-semibold text-[15px] text-frost uppercase tracking-[0.08em] ${shadow}`}
      >
        {NAMES[kind]} <span className="text-frost-soft tabular-nums">×{count}</span>
      </p>
      <ol className="m-0 flex list-none overflow-hidden rounded-[2px] bg-[linear-gradient(180deg,rgb(24_28_33/0.5),rgb(11_13_16/0.8))] p-0 shadow-[0_10px_30px_rgb(0_0_0/0.35)] backdrop-blur-md">
        {slots.map(([n, k, c], i) => {
          const on = i === sel;
          return (
            <li
              key={n}
              className={`relative grid size-[66px] place-items-center ${i ? "border-white/[0.07] border-l" : ""} ${on ? "bg-frost/[0.09]" : ""}`}
              style={
                on
                  ? {
                      backgroundImage: `radial-gradient(70% 55% at 50% 100%, ${TINT[k] ?? "#e9eef2"}66, transparent)`,
                    }
                  : undefined
              }
            >
              {k && (
                <span className={on ? "" : "opacity-80 saturate-[0.85]"}>
                  <Item kind={k} size={44} />
                </span>
              )}
              <span
                className={`absolute top-1 left-1.5 font-display font-semibold text-[11px] ${on ? "text-frost" : "text-frost-soft/80"}`}
              >
                {n}
              </span>
              {c > 1 && (
                <span
                  className={`absolute right-1.5 bottom-1 font-display font-semibold text-[12px] text-frost tabular-nums ${shadow}`}
                >
                  ×{c}
                </span>
              )}
              {on && <i className="absolute inset-x-0 bottom-0 block h-[2px] bg-frost" />}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** The radar: the topographic sheet under frosted glass, the places as rhombus signs, the party on tags. */
function Radar() {
  return (
    <div className="relative h-[172px] w-[264px] overflow-hidden rounded-[2px] border border-rule bg-soot/55 shadow-[0_6px_30px_rgb(0_0_0/0.35)] backdrop-blur-sm">
      <div
        className="absolute inset-0 bg-[length:900px] bg-center opacity-30 invert"
        style={{ backgroundImage: `url(${topo})` }}
      />
      <span className="absolute top-[18px] left-[150px]">
        <Place kind="fire" size={22} color="var(--color-ember)" />
      </span>
      <span className="absolute top-[40px] left-[38px]">
        <Place kind="goal" size={22} color="var(--color-amber)" />
      </span>
      <span className="absolute top-[118px] left-[206px]">
        <Place kind="marker" size={20} />
      </span>
      <span className="absolute top-[70px] left-[90px] grid h-[18px] place-items-center rounded-[1px] bg-frost px-1 font-display font-semibold text-[10px] text-soot tracking-[0.06em] shadow-[0_1px_3px_rgb(0_0_0/0.6)]">
        VI
      </span>
      <span className="absolute top-[118px] left-[62px] text-frost drop-shadow-[0_1px_2px_rgb(0_0_0/0.9)]">
        <Glyph name="letter" size={15} />
      </span>
      <span className="absolute top-[132px] left-[150px] text-frost drop-shadow-[0_1px_2px_rgb(0_0_0/0.9)]">
        <Glyph name="item_tin" size={15} />
      </span>
      <svg
        viewBox="-8 -8 16 16"
        className="absolute top-[94px] left-[124px] size-4 drop-shadow-[0_1px_2px_rgb(0_0_0/0.9)]"
        aria-hidden="true"
      >
        <path d="M0 -7 L6 6 L0 3 L-6 6 Z" fill="#e9eef2" stroke="#0b0d10" strokeWidth="1.2" />
      </svg>
      <span
        className={`absolute top-1.5 right-2.5 font-display font-semibold text-[11px] text-frost ${shadow}`}
      >
        N
      </span>
      <span
        className={`absolute top-2 left-2.5 flex items-center gap-1.5 font-display font-semibold text-[12px] text-frost tabular-nums tracking-[0.06em] ${shadow}`}
      >
        <i className="block size-1.5 rotate-45 bg-amber" />
        420 m
      </span>
    </div>
  );
}

/** The play frame with every piece of the HUD on it at once (in play they never all show together). */
function Hud() {
  const [take, setTake] = useState(0);
  return (
    <div className="flex flex-col items-start gap-3">
      <button
        type="button"
        onClick={() => setTake((t) => t + 1)}
        className="press cursor-pointer border border-rule bg-soot px-3 py-1.5 font-display text-frost text-xs uppercase tracking-[0.14em] hover:border-frost/40"
      >
        Play the entrances again
      </button>
      <div
        key={take}
        className="relative h-[720px] w-[1280px] overflow-hidden bg-center bg-cover"
        style={{ backgroundImage: `url(${walk})` }}
      >
        {/* status, top left */}
        <div className="board-in absolute top-5 left-6 flex flex-col gap-2">
          <Meter glyph="health" v={0.62} />
          <Meter glyph="freezing" v={0.28} notch={0.35} />
          <Meter glyph="food" v={0.44} notch={0.5} />
        </div>

        {/* the hand and the roubles, top right, on one right edge */}
        <div className="board-in absolute top-5 right-7 grid grid-cols-[auto_48px] items-center justify-items-end gap-x-3 gap-y-1 font-display text-frost uppercase">
          <span className={`flex flex-col items-end leading-tight ${shadow}`}>
            <span className="font-semibold text-[15px] tracking-[0.06em]">Lampião</span>
            <span className="text-[11px] text-amber tracking-[0.22em]">Aceso</span>
          </span>
          <span className="justify-self-center drop-shadow-[0_2px_6px_rgb(0_0_0/0.6)]">
            <Item kind="hand_lantern" size={46} />
          </span>
          <span className={`font-semibold text-xl tabular-nums tracking-[0.04em] ${shadow}`}>190 ₽</span>
          <span className="justify-self-center drop-shadow-[0_2px_6px_rgb(0_0_0/0.6)]">
            <Item kind="rubles" size={34} />
          </span>
        </div>

        {/* a pickup, right */}
        <div className="absolute top-[200px] right-7 flex flex-col items-end gap-1">
          <Said delay={300} className="font-semibold text-[15px] uppercase tracking-[0.06em]">
            + 190 ₽ <Item kind="rubles" size={32} />
          </Said>
          <Said delay={700} className="font-semibold text-[15px] uppercase tracking-[0.06em]">
            + Carta <Item kind="letter" size={32} />
          </Said>
        </div>

        {/* a tip, left, the first time (GTA VI's help box) */}
        <p className="tip-box board-in absolute top-[270px] left-6 m-0 w-[380px] px-5 py-4 font-sans text-[16px] text-frost leading-[1.65]">
          <Keys text="Segure [E] para revistar casas, galpões e carros. Depois, [E] pega o que couber." />
        </p>

        {/* the conversation, close beside the speaker, on their right */}
        <svg
          className="absolute top-[378px] left-[598px] overflow-visible"
          width="52"
          height="34"
          aria-hidden="true"
        >
          <path d="M0 34 L20 6 H52" fill="none" stroke="var(--color-rime)" strokeWidth="1" />
        </svg>
        <section
          className={`board-in absolute top-[360px] left-[656px] flex flex-col gap-2 font-display uppercase ${shadow}`}
        >
          <span
            className="flex items-center gap-2 font-semibold text-[13px] tracking-[0.14em]"
            style={{ color: "#ffb347" }}
          >
            Nina Petrovna
          </span>
          <ol className="m-0 grid list-none grid-cols-[26px_1fr] items-center gap-x-2.5 gap-y-2.5 p-0 text-[16px] tracking-[0.05em]">
            <li className="contents">
              <svg viewBox="0 0 12 12" className="mx-auto size-3 text-frost/50" aria-hidden="true">
                <path d="M2 6.5 5 9.5 10.5 3" fill="none" stroke="currentColor" strokeWidth="1.6" />
              </svg>
              <span className="text-frost/50">Como está o Ilya?</span>
            </li>
            <li className="contents">
              <Plate k="E" />
              <span className="translate-x-1 font-semibold text-frost">Onde fica a mina?</span>
            </li>
            <li className="contents">
              <i className="mx-auto block size-[7px] rotate-45 border border-frost/70" />
              <span className="text-frost-soft">Até logo</span>
            </li>
          </ol>
        </section>

        {/* the tooltip over a thing lying in reach, beside it, a short leader to it */}
        <i className="absolute top-[598px] left-[770px] block size-[7px] rotate-45 bg-frost shadow-[0_0_0_3px_rgb(11_13_16/0.5)]" />
        <svg
          className="absolute top-[566px] left-[774px] overflow-visible"
          width="40"
          height="36"
          aria-hidden="true"
        >
          <path d="M0 36 L18 8 H40" fill="none" stroke="var(--color-rime)" strokeWidth="1" />
        </svg>
        <div
          className={`board-in absolute top-[556px] left-[820px] flex items-center gap-2.5 font-display font-semibold text-[15px] text-frost uppercase tracking-[0.06em] ${shadow}`}
        >
          <Plate k="E" />
          <Item kind="rubles" size={32} />
          Rublos
        </div>

        {/* what the keys do now, bottom right */}
        <section
          className={`board-in absolute right-7 bottom-7 flex flex-col items-end gap-2.5 font-display uppercase ${shadow}`}
        >
          <p className="m-0 flex items-center gap-3 font-semibold text-[15px] text-frost tracking-[0.06em]">
            Revistar <Plate k="E" hold={0.6} />
          </p>
          <p className="m-0 flex items-center gap-3 font-semibold text-[15px] text-frost tracking-[0.06em]">
            Sair <Plate k="Q" />
          </p>
          <i className="my-0.5 block h-px w-48 bg-[linear-gradient(90deg,transparent,rgb(233_238_242/0.4))]" />
          <p className="m-0 flex items-center gap-2.5 font-semibold text-[14px] text-frost tracking-[0.1em]">
            Galpão de Pyotr <Place kind="house" size={18} color="#7fd1b9" />
          </p>
        </section>

        {/* the belt, bottom middle */}
        <div className="board-in absolute bottom-6 left-1/2 -translate-x-1/2">
          <Belt />
        </div>

        {/* the feed and the radar, bottom left */}
        <div className="absolute bottom-6 left-6 flex flex-col items-start gap-1.5">
          <Said delay={900} className="text-[15px] tracking-[0.04em]">
            Vera chegou
          </Said>
          <Said delay={1300} className="text-[15px] tracking-[0.04em]">
            Sem lampião na mão <span className="font-semibold text-frost-soft tabular-nums">×4</span>
          </Said>
          <div className="board-in mt-1">
            <Radar />
          </div>
        </div>

        <p className="absolute top-2 left-1/2 m-0 -translate-x-1/2 bg-soot/80 px-2 py-0.5 font-display text-[11px] text-frost-soft uppercase tracking-[0.2em]">
          Every piece at once, only to compare: in play they speak one at a time
        </p>
      </div>
    </div>
  );
}

/** Knowledge is paper: a page of the journal, a place's tag from the map, the sheet's legend. */
function Papers() {
  return (
    <div className="flex flex-wrap items-start gap-12">
      <article className="paper w-[500px] rotate-[-0.8deg] px-9 pt-8 pb-10 text-[15px] leading-[1.6]">
        <header className="mb-5 flex items-baseline justify-between border-ink/40 border-b pb-2">
          <span className="font-bold tracking-[0.1em]">DIÁRIO</span>
          <span className="font-display text-[12px] text-ink/70 tracking-[0.2em]">ДНЕВНИК</span>
        </header>
        <p className="m-0 mb-3 font-bold">Dia 1, de manhã.</p>
        <p className="m-0">
          Nina diz que o Ilya arde em febre desde anteontem. Os antibióticos ficam no armário de primeiros
          socorros da Mina nº 9. Pyotr sabe o caminho.
        </p>
        <span className="stamp absolute top-14 right-8">Novo</span>
      </article>

      <aside className="paper w-[300px] rotate-[1.2deg] px-6 pt-5 pb-6 text-[14px] leading-[1.55]">
        <i className="absolute top-4 right-4 block size-2.5 rounded-full bg-soot shadow-[inset_0_1px_2px_rgb(0_0_0/0.6)]" />
        <div className="flex items-center gap-2.5 text-ink">
          <Place kind="mine" size={24} color="var(--color-ink)" />
          <span className="font-bold tracking-[0.06em]">MINA Nº 9</span>
        </div>
        <p className="m-0 mt-1 font-display text-[12px] text-ink/70 tracking-[0.18em]">ШАХТА № 9</p>
        <p className="m-0 mt-3">Fechada desde a primavera. O armário fica no fim da galeria. Leve luz.</p>
      </aside>

      <aside className="paper w-[260px] rotate-[-0.4deg] px-6 pt-5 pb-6 text-[13px] text-ink">
        <p className="m-0 mb-3 font-display text-[12px] tracking-[0.2em]">УСЛОВНЫЕ ЗНАКИ</p>
        <ul className="m-0 grid list-none gap-2 p-0">
          {GROUPS.places.map((k) => (
            <li key={k} className="flex items-center gap-3">
              <Place kind={k} size={20} color={k === "fire" ? "var(--color-stamp)" : "var(--color-ink)"} />
              {NAMES[k]}
            </li>
          ))}
        </ul>
      </aside>
    </div>
  );
}

/** One glyph in its cell, named. */
function Cell({ children, name }: { children: ReactNode; name: string }) {
  return (
    <figure className="m-0 flex h-[92px] flex-col items-center justify-center gap-2 border-rule border-r border-b">
      <span className="grid h-10 place-items-center">{children}</span>
      <figcaption className="font-display text-[11px] text-frost-muted uppercase tracking-[0.12em]">
        {name}
      </figcaption>
    </figure>
  );
}

/** A group of glyphs: a specimen grid, then the same row small over the world, where they're read. */
function Specimen({
  title,
  kinds,
  draw,
}: {
  title: string;
  kinds: string[];
  draw: (k: string, size: number) => ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3">
      <h3 className="m-0 font-display font-semibold text-[13px] text-frost-soft uppercase tracking-[0.16em]">
        {title}
      </h3>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(104px,1fr))] border-rule border-t border-l">
        {kinds.map((k) => (
          <Cell key={k} name={NAMES[k] ?? k}>
            {draw(k, 32)}
          </Cell>
        ))}
      </div>
      <div
        className="flex items-center gap-5 bg-cover px-5 py-3"
        style={{ backgroundImage: `url(${walk})`, backgroundPosition: "center 70%" }}
      >
        {kinds.map((k) => (
          <span key={k} className="drop-shadow-[0_1px_2px_rgb(0_0_0/0.9)]">
            {draw(k, 18)}
          </span>
        ))}
      </div>
    </div>
  );
}

function Section({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <header className="flex items-baseline gap-4 border-rule border-b pb-2">
        <h2 className="m-0 font-display font-semibold text-frost text-xl uppercase tracking-[0.12em]">
          {title}
        </h2>
        <p className="m-0 text-frost-soft text-sm">{note}</p>
      </header>
      {children}
    </section>
  );
}

const STYLE = `
body.board{overflow:auto;height:auto;background:#0b0d10}
.board-in{animation:blur-in 520ms cubic-bezier(0.2,0.7,0.2,1) both}
.board-said{animation:said 6s cubic-bezier(0.2,0.7,0.2,1) infinite both}
@keyframes said{
  0%{opacity:0;filter:blur(8px);translate:-12px 0}
  8%,78%{opacity:1;filter:blur(0);translate:0 0}
  90%,100%{opacity:0;filter:blur(8px);translate:8px 0}
}
@media (prefers-reduced-motion:reduce){.board-in,.board-said{animation-name:fade;filter:none;translate:none}}
`;

function Board() {
  return (
    <main className="mx-auto flex w-[1280px] flex-col gap-14 py-12">
      <style>{STYLE}</style>
      <Section
        title="The HUD"
        note="As it is, nudged toward the references: no frames over the world, lines that come in out of a blur and go back into it, a GTA VI tip box, the belt edge to edge."
      >
        <Hud />
      </Section>
      <Section
        title="The things"
        note="The Soviet things themselves, modelled and rendered in Blender (tools/blender/items.py), a dark line round each part, as GTA VI pictures its items."
      >
        <div className="grid grid-cols-7 border-rule border-t border-l">
          {DRAWN.map((k) => (
            <figure
              key={k}
              className="m-0 flex h-[128px] flex-col items-center justify-center gap-2 border-rule border-r border-b"
            >
              <Item kind={k} size={64} />
              <figcaption className="font-display text-[11px] text-frost-muted uppercase tracking-[0.12em]">
                {NAMES[k]}
              </figcaption>
            </figure>
          ))}
        </div>
      </Section>
      <Section
        title="Our glyphs"
        note="One 1.5 px stroke, each centred in the same 18 px area; places in a rhombus as the topographic sheet frames them."
      >
        <div className="flex flex-col gap-8">
          <Specimen
            title="Things"
            kinds={GROUPS.things}
            draw={(k, s) => <Glyph name={k} size={s} className="text-frost" />}
          />
          <Specimen
            title="Places"
            kinds={GROUPS.places}
            draw={(k, s) => <Place kind={k} size={s + 6} color={PLACE_COLOR[k]} />}
          />
          <Specimen
            title="The body"
            kinds={GROUPS.meters}
            draw={(k, s) => (
              <span style={{ color: METER_COLOR[k] }}>
                <Glyph name={k} size={s} />
              </span>
            )}
          />
          <div className="flex items-center gap-3">
            <h3 className="m-0 mr-3 font-display font-semibold text-[13px] text-frost-soft uppercase tracking-[0.16em]">
              Keys
            </h3>
            <Plate k="E" />
            <Plate k="Q" />
            <Plate k="F" />
            <Plate k="M" />
            <Plate k="1" />
            <Plate k="Shift" />
            <Plate k="E" hold={0.6} />
          </div>
        </div>
      </Section>
      <Section
        title="Paper"
        note="What's known: typed on the journal's page, a place's tag from the map, the sheet's legend; a red stamp for what's new."
      >
        <Papers />
      </Section>
      <Section
        title="Before, and what we learn from"
        note="The play test's frames (refs/ui-now) and the references sent with it. Nothing here is copied."
      >
        <div className="grid grid-cols-4 gap-3">
          {BEFORE.map(([src, p]) => (
            <figure key={p} className="m-0 flex flex-col gap-1">
              <img src={src} alt="" className="h-[180px] w-full bg-black/40 object-contain" />
              <figcaption className="font-mono text-[10px] text-frost-muted">{p}</figcaption>
            </figure>
          ))}
        </div>
      </Section>
    </main>
  );
}

const root = document.getElementById("board");
if (root) createRoot(root).render(<Board />);
