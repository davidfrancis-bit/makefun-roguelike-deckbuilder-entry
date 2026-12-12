// Synthesized WebAudio sound effects — no audio files, no network.
// Everything is oscillators + filtered noise shaped by short envelopes.

let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensure() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return ctx; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  return ctx;
}

function tone(freq, dur, { type = 'sine', gain = 0.12, slide = 0, delay = 0 } = {}) {
  const ac = ensure();
  if (!ac || muted) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(dur, { gain = 0.1, freq = 1200, delay = 0 } = {}) {
  const ac = ensure();
  if (!ac || muted) return;
  const t0 = ac.currentTime + delay;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  const amp = ac.createGain();
  amp.gain.value = gain;
  src.connect(filter).connect(amp).connect(ac.destination);
  src.start(t0);
}

export const sfx = {
  click() { tone(660, 0.06, { type: 'triangle', gain: 0.06 }); },
  draw() { noise(0.09, { gain: 0.05, freq: 2400 }); },
  playAttack() { noise(0.16, { gain: 0.14, freq: 900 }); tone(180, 0.14, { type: 'sawtooth', gain: 0.05, slide: -110 }); },
  playSkill() { tone(520, 0.16, { type: 'triangle', gain: 0.08, slide: 260 }); },
  playPower() { tone(262, 0.3, { type: 'triangle', gain: 0.1 }); tone(392, 0.34, { type: 'triangle', gain: 0.09, delay: 0.07 }); tone(523, 0.4, { gain: 0.08, delay: 0.14 }); },
  hurt() { tone(140, 0.2, { type: 'square', gain: 0.07, slide: -70 }); noise(0.12, { gain: 0.08, freq: 500 }); },
  block() { tone(880, 0.1, { type: 'triangle', gain: 0.07 }); tone(1320, 0.12, { gain: 0.04, delay: 0.03 }); },
  burn() { noise(0.3, { gain: 0.09, freq: 700 }); },
  gold() { tone(1180, 0.09, { gain: 0.06 }); tone(1560, 0.14, { gain: 0.06, delay: 0.06 }); },
  heal() { tone(523, 0.22, { gain: 0.07, slide: 180 }); },
  death() { tone(320, 0.5, { type: 'sawtooth', gain: 0.07, slide: -260 }); noise(0.4, { gain: 0.1, freq: 400 }); },
  victory() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.34, { type: 'triangle', gain: 0.09, delay: i * 0.12 })); },
  defeat() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.42, { type: 'triangle', gain: 0.09, delay: i * 0.16 })); },
  turn() { tone(440, 0.08, { type: 'triangle', gain: 0.05 }); },
};
