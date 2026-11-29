// The materials board (docs/PLAN.md, The interface pass): frost on the glass, paper and enamel, laid
// over a frame of the game and beside the references, to agree the direction before the HUD is
// rebuilt. Development only: `bun run dev`, then /board.html. Not part of the build.
import type { ReactNode } from "react";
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
import { GLYPHS, Glyph, Place, Plate, Thing } from "./ui/glyphs";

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

const THINGS = GLYPHS.filter(
  (g) =>
    g.startsWith("item_") ||
    ["rubles", "cartridges", "letter", "photo", "hand_lantern", "hand", "pack"].includes(g),
);
const PLACES = ["fire", "house", "well", "mine", "ruin", "goal", "marker"];
const METERS: [string, string][] = [
  ["health", "var(--color-health)"],
  ["stamina", "var(--color-stamina)"],
  ["warmth", "var(--color-warmth)"],
  ["freezing", "var(--color-frost)"],
  ["rad", "var(--color-rad)"],
  ["food", "var(--color-food)"],
  ["water", "var(--color-water)"],
];

/** Text with its keys drawn as plates: `[E]` becomes the E plate. */
function Keys({ text }: { text: string }) {
  return text.split(/(\[[^\]]+\])/).map((p, i) =>
    // biome-ignore lint/suspicious/noArrayIndexKey: the parts of one fixed sentence
    p.startsWith("[") ? <Plate key={i} k={p.slice(1, -1)} /> : <span key={i}>{p}</span>,
  );
}

/** A meter: its glyph in its colour, a segmented bar, a notch where it turns dangerous. */
function Meter({
  glyph,
  color,
  v,
  notch = 0.25,
}: {
  glyph: string;
  color: string;
  v: number;
  notch?: number;
}) {
  return (
    <div className="flex items-center gap-2.5" style={{ color }}>
      <Glyph name={glyph} size={16} />
      <span className="relative block h-[6px] w-[150px]">
        <span className="inv-meter absolute inset-0 bg-current opacity-20" />
        <span className="inv-meter absolute inset-y-0 left-0 bg-current" style={{ width: `${v * 100}%` }} />
        <i className="absolute -top-[3px] block h-3 w-px bg-frost/70" style={{ left: `${notch * 100}%` }} />
      </span>
    </div>
  );
}

/** The play frame with every piece of the HUD on it at once (in play they never all show together). */
function Hud() {
  return (
    <div
      className="relative h-[720px] w-[1280px] shrink-0 overflow-hidden bg-center bg-cover"
      style={{ backgroundImage: `url(${walk})` }}
    >
      {/* status, top left */}
      <div className="band absolute top-5 left-5 flex w-[300px] flex-col gap-2 py-3 pr-10 pl-4">
        <Meter glyph="health" color="var(--color-health)" v={0.62} />
        <Meter glyph="freezing" color="var(--color-frost)" v={0.28} notch={0.35} />
        <Meter glyph="food" color="var(--color-food)" v={0.44} notch={0.5} />
      </div>

      {/* the hand and the roubles, top right, one right edge */}
      <div className="band band-end etched absolute top-5 right-5 grid w-[260px] grid-cols-[1fr_34px] items-center justify-items-end gap-x-3 gap-y-2 py-3 pr-4 pl-10 text-frost uppercase">
        <span className="flex flex-col items-end leading-tight">
          <span className="font-semibold text-[15px] tracking-[0.06em]">Lampião</span>
          <span className="text-[11px] text-amber tracking-[0.22em]">Aceso</span>
        </span>
        <Thing kind="hand_lantern" size={34} />
        <span className="font-semibold text-xl tabular-nums tracking-[0.04em]">190 ₽</span>
        <Thing kind="rubles" size={26} />
      </div>

      {/* a pickup, right */}
      <div className="band band-end etched absolute top-[210px] right-5 flex items-center gap-3 py-2 pr-4 pl-12 font-semibold text-[15px] text-frost uppercase tracking-[0.06em]">
        + 190 ₽ <Thing kind="rubles" size={26} />
      </div>

      {/* a tip, left, the first time */}
      <p className="band absolute top-[268px] left-5 m-0 w-[360px] py-3.5 pr-12 pl-5 font-sans text-[15px] text-frost leading-[1.7]">
        <Keys text="Segure [E] para revistar casas, galpões e carros. Depois, [E] pega o que couber." />
      </p>

      {/* the conversation, close beside the speaker, on their right */}
      <svg
        className="absolute top-[372px] left-[586px] overflow-visible"
        width="60"
        height="40"
        aria-hidden="true"
      >
        <path d="M0 40 L24 6 H60" fill="none" stroke="var(--color-rime)" strokeWidth="1" />
      </svg>
      <section className="band etched absolute top-[352px] left-[646px] flex w-[330px] flex-col gap-2 py-3 pr-10 pl-4 uppercase">
        <span className="font-semibold text-[13px] tracking-[0.14em]" style={{ color: "#ffb347" }}>
          Nina Petrovna
        </span>
        <ol className="m-0 grid list-none grid-cols-[26px_1fr] items-center gap-x-2.5 gap-y-2 p-0 text-[15px] tracking-[0.05em]">
          <li className="contents">
            <svg viewBox="0 0 12 12" className="mx-auto size-3 text-frost/45" aria-hidden="true">
              <path d="M2 6.5 5 9.5 10.5 3" fill="none" stroke="currentColor" strokeWidth="1.6" />
            </svg>
            <span className="text-frost/45">Como está o Ilya?</span>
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
        className="absolute top-[562px] left-[774px] overflow-visible"
        width="46"
        height="40"
        aria-hidden="true"
      >
        <path d="M0 40 L20 10 H46" fill="none" stroke="var(--color-rime)" strokeWidth="1" />
      </svg>
      <div className="band etched absolute top-[555px] left-[822px] flex items-center gap-2.5 py-2 pr-10 pl-3 font-semibold text-[15px] text-frost uppercase tracking-[0.06em]">
        <Plate k="E" />
        <Thing kind="rubles" size={26} />
        Rublos
      </div>

      {/* what the keys do now, bottom right */}
      <section className="band band-end etched absolute right-5 bottom-5 flex flex-col items-end gap-2.5 py-3.5 pr-4 pl-16 uppercase">
        <p className="m-0 flex items-center gap-3 font-semibold text-[15px] text-frost tracking-[0.06em]">
          Revistar <Plate k="E" hold={0.6} />
        </p>
        <p className="m-0 flex items-center gap-3 font-semibold text-[15px] text-frost tracking-[0.06em]">
          Sair <Plate k="Q" />
        </p>
        <i className="block h-px w-44 bg-[linear-gradient(270deg,var(--color-rime),transparent)]" />
        <p className="m-0 flex items-center gap-2 text-[13px] text-frost-soft tracking-[0.14em]">
          Galpão de Pyotr <Place kind="house" size={18} />
        </p>
      </section>

      {/* the belt, bottom middle: the lantern's hook on 1, the pockets on 2 to 5 */}
      <ol className="absolute bottom-5 left-1/2 m-0 flex -translate-x-1/2 list-none items-end gap-1.5 p-0">
        {(
          [
            ["1", "hand_lantern", 0],
            ["2", "item_matches", 0],
            ["3", "item_bread", 2],
            ["4", "item_bandage", 0],
            ["5", "", 0],
          ] as const
        ).map(([n, kind, count]) => {
          const on = n === "3";
          return (
            <li
              key={n}
              className={`relative flex flex-col items-center gap-1.5 transition-transform ${on ? "-translate-y-1.5" : ""}`}
            >
              <span className={`relative ${on ? "" : "opacity-75"}`}>
                {kind ? (
                  <Thing kind={kind} size={50} />
                ) : (
                  <svg viewBox="0 0 32 32" width={50} height={50} aria-hidden="true">
                    <path
                      d="M1 1h23.5L31 7.5V31H1Z"
                      fill="rgb(11 13 16 / 0.4)"
                      stroke="rgb(233 238 242 / 0.2)"
                      strokeDasharray="2 2"
                    />
                  </svg>
                )}
                <span className="etched absolute top-0.5 left-1.5 font-semibold text-[11px] text-frost/80">
                  {n}
                </span>
                {count > 1 && (
                  <span className="etched absolute right-1.5 bottom-0.5 font-semibold text-[12px] text-frost tabular-nums">
                    ×{count}
                  </span>
                )}
              </span>
              <i className={`block h-[2px] w-[34px] ${on ? "bg-frost" : "bg-transparent"}`} />
            </li>
          );
        })}
      </ol>

      {/* the feed and the radar, bottom left */}
      <div className="absolute bottom-5 left-5 flex flex-col items-start gap-1.5">
        <p className="band etched m-0 flex items-center gap-2.5 py-1.5 pr-10 pl-3 text-[14px] text-frost tracking-[0.04em]">
          Vera chegou
        </p>
        <p className="band etched m-0 flex items-center gap-2.5 py-1.5 pr-10 pl-3 text-[14px] text-frost tracking-[0.04em]">
          Sem lampião na mão <span className="font-semibold text-frost-soft tabular-nums">×4</span>
        </p>
        <Radar />
      </div>

      <p className="absolute top-2 left-1/2 m-0 -translate-x-1/2 bg-soot/80 px-2 py-0.5 font-display text-[11px] text-frost-soft uppercase tracking-[0.2em]">
        Every piece at once, only to compare: in play they speak one at a time
      </p>
    </div>
  );
}

/** The radar: the topographic sheet seen through frost, places as rhombus signs, the party on tags. */
function Radar() {
  return (
    <div
      className="band relative mt-1 h-[172px] w-[264px] overflow-hidden"
      style={{ ["--cut" as string]: "12px" }}
    >
      <div
        className="absolute inset-[3px] bg-[length:900px] bg-center opacity-30 invert"
        style={{
          backgroundImage: `url(${topo})`,
          clipPath: "polygon(10px 0,100% 0,100% 100%,0 100%,0 10px)",
        }}
      />
      <span className="absolute top-[18px] left-[150px]">
        <Place kind="fire" size={22} color="var(--color-ember)" />
      </span>
      <span className="absolute top-[34px] left-[38px]">
        <Place kind="goal" size={22} color="var(--color-amber)" />
      </span>
      <span className="absolute top-[118px] left-[206px]">
        <Place kind="marker" size={20} />
      </span>
      <span className="absolute top-[70px] left-[90px] grid h-[18px] place-items-center bg-frost px-1 font-display font-semibold text-[10px] text-soot tracking-[0.06em] [clip-path:polygon(0_0,calc(100%-5px)_0,100%_5px,100%_100%,0_100%)]">
        VI
      </span>
      <span className="absolute top-[118px] left-[60px]">
        <Thing kind="letter" size={16} />
      </span>
      <svg
        viewBox="-8 -8 16 16"
        className="absolute top-[94px] left-[124px] size-4 drop-shadow-[0_1px_2px_rgb(0_0_0/0.9)]"
        aria-hidden="true"
      >
        <path d="M0 -7 L6 6 L0 3 L-6 6 Z" fill="#e9eef2" stroke="#0b0d10" strokeWidth="1.2" />
      </svg>
      <span className="absolute top-2 right-2">
        <Plate k="N" dark />
      </span>
      <span className="etched absolute top-2 left-4 flex items-center gap-1.5 font-semibold text-[12px] text-frost tabular-nums tracking-[0.06em]">
        <i className="block size-1.5 rotate-45 bg-amber" />
        420 m
      </span>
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

      <aside className="paper w-[300px] rotate-[1.2deg] px-6 pt-5 pb-6 text-[14px] leading-[1.55] [clip-path:polygon(0_0,calc(100%-16px)_0,100%_16px,100%_100%,0_100%)]">
        <i className="absolute top-4 left-4 block size-2.5 rounded-full shadow-[inset_0_1px_2px_rgb(0_0_0/0.6)] [background:var(--color-soot)]" />
        <div className="mt-4 flex items-center gap-2.5 text-ink">
          <Place kind="mine" size={24} color="var(--color-ink)" />
          <span className="font-bold tracking-[0.06em]">MINA Nº 9</span>
        </div>
        <p className="m-0 mt-1 font-display text-[12px] text-ink/70 tracking-[0.18em]">ШАХТА № 9</p>
        <p className="m-0 mt-3">Fechada desde a primavera. O armário fica no fim da galeria. Leve luz.</p>
      </aside>

      <aside className="paper w-[260px] rotate-[-0.4deg] px-6 pt-5 pb-6 text-[13px] text-ink">
        <p className="m-0 mb-3 font-display text-[12px] tracking-[0.2em]">УСЛОВНЫЕ ЗНАКИ</p>
        <ul className="m-0 grid list-none gap-2 p-0">
          {(
            [
              ["fire", "Fogueira"],
              ["house", "Casa"],
              ["well", "Poço"],
              ["mine", "Mina"],
              ["ruin", "Ruína"],
              ["goal", "Destino"],
            ] as const
          ).map(([k, t]) => (
            <li key={k} className="flex items-center gap-3">
              <Place kind={k} size={20} color={k === "fire" ? "var(--color-stamp)" : "var(--color-ink)"} />
              {t}
            </li>
          ))}
        </ul>
      </aside>
    </div>
  );
}

/** Places are enamel: the area reveal as a street plate, chipped. */
function Enamel() {
  return (
    <div
      className="relative flex h-[330px] w-[1280px] flex-col items-center justify-center gap-4 bg-cover"
      style={{
        backgroundImage: `linear-gradient(rgb(0 0 0/0.35),rgb(0 0 0/0.35)),url(${walk})`,
        backgroundPosition: "center 30%",
      }}
    >
      <div className="enamel grid h-[112px] w-[440px] place-items-center">
        <span className="font-display font-medium text-[54px] leading-none tracking-[0.12em]">ЗАРЕЧЬЕ</span>
        {/* chips knocked out of the glaze, down to the steel */}
        <svg className="pointer-events-none absolute inset-0" width="440" height="112" aria-hidden="true">
          <g fill="#101215" stroke="#5a3420" strokeWidth="1">
            <path d="M0 18 L9 14 L13 22 L6 31 L0 29 Z" />
            <path d="M402 0 L418 0 L414 7 L405 9 Z" />
            <path d="M440 70 L431 74 L429 84 L436 90 L440 89 Z" />
            <path d="M140 112 L146 104 L156 106 L158 112 Z" />
            <path d="M286 0 L291 5 L297 3 L298 0 Z" />
          </g>
        </svg>
      </div>
      <p className="etched m-0 font-semibold text-[22px] text-frost uppercase tracking-[0.3em]">Zarechye</p>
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

function Board() {
  return (
    <main className="mx-auto flex w-[1280px] flex-col gap-14 py-12">
      <style>{"body.board{overflow:auto;height:auto;background:#0b0d10}"}</style>
      <Section
        title="Frost on the glass"
        note="The HUD: bands of soot fading sideways under a light blur, a rime line on top, a corner broken off; keys as stamped plates."
      >
        <Hud />
      </Section>
      <Section
        title="Paper"
        note="What's known: typed on the journal's page, a place's tag from the map, the sheet's legend; a red stamp for what's new."
      >
        <Papers />
      </Section>
      <Section
        title="Enamel"
        note="Places: the area you enter, as the district's street plates, chipped to the steel."
      >
        <Enamel />
      </Section>
      <Section
        title="Our glyphs"
        note="One 1.5 px stroke. Things in a cut plate, places in a rhombus as the topographic sheet frames them, the meters in their own colours."
      >
        <div className="flex flex-col gap-5">
          <div className="flex flex-wrap gap-3">
            {THINGS.map((k) => (
              <figure key={k} className="m-0 flex w-16 flex-col items-center gap-1.5">
                <Thing kind={k} size={40} />
                <figcaption className="text-center font-mono text-[10px] text-frost-muted">
                  {k.replace(/^(item|hand)_/, "")}
                </figcaption>
              </figure>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-5">
            {PLACES.map((k) => (
              <Place
                key={k}
                kind={k}
                size={40}
                color={k === "fire" ? "var(--color-ember)" : k === "goal" ? "var(--color-amber)" : undefined}
              />
            ))}
            <span className="w-6" />
            {METERS.map(([k, c]) => (
              <span key={k} style={{ color: c }}>
                <Glyph name={k} size={26} />
              </span>
            ))}
            <span className="w-6" />
            <Plate k="E" />
            <Plate k="Q" />
            <Plate k="1" />
            <Plate k="Shift" />
            <Plate k="E" hold={0.6} />
            <Plate k="N" dark />
          </div>
        </div>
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
