// The map screen on M (DESIGN.md, HUD), after GTA VI's: tabs across the top (the kit, the map, the
// journal, Q and E between them), and the district as a sheet in perspective you can drag, turn, tilt
// flat or up to 2.5D, and zoom; what's on it stands up off the sheet facing you (you, the others, home,
// where you're headed, your marker, the things lying about, the places' names), each with its paper
// tag on hover. Double-click sets your marker (the radar points to it). The journal says what's to be
// done and keeps the papers found, on paper. Reads the store, writes only the marker.
import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from "react";
import { partyColor } from "@/lib/party";
import { Glyph, Place, Plate } from "./glyphs";
import { found, Keys, shadow, useTick } from "./hud";
import { Item } from "./items";
import { sound } from "./sound";
import { ui, useUI } from "./store";

/** The sheet's side in pixels before zooming. */
const P = 1600;
const TABS = ["Equipamento", "Mapa", "Diário"] as const;

/** Goes to screen `i` of TABS: the kit, or the map screen on its map or its journal. */
function goTab(i: number) {
  if (i === 0) {
    if (!ui.get().invOpen) ui.actions.inventory(true);
    return;
  }
  const fromKit = ui.get().invOpen;
  ui.set({ mapTab: i });
  ui.actions.map(true);
  if (fromKit) ui.actions.closeKit();
}

/** The tabs across the top of the kit and the map screen (GTA VI's), Q and E between them. */
export function Tabs({ at }: { at: number }) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.repeat || (e.code !== "KeyQ" && e.code !== "KeyE")) return;
      sound.turn();
      goTab((at + (e.code === "KeyE" ? 1 : TABS.length - 1)) % TABS.length);
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [at]);
  return (
    <nav
      aria-label="Telas"
      className="absolute inset-x-0 top-0 z-10 flex h-[58px] items-center justify-center gap-7 border-rule border-b bg-soot/75 font-display uppercase tracking-[0.12em] backdrop-blur-sm"
    >
      <Plate k="Q" />
      {TABS.map((t, i) => (
        <button
          key={t}
          type="button"
          aria-current={i === at}
          onClick={() => goTab(i)}
          className={`cursor-pointer border-b-2 px-1 pt-1 pb-1 text-[17px] outline-none transition-colors duration-150 focus-visible:text-frost ${i === at ? "border-ember font-semibold text-frost" : "border-transparent text-frost-soft hover:text-frost"}`}
        >
          {t}
        </button>
      ))}
      <Plate k="E" />
    </nav>
  );
}

/** Something on the map: where, its tag's title and words (keys as `[E]`), its mark, its tag's sign. */
type Poi = {
  key: string;
  u: number;
  v: number;
  title: string;
  text: string;
  mark: ReactNode;
  sign?: ReactNode;
};

export function MapScreen() {
  const s = useUI();
  useTick(150);
  const tab = s.mapTab;
  const [view, setView] = useState(() => ({
    u: ui.live.me.u,
    v: ui.live.me.v,
    zoom: 1.3,
    yaw: 0,
    tilt: 50,
  }));
  const [card, setCard] = useState<{ poi: Poi; x: number; y: number } | null>(null);
  const drag = useRef<{ x: number; y: number; turn: boolean } | null>(null);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.code === "KeyC") setView((w) => ({ ...w, u: ui.live.me.u, v: ui.live.me.v }));
      if (e.code === "KeyR") setView((w) => ({ ...w, tilt: w.tilt > 5 ? 0 : 50 }));
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);

  const { me, others, goal, home, marker } = ui.live;
  const seeds = new Map(s.party.map((p) => [p.id, p.seed]));
  const pois: Poi[] = [
    ...s.mapLabels.map((l) => ({
      key: `l:${l.name}`,
      u: l.u,
      v: l.v,
      title: l.name,
      text: "",
      mark: (
        <span className="whitespace-nowrap font-display font-semibold text-[13px] text-soot uppercase tracking-[0.16em] [text-shadow:0_0_6px_rgb(233_238_242/0.9)]">
          {l.name}
        </span>
      ),
    })),
    ...s.lying.map((l) => ({
      key: `t:${l.i}`,
      u: l.u,
      v: l.v,
      title: found(l.kind).name,
      text: "Largado por aí. Aperte [E] perto dele para pegar.",
      mark: (
        <span className="block text-frost drop-shadow-[0_1px_3px_rgb(0_0_0/0.9)]">
          <Glyph name={l.kind} size={20} />
        </span>
      ),
      sign: <Item kind={l.kind} size={30} />,
    })),
    {
      key: "home",
      u: home.u,
      v: home.v,
      title: "Zarechye",
      text: "A fogueira junto ao poço. Nina, Pyotr e Vera a mantêm acesa, com a chaleira no fogo.",
      mark: <Place kind="fire" size={30} color="var(--color-ember)" />,
      sign: <Place kind="fire" size={24} color="var(--color-stamp)" />,
    },
    ...(s.objective
      ? [
          {
            key: "goal",
            u: goal.u,
            v: goal.v,
            title: s.objective.title,
            text: s.objective.text,
            mark: <Place kind="goal" size={30} color="var(--color-amber)" />,
            sign: <Place kind="goal" size={24} color="var(--color-ink)" />,
          },
        ]
      : []),
    ...(marker.on
      ? [
          {
            key: "marker",
            u: marker.u,
            v: marker.v,
            title: "Seu marcador",
            text: "O radar aponta para cá. Clique duas vezes em outro lugar para mudá-lo.",
            mark: <Place kind="marker" size={30} />,
            sign: <Place kind="marker" size={24} color="var(--color-ink)" />,
          },
        ]
      : []),
    ...others.map((o) => ({
      key: `p:${o.id}`,
      u: o.u,
      v: o.v,
      title: o.name || "Sobrevivente",
      text: "No seu grupo.",
      mark: <Initials name={o.name} color={partyColor(seeds.get(o.id) ?? o.seed)} />,
    })),
  ];
  const { u, v, zoom, yaw, tilt } = view;
  const unturn = `scale(${1 / zoom}) rotateZ(${-yaw}deg) rotateX(${-tilt}deg)`;
  const toMap = (dx: number, dy: number) => {
    const a = (-yaw * Math.PI) / 180,
      sy = Math.max(0.35, Math.cos((tilt * Math.PI) / 180));
    const x = dx / (P * zoom),
      y = dy / (P * zoom * sy);
    return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
  };

  return (
    <section
      aria-label="Mapa"
      className="map-screen fixed inset-0 overflow-hidden bg-[#0d1116]/92 backdrop-blur-sm"
      onContextMenu={(e) => e.preventDefault()}
    >
      <Tabs at={tab} />

      {tab === 1 ? (
        <div
          className="absolute inset-0 cursor-grab [perspective-origin:50%_42%] [perspective:1400px] active:cursor-grabbing"
          onPointerDown={(e) => {
            drag.current = { x: e.clientX, y: e.clientY, turn: e.button === 2 || e.shiftKey };
            (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
          }}
          onPointerMove={(e) => {
            const d = drag.current;
            if (!d) return;
            const dx = e.clientX - d.x,
              dy = e.clientY - d.y;
            d.x = e.clientX;
            d.y = e.clientY;
            if (d.turn)
              setView((w) => ({
                ...w,
                yaw: w.yaw + dx * 0.3,
                tilt: Math.min(62, Math.max(0, w.tilt - dy * 0.25)),
              }));
            else {
              const [mx, my] = toMap(dx, dy);
              setView((w) => ({
                ...w,
                u: Math.min(1, Math.max(0, w.u - mx)),
                v: Math.min(1, Math.max(0, w.v - my)),
              }));
            }
          }}
          onPointerUp={() => {
            drag.current = null;
          }}
          onWheel={(e) =>
            setView((w) => ({
              ...w,
              zoom: Math.min(4, Math.max(0.55, w.zoom * Math.exp(-e.deltaY * 0.0015))),
            }))
          }
        >
          <div
            role="application"
            aria-label="O mapa: clique duas vezes para marcar"
            className="absolute top-1/2 left-1/2 transition-transform duration-300 ease-out [transform-style:preserve-3d]"
            style={{
              width: P,
              height: P,
              marginLeft: -P / 2,
              marginTop: -P / 2,
              transform: `rotateX(${tilt}deg) rotateZ(${yaw}deg) scale(${zoom}) translate(${(0.5 - u) * P}px, ${(0.5 - v) * P}px)`,
              transitionProperty: drag.current ? "none" : "transform",
            }}
            onDoubleClick={(e) => {
              if (e.target !== e.currentTarget) return;
              const m = ui.live.marker;
              m.u = e.nativeEvent.offsetX / P;
              m.v = e.nativeEvent.offsetY / P;
              m.on = true;
              setView((w) => ({ ...w }));
            }}
          >
            {s.mapImage && (
              <img
                src={s.mapImage}
                alt=""
                draggable={false}
                className="pointer-events-none absolute inset-0 size-full shadow-[0_30px_80px_rgb(0_0_0/0.6)]"
              />
            )}
            {/* you, lying flat on the sheet, pointing the way you face */}
            <svg
              viewBox="-8 -8 16 16"
              aria-hidden="true"
              className="pointer-events-none absolute size-6 drop-shadow-[0_1px_4px_rgb(0_0_0/0.8)]"
              style={{
                left: me.u * P,
                top: me.v * P,
                transform: `translate(-50%, -50%) rotate(${me.heading}rad) scale(${1 / zoom})`,
              }}
            >
              <path d="M0 -7 L5 6 L0 3 L-5 6 Z" fill="#e9eef2" stroke="#0b0d10" strokeWidth="1.2" />
            </svg>
            {pois.map((p) => (
              <span
                key={p.key}
                className="absolute [transform-origin:0_0]"
                style={{ left: p.u * P, top: p.v * P, transform: unturn } as CSSProperties}
              >
                <span
                  className="block -translate-x-1/2 -translate-y-full pb-1"
                  onPointerEnter={(e) => p.text && setCard({ poi: p, x: e.clientX, y: e.clientY })}
                  onPointerLeave={() => setCard(null)}
                >
                  {p.mark}
                </span>
              </span>
            ))}
          </div>
          {card && (
            // a place's paper tag, lying a little askew beside the pointer
            <aside
              className="paper pointer-events-none absolute w-[300px] rotate-[1deg] px-5 pt-4 pb-5 text-[14px] leading-[1.55]"
              style={{ left: Math.min(card.x + 18, innerWidth - 320), top: card.y - 20 }}
            >
              <h2 className="m-0 flex items-center gap-2.5 font-bold text-[15px] uppercase tracking-[0.06em]">
                {card.poi.sign}
                {card.poi.title}
              </h2>
              <p className="m-0 mt-2">
                <Keys text={card.poi.text} />
              </p>
            </aside>
          )}
          <ul
            className={`absolute right-7 bottom-7 m-0 flex list-none flex-col items-end gap-2 p-0 font-display text-frost text-sm uppercase tracking-[0.08em] ${shadow}`}
          >
            <li className="flex items-center gap-2">
              Centralizar <Plate k="C" />
            </li>
            <li className="flex items-center gap-2">
              {tilt > 5 ? "Vista plana" : "Vista 2.5D"} <Plate k="R" />
            </li>
            <li className="flex items-center gap-2">
              Girar <Plate k="Botão direito" />
            </li>
            <li className="flex items-center gap-2">
              Marcar <Plate k="Clique duplo" />
            </li>
            <li className="flex items-center gap-2">
              Fechar <Plate k="M" />
            </li>
          </ul>
        </div>
      ) : (
        <Journal />
      )}
    </section>
  );
}

/** Someone in the party: their initials on a tag of their colour (the radar's too). */
export function Initials({ name, color, size = 28 }: { name: string; color: string; size?: number }) {
  const letters = (name || "Sobrevivente")
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <span
      className="grid place-items-center rounded-[2px] font-display font-semibold text-soot tracking-[0.04em] shadow-[0_1px_3px_rgb(0_0_0/0.6)]"
      style={{
        minWidth: size,
        height: size * 0.75,
        paddingInline: 4,
        background: color,
        fontSize: size * 0.4,
      }}
    >
      {letters}
    </span>
  );
}

/** The journal, on paper: what's to be done on the page, and the papers found, newest first. */
function Journal() {
  const { objective, journal } = useUI();
  return (
    <div className="absolute inset-x-0 top-16 bottom-0 overflow-y-auto px-6 py-10">
      <div className="mx-auto flex max-w-[640px] flex-col gap-8">
        <article className="paper rotate-[-0.4deg] px-9 pt-8 pb-9 text-[15px] leading-[1.6]">
          <header className="mb-5 flex items-baseline justify-between border-ink/40 border-b pb-2">
            <span className="font-bold tracking-[0.1em]">DIÁRIO</span>
            <span className="font-display text-[12px] text-ink/70 tracking-[0.2em]" lang="ru">
              ДНЕВНИК
            </span>
          </header>
          {objective ? (
            <>
              <p className="m-0 mb-2 flex items-center gap-2.5 font-bold uppercase">
                <Place kind="goal" size={20} color="var(--color-ink)" />
                {objective.title}
              </p>
              <p className="m-0">{objective.text}</p>
            </>
          ) : (
            <p className="m-0">Nada a fazer por enquanto.</p>
          )}
        </article>
        <section className="flex flex-col gap-5">
          <h2
            className={`m-0 font-display font-semibold text-base text-frost uppercase tracking-[0.1em] ${shadow}`}
          >
            Papéis encontrados
          </h2>
          {journal.length ? (
            [...journal].reverse().map((p, i) => (
              <article
                // biome-ignore lint/suspicious/noArrayIndexKey: papers only ever add up
                key={i}
                className={`paper flex gap-4 px-6 py-5 text-[14px] leading-[1.6] ${i % 2 ? "rotate-[0.5deg]" : "rotate-[-0.5deg]"}`}
              >
                <Item kind={p.kind} size={44} />
                <div className="flex flex-col gap-1">
                  <span className="font-display text-[12px] text-ink/70 uppercase tracking-[0.16em]">
                    {found(p.kind).name} · dia {p.day}
                  </span>
                  <p className="m-0">{p.text}</p>
                </div>
                {i === 0 && <span className="stamp absolute top-3 right-4">Novo</span>}
              </article>
            ))
          ) : (
            <p className={`m-0 text-frost-soft ${shadow}`}>
              Nada ainda. Cartas e fotografias estão onde as pessoas as deixaram.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
