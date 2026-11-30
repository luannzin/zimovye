// The map screen on M (DESIGN.md, HUD), after GTA VI's: tabs across the top (the kit, the map, the
// journal, Q and E between them), and the district in relief, drawn by the game in place of the
// world (gfx/relief.ts): dragged, turned and tilted (right drag; the tilt raises the land out of the
// flat sheet, `R` straight above and back), zoomed. What's on it stands in the land on a post with
// its sign on top (you, the others, home, where you're headed, your marker, the things lying about),
// the places' names lie on it as words, and a mark's paper tag opens beside it on hover. A click on
// any of them puts your marker there (the radar points to it), a click on the marker takes it away,
// a double click puts it anywhere on the land. The journal says what's to be done and keeps the
// papers found, on paper. Reads the store, writes only the marker; the land's gestures go through
// `ui.actions`.
import { type ReactNode, useEffect, useRef, useState } from "react";
import { partyColor } from "@/lib/party";
import { Glyph, Place, Plate } from "./glyphs";
import { found, Keys, shadow, useFrame, useTick } from "./hud";
import { Item } from "./items";
import { sound } from "./sound";
import { type MapPin, ui, useUI } from "./store";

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

/**
 * Something on the map: where, its tag's title and words (keys as `[E]`), its sign on the post and
 * on its tag; a place's `name` lies on the land as words instead.
 */
type Poi = {
  key: string;
  u: number;
  v: number;
  title: string;
  text: string;
  mark?: ReactNode;
  sign?: ReactNode;
  name?: boolean;
};

export function MapScreen() {
  const s = useUI();
  useTick(150);
  const tab = s.mapTab;
  /** the mark whose paper tag is open */
  const [card, setCard] = useState<string | null>(null);
  const drag = useRef<{ x: number; y: number; turn: boolean } | null>(null);
  const els = useRef(new Map<string, HTMLElement>()),
    tag = useRef<HTMLElement>(null),
    arrow = useRef<SVGSVGElement>(null);
  /** each mark's pin, kept by key so where the land last put it outlives a render */
  const pins = useRef(new Map<string, MapPin>());

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.code === "KeyC") ui.actions.mapCentre();
      if (e.code === "KeyR") ui.actions.mapFlat();
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);

  const { me, others, goal, home, marker } = ui.live;
  const seeds = new Map(s.party.map((p) => [p.id, p.seed]));
  const pois: Poi[] = [
    ...s.mapLabels.map((l) => ({ key: `l:${l.name}`, u: l.u, v: l.v, title: l.name, text: "", name: true })),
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
            text: "O radar aponta para cá.",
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
  // what the land puts on the screen each frame: every mark, and you
  const list: MapPin[] = [];
  for (const p of [...pois, { key: "me", u: me.u, v: me.v }]) {
    const pin = pins.current.get(p.key) ?? { u: 0, v: 0, x: 0, y: 0, on: false };
    pins.current.set(p.key, pin);
    pin.u = p.u;
    pin.v = p.v;
    list.push(pin);
  }
  ui.live.map.pins = list;
  const open = card ? pois.find((p) => p.key === card) : undefined;

  useFrame(() => {
    for (const [key, el] of els.current) {
      const pin = pins.current.get(key);
      if (!pin) continue;
      el.style.transform = `translate(${pin.x}px, ${pin.y}px)`;
      el.toggleAttribute("data-off", !pin.on);
    }
    // you point the way you face, as the land is turned
    if (arrow.current) arrow.current.style.rotate = `${ui.live.me.heading + ui.live.map.yaw}rad`;
    // the open tag stands beside its mark, on whichever side has room
    const t = tag.current,
      pin = card ? pins.current.get(card) : undefined;
    if (t && pin) {
      const right = pin.x + 34 + t.offsetWidth < innerWidth - 16;
      t.style.transform = `translate(${right ? pin.x + 34 : pin.x - 34 - t.offsetWidth}px, ${pin.y - 76}px)`;
    }
  });
  const place = (key: string) => (el: HTMLElement | null) => {
    if (el) els.current.set(key, el);
    else els.current.delete(key);
  };
  /** A click on something marked: the marker goes there, or off if it's the marker itself. */
  const mark = (p: Poi) => {
    const m = ui.live.marker;
    if (p.key === "marker") {
      m.on = false;
      sound.turn();
      setCard(null);
      return;
    }
    Object.assign(m, { u: p.u, v: p.v, on: true });
    sound.hover();
    setCard("marker");
  };

  return (
    <section
      aria-label="Mapa"
      className={`map-screen fixed inset-0 overflow-hidden ${tab === 1 ? "" : "bg-[#0d1116]/92 backdrop-blur-sm"}`}
      onContextMenu={(e) => e.preventDefault()}
    >
      <Tabs at={tab} />

      {tab === 1 ? (
        <div
          role="application"
          aria-label="O mapa: arraste para mover, clique num lugar para marcá-lo"
          className="absolute inset-0 cursor-grab active:cursor-grabbing"
          onPointerDown={(e) => {
            // (a mark takes its own click)
            if ((e.target as Element).closest("button")) return;
            drag.current = { x: e.clientX, y: e.clientY, turn: e.button === 2 || e.shiftKey };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            const d = drag.current;
            if (!d) return;
            ui.actions.mapMove(e.clientX - d.x, e.clientY - d.y, d.turn);
            d.x = e.clientX;
            d.y = e.clientY;
          }}
          onPointerUp={() => {
            drag.current = null;
          }}
          onWheel={(e) => ui.actions.mapZoom(e.deltaMode ? e.deltaY * 40 : e.deltaY)}
          onDoubleClick={(e) => {
            if (e.target !== e.currentTarget) return;
            const at = ui.actions.mapPick(e.clientX, e.clientY);
            if (!at) return;
            Object.assign(ui.live.marker, { u: at[0], v: at[1], on: true });
            sound.hover();
            setCard("marker");
          }}
        >
          {pois.map((p) =>
            p.name ? (
              <div key={p.key} ref={place(p.key)} className="map-pin">
                <button
                  type="button"
                  className={`map-name ${shadow}`}
                  aria-label={`Marcar ${p.title}`}
                  onClick={() => mark(p)}
                >
                  {p.title}
                </button>
              </div>
            ) : (
              <div key={p.key} ref={place(p.key)} className="map-pin">
                <i className="map-post" />
                <button
                  type="button"
                  className="map-head"
                  aria-label={p.key === "marker" ? "Tirar o marcador" : `Marcar ${p.title}`}
                  onClick={() => mark(p)}
                  onPointerEnter={() => setCard(p.key)}
                  onPointerLeave={() => setCard((c) => (c === p.key ? null : c))}
                  onFocus={() => setCard(p.key)}
                  onBlur={() => setCard((c) => (c === p.key ? null : c))}
                >
                  {p.mark}
                </button>
              </div>
            ),
          )}
          {/* you, on the land, pointing the way you face */}
          <div ref={place("me")} className="map-pin">
            <svg ref={arrow} viewBox="-8 -8 16 16" aria-hidden="true" className="map-me">
              <path d="M0 -7 L5 6 L0 3 L-5 6 Z" fill="#e9eef2" stroke="#0b0d10" strokeWidth="1.2" />
            </svg>
          </div>
          {open?.text && (
            // the mark's paper tag, lying a little askew beside it (GTA VI's place card)
            <aside
              ref={tag}
              key={open.key}
              className="paper map-tag pointer-events-none absolute top-0 left-0 w-[300px] px-5 pt-4 pb-5 text-[14px] leading-[1.55]"
            >
              <h2 className="m-0 flex items-center gap-2.5 font-bold text-[15px] uppercase tracking-[0.06em]">
                {open.sign}
                {open.title}
              </h2>
              <p className="m-0 mt-2">
                <Keys text={open.text} />
              </p>
              <p className="m-0 mt-3 font-display text-[11px] text-ink/60 uppercase tracking-[0.14em]">
                {open.key === "marker" ? "Clique para tirar o marcador" : "Clique para marcar"}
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
              {ui.live.map.flat ? "Relevo 3D" : "Vista de cima 2D"} <Plate k="R" />
            </li>
            <li className="flex items-center gap-2">
              Girar e inclinar <Plate k="Botão direito" />
            </li>
            <li className="flex items-center gap-2">
              Marcar um lugar <Plate k="Clique" />
            </li>
            <li className="flex items-center gap-2">
              Marcar no mapa <Plate k="Clique duplo" />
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
