// The kit's sounds, made here (DESIGN.md: everything is generated): filtered noise and short tones
// shaped by envelopes, quiet, a little different each time. Cloth rustles as a thing is picked up,
// it lands with a soft thud, a worn piece buckles on, a refusal knocks dully. The context starts on
// the first sound after a press (browsers won't play before one).
let ctx: AudioContext | null = null;
let noise: AudioBuffer | null = null;

function audio() {
  if (!ctx) {
    try {
      ctx = new AudioContext();
    } catch {
      return null;
    }
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

/** A burst of noise through a band: `f` Hz, `q`, `gain`, rising over `a` s and dying over `d` s. */
function hiss(f: number, q: number, gain: number, a: number, d: number, at = 0) {
  const c = audio();
  if (!c || !noise) return;
  const t = c.currentTime + at;
  const src = c.createBufferSource();
  src.buffer = noise;
  src.playbackRate.value = 0.8 + Math.random() * 0.4;
  const band = c.createBiquadFilter();
  band.type = "bandpass";
  band.frequency.value = f * (0.9 + Math.random() * 0.2);
  band.Q.value = q;
  const g = c.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  src.connect(band).connect(g).connect(c.destination);
  src.start(t, Math.random() * 0.5, a + d + 0.05);
}

/** A short tone falling from `f` Hz: a knock, a click of metal. */
function knock(f: number, gain: number, d: number, type: OscillatorType = "sine", at = 0) {
  const c = audio();
  if (!c) return;
  const t = c.currentTime + at;
  const o = c.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  o.frequency.exponentialRampToValueAtTime(f * 0.55, t + d);
  const g = c.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(g).connect(c.destination);
  o.start(t);
  o.stop(t + d + 0.02);
}

export const sound = {
  /** cloth lifted */
  pick() {
    hiss(2400, 0.7, 0.05, 0.02, 0.14);
    hiss(900, 0.9, 0.035, 0.01, 0.1, 0.03);
  },
  /** set down in the pack */
  drop() {
    hiss(500, 0.8, 0.07, 0.005, 0.12);
    knock(120, 0.06, 0.09);
  },
  /** put on: cloth over the body, a buckle */
  wear() {
    hiss(1600, 0.6, 0.05, 0.04, 0.22);
    knock(2100, 0.025, 0.05, "triangle", 0.16);
    knock(2900, 0.018, 0.04, "triangle", 0.2);
  },
  /** it won't go */
  refuse() {
    knock(170, 0.08, 0.12, "triangle");
    knock(150, 0.05, 0.1, "triangle", 0.07);
  },
  /** the panel opening and closing: a long soft rustle */
  open() {
    hiss(1200, 0.5, 0.035, 0.08, 0.35);
  },
  /** a thing turned in the hand */
  turn() {
    hiss(3000, 1.2, 0.03, 0.005, 0.06);
  },
  /** the choice moved on (a line in a conversation): a soft click */
  hover() {
    knock(1800, 0.018, 0.03, "triangle");
  },
  /** a pocket's thing drawn into the hand (`out`), or put back: cloth, and a click */
  draw(out: boolean) {
    hiss(out ? 2200 : 1500, 0.8, 0.045, 0.01, 0.12);
    knock(out ? 2600 : 1900, 0.022, 0.035, "triangle", 0.05);
  },
  /** the lantern off the hook into the hand (`off`), or hung back: the bail's clink, the coat brushed */
  hook(off: boolean) {
    knock(off ? 3100 : 2500, 0.03, 0.06, "triangle");
    knock(off ? 4200 : 3600, 0.016, 0.05, "triangle", 0.04);
    hiss(1300, 0.6, 0.04, 0.03, 0.2, 0.02);
  },
  /** notes and coins into the pocket: paper, then a chink */
  coins() {
    hiss(2600, 0.8, 0.04, 0.01, 0.12);
    knock(3200, 0.03, 0.08, "triangle", 0.06);
    knock(4100, 0.022, 0.07, "triangle", 0.11);
  },
  /** a paper unfolded */
  rustle() {
    hiss(3400, 0.6, 0.045, 0.03, 0.25);
    hiss(1900, 0.8, 0.03, 0.02, 0.18, 0.12);
  },
  /** hands through a house while E is held: cloth, a drawer, something knocked over, a door's creak */
  rummage() {
    for (let i = 0; i < 6; i++) {
      const at = i * 0.21 + Math.random() * 0.1;
      if (Math.random() < 0.6) hiss(700 + Math.random() * 2200, 0.7, 0.04, 0.02, 0.16, at);
      else knock(90 + Math.random() * 140, 0.07, 0.12, "triangle", at);
    }
  },
  /** what was found put away, one thud a thing */
  found(n: number) {
    for (let i = 0; i < n; i++) {
      hiss(500, 0.8, 0.06, 0.005, 0.1, i * 0.12);
      knock(130, 0.05, 0.08, "sine", i * 0.12);
    }
  },
  /** tea poured from the kettle: the note rising as the cup fills */
  pour() {
    const c = audio();
    if (!c || !noise) return;
    const t = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = noise;
    const band = c.createBiquadFilter();
    band.type = "bandpass";
    band.Q.value = 6;
    band.frequency.setValueAtTime(420, t);
    band.frequency.exponentialRampToValueAtTime(1300, t + 1.3);
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.06, t + 0.1);
    g.gain.setValueAtTime(0.06, t + 1.15);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
    src.connect(band).connect(g).connect(c.destination);
    src.start(t, Math.random() * 0.3, 1.45);
  },
  /** eaten: a few crunches of frozen bread or a tin's fat */
  eat() {
    for (let i = 0; i < 4; i++)
      hiss(2600 + Math.random() * 1500, 1.4, 0.05, 0.005, 0.07, i * 0.22 + Math.random() * 0.05);
  },
};
