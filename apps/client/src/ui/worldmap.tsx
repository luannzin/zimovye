// The map screen on M (DESIGN.md, HUD), after GTA VI's: tabs across the top (Kit, Map, Journal, Q and
// E between them), and the district as a sheet in perspective you can drag, turn, tilt flat or up to
// 2.5D, and zoom; what's on it stands up off the sheet facing you (you, the others, home, where you're
// headed, your marker, the things lying about, the places' names), each with a card on hover. Double-
// click sets your marker (the radar points to it). The journal says what's to be done and keeps the
// papers found. Reads the store, writes only the marker.
import { Flame, House, MapPin, Target } from "lucide-react";
import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from "react";
import { Kbd } from "@/components/ui/kbd";
import { partyColor } from "@/lib/party";
import { Badge, found, shadow, useTick } from "./hud";
import { sound } from "./sound";
import { ui, useUI } from "./store";

/** The sheet's side in pixels before zooming. */
const P = 1600;
const TABS = ["Kit", "Map", "Journal"] as const;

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
      aria-label="Screens"
      className="absolute inset-x-0 top-0 z-10 flex h-[58px] items-center justify-center gap-7 border-rule border-b bg-soot/75 font-display uppercase tracking-[0.12em] backdrop-blur-sm"
    >
      <Kbd>Q</Kbd>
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
      <Kbd>E</Kbd>
    </nav>
  );
}

type Poi = { key: string; u: number; v: number; title: string; text: string; mark: ReactNode };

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
      text: "Lying about. Press [E] by it to pick it up.",
      mark: <Badge kind={l.kind} size={22} />,
    })),
    {
      key: "home",
      u: home.u,
      v: home.v,
      title: "Zarechye",
      text: "The fire by the well. Nina, Pyotr and Vera keep it going, and the kettle on.",
      mark: <Pin color="#ff7ab6" icon={<House className="size-3.5" />} />,
    },
    ...(s.objective
      ? [
          {
            key: "goal",
            u: goal.u,
            v: goal.v,
            title: s.objective.title,
            text: s.objective.text,
            mark: <Pin color="#ffb347" icon={<Target className="size-3.5" />} />,
          },
        ]
      : []),
    ...(marker.on
      ? [
          {
            key: "marker",
            u: marker.u,
            v: marker.v,
            title: "Your marker",
            text: "The radar points here. Double-click elsewhere to move it.",
            mark: <Pin color="#c4a7ff" icon={<MapPin className="size-3.5" />} />,
          },
        ]
      : []),
    ...others.map((o) => ({
      key: `p:${o.id}`,
      u: o.u,
      v: o.v,
      title: o.name || "Survivor",
      text: "In your party.",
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
      aria-label="Map"
      className="map-screen fixed inset-0 overflow-hidden bg-[#0d1116]/92 backdrop-blur-sm"
      onContextMenu={(e) => e.preventDefault()}
    >
      <Tabs at={tab} />

      {TABS[tab] === "Map" ? (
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
            aria-label="The map: double-click to set your marker"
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
                className="pointer-events-none absolute inset-0 size-full rounded-md shadow-[0_30px_80px_rgb(0_0_0/0.6)]"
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
            <aside
              className="pointer-events-none absolute w-[300px] overflow-hidden rounded-[3px] border border-rule bg-soot/90 shadow-[0_10px_40px_rgb(0_0_0/0.5)]"
              style={{ left: Math.min(card.x + 18, innerWidth - 320), top: card.y - 20 }}
            >
              <h2 className="m-0 border-ember border-t-2 px-4 pt-3 font-display font-semibold text-base text-frost uppercase tracking-[0.06em]">
                {card.poi.title}
              </h2>
              <p className="m-0 px-4 pt-1 pb-3 text-frost-soft text-sm leading-relaxed">{card.poi.text}</p>
            </aside>
          )}
          <ul
            className={`absolute right-7 bottom-7 m-0 flex list-none flex-col items-end gap-2 p-0 font-display text-frost text-sm uppercase tracking-[0.08em] ${shadow}`}
          >
            <li className="flex items-center gap-2">
              Recentre <Kbd>C</Kbd>
            </li>
            <li className="flex items-center gap-2">
              {tilt > 5 ? "Flat view" : "2.5D view"} <Kbd>R</Kbd>
            </li>
            <li className="flex items-center gap-2">
              Turn <Kbd>Right drag</Kbd>
            </li>
            <li className="flex items-center gap-2">
              Set marker <Kbd>Double-click</Kbd>
            </li>
            <li className="flex items-center gap-2">
              Close <Kbd>M</Kbd>
            </li>
          </ul>
        </div>
      ) : (
        <Journal />
      )}
    </section>
  );
}

/** A marker standing on the map: a pin of its colour with its icon. */
function Pin({ color, icon }: { color: string; icon: ReactNode }) {
  return (
    <span
      className="grid size-8 place-items-center rounded-full text-soot ring-2 ring-soot/60 drop-shadow-[0_2px_6px_rgb(0_0_0/0.6)]"
      style={{ background: color }}
    >
      {icon}
    </span>
  );
}

/** Someone in the party: their initials on their colour (the radar's too). */
export function Initials({ name, color, size = 28 }: { name: string; color: string; size?: number }) {
  const letters = (name || "Survivor")
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <span
      className="grid place-items-center rounded-full font-display font-semibold text-soot ring-2 ring-soot/60"
      style={{ width: size, height: size, background: color, fontSize: size * 0.4 }}
    >
      {letters}
    </span>
  );
}

/** The journal: what's to be done, and the papers found, newest first. */
function Journal() {
  const { objective, journal } = useUI();
  return (
    <div className="absolute inset-x-0 top-16 bottom-0 overflow-y-auto px-6 py-10">
      <div className="mx-auto flex max-w-[720px] flex-col gap-8">
        {objective && (
          <section className="rounded-[3px] border border-rule bg-soot/70 p-5">
            <h2 className="m-0 flex items-center gap-2.5 font-display font-semibold text-amber text-lg uppercase tracking-[0.06em]">
              <Target className="size-4" />
              {objective.title}
            </h2>
            <p className="m-0 mt-2 text-frost leading-relaxed">{objective.text}</p>
          </section>
        )}
        <section className="flex flex-col gap-3">
          <h2 className="m-0 flex items-center gap-2.5 font-display font-semibold text-base text-frost uppercase tracking-[0.1em]">
            <Flame className="size-4 text-ember" />
            Papers found
          </h2>
          {journal.length ? (
            [...journal].reverse().map((p, i) => (
              <article
                // biome-ignore lint/suspicious/noArrayIndexKey: papers only ever add up
                key={i}
                className="flex gap-3.5 rounded-[3px] border border-rule bg-soot/55 p-4"
              >
                <Badge kind={p.kind} size={28} />
                <div className="flex flex-col gap-1">
                  <span className="font-display text-frost-soft text-xs uppercase tracking-[0.16em]">
                    {found(p.kind).name} · day {p.day}
                  </span>
                  <p className="m-0 text-frost leading-relaxed">{p.text}</p>
                </div>
              </article>
            ))
          ) : (
            <p className="m-0 text-frost-soft">
              Nothing yet. Letters and photographs lie where people left them.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
