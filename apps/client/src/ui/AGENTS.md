# apps/client/src/ui

## Purpose

The interface in React and coss ui (Base UI, Tailwind v4): the intro, the menu, the HUD, the kit
screen, the map and the settings. It never touches the world.

## Ownership

| File | Owns |
|---|---|
| `store.ts` | The one bridge: `ui.get`, `ui.set`, `useUI`, and `ui.actions`, which `main.ts` fills in |
| `app.tsx` | `Menu` (worlds: continue, new, load, forget), `Hud` (status bars, radar, search box, subtitles, party, feed), `Settings` |
| `hud.tsx` | The HUD's edges: what the keys do (right), conversation options, the tooltip over loot, hand and roubles (top right), pickups, tips, the belt's strip (`Belt`); things' names (`found`), text with its keys (`Keys`), the villagers' voice colours |
| `worldmap.tsx` | The map screen: tabs (Kit, Map, Journal) shared with the kit; over the land in relief (`gfx/relief.ts`, moved through `ui.actions.map*`), the marks on their posts placed each frame from `live.map.pins`, their paper tags; the journal |
| `inventory.tsx` | The kit screen: the paper doll, the pack grid (as the pack's cloth), cards, menus, *How you are* |
| `intro.tsx` | The studio card, the flash and the title over the loading screen (`gfx/survey.ts`), what's being built |
| `mark.tsx` | The mark (the Column over the ridge in a ring), the wordmark (ZIM, the mark, VYE) and the tab's icon |
| `glyphs.tsx` | Our icons in one stroke (`Glyph`), a place in its rhombus (`Place`), a key as a stamped plate (`Plate`), the track and line round something held (`HoldLine`) |
| `items.tsx` | The small things you carry as their pictures (`Item`, rendered by `tools/blender/items.py`), and the colour each is lit with when chosen on the belt (`TINT`) |
| `sound.ts` | Every interface sound, generated with Web Audio |
| `mount.tsx` | Mounting React over the canvas |

## Local contracts

- **The game and the interface meet only in `store.ts`.** The interface calls `ui.actions`; the game
  calls `ui.set`.
- **Looks, words and keys follow `DESIGN.md`;** the colour tokens live in `../style.css`.
- **Keyboard and reduced motion are first-class:** focus gets what hover gets; motion turns to
  fades.
- **coss components in `../components/ui` are copied, never edited.**

## Verification

`bun run typecheck`, `bun run lint`. The user checks it on screen.
