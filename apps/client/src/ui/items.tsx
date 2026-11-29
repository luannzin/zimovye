// The things you carry, drawn as illustrations (after GTA VI's item art): flat cel-shaded colour,
// a shadow side and a highlight, a dark outline, on a 64 grid. Drawn in code like everything else;
// the worn gear has its rendered pictures (gfx/wanderers.ts `portraits`), these are the small things.
import type { ReactNode } from "react";
import { Glyph } from "./glyphs";

const O = "#17191c";
/** an outlined shape's stroke */
const S = { stroke: O, strokeWidth: 2.2, strokeLinejoin: "round", strokeLinecap: "round" } as const;
/** a line drawn on a shape */
const line = (color: string, w = 1.5, opacity = 1) =>
  ({ fill: "none", stroke: color, strokeWidth: w, strokeLinecap: "round", opacity }) as const;

/** One brass round, standing at x. */
const round = (x: number, y = 0) => (
  <g key={x} transform={`translate(${x} ${y})`}>
    <path d="M0 30h10v24H0Z" fill="#d9a845" />
    <path d="M7 30h3v24H7Z" fill="#a97c27" />
    <path d="M2.5 32v18" {...line("#f3d58a")} />
    <path d="M-0.5 51h11v3.5h-11Z" fill="#8a6420" {...S} strokeWidth={1.6} />
    <path d="M0 30h10v21H0Z" fill="none" {...S} />
    <path d="M2 30c0-9 3-15 3-15s3 6 3 15Z" fill="#c26f3a" {...S} />
    <path d="M5.8 18c1.2 3.5 1.9 7.5 2 12H6Z" fill="#9a5328" />
  </g>
);

const ART: Record<string, ReactNode> = {
  hand_lantern: (
    <>
      <path d="M21 21C21 6 43 6 43 21" fill="none" {...S} strokeWidth={2.6} />
      <path d="M29 14h6v4h-6Z" fill="#6f7d45" {...S} strokeWidth={1.8} />
      <path d="M23 18h18l4 6H19Z" fill="#6f7d45" />
      <path d="M35 18h6l4 6h-8Z" fill="#535e33" />
      <path d="M23 18h18l4 6H19Z" fill="none" {...S} />
      <path d="M21 24c-7 6-7 18 0 24h22c7-6 7-18 0-24Z" fill="#ffd27a" {...S} />
      <ellipse cx="32" cy="37" rx="9" ry="10" fill="#fff0c2" />
      <path d="M32 29c-3.5 4.5-3.5 9 0 13 3.5-4 3.5-8.5 0-13Z" fill="#ff8a2b" />
      <path d="M32 34c-1.4 2-1.4 4.5 0 6.5 1.4-2 1.4-4.5 0-6.5Z" fill="#fff6d6" />
      <path d="M21.5 30c-1.7 4-1.7 8 0 12" {...line("#ffffff", 2, 0.75)} />
      <path d="M18 26v20M46 26v20" fill="none" {...S} strokeWidth={2} />
      <path d="M15 48h34l-3 9H18Z" fill="#6f7d45" />
      <path d="M40 48h9l-3 9h-8Z" fill="#535e33" />
      <path d="M18.5 50.5H42" {...line("#8f9c5d")} />
      <path d="M15 48h34l-3 9H18Z" fill="none" {...S} />
    </>
  ),
  item_matches: (
    <>
      <path d="M8 30 38 21l19 6-30 9Z" fill="#e8dcc0" {...S} />
      <path d="M17 29.5 36 24l10 3.2L27 33Z" fill="#c4412f" />
      <path d="M22 30.2 37 26" {...line("#f3e9d0")} />
      <path d="M8 30 27 36v11L8 41Z" fill="#6e4a30" {...S} />
      <path d="M11 34.5 24 38.5" {...line("#8c6446", 1.2)} />
      <path d="M27 36 57 27v11l-30 9Z" fill="#b9392a" {...S} />
      <path d="M27 41.5 57 32.5" {...line("#e8dcc0", 2)} />
      <path d="M26 22 44 14" {...line(O, 5)} />
      <path d="M26 22 44 14" {...line("#e9c98f", 2.6)} />
      <ellipse
        cx="45.6"
        cy="13.2"
        rx="3"
        ry="2.4"
        transform="rotate(-24 45.6 13.2)"
        fill="#a8322a"
        {...S}
        strokeWidth={1.8}
      />
      <path d="M31 18 50 9" {...line(O, 5)} />
      <path d="M31 18 50 9" {...line("#e9c98f", 2.6)} />
      <ellipse
        cx="51.6"
        cy="8.2"
        rx="3"
        ry="2.4"
        transform="rotate(-25 51.6 8.2)"
        fill="#a8322a"
        {...S}
        strokeWidth={1.8}
      />
    </>
  ),
  item_bread: (
    <>
      <path d="M8 38c0-12 8-18 24-18s24 6 24 18v8c0 3.5-2 5-5.5 5h-37C10 51 8 49.5 8 46Z" fill="#c98b45" />
      <path d="M8 41h48v5c0 3.5-2 5-5.5 5h-37C10 51 8 49.5 8 46Z" fill="#94602b" />
      <path d="M10 33c1-8 8-12 22-12s21 4 22 12c-8-3-36-3-44 0Z" fill="#b4722f" />
      <path d="M19 24.5 15.5 31M31 22.5 27.5 30M43 24l-3.5 7" {...line("#f2cd8c", 3)} />
      <path d="M13 37c3-3 8-4 12-4" {...line("#e5b273", 2)} />
      <path
        d="M8 38c0-12 8-18 24-18s24 6 24 18v8c0 3.5-2 5-5.5 5h-37C10 51 8 49.5 8 46Z"
        fill="none"
        {...S}
      />
    </>
  ),
  item_bandage: (
    <>
      <path d="M40 46c4 7 10 10 19 8l-1-5c-7 1-12-1-14-5Z" fill="#ebe6db" {...S} />
      <path d="M20 18h24c5 0 8 7 8 14s-3 14-8 14H20Z" fill="#ece7dc" />
      <path d="M20 38h31c-1 4.5-3.5 8-7 8H20Z" fill="#d5cfc1" />
      <path d="M27 19v26M34 19v26M41 19v26" {...line("#dcd6c8", 1)} />
      <path d="M20 18h24c5 0 8 7 8 14s-3 14-8 14H20Z" fill="none" {...S} />
      <ellipse cx="20" cy="32" rx="8" ry="14" fill="#f7f4ee" {...S} />
      <ellipse cx="20" cy="32" rx="4.5" ry="8" {...line("#d2ccbe")} />
      <ellipse cx="20" cy="32" rx="1.8" ry="3.2" fill="#b9b2a2" {...S} strokeWidth={1.5} />
    </>
  ),
  item_tin: (
    <>
      <path d="M16 16v32a16 5.5 0 0 0 32 0V16Z" fill="#c3c8ce" />
      <path d="M16 23v19a16 5.5 0 0 0 32 0V23a16 5.5 0 0 1-32 0Z" fill="#2f5c93" />
      <path d="M16 31a16 5.5 0 0 0 32 0v4a16 5.5 0 0 1-32 0Z" fill="#e8d48a" />
      <path d="M41 16h7v32c0 2-3 4-7 4.6Z" fill="#000" opacity="0.2" />
      <path d="M20 21v26" {...line("#ffffff", 2, 0.55)} />
      <path d="M16 16v32a16 5.5 0 0 0 32 0V16" fill="none" {...S} />
      <ellipse cx="32" cy="16" rx="16" ry="5.5" fill="#dfe3e7" {...S} />
      <ellipse cx="32" cy="16" rx="12.5" ry="4" {...line("#a3a9b0")} />
    </>
  ),
  item_pickles: (
    <>
      <path d="M17 17h30c2.5 0 4 2 4 5v30c0 3-2 5-5 5H18c-3 0-5-2-5-5V22c0-3 1.5-5 4-5Z" fill="#b9d0aa" />
      <path d="M15 27h34v25c0 2-1.5 3-3 3H18c-1.5 0-3-1-3-3Z" fill="#93b27f" />
      <ellipse
        cx="24"
        cy="41"
        rx="4.5"
        ry="11"
        transform="rotate(-8 24 41)"
        fill="#5c7a34"
        stroke="#3f5622"
        strokeWidth={1.2}
      />
      <ellipse
        cx="33"
        cy="42"
        rx="4.5"
        ry="12"
        transform="rotate(6 33 42)"
        fill="#66853b"
        stroke="#3f5622"
        strokeWidth={1.2}
      />
      <ellipse
        cx="42"
        cy="41"
        rx="4.5"
        ry="11"
        transform="rotate(-4 42 41)"
        fill="#5c7a34"
        stroke="#3f5622"
        strokeWidth={1.2}
      />
      <path d="M23 35h.01M25 44h.01M33 37h.01M32 47h.01M42 36h.01M43 45h.01" {...line("#8db05e", 2)} />
      <path d="M18 24v26" {...line("#ffffff", 2.5, 0.7)} />
      <path d="M46 26v6" {...line("#ffffff", 2, 0.5)} />
      <path d="M17 17h30c2.5 0 4 2 4 5v30c0 3-2 5-5 5H18c-3 0-5-2-5-5V22c0-3 1.5-5 4-5Z" fill="none" {...S} />
      <path d="M18 8h28v9H18Z" fill="#b6bbc0" {...S} />
      <path d="M22 9v7M26 9v7M30 9v7M34 9v7M38 9v7M42 9v7" {...line("#8e959c", 1)} />
    </>
  ),
  item_potato: (
    <>
      <path d="M10 36c0-12 9-20 21-20 13 0 23 6 23 16 0 12-9 19-22 20-13 1-22-6-22-16Z" fill="#c09058" />
      <path d="M12 40c4 8 12 11 20 10.5 12-.5 20-6.5 21-14.5-5 8-15 11-23 10.5S15 44 12 40Z" fill="#9a6d3c" />
      <path d="M17 30c2-5 6-8 11-9" {...line("#ddb77e", 2.5)} />
      <path d="M24 27q2-1.5 4 0M38 23q2-1.5 4 0M41 38q2-1.5 4 0M22 41q1.5-1 3 0" {...line("#7a5530")} />
      <path d="M10 36c0-12 9-20 21-20 13 0 23 6 23 16 0 12-9 19-22 20-13 1-22-6-22-16Z" fill="none" {...S} />
    </>
  ),
  item_antibiotics: (
    <>
      <path
        d="M20 25c0-2.5 2-4 4.5-4h15c2.5 0 4.5 1.5 4.5 4v29c0 2-1.5 3-3.5 3h-17c-2 0-3.5-1-3.5-3Z"
        fill="#7b4a22"
        {...S}
      />
      <path d="M23.5 25v27" {...line("#b0763f", 2.5)} />
      <path d="M20 31h24v17H20Z" fill="#f1ede2" {...S} strokeWidth={1.6} />
      <path d="M20.8 31.8h22.4V35H20.8Z" fill="#c0392b" />
      <path d="M24 40h16M24 44h11" {...line("#8b8577")} />
      <path d="M26 17h12v4H26Z" fill="#7b4a22" {...S} strokeWidth={1.8} />
      <path d="M24 8h16v9H24Z" fill="#2f3237" {...S} />
      <path d="M28 9v7M32 9v7M36 9v7" {...line("#4a4e55", 1)} />
    </>
  ),
  item_compass: (
    <>
      <circle cx="32" cy="10" r="3.5" fill="none" {...S} strokeWidth={2.6} />
      <circle cx="32" cy="35" r="21" fill="#c99b3e" {...S} />
      <path d="M15 47a21 21 0 0 0 34-4 18 18 0 0 1-34 4Z" fill="#9c7426" />
      <circle cx="32" cy="35" r="16.5" fill="#f1ebdb" {...S} strokeWidth={1.6} />
      <path d="M32 20.5V23M32 47v2.5M17.5 35H20M44 35h2.5" {...line("#6b6457")} />
      <path d="M32 22l3.5 13h-7Z" fill="#c0392b" {...S} strokeWidth={1.3} />
      <path d="M32 48l3.5-13h-7Z" fill="#4a5560" {...S} strokeWidth={1.3} />
      <circle cx="32" cy="35" r="2" fill="#e9e2cf" {...S} strokeWidth={1.3} />
      <path d="M21 28c2-4 5-6 8-7" {...line("#ffffff", 2, 0.8)} />
    </>
  ),
  rubles: (
    <>
      <path d="M7 17h48v28H7Z" transform="rotate(-8 31 31)" fill="#b98272" {...S} />
      <path d="M9 21h48v28H9Z" fill="#d3c193" {...S} />
      <path d="M12.5 24.5h41v21h-41Z" {...line("#a68c58", 1.2)} />
      <ellipse cx="44" cy="35" rx="6" ry="7" fill="#bea873" stroke="#8d7444" strokeWidth={1.2} />
      <path d="M17 29h14M17 32h9" {...line("#a68c58", 1.2)} />
      <text
        x="17"
        y="43"
        fill="#6b5530"
        fontFamily="Oswald Variable, sans-serif"
        fontWeight={600}
        fontSize="11"
        letterSpacing="0.5"
      >
        10
      </text>
    </>
  ),
  cartridges: <>{[round(13), round(27, -3), round(41)]}</>,
  letter: (
    <>
      <path d="M7 16h50v34H7Z" fill="#ebe4d0" {...S} />
      <path d="M7 50 27 33M57 50 37 33" {...line("#cfc6ae")} />
      <path d="M7 16 32 36 57 16Z" fill="#ded4ba" {...S} />
      <path d="M44 38h9v9h-9Z" fill="#c0392b" {...S} strokeWidth={1.6} />
      <path d="M46 40h5v5h-5Z" {...line("#f3e9d0", 1)} />
    </>
  ),
  photo: (
    <g transform="rotate(-7 32 32)">
      <path d="M13 9h38v46H13Z" fill="#efe9dc" {...S} />
      <path d="M17 13h30v30H17Z" fill="#a3acaf" />
      <path d="M17 34c8-3 18-2 30 1v8H17Z" fill="#66707a" />
      <path d="M22 35v-6l4-3.5 4 3.5v6ZM38 34l3-8 3 8Z" fill="#3f474b" />
      <path d="M17 13h30v30H17Z" fill="none" {...S} strokeWidth={1.6} />
    </g>
  ),
  hand: (
    <>
      <path
        d="M22 54V40c-5-3-9-9-6.5-12 2-2.5 5.5-.5 8.5 3V18c0-5.5 4-9 9-9s9 3.5 9 9v22l-2 14Z"
        fill="#5f6b7d"
      />
      <path d="M38 13c3 2 4 4.5 4 8v19h-4Z" fill="#48525f" />
      <path d="M27 22l3 3 3-3 3 3 3-3M27 30l3 3 3-3 3 3 3-3" {...line("#7a8698")} />
      <path
        d="M22 54V40c-5-3-9-9-6.5-12 2-2.5 5.5-.5 8.5 3V18c0-5.5 4-9 9-9s9 3.5 9 9v22l-2 14Z"
        fill="none"
        {...S}
      />
      <path d="M21 46h20v10H21Z" fill="#7a8698" {...S} />
      <path d="M25 47v8M29 47v8M33 47v8M37 47v8" {...line("#5f6b7d")} />
    </>
  ),
};

/** The colour a thing is lit with from below where it's chosen (GTA VI's wheel), by kind. */
export const TINT: Record<string, string> = {
  hand_lantern: "#ffb347",
  item_matches: "#ff7a2f",
  item_bread: "#c9a46a",
  item_tin: "#c9a46a",
  item_pickles: "#c9a46a",
  item_potato: "#c9a46a",
  item_bandage: "#e8506b",
  item_antibiotics: "#e8506b",
  rubles: "#8fd18a",
};

/** A thing's picture: its illustration, else its glyph. */
export function Item({ kind, size = 48 }: { kind: string; size?: number }) {
  const art = ART[kind];
  if (!art) return <Glyph name={kind} size={size * 0.6} className="text-frost" />;
  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      aria-hidden="true"
      className="shrink-0 overflow-visible"
    >
      {art}
    </svg>
  );
}

/** Every kind with an illustration, for the board. */
export const DRAWN = Object.keys(ART);
