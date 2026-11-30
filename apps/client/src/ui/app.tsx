// Intro, menu and HUD over the running world (DESIGN.md). The intro (intro.tsx) is a studio card and
// the title over the land being raised (gfx/survey.ts), cut onto the world when it's built; the menu
// is a few words in the bottom-left over the live shot of you standing in the world; the HUD says
// nothing until it matters, then says it at a glance from an edge: status top-left, what's in hand
// and your roubles top-right, the radar and the feed bottom-left, what the keys do bottom-right, the
// subtitles bottom-middle (the HUD's pieces: hud.tsx; the map screen: worldmap.tsx).
import { type KeyboardEvent as ReactKeyboardEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { partyColor } from "@/lib/party";
import { KIND } from "../gear";
import {
  DETAILS,
  FPS_MAX,
  FPS_MIN,
  PRESET_NAMES,
  presetOf,
  SCALE_MAX,
  SCALE_MIN,
  type Video,
  withPreset,
} from "../video";
import { Glyph, Place, Plate } from "./glyphs";
import {
  Actions,
  Belt,
  Gear,
  Hint,
  Pickups,
  shadow,
  Talk,
  Tip,
  useFrame,
  useLinger,
  useTick,
  VOICES,
} from "./hud";
import { Intro } from "./intro";
import { Inventory } from "./inventory";
import { itemSrc } from "./items";
import { Wordmark } from "./mark";
import { type Person, ui, useUI, type Vitals } from "./store";
import { Initials, MapScreen } from "./worldmap";

export function App() {
  const s = useUI();
  // the intro stays over everything until it has faded; the menu comes in as it goes
  const [intro, setIntro] = useState<"on" | "leaving" | "off">("on");
  return (
    <>
      {(s.phase === "menu" || s.phase === "entering") && intro !== "on" && (
        <Menu leaving={s.phase === "entering"} />
      )}
      {s.phase === "playing" && !s.invOpen && !s.mapOpen && <Hud />}
      {s.phase === "playing" && s.mapOpen && !s.invOpen && <MapScreen />}
      {s.phase === "playing" && s.invOpen && <Inventory />}
      {intro !== "off" && (
        <Intro
          stage={s.stage}
          progress={s.progress}
          error={s.error}
          done={s.phase !== "loading"}
          onLeave={() => {
            setIntro("leaving");
            ui.actions.arrive();
          }}
          onGone={() => setIntro("off")}
        />
      )}
    </>
  );
}

/** The name as the title sets it, the Russian under it, sized by the font size it's given. */
function Title({ className = "", sub = "" }: { className?: string; sub?: string }) {
  return (
    <hgroup className={`m-0 flex flex-col items-start gap-[0.3em] ${className}`}>
      <Wordmark lit />
      <p className={`m-0 font-display text-[max(12px,0.2em)] uppercase tracking-[0.34em] ${sub}`} lang="ru">
        Зимовье · зима после вспышки
      </p>
    </hgroup>
  );
}

const CONTROLS: [string[], string][] = [
  [["Mouse"], "Olhar"],
  [["W", "A", "S", "D"], "Andar"],
  [["Shift"], "Correr (gasta fôlego)"],
  [["Espaço"], "Pular"],
  [["F"], "Lampião (aquece, devagar)"],
  [["E"], "Revistar, conversar, usar (segure para revistar)"],
  [["Q"], "Sair do que está revistando ou da conversa"],
  [["Tab"], "Equipamento: o que você veste e carrega, e como você está (ou I)"],
  [["V"], "Vista: por cima do ombro ou em primeira pessoa"],
  [["M"], "Mapa e diário"],
  [["Esc"], "Menu"],
  [["1", "9"], "Pontos de vista"],
  [["H"], "Quadros por segundo e escala de render"],
];

/**
 * The menu: a few words bottom-left over the live shot, in the HUD's type, no panel. Arrows and
 * the pointer choose, Enter takes; the chosen line flicks before the menu leaves and the camera
 * moves to your shoulder (stage.ts). Settings opens over everything.
 */
function Menu({ leaving }: { leaving: boolean }) {
  const s = useUI();
  const [sel, setSel] = useState(0);
  const [note, setNote] = useState<string | null>(null);
  const [settings, setSettings] = useState(false);
  /** the worlds kept here, listed to load one */
  const [listing, setListing] = useState(false);
  // the first time, the words wait for the intro's fade and the camera's arrival
  const [first] = useState(() => !ui.get().started);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const invite = async () => {
    const link = ui.get().invite;
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setNote("Link copiado");
    } catch {
      setNote("O link está na barra de endereço");
    }
    setTimeout(() => setNote(null), 2200);
  };
  // a world chosen, then into it
  const go = (p: Promise<void>) =>
    void p.then(() => {
      setListing(false);
      ui.actions.enter();
    });
  type Item = { key: string; label: string; sub?: string; run: () => void; forget?: () => void };
  const settingsItem: Item = { key: "settings", label: "Configurações", run: () => setSettings(true) };
  const loadItem: Item = { key: "load", label: "Carregar mundo", run: () => setListing(true) };
  const items: Item[] = listing
    ? [
        ...s.worlds.map((w) => ({
          key: w.id,
          label: w.title,
          sub: w.sub,
          run: () => (w.id === s.world ? go(Promise.resolve()) : go(ui.actions.loadWorld(w.id))),
          forget: w.id === s.world ? undefined : () => void ui.actions.removeWorld(w.id),
        })),
        { key: "back", label: "Voltar", run: () => setListing(false) },
      ]
    : s.world
      ? [
          { key: "enter", label: s.started ? "Continuar" : "Entrar na zona", run: () => ui.actions.enter() },
          { key: "invite", label: note ?? "Copiar link de convite", run: () => void invite() },
          { key: "new", label: "Novo mundo", run: () => void ui.actions.newWorld() },
          ...(s.worlds.length > 1 ? [loadItem] : []),
          settingsItem,
        ]
      : [
          ...(s.worlds[0]
            ? [
                {
                  key: "continue",
                  label: "Continuar",
                  sub: s.worlds[0].title,
                  run: () => go(ui.actions.loadWorld(s.worlds[0].id)),
                },
              ]
            : []),
          { key: "new", label: "Novo mundo", run: () => go(ui.actions.newWorld()) },
          ...(s.worlds.length ? [loadItem] : []),
          settingsItem,
        ];

  // focus the first line, and the settings line again on coming back from them
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when settings open or close
  useEffect(() => {
    if (!settings) refs.current[sel]?.focus({ preventScroll: true });
  }, [settings]);
  // the keyboard works with nothing focused too (after a click on the world); in the settings, Esc
  // comes back here
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-binds with what the keys act on
  useEffect(() => {
    if (leaving) return;
    const onKey = (e: KeyboardEvent) => {
      if (settings) {
        if (e.key === "Escape" && !ui.get().detecting) setSettings(false);
        return;
      }
      if (listing && e.key === "Escape") {
        setListing(false);
        return;
      }
      const focused = refs.current.indexOf(document.activeElement as HTMLButtonElement);
      const at = focused < 0 ? sel : focused;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        refs.current[(at + (e.key === "ArrowDown" ? 1 : items.length - 1)) % items.length]?.focus();
      } else if (e.key === "Enter" && focused < 0) {
        e.preventDefault();
        items[at].run();
      }
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [leaving, sel, settings, listing, s.started, s.invite, s.world, s.worlds, note]);
  // a new list: the first line takes the focus
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when the list opens or closes
  useEffect(() => {
    setSel(0);
    refs.current[0]?.focus({ preventScroll: true });
  }, [listing]);

  if (settings) return <Settings onClose={() => setSettings(false)} />;

  const edge = "clamp(28px, 5vw, 72px)",
    foot = "clamp(28px, 8vh, 80px)";
  return (
    <main className={`menu-shell fixed inset-0 ${leaving ? "is-leaving pointer-events-none" : ""}`}>
      <div
        className={`menu absolute flex flex-col gap-[clamp(24px,5vh,44px)] ${first ? "menu-first" : ""}`}
        style={{ left: edge, bottom: foot }}
      >
        <Title className={`text-[clamp(40px,4.6vw,68px)] text-frost ${shadow}`} sub="text-frost-soft" />
        <nav aria-label={listing ? "Mundos" : "Menu"} className="flex flex-col items-start">
          {listing && (
            <p
              className={`m-0 mb-1 font-display text-frost-soft text-xs uppercase tracking-[0.2em] ${shadow}`}
            >
              Mundos guardados aqui · carregar um abre o link dele de novo
            </p>
          )}
          {items.map((it, i) => (
            <div key={it.key} className="group flex items-center gap-4">
              <button
                ref={(el) => {
                  refs.current[i] = el;
                }}
                type="button"
                onMouseEnter={() => setSel(i)}
                onFocus={() => setSel(i)}
                onClick={it.run}
                className={`menu-item flex cursor-pointer items-center gap-3 py-1.5 text-left font-display text-[clamp(19px,1.7vw,24px)] uppercase tracking-[0.14em] outline-none transition-colors duration-150 ${shadow} ${i === sel ? "text-frost" : "text-frost-soft/70"} ${leaving && i === 0 ? "is-chosen" : ""}`}
              >
                <i
                  aria-hidden="true"
                  className={`block h-0.5 shrink-0 rounded-full bg-current transition-[width,opacity] duration-200 ease-out ${i === sel ? "w-6 opacity-100" : "w-0 opacity-0"}`}
                />
                <span className="flex flex-col">
                  {it.label}
                  {it.sub && (
                    <span className="font-sans text-frost-soft text-xs normal-case tracking-normal">
                      {it.sub}
                    </span>
                  )}
                </span>
              </button>
              {it.forget && (
                <button
                  type="button"
                  onClick={it.forget}
                  className={`cursor-pointer font-display text-frost-muted text-xs uppercase tracking-[0.16em] opacity-0 transition-opacity hover:text-health focus-visible:opacity-100 group-hover:opacity-100 ${shadow}`}
                >
                  Esquecer
                </button>
              )}
            </div>
          ))}
        </nav>
        {s.full && (
          <p className={`m-0 max-w-sm text-ember text-sm ${shadow}`}>
            Este mundo já tem oito pessoas. Comece um novo e convide os seus.
          </p>
        )}
      </div>
    </main>
  );
}

const TABS = ["Vídeo", "Controles"];
const EDGE = "clamp(24px, 5vw, 72px)";

/**
 * Settings, full screen: the tabs across the top, the rows down the left, the world still showing
 * through on the right so a change can be seen as it's made. Esc or Back returns to the menu.
 */
function Settings({ onClose }: { onClose: () => void }) {
  const s = useUI();
  const [tab, setTab] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  useEffect(() => {
    tabs.current[0]?.focus({ preventScroll: true });
  }, []);
  // arrows move between the tabs (the tab pattern: one tab stop, arrows inside)
  const onTabKey = (e: ReactKeyboardEvent) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const next = (tab + (e.key === "ArrowRight" ? 1 : TABS.length - 1)) % TABS.length;
    setTab(next);
    tabs.current[next]?.focus();
  };
  return (
    <section
      role="dialog"
      aria-modal="true"
      aria-label="Configurações"
      className="settings fixed inset-0 flex flex-col bg-[linear-gradient(90deg,rgb(11_13_16/0.95),rgb(11_13_16/0.88)_52%,rgb(11_13_16/0.4))]"
    >
      <header
        className="flex flex-wrap items-end gap-x-12 gap-y-4 border-rule border-b pt-[clamp(20px,5vh,48px)]"
        style={{ paddingInline: EDGE }}
      >
        <h2 className="m-0 pb-4 font-display font-semibold text-2xl text-frost uppercase tracking-[0.12em]">
          Configurações
        </h2>
        <div role="tablist" aria-label="Configurações" className="flex gap-8" onKeyDown={onTabKey}>
          {TABS.map((t, i) => (
            <button
              key={t}
              ref={(el) => {
                tabs.current[i] = el;
              }}
              type="button"
              role="tab"
              id={`tab-${t}`}
              aria-selected={tab === i}
              aria-controls={`panel-${t}`}
              tabIndex={tab === i ? 0 : -1}
              onClick={() => setTab(i)}
              className={`relative cursor-pointer pb-4 font-display text-lg uppercase tracking-[0.14em] outline-none transition-colors focus-visible:text-frost ${tab === i ? "text-frost" : "text-frost-soft/60 hover:text-frost-soft"}`}
            >
              {t}
              <i
                aria-hidden="true"
                className={`absolute inset-x-0 -bottom-px block h-0.5 origin-left bg-frost transition-transform duration-200 ease-out ${tab === i ? "scale-x-100" : "scale-x-0"}`}
              />
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={s.detecting}
          className="ml-auto flex cursor-pointer items-center gap-2 pb-4 font-display text-frost-soft text-sm uppercase tracking-[0.14em] outline-none hover:text-frost focus-visible:text-frost disabled:cursor-default disabled:opacity-40"
        >
          <Plate k="Esc" /> Voltar
        </button>
      </header>
      <div
        role="tabpanel"
        id={`panel-${TABS[tab]}`}
        aria-labelledby={`tab-${TABS[tab]}`}
        className="flex-1 overflow-y-auto py-6"
        style={{ paddingInline: EDGE }}
      >
        {tab === 0 ? <VideoSettings /> : <ControlsList />}
      </div>
    </section>
  );
}

/** One setting: its name and what it does on the left, the control on the right. */
function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-x-10 gap-y-2 border-rule border-b py-3.5 sm:grid-cols-[minmax(180px,260px)_1fr] sm:items-center">
      <div className="flex flex-col gap-0.5">
        <span className="font-display text-frost text-sm uppercase tracking-[0.12em]">{label}</span>
        {hint && <span className="text-frost-muted text-xs text-pretty">{hint}</span>}
      </div>
      <div className="flex flex-wrap items-center gap-3">{children}</div>
    </div>
  );
}

function Choice({
  label,
  levels,
  value,
  onChange,
}: {
  label: string;
  levels: string[];
  value: number;
  onChange: (i: number) => void;
}) {
  return (
    <ToggleGroup
      aria-label={label}
      variant="outline"
      size="sm"
      value={[String(value)]}
      onValueChange={(v) => v[0] !== undefined && onChange(Number(v[0]))}
    >
      {levels.map((l, i) => (
        <ToggleGroupItem key={l} value={String(i)}>
          {l}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

const pct = (x: number) => `${Math.round(x * 100)}%`;
/** The frame-rate slider's last stop: no cap. */
const UNCAPPED = FPS_MAX + 1;

function VideoSettings() {
  const s = useUI();
  const v = s.video;
  const set = (patch: Partial<Video>) => ui.actions.video({ ...v, ...patch });
  const preset = presetOf(v);
  const dpr = devicePixelRatio;
  const w = Math.round(innerWidth * dpr * v.scale),
    h = Math.round(innerHeight * dpr * v.scale);
  return (
    <fieldset disabled={s.detecting} className="m-0 flex max-w-[820px] flex-col border-0 p-0">
      <legend className="sr-only">Vídeo</legend>
      <Row
        label="Predefinição"
        hint="Ajusta todos os detalhes abaixo e uma escala de resolução para começar."
      >
        <Choice
          label="Predefinição"
          levels={PRESET_NAMES}
          value={preset}
          onChange={(p) => ui.actions.video(withPreset(v, p))}
        />
        {preset < 0 && (
          <span className="font-display text-amber text-sm uppercase tracking-[0.12em]">Personalizado</span>
        )}
      </Row>
      <Row
        label="Escala de resolução"
        hint="A parte dos pixels da sua tela em que o mundo é desenhado. Acima de 100% desenha mais e reduz."
      >
        <input
          type="range"
          aria-label="Escala de resolução"
          aria-valuetext={`${pct(v.scale)}, ${w} por ${h}`}
          min={Math.round(SCALE_MIN * 100)}
          max={SCALE_MAX * 100}
          step={1}
          value={Math.round(v.scale * 100)}
          onChange={(e) => set({ scale: Number(e.target.value) / 100 })}
          className="w-[min(320px,60vw)] cursor-pointer accent-amber"
        />
        <span className="min-w-36 font-display text-frost text-sm tabular-nums">
          {pct(v.scale)} <span className="text-frost-muted">{`${w} × ${h}`}</span>
        </span>
      </Row>
      <Row label="Resolução dinâmica" hint="Baixa a escala, até a metade, quando um quadro atrasa.">
        <Choice
          label="Resolução dinâmica"
          levels={["Desligada", "Ligada"]}
          value={v.dynamic ? 1 : 0}
          onChange={(i) => set({ dynamic: i > 0 })}
        />
      </Row>
      <Row label="Limite de quadros" hint="Sem limite, roda na taxa da sua própria tela.">
        <input
          type="range"
          aria-label="Limite de quadros"
          aria-valuetext={v.fps ? `${v.fps} quadros por segundo` : "Sem limite"}
          min={FPS_MIN}
          max={UNCAPPED}
          step={1}
          value={v.fps || UNCAPPED}
          onChange={(e) => {
            const n = Number(e.target.value);
            set({ fps: n >= UNCAPPED ? 0 : n });
          }}
          className="w-[min(320px,60vw)] cursor-pointer accent-amber"
        />
        <span className="min-w-36 font-display text-frost text-sm tabular-nums">
          {v.fps ? `${v.fps} fps` : "Sem limite"}
        </span>
      </Row>
      <h3 className="m-0 mt-8 mb-1 font-display text-frost-soft text-xs uppercase tracking-[0.2em]">
        Detalhes
      </h3>
      {DETAILS.map((d) => (
        <Row key={d.key} label={d.label} hint={d.hint}>
          <Choice label={d.label} levels={d.levels} value={v[d.key]} onChange={(i) => set({ [d.key]: i })} />
        </Row>
      ))}
      <div className="mt-8 flex flex-wrap items-center gap-4 pb-6">
        <Button variant="outline" onClick={() => ui.actions.detect()} disabled={s.detecting || s.videoBusy}>
          {s.detecting ? "Testando…" : "Detectar as melhores configurações"}
        </Button>
        <p className="m-0 text-frost-soft text-sm" aria-live="polite">
          {s.detect ??
            (s.videoBusy
              ? "Aplicando… o mundo mantém o detalhe antigo até o novo ficar pronto."
              : "Testa cada predefinição aqui e fica com a melhor que esta máquina segura a 60 fps.")}
        </p>
      </div>
    </fieldset>
  );
}

function ControlsList() {
  return (
    <ul className="m-0 flex max-w-[820px] list-none flex-col p-0" aria-label="Controles">
      {CONTROLS.map(([keys, what]) => (
        <li
          key={what}
          className="grid grid-cols-[minmax(180px,260px)_1fr] items-center gap-10 border-rule border-b py-3.5"
        >
          <span className="flex items-center gap-1">
            {keys.map((k) => (
              <Plate key={k} k={k} />
            ))}
          </span>
          <span className="text-frost text-sm">{what}</span>
        </li>
      ))}
    </ul>
  );
}

/** Someone's colour: a small rhombus of it. */
function Dot({ seed }: { seed: number }) {
  return (
    <span
      aria-hidden="true"
      className="inline-block size-[7px] shrink-0 rotate-45 shadow-[0_1px_2px_rgb(0_0_0/0.6)]"
      style={{ background: partyColor(seed) }}
    />
  );
}

function Party({ people, align = "start" }: { people: Person[]; align?: "start" | "end" }) {
  return (
    <ul
      className={`m-0 flex list-none flex-col gap-1.5 p-0 ${align === "end" ? "items-end" : ""}`}
      aria-label="Quem está aqui"
    >
      {people.map((p) => (
        <li
          key={p.id}
          className={`flex items-center gap-2 font-display text-frost text-sm tracking-wide ${shadow}`}
        >
          <Dot seed={p.seed} />
          <span>{p.name || "Sobrevivente"}</span>
          {p.you && <span className="text-frost-muted text-xs uppercase tracking-[0.18em]">você</span>}
        </li>
      ))}
    </ul>
  );
}

function Hud() {
  const s = useUI();
  const [box, boxOut] = useLinger(s.box),
    [line, lineOut] = useLinger(s.line);
  // everything speaks up for a few seconds on entering, then only what has something to say
  const [peek, setPeek] = useState(true);
  const [quiet, setQuiet] = useState(false);
  const count = s.party.length;
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-runs on purpose when the party changes size
  useEffect(() => {
    setQuiet(false);
    const a = setTimeout(() => setQuiet(true), 4000);
    return () => clearTimeout(a);
  }, [count]);
  useEffect(() => {
    const a = setTimeout(() => setPeek(false), 4000);
    return () => clearTimeout(a);
  }, []);
  // (the cold's frost over the view is drawn by the lens: gfx/post.ts)
  return (
    <div className="hud pointer-events-none fixed inset-0">
      <Status v={s.vitals} peek={peek} />
      <div className="absolute top-5 right-7 flex flex-col items-end gap-4">
        <Gear />
        {count > 1 && (
          <div className={`transition-opacity duration-700 ${quiet ? "opacity-60" : "opacity-100"}`}>
            <Party people={s.party} align="end" />
          </div>
        )}
        {s.stats && (
          <p
            className={`m-0 whitespace-pre text-right font-mono text-frost-soft text-xs tabular-nums ${shadow}`}
          >
            {s.stats}
          </p>
        )}
      </div>
      <p className="sr-only" role="status">
        {s.area ? `${s.area.name}, ${s.area.ru}` : ""}
      </p>
      {s.area && <AreaName key={s.area.key} name={s.area.name} ru={s.area.ru} />}
      {/* (stepping up over the belt while it shows: style.css) */}
      <div className="hud-subs absolute inset-x-0 bottom-[228px] flex flex-col items-center gap-3 px-6 lg:bottom-9 lg:px-[300px]">
        {box && <Box box={box} pictures={s.pictures} out={boxOut} />}
        {line && <Line key={line.key} who={line.who} voice={line.voice} text={line.text} out={lineOut} />}
      </div>
      <div className="absolute bottom-6 left-6 flex flex-col items-start gap-2.5">
        <Feed />
        <Minimap />
      </div>
      <Belt />
      <Tip />
      <Talk />
      <Hint />
      <Pickups />
      <Actions />
    </div>
  );
}

const METERS: {
  key: keyof Vitals;
  label: string;
  /** the meter's colour (DESIGN.md tokens) */
  color: string;
  shows: (x: number) => boolean;
}[] = [
  { key: "health", label: "Vida", color: "var(--color-health)", shows: (x) => x < 0.995 },
  { key: "stamina", label: "Fôlego", color: "var(--color-stamina)", shows: (x) => x < 0.995 },
  { key: "warmth", label: "Calor", color: "var(--color-warmth)", shows: (x) => x < 0.995 },
  { key: "rad", label: "Radiação", color: "var(--color-rad)", shows: (x) => x > 0.005 },
  // hunger and thirst only speak up once they're more than half gone
  { key: "food", label: "Comida", color: "var(--color-food)", shows: (x) => x < 0.5 },
  { key: "water", label: "Água", color: "var(--color-water)", shows: (x) => x < 0.5 },
];

/**
 * The status bars top-left (GTA VI's): the meter's glyph in its colour, a segmented bar of it, and
 * a notch where it turns dangerous; each shown while it isn't at rest. A meter running low breathes;
 * a falling one leaves a pale trail behind it for a moment, so a loss is seen as it happens.
 */
function Status({ v, peek }: { v: Vitals; peek: boolean }) {
  return (
    // (the shadow on the list, so it doesn't fight the rows' blurred entrance over `filter`)
    <ul
      className="absolute top-5 left-6 m-0 flex list-none flex-col gap-2 p-0 drop-shadow-[0_1px_2px_rgb(0_0_0/0.8)]"
      aria-label="Estado"
    >
      {METERS.map((m) => {
        const x = v[m.key];
        const on = peek || m.shows(x);
        const low = m.key === "rad" ? x > 0.7 : x < 0.25;
        // losing the warmth: the flame goes out to a snowflake and the bar frosts over
        const freezing = m.key === "warmth" && x < 0.35;
        const color = freezing ? "var(--color-frost)" : m.color;
        return (
          <li
            key={m.key}
            className={`hud-in flex items-center gap-2.5 ${on ? "" : "is-out"}`}
            style={{ color }}
            aria-hidden={!on}
          >
            <span className={low ? "hud-low" : ""}>
              <Glyph name={freezing ? "freezing" : m.key} size={16} />
            </span>
            <span className="sr-only">
              {m.label} {Math.round(x * 100)}%{freezing ? ", congelando" : ""}
            </span>
            <span className="relative block h-[6px] w-[150px]">
              <span className="inv-meter absolute inset-0 bg-current opacity-25" />
              {/* the trail: the last value, catching up a moment later */}
              <span className="inv-meter absolute inset-0 overflow-hidden">
                <i
                  className="absolute inset-y-0 left-0 block w-full origin-left bg-frost/60 transition-transform delay-300 duration-1000 ease-out"
                  style={{ transform: `scaleX(${x})` }}
                />
                <i
                  className="absolute inset-y-0 left-0 block w-full origin-left bg-current transition-transform duration-300 ease-out"
                  style={{ transform: `scaleX(${x})` }}
                />
              </span>
              <i
                className="absolute -top-[3px] block h-3 w-px bg-frost/70"
                style={{ left: m.key === "rad" ? "70%" : "25%" }}
              />
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** Lines above the radar that come in out of a blur and go back into it; a repeat counts up. */
function Feed() {
  const { notes } = useUI();
  return (
    <ul className="m-0 flex list-none flex-col items-start gap-1 p-0" aria-live="polite">
      {notes.map((n) => (
        <li
          key={n.id}
          className={`hud-in flex items-center gap-2.5 font-display text-[15px] tracking-[0.04em] ${shadow} ${n.out ? "is-out" : ""} ${n.tone === "warm" ? "text-amber" : n.tone === "cold" ? "text-frost-soft" : "text-frost"}`}
        >
          {n.text}
          {n.n > 1 && <span className="font-semibold text-frost-soft tabular-nums">×{n.n}</span>}
        </li>
      ))}
    </ul>
  );
}

const MW = 264,
  MH = 172,
  // the map's pixels per metre on screen, and where you stand in the frame (a little low, to see ahead)
  SCALE = 0.62,
  CX = MW / 2,
  CY = MH * 0.6,
  WORLD = 2048 * SCALE;

/** Where a map point lands in the minimap's frame, turned with you; clamped to the edge when outside. */
function place(u: number, v: number, inset: number) {
  const { me } = ui.live;
  const dx = (u - me.u) * WORLD,
    dy = (v - me.v) * WORLD;
  const c = Math.cos(-me.heading),
    s = Math.sin(-me.heading);
  let x = dx * c - dy * s,
    y = dx * s + dy * c;
  const hx = (x < 0 ? CX : MW - CX) - inset,
    hy = (y < 0 ? CY : MH - CY) - inset;
  const k = Math.min(1, hx / Math.max(Math.abs(x), 1e-3), hy / Math.max(Math.abs(y), 1e-3));
  x *= k;
  y *= k;
  return [CX + x, CY + y, k < 1] as const;
}

/**
 * The radar (GTA VI's): frosted glass, the district turning with you, north on the rim; home, where
 * you're headed and your marker as pins held to the rim when they're off it, the party as their
 * initials, and the things lying about near you as their badges; the distance to where you're headed
 * at the top.
 */
function Minimap() {
  const { mapImage, party, lying, objective } = useUI();
  useTick(100);
  const sheet = useRef<HTMLDivElement>(null),
    north = useRef<HTMLSpanElement>(null),
    goal = useRef<HTMLSpanElement>(null),
    home = useRef<HTMLSpanElement>(null),
    mark = useRef<HTMLSpanElement>(null),
    dist = useRef<HTMLSpanElement>(null),
    dots = useRef(new Map<string, HTMLSpanElement>()),
    things = useRef(new Map<number, HTMLSpanElement>());
  useFrame(() => {
    const { me, others, goal: g, home: h, marker: m } = ui.live;
    if (home.current) {
      const [x, y] = place(h.u, h.v, 12);
      home.current.style.transform = `translate(${x}px, ${y}px)`;
    }
    if (mark.current) {
      const [x, y] = place(m.u, m.v, 12);
      mark.current.style.transform = `translate(${x}px, ${y}px)`;
      mark.current.style.opacity = m.on ? "1" : "0";
    }
    for (const l of lying) {
      const el = things.current.get(l.i);
      if (!el) continue;
      const [x, y, out] = place(l.u, l.v, 0);
      el.style.transform = `translate(${x}px, ${y}px)`;
      el.style.opacity = out ? "0" : "1";
    }
    if (sheet.current)
      sheet.current.style.transform = `translate(${CX}px, ${CY}px) rotate(${-me.heading}rad) translate(${-me.u * WORLD}px, ${-me.v * WORLD}px)`;
    if (north.current) {
      // north rides an ellipse inside the frame, so it never sits on the distance in the corner
      const dx = Math.sin(-me.heading),
        dy = -Math.cos(-me.heading);
      const rx = CX - 14,
        ry = dy < 0 ? CY - 14 : MH - CY - 14;
      const t = 1 / Math.hypot(dx / rx, dy / ry);
      north.current.style.transform = `translate(${CX + dx * t}px, ${CY + dy * t}px)`;
    }
    if (goal.current) {
      const [x, y] = place(g.u, g.v, 10);
      goal.current.style.transform = `translate(${x}px, ${y}px)`;
    }
    if (dist.current) {
      const t = g.dist < 1000 ? `${Math.round(g.dist / 10) * 10} m` : `${(g.dist / 1000).toFixed(1)} km`;
      if (dist.current.textContent !== t) dist.current.textContent = t;
    }
    for (const o of others) {
      const el = dots.current.get(o.id);
      if (!el) continue;
      const [x, y] = place(o.u, o.v, 12);
      el.style.transform = `translate(${x}px, ${y}px)`;
    }
  });
  const seeds = new Map(party.map((p) => [p.id, p.seed]));
  const pin = "absolute top-0 left-0 -mt-[11px] -ml-[11px]";
  return (
    <div
      className="relative overflow-hidden rounded-[2px] border border-rule bg-soot/55 shadow-[0_6px_30px_rgb(0_0_0/0.35)] backdrop-blur-sm"
      style={{ width: MW, height: MH }}
      aria-hidden="true"
    >
      {mapImage && (
        <div
          ref={sheet}
          className="absolute top-0 left-0 origin-top-left opacity-80"
          style={{ width: WORLD, height: WORLD }}
        >
          <img src={mapImage} alt="" className="block size-full" />
        </div>
      )}
      {lying.map((l) => (
        <span
          key={l.i}
          ref={(el) => {
            if (el) things.current.set(l.i, el);
            else things.current.delete(l.i);
          }}
          className="absolute top-0 left-0 -mt-[7px] -ml-[7px] text-frost opacity-0 drop-shadow-[0_1px_2px_rgb(0_0_0/0.9)]"
        >
          <Glyph name={l.kind} size={14} />
        </span>
      ))}
      <span ref={home} className={pin}>
        <Place kind="fire" size={22} color="var(--color-ember)" />
      </span>
      {ui.live.others.map((o) => (
        <span
          key={o.id}
          ref={(el) => {
            if (el) dots.current.set(o.id, el);
            else dots.current.delete(o.id);
          }}
          className="absolute top-0 left-0 -mt-[11px] -ml-[11px]"
        >
          <Initials name={o.name} color={partyColor(seeds.get(o.id) ?? o.seed)} size={22} />
        </span>
      ))}
      <span ref={goal} className={`${pin} ${objective ? "" : "opacity-0"}`}>
        <Place kind="goal" size={22} color="var(--color-amber)" />
      </span>
      {/* your marker over everything else: it's where the distance at the top is to */}
      <span ref={mark} className={`${pin} opacity-0`}>
        <Place kind="marker" size={22} />
      </span>
      <span
        ref={north}
        className={`absolute top-0 left-0 -mt-2 -ml-1 font-display font-semibold text-[11px] text-frost ${shadow}`}
      >
        N
      </span>
      {/* you: a white arrow, always pointing up the screen */}
      <svg
        viewBox="-8 -8 16 16"
        aria-hidden="true"
        className="absolute size-4 -translate-x-1/2 -translate-y-1/2 drop-shadow-[0_1px_3px_rgb(0_0_0/0.8)]"
        style={{ left: CX, top: CY }}
      >
        <path d="M0 -7 L6 6 L0 3 L-6 6 Z" fill="#e9eef2" stroke="#0b0d10" strokeWidth="1.2" />
      </svg>
      <span
        className={`absolute top-2 left-2.5 flex items-center gap-1.5 font-display font-semibold text-[12px] text-frost tabular-nums tracking-wide ${shadow}`}
      >
        <i className={`block size-1.5 rotate-45 ${ui.live.marker.on ? "bg-frost" : "bg-amber"}`} />
        <span ref={dist} />
      </span>
    </div>
  );
}

/** A place being searched: its name, what's still in it, and what the keys do. */
function Box({
  box,
  pictures,
  out,
}: {
  box: NonNullable<ReturnType<typeof ui.get>["box"]>;
  pictures: Record<string, string>;
  out: boolean;
}) {
  return (
    <section
      className={`hud-in tip-box w-[min(460px,100%)] p-4 text-frost ${out ? "is-out" : ""}`}
      aria-label={box.title}
    >
      <header className="mb-3 flex items-baseline justify-between gap-3 border-rule border-b pb-2">
        <h2 className="m-0 font-display font-semibold text-base uppercase tracking-[0.08em]">{box.title}</h2>
        <span className="font-display text-frost-soft text-xs uppercase tracking-[0.2em]" lang="ru">
          {box.ru}
        </span>
      </header>
      {box.items.length ? (
        <ul className="m-0 grid list-none grid-cols-2 gap-x-4 gap-y-2.5 p-0">
          {box.items.map((f, i) => {
            const k = KIND.get(f.kind);
            const src = itemSrc(f.kind) ?? pictures[`${f.kind}.${f.tone}`];
            return (
              // biome-ignore lint/suspicious/noArrayIndexKey: two of the same thing are told apart by place
              <li key={i} className="flex items-center gap-2.5">
                <span className="grid size-10 shrink-0 place-items-center">
                  {src ? (
                    <img src={src} alt="" className="max-h-10 max-w-10" />
                  ) : (
                    <Glyph name={f.kind} size={22} className="text-frost-soft" />
                  )}
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className="truncate font-display text-sm uppercase tracking-wide">
                    {k?.name ?? f.kind}
                  </span>
                  <span className="truncate text-frost-soft text-xs" lang="ru">
                    {k?.ru}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="m-0 text-frost-soft text-sm">Não sobrou nada que valha a pena levar.</p>
      )}
    </section>
  );
}

/** A line said (GTA VI's subtitles): who says it in their own colour (nobody, for what you see), and the words. */
function Line({ who, voice, text, out }: { who: string; voice: string; text: string; out: boolean }) {
  return (
    <p
      className={`hud-in m-0 max-w-[min(760px,100%)] text-balance text-center font-medium text-[19px] leading-snug [text-shadow:0_1px_3px_rgb(0_0_0/0.95),0_0_14px_rgb(0_0_0/0.7)] ${who ? "text-frost" : "text-frost-soft italic"} ${out ? "is-out" : ""}`}
    >
      {who && (
        <span className="mr-1.5 font-semibold" style={{ color: VOICES[voice] ?? "var(--color-amber)" }}>
          {who}:
        </span>
      )}
      {text}
    </p>
  );
}

/** The place you've entered: fades in over 1.2 s, holds, fades out over 1.4 s. */
function AreaName({ name, ru }: { name: string; ru: string }) {
  const [on, setOn] = useState(true);
  useEffect(() => {
    const b = setTimeout(() => setOn(false), 4700);
    return () => clearTimeout(b);
  }, []);
  return (
    <div
      aria-hidden="true"
      className={`absolute inset-x-0 top-[36%] flex flex-col items-center gap-3 px-6 text-center transition-opacity duration-[1400ms] ease-out starting:opacity-0 ${on ? "opacity-100" : "opacity-0"}`}
    >
      <p
        className={`m-0 font-display font-semibold text-[40px] text-frost uppercase leading-none tracking-[0.1em] sm:text-[52px] ${shadow}`}
      >
        {name}
      </p>
      <i className="block h-px w-[min(320px,70vw)] bg-[linear-gradient(90deg,transparent,rgb(233_238_242/0.7),transparent)]" />
      <p
        className={`m-0 font-display text-base text-frost-soft uppercase tracking-[0.3em] ${shadow}`}
        lang="ru"
      >
        {ru}
      </p>
    </div>
  );
}
