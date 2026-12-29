// Every sound in the game, made on the spot with Web Audio.
const Sound = (() => {
  'use strict';

  const KEY = 'kurohama-muted';
  const VOLUME = 0.35;
  const REPEAT = 0.08;
  const SILENT = 0.0001; // exponential ramps cannot reach 0

  // Voices: [start s, Hz, length s, peak, wave, attack s = 0.005, glide to Hz = same]
  // For 'noise', Hz is the low-pass cutoff. Tunes use the in scale on A: A Bb D E F.
  const SOUNDS = {
    choose: [[0, 900, 0.07, 0.3, 'triangle', 0.002, 420], [0, 2200, 0.03, 0.15, 'noise', 0.001]],
    go: [[0, 420, 0.12, 0.6, 'noise', 0.004], [0, 130, 0.1, 0.35, 'sine', 0.004, 70], [0.24, 340, 0.12, 0.4, 'noise', 0.004]],
    word: [[0, 587.33, 0.3, 0.14, 'sine', 0.04], [0.16, 698.46, 0.45, 0.11, 'sine', 0.04]],
    good: [[0, 587.33, 0.5, 0.25, 'triangle'], [0.13, 698.46, 0.5, 0.25, 'triangle'], [0.26, 659.26, 0.5, 0.25, 'triangle'], [0.42, 880, 0.9, 0.28, 'triangle']],
    bad: [[0, 174.61, 0.35, 0.4, 'triangle', 0.01, 165], [0.2, 116.54, 0.6, 0.45, 'triangle', 0.01, 110]],
    // Bell partials are not whole multiples, and the close pair beats slowly.
    scene: [[0, 146, 4.5, 0.25, 'sine'], [0, 147.2, 4.5, 0.2, 'sine'], [0, 292, 3, 0.14, 'sine'], [0, 365, 2.2, 0.1, 'sine'], [0, 613, 1.2, 0.06, 'sine'], [0, 500, 0.08, 0.25, 'noise', 0.002]],
    police: [[0, 196, 0.4, 0.3, 'triangle', 0.05], [0.42, 185, 0.6, 0.3, 'triangle', 0.05]],
    win: [[0, 220, 1.5, 0.22, 'triangle'], [0, 440, 0.8, 0.25, 'triangle'], [0.3, 587.33, 0.8, 0.25, 'triangle'], [0.6, 659.26, 0.8, 0.25, 'triangle'], [0.9, 698.46, 0.8, 0.25, 'triangle'], [1.2, 659.26, 0.8, 0.25, 'triangle'], [1.6, 880, 1.4, 0.28, 'triangle'], [1.6, 220, 1.4, 0.22, 'triangle']],
    lose: [[0, 349.23, 0.9, 0.25, 'triangle', 0.01], [0.5, 329.63, 0.9, 0.24, 'triangle', 0.01], [1, 233.08, 1, 0.24, 'triangle', 0.01], [1.6, 220, 1.4, 0.24, 'triangle', 0.01], [1.6, 110, 1.4, 0.2, 'sine', 0.01]],
  };

  let ctx = null, limiter, master, noise, muted = false;
  const last = {};
  try { muted = localStorage.getItem(KEY) === '1'; } catch { /* storage blocked */ }

  function build() {
    const Ctx = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Ctx) return;
    const c = new Ctx();
    limiter = c.createDynamicsCompressor();
    limiter.threshold.value = -12;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.15;
    // Volume sits after the limiter because browsers add make-up gain inside it.
    master = c.createGain();
    master.gain.value = muted ? 0 : VOLUME;
    limiter.connect(master);
    master.connect(c.destination);
    noise = c.createBuffer(1, Math.ceil(c.sampleRate / 4), c.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    ctx = c;
  }

  function unlock() {
    try {
      if (!ctx) build();
      if (ctx && ctx.state !== 'running') ctx.resume()?.catch(() => {});
    } catch { /* no sound is fine */ }
  }

  function voice(now, [at, hz, len, peak, wave, attack = 0.005, to = hz]) {
    const t = now + at, end = t + len;
    const isNoise = wave === 'noise';
    const src = isNoise ? ctx.createBufferSource() : ctx.createOscillator();
    const env = ctx.createGain();
    const nodes = [src, env];
    if (isNoise) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = hz;
      src.buffer = noise;
      src.connect(filter);
      filter.connect(env);
      nodes.push(filter);
    } else {
      src.type = wave;
      src.frequency.setValueAtTime(hz, t);
      src.frequency.exponentialRampToValueAtTime(to, end);
      src.connect(env);
    }
    env.gain.setValueAtTime(SILENT, t);
    env.gain.exponentialRampToValueAtTime(peak, t + attack);
    env.gain.exponentialRampToValueAtTime(SILENT, end);
    env.connect(limiter);
    src.onended = () => nodes.forEach(n => n.disconnect());
    src.start(t);
    src.stop(end);
  }

  function play(name) {
    try {
      if (muted || !ctx || ctx.state !== 'running' || !Object.hasOwn(SOUNDS, name)) return;
      const now = ctx.currentTime;
      if (now - last[name] < REPEAT) return;
      last[name] = now;
      SOUNDS[name].forEach(v => voice(now, v));
    } catch { /* no sound is fine */ }
  }

  function setMuted(on) {
    muted = Boolean(on);
    if (ctx) master.gain.value = muted ? 0 : VOLUME; // also cuts what is ringing
    try { localStorage.setItem(KEY, muted ? '1' : '0'); } catch { /* storage blocked */ }
  }

  // Capture phase, so the context exists before the screen handles the same gesture.
  if (typeof addEventListener === 'function') {
    ['pointerdown', 'pointerup', 'keydown'].forEach(e => addEventListener(e, unlock, true));
  }

  return { play, setMuted, get muted() { return muted; } };
})();
if (typeof module !== 'undefined') module.exports = Sound;
