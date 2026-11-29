# References

The images live in `refs/` (gitignored: they belong to their studios and are for looking at, never
for shipping). Run `docs/refs.sh` to fetch them again. What each one teaches is below; DESIGN.md
says what Zimovye takes from it.

## Fidelity and light: Elden Ring

`refs/elden-ring/` (10 Steam screenshots, app 1245620).

- **One lit landmark, seen from everywhere.** The golden tree is the brightest, warmest thing in
  almost every frame and the player's compass. Everything else is desaturated toward the sky.
- **Air in layers.** Valleys fill with fog; each ridge further away is paler and bluer, so depth reads
  in three or four flat planes, like stage flats.
- **Silhouette first.** Castles, dead trees and creatures are composed as dark shapes against bright
  fog; fidelity is spent where the eye lands and held back elsewhere (Akiman on "controlled fidelity").
- **Warm practical light against cold ambient**: a torch in a purple cave, a grace's glow in a night
  field.

Sources: [GamesRadar on Akiman's comparison](https://www.gamesradar.com/games/action-rpg/legendary-capcom-artist-says-elden-rings-visuals-hold-up-against-higher-fidelity-games-like-crimson-desert-because-the-viewers-imagination-is-constantly-stimulated-to-the-fullest/),
[Automaton on the same](https://automaton-media.com/en/news/this-is-what-it-means-to-be-good-at-art-capcom-veteran-akiman-on-why-elden-rings-environments-stand-out-even-among-higher-fidelity-aaas/),
[Game Rant on FromSoftware's art direction](https://gamerant.com/fromsoftware-good-consistent-art-direction-elden-ring-bloodborne/),
[TheGamer, best-looking areas](https://www.thegamer.com/elden-ring-best-looking-areas-locations/).

## Interface: GTA VI

`refs/gta6-hud/gta6-hud-1.jpg` is a frame of Rockstar's Extended Look footage (the minimap);
`gta6-hud-5.png` and `-6.png` are a community recreation for FiveM, useful for layout only. Four
frames of the game itself came with the interface brief (not fetched by `refs.sh`, so keep a copy):
`wheel.webp` (the weapon wheel over a blur, with the status, the money and the key prompts),
`tip.png` (a help box), `map.webp` (the 3D map, its tabs and its key list) and `map-card.png` (a
place's card). Nothing here is copied: Zimovye takes the principles (contextual, corners,
glanceable) and draws its own.

- **Contextual.** Meters, stars and prompts appear when they matter and fade when they don't; while
  driving, the screen shows little more than the minimap and the distance left.
- **Status meters top-left**, four thin bars, each with its own colour and a round icon, so they read
  at a glance and leave the minimap clear.
- **Minimap bottom-left**: a rounded rectangle, light and translucent, the route in one hot colour,
  the distance in the corner, north marked, the player a small triangle.
- **Weapon and ammo top-right**: a silhouette and two numbers. Notifications slide in low and leave.
- **Boxes barely rounded.** The help box and the place card are soot at about 85% with a 2 px corner
  and no border: a band of dark over the world, not a card. The wheel's places are plain
  rectangles, the chosen one outlined, each lit from below in its own colour.
- **The map** is the city in 3D under a tilted camera, the tabs in a row along the top, what the keys
  do down the right, the places as small balloons; a chosen place's card stands beside it.

`refs/ui-now/` holds the interface as it was before the interface pass (docs/PLAN.md), from the
user's play test: the HUD, the feed and the radar, a tip and the tooltip over loot, the roubles,
talking to Nina.

Sources: [technerdiness, HUD explained](https://www.technerdiness.com/gta/gta-6-hud-icons-explained/),
[gta6data, Extended Look HUD](https://gta6data.com/gta-6-hud-ui-extended-look/),
[allthings.how](https://allthings.how/gta-6-hud-icons-and-meters-explained-extended-look/),
[bo3.gg](https://bo3.gg/games/articles/gta-6-hud-and-icons-explained-meters-police-profiling-icons-and-minimap-options),
[F5 Studio's FiveM recreation](https://github.com/F5-Studio-FiveM/GTA-VI-HUD-FIVEM).

## Inventory: Misery

Two frames of the inventory of Misery, the mod for S.T.A.L.K.E.R.: Call of Pripyat (not the Steam
game in `refs/misery/`), sent with the brief: `refs/misery-inventory/` (keep a copy; `refs.sh`
can't fetch them). With them `refs/re4/case.png`, Resident Evil 4's attaché case. What they teach
(DESIGN.md: Kit):

- **The equipment is a body.** Slots sit where they're worn (the mask at the top, the armour and the
  boots in the middle, the long gun down one side, the pistol the other), and an empty slot shows the
  outline of what goes there.
- **Meters in segments**, condition ticks under each worn piece, a weight total against a maximum.
- **A card for each thing** (name, what it is, its numbers) and quick slots along the bottom.
- **The same grid** for pockets and containers, things taking blocks of cells.
- **Quick slots on F1 to F4** in a strip under the body: what's reachable, bound from the kit.
- **The materials are the world's:** worn checker plate and rusted steel, not a website's panels.
  RE4's case is the same lesson: the grid is the inside of a real case.

## Setting: the zone in winter

| Folder | Steam app | What to take |
|---|---|---|
| `refs/misery/` | 2119830 | Grey overcast, sagging power lines, plain izbas with snow on the roofs, a campfire as the only colour |
| `refs/stalker2/` | 1643320 | Soviet interiors (green-painted walls, tiled floors), a radar array on the horizon, anomalies as light |
| `refs/metro-exodus/` | 412020 | Frozen ruins, icicles on wrecks, a village of wooden roofs, smoke stacks against a pale sun |
| `refs/chernobylite/` | 1016800 | Overgrown concrete, mosaics, one green glow in a dark room |
| `refs/pathologic2/` | 505230 | A small town as a character: dread in daylight |
| `refs/atomic-heart/` | 668580 | Soviet monumental forms (only as a counterpoint: too clean) |
| `refs/concept/` | the brief | The pitch's own six frames: green forest haze, snow and willows, the campfire, a snowed-in mining village, a pale creature in white-out |

## The bar: Crimson Desert

`refs/crimson-desert/`, `refs/creature/` and `refs/survivor/` came with the brief (copied by hand,
not fetched by `refs.sh`):

| File | What it shows |
|---|---|
| `refs/crimson-desert/blizzard-white-horn.webp` | A rider in a white-out, the White Horn's silhouette ahead, snow streaking |
| `refs/crimson-desert/studio-card.webp` | The studio card: one tracked white word on black (the model for BY LUAN) |
| `refs/crimson-desert/title-card.webp` | The title: tracked gold letters either side of an emblem, polished metal, light moving over it |
| `refs/crimson-desert/white-mountains-cliff-1.webp`, `-2.webp` | The play camera: close behind, the body low and just left of centre, cut off at the hips; a cliff wall with snow on every ledge, a scree field with a cap of snow on each stone, the distance soft in haze |
| `refs/creature/white-horn-standing.webp` | The White Horn standing: pale fur, antlers, the mass of it |
| `refs/creature/white-horn-face.png` | Its face: antlers through the skull, raw red flesh against white fur |
| `refs/survivor/metro-exodus-frozen-ruins.webp` | A figure from behind in snow-crusted kit against a white void |
| `refs/survivor/misery-capsule.png` | Misery's zone survivors: gas masks, a telnyashka, a padded tankist's helmet |

What the bar is, in docs/CHARACTERS.md and DESIGN.md's Snow:

- **The blizzard is a place.** Flakes streak with the wind, close ones blur past the lens, sheets of
  snow cross the ground, the far trees go to grey silhouettes in a few tens of metres.
- **The body is in the snow, not on it.** Legs to the shin in drifts, a real trench behind, snow
  caked on the shoulders, the pack and the boots.
- **Layers that move.** Fur, straps, cloth and gear each have their own weight and swing.
- **The creature** (`refs/creature/`): a pale giant with antlers through its skull, raw red flesh
  where they broke the hide, against white fur in the white-out.
- **The survivor** (`refs/survivor/`): Metro Exodus's frozen ruins (snow-crusted kit, a figure from
  behind against a white void) and Misery's zone survivors (gas masks, a telnyashka, a padded
  tankist's helmet) as the wardrobe the district would have.

## Deep snow: Red Dead Redemption 2, God of War

Two frames sent with the brief (not on disk): RDR2's rider leading a horse along a snowed ridge, and
God of War's pair walking a snowed ridge toward a crag.

The AAA pass's board (docs/PLAN.md), sent in chat and copied by hand (not fetched by `refs.sh`):

| File | What it teaches |
|---|---|
| `refs/snow-world/rdr2-rider-blizzard.png` | A rider in a blizzard: the horse's legs gone into the snow, the coat caked on the shoulders, the far ridge a pale silhouette, dry shrubs standing out of the drift |
| `refs/snow-world/rdr2-trench-fog.webp` | A trench of footprints: soft rounded walls, blue shade inside, sparkle on the lit snow, spruces greying into the fog |
| `refs/trees/rdr2-spruce-valley-fog.webp` | Spruces under heavy snow: clumps on drooping boughs with dark gaps between, fog in layers, snow-capped stones in a dark creek |
| `refs/trees/spruce-snow-photo.webp` | A real spruce after fresh snow: a white line on top of each drooping branchlet, dark needles under it, open gaps between the boughs |
| `refs/mountains/rdr2-grizzlies.webp` | Ridges with rock in strata, snow on every ledge and gentle slope, bare rock on the steep faces, sparse spruces |
| `refs/buildings/rdr2-colter.webp` | A snowed-in village: thick, rounded loads on the roofs, icicles along rails, snow on every horizontal, a trodden muddy road |
| `refs/buildings/rdr2-cabin-icicles.webp` | A log cabin close: the roof's snow curling over the eave, a fringe of icicles, frost in the logs' cracks, dry grass with snow on it |
| `refs/column/eruption-night.webp` | A real eruption at night: billows lit red from beneath, dark ash above, lightning inside the cloud, glowing debris on the slope |

Still wanted: RDR2 snow stopping at a porch roof, a lantern in snowfall at night, a drift against a
wall, GoW Ragnarök's flakes, snow plastered on the windward side of trunks and poles
(`refs/snow-world/`); a winter oak holding brown leaves, a spruce bough close, a tree well
(`refs/trees/`);
a real izba with carved window frames (`refs/buildings/`); a snow plume off a crest, a layered cliff
(`refs/mountains/`); Arthur's coat seams, a telogreika's quilting, an ushanka and mittens
(`refs/survivor-close/`); RDR2 snow with dry grass tufts (`refs/ground/`).

- **Snow is smooth and clean.** A pristine white surface with long soft swells; detail is a fine
  grain, never pebbles or spots. Its shadows are crisp and blue-grey, the brightest thing in frame is
  sunlit snow.
- **The trench reads by its shadow.** Knee-deep, as wide as the body, with soft rounded walls; the
  low sun fills it with shade, so the line of it is legible from far up the slope.
- **Legs vanish into it.** The boots are never seen in deep snow; the body is cut off at the shin.
- **Wind takes snow off the edges.** A plume blows off the crag's lee and off the ridge line.

## Water: RDR2, God of War, and the real thing

Step 3's board (docs/PLAN.md). Two frames came with the brief; the photographs were fetched from
Wikimedia Commons, each free to use under the licence `refs/water/SOURCES.txt` lists beside its
author and page (all public domain, CC0, CC BY or CC BY-SA: for looking at, not for shipping).

| File | What it teaches |
|---|---|
| `refs/water/rdr2-winter-creek.webp` | A creek between snow banks: dark slate water, bright ripple highlights, the snow rounding over the bank in pillows, stones under it near the edge |
| `refs/water/gow-ragnarok-frozen-lake.webp` | Black ice with white cracks and swept snow, broken slabs at a pressure ridge, the ice's edge thick and blue-white |
| `refs/trees/rdr2-spruce-valley-fog.webp` | Snow-capped stones in a dark creek, rounded banks hanging over it |
| `commons-winter-creek-tschlin-valsot.jpg`, `commons-snowy-banks-along-creek-at-lake-louise-in-banff.jpg`, `commons-mcdonaldcreek-snowy-day-*.jpg`, `commons-little-jacks-creek-*.jpg`, `commons-winter-morning-on-mission-creek-*.jpg` | Open creeks in deep snow: pillows overhanging the water, snow caps on every stone, the water near-black against the white |
| `commons-frazil-ice-in-yosemite-creek.png`, `commons-frazil-or-pancake-ice-*.jpg`, `commons-pancake-ice.jpg` | Slush riding the current in clots, shelf ice with a sharp edge, pancakes with turned-up rims |
| `commons-baikal-ice-air-bubbles.jpg`, `commons-baikal-ice-texture.jpg`, `commons-baikal-stone-in-ice.jpg`, `commons-snowstorm-on-lake-baikal.jpg` | Gas frozen in clear ice in stacked white discs, white fracture planes, a stone seen through it |
| `commons-moscow-small-pressure-ridges-of-river-ice-*.jpg` | River ice buckled into ridges of broken slabs |
| `commons-winter-rauhreif-regnitz-*.jpg`, `commons-winter-regnitz-bruderwald-*.jpg` | Hoarfrost furring every twig along open water |
| `commons-7-behind-the-frozen-falls.jpg`, `commons-falls-at-winter-*.jpg`, `commons-chester-creek-duluth-*.jpg`, `commons-ice-climbers-at-johnston-canyon-*.jpg` | Frozen falls: columns of old ice, blue in the grooves, water still running behind, a cone at the foot |
| `commons-icicles-on-the-bank-of-*.jpg`, `commons-icicles-on-the-steep-banks-of-the-swale-*.jpg` | Icicles hanging under the banks' overhangs to the water |
| `commons-baptoloko-apud-vila-o-savino-*.jpg`, `commons-amur-below-khabarovsk-*.jpg` | An иордань cut in river ice; a winter crossing over a frozen branch |

Still wanted: Crimson Desert's water (any river or fall); RDR2's river water close (the Dakota) for
the bar of flow and foam; a body in deep water or on ice, close.

## The engine side: abyssal-garden

[Noniv/abyssal-garden](https://github.com/Noniv/abyssal-garden): a procedural WebGPU scene in one
file. Zimovye takes its principles (docs/PLAN.md): everything generated, zero per-frame allocations,
cached shadows, dynamic resolution, a dithered grade, and its verification gate: fixed camera poses
reviewed by a critic that sees only the renders, iterated until nothing above minor is left.

## What the survivor is made from

The one place Zimovye starts from outside data (`tools/blender/setup.sh` fetches both into
`tools/blender/out`, which git ignores):

- **The body:** [MPFB](https://extensions.blender.org/add-ons/mpfb/) 2.0.18, MakeHuman's Blender
  add-on (GPL; the humans it makes are CC0), installed into a Blender profile of its own. Its `cmu_mb`
  rig names its bones as the CMU database does, so the capture maps onto it bone for bone.
- **The motion:** the [CMU Graphics Lab Motion Capture Database](https://mocap.cs.cmu.edu/resources.php)
  ("free for use in research and commercial projects"), in Bruce Hahne's BVH conversion, from the
  [sfd158/cmu-mocap](https://github.com/sfd158/cmu-mocap) mirror. Acknowledgment, as CMU asks: "The
  data used in this project was obtained from mocap.cs.cmu.edu. The database was created with
  funding from NSF EIA-0196217."

| Clip | Capture | Notes |
|---|---|---|
| `idle` | 77_02, standing | Head held to the chest (the actor looked about) |
| `cold` | 79_68, "cold" | Hunched, blowing into the hands |
| `walk` | 16_15, walk | 1.14 m/s as captured, 1.35 m a cycle |
| `run` | 16_45, run/jog | 4.18 m/s, 1.76 m a cycle |
| `trudge` | 08_04, slow walk | Knees pulled high, leaning in, hips sunk (survivor.py) |

Other captures worth trying later: 77_05 (look around with a flashlight: an idle with the lantern
raised), 17_08 (a heavyset person's walk), 20_06 and 138_01 (marching), 79_25 (moving a heavy box),
09_xx (runs at other paces). `tools/blender/out/cmu/index.txt` lists every clip.

On the real zone: the IAEA describes painted wooden houses with carved window frames, collapsed
stoves and peeling wallpaper ([IAEA, abandoned villages](https://www.iaea.org/node/9739));
[Bely Berag](https://histecon.fas.harvard.edu/climate-loss/bely_berag/radioactive.html) shows a
house under fallen trees beside a hazard sign; [Al Jazeera, Chornobyl at 40](https://www.aljazeera.com/features/longform/2026/4/24/chornobyl-at-40-settlers-and-horses-survive-russian-drones-contamination)
opens on a frozen January morning over the forest.
