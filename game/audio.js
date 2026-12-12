// Tiny WebAudio sounds for Lantern Maze. No audio files: every
// sound is an oscillator shaped by hand, so the game ships no
// assets and loads nothing over the network.

let ctx = null;
let muted = false;

function audioContext() {
  if (ctx === null) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

export function setMuted(value) {
  muted = value;
}

export function isMuted() {
  return muted;
}

function tone(freq, dur, type, gain, slideTo) {
  if (muted) return;
  const ac = audioContext();
  if (!ac) return;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ac.currentTime);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + dur);
  amp.gain.setValueAtTime(gain, ac.currentTime);
  amp.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
  osc.connect(amp);
  amp.connect(ac.destination);
  osc.start();
  osc.stop(ac.currentTime + dur);
}

export function playStep() {
  tone(220, 0.06, 'triangle', 0.05, 180);
}

export function playBump() {
  tone(110, 0.09, 'square', 0.06, 70);
}

export function playEmber() {
  tone(660, 0.12, 'sine', 0.09, 990);
  setTimeout(() => tone(990, 0.14, 'sine', 0.08, 1320), 60);
}

export function playKey() {
  tone(520, 0.1, 'triangle', 0.09, 780);
  setTimeout(() => tone(780, 0.16, 'triangle', 0.09, 1040), 80);
}

export function playBurst() {
  tone(330, 0.3, 'sine', 0.1, 880);
}

export function playWisp() {
  tone(300, 0.2, 'sawtooth', 0.07, 120);
}

export function playWin() {
  const notes = [523, 659, 784, 1047];
  notes.forEach((n, i) => setTimeout(() => tone(n, 0.22, 'triangle', 0.1), i * 110));
}

export function playGate() {
  tone(180, 0.25, 'triangle', 0.09, 90);
}
