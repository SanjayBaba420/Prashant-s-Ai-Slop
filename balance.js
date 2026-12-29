// Simulated players that play whole games, to tune difficulty. Changes nothing on disk.
//   node balance.js [games per background, default 60] [--try file "from" "to"]...
// --try swaps text in a file in memory only, so a rule or a number can be tested before anyone edits it.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const args = process.argv.slice(2);
const N = Number(args[0]) || 60;
const patches = [];
args.forEach((a, i) => { if (a === '--try') patches.push(args.slice(i + 1, i + 4)); });

function load(file, globals = {}) {
  let src = fs.readFileSync(path.join(__dirname, file), 'utf8');
  for (const [f, from, to] of patches) {
    if (f !== file) continue;
    assert.equal(src.split(from).length, 2, `--try text must appear exactly once in ${file}: ${from}`);
    src = src.replace(from, () => to);
  }
  const module = { exports: {} };
  new Function('module', 'require', ...Object.keys(globals), src)(module, require, ...Object.values(globals));
  return module.exports;
}
const DATA = load('data.js');
const CONTENT = load('content.js', { DATA });
const Sim = load('sim.js', { DATA, CONTENT });

const SPONSORS = Object.keys(DATA.people).filter(p => DATA.people[p].type === 'sponsor');
const CONTACTS = Object.keys(DATA.people).filter(p => DATA.people[p].type === 'contact');
const RIVALS = ['kenji', 'ryo'];

function dice(seed) { // the player's own dice, so choices never disturb the game's
  return () => {
    seed = (seed + 0x9e3779b9) >>> 0;
    let t = Math.imul(seed ^ (seed >>> 16), 0x21f0aaad);
    t = Math.imul(t ^ (t >>> 15), 0x735a2d97);
    return ((t ^ (t >>> 15)) >>> 0) / 4294967296;
  };
}
const best = (list, score) => list.reduce((a, b) => (b && (!a || score(b) > score(a)) ? b : a), null);

// ---- What a player can see ----

const can = (s, c) => !Sim.why(s, 'you', c);
const askable = s => SPONSORS.filter(member => can(s, { type: 'ask', member }));
const free = s => SPONSORS.filter(m => !s.people[m].taken);
function jobs(s) {
  const out = [];
  for (const o of s.openings) {
    CONTENT.openings[o.t].choices.forEach((c, choice) => {
      const command = { type: 'do', opening: o.id, choice };
      if (can(s, command)) out.push({ command, o, c, p: Sim.predict(s, 'you', o.id, choice) });
    });
  }
  return out;
}
const respectFrom = (job, m) => job.p.hears.reduce((n, h) => n + (h.who === m ? h.gain : 0), 0)
  + ((job.c.win.respect || {})[m] || 0);

// The sponsor worth chasing: highest respect, unless a rival is about to be taken in there.
function focus(s) {
  const you = s.actors.you.respect;
  return best(free(s), m => you[m] - (RIVALS.some(r => s.actors[r].respect[m] > Math.max(40, you[m] + 5)) ? 12 : 0));
}
function weights(s) {
  const f = focus(s), lead = s.actors.you.respect[f];
  return Object.fromEntries(SPONSORS.map(m => [m, s.people[m].taken ? 0 : m === f ? 1 : lead < 15 ? 0.8 : 0.3]));
}
function cashWorth(s) {
  const { money } = s.actors.you, days = 7 - (Math.floor(s.hour / 24) % 7);
  if (money < DATA.RENT) return days <= 3 || s.missedRent ? 1.5 : 0.7;
  return money < 2 * DATA.RENT ? 0.35 : 0.1;
}
const heatWorth = h => (h < 20 ? 0.1 : h < 40 ? 0.3 : h < 60 ? 0.8 : 2);

// Rough worth of an effect whose story cannot be previewed (scenes only).
function worth(s, e, w) {
  if (!e) return 0;
  let v = (e.oath ? 1000 : 0) - (e.fail ? 40 : 0) - (e.held || 0) - 3 * (e.hurt || 0) + (e.target ? 10 : 0);
  v += (e.cash || 0) * cashWorth(s) - (e.heat || 0) * heatWorth(s.actors.you.heat);
  for (const [m, n] of Object.entries(e.respect || {})) v += n * w[m];
  for (const n of Object.values(e.loy || {})) v += n * 0.1;
  if (e.story) {
    const { kind, L, dirt } = e.story;
    for (const m of SPONSORS) v += (L / 2) * w[m] * (kind === 'rat' ? -4 : DATA.people[m].taste[kind]);
    v -= L * dirt * heatWorth(s.actors.you.heat);
  }
  return v;
}
function bestScene(s) {
  const def = CONTENT.scenes[s.scene.id].choices.filter(c => !c.when || c.when(s)), w = weights(s);
  const open = Sim.scene(s).choices.map((c, i) => ({ ...c, i, def: def[i] })).filter(c => c.ok);
  const score = c => (c.chance * worth(s, c.def.win, w) + (100 - c.chance) * worth(s, c.def.lose, w)) / 100
    - (c.def.cost || 0) * cashWorth(s);
  return { type: 'scene', choice: best(open, score).i };
}

// Hours until the next decision. If the rules have a DATA.NIGHT hour, finishing later than that costs the evening.
function lasts(s, hours) {
  const end = (s.hour + hours) % 24;
  return hours + (DATA.NIGHT === undefined || (end >= 6 && end < DATA.NIGHT) ? 0 : (30 - end) % 24);
}
// Money an expert brings to a sponsor's test, where cash buys the best odds.
const STAKE = { shindo: 60, kuga: 50 };

// ---- Players ----

function random(s, rnd) {
  const pick = list => list[Math.floor(rnd() * list.length)];
  if (s.scene) return { type: 'scene', choice: pick(Sim.scene(s).choices.map((c, i) => (c.ok ? i : -1)).filter(i => i >= 0)) };
  const people = Object.keys(DATA.people);
  return pick([
    jobs(s).map(j => j.command),
    ['visit', 'gift'].flatMap(type => people.map(person => ({ type, person }))).filter(c => can(s, c)),
    CONTACTS.map(person => ({ type: 'favour', person })).filter(c => can(s, c)),
    askable(s).map(member => ({ type: 'ask', member })),
    [{ type: 'work' }], [{ type: 'rest' }],
  ].filter(l => l.length).map(pick));
}

function careless(s) {
  if (s.scene) {
    const list = Sim.scene(s).choices.map((c, i) => ({ ...c, i })).filter(c => c.ok);
    return { type: 'scene', choice: s.scene.id.startsWith('test_') ? best(list, c => c.chance).i : list[0].i };
  }
  const member = askable(s)[0];
  if (member) return { type: 'ask', member };
  const gain = j => Math.max(...free(s).map(m => respectFrom(j, m)));
  const job = best(jobs(s), gain);
  if (job && gain(job) > 0) return job.command;
  const visit = { type: 'visit', person: focus(s) };
  // Ignores rent until the landlord is at the door.
  if (s.missedRent && s.actors.you.money < DATA.RENT) return { type: 'work' };
  return can(s, visit) ? visit : { type: s.actors.you.money < 4 ? 'work' : 'rest' };
}

function thinker(clever) {
  return s => {
    if (s.scene) return bestScene(s);
    const { you } = s.actors, w = weights(s), hot = heatWorth(you.heat);
    const f = focus(s), stake = (clever && STAKE[f]) || 0;
    const saving = stake && you.respect[f] >= 35 && you.money < stake + DATA.RENT;
    const cash = saving ? Math.max(0.6, cashWorth(s)) : cashWorth(s);
    if (clever) {
      const favour = person => ({ type: 'favour', person });
      const live = s.stories.filter(x => x.who === 'you');
      const useful = {
        baba: you.heat >= 35,
        tani: you.money < DATA.RENT && s.hour % 168 >= 120,
        hori: live.some(x => x.kind === 'rat' || (x.dirt * x.L >= 6 && x.age <= 1)),
        // Only worth it while the story is still short of someone who would like it.
        suzu: live.length > 0 && !live.at(-1).heard.includes(f) && DATA.people[f].taste[live.at(-1).kind] >= 2,
        enoki: you.hurtUntil > s.hour + 72,
        nobu: s.people.nobu.loy >= 60 && DATA.people[f].taste.wits >= 1,
        oda: true,
      };
      const person = CONTACTS.find(p => useful[p] && can(s, favour(p)));
      if (person) return favour(person);
    }
    const ready = best(askable(s), m => you.respect[m]);
    const rushed = ready && RIVALS.some(r => s.actors[r].respect[ready] > 45);
    const unready = clever && ready && !rushed && you.respect[ready] > DATA.NEED + 1
      && (you.hurtUntil > s.hour || you.money < (STAKE[ready] || 0));
    if (ready && !unready) return { type: 'ask', member: ready };

    const options = [
      { command: { type: 'work' }, v: 9 * cash, h: lasts(s, 10) },
      { command: { type: 'rest' }, v: 3 * hot + (you.hurtUntil > s.hour ? 5 : 0), h: 24 },
    ];
    for (const j of jobs(s)) {
      const p = j.p.chance / 100;
      const heat = j.p.hears.reduce((n, h) => n + (h.type === 'heat' ? h.gain : 0), j.c.win.heat || 0);
      if (you.heat + heat >= 90) continue;
      let gain = 0;
      for (const m of SPONSORS) gain += respectFrom(j, m) * w[m];
      let v = p * (gain + (j.c.win.cash || 0) * cash) - heat * hot - (1 - p) * 3 - (j.c.cost || 0) * cash;
      if (clever) for (const [k, n] of Object.entries(j.c.win.loy || {})) v += p * n * (CONTACTS.includes(k) ? 0.08 : 0.05);
      options.push({ command: j.command, v, h: lasts(s, j.p.travel + j.p.hours) });
    }
    const meet = (person, type, v, hours, cost) => {
      const command = { type, person };
      if (can(s, command) && you.money - cost >= (type === 'gift' ? DATA.RENT : 0)) {
        options.push({ command, v: v - cost * cash, h: lasts(s, hours + Sim.travel(s, 'you', Sim.loc(s, person))) });
      }
    };
    for (const m of free(s)) { meet(m, 'visit', 3 * w[m], 5, 4); meet(m, 'gift', 5 * w[m], 2, 15); }
    if (clever) {
      for (const c of CONTACTS) {
        const target = { tani: ['sakaki', 'shindo'].includes(f) && you.respect[f] >= 30 ? 32 : 0, baba: you.heat >= 40 ? 20 : 0 }[c] || 0;
        if (s.people[c].loy < target) { meet(c, 'visit', 3.5, 5, 4); meet(c, 'gift', 5, 2, 15); }
      }
    }
    return best(options, o => o.v / o.h).command;
  };
}

function worker(s) {
  if (s.scene) return bestScene(s);
  const member = askable(s)[0];
  if (member) return { type: 'ask', member };
  const spare = s.actors.you.money - DATA.RENT, person = focus(s);
  const gift = { type: 'gift', person }, visit = { type: 'visit', person };
  if (spare >= 15 && can(s, gift)) return gift;
  if (spare >= 4 && can(s, visit)) return visit;
  return { type: 'work' };
}

const PLAYERS = { random, careless, sensible: thinker(false), expert: thinker(true), worker };

// ---- Games ----

function play(player, bg, seed, seen) {
  const s = Sim.create(seed, bg), rnd = dice(seed), { you } = s.actors;
  const r = { decisions: 0, peak: 0, closest: 0, first: null };
  while (!s.over) {
    if (s.scene || !you.act) {
      if (seen && !s.scene) for (const o of s.openings) (seen[o.t] ||= { n: new Set(), taken: {} }).n.add(`${bg}${seed}:${o.id}`);
      const command = player(s, rnd);
      if (seen && command.type === 'do') {
        const { t } = s.openings.find(o => o.id === command.opening);
        seen[t].taken[command.choice] = (seen[t].taken[command.choice] || 0) + 1;
      }
      const error = Sim.cmd(s, 'you', command);
      assert.equal(error, null, `${bg} seed ${seed}: ${JSON.stringify(command)} refused: ${error}`);
      assert.ok(++r.decisions < 5000, `${bg} seed ${seed}: the game never ends`);
    } else Sim.step(s);
    r.peak = Math.max(r.peak, you.heat);
    for (const x of RIVALS) for (const m of SPONSORS) r.closest = Math.max(r.closest, s.actors[x].respect[m]);
    r.first ??= SPONSORS.some(m => RIVALS.includes(s.people[m].taken)) ? s.hour / 24 : null;
  }
  return { ...r, ...s.over, rivals: SPONSORS.filter(m => RIVALS.includes(s.people[m].taken)).length };
}

const at = (list, q) => (list.length ? Math.round(list.slice().sort((a, b) => a - b)[Math.floor(q * (list.length - 1))]) : '-');
const pct = (n, of) => (of ? `${Math.round((100 * n) / of)}%` : '-');
const tally = (list, key) => list.reduce((o, x) => ({ ...o, [x[key]]: (o[x[key]] || 0) + 1 }), {});

function row(name, bg, games) {
  const wins = games.filter(g => g.win), days = wins.map(g => g.day);
  const lost = Object.entries(tally(games.filter(g => !g.win), 'reason')).map(([k, n]) => `${k} ${pct(n, games.length)}`).join(' ');
  const by = tally(wins, 'member');
  console.log([name.padEnd(9), bg.padEnd(7), pct(wins.length, games.length).padStart(4),
    `day ${at(days, 0.5)} (${at(days, 0.1)}-${at(days, 0.9)})`.padEnd(17),
    `dec ${at(games.map(g => g.decisions), 0.5)}`.padEnd(8), `heat ${at(games.map(g => g.peak), 0.5)}`.padEnd(8),
    `rival took ${pct(games.filter(g => g.rivals).length, games.length)}`.padEnd(16),
    SPONSORS.map(m => `${m} ${pct(by[m] || 0, wins.length)}`).join(' ').padEnd(44), lost].join(' | '));
}

const replay = () => JSON.stringify(play(PLAYERS.expert, 'clerk', 7));
assert.equal(replay(), replay(), 'the same seed must play the same game');

const seen = {}, started = Date.now();
for (const [name, player] of Object.entries(PLAYERS)) {
  const all = [];
  for (const bg of Object.keys(DATA.backgrounds)) {
    const games = Array.from({ length: N }, (_, i) => play(player, bg, i + 1, name === 'expert' && seen));
    row(name, bg, games);
    all.push(...games);
  }
  row(name, 'ALL', all);
  const firsts = all.map(g => g.first).filter(d => d !== null);
  console.log(`          wins day 80-150: ${pct(all.filter(g => g.win && g.day >= 80 && g.day <= 150).length, all.filter(g => g.win).length)}; `
    + `first rival oath: day ${at(firsts, 0.5)}; best rival respect: ${at(all.map(g => g.closest), 0.5)}\n`);
}
const always = [], never = [];
for (const [t, o] of Object.entries(seen)) {
  CONTENT.openings[t].choices.forEach((c, i) => {
    const share = (o.taken[i] || 0) / o.n.size;
    if (share >= 0.7) always.push(`${t}/${c.label} ${pct(share, 1)}`);
    if (share <= 0.01) never.push(`${t}/${c.label}`);
  });
}
console.log(`Expert takes 70% or more of the times it is seen: ${always.join('; ') || 'nothing'}`);
console.log(`Expert takes 1% or less: ${never.join('; ') || 'nothing'}`);
console.log(`${N} games per row, ${((Date.now() - started) / 1000).toFixed(1)}s`);
