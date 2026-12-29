// All the rules. State is plain JSON and only changes through create, step and cmd.
const Sim = (() => {
  'use strict';
  const D = typeof DATA !== 'undefined' ? DATA : require('./data.js');

  let injected = null;
  const useContent = c => { injected = c; };
  const content = () => injected || (typeof CONTENT !== 'undefined' ? CONTENT : require('./content.js'));

  const ACTORS = ['you', 'kenji', 'ryo'];
  const NAMES = { you: 'You', kenji: 'Kenji', ryo: 'Ryo' };
  const SPONSORS = Object.keys(D.people).filter(id => D.people[id].type === 'sponsor');
  const LISTENERS = [...SPONSORS, 'kido', 'hq'];
  const FIRST_TARGET = { kenji: 'morita', ryo: 'shindo' };
  const RIVAL_SKILLS = { kenji: { guts: 3, wits: 1, charm: 1 }, ryo: { guts: 1, wits: 2, charm: 2 } };
  const MEET = {
    visit: { hours: 5, cost: 4, loy: 8, respect: 3 },
    gift: { hours: 2, cost: 15, loy: 16, respect: 5 },
  };
  const DAY_SCENES = [['kenji1', 8], ['letter', 30], ['ryo', 40], ['kenji2', 62]];
  const FAILED_ASK = 35;
  const ENDINGS = {
    season: 'The season is over and no family has taken you in. You buy a ticket home.',
    rent: 'Three rents missed. Your bag is on the street and the lock is new.',
    prison: 'The second arrest sticks. Nobody waits for you outside.',
    taken: 'All four have chosen someone else. There is no door left to knock on.',
  };

  const has = (o, k) => typeof k === 'string' && Object.hasOwn(o, k);
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const yen = n => (n ? `¥${n},000` : '¥0');
  // Whole days since 1 April. Days shown or stored are one higher: day 1 is 1 April.
  const daysIn = hour => Math.floor(hour / 24);
  const today = s => daysIn(s.hour) + 1;

  function random(s) {
    s.rng = (s.rng + 0x6d2b79f5) >>> 0;
    let t = s.rng;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const roll = (s, n) => Math.floor(random(s) * n);

  function log(s, text, tone = 'plain') {
    s.log.push({ hour: s.hour, text, tone });
    if (s.log.length > 80) s.log.shift();
  }

  // ---- City ----

  const hops = {};
  for (const from of Object.keys(D.districts)) {
    const found = hops[from] = { [from]: 0 };
    const queue = [from];
    for (const id of queue) {
      for (const n of D.districts[id].near) {
        if (!(n in found)) { found[n] = found[id] + 1; queue.push(n); }
      }
    }
  }
  const dist = (a, b) => hops[a][b];
  const travel = (s, who, to) => dist(s.actors[who].loc, to) * (who === 'you' && s.people.nobu.loy >= 40 ? 2 : 3);

  const placeOn = (id, days) => (id === 'hq' ? 'civic' : D.people[id].week[days % 7]);
  const loc = (s, id) => (has(s.actors, id) ? s.actors[id].loc : placeOn(id, daysIn(s.hour)));

  // ---- Stories ----

  // Strength in every district the story has got to so far.
  function reach({ at, L, age }) {
    const out = {};
    for (const [id, d] of Object.entries(hops[at])) if (d <= age && d < L) out[id] = L - d;
    return out;
  }
  const lifetime = L => L + 2;

  // The only place that decides who hears a story. The live game and predict both call it once
  // for each age, so what the player is promised is what happens. Marks new listeners as told.
  function listen(story, days) {
    const reached = reach(story);
    const told = [];
    for (const who of LISTENERS) {
      const strength = reached[placeOn(who, days)];
      if (!strength || story.heard.includes(who)) continue;
      story.heard.push(who);
      const rat = story.kind === 'rat';
      if (SPONSORS.includes(who)) {
        told.push({ who, type: 'respect', gain: rat ? -4 * strength : strength * D.people[who].taste[story.kind] });
      } else {
        told.push({ who, type: 'heat', gain: rat ? 0 : strength * story.dirt * (who === 'kido' ? 2 : 1) });
      }
    }
    return told.filter(t => t.gain);
  }

  function addHeat(a, n) { a.heat = clamp(a.heat + n, 0, 100); }
  // At 100 the arrest is already certain, so nothing cools it before settle() runs.
  function cool(a, n) { if (a.heat < 100) addHeat(a, -n); }
  function addRespect(a, member, n) { a.respect[member] = clamp(a.respect[member] + n, 0, 100); }

  function tell(s, story) {
    for (const { who, type, gain } of listen(story, daysIn(s.hour))) {
      const a = s.actors[story.who];
      // Old stories cannot get you arrested again while the police already have you.
      if (type === 'heat' && a.act && a.act.type === 'held') continue;
      if (type === 'heat') addHeat(a, gain); else addRespect(a, who, gain);
      if (story.who !== 'you') continue;
      const name = who === 'hq' ? 'Police headquarters' : D.people[who].name;
      const what = type === 'heat' ? 'Heat' : 'Respect';
      log(s, `${name} heard: ${story.text} ${what} ${gain > 0 ? '+' : ''}${gain}.`,
        (type === 'heat') === (gain > 0) ? 'bad' : 'good');
    }
  }

  function addStory(s, who, { kind, L, dirt = 0, text }) {
    const story = {
      id: s.nextId++, who, kind, L, dirt, at: s.actors[who].loc, day: today(s), age: 0,
      text: text.replaceAll('{n}', NAMES[who]), heard: [],
    };
    s.stories.push(story);
    tell(s, story);
  }

  function predict(s, who, openingId, i) {
    const o = s.openings.find(x => x.id === openingId);
    const c = o && has(s.actors, who) && content().openings[o.t].choices[i];
    if (!c) return null;
    const trip = travel(s, who, o.at);
    const hears = [];
    let reached = {};
    if (c.win.story) {
      const { kind, L, dirt = 0 } = c.win.story;
      const start = daysIn(s.hour + trip + c.hours);
      const story = { kind, L, dirt, at: o.at, age: 0, heard: [] };
      for (; story.age <= lifetime(L); story.age++) {
        const days = start + story.age;
        for (const t of listen(story, days)) hears.push({ who: t.who, days: days - daysIn(s.hour), gain: t.gain, type: t.type });
      }
      reached = reach(story);
    }
    return { travel: trip, hours: c.hours, chance: chance(s, who, c), hears, reach: reached };
  }

  // ---- Consequences ----

  function chance(s, who, c) {
    if (c.base === undefined) return 100;
    const a = s.actors[who];
    const base = typeof c.base === 'function' ? c.base(s) : c.base;
    return clamp(base + 7 * (a.skills[c.skill] || 0) - (a.hurtUntil > s.hour ? 25 : 0), 5, 95);
  }

  function learn(s, who, skill) {
    const a = s.actors[who];
    if (!skill || a.skills[skill] >= 6) return;
    if (++a.xp[skill] < 4 * a.skills[skill]) return;
    a.skills[skill]++;
    a.xp[skill] = 0;
    if (who === 'you') log(s, `${D.skills[skill]} is now ${a.skills[skill]}.`, 'good');
  }

  function drop(s, a) {
    const o = a.act && s.openings.find(x => x.id === a.act.opening);
    if (o) {
      o.by = null;
      if (o.until <= s.hour) s.openings = s.openings.filter(x => x !== o);
    }
    a.act = null;
  }

  function hold(s, a, days) {
    drop(s, a);
    a.loc = 'civic';
    a.act = { type: 'held', arriveAt: s.hour, until: s.hour + days * 24, dest: 'civic', opening: null, choice: null, person: null };
  }

  function callOff(s, rival) {
    const free = SPONSORS.filter(m => !s.people[m].taken);
    if (!free.length) return;
    const mine = s.actors.you.respect;
    const best = free.reduce((a, b) => (mine[b] > mine[a] ? b : a));
    s.flags[`${rival}Off`] = best;
    const a = s.actors[rival];
    if (a.act && a.act.type === 'ask' && a.act.person === best) drop(s, a);
  }

  function apply(s, who, e, arg) {
    const a = s.actors[who];
    const you = who === 'you';
    if (e.say && you) log(s, e.say, e.tone);
    a.money = Math.max(0, a.money + (e.cash || 0));
    addHeat(a, e.heat || 0);
    if (e.hurt > 0) a.hurtUntil = Math.max(a.hurtUntil, s.hour + e.hurt * 24);
    if (e.hurt < 0) a.hurtUntil = Math.max(0, a.hurtUntil + e.hurt * 24);
    for (const [skill, n] of Object.entries(e.xp || {})) for (let i = 0; i < n; i++) learn(s, who, skill);
    for (const [m, n] of Object.entries(e.respect || {})) addRespect(a, m, n);
    if (you) {
      for (const [p, n] of Object.entries(e.loy || {})) addLoy(s, p, n);
      for (const [p, text] of Object.entries(e.mem || {})) s.people[p].mem.push({ day: today(s), text });
      if (e.flag) s.flags[e.flag] = true;
      if (e.target) callOff(s, e.target === 'yield' ? 'kenji' : 'ryo');
    }
    if (e.story) addStory(s, who, e.story);
    if (e.fail) a.respect[e.fail] = FAILED_ASK;
    if (e.held) hold(s, a, e.held);
    if (e.oath) {
      s.people[arg].taken = who;
      end(s, 'oath', `You share the sake with ${D.people[arg].name}, and you belong to ${D.gangs[D.people[arg].gang].name}.`, arg);
    }
  }

  function addLoy(s, person, n) {
    const p = s.people[person];
    p.loy = clamp(p.loy + n, -100, 100);
  }

  // title: what was being settled. For you, the outcome is kept so the screen can say plainly how it went.
  function resolve(s, who, c, odds, arg, title) {
    const a = s.actors[who];
    const { money, heat } = a;
    const won = roll(s, 100) < odds;
    const e = won ? c.win : c.lose;
    if (won) learn(s, who, c.skill);
    apply(s, who, e, arg);
    if (who !== 'you') return;
    s.result = {
      title, label: c.label, won, certain: c.base === undefined, say: e.say || '',
      story: e.story ? e.story.text.replaceAll('{n}', NAMES[who]) : '',
      money: a.money - money, heat: a.heat - heat, hurt: e.hurt || 0, held: e.held || 0,
    };
  }

  function end(s, reason, text, member = null) {
    s.over = { win: reason === 'oath', reason, member, day: Math.min(today(s), D.LAST_DAY), text };
    log(s, text, s.over.win ? 'good' : 'bad');
  }

  // ---- Scenes ----

  function open(s, id, arg = null) {
    s.scene = { id, arg };
    s.done[id] = true;
  }

  function scene(s) {
    if (!s.scene) return null;
    const { id, arg } = s.scene;
    const def = content().scenes[id];
    return {
      id, person: def.person, title: def.title, text: def.text(s, arg),
      choices: sceneChoices(s).map(c => {
        const why = (c.need && c.need(s)) || short(s.actors.you, c.cost) || null;
        return { label: c.label, hint: typeof c.hint === 'function' ? c.hint(s) : c.hint, chance: chance(s, 'you', c), ok: !why, why };
      }),
    };
  }
  const sceneChoices = s => content().scenes[s.scene.id].choices.filter(c => !c.when || c.when(s));

  // Arrests and scenes that have come due.
  function settle(s) {
    for (const who of ['kenji', 'ryo']) {
      const a = s.actors[who];
      if (a.heat < 100) continue;
      a.heat = 30;
      hold(s, a, 20);
      log(s, `The police have picked up ${NAMES[who]}.`);
    }
    if (s.over) return;
    if (SPONSORS.every(m => s.people[m].taken)) { end(s, 'taken', ENDINGS.taken); return; }
    if (s.scene) return;
    if (s.actors.you.heat >= 100) {
      s.arrests++;
      if (s.arrests >= 2) end(s, 'prison', ENDINGS.prison); else open(s, 'arrest');
      return;
    }
    if (s.actors.you.heat >= 50 && !s.done.kido) { open(s, 'kido'); return; }
    const due = DAY_SCENES.find(([id, day]) => today(s) >= day && !s.done[id] && (id !== 'kenji2' || s.done.kenji1));
    if (due) open(s, due[0]);
  }

  // ---- Commands ----

  const short = (a, cost = 0) => (a.money < cost ? `You need ${yen(cost)} and have ${yen(a.money)}.` : null);

  function why(s, who, command) {
    if (s.over) return 'The story is over.';
    if (!has(s.actors, who)) return 'Nobody here goes by that name.';
    if (!command || typeof command !== 'object') return 'That is not something you can do.';
    const a = s.actors[who];
    const { type, person, choice } = command;

    if (type === 'scene') {
      if (who !== 'you') return 'That decision is yours alone.';
      if (!s.scene) return 'There is nothing to decide right now.';
      if (!Number.isInteger(choice)) return 'That is not one of the choices.';
      const c = scene(s).choices[choice];
      return c ? c.why : 'That is not one of the choices.';
    }
    if (s.scene) return 'Decide what is in front of you first.';
    if (a.act) return a.act.type === 'held' ? 'You are locked up.' : 'You are busy.';

    if (type === 'work' || type === 'rest') return null;
    if (type === 'do') {
      const o = s.openings.find(x => x.id === command.opening);
      if (!o) return 'That chance is gone.';
      if (o.by) return `${NAMES[o.by]} got there first.`;
      const c = Number.isInteger(choice) && content().openings[o.t].choices[choice];
      return c ? short(a, c.cost) : 'That is not one of the choices.';
    }
    if (type === 'visit' || type === 'gift') {
      if (!has(D.people, person)) return 'You do not know anyone by that name.';
      if (person === who) return 'You cannot call on yourself.';
      const p = D.people[person];
      if (p.type === 'police') return `${p.name} is not someone you drop in on.`;
      if (who === 'you' && s.people[person].next > s.hour) {
        return `You saw ${p.name} recently. Wait ${Math.ceil((s.people[person].next - s.hour) / 24)} more days.`.replace(' 1 more days', ' 1 more day');
      }
      return short(a, MEET[type].cost);
    }
    if (type === 'favour') {
      if (who !== 'you') return 'Nobody owes them a favour.';
      if (!has(D.people, person)) return 'You do not know anyone by that name.';
      const f = D.people[person].type === 'contact' && content().favours[person];
      if (!f) return `${D.people[person].name} does not do favours.`;
      if (s.people[person].loy < f.cost) return `${D.people[person].name} does not trust you enough yet. You need ${f.cost} and have ${s.people[person].loy}.`;
      if (f.special === 'boost' && !newest(s)) return 'Nobody is talking about you right now.';
      if (f.special === 'bury' && !dirtiest(s)) return 'There is no story worth burying.';
      return null;
    }
    if (type === 'ask') {
      if (!SPONSORS.includes(command.member)) return 'Only a sponsor can take you in.';
      const { name } = D.people[command.member];
      if (s.people[command.member].taken) return `${name} has already taken someone in.`;
      if (a.respect[command.member] < D.NEED) return `${name} does not respect you enough yet. You need ${D.NEED} and have ${a.respect[command.member]}.`;
      return null;
    }
    return 'That is not something you can do.';
  }

  const mine = s => s.stories.filter(x => x.who === 'you');
  const newest = s => mine(s).at(-1);
  const dirtiest = s => mine(s).find(x => x.kind === 'rat')
    || mine(s).filter(x => x.dirt).sort((a, b) => b.dirt * b.L - a.dirt * a.L)[0];

  function begin(s, who, type, dest, hours, cost = 0, extra = {}) {
    const a = s.actors[who];
    a.money -= cost;
    const arriveAt = s.hour + travel(s, who, dest);
    a.act = { type, arriveAt, until: arriveAt + hours, dest, opening: null, choice: null, person: null, ...extra };
  }

  function cmd(s, who, command) {
    const no = why(s, who, command);
    if (no) return no;
    const { type, person, choice, member } = command;
    const a = s.actors[who];
    if (type === 'work') begin(s, who, type, a.loc, 10);
    if (type === 'rest') begin(s, who, type, a.loc, 24);
    if (type === 'visit' || type === 'gift') begin(s, who, type, loc(s, person), MEET[type].hours, MEET[type].cost, { person });
    if (type === 'ask') begin(s, who, type, loc(s, member), 2, 0, { person: member });
    if (type === 'do') {
      const o = s.openings.find(x => x.id === command.opening);
      const c = content().openings[o.t].choices[choice];
      // The odds are fixed when the actor sets out, so the roll uses the number the player saw.
      begin(s, who, type, o.at, c.hours, c.cost, { opening: o.id, choice, chance: chance(s, who, c) });
      o.by = who;
    }
    if (type === 'favour') {
      const f = content().favours[person];
      s.people[person].loy -= f.cost;
      if (f.special === 'boost') newest(s).L += 2;
      else if (f.special === 'bury') {
        const story = dirtiest(s);
        if (story.kind === 'rat') s.stories.splice(s.stories.indexOf(story), 1); else story.dirt = 0;
      } else apply(s, who, f.effect);
      if (!f.effect || !f.effect.say) log(s, `${D.people[person].name} did you a favour: ${f.label}.`, 'good');
      settle(s);
    }
    if (type === 'scene') {
      const { id, arg } = s.scene;
      const c = sceneChoices(s)[choice];
      const odds = chance(s, who, c);
      s.scene = null;
      a.money -= c.cost || 0;
      resolve(s, who, c, odds, arg, content().scenes[id].title);
      settle(s);
    }
    return null;
  }

  function finish(s, who, act) {
    const a = s.actors[who];
    const you = who === 'you';
    if (act.type === 'do') {
      const o = s.openings.find(x => x.id === act.opening);
      s.openings = s.openings.filter(x => x !== o);
      const { title, choices } = content().openings[o.t];
      resolve(s, who, choices[act.choice], act.chance, null, title);
    } else if (act.type === 'work') {
      a.money += 9;
      if (you) log(s, `A shift done. ${yen(9)} in your pocket.`);
    } else if (act.type === 'rest') {
      cool(a, 3);
      if (a.hurtUntil > s.hour) a.hurtUntil -= 48;
      if (you) log(s, 'You kept your head down for a day.');
    } else if (act.type === 'held') {
      if (you) log(s, 'They let you out.');
    } else if (act.type === 'ask') {
      ask(s, who, act.person);
    } else {
      const { loy, respect } = MEET[act.type];
      if (SPONSORS.includes(act.person)) addRespect(a, act.person, respect);
      else if (you) addLoy(s, act.person, loy);
      if (you) {
        s.people[act.person].next = s.hour + 72;
        log(s, `${D.people[act.person].name} ${act.type === 'gift' ? 'took your gift' : 'made time for you'}.`, 'good');
      }
    }
  }

  function ask(s, who, member) {
    const { name } = D.people[member];
    const p = s.people[member];
    if (p.taken) {
      if (who === 'you') log(s, `${name} took someone else in while you were on the way.`, 'bad');
    } else if (who === 'you') {
      open(s, `test_${member}`, member);
    } else if (roll(s, 100) < 50) {
      p.taken = who;
      log(s, `${name} has taken ${NAMES[who]} in.`, 'bad');
    } else {
      s.actors[who].respect[member] = FAILED_ASK;
      log(s, `${NAMES[who]} asked ${name} and was sent away.`);
    }
  }

  // ---- Clock ----

  function daily(s) {
    const n = daysIn(s.hour);
    for (const story of s.stories) story.age++;
    s.stories = s.stories.filter(x => x.age <= lifetime(x.L));
    for (const story of s.stories) tell(s, story);
    for (const who of ACTORS) cool(s.actors[who], 1);
    if (n % 7 === 0) rent(s);
    if (n % 5 === 0) for (const who of ACTORS) for (const m of SPONSORS) addRespect(s.actors[who], m, -1);
    if (n >= D.LAST_DAY && !s.over) end(s, 'season', ENDINGS.season);
  }

  function rent(s) {
    const { you } = s.actors;
    if (you.money >= D.RENT) {
      you.money -= D.RENT;
      s.missedRent = 0;
      log(s, `Rent paid: ${yen(D.RENT)}.`);
      return;
    }
    s.missedRent++;
    log(s, `You could not pay the rent. Missed: ${s.missedRent} of 3.`, 'bad');
    if (s.missedRent >= 3) end(s, 'rent', ENDINGS.rent);
  }

  function spawn(s) {
    const live = s.openings.map(o => o.t);
    const free = Object.keys(content().openings).filter(t => !live.includes(t));
    if (!free.length || s.openings.length >= D.MAX_OPENINGS) return;
    const t = free[roll(s, free.length)];
    const { at } = content().openings[t];
    s.openings.push({ id: s.nextId++, t, at: at[roll(s, at.length)], until: s.hour + 24 * (3 + roll(s, 4)), by: null });
  }

  function rivalTurn(s, who) {
    const a = s.actors[who];
    if (a.act || SPONSORS.some(m => s.people[m].taken === who)) return;
    const target = [FIRST_TARGET[who], ...SPONSORS].find(m => !s.people[m].taken && s.flags[`${who}Off`] !== m);
    if (!target) return;
    if (a.respect[target] >= D.NEED) { cmd(s, who, { type: 'ask', member: target }); return; }
    let best = null;
    // Half their free time goes on lying low, which keeps them behind a player who works steadily.
    if (roll(s, 2)) {
      for (const o of s.openings) {
        content().openings[o.t].choices.forEach((c, choice) => {
          const command = { type: 'do', opening: o.id, choice };
          if (why(s, who, command)) return;
          const p = predict(s, who, o.id, choice);
          const gain = p.hears.reduce((sum, h) => sum + (h.who === target ? h.gain : 0), (c.win.respect && c.win.respect[target]) || 0);
          if (p.chance * gain > (best ? best.score : 0)) best = { score: p.chance * gain, command };
        });
      }
    }
    cmd(s, who, best ? best.command : { type: 'rest' });
  }

  function step(s) {
    if (s.scene || s.over) return false;
    s.hour++;
    if (s.hour % 24 === 0) daily(s);
    if (s.over) return false;
    s.openings = s.openings.filter(o => o.by || o.until > s.hour);
    for (const who of ACTORS) {
      const a = s.actors[who];
      if (!a.act) continue;
      const { act } = a;
      if (s.hour >= act.arriveAt) a.loc = act.dest;
      if (s.hour >= act.until) { a.act = null; finish(s, who, act); }
    }
    if (s.hour % 24 === 6) for (let n = 1 + roll(s, 2); n; n--) spawn(s);
    rivalTurn(s, 'kenji');
    rivalTurn(s, 'ryo');
    settle(s);
    return !s.scene && !s.over;
  }

  function create(seed, bg) {
    const id = has(D.backgrounds, bg) ? bg : 'docker';
    const actor = (who, skills, money) => ({
      id: who, loc: 'station', act: null, money, heat: 0, skills: { ...skills }, xp: { guts: 0, wits: 0, charm: 0 },
      respect: Object.fromEntries(SPONSORS.map(m => [m, 0])), hurtUntil: 0,
    });
    const s = {
      v: 1, rng: seed >>> 0, hour: 8, bg: id,
      actors: {
        you: actor('you', D.backgrounds[id].skills, D.backgrounds[id].money),
        kenji: actor('kenji', RIVAL_SKILLS.kenji, 40),
        ryo: actor('ryo', RIVAL_SKILLS.ryo, 40),
      },
      people: Object.fromEntries(Object.keys(D.people).map(p => [p, { loy: 0, mem: [], taken: null, next: 0 }])),
      openings: [], stories: [], scene: null, done: {}, flags: {},
      missedRent: 0, arrests: 0, nextId: 1, log: [], result: null, over: null,
    };
    log(s, 'You step off the train at Station Front with one bag.');
    for (let n = 0; n < 4; n++) spawn(s);
    return s;
  }

  return { create, cmd, step, loc, dist, travel, chance, predict, reach, scene, why, useContent };
})();
if (typeof module !== 'undefined') module.exports = Sim;
