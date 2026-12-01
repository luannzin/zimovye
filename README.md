# Zimovye

Co-op survival in a Soviet backwater the winter after the flash, for up to eight players in the
browser. No account, no install for players, no game server: a link is the lobby. The game speaks
Brazilian Portuguese; the labels quoted below are the game's own.

## Start in two minutes

You need [Bun](https://bun.sh) 1.3 or newer and Chrome or Edge (WebGPU; other browsers fall back to
WebGL 2 and lose a few effects).

```sh
bun install
bun run dev
```

Open http://localhost:5190, wait for the title, and choose **Novo mundo** (new world).

### Play with friends

1. In the menu (`Esc`), choose **Copiar link de convite** (copy invite link) and send it.
2. Your friends open it in one of two ways:
   - **Each runs the game too** (same commit: `bun install`, `bun run dev`). The link points at
     `localhost:5190`, so it opens on their own machine and joins your world.
   - **You host a build:** `bun run build`, then put `apps/client/dist` on any HTTPS static host
     (GitHub Pages, Netlify, Cloudflare Pages) and send links from there.

   A plain `http://` address on your network won't work: browsers turn off WebGPU and the crypto
   the lobby needs outside HTTPS and localhost.
3. Up to eight per link. Whoever is in the room first hosts; if they leave, the next player carries
   on.

Every world is a new map: the district is laid out from the world's link, so **Novo mundo** gives
you new land, a new river and the places in new spots, and everyone with the link gets the same one.
Every world saves itself in each player's browser. Anyone who played it can choose **Carregar
mundo** (load world) later, and its link works again for everyone.

## How to play

**The goal.** Morning, the first day, Zarechye. Three villagers keep a fire by the well: Nina
Petrovna, Pyotr and Vera Ivanovna. Nina's grandson Ilya has a fever. Bring the antibiotics from the
miners' first-aid cabinet in Mina nº 9 (Shaft No. 9) to Nina's house (the one nearest the fire) before dusk on
the third day, or he dies. A day lasts 48 minutes.

1. Talk to Nina (`E`), then Pyotr: he tells you the way to the mine.
2. Search the houses, sheds and cars for food (hold `E`, then `E` takes what fits).
3. Follow the road to the crossroads, then the road that ends under the mountain (the map, `M`,
   shows it: every world puts it somewhere else). Keep the lantern lit: the mine is pitch black.
4. Take the antibiotics from the cabinet and give them to Ilya.

**Staying alive.** Six meters: health, stamina, warmth, radiation, food, water.

- The fire warms you, dries you and melts the snow off your coat. Its kettle gives tea.
- Eat and drink from the kit: right click a thing, then **Comer** (eat) or **Beber** (drink).
- Night is dark and much colder. Walls and roofs keep the wind off.
- Ice: white is thick, black is thin. Keep moving on thin ice, and don't jump.
- If your body gives out, you wake by the fire.

| Key | Does |
|---|---|
| Mouse | Look |
| `W` `A` `S` `D` | Move |
| `Shift` | Run (spends stamina) |
| `Space` | Jump |
| `F` | Light or put out the lantern |
| `1` | The lantern: off the belt's hook into the left hand (lights the way, warms your hands), or back |
| `2` to `5`, mouse wheel | A pocket's thing into the right hand; the same key puts it back, the wheel past the last is empty hands |
| Hold left button | Eat or use what's in the right hand (bread, a tin, a bandage) |
| `E` | Search (hold), pick up, talk, use |
| `Q` | Leave what you're searching, or the conversation |
| Mouse wheel or `↑` `↓` | Choose what to ask in a conversation |
| `Tab` or `I` | Kit: what you wear and carry, and how you are |
| `V` | Over the shoulder or first person |
| `M` | Map and journal (`Q` `E` switch tabs; drag, right drag to turn, `R` flat or 2.5D, double-click a marker) |
| `Esc` | Menu (**Configurações**: video presets, **Detectar as melhores configurações**) |
| `Alt` + `1` to `9`, `0` | Viewpoints (dev), the ford |
| `H` | Frame rate and render scale |

## Testing a build

What to send back after a session: what you did, what you expected, what happened, and a screenshot
(or `__game.shot("name")` in the console, saved to `shots/`).

Console helpers while `bun run dev` runs:

- `__game.skip(2880)` moves the clock on a day (when you host).
- `http://localhost:5190/?as=abcdefghijkl#<link>` in a second tab plays as a second player.

## For developers

Start at `AGENTS.md`: the rules, the checks, and an `AGENTS.md` in every folder with its own. The
game's design and its phases are in `docs/GAME.md`; the look in `DESIGN.md`.

The land, the river, the cave and the sky come from one seed when the page opens; the trees, rocks,
village and survivor from the Blender scripts in `tools/blender` and licensed assets
(`assets/LICENSES.md`). Players
meet on public Nostr relays through [Trystero](https://github.com/dmotz/trystero) and talk over
WebRTC; the link's secret never leaves the page.

## Thanks

- [abyssal-garden](https://github.com/Noniv/abyssal-garden) by Noniv, whose single-file WebGPU sea
  taught the light, the leaves and the frame budget here.
- [Three.js](https://threejs.org) and its WebGPU renderer, [Trystero](https://github.com/dmotz/trystero),
  [coss ui](https://coss.com/ui).
