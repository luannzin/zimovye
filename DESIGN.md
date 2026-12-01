---
name: Zimovye
description: Co-op survival in a Soviet backwater the winter after the flash. The world is the menu, framed on you standing in it; the HUD is a GTA-style contextual layer in the corners; the light is built like a FromSoftware landscape.
colors:
  soot: "#0b0d10"
  frost: "#e9eef2"
  frost-soft: "#aeb6bd"
  frost-muted: "#6f7880"
  ember: "#ff7a2f"
  amber: "#ffb347"
  health: "#e8506b"
  stamina: "#dfe9ee"
  warmth: "#ff9a3c"
  rad: "#b7e34a"
  rule: "rgba(255, 255, 255, 0.10)"
  paper: "#e2dfd4"
  ink: "#23262c"
  stamp: "#b3262c"
typography:
  display: "Oswald Variable 600, uppercase, +0.04em: area names, labels, numbers on the HUD"
  body: "Inter Variable 16px / 1.5: menu copy, tips"
  typed: "Courier Prime 400/700: what's written on paper"
  cyrillic: "Oswald Variable 400, under every place name, the way signs are lettered here"
references: docs/REFERENCES.md
---

# Zimovye: design

The winter after the flash. A district of wooden villages, a kolkhoz, a mine and an old fort,
somewhere east of anywhere, under a sky that hasn't cleared since. The name is a trapper's winter
hut (зимовье), the kind you sit a winter out in. Up to eight survivors from one link.

The references and what each teaches are in `docs/REFERENCES.md` (images in `refs/`, gitignored).

## The mark

The flash as the district sees it, in a ring: the Column standing over the northern ridge, its top
spreading into the overcast. Frost, with one accent: lit, the fires under the Column glow ember and
its foot takes their light, as ember means the Column everywhere. The mark is the O of the name: ZIM,
the mark, VYE, in flat Oswald 500 capitals in frost, tracked wide (0.16em), the ring the height of
the capitals. «Зимовье · зима после вспышки» goes under it, tracked wider. The tab's icon is the mark in frost on a soot tile, the Column's foot in ember. The
paths and the name live in `apps/client/src/ui/mark.tsx`, shared by the title, the menu and the tab.

## The world is the menu

- The game runs behind every screen. It opens the way Crimson Desert's does (refs/crimson-desert/),
  in its own colours: BY LUAN in white Oswald tracked wide on black, out of the dark and back into
  it, under a film grain that stays for the whole intro. Then, out of the dark, the mark draws itself
  (the ring round from north, then the ridge and the Column inside it come up together, one picture,
  never apart) and the name comes out of the snow either side, the nearest letters first. No flash
  and no glow over the frame: the one moment is the land rising.
- **Loading never looks stuck: the world is raised while it's built** (`gfx/survey.ts`). As the
  title draws, the black lifts off a surveyor's grid in the dark. From the village's fire a front
  runs out to the horizon, a line of ember heat with frost at its edge; behind it the land rises into
  place with its contours inked in frost, and further behind the snow settles over it. The Column
  burns on the northern horizon from the first frame. The camera starts at the fire and cranes up and
  back until the whole district is under it. The front follows the real build, never ahead of it,
  eased so it runs rather than jumps. Snow blows across the screen, and what's being built is named at
  the bottom left with the share at the right, over a hairline of the real progress. The snow moves
  on the compositor, so something always moves while the main thread works.
- The loading screen stays until the world runs: once it's built, the world draws its first frames
  behind it (they compile what's left, and stall), and only then the Column's fires glow in the mark,
  the title blurs out, the black comes back over the cut, and it lifts off the world, already
  running. Nothing holds at 100%, and nothing black shows after it. Any key or click skips the studio card. Reduced motion keeps the fades, a still
  camera and no blowing snow.
- The menu is a shot of you standing in the world, with no panel over it: from behind and to the
  left of your survivor, the lantern lit, looking out at what they face, so they stand in the right
  third. The camera breathes and leans toward the pointer; the first time, it arrives from high and
  further back as the title fades. The words sit bottom-left in the HUD's type over the world, with
  only the cold pooling under them: Continuar, Copiar link de convite, Novo mundo, Carregar mundo,
  Configurações. The
  page opens on the world of its link, else the last one played, else a new one. Every world is a
  district of its own, laid out from its link (`packages/world/src/layout.ts`): New world and loading
  another world go back through the loading screen into it, straight to the title (the studio card
  once a session). Carregar mundo lists every world kept in this browser, each with Esquecer.
- Starting is one camera move, never a cut (God of War's): the chosen line flicks, the words go, and
  the camera swings in to your shoulder as the lens widens (2.4 s). The controls are yours when it
  lands. `Esc` plays it backwards.
- Settings is a full-screen page over the world: its name and the tabs across the top (Video,
  Controls) on a rule, Back with `Esc` at the right; the rows down the left (the name in Oswald, what
  it does under it in small muted type, the control to the right), the world still showing through
  on the right so a change is seen as it's made. A change never reloads: a world detail is rebuilt
  beside what's drawing and swapped in.
- Nothing covers the middle of the frame while playing except the area reveal and the map.
- No name to choose and no lobby screen yet: everyone is given a name the district would know.

## Light: built like a FromSoftware landscape

What Elden Ring does, at a browser's budget:

- **One lit landmark seen from everywhere.** On the northern horizon the Column, the smoke of the
  blast that never settled, stands into the overcast, lit orange from the fires under it. It is
  the warmest, brightest thing in most frames and the way home.
- **Air in layers.** Valleys fill with fog; each ridge further off is paler and bluer, so depth reads
  in three or four flat planes. Height fog with the sun scattered into it, a mist that pools in the
  valleys and gullies, banks of it carried on the wind, and aerial perspective into exactly the sky
  behind. A lantern or the fire hangs in a halo of its own light in the falling snow.
- **Cold ambient, warm practicals.** The sky is grey-blue and the snow takes it. The only warm light
  is made by people and fire: lanterns, lit windows, braziers, the Column's glow, embers off the
  fort. Saturation is low everywhere and spent on those.
- **Silhouette first.** Pines, poles and roofs read as dark shapes against bright fog before any
  detail; detail is spent where the eye lands.
- **Snow's shade is blue.** Out of the sun snow is lit by the sky alone, through itself: wherever
  snow lies, on the ground, a bough, a roof, its shade leans blue, and toward a low sun its surface
  lifts with the light its grains send on.
- **Hollows hold the dark.** The overcast lights the land from the whole sky, so what the land hides
  of it reads: valley floors and gullies a shade darker than the open snow, the joints of a rock and
  its foot in the ground darker still.
- **Albedos are real.** Soil 0.03 to 0.15, snow 0.65 to 0.8. The sun under the overcast is weak, the
  sky does most of the lighting, the grade carries the mood.
- **Nothing is still.** Snow falls and drifts on the wind, reeds bend in gusts, the camera breathes.
  Over the shoulder it's held, not bolted on: it follows the body a beat late, drifts as hands
  holding it would, and draws back at a run.
- **Shadows sharp where they touch, soft where they fall far.** Round you the sun's shadow is drawn
  every frame, everything moving in it, at two centimetres a texel: a boot's shadow meets the boot
  crisp, a head's falls soft on the snow ten metres off, as the low sun's blur widens with the
  distance. Past forty metres a held map takes over, redrawn only when its box moves or the sun turns.
- **The lens stays on the survivor.** With depth of field on, the world past the body softens a
  little, the far ridges most and never fully, as through a long lens (Crimson Desert's).
- **A lens, not a window.** The colours part faintly toward the corners, a quick turn smears a
  little as a shutter would, and a fine grain lives in the midtones.

| Place | Russian | Light | Air | What moves |
|---|---|---|---|---|
| Chernolesye, the black wood | Чернолесье | Low sun slit under the overcast, shafts between pines | Blue-grey haze, snow off the branches | Snow, a little ash |
| Gniloye, the rotten marsh | Гнилое | Moonlight on ice, stars through a tear in the cloud | Low white mist on the frozen water, steam off its leads | Snow, faint green motes over the bad water |
| The Old Ostrog, the fort | Старый острог | Red dusk under a storm, fires still burning | Warm smoke | Embers and ash |
| Shaft No. 9, the mine | Шахта № 9 | Grey mountain white-out; inside, shafts down the chimneys | Dark, wet, dust in the light | Dust |
| Kolkhoz Zarya, the fields | Колхоз «Заря» | Wide pale overcast | Thin and far | Dry reeds through the snow, blowing snow |

## Snow

- Snow lies on what faces the sky: thick on flat ground and roofs, a rim on ledges, none on cliffs.
  It thins where wind scours ridges and drifts into hollows (the same noise that moves the mist).
  It has depth: every stone wears a rounded pillow of it, lumpy on top and thinning down its
  shoulders, that casts its own shadow; the izbas' roofs a quarter metre of it, its edge a rounded
  lip over the eave with icicles under it; the spruces' boughs rounded loads.
- The season's wind comes from one side (the seed's), and the snow shows it: banked up against
  every wall that faces it, scoured to the ground in a strip behind, clear under the eaves (world:
  `wind.ts`). Banks are deeper going; the lee is easy.
- The snow in the air meets the world. Nothing falls under a roof or a crown, and the falling snow's
  slant (its own: a blizzard drives it nearly level) leaves the lee of every wall clear for as far
  as the flakes fly over it, so none come out through a wall (`gfx/cover.ts`); a flake reaching a
  roof or a windward wall flattens and stops. Under an open porch facing a blizzard, it drives in. It parts round a body and leaves a clear wake behind it. Lanterns and lit windows light the
  flakes near them: at night in a blizzard the lantern is a warm sphere of moving snow.
- What the wind drives the snow onto keeps it: the windward side of every trunk, post, rock and wall
  is plastered in streaks running down it, the lee side stays dark (`mood.snowOn`), never so thick
  that a wall loses its dark shape. In a white-out the white side of a pole is the compass, and the
  dark side is where to stand.
- Snow builds up on you in the open snowfall, stops under cover and comes off there and, slowly, by
  your lantern; a coat of it chills you, and standing in a wall's lee keeps the wind off. The side
  you held to the wind whitens first, and stays white when you turn.
- Every surface is photographed, at its real size (CC0 scans, `tools/blender/surfaces.py`): powder
  in the open; a wind-packed crust in low dunes lying across the wind on open ground that faces it
  and on the bare highlands; trodden snow with prints along the trails; churned snow and dirt on the
  roads. Close to you the snow has depth: its lumps and prints shift against each other as you move,
  and a low sun throws each lump's small shadow across the snow beside it.
- Roads are churned: grey snow lumped with dirt, ruts with the soil showing, gravel worked in where
  it's bare.
- Bare ground is real soil and grit; under the crowns, fallen needles and leaves; stream beds are
  river pebbles. Through thin snow the stones' crowns come up dark, the snow lying between them.
- Open snow is clean, as RDR2's is: no debris, its depth in blue in every print and hollow.
- Bark is photographed: plates on the spruces, deep furrows on the oaks, moss in the furrows near
  the roots and on what faces up, snow caught on the plates. Dead trees and the village's logs and
  boards are weathered grey wood split along its grain, the logs' grain running along the walls.
- Grass is last summer's: straw, rust and reed heads standing out of the snow, in tussocks with bare
  snow between. Every blade is buried as deep as the snow lies, so the pale sedge is a gauge: tall
  stems ahead, shallow going; only their tips, deep.
- Spruces are dark blue-green in drooping layers with dark gaps between them, each bough carrying
  its own rounded ridge of snow and white on the top of every branchlet, never on the underside;
  the trunk is dark in its crown's shade. Brush one and its snow comes down on you, the bough
  springing up bare; a hard gust does the same, high boughs first. Under a spruce the snow is thin
  and the needles show; round a big one's trunk it falls away into a tree well: out of the wind,
  and hard to climb out of.
- Oaks hold their dead leaves in rust-brown clumps, low and inside the crown, the dark limbs showing
  between them with a line of snow along their tops.

## Water

The bar is RDR2's creeks and God of War's frozen lake (`refs/water/`): dark, clear water between
white banks, black ice with white cracks under swept snow. Every tell is true to real winter, and
every tell is play.

- **Fast water never freezes; slow water freezes first.** Pools are frozen bank to bank, runs keep an
  open lead down the current's line (on the outside of the bend), rapids, the plunge pool and the
  ford stay open. Ice is thick at the banks and thin at the lead's edge.
- **Thin ice holds no snow.** White and snowed over is thick; grey is thinner; black and bare is
  thin. Bare ice is photographed: its plates in tone, and deep in it the white planes of old cracks,
  fewest in the newest ice. Footprints in the dusting show the ice under it. Over the marsh's seeps the ice is full of
  frozen gas in white discs, layer under layer, and thin.
- **Open water is dark.** Its bed shows through the shallows (wet river pebbles, then tea-black within
  a metre or two), its banks stand in most of what it would mirror, so the sun's glints off the ripples are
  what's bright. It runs with the current; white only where it shoals or a stone breaks it.
- **The snow rounds over the banks** of open water in pillows, cut under by the water, icicles hanging
  under them; the stone at the waterline is wet and glazed, a collar of ice where the water laps.
- **Open water steams in the cold,** and the steam's hoarfrost furs the trees, the sedge and the stone
  downwind of it: a line of white trees marks open water before you see it.
- **The fall** is a curtain of old ice in columns, deep blue-green in its grooves, the black water
  still running behind it in threads; a drapery of icicle pillars off the lip; a cone of ice at its
  foot, a plunge pool steaming under it.
- **The ice is quick going and slick.** Across thin ice keep moving; jumping on it is how it breaks.
  Going through is the worst that can happen out here: the cold shock, the lantern out, the current,
  and getting out heaving at an edge that may break again. A friend at the edge makes it quick.
  Soaked, the clothes keep nothing of the cold off and freeze stiff.

## HUD: contextual, like GTA VI

The rule from GTA VI: say nothing until it matters, then say it at a glance. Everything lives at an
edge and fades out when it has nothing to say; no buttons explain the basics (the tips do, once).
The pieces are `apps/client/src/ui/hud.tsx`; the map screen `ui/worldmap.tsx`; our icons
`ui/glyphs.tsx`; the things' pictures `ui/items.tsx` (rendered by `tools/blender/items.py`). What's
still to come is in docs/PLAN.md, *The interface pass*.

| Where | What | When |
|---|---|---|
| Top left | Status (GTA VI's bars): health, stamina, warmth, radiation, food, water, each its glyph in its colour and a segmented bar of it with a notch where it turns dangerous; a loss leaves a pale trail for a moment; a meter running low breathes | A bar shows while it isn't full (or isn't empty, for radiation; food and water once half gone); all show for 4 s after entering |
| Top right | What's in your hand, the one last chosen on the belt (its picture, ACESO or APAGADO for the lantern), your roubles with the money glyph, counting up to a new sum; all on one right edge (cartridges show only as a pickup, until they're a gun's ammunition) | The hand while something's held; the roubles for 4 s after they change |
| Right, a little above the middle | What you just picked up: `+ 150 ₽`, `+ Carta`, with its picture | Comes in out of a blur, holds 4 s, goes back into it |
| Bottom right | What the keys do now (GTA VI's): each action and its key (a line runs round a held one), a rule, then who or what it's about, a villager's name in their own colour | In reach of something; while searching; while talking |
| Beside a thing lying about | A callout after a Soviet drawing's leader (ГОСТ 2.316): a rhombus on the thing, a line up and out to a shelf on the side away from the middle of the screen; over the shelf the thing's picture, its name and the Russian under it; under the shelf GTA VI's prompt, `E` and PEGAR. The rhombus stays on the thing while the rest follows on a spring, always kept on the screen. Noticed, the prompt is dim; in reach the rhombus fills, the prompt lights with a faint click, its key beating once, and the thing itself glows. Taken, its picture flies on a short arc to its line among the pickups | Within 5 m (nothing else in reach, no search or conversation open); it draws itself out of the thing, the words last, and goes back into the rhombus |
| Beside the one talked to, past their right shoulder (their left when there's no room) | Their name in their colour, then what can be asked in one column with the bullets, the chosen one on its `E` key (the wheel or the arrows move it); a question is dimmed with a tick the moment it's asked, and the choice moves on to the next one not yet asked; it comes back new when Ilya's fate changes; it follows them on a spring as the camera moves | While talking; walking out of earshot ends it, and the line being said with it |
| Left, 40% down | A tip on GTA VI's help box, once ever each: how to do what's at hand, the keys drawn as keys | The first time something can be done |
| Bottom middle | The place being searched (its things with their pictures, on the help box), and the line being said: the speaker's name in their colour (Nina amber, Pyotr teal, Vera lilac), the words in bold white; what you see, not hear, in italic | While searching; while someone speaks |
| Bottom left | Radar: a plain rectangle of dark glass, the district turning with you, north on the edge; home (the fire, ember), where you're headed (a triangle, amber) and your marker (a flag) as rhombus signs held to the edge, the party as their initials on tags of their colour, the things lying about near you as their glyphs; at the top the distance to your marker (a frost rhombus) while there's one, else to the objective (amber), the marker drawn over everything | Always while playing |
| Above the radar | Notifications: someone came, someone left, the lantern's lit; the same line again counts up (`×4`) instead of stacking | Come in out of a blur, hold 4 s, go back into it |
| Middle, 40% down | Area reveal: the name in Oswald, the Russian under it, a thin rule | On crossing into a place |
| Bottom middle | The belt (GTA VI's weapon wheel laid flat): the lantern's hook and the four pockets, five cells of dark glass edge to edge, each thing's picture over a plain wash of its own colour (amber the lantern, ember the matches, the food and health colours) rising from a dark band with its count (the lantern's: ACESO or APAGADO, a warm glow breathing behind it while lit), its keycap under it. The chosen thing in a hand lifts on a spring, its picture swells, its colour comes to full strength and its key presses in; its name blurs in above. With something in a hand, the things that aren't step back, darker and greyer. A thing to eat or use carries a faint track round its cell; holding the left button presses the picture in and runs a line round it; used up, the cell flashes. A key with nothing to take shakes its cell | Rises as one out of a blur from a little below, fast, for 5 s on entering play (CINTO above it), then 2.5 s after each move and while the button's held; sinks back into the blur, faster. The subtitles step up over it while it shows |
| Full screen | Tabs across the top: Equipamento, Mapa, Diário (`Q` and `E` between them). The map: the district in relief, drawn in the world's place (the survey sheet draped over the real heights, shaded from the north-west, brown contours every 10 m and bolder every 50 m as the Soviet sheets print them, the Column a glowing pillar); the tilt is the relief: from straight above it's the flat paper sheet (2D), and tilting it (right drag up and down) raises the land out of it (3D); opened, it tilts up and the land rises as the view comes in; dragged, turned (right drag across), zoomed, always gliding; `R` goes straight above and back. What's on it stands in the land on a post with its sign on top (the places' names lie on it as words), its paper tag beside it on hover; a click on any of them sets your marker there, a click on the marker takes it away, a double click on the land sets it anywhere. The journal, on paper: what's to be done, and the papers found, the newest stamped NOVO | `M` (until maps are paper: docs/GAME.md) |
| Top right, under the party | Frame rate, render scale, position | `H` |

- **Nothing over the world is framed.** Text, glyphs and pictures carry a dark shadow under them;
  only a tip and the place being searched sit on the help box (soot at 82% under a blur, a 2 px
  corner, no border). No pills, no discs, no cut corners.
- **Every piece arrives the same way** (`.hud-in` in `style.css`): out of a light blur, from a touch
  smaller and lower, on a strong ease-out in 280 ms, and leaves the same way in 180 ms. They're
  transitions, so a piece called back mid-exit turns round where it is; reduced motion keeps the
  fade alone.
- **Keys are quiet keycaps** (`Plate`): a dark cap with a frost edge and the key's letter, the same
  square everywhere. A key to hold carries a faint track round it, and a line runs along the track
  while it's held.
- **Knowledge is paper:** the journal, the papers and a place's tag on the map. Off-white with its
  fibre, typed in Courier Prime, the Russian in Oswald, a red stamp for what's new.
- **One hot colour per meaning.** Ember is the Column, fire and everything that leads to it; each
  meter has its own; nothing else on screen is saturated.
- **Words are signs.** The game speaks Brazilian Portuguese (PRODUCT.md). Labels are short,
  uppercase Oswald, the Russian under place names in Oswald 400 at 70%. Buttons say what happens
  ("Novo mundo", "Copiar link de convite", "Esquecer").
- Keyboard focus gets everything hover gets; the menu answers the arrows and Enter. Reduced motion
  turns slides into fades and the camera's moves into cuts.
- Remote players carry their name over the head (Oswald 14px, `frost`), fading out from 120 to 160 m;
  the names stay out of the kit and the map.

## Controls

Look: mouse. Move: `W` `A` `S` `D` (a walker's pace, 1.9 m/s). Run: `Shift` (a runner's, 4.6 m/s; uses
stamina). The paces are a body's, so the motion-captured legs never slide. Jump: `Space`. Lantern: `F`
lights it or puts it out (lit to begin with), on the hook or in the hand. Use: `E` (held to search;
talk, pick up), `Q` to leave a search or a conversation (the wheel or `↑` `↓` choose what to ask).

The belt (Escape from Tarkov's rule: only what's on the body can be reached; Kingdom Come II's
lantern at the belt): `1` takes the lantern off its hook into the left hand, where it lights the way
and warms the hands, and hangs it back; on the hook it stays lit, a small light swinging at the hip.
`2` to `5` or the mouse wheel take a pocket's thing into the right hand, the lantern staying in the
left; the same key puts it back, and the wheel past the last pocket is empty hands. A thing in the
hand keeps its pocket: nothing found fills it. Bread, a tin or a bandage in the right hand is used
by holding the left button for 0.6 s. What's in the pack has to come to the belt in the kit first.

View: `V` (over the shoulder, where play starts, or first person). Kit: `Tab` or `I`. Map and
journal: `M`. `Tab` closes whichever of them is open. Menu: `Esc`. Viewpoints (dev): `Alt` and `1` to `9`, `Alt` and `0` the ford. Stats:
`H`.

## Kit

The inventory (`Tab` or `I`) is the world too, laid out like Resident Evil 4's case: the camera comes
round in front of you and holds you large in the right third (RE4's Leon in his corner), lit by a
soft warm key from the front whatever the hour, the world round you falling into the dark and the
lens softening it; your kit
is on the left over a soot veil, under the same tabs as the map screen (Kit, Map, Journal), in the
HUD's type, after Misery's (refs: its paper doll and segmented meters). What's worn is a body: head,
face and eyes at the top, the pack and what's slung either side of the coat, the lantern's hook
(the belt's) and the left hand either side of the gloves, a pocket at each hip, trousers and boots
below. A pocket's thing in the right hand stays in its pocket here. The doll lies in a case, RE4's
attaché case: black inside a worn metal rim, the cells grey and sunk with a seam between them, a cell
in use dark under its thing (as is a thing in the pack, on the cloth), its picture filling the cell,
how many of it you carry in the corner; the cell under the
pointer is lit grey from within, one that takes what's in the hand gets a frost line. An empty
slot shows the outline of what goes there; a worn piece shows five ticks of how warm it keeps you. Beside the doll the pack's grid,
and the grid is the pack: its own cloth (a sack pale canvas, the rucksack khaki, the frame pack dark
olive), a weave over it, the cells sewn in, the bag's shadow deep at the top, a leather rim round it
with a running stitch. Under it three segmented meters: warmth, windproof, load (red and pulsing
when over what you carry easily). Every name has its Russian under it.

- **One hairline** runs from the slot under the pointer (or the slot what's in your hand would go
  to) to what it dresses on the body, a ring pulsing where it lands, and the camera moves there.
- **A paper tag by the pointer** for every thing, lying a little askew: its picture, both names,
  what it's for, warmth, windproof and weight, typed, each against what's worn in its place (green
  ink better, the stamp's red worse). A right click's options sit on the help box.
- **Every way to move a thing**: click to pick up and click to put down, or drag; a double click or
  Shift and a click wears what's packed (the old piece goes where the new one lay, or into your hand
  when there's no room) and packs what's worn; a right click opens its options (wear for what's worn,
  the lantern's hook or the left hand, to a pocket, into the pack, turn), each greyed with the reason
  when it can't. R turns what's in the hand; the arrows move it over the pack and Enter places it;
  Esc puts it back, then closes. Sort lays the pack out again, everything flying to its place.
- **What's in the hand** follows the pointer, lifted and tilted; slots that take it light up, the rest
  dim; on the pack, where it would land shows frost (fits), amber (swaps) or the health colour (no).
  Put down, it settles with a small overshoot and a soft thud; a worn piece buckles on and its slot
  flashes; a refusal knocks dully, says why in one line and shakes (sounds generated: `ui/sound.ts`).
- **Button prompts** along the bottom say what the keys do now, and change while something's held.

The body changes as you dress it. Nothing pauses: the snow keeps falling on you while you choose.

- **Nothing hides you.** Whatever of the world stands nearer the camera than your body (a wall, a
  fence, a spruce, a rise of the ground, the falling snow) is cut away by the lens's near plane while
  the kit is open, so the body is always whole.
- **How you are** sits under the kit's own numbers: every meter the HUD has (health, breath, body
  heat, food, water, radiation), segmented, each number shown with the pointer on its row. Eat,
  drink or dress a wound from a thing's menu (a right click).

## Deep snow

Snow that lies thick enough slows a walk to a trudge (a third of the pace, short strides, each step
pulled out of the drift) and makes running cost more breath. The body is in it, not on it: the feet
sink to the shin or the knee, and the ground under the camera is a real surface that the body
ploughs a trench through, a print pressed at each step, the snow pushed aside heaped in a rim of
clods, the reeds in it trodden flat. Each step in the drift kicks snow up. A trodden trail is firm
going, so following someone is easier than breaking trail. Roads are firm. Falling snow fills old
tracks back in over a few minutes.

The snow in the air rides one wind (`gfx/wind.ts`): flakes streak along it, a few big ones pass
the lens, and in the gusts it lifts off the ground and blows along it knee-high. In a blizzard the
near air itself goes white in sheets the wind carries past. Breath steams in front of every face.
Over the shoulder the camera rides steady: the body does the moving. It sits close, after Crimson
Desert's framing: 3.5 m behind, a little above the head and to the right, on a longer lens (62°
against 70° through the eyes), so the survivor stands just left of centre and low, the whole body in
frame with the feet just above the bottom edge, and the world they face above them.
