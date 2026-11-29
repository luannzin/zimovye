// Our own icons (DESIGN.md, The interface's materials), drawn in code in one 1.5 px stroke on a 24
// grid, square-capped like a draughtsman's pen. Things sit in a square plate with one corner cut;
// places in a rhombus, the way Soviet topographic sheets frame their symbols; a key is a small
// stamped plate. Colours come from the palette only: frost, ember for fire and danger, the meters'.
import type { ReactNode } from "react";

const TREFOIL = [90, 210, 330]
  .map((a) => {
    const p = (r: number, d: number) => {
      const t = ((a + d) * Math.PI) / 180;
      return `${(12 + r * Math.cos(t)).toFixed(2)} ${(12 - r * Math.sin(t)).toFixed(2)}`;
    };
    return `M${p(3.2, -30)}L${p(8.5, -30)}A8.5 8.5 0 0 1 ${p(8.5, 30)}L${p(3.2, 30)}A3.2 3.2 0 0 0 ${p(3.2, -30)}Z`;
  })
  .join("");

/** Each glyph's strokes on the 24 grid. */
const PATHS: Record<string, ReactNode> = {
  // things
  rubles: (
    <>
      <rect x="3" y="6.5" width="18" height="11" />
      <circle cx="12" cy="12" r="2.4" />
      <path d="M6.5 9.5v5M17.5 9.5v5" />
    </>
  ),
  cartridges: (
    <path d="M6.5 20.5V11L8.5 6.5 10.5 11v9.5ZM13.5 20.5V11l2-4.5 2 4.5v9.5ZM6.5 17.5h4M13.5 17.5h4" />
  ),
  item_tin: (
    <>
      <ellipse cx="12" cy="6.5" rx="6" ry="2" />
      <path d="M6 6.5v11a6 2 0 0 0 12 0v-11M6 10.5a6 2 0 0 0 12 0" />
    </>
  ),
  item_matches: (
    <>
      <rect x="4" y="11" width="16" height="9" />
      <path d="M4 14h16M13.5 11 17 4.8" />
      <circle cx="17.6" cy="3.8" r="1.2" />
    </>
  ),
  letter: <path d="M3 6.5h18v11H3ZM3 6.5l9 6.5 9-6.5" />,
  photo: <path d="M4 4h16v16H4ZM6.5 6.5h11v9h-11ZM6.5 13.5l3.5-3.5 3 3 1.5-1.5 3 3" />,
  hand_lantern: (
    <path d="M8.5 5.5a3.5 2.5 0 0 1 7 0M8 6.5h8l-1 2H9ZM9 8.5c-2 2.5-2 7 0 9.5h6c2-2.5 2-7 0-9.5M7 18h10v2.5H7ZM12 11c-1 1.3-1 2.7 0 4 1-1.3 1-2.7 0-4Z" />
  ),
  item_bread: <path d="M4 15.5c0-4.5 3.6-7.5 8-7.5s8 3 8 7.5v3H4ZM9 10.5l-1 3M13 10l-1 3M17 11l-1 3" />,
  item_bandage: (
    <>
      <circle cx="8.5" cy="12" r="5" />
      <circle cx="8.5" cy="12" r="1.6" />
      <path d="M8.5 7H21v10H8.5" />
    </>
  ),
  item_compass: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 6.5 14 12l-2 5.5-2-5.5ZM12 3v1.5" />
    </>
  ),
  item_pickles: <path d="M7 4h10v3.5H7ZM6 7.5h12V21H6ZM10 11v6.5M14 10v7" />,
  item_potato: (
    <>
      <path d="M5.5 13c0-4.5 3.5-7.5 7.5-7.5s5.5 2.5 5.5 5.5-1.5 7.5-6.5 8.5-6.5-2-6.5-6.5Z" />
      <path d="M10 11h.01M14 9.5h.01M13.5 15h.01" />
    </>
  ),
  item_antibiotics: <path d="M9 3h6v3H9ZM9.5 6h5v15h-5ZM9.5 11.5h5M12 14v4M10 16h4" />,
  hand: <path d="M8.5 21v-5L5 11.6 6.4 10.2 9.5 13V7a2.75 2.75 0 0 1 5.5 0v9l-1 5Z" />,
  pack: <path d="M6 9.5a6 6 0 0 1 12 0V21H6ZM6 13h12M9.5 16h5v3h-5ZM10 4.5V3h4v1.5" />,
  // places, after the topographic sheet's conventions
  mine: <path d="M6 18 16.5 7.5M18 18 7.5 7.5M14 5l5 5M5 10l5-5" />,
  ruin: <path d="M5 13V5h9M19 11v8h-9" />,
  well: (
    <>
      <circle cx="12" cy="12" r="6" />
      <circle cx="12" cy="12" r="1" fill="currentColor" />
    </>
  ),
  fire: (
    <path d="M12 3.5c3 4 5.5 6.5 5.5 10.5a5.5 5.5 0 0 1-11 0c0-2.2 1-3.5 2.2-4.5 0 2 1 3.2 2.2 3.2 0-3.2-1.1-5.2 1.1-9.2Z" />
  ),
  house: <path d="M5 20v-9l7-6 7 6v9ZM10 20v-5h4v5" />,
  goal: (
    <>
      <path d="M12 4.5 20 18.5H4Z" />
      <circle cx="12" cy="13.5" r="1" fill="currentColor" />
    </>
  ),
  marker: <path d="M7 21V3.5M7 4h10l-3 4 3 4H7" />,
  // the body's meters
  health: <path d="M3 12h4l2-5 3 10 2-5h7" />,
  stamina: <path d="M4 9h10a2.5 2.5 0 1 0-2.5-2.5M4 13h14a2.5 2.5 0 1 1-2.5 2.5M4 17h7" />,
  warmth: (
    <path d="M12 3.5c3 4 5.5 6.5 5.5 10.5a5.5 5.5 0 0 1-11 0c0-2.2 1-3.5 2.2-4.5 0 2 1 3.2 2.2 3.2 0-3.2-1.1-5.2 1.1-9.2Z" />
  ),
  freezing: (
    <path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9M10 4.5l2 2 2-2M10 19.5l2-2 2 2M4 10.5l2.7-.7-.7-2.7M20 13.5l-2.7.7.7 2.7M4 13.5l2.7.7-.7 2.7M20 10.5l-2.7-.7.7-2.7" />
  ),
  rad: (
    <>
      <path d={TREFOIL} />
      <circle cx="12" cy="12" r="1.3" />
    </>
  ),
  food: <path d="M4 11h16a8 8 0 0 1-16 0ZM9.5 4v3.5M14.5 4v3.5" />,
  water: <path d="M12 3.5c3 4.5 6 7.5 6 11a6 6 0 0 1-12 0c0-3.5 3-6.5 6-11Z" />,
};

/** A glyph on its own (24 grid), in the current colour. Unknown kinds draw the pack. */
export function Glyph({
  name,
  size = 24,
  className = "",
}: {
  name: string;
  size?: number;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      {PATHS[name] ?? PATHS.pack}
    </svg>
  );
}

/** A thing: its glyph in a square plate with the top right corner cut off. */
export function Thing({ kind, size = 28, color }: { kind: string; size?: number; color?: string }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true" className="shrink-0">
      <path d="M1 1h23.5L31 7.5V31H1Z" fill="rgb(11 13 16 / 0.72)" stroke="rgb(233 238 242 / 0.4)" />
      <g
        transform="translate(6 6) scale(0.8333)"
        fill="none"
        stroke={color ?? "var(--color-frost)"}
        strokeWidth={1.8}
        strokeLinecap="square"
      >
        {PATHS[kind] ?? PATHS.pack}
      </g>
    </svg>
  );
}

/** A place: its sign in a rhombus, as the topographic sheet frames them. */
export function Place({ kind, size = 26, color }: { kind: string; size?: number; color?: string }) {
  const c = color ?? "var(--color-frost)";
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true" className="shrink-0">
      <path d="M16 1.2 30.8 16 16 30.8 1.2 16Z" fill="rgb(11 13 16 / 0.82)" stroke={c} strokeWidth={1.5} />
      <g
        transform="translate(9.2 9.2) scale(0.5667)"
        fill="none"
        stroke={c}
        strokeWidth={2.4}
        strokeLinecap="square"
      >
        {PATHS[kind] ?? PATHS.house}
      </g>
    </svg>
  );
}

/** A key as a small stamped plate; `hold` (0..1) runs a line round its edge while it's held. */
export function Plate({ k, hold, dark }: { k: string; hold?: number; dark?: boolean }) {
  return (
    <kbd className={`plate ${dark ? "plate-dark" : ""}`}>
      {k}
      {hold !== undefined && hold > 0 && (
        <svg className="plate-hold" viewBox="0 0 10 10" preserveAspectRatio="none" aria-hidden="true">
          <rect
            x="0.5"
            y="0.5"
            width="9"
            height="9"
            pathLength={1}
            strokeDasharray={`${hold} 1`}
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      )}
    </kbd>
  );
}

/** Every glyph's name, for the board. */
export const GLYPHS = Object.keys(PATHS);
