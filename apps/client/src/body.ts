// The survivor's body: stamina spent running, warmth lost to the cold and won back by the lantern or
// a roof of rock, radiation taken from the bad water, and health that pays for the last two. Snow
// builds up on you in the open snowfall, stops under a roof or a crown, and comes off by the lantern
// and under cover; a coat of it chills you, and standing in a wall's lee keeps the wind off. Rates
// are per second, tuned so a full body lasts a few minutes in the open snow without a light.
// Through the ice (ice.ts): the cold shock takes the breath; wet clothes keep nothing of the cold off,
// dry slowly and freeze stiff in the meantime; out of breath in deep water, or pinned under the ice
// by the current, the body drowns.
import type { Vitals } from "./ui/store";

export type Exposure = {
  running: boolean;
  /** how deep the snow is underfoot (0..1): running through it costs more */
  deep: number;
  /** 1 under the open sky, 0 under rock */
  open: number;
  /** how hard the snow is blowing here (the mood's snowfall, 0..1) */
  cold: number;
  lantern: boolean;
  /** how bad the water is here (the mood's green motes, 0..1) */
  bad: number;
  /** how much is overhead against the falling snow, 0..1 (world: wind.ts) */
  cover: number;
  /** how far out of the wind, in a wall's lee, 0..1 */
  lee: number;
  /** how much of the cold the clothes keep off (gear.ts `wrapped`: a good whole kit is about 0.75) */
  wrapped: number;
  /** how much of the wind they stop (gear.ts `windproof`: a quilted coat and a hat about 0.4) */
  windproof: number;
  /** what's carried over what the body takes easily (gear.ts `load` / `capacity`: 1 at the limit) */
  load: number;
  /** how much of the body is in the water: 1 swimming, a share of it wading (player.ts) */
  immersed: number;
  /** swimming, or heaving on the ice's edge to climb out (both cost breath) */
  swimming: boolean;
  climbing: boolean;
  /** pinned under the ice by the current, 0..1 */
  dragged: number;
  /** how near a fire, 0..1 (1 at arm's length): it warms, dries and melts the snow off the coat */
  fire: number;
};

// Hunger and thirst, per second: a full belly lasts about two days of play (sim.ts DAY: 48 minutes),
// water about one; empty, either wears the health down in ten minutes or so, and an empty belly lets
// the cold in faster.
const HUNGER = 1 / (2 * 2880),
  THIRST = 1 / 2880,
  STARVE = 0.0015;

const clamp = (x: number) => Math.min(1, Math.max(0, x));

/**
 * Snow on a body after `dt` seconds: it settles in the open snowfall (a blizzard covers you in a
 * few minutes), slower with a lit lantern in the hand, and slides and melts off under cover.
 */
export function settle(snow: number, dt: number, fall: number, open: number, cover: number, lit: boolean) {
  const builds = fall * open * (1 - cover) * 0.006;
  const sheds = (lit ? 0.0025 : 0) + (1 - open) * 0.02 + cover * 0.006;
  return clamp(snow + (builds - sheds) * dt);
}

export function makeBody() {
  const v: Vitals = { health: 1, stamina: 1, warmth: 1, rad: 0, food: 0.8, water: 0.8 };
  let rested = 0,
    spent = false,
    // seconds of cold shock left (the gasp on going in), and whether the body was in last frame
    shock = 0,
    was = false;
  const self = {
    v,
    /** snow settled on you, 0..1 */
    snow: 0,
    /** how wet the clothes are, 0..1 (soaked through in the water) */
    wet: 0,
    /** how stiff they've frozen, wet in the cold, 0..1 (slows every step: player.ts) */
    stiff: 0,
    /** true the frame the body went into the water past the waist */
    get plunged() {
      return shock > 2.9;
    },
    /** Out of breath at zero; running again once a third has come back. */
    get canRun() {
      return !spent;
    },
    /** Returns true when the body gives out. */
    update(dt: number, e: Exposure) {
      // going in past the waist: the cold shock takes the breath for a few seconds
      const inNow = e.immersed > 0.6;
      if (inNow && !was) shock = 3;
      was = inNow;
      shock = Math.max(0, shock - dt);
      if (shock > 0) {
        v.stamina = 0;
        spent = true;
      }
      // heaving on the ice and swimming hard cost breath as running does; treading water, a little
      // comes back
      if (e.climbing || (e.swimming && e.running)) {
        v.stamina = clamp(v.stamina - (e.climbing ? 0.09 : 0.06) * dt);
        rested = 0;
        if (v.stamina === 0) spent = true;
      } else if (e.swimming && shock === 0) v.stamina = clamp(v.stamina + 0.06 * dt);
      // wet clothes: soaked through at once in the water (the legs wading); they dry slowly by the
      // lantern and under a roof, a little in the dry cold air (it sublimes off)
      const dries = 0.0007 + (e.lantern ? 0.0035 : 0) + (1 - e.open) * 0.003 + e.fire * 0.012;
      self.wet = clamp(Math.max(self.wet - dries * dt, e.immersed));
      // wet in the cold, the clothes freeze stiff in a minute or so; they thaw as they dry
      self.stiff = clamp(
        self.stiff + (self.wet > 0.35 && e.immersed < 0.1 ? 0.012 * e.open : -0.02 * (1 - self.wet)) * dt,
      );
      if (e.running) {
        // (past the limit a load makes running dearer: half again at a fifth over, twice at half over)
        const heavy = 1 + 2.5 * Math.max(0, e.load - 1);
        v.stamina = clamp(v.stamina - 0.07 * (1 + 0.8 * e.deep) * heavy * dt);
        rested = 0;
        if (v.stamina === 0) spent = true;
      } else if (!e.swimming && !e.climbing) {
        rested += dt;
        if (rested > 0.9 && shock === 0) v.stamina = clamp(v.stamina + 0.28 * dt);
      }
      if (spent && v.stamina > 0.33) spent = false;

      self.snow = settle(self.snow, dt, e.cold, e.open, e.cover, e.lantern || e.fire > 0.3);
      // the wind takes the heat; a wall's lee keeps most of it off, and snow on the coat chills; the
      // clothes decide how fast (a good whole kit as tuned, stripped to the base layer twice as fast),
      // and what stops the wind takes the edge off a blizzard (tuned at a quilted coat and a hat)
      // wet clothes keep nothing off (the wind through them takes the heat many times faster), and
      // the water itself takes it faster still: soaked in the open, a full body is spent in under a
      // minute; in the water, half that
      const wrap = (1.5 - e.wrapped * (1 - 0.7 * self.wet)) / 0.75;
      const gale = (1 - 0.7 * e.windproof * (1 - self.wet)) / (1 - 0.7 * 0.4);
      const chill =
        ((e.open * (1 - 0.6 * e.lee) * (0.004 + e.cold * 0.004 * gale) +
          self.snow * 0.002 +
          self.wet * 0.011) *
          wrap +
          e.immersed * 0.022) *
        (1 + 0.4 * (1 - v.food));
      const heat =
        (e.lantern ? 0.012 : 0) +
        (1 - e.open) * 0.003 +
        (e.running || e.swimming ? 0.002 : 0) +
        e.fire * 0.035;
      v.warmth = clamp(v.warmth - (chill - heat) * dt);
      v.rad = clamp(v.rad + (e.bad * 0.006 - 0.002) * dt);
      v.food = clamp(v.food - HUNGER * (e.running ? 1.5 : 1) * dt);
      v.water = clamp(v.water - THIRST * (e.running ? 1.5 : 1) * dt);

      let hurt = 0;
      if (v.warmth === 0) hurt += 0.01;
      // out of breath in deep water, the head goes under; under the ice, the end comes quickly
      if (e.swimming && v.stamina === 0 && shock === 0) hurt += 0.03;
      hurt += e.dragged * 0.09;
      if (v.rad > 0.75) hurt += 0.008;
      if (v.food === 0) hurt += STARVE;
      if (v.water === 0) hurt += STARVE;
      const mends = v.warmth > 0.4 && v.rad < 0.5 && v.food > 0.1 && v.water > 0.1;
      v.health = clamp(v.health + (hurt ? -hurt : mends ? 0.006 : 0) * dt);
      return v.health === 0;
    },
    /** Eats, drinks or dresses a wound with a thing of these numbers (gear.ts `food`, `drink`, `heal`). */
    use(k: { food?: number; drink?: number; heal?: number }) {
      v.food = clamp(v.food + (k.food ?? 0));
      v.water = clamp(v.water + (k.drink ?? 0));
      v.health = clamp(v.health + (k.heal ?? 0));
    },
    reset() {
      // (coming to by the fire, someone has got something into you)
      Object.assign(v, {
        health: 1,
        stamina: 1,
        warmth: 1,
        rad: 0,
        food: Math.max(v.food, 0.4),
        water: Math.max(v.water, 0.4),
      });
      self.snow = 0;
      self.wet = 0;
      self.stiff = 0;
      shock = 0;
      was = false;
      spent = false;
    },
  };
  return self;
}
