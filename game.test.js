// Whole-game stress tests: the real engine playing the real content. Run: node --test game.test.js
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const D = require('./data.js');
const C = require('./content.js');
const Sim = require('./sim.js');

const ACTORS = ['you', 'kenji', 'ryo'];
const BGS = Object.keys(D.backgrounds);
const PEOPLE = Object.keys(D.people);
const SPONSORS = PEOPLE.filter(p => D.people[p].type === 'sponsor');
const CONTACTS = PEOPLE.filter(p => D.people[p].type === 'contact');
const END = D.LAST_DAY * 24;
const day = h => Math.floor(h / 24);
const json = JSON.stringify;
const copy = s => JSON.parse(json(s));

function rand(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
  next.int = n => Math.floor(next() * n);
  next.pick = list => list[next.int(list.length)];
  return next;
}

// ---- Rules that must hold after every hour and command ----

function walk(v, path) {
  if (typeof v === 'number') assert.ok(Number.isInteger(v), `${path} is ${v}, not an integer`);
  else if (v && typeof v === 'object') for (const k in v) walk(v[k], `${path}.${k}`);
  else assert.ok(v === null || ['string', 'boolean'].includes(typeof v), `${path} is ${typeof v}, which JSON loses`);
}
const within = (n, lo, hi, what) => assert.ok(n >= lo && n <= hi, `${what} is ${n}, outside ${lo} to ${hi}`);
const isPlace = (id, what) => assert.ok(Object.hasOwn(D.districts, id), `${what} is ${id}, not a district`);

function check(s) {
  walk(s, 's');
  within(s.hour, 8, END, 'hour');
  const doing = {};
  for (const who of ACTORS) {
    const a = s.actors[who];
    isPlace(a.loc, `${who}.loc`);
    within(a.money, 0, Infinity, `${who}.money`);
    within(a.heat, 0, 100, `${who}.heat`);
    for (const k in D.skills) within(a.skills[k], 1, 6, `${who}.skills.${k}`);
    assert.deepEqual(Object.keys(a.respect), SPONSORS, `${who}.respect has the wrong people`);
    for (const m of SPONSORS) within(a.respect[m], 0, 100, `${who}.respect.${m}`);
    if (!a.act) continue;
    isPlace(a.act.dest, `${who}.act.dest`);
    assert.ok(s.over || a.act.until > s.hour, `${who} should have finished ${a.act.type}`);
    if (a.act.type !== 'do') continue;
    assert.ok(!doing[a.act.opening], `${who} and ${doing[a.act.opening]} are on one opening`);
    doing[a.act.opening] = who;
  }
  for (const o of s.openings) {
    isPlace(o.at, 'opening.at');
    assert.equal(o.by, doing[o.id] || null, `opening.by disagrees with who is doing it (${o.t})`);
    assert.ok(o.by || o.until > s.hour, 'an expired opening is still on offer');
    delete doing[o.id];
  }
  assert.deepEqual(doing, {}, 'an actor is on an opening that does not exist');
  within(s.openings.length, 0, D.MAX_OPENINGS, 'openings');
  assert.equal(new Set(s.openings.map(o => o.t)).size, s.openings.length, 'two live openings of one kind');
  for (const x of s.stories) {
    isPlace(x.at, 'story.at');
    assert.equal(new Set(x.heard).size, x.heard.length, 'a story was heard twice by one listener');
    within(x.age, 0, x.L + 2, 'story.age');
  }
  assert.deepEqual(Object.keys(s.people).sort(), [...PEOPLE].sort(), 'people changed');
  for (const p of PEOPLE) within(s.people[p].loy, -100, 100, `${p}.loy`);
  within(s.log.length, 0, 80, 'log length');
  if (s.scene) {
    const before = json(s);
    const view = Sim.scene(s);
    assert.equal(json(s), before, 'Sim.scene changed the state');
    assert.ok(view.title && view.text && !/undefined|NaN|\[object/.test(json(view)), `bad text in scene ${view.id}`);
    assert.ok(view.choices.some(c => c.ok), `scene ${view.id} has no choice the player can take`);
    for (const c of view.choices) within(c.chance, 5, 100, `scene ${view.id} chance`);
  } else assert.equal(Sim.scene(s), null);
}

// Every command goes through here, so why, cmd and refusals are checked on all of them.
function send(s, command, who = 'you') {
  const before = json(s);
  const why = Sim.why(s, who, command);
  assert.equal(json(s), before, 'Sim.why changed the state');
  const no = Sim.cmd(s, who, command);
  assert.equal(no, why, 'Sim.why and Sim.cmd disagree');
  if (no === null) assert.notEqual(json(s), before, 'an accepted command did nothing');
  else {
    assert.ok(typeof no === 'string' && no && !/undefined|NaN|null/.test(no), `bad refusal: ${no}`);
    assert.equal(json(s), before, 'a refused command changed the state');
  }
  check(s);
  return no;
}

// ---- Players ----

function wellFormed(s) {
  return [
    ...s.openings.flatMap(o => C.openings[o.t].choices.map((_, choice) => ({ type: 'do', opening: o.id, choice }))),
    ...PEOPLE.flatMap(person => ['visit', 'gift', 'favour'].map(type => ({ type, person }))),
    ...SPONSORS.map(member => ({ type: 'ask', member })),
    { type: 'work' }, { type: 'rest' }, { type: 'scene', choice: 0 },
  ];
}
const BAD = [null, undefined, 5, 'work', [], {}, { type: null }, { type: 'held' }, { type: 'constructor' }, { type: 'do' }, { type: 'ask' },
  ...[-1, 1.5, '0', NaN, 99, null].flatMap(choice => [{ type: 'scene', choice }, { type: 'do', opening: 1, choice }]),
  ...['hq', 'you', '__proto__', 'constructor', null, {}, 3].flatMap(x => [
    { type: 'visit', person: x }, { type: 'gift', person: x }, { type: 'favour', person: x }, { type: 'ask', member: x }, { type: 'do', opening: x, choice: 0 }])];
const BAD_WHO = ['nobody', 'morita', '__proto__', '', null, undefined, {}];

function answer(s, r) {
  const ok = Sim.scene(s).choices.flatMap((c, i) => (c.ok ? [i] : []));
  return { type: 'scene', choice: r ? r.pick(ok) : ok[0] };
}

// Mostly nonsense, sometimes sensible, at any time, busy or not.
function chaos(s, r, tell) {
  if (r() < 0.05) tell(r.pick(BAD));
  if (r() < 0.02) tell({ type: 'work' }, r.pick(BAD_WHO));
  if (s.scene) { if (r() < 0.3) tell(r.pick(wellFormed(s))); if (s.scene) tell(answer(s, r)); return; }
  if (s.actors.you.act ? r() < 0.03 : r() < 0.6) tell(r.pick(wellFormed(s)));
  if (r() < 0.02) tell(r.pick(wellFormed(s)), r.pick(['kenji', 'ryo']));
}

const free = (s, c) => !Sim.why(s, 'you', c);

// Tries to join one sponsor.
const climber = target => (s, r, tell) => {
  if (s.scene) {
    const { choices } = Sim.scene(s);
    const best = choices.reduce((b, c, i) => (c.ok && (b < 0 || c.chance > choices[b].chance) ? i : b), -1);
    tell({ type: 'scene', choice: best });
    return;
  }
  const { you } = s.actors;
  if (you.act) return;
  const aim = s.people[target].taken ? SPONSORS.find(m => !s.people[m].taken) || target : target;
  if (free(s, { type: 'ask', member: aim })) { tell({ type: 'ask', member: aim }); return; }
  if (you.heat > 60) { tell({ type: 'rest' }); return; }
  if (you.money < 25) { tell({ type: 'work' }); return; }
  if (free(s, { type: 'visit', person: aim })) { tell({ type: 'visit', person: aim }); return; }
  let best = { score: 0, command: { type: 'work' } };
  for (const command of wellFormed(s)) {
    if (command.type !== 'do' || !free(s, command)) continue;
    const p = Sim.predict(s, 'you', command.opening, command.choice);
    const gain = p.hears.reduce((n, h) => n + (h.who === aim ? h.gain : 0), 0);
    if (p.chance * gain > best.score) best = { score: p.chance * gain, command };
  }
  tell(best.command);
};
const answerOnly = (s, r, tell) => { if (s.scene) tell(answer(s, r)); };
const worker = (s, r, tell) => {
  if (s.scene) { answerOnly(s, r, tell); return; }
  if (!s.actors.you.act) tell({ type: s.actors.you.heat > 20 ? 'rest' : 'work' });
};
// Takes the dirtiest job going and never lies low.
const thug = (s, r, tell) => {
  if (s.scene) { answerOnly(s, r, tell); return; }
  if (s.actors.you.act) return;
  let best = { heat: 0, command: { type: 'work' } };
  for (const command of wellFormed(s)) {
    if (command.type !== 'do' || !free(s, command)) continue;
    const { win } = C.openings[s.openings.find(o => o.id === command.opening).t].choices[command.choice];
    const heat = (win.heat || 0) + Sim.predict(s, 'you', command.opening, command.choice).hears.reduce((n, h) => n + (h.type === 'heat' ? h.gain : 0), 0);
    if (heat > best.heat) best = { heat, command };
  }
  tell(best.command);
};

function play(seed, bg, policy, { from, each } = {}) {
  const s = from || Sim.create(seed, bg);
  const r = rand(seed ^ s.hour);
  const recent = [];
  const tell = (command, who = 'you') => {
    recent.push(`h${s.hour} ${String(who)} ${json(command)}`);
    if (recent.length > 12) recent.shift();
    const no = send(s, command, who);
    if (no) recent[recent.length - 1] += ` -> ${no}`;
    return no;
  };
  try {
    check(s);
    for (let turns = 0; !s.over; turns++) {
      assert.ok(turns < END * 3, 'the game does not end');
      if (each) each(s, r);
      policy(s, r, tell);
      if (s.over) break;
      const stuck = s.scene && json(s);
      const went = Sim.step(s);
      if (stuck) { assert.equal(went, false); assert.equal(json(s), stuck, 'time moved during a scene'); }
      assert.equal(went, !s.scene && !s.over, 'Sim.step returned the wrong value');
      check(s);
    }
    const final = json(s);
    assert.equal(Sim.step(s), false);
    assert.equal(typeof Sim.cmd(s, 'you', { type: 'work' }), 'string');
    assert.equal(json(s), final, 'the game went on after it was over');
    assert.equal(s.over.win, s.over.reason === 'oath');
  } catch (e) {
    e.message = `${e.message.split('\n')[0]}\n    seed ${seed}, bg ${bg}, hour ${s.hour} (day ${day(s.hour) + 1}), scene ${json(s.scene)}\n      ${recent.join('\n      ')}\n    ${(e.stack.match(/(sim|content)\.js:\d+/) || [''])[0]}`;
    throw e;
  }
  return s;
}

// Runs every case, then reports each different failure once with how often it happened.
function all(cases, run) {
  const seen = new Map();
  for (const c of cases) {
    try { run(c); } catch (e) {
      const key = e.message.split('\n')[0].replace(/-?\d+(\.\d+)?/g, '#');
      if (seen.has(key)) seen.get(key).n++; else seen.set(key, { n: 1, text: e.message });
    }
  }
  assert.ok(!seen.size, `${seen.size} different failures\n${[...seen.values()].map(f => `[${f.n} of ${cases.length}] ${f.text}`).join('\n')}`);
}
const seeds = (n, first = 1) => Array.from({ length: n }, (_, i) => ({ seed: first + i * 7919, bg: BGS[i % BGS.length] }));

// ---- Whole games ----

test('chaos: random valid, invalid and malformed commands never break a game', () => {
  all(seeds(45), ({ seed, bg }) => play(seed, bg, chaos));
});

test('Sim.create copes with odd seeds and backgrounds', () => {
  for (const seed of [0, -1, 2 ** 32, 1.5]) for (const bg of [...BGS, 'nobody', undefined, '__proto__']) check(Sim.create(seed, bg));
});

test('a JSON copy taken at any hour ends the same', () => {
  all(seeds(15, 50000), ({ seed, bg }) => {
    const saves = [];
    const policy = seed % 2 ? climber(SPONSORS[seed % 4]) : chaos;
    let at = rand(seed).int(300);
    const end = play(seed, bg, (s, r, tell) => {
      if (s.hour >= at && saves.length < 3) { saves.push(json(s)); at = s.hour + 1 + r.int(900); }
      // Reseeding from the hour lets a resumed game make the same choices.
      policy(s, rand(seed ^ (s.hour * 31)), tell);
    });
    for (const save of saves) {
      const again = play(seed, bg, (s, r, tell) => policy(s, rand(seed ^ (s.hour * 31)), tell), { from: JSON.parse(save) });
      assert.equal(json(again), json(end), `a copy from hour ${JSON.parse(save).hour} ended differently (seed ${seed}, bg ${bg})`);
    }
  });
});

// ---- The promise: predict matches what happens ----

// Plays one command in a copy with everything else quiet, and measures what each listener really did.
function compare(state, who, command) {
  const o = state.openings.find(x => x.id === command.opening);
  const { win } = C.openings[o.t].choices[command.choice];
  const before = json(state);
  const p = Sim.predict(state, who, command.opening, command.choice);
  assert.equal(json(state), before, 'Sim.predict changed the state');
  assert.ok(p.hears.every((h, i) => !i || p.hears[i - 1].days <= h.days), 'hears is not soonest first');
  if (state.hour + p.travel + p.hours >= END) return false; // the season ends first
  if (!win.story) { assert.deepEqual([p.hears, p.reach], [[], {}], 'no story, but somebody hears it'); return false; }

  for (let luck = 0; luck < 60; luck++) {
    const s = copy(state);
    s.rng = (s.rng + luck * 7919) >>> 0;
    s.stories = [];
    s.openings = [copy(o)];
    for (const id of Object.keys(C.scenes)) s.done[id] = true;
    const quiet = { type: 'rest', arriveAt: 0, until: 1e6, dest: 'civic', opening: null, choice: null, person: null };
    for (const a of ACTORS) if (a !== who) s.actors[a].act = { ...quiet };
    assert.equal(Sim.cmd(s, who, command), null);
    const a = s.actors[who];
    const start = s.hour;
    const finish = start + p.travel + p.hours;
    const heard = [];
    let reach = {};
    let story = null;
    let known = 0;
    for (;;) {
      s.actors.you.money = Math.max(s.actors.you.money, 100);
      for (const m of SPONSORS) a.respect[m] = 50;
      a.heat = 20;
      // The same hour with nothing going on shows what fades by itself.
      const calm = copy(s);
      calm.stories = [];
      calm.openings = [];
      calm.actors[who].act = { ...quiet };
      Sim.step(calm);
      Sim.step(s);
      const done = s.hour === finish;
      if (done) {
        story = s.stories.find(x => x.who === who);
        if (!story || story.kind !== win.story.kind || story.text !== win.story.text.replaceAll('{n}', { you: 'You', kenji: 'Kenji', ryo: 'Ryo' }[who])) break;
      } else if (story) story = s.stories.find(x => x.id === story.id);
      else assert.ok(s.hour < finish && a.act, `predicted ${p.travel} + ${p.hours} hours, but it took ${s.hour - start}`);
      if (s.hour >= finish) { a.act = { ...quiet }; s.openings = []; }
      if (!story && s.hour < finish) continue;
      if (!story) break;
      const days = day(s.hour) - day(start);
      for (const m of SPONSORS) {
        const gain = a.respect[m] - calm.actors[who].respect[m] - (done ? (win.respect || {})[m] || 0 : 0);
        if (gain) heard.push({ who: m, days, gain, type: 'respect' });
      }
      const heat = a.heat - calm.actors[who].heat - (done ? win.heat || 0 : 0);
      if (heat) heard.push({ who: 'police', days, gain: heat, type: 'heat' });
      assert.ok(story.heard.length >= known);
      known = story.heard.length;
      reach = Sim.reach(story);
      if (s.over) break;
    }
    if (known === 0 && !Object.keys(reach).length) continue; // the roll was lost
    // Kido and headquarters share one heat number, so add theirs up by day.
    const last = day(s.hour) - day(start);
    const promised = new Map();
    for (const h of p.hears) {
      if (s.over && h.days > last) continue;
      const key = `${h.type === 'heat' ? 'police' : h.who} day ${h.days}`;
      promised.set(key, (promised.get(key) || 0) + h.gain);
    }
    assert.deepEqual(heard.map(h => `${h.who} day ${h.days} ${h.gain}`).sort(), [...promised].map(([k, v]) => `${k} ${v}`).sort(),
      `predict was wrong for ${who}, ${o.t} choice ${command.choice}: promised ${json([...promised])}, got ${json(heard)}`);
    if (!s.over) assert.deepEqual(reach, p.reach, 'predict.reach was wrong');
    return true;
  }
  return false;
}

test('Sim.predict matches what really happens', t => {
  let compared = 0;
  all(seeds(18, 90000), ({ seed, bg }) => {
    play(seed, bg, seed % 2 ? chaos : worker, { each: (s, r) => {
      if (s.scene || r() > 0.05) return;
      for (const who of ACTORS) {
        const offers = wellFormed(s).filter(c => c.type === 'do' && !Sim.why(s, who, c));
        if (offers.length && compare(s, who, r.pick(offers))) compared++;
      }
    } });
  });
  t.diagnostic(`${compared} openings compared`);
  assert.ok(compared > 300, `only ${compared} openings were compared`);
});

// ---- Every piece of content ----

// A success is worth 1 xp in the skill used, which is how a win shows from outside.
const learned = (a, skill) => a.skills[skill] * 1000 + a.xp[skill];

test('every opening choice runs, won and lost, for you and for a rival', () => {
  const missing = [];
  const cases = Object.entries(C.openings).flatMap(([t, o]) => o.choices.flatMap((c, choice) => ['you', 'kenji'].map(who => ({ t, o, c, choice, who }))));
  all(cases, ({ t, o, c, choice, who }) => {
    const need = new Set(c.base === undefined ? ['win'] : ['win', 'lose']);
    for (let seed = 1; need.size && seed < 500; seed++) {
      const s = Sim.create(seed, BGS[seed % 3]);
      s.actors[who].money = 200;
      s.openings = [{ id: 900, t, at: o.at[seed % o.at.length], until: 1000, by: null }];
      try {
        assert.equal(send(s, { type: 'do', opening: 900, choice }, who), null);
        const was = c.skill && learned(s.actors[who], c.skill);
        while (s.openings.some(x => x.id === 900)) { Sim.step(s); check(s); }
        need.delete(c.base === undefined || learned(s.actors[who], c.skill) > was ? 'win' : 'lose');
      } catch (e) { e.message = `${e.message.split('\n')[0]} (opening ${t}, choice ${choice}, ${who}, seed ${seed})`; throw e; }
    }
    if (need.size) missing.push(`${t} choice ${choice} ${who}: never ${[...need]}`);
  });
  assert.deepEqual(missing, []);
});

test('every scene choice runs, won and lost', () => {
  const missing = [];
  const shown = ['kenji1', 'letter', 'ryo', 'kenji2', 'kido', 'arrest', ...SPONSORS.map(m => `test_${m}`)];
  assert.deepEqual(Object.keys(C.scenes).sort(), shown.sort(), 'content and engine disagree about which scenes exist');
  const flags = [...new Set(json(C, (k, v) => (typeof v === 'function' ? String(v) : v)).match(/"flag":"\w+"|flags\.\w+/g) || [])].map(x => x.match(/(\w+)"?$/)[1]);
  const cases = Object.entries(C.scenes).flatMap(([id, def]) => def.choices.map(c => ({ id, c })));
  all(cases, ({ id, c }) => {
    const need = new Set(c.base === undefined ? ['win'] : ['win', 'lose']);
    for (let seed = 1; need.size && seed < 1500; seed++) {
      const r = rand(seed);
      const s = Sim.create(seed, BGS[seed % 3]);
      s.actors.you.money = r.pick([0, 30, 300]);
      for (const p of PEOPLE) s.people[p].loy = r.pick([-60, 0, 30, 100]);
      for (const k in D.skills) s.actors.you.skills[k] = 1 + r.int(5);
      for (const m of SPONSORS) s.actors.you.respect[m] = r.int(101);
      for (const f of flags) if (r() < 0.5) s.flags[f] = true;
      s.actors.you.heat = r.int(100);
      s.scene = { id, arg: id.startsWith('test_') ? id.slice(5) : null };
      s.done[id] = true;
      try {
        check(s);
        const choice = Sim.scene(s).choices.findIndex(x => x.label === c.label && x.ok);
        if (choice < 0) continue;
        const was = c.skill && learned(s.actors.you, c.skill);
        assert.equal(send(s, { type: 'scene', choice }), null);
        need.delete(c.base === undefined || learned(s.actors.you, c.skill) > was ? 'win' : 'lose');
        for (let h = 0; h < 48 && Sim.step(s); h++) check(s);
        check(s);
      } catch (e) { e.message = `${e.message.split('\n')[0]} (scene ${id}, "${c.label}", seed ${seed})`; throw e; }
    }
    if (need.size) missing.push(`${id} "${c.label}": never ${[...need]}`);
  });
  assert.deepEqual(missing, []);
});

test('every favour runs', () => {
  assert.deepEqual(Object.keys(C.favours).sort(), [...CONTACTS].sort());
  for (const person of CONTACTS) {
    const s = Sim.create(1, 'docker');
    s.people[person].loy = 100;
    s.stories = [{ id: 901, who: 'you', kind: 'guts', L: 4, dirt: 2, at: 'docks', day: 1, age: 1, text: 'x', heard: ['hq'] }];
    assert.equal(send(s, { type: 'favour', person }), null, person);
    const extra = ((C.favours[person].effect || {}).loy || {})[person] || 0;
    assert.equal(s.people[person].loy, 100 - C.favours[person].cost + extra, person);
    if (C.favours[person].special === 'boost') assert.equal(s.stories[0].L, 6);
    if (C.favours[person].special === 'bury') assert.equal(s.stories[0].dirt, 0);
    for (let h = 0; h < 48 && Sim.step(s); h++) check(s);
  }
});

test('effects use only keys, people, kinds and places the engine knows', () => {
  const KEYS = ['cash', 'xp', 'heat', 'hurt', 'loy', 'respect', 'mem', 'flag', 'story', 'say', 'tone', 'oath', 'fail', 'held', 'target'];
  const wrong = [];
  const look = (where, e) => {
    if (!e) { wrong.push(`${where}: no effect`); return; }
    const bad = [
      ...Object.keys(e).filter(k => !KEYS.includes(k)),
      ...Object.keys({ ...e.loy, ...e.mem }).filter(p => !PEOPLE.includes(p)),
      ...Object.keys(e.respect || {}).filter(m => !SPONSORS.includes(m)),
    ];
    if (e.fail && !SPONSORS.includes(e.fail)) bad.push(`fail ${e.fail}`);
    if (e.target && !['freeze', 'yield'].includes(e.target)) bad.push(`target ${e.target}`);
    if (e.story && !(e.story.kind in D.kinds && e.story.L > 0 && e.story.text)) bad.push('story');
    if (bad.length) wrong.push(`${where}: ${bad}`);
  };
  for (const group of ['openings', 'scenes']) {
    for (const [id, x] of Object.entries(C[group])) {
      if (x.person && !PEOPLE.includes(x.person)) wrong.push(`${id}: person ${x.person}`);
      for (const at of x.at || []) if (!D.districts[at]) wrong.push(`${id}: at ${at}`);
      x.choices.forEach((c, i) => {
        look(`${id} ${i} win`, c.win);
        if (c.base !== undefined) { look(`${id} ${i} lose`, c.lose); if (!(c.skill in D.skills)) wrong.push(`${id} ${i}: skill ${c.skill}`); }
      });
    }
  }
  for (const [id, f] of Object.entries(C.favours)) if (!['boost', 'bury'].includes(f.special)) look(`favour ${id}`, f.effect);
  assert.deepEqual(wrong, []);
});

// ---- Endings ----

test('you can take the oath with each of the four sponsors', () => {
  const won = {};
  all(SPONSORS.flatMap((m, i) => seeds(9, 1000 * (i + 1)).map(x => ({ ...x, m }))), ({ seed, bg, m }) => {
    if (won[m]) return;
    // Respect is given, so this tests the road from asking to the oath and not the difficulty.
    const { over } = play(seed, bg, climber(m), { each: s => { s.actors.you.respect[m] = 100; } });
    if (over.win) won[over.member] = true;
  });
  assert.deepEqual(Object.keys(won).sort(), [...SPONSORS].sort());
});

test('an honest steady player finishes every game', t => {
  const ends = {};
  const days = [];
  all(SPONSORS.flatMap((m, i) => seeds(6, 1000 * (i + 1)).map(x => ({ ...x, m }))), ({ seed, bg, m }) => {
    const { reason, day: last } = play(seed, bg, climber(m)).over;
    days.push(last);
    ends[reason] = (ends[reason] || 0) + 1;
  });
  t.diagnostic(`steady player endings: ${json(ends)}, days ${days.sort((a, b) => a - b)}`);
});

const lose = (reason, policy, each) => test(`you can lose: ${reason}`, () => {
  const got = {};
  all(seeds(12, 300), ({ seed, bg }) => {
    if (got[reason]) return;
    const { over } = play(seed, bg, policy, { each });
    got[over.reason] = (got[over.reason] || 0) + 1;
  });
  assert.ok(got[reason], `never happened in 12 games, which ended: ${json(got)}`);
});
lose('season', worker);
lose('rent', answerOnly);
lose('prison', thug);

// Two rivals stop once taken in, so normal play never gets here.
test('you can lose: taken', () => {
  const s = Sim.create(1, 'docker');
  for (const m of SPONSORS) s.people[m].taken = 'kenji';
  assert.equal(Sim.step(s), false);
  assert.equal(s.over.reason, 'taken');
  check(s);
});

test('an opening that expired while a rival was on it is not offered again after their arrest', () => {
  const s = Sim.create(1, 'docker');
  s.openings = [{ id: 900, t: 'crates', at: 'docks', until: s.hour + 2, by: null }];
  assert.equal(send(s, { type: 'do', opening: 900, choice: 0 }, 'kenji'), null);
  for (let h = 0; h < 4; h++) Sim.step(s);
  s.actors.kenji.heat = 100;
  Sim.step(s);
  check(s);
});

test('an old story cannot get you arrested again while you are locked up', () => {
  const s = Sim.create(1, 'docker');
  for (const id of Object.keys(C.scenes)) s.done[id] = true;
  s.arrests = 1;
  s.actors.you.heat = 90;
  s.actors.you.loc = 'civic';
  s.actors.you.act = { type: 'held', arriveAt: 8, until: 248, dest: 'civic', opening: null, choice: null, person: null };
  s.stories = [{ id: 999, who: 'you', kind: 'guts', L: 6, dirt: 3, at: 'station', day: 1, age: 0, text: 'x', heard: [] }];
  while (s.hour < 200) Sim.step(s);
  assert.equal(s.over, null);
  assert.ok(s.actors.you.heat < 90);
});
