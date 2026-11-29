// Our own icons (DESIGN.md, HUD), drawn in code in one 1.5 px stroke on a 24 grid, square-capped
// like a draughtsman's pen, each centred in the same 18 px live area so they sit level in a row.
// Places stand in a rhombus, the way Soviet topographic sheets frame their symbols; a key is a small
// stamped plate. Colours come from the palette only: frost, ember for fire and danger, the meters'.
import type { ReactNode } from "react";

/** The radiation trefoil: three blades round a hub. */
const TREFOIL = [90, 210, 330]
  .map((a) => {
    const p = (r: number, d: number) => {
      const t = ((a + d) * Math.PI) / 180;
      return `${(12 + r * Math.cos(t)).toFixed(2)} ${(12 - r * Math.sin(t)).toFixed(2)}`;
    };
    return `M${p(3.4, -30)}L${p(8.8, -30)}A8.8 8.8 0 0 1 ${p(8.8, 30)}L${p(3.4, 30)}A3.4 3.4 0 0 0 ${p(3.4, -30)}Z`;
  })
  .join("");

const FLAME =
  "M12 3c3.2 4 5.5 6.6 5.5 10.6a5.5 5.5 0 0 1-11 0c0-2.3 1-3.7 2.3-4.7 0 2.1 1 3.3 2.2 3.3C11 9 9.9 7 12 3Z";

/** Each glyph's strokes on the 24 grid. */
const PATHS: Record<string, ReactNode> = {
  // things
  rubles: (
    <>
      <path d="M3 7h18v10H3Z" />
      <circle cx="12" cy="12" r="2.5" />
      <path d="M6.5 10v4M17.5 10v4" />
    </>
  ),
  cartridges: (
    <path d="M4.5 21v-8.5l2-5 2 5V21ZM10 21v-8.5l2-5 2 5V21ZM15.5 21v-8.5l2-5 2 5V21ZM4.5 18h4M10 18h4M15.5 18h4" />
  ),
  item_tin: (
    <>
      <ellipse cx="12" cy="5.5" rx="6.5" ry="2.2" />
      <path d="M5.5 5.5v13a6.5 2.2 0 0 0 13 0v-13M5.5 10a6.5 2.2 0 0 0 13 0M5.5 14.5a6.5 2.2 0 0 0 13 0" />
    </>
  ),
  item_matches: (
    <>
      <path d="M3.5 12h17v8h-17ZM3.5 15h17M11 12l4.2-7" />
      <circle cx="16" cy="3.9" r="1.4" />
    </>
  ),
  letter: <path d="M3 6h18v12H3ZM3 6l9 7 9-7" />,
  photo: <path d="M4 3.5h16v17H4ZM6.5 6h11v9.5h-11ZM6.5 13.5l3.5-3.5 3 3 1.5-1.5 3 3" />,
  hand_lantern: (
    <path d="M8.5 6.5C8.5 3 15.5 3 15.5 6.5M8.5 6.5h7l1 2h-9ZM9 8.5c-2 2.6-2 6.4 0 9h6c2-2.6 2-6.4 0-9M6.5 17.5h11l-1 3.5h-9ZM12 11.2c-.9 1.1-.9 2.4 0 3.5.9-1.1.9-2.4 0-3.5Z" />
  ),
  item_bread: (
    <path d="M3.5 14c0-4.4 3.8-7.5 8.5-7.5s8.5 3.1 8.5 7.5v3.5h-17ZM8.5 9l-1.2 3.5M12.6 8.5l-1.2 3.5M16.7 9.5l-1.2 3.5" />
  ),
  item_bandage: (
    <>
      <ellipse cx="8" cy="12" rx="3.5" ry="6.5" />
      <ellipse cx="8" cy="12" rx="1.2" ry="2.3" />
      <path d="M8 5.5h8M8 18.5h8M16 5.5a3.5 6.5 0 0 1 0 13M15 18.5c1 1.6 2.8 2.5 5.5 2.5" />
    </>
  ),
  item_compass: (
    <>
      <circle cx="12" cy="13" r="7.5" />
      <path d="M12 7.5 14 13l-2 5.5-2-5.5ZM12 3.5v2" />
    </>
  ),
  item_pickles: <path d="M7.5 3h9v3.5h-9ZM6 6.5h12V21H6ZM9.8 10v7.5M14.2 9.5v7" />,
  item_potato: (
    <>
      <path d="M4.5 13c0-4.7 3.7-8 8-8s7 2.6 7 5.8-1.7 8-7 8.9S4.5 17.7 4.5 13Z" />
      <path d="M9.5 11h.01M14 9h.01M14.5 14.5h.01" />
    </>
  ),
  item_antibiotics: <path d="M9 3h6v2.5H9ZM8.5 5.5h7l1 2.5V21h-9V8ZM7.5 11h9v6h-9ZM12 12.5v3M10.5 14h3" />,
  hand: <path d="M10.5 21v-5L7 11.6l1.4-1.4 3.1 2.8V7a2.75 2.75 0 0 1 5.5 0v9l-1 5Z" />,
  pack: <path d="M6 9.5a6 6 0 0 1 12 0V21H6ZM6 13h12M9.5 16h5v3h-5ZM10 4V3h4v1" />,
  // places, after the topographic sheet's conventions
  mine: <path d="M6 18 16.5 7.5M18 18 7.5 7.5M14 5l5 5M5 10l5-5" />,
  ruin: <path d="M5 13V5h9M19 11v8h-9" />,
  well: (
    <>
      <circle cx="12" cy="12" r="6" />
      <circle cx="12" cy="12" r="1" fill="currentColor" />
    </>
  ),
  fire: <path d={FLAME} />,
  house: <path d="M5 20v-9l7-6 7 6v9ZM10 20v-5h4v5" />,
  goal: (
    <>
      <path d="M12 4 20.5 19h-17Z" />
      <circle cx="12" cy="14" r="1" fill="currentColor" />
    </>
  ),
  marker: <path d="M7.5 21V3.5M7.5 4H18l-3 4 3 4H7.5" />,
  // the body's meters
  health: <path d="M3 12h4l2-5 3 10 2-5h7" />,
  stamina: <path d="M3.5 8.5H14a2.5 2.5 0 1 0-2.5-2.5M3.5 12.5H18a2.5 2.5 0 1 1-2.5 2.5M3.5 16.5h7" />,
  warmth: <path d={FLAME} />,
  freezing: (
    <path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9M10 4.5l2 2 2-2M10 19.5l2-2 2 2M4 10.5l2.7-.7-.7-2.7M20 13.5l-2.7.7.7 2.7M4 13.5l2.7.7-.7 2.7M20 10.5l-2.7-.7.7-2.7" />
  ),
  rad: (
    <>
      <path d={TREFOIL} />
      <circle cx="12" cy="12" r="1.4" />
    </>
  ),
  food: <path d="M3.5 11.5h17a8.5 8.5 0 0 1-17 0ZM9.5 4v3.5M14.5 4v3.5" />,
  water: <path d="M12 3c3 4.6 6.2 7.6 6.2 11.3a6.2 6.2 0 0 1-12.4 0C5.8 10.6 9 7.6 12 3Z" />,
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
      strokeMiterlimit={4}
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      {PATHS[name] ?? PATHS.pack}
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

/** The Cyrillic on the same key of a Soviet ЙЦУКЕН keyboard. */
const RU: Record<string, string> = {
  Q: "Й",
  W: "Ц",
  E: "У",
  R: "К",
  T: "Е",
  Y: "Н",
  U: "Г",
  I: "Ш",
  O: "Щ",
  P: "З",
  A: "Ф",
  S: "Ы",
  D: "В",
  F: "А",
  G: "П",
  H: "Р",
  J: "О",
  K: "Л",
  L: "Д",
  Z: "Я",
  X: "Ч",
  C: "С",
  V: "М",
  B: "И",
  N: "Т",
  M: "Ь",
};

/**
 * A key as a quiet keycap of a Soviet terminal: the Latin letter, the Cyrillic of the same key small
 * in its corner; `hold` (0..1) runs a line round its edge while it's held.
 */
export function Plate({ k, hold }: { k: string; hold?: number }) {
  return (
    <kbd className="plate" data-ru={RU[k]}>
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

/** The glyphs by group, for the board. */
export const GROUPS = {
  things: [
    "hand_lantern",
    "item_matches",
    "item_bread",
    "item_tin",
    "item_pickles",
    "item_potato",
    "item_bandage",
    "item_antibiotics",
    "item_compass",
    "rubles",
    "cartridges",
    "letter",
    "photo",
    "hand",
    "pack",
  ],
  places: ["fire", "house", "well", "mine", "ruin", "goal", "marker"],
  meters: ["health", "stamina", "warmth", "freezing", "rad", "food", "water"],
};
