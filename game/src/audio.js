// audio.js — synthesized Web Audio effects. No audio files, no network:
// every sound is a few oscillators/noise shaped by an envelope.

let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensureCtx() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, { type = 'sine', gain = 0.16, slideTo = null, delay = 0 } = {}) {
  if (muted) return;
  const ac = ensureCtx();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noiseBurst(dur, { gain = 0.2, freq = 900, delay = 0 } = {}) {
  if (muted) return;
  const ac = ensureCtx();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = freq;
  const amp = ac.createGain();
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(amp).connect(ac.destination);
  src.start(t0);
}

export const sfx = {
  select() { tone(660, 0.07, { type: 'triangle', gain: 0.08 }); },
  move() { noiseBurst(0.12, { gain: 0.07, freq: 500 }); tone(220, 0.1, { type: 'triangle', gain: 0.05, slideTo: 180 }); },
  swing() { noiseBurst(0.16, { gain: 0.16, freq: 2400 }); },
  bow() { tone(900, 0.14, { type: 'sawtooth', gain: 0.05, slideTo: 300 }); noiseBurst(0.1, { gain: 0.08, freq: 3000 }); },
  hit() { noiseBurst(0.18, { gain: 0.24, freq: 700 }); tone(140, 0.18, { type: 'square', gain: 0.1, slideTo: 70 }); },
  crit() { tone(1180, 0.2, { type: 'square', gain: 0.1, slideTo: 500 }); noiseBurst(0.24, { gain: 0.26, freq: 1200 }); },
  miss() { noiseBurst(0.14, { gain: 0.1, freq: 3600 }); tone(520, 0.12, { type: 'sine', gain: 0.06, slideTo: 340 }); },
  blast() { noiseBurst(0.5, { gain: 0.34, freq: 420 }); tone(90, 0.45, { type: 'sine', gain: 0.24, slideTo: 40 }); },
  heal() { [523, 659, 784].forEach((f, i) => tone(f, 0.22, { type: 'sine', gain: 0.1, delay: i * 0.09 })); },
  stun() { tone(196, 0.3, { type: 'square', gain: 0.09, slideTo: 98 }); },
  death() { tone(320, 0.5, { type: 'sawtooth', gain: 0.1, slideTo: 55 }); noiseBurst(0.4, { gain: 0.16, freq: 600 }); },
  turn() { tone(440, 0.12, { type: 'triangle', gain: 0.09 }); tone(587, 0.16, { type: 'triangle', gain: 0.09, delay: 0.1 }); },
  victory() { [392, 523, 659, 784, 1046].forEach((f, i) => tone(f, 0.34, { type: 'triangle', gain: 0.13, delay: i * 0.13 })); },
  defeat() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.4, { type: 'triangle', gain: 0.12, delay: i * 0.17 })); },
};
