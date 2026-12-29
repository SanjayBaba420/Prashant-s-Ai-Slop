const test = require('node:test');
const assert = require('node:assert');

const NAMES = ['choose', 'go', 'word', 'good', 'bad', 'scene', 'police', 'win', 'lose'];
let ctxs, sources, live, store, handlers;

const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime(v) { assert.ok(v > 0); } });
const node = () => ({
  gain: param(), frequency: param(), threshold: param(), knee: param(), ratio: param(), attack: param(), release: param(),
  connect() { live.add(this); }, disconnect() { live.delete(this); },
});
class FakeContext {
  constructor() { this.state = 'suspended'; this.currentTime = 0; this.sampleRate = 8000; this.destination = {}; ctxs.push(this); }
  resume() { this.state = 'running'; return Promise.resolve(); }
  source() { const n = node(); n.start = t => { n.from = t; sources.push(n); }; n.stop = t => { n.to = t; }; return n; }
  createOscillator() { return this.source(); }
  createBufferSource() { return this.source(); }
  createGain() { return node(); }
  createBiquadFilter() { return node(); }
  createDynamicsCompressor() { return node(); }
  createBuffer(_, n) { return { getChannelData: () => new Float32Array(n) }; }
}

const fakeStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); } };
const define = (name, value) => Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });

function load({ Ctx = FakeContext, storage = fakeStorage, saved = {} } = {}) {
  ctxs = []; sources = []; live = new Set(); store = saved; handlers = {};
  define('AudioContext', Ctx);
  define('localStorage', storage);
  define('addEventListener', (e, f) => { handlers[e] = f; });
  delete require.cache[require.resolve('./sound.js')];
  return require('./sound.js');
}
const gesture = () => handlers.pointerdown();

test('every name schedules something, lasts under 5 seconds and frees its nodes', () => {
  for (const name of NAMES) {
    const S = load();
    gesture();
    const idle = live.size;
    S.play(name);
    assert.ok(sources.length > 0, name);
    const end = Math.max(...sources.map(s => s.to));
    assert.ok(end <= 5, name);
    if (name === 'win' || name === 'lose') assert.ok(Math.abs(end - 3) < 0.01, name);
    sources.forEach(s => s.onended());
    assert.equal(live.size, idle, name);
  }
});

test('nothing starts before a gesture, and early calls are dropped', () => {
  const S = load();
  S.play('good');
  assert.equal(ctxs.length, 0);
  gesture();
  assert.equal(sources.length, 0);
  ctxs[0].state = 'suspended';
  S.play('good');
  assert.equal(sources.length, 0);
  handlers.keydown();
  S.play('good');
  assert.ok(sources.length > 0);
  assert.equal(ctxs.length, 1);
});

test('unknown names do nothing', () => {
  const S = load();
  gesture();
  for (const n of ['nope', 'toString', '', undefined, null, {}]) S.play(n);
  assert.equal(sources.length, 0);
});

test('missing or broken audio and storage are harmless', () => {
  const blocked = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  class Broken { constructor() { throw new Error('no audio'); } }
  class Refused extends FakeContext { resume() { return Promise.reject(new Error('not allowed')); } }
  for (const Ctx of [undefined, Broken, Refused]) {
    // null, not undefined, or the default FakeContext would be used
    const S = load({ Ctx: Ctx ?? null, storage: blocked });
    gesture();
    NAMES.forEach(S.play);
    S.setMuted(true);
    assert.equal(S.muted, true);
    assert.equal(sources.length, 0);
  }
});

test('mute silences, is remembered and can be undone', () => {
  let S = load();
  assert.equal(S.muted, false);
  gesture();
  S.setMuted(true);
  S.play('good');
  assert.equal(sources.length, 0);
  S = load({ saved: store });
  assert.equal(S.muted, true);
  gesture();
  S.setMuted(false);
  S.play('good');
  assert.ok(sources.length > 0);
});

test('the same sound within 80 ms plays once', () => {
  const S = load();
  gesture();
  S.play('choose');
  const once = sources.length;
  ctxs[0].currentTime = 0.05;
  S.play('choose');
  assert.equal(sources.length, once);
  S.play('go');
  assert.ok(sources.length > once);
  const both = sources.length;
  ctxs[0].currentTime = 0.1;
  S.play('choose');
  assert.equal(sources.length, both + once);
});
