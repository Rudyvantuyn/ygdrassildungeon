/**
 * Little sounds, made in code with the Web Audio API (no sound files): a tock when something lands on the shelf,
 * a ding for a matching pair, rising coin ticks while a sale is counted, a fanfare for a big one.
 */
let ctx: AudioContext | null = null;
let muted = false;

function ac(): AudioContext | null {
  if (muted) return null;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq: number, dur: number, type: OscillatorType = 'square', vol = 0.06, delay = 0, slide = 0): void {
  const a = ac();
  if (!a) return;
  const t = a.currentTime + delay;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

export const sound = {
  get muted() {
    return muted;
  },
  toggle(): boolean {
    muted = !muted;
    return muted;
  },
  place: () => tone(220, 0.07, 'triangle', 0.08),
  pick: () => tone(330, 0.05, 'triangle', 0.05),
  pair: () => {
    tone(880, 0.12, 'square', 0.04);
    tone(1320, 0.16, 'square', 0.03, 0.05);
  },
  /** One coin tick; `step` raises the pitch as the count goes on. */
  coin: (step: number) => tone(660 + step * 55, 0.06, 'square', 0.035),
  mult: (step: number) => tone(440 + step * 80, 0.09, 'sawtooth', 0.03),
  total: () => {
    tone(523, 0.12, 'square', 0.05);
    tone(659, 0.12, 'square', 0.05, 0.08);
    tone(784, 0.25, 'square', 0.05, 0.16);
  },
  big: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.18, 'square', 0.045, i * 0.07)),
  drumroll: () => {
    for (let i = 0; i < 10; i++) tone(120 + (i % 2) * 15, 0.05, 'triangle', 0.06, i * 0.05);
  },
  deal: () => [660, 880, 1100].forEach((f, i) => tone(f, 0.14, 'square', 0.05, i * 0.06)),
  shrug: () => tone(300, 0.18, 'triangle', 0.06, 0, -80),
  walk: () => tone(260, 0.4, 'sawtooth', 0.04, 0, -180),
  buy: () => {
    tone(988, 0.08, 'square', 0.04);
    tone(1319, 0.14, 'square', 0.04, 0.07);
  },
  nope: () => tone(150, 0.15, 'square', 0.05),
};
