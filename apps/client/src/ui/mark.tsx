// The mark and the wordmark (DESIGN.md, The mark). The mark is the flash as the district sees it: the
// Column standing over the northern ridge, its top spreading into the overcast, in a ring; lit, the
// fires under it glow ember (the one hot colour, as everywhere: ember is the Column). In the name it
// takes the place of the O: ZIM, the mark, VYE, in flat condensed capitals tracked wide. One set of
// paths, 100 x 100, for the title, the menu and the tab's icon.
import { type CSSProperties, useId } from "react";

type Part = {
  /** its class is `emblem-<name>` (the intro animates them one by one) */
  name: string;
  d: string;
  /** drawn as a line this wide, not filled */
  stroke?: number;
};

export const PARTS: Part[] = [
  // the ring, from north round to north again
  { name: "ring", d: "M50 8A42 42 0 1 1 50 92A42 42 0 1 1 50 8", stroke: 3.2 },
  // the Column: a wavering trunk out of the fires behind the ridge, the top spreading into an anvil
  {
    name: "column",
    d: "M45.6 58C45 51 47.2 46 45.8 40.5C44.9 36.5 46.4 33.6 44.6 31.4C39.8 33 32.6 32.8 28.8 30C24.6 27 26.2 21.8 30.8 21.6C32 16.4 38.6 14.4 42.8 17C45.4 12.6 54.6 12.6 57.2 17C61.4 14.4 68 16.4 69.2 21.6C73.8 21.8 75.4 27 71.2 30C67.4 32.8 60.2 33 55.4 31.4C53.6 33.6 55.1 36.5 54.2 40.5C52.8 46 55 51 54.4 58Z",
  },
  // the northern ridge, in front of it, down to the ring
  {
    name: "land",
    d: "M13.6 64L20 59.5L25 61.5L32 54L38 58.5L44 55.5L50 57.2L56 55.5L62 58.2L68 52.5L75 59L80 57.2L86.4 64A39 39 0 0 1 13.6 64Z",
  },
];

/**
 * The mark in the current text colour. `lit`: the fires under the Column glow ember and the
 * Column's foot takes their light.
 */
export function Emblem({ className = "", lit = false }: { className?: string; lit?: boolean }) {
  // (an id fit for url(#...): React's own has characters that need escaping there)
  const id = `m${useId().replace(/[^\w-]/g, "")}`;
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" className={className}>
      {lit && (
        <defs>
          <radialGradient id={`${id}g`} cx="50" cy="57" r="22" gradientUnits="userSpaceOnUse">
            <stop offset="0" style={{ stopColor: "var(--color-amber)", stopOpacity: 0.9 }} />
            <stop offset="0.45" style={{ stopColor: "var(--color-ember)", stopOpacity: 0.45 }} />
            <stop offset="1" style={{ stopColor: "var(--color-ember)", stopOpacity: 0 }} />
          </radialGradient>
          <linearGradient id={`${id}c`} x1="0" y1="58" x2="0" y2="13" gradientUnits="userSpaceOnUse">
            <stop offset="0" style={{ stopColor: "var(--color-ember)" }} />
            <stop offset="0.4" stopColor="currentColor" />
          </linearGradient>
        </defs>
      )}
      {lit && <circle className="emblem-glow" cx="50" cy="57" r="22" fill={`url(#${id}g)`} />}
      {PARTS.map((p) =>
        p.stroke ? (
          <path
            key={p.name}
            className={`emblem-${p.name}`}
            d={p.d}
            fill="none"
            stroke="currentColor"
            strokeWidth={p.stroke}
            pathLength={1}
          />
        ) : (
          <path
            key={p.name}
            className={`emblem-${p.name}`}
            d={p.d}
            fill={lit && p.name === "column" ? `url(#${id}c)` : "currentColor"}
          />
        ),
      )}
    </svg>
  );
}

/** One side of the name; `--d` is each letter's distance from the mark (the intro staggers by it). */
function Side({ text, left }: { text: string; left: boolean }) {
  return [...text].map((ch, i) => (
    <span
      // biome-ignore lint/suspicious/noArrayIndexKey: a fixed word
      key={i}
      className="wm-letter"
      style={{ "--d": left ? text.length - 1 - i : i } as CSSProperties}
    >
      {ch}
    </span>
  ));
}

/** ZIM, the mark, VYE, sized by the font size it's given (DESIGN.md, The mark). */
export function Wordmark({ className = "", lit = false }: { className?: string; lit?: boolean }) {
  return (
    <h1 aria-label="Zimovye" className={`wordmark m-0 flex items-baseline ${className}`}>
      <Side text="ZIM" left />
      <Emblem className="wm-o" lit={lit} />
      <Side text="VYE" left={false} />
    </h1>
  );
}

/** Puts the mark on the browser tab: frost on a soot tile, the Column's foot in ember. */
export function setIcon() {
  const body = PARTS.map((p) =>
    p.stroke
      ? `<path d="${p.d}" fill="none" stroke="#e9eef2" stroke-width="${p.stroke + 1.4}"/>`
      : `<path d="${p.d}" fill="${p.name === "column" ? "url(#c)" : "#e9eef2"}"/>`,
  ).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="c" x1="0" y1="58" x2="0" y2="13" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#ff7a2f"/><stop offset="0.45" stop-color="#e9eef2"/></linearGradient></defs><rect width="100" height="100" rx="20" fill="#0b0d10"/>${body}</svg>`;
  const link =
    document.querySelector<HTMLLinkElement>("link[rel=icon]") ??
    document.head.appendChild(Object.assign(document.createElement("link"), { rel: "icon" }));
  link.href = `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
