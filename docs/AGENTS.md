# docs

## Purpose

What the game is and where it's going. The root's `README.md` (for players), `PRODUCT.md` (who
it's for, its promises, its language) and `DESIGN.md` (the look) sit beside these.

## Ownership

| File | Answers | Read these sections |
|---|---|---|
| `GAME.md` | The game: loop, story, village, creatures, how it's built, the phases | *The first playable* for what exists; *Order of work: the phases* for what's next; *How it's built* for architecture; *Decisions* for settled questions |
| `NEXT.md` | The brief for the agent who continues the graphics pass: the open improvements, light, the snow's surface, the people rebuilt; how the user works and what's been learned | All of it, before starting |
| `PLAN.md` | Why this stack; the visual AAA pass, step by step; the interface pass (the HUD, kit and map made our own); the performance and fidelity pass; the frame budget | *Decisions*, *The AAA pass*, *The interface pass*, *The performance and fidelity pass*, *Frame budget* |
| `CHARACTERS.md` | The survivor, the gear and its colours, the Shatun | the part on the thing changed |
| `REFERENCES.md` | Each reference game and what it teaches | the one for the feature at hand |
| `refs.sh` | Fetches the reference images into `refs/` (gitignored) | |

## Local contracts

- **When a phase or a step ships,** move it to done in `GAME.md` (its phase, and *The first
  playable* while that is the current build) or `PLAN.md` (*The AAA pass*), in a line or two that
  names the files, and drop what it made stale.
- **Docs say what is and what's planned,** never how it got there; history lives in git.
- **One fact, one place:** link to the section that owns it instead of repeating it.
