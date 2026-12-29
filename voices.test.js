const test = require('node:test');
const assert = require('node:assert');
const D = require('./data.js');
const V = require('./voices.js');

const ids = Object.keys(D.people);
const sponsors = ids.filter(id => D.people[id].type === 'sponsor');

function state({ hour = 8, feeling = 0, heat = 0, money = 50, hurt = false, rat = false, taken = null, over = null } = {}) {
  return {
    hour, over, flags: rat ? { rat } : {},
    actors: { you: { heat, money, hurtUntil: hurt ? hour + 48 : 0,
      respect: Object.fromEntries(sponsors.map(id => [id, Math.max(0, feeling)])) } },
    people: Object.fromEntries(ids.map(id => [id, { loy: feeling, mem: [], next: 0, taken: sponsors.includes(id) ? taken : null }])),
  };
}
const good = (out, where) => assert.ok(typeof out === 'string' && out && !/[{}]|undefined/.test(out), `${where}: ${out}`);

test('everyone has a line in every state, repeatable, and the state is untouched', () => {
  for (let day = 0; day < 12; day++) for (const feeling of [-100, 0, 20, 40, 60, 100]) for (const heat of [0, 30, 60, 99])
    for (const money of [0, 50]) for (const hurt of [false, true]) for (const rat of [false, true]) for (const taken of [null, 'kenji', 'ryo']) {
      const s = state({ hour: day * 24 + 8, feeling, heat, money, hurt, rat, taken });
      const before = JSON.stringify(s);
      for (const id of ids) {
        const first = V.line(s, id);
        good(first, id);
        assert.equal(V.line(s, id), first);
      }
      assert.equal(JSON.stringify(s), before);
      s.hour += 10;
      if (!hurt) for (const id of ids) assert.equal(V.line(s, id), V.line({ ...s, hour: s.hour - 10 }, id));
    }
});

test('trouble and a taken place are spoken of', () => {
  for (const id of ids) {
    assert.equal(V.line(state({ hurt: true }), id), V.text[id].hurt);
    assert.equal(V.line(state({ money: 0 }), id), V.text[id].broke);
    assert.equal(V.line(state({ rat: true }), id), V.text[id].rat);
    if (id !== 'kido') assert.equal(V.line(state({ heat: 80 }), id), V.text[id].hot);
  }
  for (const id of sponsors) assert.match(V.line(state({ feeling: 80, taken: 'ryo' }), id), /Ryo/);
});

test('a visit every third day does not repeat itself', () => {
  for (const id of ids) assert.notEqual(V.line(state({ hour: 8 }), id), V.line(state({ hour: 80 }), id));
});

test('everyone has an epilogue, and every ending a headline', () => {
  for (const reason of ['oath', 'season', 'rent', 'prison', 'taken']) for (const member of reason === 'oath' ? sponsors : [null])
    for (const feeling of [-50, 0, 80]) {
      const s = state({ feeling, over: { win: reason === 'oath', reason, member, day: 90, text: '' } });
      const before = JSON.stringify(s);
      good(V.headline(s), reason);
      for (const id of ids) good(V.epilogue(s, id), id);
      if (member) assert.equal(V.epilogue(s, member), V.text[member].own);
      assert.equal(JSON.stringify(s), before);
    }
});

test('the writing: complete, no repeats, 22 words at most, plain punctuation', () => {
  assert.deepEqual(Object.keys(V.text).sort(), [...ids].sort());
  const all = [];
  (function walk(x) { typeof x === 'string' ? all.push(x) : Object.values(x).forEach(walk); })([V.text, V.headlines]);
  assert.equal(new Set(all).size, all.length);
  for (const t of all) {
    assert.ok(t.split(/\s+/).length <= 22, `${t.split(/\s+/).length} words: ${t}`);
    assert.doesNotMatch(t, /[^\x20-\x7e]/, t);
  }
});
