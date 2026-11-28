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
};
