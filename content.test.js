const test = require('node:test');
const assert = require('node:assert');
const D = require('./data.js');
const C = require('./content.js');

const SPONSORS = ['morita', 'sakaki', 'shindo', 'kuga'];
const CONTACTS = Object.keys(D.people).filter(id => D.people[id].type === 'contact');
const SCENES = ['kenji1', 'letter', 'ryo', 'kenji2', 'kido', 'arrest', ...SPONSORS.map(m => `test_${m}`)];
const KEYS = ['cash', 'heat', 'hurt', 'loy', 'respect', 'mem', 'flag', 'story', 'say', 'tone', 'oath', 'fail', 'held', 'target', 'xp'];
const words = t => t.trim().split(/\s+/).length;
const within = (n, lo, hi, what) => assert.ok(Number.isInteger(n) && n >= lo && n <= hi, `${what}: ${n} is outside ${lo} to ${hi}`);

// Every mix of loyalty, flags, money and taken places a scene could meet.
const states = [];
for (const kenji of [-100, -50, -20, -19, 0, 29, 30, 100])
  for (const tani of [-100, 0, 30, 100])
    for (const flags of [{}, { rat: true }, { home: true }, { sent: true }, { drawer: true, rat: true }])
      for (const money of [0, 20, 500])
        for (const taker of [null, 'kenji', 'ryo']) {
          const people = Object.fromEntries(Object.keys(D.people).map(id => [id, { loy: 0, mem: [], taken: null, next: 0 }]));
          people.kenji.loy = kenji;
          people.tani.loy = tani;
          people.kuga.taken = taker;
          states.push({ people, flags, actors: { you: { money } } });
        }

function checkEffect(e, what, opening) {
  assert.ok(e && typeof e === 'object', `${what}: missing`);
  for (const k of Object.keys(e)) assert.ok(KEYS.includes(k), `${what}: unknown key ${k}`);
  assert.ok(e.say || e.story, `${what}: nothing tells the player what happened`);
  if ('cash' in e) within(e.cash, 5, opening ? 40 : 50, `${what} cash`);
  if ('heat' in e) within(e.heat, opening ? -10 : -75, 15, `${what} heat`);
  if ('hurt' in e) within(e.hurt, 3, 8, `${what} hurt`);
  if ('held' in e) within(e.held, 1, 10, `${what} held`);
  if ('fail' in e) assert.ok(SPONSORS.includes(e.fail), `${what} fail`);
  if ('target' in e) assert.ok(['freeze', 'yield'].includes(e.target), `${what} target`);
  for (const [p, n] of Object.entries(e.loy || {})) {
    assert.ok(['contact', 'rival'].includes(D.people[p]?.type), `${what} loy ${p}`);
    within(n, -50, 50, `${what} loy ${p}`);
  }
  for (const [m, n] of Object.entries(e.respect || {})) {
    assert.ok(SPONSORS.includes(m), `${what} respect ${m}`);
    within(n, -10, 10, `${what} respect ${m}`);
  }
  for (const p of Object.keys(e.mem || {})) assert.ok(D.people[p], `${what} mem ${p}`);
  if (e.story) {
    const { kind, L, dirt, text } = e.story;
    assert.ok(Object.hasOwn(D.kinds, kind), `${what} kind ${kind}`);
    within(L, 2, opening ? 5 : 6, `${what} L`);
    within(dirt, 0, 3, `${what} dirt`);
    assert.match(text, /^\{n\} .*\.$/, `${what}: story must be a sentence starting with {n}`);
    assert.doesNotMatch(text, /\{n\} (was|were|is|are|has|have)\b|\b(your|his|you)\b/i, `${what}: does not fit every name: ${text}`);
  }
}

function checkChoice(c, what, opening) {
  assert.ok(c.label, `${what}: label`);
  if ('cost' in c) within(c.cost, 1, 60, `${what} cost`);
  checkEffect(c.win, `${what} win`, opening);
  if (c.base === undefined) assert.ok(!c.lose && !c.skill, `${what}: a certain choice cannot be lost`);
  else {
    assert.ok(Object.hasOwn(D.skills, c.skill), `${what} skill`);
    checkEffect(c.lose, `${what} lose`, opening);
  }
}

test('openings have valid shapes and lengths', () => {
  assert.strictEqual(Object.keys(C.openings).length, 18);
  for (const [id, o] of Object.entries(C.openings)) {
    assert.ok(o.title && o.at.length && o.at.every(d => D.districts[d]), `${id}: title or district`);
    if (o.person !== null) {
      assert.ok(CONTACTS.includes(o.person), `${id}: person`);
      assert.deepStrictEqual(o.at, [D.people[o.person].week[0]], `${id}: ${o.person} is never there`);
    }
    assert.ok(words(o.text) <= 45, `${id}: ${words(o.text)} words`);
    assert.ok(o.choices.length === 2 || o.choices.length === 3, `${id}: choices`);
    o.choices.forEach((c, i) => {
      within(c.hours, 3, 14, `${id} ${i} hours`);
      if (c.base !== undefined) within(c.base, 30, 65, `${id} ${i} base`);
      checkChoice(c, `${id} ${i}`, true);
    });
    assert.ok(new Set(o.choices.map(c => c.win.story?.kind)).size > 1, `${id}: every choice tells the same kind of story`);
  }
});

test('districts, kinds and contacts are well spread', () => {
  const all = Object.values(C.openings);
  for (const d of Object.keys(D.districts)) assert.ok(all.filter(o => o.at.includes(d)).length >= 2, `${d} has too few openings`);
  const wins = all.flatMap(o => o.choices.map(c => c.win.story)).filter(Boolean);
  for (const k of ['guts', 'loyalty', 'earner', 'wits']) assert.ok(wins.filter(x => x.kind === k).length >= 10, `${k} is under-served`);
  assert.ok(wins.filter(x => x.L >= 5).length <= wins.length / 8, 'loud stories should be rare');
  assert.ok(all.filter(o => o.person).length >= all.length / 3, 'too few contacts');
});

test('scenes are all present and valid', () => {
  assert.deepStrictEqual(Object.keys(C.scenes).sort(), [...SCENES].sort());
  for (const [id, sc] of Object.entries(C.scenes)) {
    assert.ok(sc.title && (sc.person === null || D.people[sc.person]), id);
    sc.choices.forEach((c, i) => {
      checkChoice(c, `${id} ${i}`, false);
      assert.strictEqual(typeof c.hint, 'string', `${id} ${i} hint`);
      if (id.startsWith('test_')) {
        assert.strictEqual(c.win.oath, true, `${id} ${i} oath`);
        assert.strictEqual(c.lose.fail, id.slice(5), `${id} ${i} fail`);
      }
    });
  }
});

test('every scene reads well and can always be answered', () => {
  for (const s of states) for (const [id, sc] of Object.entries(C.scenes)) {
    const at = `${id} with ${JSON.stringify([s.people.kenji.loy, s.people.tani.loy, s.flags, s.actors.you.money, s.people.kuga.taken])}`;
    const text = sc.text(s, id.startsWith('test_') ? id.slice(5) : null);
    assert.ok(words(text) <= 90, `${at}: ${words(text)} words`);
    const shown = sc.choices.filter(c => !c.when || c.when(s));
    assert.ok(shown.length >= 2, `${at}: too few choices shown`);
    assert.ok(shown.some(c => !(c.need && c.need(s)) && (c.cost || 0) <= s.actors.you.money), `${at}: no way out`);
    for (const c of shown) if (typeof c.base === 'function' && !(c.need && c.need(s))) within(c.base(s), 20, 75, `${at} base`);
  }
});

test('each final test can turn on something done earlier', () => {
  for (const m of SPONSORS) {
    assert.ok(C.scenes[`test_${m}`].choices.some(c => c.need || c.when || c.cost || typeof c.base === 'function'), m);
  }
});

test('favours cover all seven contacts', () => {
  assert.deepStrictEqual(Object.keys(C.favours).sort(), [...CONTACTS].sort());
  for (const [id, f] of Object.entries(C.favours)) {
    within(f.cost, 10, 40, `${id} cost`);
    assert.ok(f.label && f.text, id);
    assert.ok(f.special ? ['boost', 'bury'].includes(f.special) && !f.effect : f.effect, id);
    for (const k of Object.keys(f.effect || {})) assert.ok(KEYS.includes(k), `${id}: unknown key ${k}`);
  }
  assert.ok(C.favours.enoki.effect.hurt < 0 && C.favours.baba.effect.heat < 0);
  assert.ok(Object.hasOwn(D.skills, Object.keys(C.favours.oda.effect.xp)[0]));
});

test('no long dashes or emoji', () => {
  const source = require('node:fs').readFileSync(require.resolve('./content.js'), 'utf8');
  assert.doesNotMatch(source, /[\u2013\u2014]|\p{Extended_Pictographic}/u);
});
