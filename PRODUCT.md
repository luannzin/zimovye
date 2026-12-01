# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Groups of friends on desktop browsers (Chrome or Edge for WebGPU), up to eight in one world, who
meet from a shared link for evening sessions of co-op survival. One of them opened the world and
sent the link; the others click it and are in. They play with keyboard and mouse.

A public release to strangers comes later (docs/GAME.md, the last phase). Until then the game
explains itself once, through its tips, and never through a tutorial screen.

## Product Purpose

Zimovye is co-op survival in a Soviet backwater the winter after the flash. Friends keep each other
alive in a district of wooden villages, a kolkhoz, a mine and an old fort: the cold, the dark, food,
the sick, and later what lives in the snow. Each phase of docs/GAME.md is a build to play with
friends.

## Positioning

- **A link is the lobby.** No account, no install, no game server: players meet over WebRTC through
  public relays, and whoever is in first hosts.
- **Every link is its own map.** The district is laid out from the link's seed, so a new world is
  new land, and everyone holding the link builds the same one on their own machine.
- **A survival game you can open in a tab** that holds an AAA bar for its light, its snow and its
  interface.

## Operating Context

- Played in a browser tab, often fullscreen, at night, in sessions of an hour or more; a day in the
  world lasts 48 minutes.
- The world keeps running behind every screen: the menu, the kit and the map never pause it, and
  other players may be acting meanwhile.
- Each world saves in each player's browser; anyone who played it can load it again.
- The developer and the playtesters test in the browser and report back with screenshots.

## Capabilities and Constraints

- Up to eight players a world; the host runs the shared rules, and everything from the network or a
  save is checked where it's read.
- The land comes from the seed; what stands on it and how it looks comes from the best source that's
  ours to use: photoscanned CC0 and licensed assets, Blender, code. Every outside asset's licence is
  on file (`assets/LICENSES.md`).
- Keyboard and mouse only. Gamepad support is undecided and would be its own change.
- The frame budget holds on an integrated laptop GPU (Ryzen 5700U) at Medium.
- **Language:** the game speaks Brazilian Portuguese. Russian stays as the setting's flavour: under
  place and item names, on signs, on paper found in the world. One language, no translation
  system. Code, comments and docs stay in English.

## Brand Commitments

- The name Zimovye (зимовье, a trapper's winter hut) and its mark, the Column over the ridge in a
  ring (`apps/client/src/ui/mark.tsx`).
- The studio card reads BY LUAN.
- The setting is binding: a Soviet district in the winter after the flash, its people, its paper and
  its signs. The interface belongs to that world and to no other game's.
- The look and its rules live in `DESIGN.md`; the references and what each teaches in
  `docs/REFERENCES.md`.

## Evidence on Hand

- The playable build: the first playable (docs/GAME.md), with the village, the mine, Ilya's fever,
  saves and hosts.
- Reference frames in `refs/` (gitignored, fetched by `docs/refs.sh` where they can be), including
  the user's play-test frames of the interface in `refs/ui-now/`.
- No player numbers, reviews, testimonials or press exist. None may be invented.

## Product Principles

1. **The world first.** Nothing covers the middle of the frame while playing; the menu is the world.
2. **Say nothing until it matters,** then say it at a glance, and go quiet again.
3. **Friction is a choice the player makes,** never an annoyance: what you keep in your pockets, the
   lantern's oil, the road at night.
4. **Our own.** Learn the principles from the references, draw everything ourselves.
5. **Together.** Every system reads well when eight people are in it at once.

## Accessibility & Inclusion

- Keyboard focus gets everything hover gets; the menu answers the arrows and Enter.
- Reduced motion is first-class: slides become fades, camera moves become cuts, the blowing snow
  stops.
