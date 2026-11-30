// The small things you carry, as their pictures: each the Soviet object itself, modelled and
// rendered by tools/blender/items.py into public/items/<kind>.png (never edited by hand). The worn
// gear has its own rendered pictures (gfx/wanderers.ts `portraits`); anything else draws its glyph.
import { Glyph } from "./glyphs";

/** Every kind with a rendered picture (the script's ITEMS). */
const HAS = new Set([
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
]);

/**
 * The colour a thing's cell on the belt is lit with when chosen: the meter it feeds (food, health),
 * fire's ember for the matches, amber for the lantern; frost for the rest.
 */
export const TINT: Record<string, string> = {
  hand_lantern: "var(--color-amber)",
  item_matches: "var(--color-ember)",
  item_bread: "var(--color-food)",
  item_tin: "var(--color-food)",
  item_pickles: "var(--color-food)",
  item_potato: "var(--color-food)",
  item_bandage: "var(--color-health)",
  item_antibiotics: "var(--color-health)",
};

/** A thing's rendered picture, if it has one. */
export const itemSrc = (kind: string) =>
  HAS.has(kind) ? `${import.meta.env.BASE_URL}items/${kind}.png` : null;

/** A thing's picture: its render, else its glyph. */
export function Item({ kind, size = 48 }: { kind: string; size?: number }) {
  const src = itemSrc(kind);
  if (!src) return <Glyph name={kind} size={size * 0.6} className="text-frost" />;
  return (
    <img src={src} alt="" width={size} height={size} draggable={false} className="shrink-0 object-contain" />
  );
}
