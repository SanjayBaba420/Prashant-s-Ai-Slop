const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const D = require('./data.js');
const G = require('./map.js');

const districts = Object.keys(D.districts);
const actors = at => Object.fromEntries(['you', 'kenji', 'ryo'].map(id => [id, { loc: at }]));
const placesOn = (day, at) => ({
  hq: 'civic', you: at, kenji: at, ryo: at,
  ...Object.fromEntries(Object.values(D.people).filter(p => p.week).map(p => [p.id, p.week[day]])),
});
const inside = (x, y, points) => points.reduce((hit, [ax, ay], i) => {
  const [bx, by] = points[(i + 1) % points.length];
  return ay > y !== by > y && x < ax + (bx - ax) * (y - ay) / (by - ay) ? !hit : hit;
}, false);

test('shared borders are the same line from both sides', () => {
  let shared = 0;
  const run = (id, a, b) => { // points of the outline from corner a to corner b
    const points = G.outline(id).map(String), i = points.indexOf(String(D.pts[a])), turned = [...points.slice(i), ...points.slice(0, i)];
    const j = turned.indexOf(String(D.pts[b]));
    return j ? turned.slice(0, j + 1) : null;
  };
  for (const id of districts) for (const [i, a] of [...D.districts[id].poly].entries()) {
    const poly = D.districts[id].poly, b = poly[(i + 1) % poly.length];
    const other = districts.find(o => o !== id && D.districts[o].poly.includes(a) && D.districts[o].poly.includes(b) && D.districts[id].near.includes(o));
    if (!other) continue;
    shared++;
    const mine = run(id, a, b);
    assert.ok(mine.length > 3, 'the border is drawn with extra points');
    assert.deepStrictEqual(run(other, b, a), mine.toReversed(), `${id} and ${other}`);
  }
  assert.strictEqual(shared, districts.reduce((n, id) => n + D.districts[id].near.length, 0));
});

test('tokens never overlap, on any day, with all three hopefuls in any one place', () => {
  const contact = id => D.people[id]?.type === 'contact', seen = id => !['contact', 'rival'].includes(D.people[id]?.type);
  for (let day = 0; day < 7; day++) for (const at of districts) {
    const places = placesOn(day, at), spots = G.layout(places), ids = Object.keys(places);
    for (const [i, a] of ids.entries()) {
      const p = spots[a], [hx, hy, , k = 1] = G.SPOTS[places[a]], points = G.outline(places[a]), r = contact(a) ? 9.5 : 16.5;
      assert.ok(inside(p.x, p.y, points), `${a} stands inside ${places[a]}`);
      if (seen(a)) assert.ok(inside(p.nx, p.ny, points.map(G.narrow)), `${a} stands inside ${places[a]} on a narrow map`);
      assert.ok(p.y - r > hy || p.x + r < hx - 36 * k, `${a} clears the landmark and name`);
      for (const b of ids.slice(i + 1)) {
        const q = spots[b], gap = r + (contact(b) ? 9.5 : 16.5);
        assert.ok(Math.hypot(p.x - q.x, p.y - q.y) >= gap, `${a} and ${b}, day ${day}, ${at}`);
        if (seen(a) && seen(b)) assert.ok(Math.hypot(p.nx - q.nx, p.ny - q.ny) >= 62, `${a} and ${b}, narrow`);
      }
    }
  }
});

test('everyone has a portrait and no two are alike', () => {
  const ids = [...Object.keys(D.people), 'you', 'hq'], all = ids.map(id => G.portrait(id, 40));
  assert.strictEqual(new Set(all).size, ids.length);
  for (const svg of all) {
    assert.match(svg, /^<svg class="portrait"[^>]*width="40"[^>]*aria-hidden="true"/);
    assert.doesNotMatch(svg, /undefined|NaN/);
  }
});

test('on a 375px screen names are at least 13px and tokens at least 20px', () => {
  const css = fs.readFileSync(`${__dirname}/map.css`, 'utf8'), unit = 375 / 984, get = re => +css.match(re)[1];
  assert.ok(get(/\.map-short \{[^}]*font-size: (\d+)px/) * unit >= 13);
  assert.ok(get(/--ny\)\) scale\((\d+)\)/) * 26.5 * unit >= 20);
  assert.ok(get(/--ny\)\) scale\((\d+)\)/) * get(/\.map \.map-open \.map-number \{ font-size: (\d+)px/) * unit >= 13);
});

test('text on the map has contrast of at least 4.5', () => {
  const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
  const light = c => c.map(v => v / 255).map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((n, v, i) => n + v * [0.2126, 0.7152, 0.0722][i], 0);
  const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  const { INK, PAPER, SEA, TINT, DARK } = G.colours, dim = +fs.readFileSync(`${__dirname}/map.css`, 'utf8').match(/\.map-dim \{[^}]*fill-opacity: ([.\d]+)/)[1];
  for (const gang of Object.keys(TINT)) {
    const land = rgb(TINT[gang]), dimmed = land.map((v, i) => v * (1 - dim) + rgb(SEA)[i] * dim);
    for (const [what, a, b] of [['name', rgb(INK), land], ['name, dimmed', rgb(INK), dimmed], ['kanji', rgb(DARK[gang]), land], ['seal', rgb(PAPER), rgb(DARK[gang])]])
      assert.ok(contrast(a, b) >= 4.5, `${gang} ${what} ${contrast(a, b).toFixed(2)}`);
  }
});

test('mount and update: labels, overlay, input, and no writes when nothing changed', () => {
  const nodes = {}, listen = {}, picked = [];
  let writes = 0;
  const el = {
    classList: { add() {} }, firstElementChild: { addEventListener: (type, fn) => { listen[type] = fn; } },
    set innerHTML(html) {
      assert.doesNotMatch(html, /undefined|NaN/);
      assert.strictEqual(html.match(/tabindex="0"/g).length, 12);
      for (const [, key] of html.matchAll(/data-k="([^"]+)"/g)) {
        const n = nodes[key] = { on: new Set(), attr: { 'data-k': key, 'data-id': key.split(':')[1] } };
        n.getAttribute = name => n.attr[name];
        n.setAttribute = (name, v) => { writes++; n.attr[name] = v; };
        n.classList = { toggle: (c, on) => { writes++; on ? n.on.add(c) : n.on.delete(c); } };
        n.style = { setProperty: () => { writes++; } };
        Object.defineProperty(n, 'textContent', { set(v) { writes++; n.text = v; } });
      }
    },
    querySelectorAll: () => Object.values(nodes),
  };
  global.Sim = { loc: (s, id) => placesOn(0, 'docks')[id], reach: () => ({ docks: 3, fish: 2 }) };
  const people = Object.fromEntries(Object.keys(D.people).map(id => [id, { taken: id === 'kuga' ? 'ryo' : null }]));
  const state = { actors: actors('docks'), people, openings: [{ at: 'docks', by: null }, { at: 'docks', by: null }, { at: 'docks', by: 'ryo' }] };
  const map = G.mount(el, { onDistrict: id => picked.push(id) });

  map.update(state, { selected: 'docks', preview: null, story: null });
  assert.strictEqual(nodes['d:docks'].attr['aria-label'], 'Docks, Shiranami-kai. Here: You, Kenji, Ryo, Morita Daigo. 2 openings');
  assert.strictEqual(nodes['on:docks'].text, '2');
  assert.ok(nodes['t:kuga'].on.has('is-taken') && nodes['d:docks'].on.has('is-selected'));
  writes = 0;
  map.update(state, { selected: 'docks', preview: null, story: null });
  assert.strictEqual(writes, 0);

  map.update(state, { selected: null, preview: { at: 'lantern', reach: { lantern: 2, station: 1 }, hears: [{ who: 'kido' }] }, story: null });
  assert.strictEqual(nodes['nn:lantern'].text, '2');
  assert.ok(nodes['n:lantern'].on.has('is-origin') && nodes['dim:docks'].on.has('is-on') && !nodes['dim:station'].on.has('is-on'));
  assert.ok(nodes['t:kido'].on.has('is-hearing') && !nodes['t:morita'].on.has('is-hearing'));
  map.update(state, { selected: null, preview: null, story: { at: 'docks', heard: ['morita'] } });
  assert.ok(nodes['t:morita'].on.has('is-hearing') && !nodes['t:kido'].on.has('is-hearing') && !nodes['n:lantern'].on.has('is-on'));
  map.update(state, { selected: null, preview: null, story: null });
  assert.ok(![...Object.values(nodes)].some(n => /^(n|dim|r):/.test(n.attr['data-k']) && n.on.has('is-on')));

  const event = (type, key, target = nodes['d:fish']) => listen[type]({ type, key, target: { closest: () => target }, preventDefault() {} });
  event('click'); event('keydown', 'Enter'); event('keydown', ' '); event('keydown', 'Tab'); event('click', '', null);
  assert.deepStrictEqual(picked, ['fish', 'fish', 'fish']);
});

test('map.css only styles the map and portraits', () => {
  const css = fs.readFileSync(`${__dirname}/map.css`, 'utf8').replace(/\/\*[^]*?\*\//g, '');
  for (const [, list] of css.matchAll(/([^{}]+)\{/g))
    for (const one of list.split(',').map(x => x.trim())) assert.match(one, /^(\.map|\.portrait|@)/);
});
