// Screens, clock and saving. Rules live in sim.js; this file only asks it questions and sends it commands.
(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const missing = Object.entries({
    'data.js': typeof DATA, 'content.js': typeof CONTENT, 'sim.js': typeof Sim, 'map.js': typeof GameMap,
  }).filter(([, type]) => type === 'undefined').map(([file]) => file);
  if (missing.length) {
    $('sheet').innerHTML = `<h2 id="sheet-title">The game could not start</h2><p>Missing or broken: ${missing.join(', ')}. Keep all the files in one folder and reload.</p>`;
    return;
  }
  // Optional files: the game plays without them.
  const voices = typeof VOICES === 'undefined' ? null : VOICES;
  const sound = typeof Sound === 'undefined' ? null : Sound;
  const play = name => { if (sound) sound.play(name); };

  const SAVE = 'kurohama.save', NOTES = 'kurohama.notes';
  const RATES = [4, 12, 30]; // game hours per second
  const SPONSORS = Object.values(DATA.people).filter(p => p.type === 'sponsor');
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  let s = null;          // game state, or null on the first screen
  let sel = null;        // { type: 'district' | 'person' | 'opening', id, choice }
  let storyId = null;
  let speed = 0, paused = false, away = false;
  let notice = '';       // last refusal or fault, shown at the top of the panel
  let settled = null;    // the last result already dealt with, so it is not shown again
  let toldResult = null; // the last result already announced
  let hideResult = false; // true while the player looks at something else
  let mark, said;        // last log entries already shown as news, and already announced
  let debt = 0, last = 0, downAt = -1e9;

  // ---------- storage ----------
  const store = {
    get(key) { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } },
    set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* the game runs without saving */ } },
    drop(key) { try { localStorage.removeItem(key); } catch { /* nothing was saved */ } },
  };
  const blank = Object.assign(Sim.create(1, 'docker'), { openings: [], stories: [] }); // the city behind the first screen
  const usable = x => (x && x.v === blank.v && x.actors && x.actors.you && x.people && Array.isArray(x.log) ? x : null);
  const save = () => { if (s && !s.over) store.set(SAVE, s); };
  let note = Number(store.get(NOTES)) || 0; // which first-time note comes next, 3 = all done
  const learn = n => { if (note === n) { note = n + 1; store.set(NOTES, note); } };

  // ---------- words ----------
  const you = () => s.actors.you;
  const yen = n => (n < 0 ? '−' : '') + '¥' + (Math.abs(n) * 1000).toLocaleString('en-US');
  const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  const hrs = n => count(n, 'hour');
  const signed = n => (n < 0 ? '−' : '+') + Math.abs(n);
  const cap = t => t[0].toUpperCase() + t.slice(1);
  const list = a => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);
  const when = days => (days <= 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`);
  const lasts = h => (h >= 24 ? count(Math.floor(h / 24), 'day') : hrs(Math.max(0, h)));
  const dateOf = hour => new Date(Date.UTC(1985, 3, 1, hour));
  const dayWords = hour => { const d = dateOf(hour); return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`; };
  const timeWords = hour => {
    const h = hour % 24;
    if (h === 0) return 'midnight';
    if (h === 12) return 'noon';
    return `${h % 12} ${h < 12 ? 'in the morning' : h < 18 ? 'in the afternoon' : h < 22 ? 'in the evening' : 'at night'}`;
  };
  const THE = new Set(['docks', 'racecourse', 'fish', 'market', 'canal']);
  const place = id => (THE.has(id) ? 'the ' : '') + DATA.districts[id].name;
  const nameOf = id => {
    if (id === 'you') return 'You';
    if (id === 'hq') return 'Police headquarters';
    const p = DATA.people[id];
    return p.type === 'sponsor' ? p.name.split(' ')[0] : p.name;
  };
  const portrait = (id, size) => `<span class="face" aria-hidden="true">${GameMap.portrait(id, size)}</span>`;
  const VERBS = { 3: 'loves', 2: 'likes', 1: 'notices', 0: 'ignores' };
  const values = (p, least) => cap(Object.entries(p.taste).filter(([, n]) => n >= least).sort((a, b) => b[1] - a[1])
    .map(([kind, n]) => `${VERBS[n]} ${DATA.kinds[kind].toLowerCase()}`).join(', ')) + '.';
  const trust = n => (n >= 60 ? 'Would stand up for you' : n >= 40 ? 'Trusts you' : n >= 15 ? 'Likes you'
    : n > -15 ? 'Has no strong opinion of you' : n > -40 ? 'Is wary of you' : 'Wants nothing to do with you');
  const week = p => {
    if (!p.week) return '';
    const runs = [];
    p.week.forEach((d, i) => {
      const run = runs[runs.length - 1];
      if (run && run.d === d) run.to = i; else runs.push({ d, from: i, to: i });
    });
    if (runs.length === 1) return '';
    const day = i => DAYS[(i + 1) % 7].slice(0, 3);
    return runs.map(r => `${day(r.from)}${r.to > r.from ? ` to ${day(r.to)}` : ''}: ${DATA.districts[r.d].name}`).join('. ') + '.';
  };

  // What an effect does, as a short list a player can weigh.
  function effectWords(e) {
    if (!e) return '';
    const out = [];
    if (e.cash) out.push((e.cash > 0 ? '+' : '') + yen(e.cash));
    if (e.heat) out.push(`${signed(e.heat)} heat`);
    if (e.hurt) out.push(e.hurt > 0 ? `hurt for ${count(e.hurt, 'day')}` : `heals ${count(-e.hurt, 'day')} sooner`);
    for (const k of Object.keys(e.xp || {})) out.push(`${DATA.skills[k].toLowerCase()} practice`);
    if (e.held) out.push(`locked up for ${count(e.held, 'day')}`);
    for (const [id, n] of Object.entries(e.respect || {})) out.push(`${nameOf(id)} ${signed(n)} respect`);
    for (const [id, n] of Object.entries(e.loy || {})) out.push(`${nameOf(id)} ${signed(n)} trust`);
    if (e.story) out.push(e.story.kind === 'rat' ? 'word goes round that you inform' : `a story about ${DATA.kinds[e.story.kind].toLowerCase()}`);
    const told = Object.keys(e.mem || {}).filter(id => !(e.loy || {})[id]);
    if (told.length) out.push(`${list(told.map(nameOf))} will remember`);
    return out.join(', ');
  }

  // The preview the player is promised, without sponsors who have already taken someone.
  function preview(o) {
    const p = Sim.predict(s, 'you', o.id, sel.choice);
    return p && { ...p, at: o.at, hears: p.hears.filter(h => !s.people[h.who]?.taken) };
  }

  // ---------- drawing helpers ----------
  // Every control has an id, so focus can be put back after a redraw.
  function draw(el, html) {
    if (el.lastHtml === html) return;
    const focused = el.contains(document.activeElement) ? document.activeElement.id : null;
    el.innerHTML = html;
    el.lastHtml = html;
    if (focused !== null) ($(focused) || $('panel-title') || el).focus({ preventScroll: true });
  }

  let reasons = new Map(); // reason -> element id, so one reason is printed once per view
  function button(cmd, label, detail, main) {
    const why = Sim.why(s, 'you', cmd);
    const id = 'c-' + Object.values(cmd).join('-');
    let after = '';
    if (why && !reasons.has(why)) {
      reasons.set(why, id + '-why');
      after = `<p class="why" id="${id}-why">${esc(why)}</p>`;
    }
    return `<div class="act"><button type="button" id="${id}" class="${main ? 'main' : ''}" data-cmd="${esc(JSON.stringify(cmd))}"${why ? ` disabled aria-describedby="${reasons.get(why)}"` : ''}>${esc(label)}</button>`
      + `${detail ? `<p>${esc(detail)}</p>` : ''}${after}</div>`;
  }
  const title = text => `<h2 id="panel-title" tabindex="-1">${esc(text)}</h2>`;
  const back = '<button type="button" id="back" class="text" data-ui="back">Back</button>';
  const hint = (n, text) => (note === n ? `<p class="note">${text} <button type="button" id="note-ok" class="text" data-ui="note">Got it</button></p>` : '');

  const findOpening = id => s.openings.find(o => String(o.id) === String(id));
  function openingRow(o, showPlace) {
    const c = CONTENT.openings[o.t], work = c.choices.map(x => x.hours);
    const min = Math.min(...work), max = Math.max(...work), travel = Sim.travel(s, 'you', o.at);
    const facts = [
      showPlace && DATA.districts[o.at].name,
      travel ? `${hrs(travel)} away` : 'right here',
      (min === max ? hrs(min) : `${min} to ${max} hours`) + ' of work',
      o.by && o.by !== 'you' ? `${nameOf(o.by)} is on it` : `${lasts(o.until - s.hour)} left`,
    ].filter(Boolean);
    return `<li><button type="button" class="row" id="o-${esc(o.id)}" data-sel="opening:${esc(o.id)}"><b>${esc(c.title)}</b><span>${esc(facts.join(', '))}</span></button></li>`;
  }
  const personRow = id => `<li><button type="button" class="row who" id="p-${id}" data-sel="person:${id}">${portrait(id, 44)}<span><b>${esc(DATA.people[id].name)}</b><span>${esc(DATA.people[id].role)}</span></span></button></li>`;
  const respectBar = n => `<div class="bar" aria-hidden="true"><i style="width:${n}%"></i><u style="left:${DATA.NEED}%"></u></div><p>Respect ${n}. ${n >= DATA.NEED ? 'Enough to ask.' : `You need ${DATA.NEED}.`}</p>`;

  // ---------- the panel ----------
  function homeView() {
    const a = you(), busy = !!a.act;
    const open = s.openings.filter(o => o.by !== 'you').sort((x, y) => x.until - y.until);
    const skills = Object.entries(DATA.skills).map(([k, n]) => `${n.toLowerCase()} ${a.skills[k]}`);
    return title(busy ? 'Meanwhile' : 'Your move')
      + (busy ? '' : `<p>You are at ${esc(place(a.loc))}. ${cap(skills.join(', '))}.</p><p>Room, food and bills: ${yen(DATA.RENT)} ${when(7 - Math.floor(s.hour / 24) % 7)}.</p>`)
      + (busy ? '' : hint(0, 'Start with an opening below, or pick a district on the map. The clock only runs while you are busy.'))
      + (!busy && s.stories.some(x => x.who === 'you') ? hint(2, 'People are talking about you. Pick the story under Stories going round and the map shows where it has got to.') : '')
      + '<h3>Openings</h3>'
      + (open.length ? `<ul class="rows">${open.map(o => openingRow(o, true)).join('')}</ul>`
        : '<p>Nothing on offer. New openings turn up at 6 in the morning. Work or rest until then.</p>')
      + (busy ? '' : `<h3>Or fill the time</h3><div class="pair">${button({ type: 'work' }, 'Work', `10 hours of day labour, +${yen(9)}`)}${button({ type: 'rest' }, 'Rest', '24 hours. Heat falls by 3 more, injuries heal sooner')}</div>`);
  }

  function districtView(id) {
    const d = DATA.districts[id], gang = d.gang && DATA.gangs[d.gang], here = you().loc === id && !you().act;
    const people = Object.keys(DATA.people).filter(p => Sim.loc(s, p) === id);
    const open = s.openings.filter(o => o.at === id && o.by !== 'you');
    return back + title(d.name)
      + `<p>${gang ? `<b>${esc(gang.name)} <span lang="ja">${gang.kanji}</span></b> ground. ${esc(gang.about)}` : 'No gang holds this one.'} ${here ? 'You are here.' : `${cap(hrs(Sim.travel(s, 'you', id)))} away from you.`}</p>`
      + '<h3>Openings here</h3>' + (open.length ? `<ul class="rows">${open.map(o => openingRow(o)).join('')}</ul>` : '<p>None today.</p>')
      + '<h3>Who is here</h3>' + (people.length ? `<ul class="rows">${people.map(personRow).join('')}</ul>` : '<p>Nobody you know.</p>');
  }

  function personView(id) {
    const p = DATA.people[id], st = s.people[id], at = Sim.loc(s, id), travel = Sim.travel(s, 'you', at);
    let feel = '';
    if (p.type === 'sponsor') {
      const others = ['kenji', 'ryo'].map(r => `${nameOf(r)} has ${s.actors[r].respect[id]}`);
      feel = `<p>${esc(values(p, 0))} Despises an informer.</p>${respectBar(you().respect[id])}<p>${esc(others.join(', '))}.</p>`
        + (st.taken ? `<p><b>${esc(nameOf(st.taken))} got here first. There is no second place.</b></p>` : '');
    } else if (p.type === 'police') {
      feel = `<p>Your heat is ${you().heat} of 100. Every story Kido hears counts double.</p>`;
    } else {
      feel = `<p>${trust(st.loy)}. Trust ${st.loy < 0 ? signed(st.loy) : st.loy}.</p>`;
      if (p.type === 'rival') {
        const best = SPONSORS.slice().sort((a, b) => s.actors[id].respect[b.id] - s.actors[id].respect[a.id])[0];
        feel += `<p>Stands best with ${nameOf(best.id)}: ${s.actors[id].respect[best.id]} respect.</p>`;
      }
    }
    const gain = p.type === 'sponsor' ? ['+3 respect', '+5 respect'] : ['+8 trust', '+16 trust'];
    const favour = p.type === 'contact' && CONTENT.favours[id];
    let acts;
    if (p.type === 'police') acts = `<p>${esc(Sim.why(s, 'you', { type: 'visit', person: id }) || 'Best left alone.')}</p>`;
    else {
      acts = (p.type === 'sponsor' && Sim.why(s, 'you', { type: 'ask', member: id }) === null
        ? button({ type: 'ask', member: id }, `Ask to be taken in (${hrs(travel + 2)})`, 'If they hear you out, there is a test.', true) : '')
        + button({ type: 'visit', person: id }, `Visit (${hrs(travel + 5)})`, `Costs ${yen(4)}, ${gain[0]}`)
        + button({ type: 'gift', person: id }, `Take a gift (${hrs(travel + 2)})`, `Costs ${yen(15)}, ${gain[1]}`)
        + (favour ? button({ type: 'favour', person: id }, favour.label, `${favour.text} Uses ${favour.cost} trust.`) : '');
    }
    const where = week(p), quote = voices && voices.line(s, id);
    return back + `<div class="who big">${portrait(id, 88)}<div>${title(p.name)}<p>${esc(p.role)}</p></div></div>`
      + (quote ? `<blockquote>${esc(quote)}</blockquote>` : '')
      + `<p>${esc(p.about)}</p><p>Now at ${esc(place(at))}${travel ? `, ${hrs(travel)} away` : ', same as you'}.${where ? ` ${esc(where)}` : ''}</p>`
      + feel + `<h3>What ${esc(nameOf(id))} remembers</h3>`
      + (st.mem.length ? `<ul class="mem">${st.mem.map(m => `<li>${esc(m.text)}</li>`).join('')}</ul>` : '<p>Nothing about you yet.</p>')
      + `<h3>What you can do</h3>${acts}`;
  }

  function openingView(o) {
    const c = CONTENT.openings[o.t], travel = Sim.travel(s, 'you', o.at);
    const picked = sel.choice !== undefined;
    let dock = '';
    const choices = c.choices.map((x, i) => {
      const chosen = sel.choice === i, full = !picked || chosen;
      const chance = Sim.chance(s, 'you', x), win = effectWords(x.win), lose = effectWords(x.lose);
      const facts = [x.base === undefined ? 'Certain' : `${DATA.skills[x.skill]}, ${chance}% chance`, hrs(x.hours), x.cost ? `costs ${yen(x.cost)}` : 'costs nothing'];
      return `<label class="choice${full ? '' : ' brief'}"><input type="radio" name="choice" id="choice-${i}" value="${i}"${sel.choice === i ? ' checked' : ''}><span><b>${esc(x.label)}</b><span>${esc(facts.join(', '))}</span>`
        + (full && win ? `<span>${x.base === undefined ? 'You get' : 'If it works'}: ${esc(win)}</span>` : '')
        + (full && x.base !== undefined ? `<span>If it goes wrong: ${esc(lose || 'wasted time')}</span>` : '') + '</span></label>'
        + (chosen ? verdict(x) : '');
    }).join('');
    function verdict({ win }) {
      const p = preview(o);
      const now = [win.heat && `<li>At once: <b class="${win.heat > 0 ? 'hot' : ''}">${signed(win.heat)} heat</b></li>`,
        ...Object.entries(win.respect || {}).map(([id, n]) => `<li>${nameOf(id)}, at once: <b>${signed(n)} respect</b></li>`)].filter(Boolean).join('');
      const line = h => `<li>${esc(nameOf(h.who))}, ${when(h.days)}: <b class="${h.type === 'heat' ? 'hot' : ''}">${signed(h.gain)} ${h.type}</b></li>`;
      dock = `<div class="dock">${button({ type: 'do', opening: o.id, choice: sel.choice }, `Do it (${hrs(p.travel + p.hours)})`, travel ? `${cap(hrs(travel))} of that is getting there.` : '', true)}</div>`;
      return `<div class="verdict"><h3>Who will hear${p.chance < 100 ? ', if it works' : ''}</h3>`
        + (now || p.hears.length ? `<ul class="hears">${now}${p.hears.map(line).join('')}</ul>` : '')
        + (p.hears.length ? '' : `<p>${Object.keys(p.reach).length ? 'The story dies before it reaches anyone who matters.' : 'No story comes of this one.'}</p>`) + '</div>';
    }
    return back + `<div class="who big">${c.person ? portrait(c.person, 72) : ''}<div>${title(c.title)}<p>${esc(DATA.districts[o.at].name)}, ${lasts(o.until - s.hour)} left</p></div></div>`
      + `<p>${esc(c.text)}</p>`
      + hint(1, 'Pick a choice and watch the map. Nothing happens until you press the red button.')
      + `<fieldset><legend>How do you handle it?</legend>${choices}</fieldset>${picked ? dock : '<p>Pick one to see who will hear about it.</p>'}`;
  }

  function busyWords() {
    const a = you().act, there = place(a.dest || you().loc);
    const o = a.type === 'do' && findOpening(a.opening), c = o && CONTENT.openings[o.t];
    const what = {
      do: c ? `${c.title}: ${c.choices[a.choice].label.toLowerCase()}` : 'On a job',
      visit: a.person && `Visiting ${nameOf(a.person)}`, gift: a.person && `Taking a gift to ${nameOf(a.person)}`,
      ask: a.person && `Asking ${nameOf(a.person)} to take you in`, work: 'Working a day-labour shift', rest: 'Resting', held: 'Locked up',
    }[a.type] || 'Busy';
    return { what, where: `${s.hour < a.arriveAt ? 'On your way to' : 'At'} ${there}.`, end: `Until ${timeWords(a.until)}, ${dayWords(a.until)}. ${cap(hrs(Math.max(0, a.until - s.hour)))} to go.` };
  }

  const since = entry => s.log.slice(s.log.lastIndexOf(entry) + 1);

  const freshResult = () => (s.result && s.result !== settled ? s.result : null);
  const resultHead = r => (r.certain ? r.title : r.won ? 'It worked' : 'It went wrong');
  function resultFacts(r) {
    return [
      r.money && `You ${r.money > 0 ? 'gained' : 'lost'} ${yen(Math.abs(r.money))}.`,
      r.heat && `Heat ${r.heat > 0 ? 'up' : 'down'} ${Math.abs(r.heat)}.`,
      r.hurt && (r.hurt > 0 ? `Hurt for ${count(r.hurt, 'day')}.` : `Healed by ${count(-r.hurt, 'day')}.`),
      r.held && `Locked up for ${count(r.held, 'day')}.`,
    ].filter(Boolean).join(' ');
  }
  function resultHtml(r) {
    const facts = resultFacts(r);
    return `<div class="result"><p>${esc(r.certain ? r.label : `${r.title}: ${r.label}`)}</p><h2>${esc(resultHead(r))}</h2>`
      + (r.say ? `<p class="say">${esc(r.say)}</p>` : '') + (facts ? `<p class="facts">${facts}</p>` : '')
      + (r.story ? `<p>The story going round: ${esc(r.story)}</p>` : '') + '</div>';
  }

  function nowHtml() {
    const r = hideResult ? null : freshResult();
    let html = r ? resultHtml(r) : '';
    html += notice ? `<p class="why">${esc(notice)}</p>` : '';
    if (you().act) {
      const b = busyWords();
      html += `<h2>${esc(b.what)}</h2><p>${esc(b.where)} ${esc(b.end)}</p>`;
      if (paused) html += `<p>${away ? 'The clock stopped while you were away.' : 'The clock is stopped.'}</p><button type="button" id="resume" class="main" data-ui="pause">Start the clock</button>`;
    }
    const news = since(mark).filter(n => !r || n.text !== r.say).slice(-4);
    if (news.length) html += `<ul class="news">${news.map(n => `<li>${esc(n.text)}</li>`).join('')}</ul>`;
    return html;
  }

  // ---------- the rest of the screen ----------
  function drawHeader() {
    const a = you(), day = Math.floor(s.hour / 24), rent = 7 - day % 7, hurt = a.hurtUntil - s.hour;
    draw($('when'), `<b>${dayWords(s.hour)} 1985</b> <span>${cap(timeWords(s.hour))}, ${count(Math.max(0, DATA.LAST_DAY - day), 'day')} left</span>`);
    draw($('money'), `<b>${yen(a.money)}</b> <span>Rent ${yen(DATA.RENT)} ${when(rent)}${s.missedRent ? `, ${s.missedRent} missed` : ''}</span>`);
    draw($('heat'), `<p><b>Heat ${a.heat}</b> <span>of 100${hurt > 0 ? `. Hurt for ${lasts(hurt)}` : ''}</span></p><div class="bar" aria-hidden="true"><i style="width:${Math.min(100, a.heat)}%"></i></div>`);
    $('pause').textContent = a.act && paused ? 'Start' : 'Pause';
    $('pause').setAttribute('aria-disabled', !a.act);
    RATES.forEach((_, i) => $('speed' + i).setAttribute('aria-pressed', i === speed));
    if (sound) { $('sound').hidden = false; $('sound').textContent = sound.muted ? 'Sound off' : 'Sound on'; }
  }

  function drawSponsors() {
    draw($('sponsor-list'), SPONSORS.map(p => {
      const taken = s.people[p.id].taken, ask = { type: 'ask', member: p.id };
      return `<li><button type="button" class="who row" id="s-${p.id}" data-sel="person:${p.id}">${portrait(p.id, 56)}<span><b>${nameOf(p.id)}</b><span>${esc(DATA.gangs[p.gang].name)} <span lang="ja">${DATA.gangs[p.gang].kanji}</span></span></span></button>`
        + `<p>${esc(values(p, 2))} Now at ${esc(place(Sim.loc(s, p.id)))}.</p>${respectBar(you().respect[p.id])}`
        + (taken ? `<p><b>Took ${esc(nameOf(taken))} in.</b></p>` : '')
        + (Sim.why(s, 'you', ask) === null ? `<button type="button" class="main" id="ask-${p.id}" data-cmd="${esc(JSON.stringify(ask))}">Ask ${nameOf(p.id)}</button>` : '') + '</li>';
    }).join(''));
  }

  function drawStories() {
    const rows = s.stories.slice().reverse().map(x => {
      const reached = Object.keys(Sim.reach(x)).length, heard = (x.heard || []).map(nameOf);
      const facts = `${DATA.kinds[x.kind]}. ${cap(count(reached, 'district'))} so far. ${heard.length ? `Heard by ${list(heard)}.` : 'Nobody who matters has heard it.'}`;
      return `<li><button type="button" class="row" id="story-${x.id}" data-story="${x.id}" aria-pressed="${x.id === storyId}"><b>${esc(x.text)}</b><span>${esc(facts)}</span></button></li>`;
    });
    draw($('story-list'), rows.length ? `<ul class="rows">${rows.join('')}</ul>` : '<p>Nobody is talking. Do something worth repeating.</p>');
  }

  function drawLog() {
    draw($('log-list'), s.log.slice(-8).reverse().map(l => {
      const d = dateOf(l.hour);
      return `<li class="${l.tone === 'good' || l.tone === 'bad' ? 'strong' : ''}"><time>${d.getUTCDate()} ${MONTHS[d.getUTCMonth()].slice(0, 3)}</time> <span>${esc(l.text)}</span></li>`;
    }).join(''));
  }

  function drawScene() {
    const dialog = $('scene'), scene = Sim.scene(s);
    if (!scene) { if (dialog.open) dialog.close(); return; }
    const choices = scene.choices.map((c, i) => {
      const facts = [c.hint, c.chance != null && c.chance < 100 && `${c.chance}% chance.`].filter(Boolean).join(' ');
      return `<li><button type="button" class="row" id="scene-${i}" data-cmd="${esc(JSON.stringify({ type: 'scene', choice: i }))}"${c.ok ? '' : ' disabled'}><b>${esc(c.label)}</b>${facts ? `<span>${esc(facts)}</span>` : ''}${c.ok ? '' : `<span>${esc(c.why || 'Not possible now.')}</span>`}</button></li>`;
    });
    // A job can end straight into a scene, which would hide how the job went.
    const r = freshResult();
    const before = r ? `<p class="note">${esc(r.title)}: ${r.certain ? esc(r.label) : r.won ? 'it worked' : 'it went wrong'}. ${esc(r.say)} ${resultFacts(r)}</p>` : '';
    draw($('scene-body'), before + `<div class="who big">${scene.person ? portrait(scene.person, 96) : ''}<div><h2 id="scene-title" tabindex="-1">${esc(scene.title)}</h2>${scene.person ? `<p>${esc(nameOf(scene.person))}</p>` : ''}</div></div><p>${esc(scene.text)}</p><ul class="rows">${choices.join('')}</ul>`);
    if (!dialog.open) { dialog.showModal(); $('scene-title').focus(); play('scene'); }
  }

  function drawMap() {
    const o = sel && sel.type === 'opening' && findOpening(sel.id);
    map.update(s || blank, {
      selected: !sel ? null : sel.type === 'district' ? sel.id : sel.type === 'person' ? Sim.loc(s, sel.id) : o ? o.at : null,
      preview: o && sel.choice !== undefined ? preview(o) : null,
      story: (s && s.stories.find(x => x.id === storyId)) || null,
    });
  }

  function render() {
    if (!s) { drawMap(); return; }
    if (s.over) { showEnd(); return; }
    if (sel && sel.type === 'opening' && !findOpening(sel.id)) { sel = null; notice = 'That opening is gone.'; }
    reasons = new Map();
    drawHeader();
    draw($('now'), nowHtml());
    draw($('view'), !sel ? homeView() : sel.type === 'district' ? districtView(sel.id) : sel.type === 'person' ? personView(sel.id) : openingView(findOpening(sel.id)));
    drawSponsors();
    drawStories();
    drawLog();
    drawMap();
    drawScene();
  }

  // ---------- screens ----------
  function screen(name) {
    document.body.dataset.screen = name;
    const game = name === 'game';
    for (const id of ['status', 'panel', 'sponsors', 'stories', 'log']) $(id).hidden = !game;
    $('sheet').hidden = game;
    $('map').inert = !game;
  }

  function showStart(problem) {
    const saved = usable(store.get(SAVE));
    s = null; sel = null; storyId = null; notice = '';
    screen('start');
    const tickets = Object.entries(DATA.backgrounds).map(([id, b], i) => `<label class="ticket"><input type="radio" name="bg" id="bg-${id}" value="${id}"${i ? '' : ' checked'}><span><b>${esc(b.name)}</b><span>${esc(b.text)} ${yen(b.money)} in your pocket.</span></span>`
      + `<span class="skills">${Object.entries(DATA.skills).map(([k, n]) => `<span>${n} <b>${b.skills[k]}</b></span>`).join(' ')}</span></label>`).join('');
    draw($('sheet'), '<h2 id="sheet-title" tabindex="-1">You get off the morning train with one bag and nobody to meet you.</h2>'
      + (problem ? `<p role="alert"><b>${esc(problem)}</b></p>` : '')
      + '<p>It is 1 April 1985. Win the respect of one of these four before 30 September, and get a yakuza family to take you in.</p>'
      + `<ul class="cast">${SPONSORS.map(p => `<li>${portrait(p.id, 72)}<b>${nameOf(p.id)}</b><span>${esc(DATA.gangs[p.gang].name)}</span></li>`).join('')}</ul>`
      + (saved ? `<button type="button" id="continue" class="main" data-ui="continue">Continue from ${dayWords(saved.hour)}</button>` : '')
      + `<fieldset><legend>Who were you before?</legend>${tickets}</fieldset>`
      + `<button type="button" id="begin" class="${saved ? '' : 'main'}" data-ui="begin">Walk out of the station</button>`
      + (saved ? '<p>Starting again replaces the run you saved.</p>' : '')
      + '<p class="quiet">The city, the families and the people are fictional.</p>');
    drawMap();
  }

  function enter(state, fresh) {
    s = state; sel = null; storyId = null; notice = ''; settled = toldResult = s.result; paused = away = !fresh && !!s.actors.you.act;
    mark = said = fresh ? undefined : s.log[s.log.length - 1];
    if (!s.over) screen('game');
    render();
    save();
    if (!s.over && !s.scene) $('panel-title').focus({ preventScroll: true });
    scrollTo(0, 0);
  }

  // A save from an older or damaged game must not leave a broken page.
  function restore(state) {
    try {
      Sim.step(JSON.parse(JSON.stringify(state)));
      enter(state, false);
    } catch (e) {
      console.error(e);
      store.drop(SAVE);
      s = null;
      if ($('scene').open) $('scene').close();
      showStart('That saved run could not be read, so it has been cleared.');
    }
  }

  const ENDS = { season: 'Nobody opened the door', rent: 'Nowhere left to sleep', prison: 'Arrested twice' };
  function showEnd() {
    if (document.body.dataset.screen === 'end') return;
    const o = s.over, days = Math.min(o.day, DATA.LAST_DAY), headline = voices && voices.headline(s);
    store.drop(SAVE);
    sel = null; storyId = null;
    screen('end');
    if ($('scene').open) $('scene').close();
    play(o.win ? 'win' : 'lose');
    const recall = Object.keys(DATA.people).map(id => {
      const epilogue = voices && voices.epilogue(s, id);
      const lines = epilogue ? [epilogue] : s.people[id].mem.map(m => m.text);
      return lines.length ? `<li>${portrait(id, 56)}<div><b>${esc(DATA.people[id].name)}</b>${lines.map(t => `<p>${esc(t)}</p>`).join('')}</div></li>` : '';
    }).join('');
    draw($('sheet'), `<h2 id="sheet-title" tabindex="-1">${esc(o.win ? `You won. ${nameOf(o.member)} takes you in` : `You lost. ${ENDS[o.reason] || 'It ends here'}`)}</h2>`
      + `<p>${esc(o.text)}</p><p>It took ${count(days, 'day')}.</p>`
      + (headline ? `<p class="paper"><span>Kurohama Shimpo</span> <b>${esc(headline)}</b></p>` : '')
      + `<h3>What people remember</h3>${recall ? `<ul class="recall">${recall}</ul>` : '<p>Nobody has anything to say about you. That may be the worst part.</p>'}`
      + '<p>Phase 2, The climb, is not built yet. When it is, it will start from these memories.</p>'
      + '<button type="button" id="again" class="main" data-ui="again">Play again</button>');
    drawMap();
    $('sheet-title').focus({ preventScroll: true });
    scrollTo(0, 0);
  }

  // ---------- doing things ----------
  function announce() {
    const r = s.result !== toldResult ? freshResult() : null, fresh = since(said).slice(-4);
    toldResult = s.result;
    const text = (r ? [`${resultHead(r)}.`, resultFacts(r)] : []).concat(fresh.map(l => l.text)).filter(Boolean).join(' ');
    said = s.log[s.log.length - 1];
    if (text) $('live').textContent = text;
    const tone = r && !r.certain ? (r.won ? 'good' : 'bad') : fresh.map(l => l.tone).filter(t => t === 'good' || t === 'bad').pop();
    if (tone && !s.over && !s.scene) play(tone);
  }

  // Bring the panel into view when it is off screen or under the pinned map.
  function reveal(focus = true) {
    const heading = $('panel-title');
    if (!heading || s.over || s.scene) return;
    $('panel').scrollTop = 0;
    if (focus) heading.focus({ preventScroll: true });
    const top = $('panel').getBoundingClientRect().top;
    const cover = getComputedStyle($('mapbox')).position === 'sticky' ? $('mapbox').offsetHeight : 0;
    if (top < cover || top > innerHeight * 0.6) {
      scrollBy({ top: top - cover - 8, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
  }

  function select(next) {
    if (!s || s.over) return;
    sel = next; storyId = null; notice = ''; hideResult = !!next;
    if (!you().act) mark = s.log[s.log.length - 1];
    if (next && next.type === 'opening') learn(0);
    render();
    reveal();
  }

  function command(cmd) {
    const before = s.log[s.log.length - 1], result = s.result, error = Sim.cmd(s, 'you', cmd);
    if (error) {
      notice = error;
      $('live').textContent = error;
      render();
      return;
    }
    play('go');
    mark = before; notice = ''; storyId = null; settled = result; hideResult = false;
    if (cmd.type === 'do') learn(1);
    if (cmd.type !== 'favour') sel = null;
    paused = false; away = false; debt = 0;
    render();
    if (!you().act || s.scene) save();
    if (cmd.type === 'scene' || cmd.type === 'favour') announce();
    reveal();
  }

  function setPaused(value) {
    if (!s || s.over || !you().act) return;
    paused = value; away = false;
    $('live').textContent = paused ? 'Clock stopped.' : 'Clock running.';
    render();
  }

  const running = () => s && !s.over && !s.scene && you().act && !paused && !document.querySelector('dialog[open]');
  const sponsorsHeard = () => s.stories.filter(x => x.who === 'you')
    .reduce((n, x) => n + x.heard.filter(id => DATA.people[id]?.type === 'sponsor').length, 0);

  function tick() {
    const now = performance.now(), gap = now - last;
    last = now;
    if (!running()) { debt = 0; return; }
    debt = Math.min(debt + gap * RATES[speed] / 1000, RATES[speed] / 4);
    const heat = you().heat, heard = sponsorsHeard();
    let moved = false;
    try {
      while (debt >= 1 && running()) { debt--; moved = true; if (!Sim.step(s)) break; }
    } catch (e) {
      console.error(e);
      paused = true;
      notice = `Something in the game broke (${e.message}). Start the clock to try again, or reload to go back to your last save.`;
      $('live').textContent = notice;
      render();
      return;
    }
    if (you().heat >= heat + 5) play('police');
    else if (sponsorsHeard() > heard) play('word');
    const stopped = !running();
    const landed = stopped && s.result !== toldResult && !you().act;
    if (stopped) { save(); announce(); }
    if (landed) { sel = null; hideResult = false; }
    // A press in progress would lose its click if its button were redrawn under it.
    if (stopped || (moved && now - downAt > 400)) render();
    if (landed) reveal(false);
  }

  // ---------- events ----------
  const ui = {
    begin() {
      const bg = document.querySelector('[name=bg]:checked').value;
      enter(Sim.create(Math.floor(Math.random() * 2 ** 32), bg), true);
      announce();
    },
    continue() { const saved = usable(store.get(SAVE)); if (saved) restore(saved); else showStart(); },
    again() { showStart(); $('sheet-title').focus({ preventScroll: true }); scrollTo(0, 0); },
    back() { select(null); },
    note() { learn(note); render(); reveal(); },
    pause() { setPaused(!paused); },
    sound() { sound.setMuted(!sound.muted); drawHeader(); },
    help() { $('help').showModal(); $('help-title').focus(); },
    new() { $('confirm').showModal(); $('confirm-title').focus(); },
    close(button) { button.closest('dialog').close(); },
    leave() { $('confirm').close(); save(); ui.again(); },
  };

  document.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    const d = b.dataset;
    if (d.ui) ui[d.ui](b);
    else if (d.cmd) command(JSON.parse(d.cmd));
    else if (d.speed) { speed = Number(d.speed); drawHeader(); }
    else if (d.sel) { const [type, id] = d.sel.split(':'); play('choose'); select({ type, id }); }
    else if (d.story) {
      storyId = String(storyId) === d.story ? null : s.stories.find(x => String(x.id) === d.story).id;
      sel = null;
      learn(2);
      render();
      if (storyId !== null && $('mapbox').getBoundingClientRect().bottom < 120) $('mapbox').scrollIntoView({ block: 'start' });
    }
  });

  document.addEventListener('change', e => {
    if (e.target.name === 'choice' && sel) { sel.choice = Number(e.target.value); storyId = null; play('choose'); render(); }
  });

  document.addEventListener('keydown', e => {
    if (!s || s.over || document.querySelector('dialog[open]')) return;
    if (e.key === 'Escape' && sel) select(null);
    else if (e.key === ' ' && !e.repeat && !e.target.closest('button, a, input, summary, [role=button], [tabindex="0"]') && you().act) {
      e.preventDefault();
      setPaused(!paused);
    }
  });

  document.addEventListener('pointerdown', () => { downAt = performance.now(); }, true);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden || !s || s.over) return;
    if (running()) { paused = true; away = true; render(); }
    save();
  });

  $('scene').addEventListener('cancel', e => e.preventDefault());
  // Some browsers close a dialog on a second Escape whatever the cancel handler says.
  $('scene').addEventListener('close', () => { if (s && s.scene && !s.over) drawScene(); });

  // ---------- start ----------
  const map = GameMap.mount($('map'), { onDistrict(id) { play('choose'); select({ type: 'district', id }); } });
  function boot(kept) {
    showStart();
    if (usable(kept)) restore(kept);
    last = performance.now();
    setInterval(tick, 50);
  }
  const hot = window.claude?.hot;
  hot?.snapshot(() => s);
  if (hot?.ready) hot.ready(boot); else boot(hot?.data);
})();
