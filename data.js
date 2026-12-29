// The city and its people. Shared by the engine, the map and the screens.
const DATA = (() => {
  'use strict';

  // Map corners on a 1000 x 700 board. Districts that share two corners in a row are neighbours.
  const pts = {
    A: [40, 60], B: [250, 40], C: [430, 70], D: [640, 40], E: [860, 70], F: [970, 180],
    G: [30, 230], H: [190, 210], I: [350, 240], J: [500, 200], K: [660, 190], L: [800, 220],
    M: [60, 400], N: [210, 380], O: [330, 400], P: [470, 360], Q: [600, 370], R: [740, 360], S: [930, 350],
    T: [120, 540], U: [270, 560], V: [410, 520], W: [540, 540], X: [680, 500], Y: [850, 510],
  };

  const gangs = {
    shiranami: { name: 'Shiranami-kai', kanji: '波', about: 'Controls hiring on the waterfront. The dockers pay for it.' },
    hayase: { name: 'Hayase-gumi', kanji: '早', about: 'The oldest family. Gambling, festivals, manners.' },
    togane: { name: 'Togane-kai', kanji: '金', about: 'New money. Bars, property and loans.' },
  };

  const districts = {
    temple: { name: 'Temple Hill', poly: 'ABHNMG', gang: 'hayase' },
    oldtown: { name: 'Old Town', poly: 'BCIH', gang: 'hayase' },
    civic: { name: 'Civic Hill', poly: 'CDKJI', gang: null },
    heights: { name: 'The Heights', poly: 'DEFLK', gang: 'togane' },
    market: { name: 'Market', poly: 'HION', gang: 'hayase' },
    station: { name: 'Station Front', poly: 'IJPO', gang: null },
    lantern: { name: 'Lantern Row', poly: 'JKQP', gang: 'togane' },
    towers: { name: 'Bayside Towers', poly: 'KLRQ', gang: 'togane' },
    racecourse: { name: 'Racecourse', poly: 'LFSR', gang: 'hayase' },
    canal: { name: 'Canal Works', poly: 'MNOVUT', gang: 'shiranami' },
    fish: { name: 'Fish Market', poly: 'OPQWV', gang: 'shiranami' },
    docks: { name: 'Docks', poly: 'QRSYXW', gang: 'shiranami' },
  };

  const edges = {};
  for (const [id, d] of Object.entries(districts)) {
    d.id = id;
    d.near = [];
    const c = [...d.poly].map(k => pts[k]);
    d.centre = [0, 1].map(i => Math.round(c.reduce((sum, p) => sum + p[i], 0) / c.length));
    [...d.poly].forEach((k, i) => {
      const edge = [k, d.poly[(i + 1) % d.poly.length]].sort().join('');
      (edges[edge] ||= []).push(id);
    });
  }
  for (const pair of Object.values(edges)) {
    if (pair.length === 2) {
      districts[pair[0]].near.push(pair[1]);
      districts[pair[1]].near.push(pair[0]);
    }
  }

  // week: where they are Monday to Sunday. taste: how much each kind of story impresses a sponsor.
  const all = d => Array(7).fill(d);
  const people = {
    morita: { name: 'Morita Daigo', role: 'Dock boss, Shiranami-kai', type: 'sponsor', gang: 'shiranami',
      week: ['docks', 'docks', 'docks', 'docks', 'docks', 'lantern', 'lantern'],
      taste: { guts: 3, loyalty: 2, earner: 1, wits: 0 }, about: 'Lifted crates for twenty years. Trusts people who stand their ground.' },
    sakaki: { name: 'Sakaki Tokujiro', role: 'Elder, Hayase-gumi', type: 'sponsor', gang: 'hayase',
      week: ['oldtown', 'oldtown', 'oldtown', 'oldtown', 'oldtown', 'racecourse', 'temple'],
      taste: { guts: 1, loyalty: 3, earner: 0, wits: 1 }, about: 'Speaks softly and forgets nothing. Cares who you stood by.' },
    shindo: { name: 'Shindo Masaru', role: 'Money man, Togane-kai', type: 'sponsor', gang: 'togane',
      week: ['towers', 'towers', 'towers', 'towers', 'towers', 'heights', 'heights'],
      taste: { guts: 0, loyalty: 0, earner: 3, wits: 2 }, about: 'Wears a banker\'s suit. Wants people who turn one note into two.' },
    kuga: { name: 'Kuga Ren', role: 'Young captain, Hayase-gumi', type: 'sponsor', gang: 'hayase',
      week: ['market', 'market', 'racecourse', 'market', 'market', 'racecourse', 'racecourse'],
      taste: { guts: 2, loyalty: 0, earner: 1, wits: 3 }, about: 'Runs the card rooms. Bored by anyone he can predict.' },

    kenji: { name: 'Kenji', role: 'Another hopeful', type: 'rival', about: 'Arrived on the same train as you. Brave, kind and careless.' },
    ryo: { name: 'Ryo', role: 'Another hopeful', type: 'rival', about: 'Smiles at everyone. Keeps count of everything.' },

    kido: { name: 'Detective Kido', role: 'City police', type: 'police',
      week: ['station', 'station', 'lantern', 'lantern', 'docks', 'market', 'heights'], about: 'Patient. Writes everything in a small green notebook.' },

    suzu: { name: 'Suzu', role: 'Owner, Blue Lantern bar', type: 'contact', week: all('lantern'), about: 'If it happened in this city, somebody told her about it.' },
    hori: { name: 'Hori Chie', role: 'Reporter, Kurohama Shimpo', type: 'contact', week: all('station'), about: 'Decides what the city reads at breakfast.' },
    baba: { name: 'Officer Baba', role: 'Neighbourhood policeman', type: 'contact', week: all('civic'), about: 'Two years from his pension and in no hurry.' },
    enoki: { name: 'Dr Enoki', role: 'Clinic doctor', type: 'contact', week: all('canal'), about: 'Never asks how it happened.' },
    nobu: { name: 'Nobu', role: 'Taxi dispatcher', type: 'contact', week: all('station'), about: 'Knows every short cut and who took it last.' },
    tani: { name: 'Mrs Tani', role: 'Pawnbroker', type: 'contact', week: all('oldtown'), about: 'Fair prices, long memory.' },
    oda: { name: 'Coach Oda', role: 'Boxing gym', type: 'contact', week: all('market'), about: 'Has buried more students than he likes to say.' },
  };
  for (const [id, p] of Object.entries(people)) p.id = id;

  return {
    pts, gangs, districts, people,
    kinds: { guts: 'Guts', loyalty: 'Loyalty', earner: 'Earning', wits: 'Wits', rat: 'Informer' },
    skills: { guts: 'Guts', wits: 'Wits', charm: 'Charm' },
    backgrounds: {
      docker: { name: 'Docker\'s son', text: 'Strong back, no savings.', skills: { guts: 3, wits: 1, charm: 1 }, money: 35 },
      clerk: { name: 'Fired bank clerk', text: 'Good with figures, bad with bosses.', skills: { guts: 1, wits: 3, charm: 1 }, money: 60 },
      barman: { name: 'Bar host', text: 'People tell you things.', skills: { guts: 1, wits: 1, charm: 3 }, money: 45 },
    },
    NEED: 60,       // respect a sponsor needs before you can ask
    LAST_DAY: 183,  // 1 April to 30 September 1985
    RENT: 20,       // thousand yen, every 7 days
    MAX_OPENINGS: 6,
  };
})();
if (typeof module !== 'undefined') module.exports = DATA;
