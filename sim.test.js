const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./data.js');
const Sim = require('./sim.js');

const win = member => ({ label: 'Take the oath', skill: 'guts', base: s => (s.flags.sure ? 1000 : -1000), win: { oath: true }, lose: { fail: member, say: 'Sent away.' } });
const plain = (id, extra = {}) => ({ title: id, person: 'kenji', text: () => id, choices: [{ label: 'Go on', hint: 'Nothing happens', win: {} }], ...extra });
const FIXTURE = {
  openings: {
    fight: {
      title: 'Fight', at: ['docks', 'market'], person: null, text: 'A fight.',
      choices: [
        { label: 'Win it', hours: 6, win: { cash: 5, story: { kind: 'guts', L: 4, dirt: 1, text: '{n} won a fight.' } } },
        { label: 'Risk it', skill: 'guts', base: 45, hours: 4, cost: 3, win: { cash: 20, story: { kind: 'guts', L: 3, dirt: 2, text: '{n} won a fight.' } }, lose: { hurt: 4, heat: 5, say: 'It went badly.' } },
      ],
    },
    deal: {
      title: 'Deal', at: ['towers', 'station'], person: 'tani', text: 'A deal.',
      choices: [{ label: 'Take it', skill: 'wits', base: 60, hours: 5, win: { cash: 15, loy: { tani: 5 }, mem: { tani: 'You were fair.' }, story: { kind: 'earner', L: 4, dirt: 0, text: '{n} made money.' } }, lose: { cash: -5 } }],
    },
    favour: {
      title: 'Favour', at: ['oldtown', 'canal'], person: 'enoki', text: 'A favour.',
      choices: [{ label: 'Help', skill: 'charm', base: 60, hours: 8, win: { story: { kind: 'loyalty', L: 5, dirt: 0, text: '{n} stood by a friend.' } }, lose: {} }],
    },
    cards: {
      title: 'Cards', at: ['racecourse', 'market'], person: null, text: 'Cards.',
      choices: [{ label: 'Play', skill: 'wits', base: 50, hours: 3, cost: 5, win: { cash: 12, story: { kind: 'wits', L: 4, dirt: 1, text: '{n} read the table.' } }, lose: { story: { kind: 'wits', L: 1, dirt: 3, text: '{n} was caught.' } } }],
    },
  },
  scenes: {
    kenji1: plain('kenji1'), letter: plain('letter'), ryo: plain('ryo'), kenji2: plain('kenji2'), kido: plain('kido'),
    arrest: plain('arrest', { choices: [
      { label: 'Say nothing', win: { held: 10, heat: -70 } },
      { label: 'Secret', when: s => s.flags.never, win: {} },
      { label: 'Buy your way out', cost: 500, win: {} },
      { label: 'Talk', hint: s => `Arrest ${s.arrests}`, need: s => (s.flags.rat ? null : 'You know nothing.'), win: { story: { kind: 'rat', L: 3, dirt: 0, text: '{n} talked.' } } },
    ] }),
  },
  favours: {
    suzu: { cost: 15, label: 'Spread the word', text: '', special: 'boost' },
    hori: { cost: 20, label: 'Kill a story', text: '', special: 'bury' },
    baba: { cost: 10, label: 'Lose a file', text: '', effect: { heat: -20 } },
    enoki: { cost: 10, label: 'Patch you up', text: '', effect: { hurt: -2, xp: { guts: 4 } } },
  },
};
for (const m of ['morita', 'sakaki', 'shindo', 'kuga']) FIXTURE.scenes[`test_${m}`] = plain(`test_${m}`, { person: m, choices: [win(m)] });
Sim.useContent(FIXTURE);

const copy = s => JSON.parse(JSON.stringify(s));
const SCENES = ['kenji1', 'letter', 'ryo', 'kenji2', 'kido'];

// A game with nothing going on: rivals locked up, no scenes due, no openings.
function quiet(hour = 8) {
  const s = Sim.create(1, 'clerk');
  s.hour = hour;
  s.openings = [];
  for (const id of SCENES) s.done[id] = true;
  for (const r of ['kenji', 'ryo']) s.actors[r].act = { type: 'held', arriveAt: 0, until: 1e6, dest: 'civic', opening: null, choice: null, person: null };
  return s;
}
function put(s, t, at) {
  const id = s.nextId++;
  s.openings.push({ id, t, at, until: s.hour + 200, by: null });
  return id;
}
function run(s, hours) { for (let i = 0; i < hours; i++) Sim.step(s); }
const ok = result => assert.equal(result, null);

function dice(seed) {
  let x = seed;
  return n => { x = (Math.imul(x, 1103515245) + 12345) >>> 0; return (x >>> 8) % n; };
}

// Plays by its own dice, not the game's, so runs with the same dice give the same commands.
function player(seed) {
  const pick = dice(seed);
  return s => {
    if (s.scene) {
      const open = Sim.scene(s).choices.flatMap((c, i) => (c.ok ? [i] : []));
      return Sim.cmd(s, 'you', { type: 'scene', choice: open[pick(open.length)] });
    }
    if (!s.actors.you.act && !s.over) {
      const o = s.openings[pick(s.openings.length || 1)];
      const people = Object.keys(D.people);
      Sim.cmd(s, 'you', [
        { type: 'do', opening: o && o.id, choice: pick(2) }, { type: 'do', opening: o && o.id, choice: 0 }, { type: 'work' }, { type: 'rest' },
        { type: 'visit', person: people[pick(people.length)] }, { type: 'gift', person: people[pick(people.length)] },
        { type: 'favour', person: people[pick(people.length)] }, { type: 'ask', member: people[pick(4)] },
      ][pick(8)]);
    }
    return Sim.step(s);
  };
}

test('same seed and commands give identical states, and numbers stay whole', () => {
  const play = seed => {
    const s = Sim.create(seed, 'docker');
    const turn = player(seed);
    for (let i = 0; i < 6000 && !s.over; i++) turn(s);
    return s;
  };
  for (let seed = 1; seed <= 10; seed++) {
    const s = play(seed);
    assert.deepEqual(s, play(seed));
    assert.ok(s.over, `seed ${seed} never ended`);
    assert.ok(s.log.length <= 80);
    JSON.stringify(s, (k, v) => { if (typeof v === 'number') assert.ok(Number.isInteger(v), `${k} is ${v}`); return v; });
  }
  assert.notDeepEqual(Sim.create(1, 'docker').openings, Sim.create(2, 'docker').openings);
});

test('a reload at any point continues identically', () => {
  let a = Sim.create(7, 'barman');
  let b = copy(a);
  const [one, two] = [player(3), player(3)];
  for (let i = 0; i < 3000 && !a.over; i++) {
    one(a);
    two(b);
    b = copy(b);
    assert.deepEqual(b, a);
  }
});

test('a story spreads exactly as worked out by hand', () => {
  const s = quiet(8);
  s.actors.you.loc = 'docks';
  const id = put(s, 'fight', 'docks');
  const p = Sim.predict(s, 'you', id, 0);
  assert.deepEqual(p, {
    travel: 0, hours: 6, chance: 100,
    hears: [
      { who: 'morita', days: 0, gain: 12, type: 'respect' },
      { who: 'kuga', days: 2, gain: 6, type: 'respect' },   // at the racecourse on Wednesday
      { who: 'kido', days: 2, gain: 4, type: 'heat' },      // at Lantern Row on Wednesday, counts double
      { who: 'hq', days: 3, gain: 1, type: 'heat' },
      { who: 'sakaki', days: 5, gain: 3, type: 'respect' }, // at the racecourse on Saturday
    ],
    reach: { docks: 4, towers: 3, racecourse: 3, fish: 3, station: 2, lantern: 2, canal: 2, heights: 2, civic: 1, market: 1, temple: 1 },
  });
  ok(Sim.cmd(s, 'you', { type: 'do', opening: id, choice: 0 }));
  run(s, 6);
  assert.deepEqual(Sim.reach(s.stories[0]), { docks: 4 });
  assert.equal(s.stories[0].text, 'You won a fight.');
  run(s, 24 * 6);
  assert.equal(s.stories.length, 1);
  assert.deepEqual(Sim.reach(s.stories[0]), p.reach);
  run(s, 24);
  assert.equal(s.stories.length, 0);
});

// Plays the job twice, with and without its story, and lists every difference by day.
function whatHappened(s, id) {
  const loud = copy(s);
  const silent = copy(s);
  const { story } = FIXTURE.openings.probe.choices[0].win;
  const start = Math.floor(s.hour / 24);
  const seen = {};
  const totals = x => ({ ...x.actors.you.respect, heat: x.actors.you.heat });
  let before = {};
  for (const x of [loud, silent]) ok(Sim.cmd(x, 'you', { type: 'do', opening: id, choice: 0 }));
  for (let h = 0; h < 24 * 12; h++) {
    Sim.step(loud);
    delete FIXTURE.openings.probe.choices[0].win.story;
    Sim.step(silent);
    FIXTURE.openings.probe.choices[0].win.story = story;
    const [a, b] = [totals(loud), totals(silent)];
    for (const k of Object.keys(a)) {
      const change = a[k] - b[k] - (before[k] || 0);
      if (change) seen[`${Math.floor(loud.hour / 24) - start} ${k}`] = change;
      before[k] = a[k] - b[k];
    }
  }
  return seen;
}

test('predict matches what happens, for every kind, place and starting hour', () => {
  const choice = { label: 'Go', hours: 5, win: {} };
  FIXTURE.openings.probe = { title: 'Probe', at: ['docks'], person: null, text: '', choices: [choice] };
  let midnight = 0;
  let later = 0;
  const pick = dice(11);
  const kinds = Object.keys(D.kinds);
  const places = Object.keys(D.districts);
  for (let hour = 0; hour < 168; hour++) {
    for (let k = 0; k < 8; k++) {
      choice.hours = 1 + pick(12);
      choice.win = { story: { kind: kinds[pick(5)], L: 1 + pick(5), dirt: pick(4), text: '{n} did it.' } };
      const s = quiet(hour);
      s.actors.you.loc = places[pick(12)];
      s.actors.you.heat = 40;
      for (const m of Object.keys(s.actors.you.respect)) s.actors.you.respect[m] = 40;
      if (pick(3) === 0) s.people.nobu.loy = 40;
      const id = put(s, 'probe', places[pick(12)]);
      const p = Sim.predict(s, 'you', id, 0);
      if ((hour + p.travel + p.hours) % 24 === 0) midnight++;
      const expected = {};
      for (const h of p.hears) {
        const key = `${h.days} ${h.type === 'heat' ? 'heat' : h.who}`;
        expected[key] = (expected[key] || 0) + h.gain;
        if (h.days > 1) later++;
      }
      assert.deepEqual(p.hears.map(h => h.days), p.hears.map(h => h.days).sort((a, b) => a - b));
      assert.deepEqual(whatHappened(s, id), expected, `hour ${hour}, ${JSON.stringify(choice)}`);
    }
  }
  delete FIXTURE.openings.probe;
  assert.ok(midnight > 40, `only ${midnight} finished at midnight`);
  assert.ok(later > 100);
});

test('a job that ends at midnight belongs to the new day', () => {
  const s = quiet(5 * 24 + 18); // Saturday 18:00. Morita is at Lantern Row until Monday.
  s.actors.you.loc = 'docks';
  s.hour += 24;                 // Sunday 18:00, six hours before Monday
  const id = put(s, 'fight', 'docks');
  assert.deepEqual(Sim.predict(s, 'you', id, 0).hears[0], { who: 'morita', days: 1, gain: 12, type: 'respect' });
  ok(Sim.cmd(s, 'you', { type: 'do', opening: id, choice: 0 }));
  run(s, 6);
  assert.equal(s.hour % 24, 0);
  assert.equal(s.actors.you.respect.morita, 12);
  assert.equal(s.stories[0].age, 0);
});

test('travel takes 3 hours a hop, 2 with Nobu, and only for you', () => {
  const s = quiet();
  assert.equal(Sim.dist('docks', 'docks'), 0);
  assert.equal(Sim.dist('docks', 'fish'), 1);
  assert.equal(Sim.dist('docks', 'oldtown'), 4);
  assert.equal(Sim.travel(s, 'you', 'docks'), 6);
  s.people.nobu.loy = 40;
  s.actors.kenji.loc = 'station';
  assert.equal(Sim.travel(s, 'you', 'docks'), 4);
  assert.equal(Sim.travel(s, 'kenji', 'docks'), 6);
  ok(Sim.cmd(s, 'you', { type: 'do', opening: put(s, 'fight', 'docks'), choice: 0 }));
  run(s, 3);
  assert.equal(Sim.loc(s, 'you'), 'station');
  run(s, 1);
  assert.equal(Sim.loc(s, 'you'), 'docks');
  run(s, 5);
  assert.ok(s.actors.you.act);
  run(s, 1);
  assert.equal(s.actors.you.act, null);
});

test('chance, injury, and learning a skill', () => {
  const s = quiet();
  const c = FIXTURE.openings.fight.choices[1];
  assert.equal(Sim.chance(s, 'you', c), 52);
  assert.equal(Sim.chance(s, 'kenji', c), 66);
  s.actors.you.hurtUntil = s.hour + 1;
  assert.equal(Sim.chance(s, 'you', c), 27);
  assert.equal(Sim.chance(s, 'you', { hours: 1, win: {} }), 100);
  assert.equal(Sim.chance(s, 'you', { skill: 'guts', base: -90 }), 5);
  assert.equal(Sim.chance(s, 'you', { skill: 'guts', base: 190 }), 95);
  s.actors.you.xp.guts = 3;
  FIXTURE.openings.drill = { title: 'Drill', at: ['station'], person: null, text: '', choices: [{ label: 'Go', skill: 'guts', hours: 1, win: {} }] };
  ok(Sim.cmd(s, 'you', { type: 'do', opening: put(s, 'drill', 'station'), choice: 0 }));
  run(s, 1);
  delete FIXTURE.openings.drill;
  assert.equal(s.actors.you.skills.guts, 2);
  assert.equal(s.actors.you.xp.guts, 0);
});

test('rent is taken weekly, and the third miss in a row ends it', () => {
  const s = quiet();
  s.actors.you.money = 20;
  run(s, 7 * 24 - 8);
  assert.equal(s.actors.you.money, 0);
  run(s, 7 * 24);
  assert.equal(s.missedRent, 1);
  s.actors.you.money = 21;
  run(s, 7 * 24);
  assert.deepEqual([s.missedRent, s.actors.you.money], [0, 1]);
  run(s, 2 * 7 * 24);
  assert.equal(s.missedRent, 2);
  assert.equal(s.over, null);
  run(s, 7 * 24);
  assert.deepEqual([s.over.win, s.over.reason, s.over.day], [false, 'rent', 43]);
  assert.equal(Sim.step(s), false);
});

test('the season ends after 30 September', () => {
  const s = quiet();
  s.actors.you.money = 9000;
  run(s, 183 * 24 - 9);
  assert.equal(s.over, null);
  run(s, 1);
  assert.equal(s.over.reason, 'season');
});

test('first arrest opens its scene, second ends the game', () => {
  const s = quiet();
  const id = put(s, 'fight', 'docks');
  ok(Sim.cmd(s, 'you', { type: 'do', opening: id, choice: 0 }));
  s.actors.you.heat = 100;
  Sim.step(s);
  assert.equal(s.arrests, 1);
  const { choices } = Sim.scene(s);
  assert.deepEqual(choices.map(c => [c.label, c.ok]), [['Say nothing', true], ['Buy your way out', false], ['Talk', false]]);
  assert.equal(choices[2].hint, 'Arrest 1');
  assert.match(choices[1].why, /500,000/);
  assert.equal(choices[2].why, 'You know nothing.');
  assert.equal(Sim.cmd(s, 'you', { type: 'scene', choice: 2 }), 'You know nothing.');
  ok(Sim.cmd(s, 'you', { type: 'scene', choice: 0 }));
  assert.deepEqual([s.actors.you.loc, s.actors.you.act.type, s.actors.you.heat], ['civic', 'held', 30]);
  assert.equal(s.openings[0].by, null);
  assert.equal(Sim.cmd(s, 'you', { type: 'work' }), 'You are locked up.');
  run(s, 240);
  assert.equal(s.actors.you.act, null);
  s.actors.you.heat = 100;
  Sim.step(s);
  assert.equal(s.over.reason, 'prison');
});

test('heat that reaches 100 at midnight still means an arrest', () => {
  const s = quiet(23);
  s.actors.you.heat = 99;
  s.stories.push({ id: 99, who: 'you', kind: 'guts', L: 3, dirt: 2, at: 'station', day: 1, age: 0, text: 'x', heard: [] });
  run(s, 1);
  assert.equal(s.scene.id, 'arrest');
});

test('a rival at 100 heat is held for 20 days', () => {
  const s = quiet();
  s.actors.kenji.act = null;
  s.actors.kenji.heat = 100;
  run(s, 1);
  assert.deepEqual([s.actors.kenji.heat, s.actors.kenji.loc, s.actors.kenji.act.until], [30, 'civic', s.hour + 480]);
});

test('the kido scene opens once, at 50 heat', () => {
  const s = quiet();
  delete s.done.kido;
  s.actors.you.heat = 55;
  assert.equal(Sim.step(s), false);
  assert.equal(s.scene.id, 'kido');
  ok(Sim.cmd(s, 'you', { type: 'scene', choice: 0 }));
  assert.equal(Sim.step(s), true);
});

test('scenes come due on their days, kenji2 only after kenji1', () => {
  const s = quiet();
  s.actors.you.money = 9000;
  s.done = {};
  const seen = [];
  while (!s.over) {
    if (!Sim.step(s) && s.scene) { seen.push([s.scene.id, Math.floor(s.hour / 24) + 1]); ok(Sim.cmd(s, 'you', { type: 'scene', choice: 0 })); }
  }
  assert.deepEqual(seen, [['kenji1', 8], ['letter', 30], ['ryo', 40], ['kenji2', 62]]);
});

test('asking opens the test: passing wins, failing sets you back', () => {
  for (const sure of [true, false]) {
    const s = quiet();
    s.actors.you.respect.morita = 59;
    assert.match(Sim.cmd(s, 'you', { type: 'ask', member: 'morita' }), /60 and have 59/);
    s.actors.you.respect.morita = 60;
    ok(Sim.cmd(s, 'you', { type: 'ask', member: 'morita' }));
    run(s, 8);
    assert.deepEqual(s.scene, { id: 'test_morita', arg: 'morita' });
    // The base function is clamped to 5..95, so find dice that give each result.
    s.flags.sure = sure;
    let end;
    do { end = copy(s); s.rng++; ok(Sim.cmd(end, 'you', { type: 'scene', choice: 0 })); } while (Boolean(end.over) !== sure);
    if (sure) {
      assert.deepEqual([end.over.win, end.over.reason, end.over.member], [true, 'oath', 'morita']);
      assert.match(Sim.cmd(end, 'you', { type: 'work' }), /over/);
    } else assert.equal(end.actors.you.respect.morita, 35);
  }
});

test('a sponsor taken by a rival is closed to you, even on the way', () => {
  const s = quiet();
  s.actors.kenji.act = null;
  s.actors.kenji.loc = 'docks';
  s.actors.kenji.respect.morita = 80;
  s.actors.you.respect.morita = 80;
  let taken;
  do {
    s.rng++;
    taken = copy(s);
    run(taken, 1);
    ok(Sim.cmd(taken, 'you', { type: 'ask', member: 'morita' }));
    run(taken, 8);
  } while (!taken.people.morita.taken);
  assert.equal(taken.people.morita.taken, 'kenji');
  assert.equal(taken.scene, null);
  assert.equal(taken.actors.you.act, null);
  assert.match(Sim.cmd(taken, 'you', { type: 'ask', member: 'morita' }), /already taken/);
  run(taken, 200);
  assert.equal(taken.actors.kenji.act, null, 'a rival who has a family stops competing');
  for (const m of ['sakaki', 'shindo', 'kuga']) taken.people[m].taken = 'ryo';
  run(taken, 1);
  assert.equal(taken.over.reason, 'taken');
});

test('no command works while a scene is open, and time stands still', () => {
  const s = quiet();
  const opening = put(s, 'fight', 'docks');
  s.actors.kenji.act = null;
  s.people.baba.loy = 50;
  s.actors.you.respect.morita = 70;
  s.scene = { id: 'letter', arg: null };
  const before = copy(s);
  for (const c of [{ type: 'do', opening, choice: 0 }, { type: 'visit', person: 'suzu' }, { type: 'gift', person: 'suzu' }, { type: 'favour', person: 'baba' }, { type: 'work' }, { type: 'rest' }, { type: 'ask', member: 'morita' }]) {
    for (const who of ['you', 'kenji']) assert.equal(Sim.cmd(s, who, c), 'Decide what is in front of you first.');
  }
  assert.equal(Sim.step(s), false);
  assert.deepEqual(s, before);
});

test('meetings, favours and work', () => {
  const s = quiet();
  s.actors.you.money = 100;
  ok(Sim.cmd(s, 'you', { type: 'visit', person: 'nobu' }));
  assert.equal(Sim.cmd(s, 'you', { type: 'rest' }), 'You are busy.');
  run(s, 5);
  assert.deepEqual([s.people.nobu.loy, s.actors.you.money, s.people.nobu.next], [8, 96, s.hour + 72]);
  assert.match(Sim.cmd(s, 'you', { type: 'gift', person: 'nobu' }), /Wait 3 more days/);
  ok(Sim.cmd(s, 'you', { type: 'gift', person: 'shindo' }));
  run(s, 9);
  assert.equal(s.actors.you.respect.shindo, 5);
  assert.match(Sim.cmd(s, 'you', { type: 'visit', person: 'kido' }), /Kido/);

  ok(Sim.cmd(s, 'you', { type: 'work' }));
  run(s, 10);
  assert.equal(s.actors.you.money, 90);
  s.actors.you.heat = 30;
  s.actors.you.hurtUntil = s.hour + 100;
  ok(Sim.cmd(s, 'you', { type: 'rest' }));
  run(s, 24);
  assert.deepEqual([s.actors.you.heat, s.actors.you.hurtUntil - s.hour], [26, 28]);

  for (const p of ['suzu', 'hori', 'baba']) s.people[p].loy = 40;
  assert.match(Sim.cmd(s, 'you', { type: 'favour', person: 'suzu' }), /Nobody is talking/);
  assert.match(Sim.cmd(s, 'you', { type: 'favour', person: 'hori' }), /no story/);
  const story = { who: 'you', kind: 'guts', L: 3, dirt: 2, at: 'temple', day: 1, age: 0, text: 'x', heard: [] };
  s.stories.push({ ...story, id: 90, L: 2 }, { ...story, id: 91 }, { ...story, id: 92, kind: 'rat', dirt: 0 });
  ok(Sim.cmd(s, 'you', { type: 'favour', person: 'hori' }));
  assert.deepEqual(s.stories.map(x => x.id), [90, 91]);
  ok(Sim.cmd(s, 'you', { type: 'favour', person: 'hori' }));
  assert.deepEqual(s.stories.map(x => x.dirt), [2, 0]);
  ok(Sim.cmd(s, 'you', { type: 'favour', person: 'suzu' }));
  assert.deepEqual(s.stories.map(x => x.L), [2, 5]);
  assert.equal(s.people.suzu.loy, 25);
  ok(Sim.cmd(s, 'you', { type: 'favour', person: 'baba' }));
  assert.equal(s.actors.you.heat, 6);
  s.people.enoki.loy = 10;
  s.actors.you.hurtUntil = s.hour + 72;
  ok(Sim.cmd(s, 'you', { type: 'favour', person: 'enoki' }));
  assert.deepEqual([s.actors.you.hurtUntil - s.hour, s.actors.you.skills.guts], [24, 2]);
});

test('yield turns Kenji away from the sponsor you stand highest with', () => {
  const s = quiet();
  s.actors.you.respect.morita = 10;
  s.actors.kenji.respect.morita = 90;
  s.actors.kenji.act = null;
  FIXTURE.scenes.kenji1.choices[0].win = { target: 'yield', loy: { kenji: -10 } };
  s.scene = { id: 'kenji1', arg: null };
  ok(Sim.cmd(s, 'you', { type: 'scene', choice: 0 }));
  FIXTURE.scenes.kenji1.choices[0].win = {};
  run(s, 100);
  assert.equal(s.people.morita.taken, null);
  assert.equal(s.people.kenji.loy, -10);
});

test('openings: 4 at the start, no duplicates, one actor each, and they expire', () => {
  const s = Sim.create(5, 'nonsense');
  assert.equal(s.openings.length, 4);
  for (let i = 0; i < 24 * 40; i++) {
    if (!Sim.step(s) && s.scene) Sim.cmd(s, 'you', { type: 'scene', choice: 0 });
    assert.ok(s.openings.length <= D.MAX_OPENINGS);
    assert.equal(new Set(s.openings.map(o => o.t)).size, s.openings.length);
    for (const o of s.openings) assert.ok(o.by || o.until > s.hour);
  }
  const q = quiet();
  const id = put(q, 'fight', 'docks');
  q.actors.kenji.act = null;
  ok(Sim.cmd(q, 'kenji', { type: 'do', opening: id, choice: 0 }));
  assert.equal(Sim.cmd(q, 'you', { type: 'do', opening: id, choice: 0 }), 'Kenji got there first.');
});

test('bad input is refused with a sentence, changes nothing and never throws', () => {
  const s = quiet();
  s.actors.kenji.act = null;
  const opening = put(s, 'fight', 'docks');
  const junk = [undefined, null, NaN, -1, 1.5, 99, '', '0', 'you', 'hq', 'kido', '__proto__', 'constructor', 'length', {}, [], true, Symbol('x'), { toString() { throw Error('no'); } }];
  const refuse = (who, c) => {
    const before = copy(s);
    const reason = Sim.why(s, who, c);
    assert.equal(typeof reason, 'string');
    assert.match(reason, /^[A-Z].*\.$/);
    assert.equal(Sim.cmd(s, who, c), reason);
    assert.deepEqual(copy(s), before);
  };
  for (const x of junk) {
    if (x !== 'you') refuse(x, { type: 'work' });
    for (const who of ['you', 'kenji']) {
      refuse(who, x);
      refuse(who, { type: x });
      refuse(who, { type: 'do', opening: x, choice: 0 });
      refuse(who, { type: 'do', opening, choice: x });
      for (const type of ['visit', 'gift', 'favour']) refuse(who, { type, person: x });
      refuse(who, { type: 'ask', member: x });
      refuse(who, { type: 'scene', choice: x });
    }
    assert.equal(Sim.predict(s, 'you', x, 0), null);
    assert.equal(Sim.predict(s, x, opening, 99), null);
  }
  refuse('kenji', { type: 'visit', person: 'kenji' });
  refuse('you', { type: 'favour', person: 'morita' });
  s.actors.you.money = 0;
  refuse('you', { type: 'do', opening, choice: 1 });
  refuse('you', { type: 'visit', person: 'suzu' });
  s.scene = { id: 'arrest', arg: null };
  for (const x of junk) refuse('you', { type: 'scene', choice: x });
  refuse('kenji', { type: 'scene', choice: 0 });
});
