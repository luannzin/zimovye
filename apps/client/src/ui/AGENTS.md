# apps/client/src/ui

## Purpose

The interface in React and coss ui (Base UI, Tailwind v4): the intro, the menu, the HUD, the kit
screen, the map and the settings. It never touches the world.

## Ownership

| File | Owns |
|---|---|
| `store.ts` | The one bridge: `ui.get`, `ui.set`, `useUI`, and `ui.actions`, which `main.ts` fills in |
| `app.tsx` | `Menu` (worlds: continue, new, load, forget), `Hud` (meters, prompt, search box, lines, party, feed), `WorldMap`, `Settings` |
| `inventory.tsx` | The kit screen: the paper doll, the pack grid, cards, menus, *How you are* |
| `intro.tsx` | The studio card, the flash and the title over the loading screen (`gfx/survey.ts`), what's being built |
| `mark.tsx` | The mark (the Column over the ridge in a ring), the wordmark (ZIM, the mark, VYE) and the tab's icon |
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
