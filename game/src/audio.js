// Tiny WebAudio synth for EMBERDEEP: no audio files, every sound is a few
// oscillators shaped on the fly. The context only starts after a real user
// gesture, so screenshot renders and autoplay policies stay silent.

let context = null;
let muted = false;

export function ensureAudio() {
  if (context) {
    if (context.state === 'suspended') context.resume();
    return context;
  }
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return null;
  context = new Ctor();
  return context;
}

export function toggleMuted() {
  muted = !muted;
  return muted;
}

export function isMuted() {
  return muted;
}

function tone(freq, seconds, { type = 'sine', gain = 0.12, slideTo = null, delay = 0 } = {}) {
  if (!context || muted) return;
  const t0 = context.currentTime + delay;
  const osc = context.createOscillator();
  const amp = context.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + seconds);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
  osc.connect(amp).connect(context.destination);
  osc.start(t0);
  osc.stop(t0 + seconds + 0.02);
}

export function soundStep() {
  tone(150 + Math.random() * 40, 0.05, { type: 'triangle', gain: 0.03 });
}

export function soundBump() {
  tone(90, 0.09, { type: 'square', gain: 0.05, slideTo: 60 });
}

export function soundGem() {
  tone(1180, 0.12, { gain: 0.09 });
  tone(1770, 0.16, { gain: 0.07, delay: 0.05 });
}

export function soundKey() {
  tone(880, 0.14, { type: 'triangle', gain: 0.11 });
  tone(1318, 0.2, { type: 'triangle', gain: 0.11, delay: 0.09 });
}

export function soundDoor() {
  tone(196, 0.35, { type: 'sawtooth', gain: 0.06, slideTo: 392 });
  tone(784, 0.22, { gain: 0.08, delay: 0.18 });
}

export function soundTrap() {
  tone(420, 0.22, { type: 'sawtooth', gain: 0.1, slideTo: 110 });
}

export function soundWin() {
  [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.28, { type: 'triangle', gain: 0.11, delay: i * 0.11 }));
}

export function soundLose() {
  [392, 330, 262, 196].forEach((f, i) => tone(f, 0.3, { type: 'triangle', gain: 0.1, delay: i * 0.13 }));
}
