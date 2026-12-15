// Synthesised sound effects (Web Audio) so the kiosk needs no audio files.

let ctx: AudioContext | null = null;
let enabled = true;
let volume = 0.6;

export function configureSound(opts: { enabled: boolean; volume: number }) {
  enabled = opts.enabled;
  volume = opts.volume;
}

function ac(): AudioContext | null {
  if (!enabled || typeof AudioContext === "undefined") return null;
  ctx ??= new AudioContext();
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

function tone(freq: number, start: number, dur: number, type: OscillatorType = "sine", gain = 0.3) {
  const c = ac();
  if (!c) return;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.value = freq;
  const t0 = c.currentTime + start;
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain * volume, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(c.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.05);
}

export const sfx = {
  tap: () => tone(660, 0, 0.08, "triangle", 0.15),
  tick: () => tone(880, 0, 0.18, "square", 0.12),
  go: () => {
    tone(1046, 0, 0.12, "triangle", 0.2);
    tone(1318, 0.06, 0.2, "triangle", 0.2);
  },
  shutter: () => {
    const c = ac();
    if (!c) return;
    const len = Math.floor(c.sampleRate * 0.12);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    const src = c.createBufferSource();
    const g = c.createGain();
    g.gain.value = 0.6 * volume;
    src.buffer = buf;
    src.connect(g).connect(c.destination);
    src.start();
    tone(180, 0.02, 0.08, "square", 0.15);
  },
  pop: () => {
    tone(520, 0, 0.07, "sine", 0.25);
    tone(780, 0.04, 0.09, "sine", 0.2);
  },
  chime: () => {
    tone(784, 0, 0.3, "sine", 0.25);
    tone(988, 0.15, 0.3, "sine", 0.25);
    tone(1175, 0.3, 0.45, "sine", 0.25);
  },
  success: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.1, 0.35, "triangle", 0.2)),
  error: () => {
    tone(330, 0, 0.18, "sawtooth", 0.12);
    tone(247, 0.16, 0.3, "sawtooth", 0.12);
  },
};
