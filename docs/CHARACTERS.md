# Characters

Who walks the district, and what lives in the white-out. The bar is Crimson Desert's: a figure you
can look at from a metre away over the shoulder in a blizzard and believe, because every layer of
what they wear is a separate thing that has weight, moves on its own and collects the weather. The
references (gitignored, in `refs/`) are listed in `docs/REFERENCES.md`.

## The survivor

Everyone plays the same person-shaped silhouette: someone who has walked this winter for months and
dresses for it in what the district had. Inspired by the zone's survivors (Metro Exodus, Misery),
never a copy of either: no faces anyone would know, no named gear.

**Read from 50 m:** a broad, padded, slightly hunched shape; a pack humped on the back with a
bedroll over it, a long barrel up over the left shoulder, a warm dot of lantern at the right hand.
**Read from 5 m:** quilted channels on the coat, fur on the hat, straps crossing the chest, the
belt's pouches. **Read from 1 m:** stitching, worn leather, frost in the fur, snow caked on every
upward surface, breath in the air.

| Layer | What it is | Moves |
|---|---|---|
| Body | A broad man of about 1.82 m (MPFB's human, CC0), never seen bare: every garment is cut from his own surface | MPFB's `cmu_mb` skeleton (31 bones and the lantern's), its weights |
| Telogreika | Quilted cotton coat cut at the waist, its skirt hanging to mid-thigh, vertical channels on the body and rings round the sleeves, turned-back cuffs, a stand-up collar, a patch on the left elbow | Skinned; the hem and the collar take the wind |
| Trousers | Quilted ватные trousers tucked into the boots | Skinned |
| Boots | Kirza boots to below the knee, wide at the shaft, creased at the ankle, rubber soles | Skinned |
| Belt | A leather belt laid round the coat, a brass buckle, two cartridge pouches, a canteen, the gas-mask bag on its strap across the chest | Skinned with the coat |
| Gloves | Leather palms, knitted backs | Skinned to the hands |
| Balaclava | Wool over the head and face, the eyes showing in its slit | Skinned to the head |

### Gear that comes off and goes on

Each slot holds one piece (or nothing). All pieces share one skeleton, so any combination fits; each
is its own mesh in `survivor.glb`, named as `apps/client/src/gear.ts` names it. A player starts in
their seed's kit (and a few spares in the pack) and changes it in the inventory (`Tab` or `I`); what they
wear is kept between visits and told to the others, who draw it.

| Slot | Pieces |
|---|---|
| Head | Ushanka (its flaps tied up in the warm, down in the cold), quilted hood, padded tankist's helmet, knit cap with a bobble, steel helmet |
| Face | Wool scarf wound to the eyes, GP-type rubber gas mask with a filter can, or the balaclava alone |
| Eyes | Goggles, pushed up on a hat with a brim (ushanka, tankist's, knit cap, steel helmet) |
| Coat | Telogreika (quilted channels, to mid-thigh), sheepskin polushubok (hide out, fleece at the collar, cuffs and hem, longer), canvas wind smock (funnel neck, chest pocket, drawcord) |
| Hands | Mittens (knitted backs, leather palms), fur-cuffed leather gauntlets over the sleeves |
| Legs | Quilted trousers, galife breeches flared at the thigh, canvas work trousers patched at the knee |
| Feet | Kirza boots, felt valenki with rubber at the toe, fur-rimmed hide unty with a beaded band; each stands on a boot's blunt last (the foot's own hull), not on the toes it was cut from |
| Back | A plain sack on a rope (6×4 cells), the rucksack with a bedroll (8×6), an alder frame pack with a tent roll and a kettle (10×7) |
| Slung | A bolt-action rifle on its sling, a felling axe |
| Right hand, left hand | The hurricane lantern (lit with `F`), in either |

Left off, a piece shows what's under it: a telnyashka, long johns, wool socks, bare hands. What you
wear decides how the cold takes you (`body.ts`, the numbers in `gear.ts`):

- **Warmth**: each piece keeps out some of the cold; a good whole kit is what the warmth meter is
  tuned for, the base layers alone lose heat twice as fast.
- **Windproof**: what stops the wind takes the edge off a blizzard. The wind smock is thin but stops
  most of it; the sheepskin is warmest; the telogreika is between. A hood, a mask or a scarf help.
- **Load**: everything carried weighs something (a sheepskin 4 kg, the rifle 4, a knit cap 150 g).
  A body carries 14 kg easily, more with a pack (the sack 4 more, the rucksack 10, the frame pack 18);
  past that, running tires you faster, twice as fast at half again over.

Small things (matches, a compass, a tin of meat) ride in four pockets; for now they do nothing.

### The inventory

You, turned to face the camera on the left, the world going on behind; the kit on the right, after
Misery's: what's worn laid out as a body (empty slots in outline, pockets at the hips), the pack as a
grid (Resident Evil's attaché case: each thing takes its own block of cells, turned with `R`, laid
out by hand), and what it all adds up to. Pick a thing up by clicking or dragging it; put it on a
cell, a slot, a pocket, or on yourself to wear it; dropped on one other thing, they change places.
A double click or Shift and a click wears what's packed and packs what's worn; a right click lists
what can be done with it. A new pack takes what the old one held, if it all fits. A hairline runs
from the slot under the pointer to what it dresses, and the camera goes there (the head for a hat,
round the back for a pack); it turns as you drag across yourself. Each piece's picture is drawn from
its own mesh, alone, by the body's material. DESIGN.md (Kit) has the rest.

What moves on its own, from the wind and the walk: the ushanka's flaps (each on its own hinge
bone: tied up over the crown in the warm, swinging down when the cold bites or the snow blows, so a
friend's hat says how cold it is) and their ties, the scarf's tail, the coat's skirt (four bones
round the hips, pushed out by the thighs, swung by starts and stops, lifted on the lee side and
pressed flat on the windward), every loose strap end, the bedroll's cords, the lantern on its bail
(a pendulum on its own bone). The wind is one field (`gfx/wind.ts`): the same gust that bends the
reeds lifts the scarf.

The wind on the body: past a fresh breeze the survivor leans into it from the hips, further the
harder it blows, tipped by each gust before catching themselves, and ducks the head into a
headwind. A headwind holds the walk back and a following one helps it; past a strong blow the
body is dragged downwind, gently, the feet sliding where they stand (never walked: the drag is
apart from the walk, so the legs don't step for it), a little more as a hard gust comes on
(`player.ts`; others' drag is taken out of their measured walk the same way). A wall's lee and a
drift round the legs hold it.

What the weather does to them: snow builds on everything that faces the sky while it falls (the
hat, the shoulders, the pack, the tops of the boots) and melts off by the lantern, under rock or
indoors; frost greys the fur; breath steams every few seconds, quicker when out of breath.

### Colour: one survivor, eight people

The cloth is dyed, worn and dirtied, never clean: a weave in it, paler where it's worn, dirtier low
down where it's been through the snow and mud. The coat is a workwear dye leaning a quarter of the way
toward the player's party colour (their HUD colour), so a friend reads at a distance; the rest is
chosen from the seed out of tones that sit together.

| Part | Tones a seed picks from |
|---|---|
| Coat | olive, field grey, faded navy, brown, black (each leaning toward the party colour) |
| Trousers | soot, field grey, faded navy |
| Fur | black, brown, grey wolf |
| Scarf | oxblood, mustard, grey, moss |
| Pack | olive canvas, tan canvas, black rubberised |

Skin shows only round the eyes in the balaclava's slit; the gas mask's glass and the goggles take
the light.

### Animation

Motion capture from the CMU database (free for any use), retargeted onto the skeleton by
`tools/blender/mocap.py`, each clip one looped cycle, on the spot:

| Clip | Capture | When |
|---|---|---|
| `idle` | 77_02, standing | Still |
| `cold` | 79_68, "cold" | Still and freezing: hunched, shivering, blowing into the hands |
| `walk` | Mixamo, Male Locomotion Pack: walking | Firm ground ahead, 1.6 m/s |
| `back` | Mixamo: Walking Backwards (in place: given travel from the planted foot) | 1.05 m/s, no running back |
| `left`, `right` | Pack: left / right strafe walking | 1.65 m/s |
| `run` | Pack: standard run | Ahead, 4.3 m/s, the free arm pumping |
| `run_left`, `run_right` | Pack: left / right strafe | 4.3 m/s |
| `turn_left`, `turn_right` | Pack: turn 90 (the turn taken out: the feet stepping round) | Standing and turning: a quarter turn a loop |
| `jump` | Pack: jump (its crouch and landing; the game lifts the body) | From take-off through the landing |
| `idle` | Pack: idle | Still (77_02 before) |

Weights are crossfaded (each eases toward its target over about a fifth of a second, all kept summing
to one) and the gaits blend by which way the body goes; the Mixamo takes sit in
`tools/blender/out/mixamo` (setup.sh lists the file names).
| `trudge` | 08_04, slow walk, made a trudge: each knee pulled high out of the drift, leaning in, the hips sunk | Deep snow, about 1 m/s |

The right arm holds the lantern out in each. In the game the clips' phase is the ground covered (so
the feet keep pace with the body), and their weights follow the speed, the snow and the cold. On top
of them: the lantern swings on its own bone as a damped pendulum (the hand's movement and the wind),
the head follows where you look, the body shivers when freezing, the feet sink into deep snow and the
trench they plough stays behind.

## The creature: Shatun

Шатун is what Russians call a bear that woke in the middle of winter and can't go back to sleep: it
walks the snow, starving, and kills what it meets. This one was a bear before the flash; the fallout
grew it past any bear, and its bone grew wrong (docs/GAME.md, *Creatures and senses*).

**Silhouette:** a pale giant, 3.6 m standing and twice a man's width, that moves on its knuckles
and rises to its full height to look at you. Long arms that reach the snow, a short neck sunk into
a hump of shoulder. Antlers of its own bone, enormous and branching wide like a stag's, grown out
through its skull.

**Detail:** white-grey fur, long, matted and frozen into ropes, darker at the hands and feet; snow
caked on the back. Where the antlers broke through, the hide is torn open: raw red flesh around
their roots, strips of skin and velvet hanging from the tines, dried blood down the face. The face
itself is barely there: a skull showing through red meat, the jaw heavy, teeth too many. The chest
is bare grey-pink skin, scarred. Hands like a man's, the fingers too long, black nails.

**How it shows itself:** in the white-out, never in clear air. A shape that could be a snowbank
until it stands. Heard before seen: a low exhale, antlers knocking branches.

**References:** `refs/creature/` (Crimson Desert's White Horn: the pale mass, the antlers through
the skull, the red flesh against white fur). Take the proportions and the colour story; the design
above is our own and changes the anatomy, the face and the way it moves.

Not built yet: it comes with combat (docs/PLAN.md, phase 3).
