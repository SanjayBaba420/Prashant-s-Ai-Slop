// The city map and the portraits. Art is data: lists of [colour, path] or [colour, path, strokeWidth].
const GameMap = (() => {
  'use strict';
  const D = typeof DATA !== 'undefined' ? DATA : require('./data.js');

  const INK = '#14222a', PAPER = '#f4f5f0', SEA = '#0e4a55', RED = '#c62a17';
  const RUST = '#a5583c', WOOD = '#6b4a38', PINE = '#3f6b57', GRASS = '#7fa06e', SAND = '#c79a63', GOLD = '#d9a441';
  const STEEL = '#6f8288', SLATE = '#34495a', CREAM = '#efe3c8';
  const TINT = { shiranami: '#a9d3cf', hayase: '#e6cf93', togane: '#cdb6d6', none: '#e3e6df' };
  const DARK = { shiranami: '#1f5a5e', hayase: '#664409', togane: '#5a3a6b', none: '#43525a' };

  // ---- drawing helpers
  const box = (x, y, w, h) => `M${x} ${y}h${w}v${h}h${-w}z`;
  const oval = (x, y, r, ry = r) => `M${x - r} ${y}a${r} ${ry} 0 1 0 ${2 * r} 0a${r} ${ry} 0 1 0 ${-2 * r} 0z`;
  const grid = (x, y, cols, rows, dx, dy, w, h) =>
    Array.from({ length: cols * rows }, (_, i) => box(x + (i % cols) * dx, y + Math.floor(i / cols) * dy, w, h)).join('');
  const art = list => list.map(([colour, d, width]) => width
    ? `<path d="${d}" fill="none" stroke="${colour}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`
    : `<path d="${d}" fill="${colour}"/>`).join('');
  const random = seed => () => {
    seed = seed + 0x6d2b79f5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 2 ** 32;
  };
  const seedOf = text => [...text].reduce((n, c) => Math.imul(n, 31) + c.charCodeAt(0) | 0, 7);
  const round = n => Math.round(n * 10) / 10;

  const HORSE = (x, y) => `M${x} ${y - 8}q6 -2 10 0l4 -5l5 3l-1 2h-3l-3 5l4 3l-1 1l-6 -3h-4l-5 4l-1.500 -1l3 -5l-4 1z`;

  // ---- landmarks: base line at y 0, about 68 wide and 48 tall
  const LANDMARKS = {
    temple: [
      [PINE, 'M-27 -41l9 15h-4l7 13h-24l7-13h-4zM28 -36l8 13h-3l6 12h-22l6-12h-3z'], [WOOD, box(-28.5, -13, 3, 13) + box(26.5, -11, 3, 11)],
      [STEEL, 'M-11 0l3-7h16l3 7z'], [PAPER, 'M-9 -2h18M-8 -5h16', 1],
      [RUST, 'M-15 -35h5l1 35h-7zM10 -35h5l1 35h-7z' + box(-20, -29, 40, 4)], [INK, 'M-27 -45Q0 -38 27 -45L25 -39Q0 -33 -25 -39z'],
      [RUST, 'M-24 -39Q0 -33 24 -39L23 -36Q0 -30 -23 -36z'], [INK, box(-3, -36, 6, 9)], [INK, box(-17, -3, 9, 3) + box(8, -3, 9, 3)],
    ],
    oldtown: [
      [CREAM, box(-19, -37, 38, 12)], [WOOD, box(-28, -20, 56, 20)], [INK, grid(-15, -34, 6, 1, 5.4, 0, 3, 7)],
      [SLATE, 'M-29 -34Q-17 -37 -13 -47H13Q17 -37 29 -34z'], [SLATE, 'M-35 -18Q-28 -20 -25 -27H25Q28 -20 35 -18z'],
      [INK, 'M-14 -47H14', 2.5], [CREAM, grid(-25, -14, 4, 1, 4, 0, 2, 11) + grid(12, -14, 4, 1, 4, 0, 2, 11)],
      [INK, box(-8, -17, 16, 17)], [DARK.shiranami, 'M-9 -18h5.5v9h-5.5zM-3 -18h6v9h-6zM3.500 -18h5.500v9h-5.500z'],
      [PAPER, oval(0, -13.5, 2)],
    ],
    civic: [
      [STEEL, 'M-34 0l3-4h62l3 4z'], [CREAM, box(-30, -23, 60, 19)], [STEEL, box(-32, -26, 64, 3)], [CREAM, box(-7, -41, 14, 16)],
      [DARK.none, 'M-9 -40L0 -49L9 -40z'], [SLATE, grid(-27, -20, 3, 2, 5, 8, 3, 5) + grid(14, -20, 3, 2, 5, 8, 3, 5)],
      [PAPER, oval(0, -34, 4.5)], [INK, 'M0 -37V-34L2 -33', 1.2], [DARK.none, 'M-13 -23L0 -30L13 -23z'],
      [INK, box(-10, -20, 20, 16)], [PAPER, grid(-11, -21, 4, 1, 6.2, 0, 3, 17)],
    ],
    heights: [
      [GRASS, 'M-35 0Q-24 -17 0 -19Q24 -17 35 0z'], [PAPER, 'M-9 0L-6 -9L3 -14', 3],
      [PAPER, box(-20, -34, 27, 18)], [CREAM, box(2, -26, 22, 11)], [INK, box(-24, -38, 35, 4) + box(-1, -29, 28, 3)],
      [SLATE, box(-16, -30, 12, 9) + box(7, -23, 14, 8)], [PAPER, 'M-10 -30v9M14 -23v8', 1], [WOOD, box(0, -24, 4, 9)],
      [PINE, oval(-28, -20, 7, 9) + oval(29, -13, 6, 8)], [WOOD, box(-29, -13, 2, 8) + box(28, -7, 2, 6)],
      [SLATE, 'M17 -29V-46M12 -45H22M13.500 -41H20.500', 1.5],
    ],
    market: [
      [SLATE, 'M-34 -21Q-30 -47 0 -47Q30 -47 34 -21z'], [CREAM, 'M-28 -21Q-25 -42 0 -42Q25 -42 28 -21z'],
      [SLATE, 'M0 -45V-21M-14 -42V-21M14 -42V-21M-26 -31H26', 1.5], [INK, box(-31, -22, 62, 22)],
      [RUST, box(-15, -33, 30, 9)], [PAPER, 'M-10 -28.500h4M-2 -28.500h4M6 -28.500h4', 3],
      [PAPER, 'M-34 -22h68v6q-4.250 5 -8.500 0q-4.250 5 -8.500 0q-4.250 5 -8.500 0q-4.250 5 -8.500 0q-4.250 5 -8.500 0q-4.250 5 -8.500 0q-4.250 5 -8.500 0q-4.250 5 -8.500 0z'],
      [PINE, [-34, -17, 0, 17].map(x => `M${x} -22h8.500v6q-4.250 5 -8.500 0z`).join('')],
      [SAND, box(-30, -6, 26, 6) + box(4, -6, 26, 6)], [GOLD, oval(-26, -7, 3) + oval(-20, -7, 3) + oval(26, -7, 3)],
      [RUST, oval(-14, -7, 3) + oval(-8, -7, 3) + oval(8, -7, 3)], [GRASS, oval(14, -7, 3) + oval(20, -7, 3)],
    ],
    station: [
      [STEEL, box(-35, -13, 70, 13)], [INK, [-31, -14, 3, 20].map(x => `M${x} 0v-4a5.500 5.500 0 0 1 11 0v4z`).join('')],
      [INK, 'M-35 -42H35M-24 -42V-14M20 -42V-14', 1.3], [INK, 'M-12 -34l4-7l4 7', 1.3],
      [PAPER, 'M-35 -34H18Q29 -33 34 -15H-35z'], [DARK.shiranami, 'M-35 -22H31.500L34 -15H-35z'], [INK, 'M17 -31Q26 -30 29 -23H17z'],
      [INK, grid(-32, -31, 5, 1, 9.5, 0, 7, 6)], [GOLD, oval(29.5, -18.5, 1.6)], [DARK.none, box(-35, -15, 70, 2.5)],
    ],
    lantern: [
      [DARK.togane, box(-31, -33, 62, 33)], [INK, box(-34, -36, 68, 5)], [GOLD, box(-26, -14, 11, 14) + box(15, -20, 11, 9)],
      [INK, 'M-20.500 -14v14M20.500 -20v9', 1], [INK, box(-7, -16, 14, 16)], [INK, 'M-35 -46Q0 -36 35 -46', 1.5],
      [WOOD, box(-36, -48, 3, 48) + box(33, -48, 3, 48)],
      [RUST, oval(-19, -30, 7.5, 9) + oval(19, -30, 7.5, 9)], [CREAM, oval(0, -27, 8.5, 10.5)],
      [INK, box(-22, -41, 6, 3) + box(-22, -22, 6, 3) + box(16, -41, 6, 3) + box(16, -22, 6, 3) + box(-3.5, -40, 7, 3) + box(-3.5, -18, 7, 3)],
      [INK, 'M-26 -32q7 2 14 0M-26 -27q7 2 14 0M12 -32q7 2 14 0M12 -27q7 2 14 0M-8 -30q8 2 16 0M-8 -24q8 2 16 0', 0.9],
    ],
    towers: [
      [STEEL, box(-32, -33, 19, 33)], [DARK.togane, box(-10, -46, 20, 46)], [SLATE, 'M13 0V-28L32 -35V0z'],
      [CREAM, grid(-29, -29, 3, 6, 5, 5, 3, 2.5)], [GOLD, grid(-7, -41, 3, 8, 5.5, 5, 3, 2.5)], [PAPER, 'M17 -25l11-4M17 -20l11-3M17 -15l11-2M17 -10h11M17 -5h11', 1.6],
      [INK, 'M0 -46V-50M-24 -33V-37', 1.5], [INK, box(-3, -5, 6, 5)], [DARK.none, box(-35, -1.5, 70, 2)],
    ],
    racecourse: [
      [WOOD, 'M-20 -39V-24M-4 -39V-24M12 -39V-24', 2.5], [CREAM, 'M-26 -34H16L24 -22H-26z'], [DARK.hayase, 'M-30 -43H14L22 -37H-30z'],
      [STEEL, 'M-26 -30H18M-26 -26H20', 1.2], [RUST, 'M-29 -43v-6l8 3l-8 3z'],
      [SAND, oval(0, -12, 35, 13)], [GRASS, oval(0, -12, 24, 6.5)], [PAPER, oval(0, -12, 35, 13), 1.5], [PAPER, oval(0, -12, 24, 6.5), 1.5],
      [INK, HORSE(-16, 0)], [RUST, box(-13, -12, 4, 5) + oval(-9.5, -13, 1.8)],
      [INK, HORSE(7, 0)], [GOLD, box(10, -12, 4, 5) + oval(13.5, -13, 1.8)],
    ],
    canal: [
      [RUST, 'M-32 -46h7l1 26h-9z'], [PAPER, box(-32.5, -41, 8, 3)], [DARK.shiranami, 'M-35 0V-20L-24 -30V-20L-13 -30V-20L-2 -30V0z'],
      [TINT.hayase, grid(-32, -15, 3, 1, 11, 0, 6, 5)], [INK, box(-19, -8, 9, 8)],
      [PAPER, box(3, -22, 29, 22)], [DARK.none, box(1, -25, 33, 4)], [SLATE, box(7, -17, 5, 5) + box(24, -17, 5, 5) + box(14, -8, 8, 8)],
      [PAPER, box(11, -39, 14, 14)], [PINE, 'M16.500 -37h3v3.500h3.500v3h-3.500v3.500h-3v-3.500h-3.500v-3h3.500z'], [DARK.none, box(-35, -1.5, 70, 2)],
    ],
    fish: [
      [WOOD, box(-31, -26, 3, 26) + box(28, -26, 3, 26)], [INK, box(-28, -18, 56, 18)],
      [SLATE, 'M-33 -28H33L36 -17H-36z'], [PAPER, 'M-23.500 -28h9.500l-1 11h-10zM-4.700 -28h9.400l.600 11h-10.600zM14 -28h9.500l2 11h-10.500z'],
      [PAPER, box(-29, -7, 58, 7)], [STEEL, 'M-25 -8q5-4 10 0l3-2v4l-3-2q-5 4 -10 0zM-6 -8q5-4 10 0l3-2v4l-3-2q-5 4 -10 0zM13 -8q5-4 10 0l3-2v4l-3-2q-5 4 -10 0z'],
      [WOOD, 'M-12 -34V-28M10 -34V-28', 1.5], [DARK.shiranami, 'M-23 -39Q-6 -54 13 -41L25 -48Q21 -39 25 -30L13 -37Q-6 -25 -23 -39z'],
      [PAPER, oval(-14, -41, 2)], [TINT.shiranami, 'M-8 -45q4 6 0 12M0 -43q3 4 0 8', 1.3],
    ],
    docks: [
      [SLATE, 'M-22 0L-18 -34M-2 0L-6 -34M-21 -12H-3M-20 -22L-3.500 -12', 3], [SLATE, box(-34, -38, 66, 5)], [INK, box(-19, -44, 12, 7)],
      [SLATE, 'M-13 -44V-49L30 -37M-13 -49L-32 -38', 1.4], [INK, 'M20 -33V-28M16 -26L20 -29L24 -26', 1.2], [GOLD, box(13, -26, 14, 7)],
      [RUST, box(2, -8, 15, 8)], [DARK.shiranami, box(18, -8, 15, 8)], [CREAM, box(9, -16.5, 15, 8)],
      [INK, [5, 9, 13, 21, 25, 29].map(x => `M${x} -6.500v5`).join('') + 'M12 -15v5M16 -15v5M20 -15v5', 0.8], [INK, box(-26, -2, 28, 2)],
    ],
  };

  // Where each landmark stands (roads meet here), what fills the streets around it, and the landmark's scale.
  const SPOTS = {
    temple: [126, 222, 'pine', 1.5], oldtown: [306, 143, 'house'], civic: [528, 130, 'block'], heights: [778, 140, 'villa'],
    market: [271, 308, 'house'], station: [415, 302, 'block'], lantern: [560, 277, 'house'], towers: [711, 287, 'block'],
    racecourse: [866, 287, 'pine'], canal: [240, 470, 'shed'], fish: [472, 449, 'shed'], docks: [737, 437, 'shed'],
  };
  // Street filler as [light part, dark part], drawn in thin ink so it takes on the land tint.
  const FILLER = {
    pine: [[box(-1, -3, 2, 3), 'M0 -15l5 8h-2l4 5h-14l4-5h-2z']],
    house: [[box(-6, -6, 12, 6), 'M-8 -6l3-5h10l3 5z'], [box(-8, -7, 16, 7), 'M-10 -7l4-4h12l4 4z']],
    villa: [[box(-6, -6, 12, 6), 'M-8 -6L0 -12L8 -6z'], [box(-1, -3, 2, 3), 'M-6 -7a6 6 0 1 1 12 0a6 5 0 1 1 -12 0z']],
    block: [[box(-5, -13, 10, 13), grid(-3, -11, 2, 3, 4, 4, 2, 2)], [box(-7, -8, 14, 8), grid(-5, -6, 3, 1, 4, 0, 2, 3)]],
    shed: [[box(-9, -7, 18, 7), 'M-10 -7q10 -7 20 0z'], [box(-7, -5, 14, 5), box(-7, -5, 4, 5) + box(3, -5, 4, 5)]],
  };

  // ---- land. An edge is always computed from its first corner in the alphabet, so both sides agree.
  const owners = {};
  for (const d of Object.values(D.districts))
    [...d.poly].forEach((a, i) => (owners[[a, d.poly[(i + 1) % d.poly.length]].sort().join('')] ||= []).push(d));
  const edge = (a, b) => {
    if (a > b) return edge(b, a).reverse();
    const [p, q] = [D.pts[a], D.pts[b]], own = owners[a + b], next = random(seedOf(a + b));
    const length = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.round(length / 24);
    const wobble = own.length > 1 ? 5 : own[0].gang === 'shiranami' ? 5 : 15; // quays are straighter than cliffs
    return Array.from({ length: n + 1 }, (_, i) => {
      if (i === 0 || i === n) return i ? q : p;
      const t = (i + (next() - 0.5) * 0.6) / n, off = (next() - 0.5) * wobble / length;
      return [round(p[0] + (q[0] - p[0]) * t - (q[1] - p[1]) * off), round(p[1] + (q[1] - p[1]) * t + (q[0] - p[0]) * off)];
    });
  };
  const outline = id => {
    const poly = D.districts[id].poly;
    return [...poly].flatMap((a, i) => edge(a, poly[(i + 1) % poly.length]).slice(0, -1));
  };
  const line = points => 'M' + points.map(p => p.join(' ')).join('L');
  const shapes = Object.fromEntries(Object.keys(D.districts).map(id => [id, outline(id)]));
  const inside = (x, y, points) => points.reduce((hit, [ax, ay], i) => {
    const [bx, by] = points[(i + 1) % points.length];
    return ay > y !== by > y && x < ax + (bx - ax) * (y - ay) / (by - ay) ? !hit : hit;
  }, false);

  // Roads bend through the middle of the shared border.
  const roads = Object.entries(owners).filter(([, own]) => own.length > 1).map(([key, [a, b]]) => {
    const [p, q] = [SPOTS[a.id], SPOTS[b.id]], [m, n] = [...key].map(k => D.pts[k]);
    const c = [0, 1].map(i => Math.round((m[i] + n[i]) * 0.75 - (p[i] + q[i]) * 0.25));
    const at = t => [0, 1].map(i => (1 - t) ** 2 * p[i] + 2 * t * (1 - t) * c[i] + t * t * q[i]);
    return { id: `${a.id}-${b.id}`, a: a.id, b: b.id, d: `M${p[0]} ${p[1]}Q${c} ${q[0]} ${q[1]}`, dots: Array.from({ length: 25 }, (_, i) => at(i / 24)) };
  });

  const CANAL = 'M56 486C120 462 158 478 160 512S172 540 176 575';
  const filler = id => {
    const [hx, hy, kind, k = 1] = SPOTS[id], next = random(seedOf(id)), points = shapes[id], placed = [];
    const wild = kind === 'pine', shift = next() * 9;
    for (let y = 50; y < 570; y += wild ? 15 : 18) for (let x = 24 + (y % 4) * 5; x < 976; x += wild ? 17 : 22) {
      const px = Math.round(x + (next() - 0.5) * (wild ? 12 : 4)), py = Math.round(y + (next() - 0.5) * (wild ? 8 : 2));
      const clear = Math.sin(x / 31 + shift) + Math.cos(y / 24 + shift * 2) > (wild ? 0.1 : -0.35) // whole blocks with gaps between them
        && [[-14, 4], [14, 4], [-14, -17], [14, -17]].every(([dx, dy]) => inside(px + dx, py + dy, points))
        && !(Math.abs(px - hx) < 42 * k + 34 && py > hy - 54 * k - 18 && py < hy + 16)
        && !roads.some(r => r.dots.some(([rx, ry]) => Math.abs(rx - px) < 14 && ry - py > -20 && ry - py < 9))
        && !(id === 'canal' && px < 192 && py > 448);
      if (clear) placed.push([px, py]);
    }
    return placed.map(([x, y]) => {
      const [light, dark] = FILLER[kind][Math.floor(next() * FILLER[kind].length)];
      return `<g transform="translate(${x} ${y})"><path class="map-wall" d="${light}"/><path class="map-roof" d="${dark}"/></g>`;
    }).join('');
  };

  const SEASIDE = [ // piers and breakwater, drawn under the land
    'M692 498h20v52h-20zM742 498h20v64h-20zM792 498h20v50h-20zM446 520h12v38h-12zM488 524h12v36h-12z',
    'M902 420L958 452L944 540L934 538L944 458L896 432z',
  ];
  const BOATS = [
    [SLATE, 'M618 566h66l-7 15h-53z'], [RUST, 'M622 575h57l-3 6h-49z'], [PAPER, box(664, 552, 13, 14)], [INK, box(667, 555, 7, 3)], [GOLD, box(628, 558, 14, 8)], [CREAM, box(643, 558, 14, 8)],
    [PAPER, 'M390 566h26l-5 9h-17z'], [RUST, box(399, 558, 8, 8)], [INK, 'M411 566V552', 1.5],
    [PAPER, 'M30 516h24l-5 8h-15z'], [SLATE, box(38, 509, 7, 7)],
    [PAPER, 'M934 538V514h8v24z'], [RUST, box(934, 521, 8, 6) + 'M932 514l6-7l6 7z'], // lighthouse
  ];
  const WAVES = [[70, 575], [205, 590], [330, 588], [520, 583], [850, 575], [905, 590], [968, 330], [955, 90], [905, 45], [20, 330], [30, 25], [330, 32], [540, 30], [720, 32], [975, 480]]
    .map(([x, y]) => `M${x - 14} ${y}q7 -6 14 0t14 0`).join('');

  // ---- portraits, drawn on a 96 x 96 square
  const SKIN = ['#efc9a4', '#e3b48b', '#d3a077'], BLACK = '#22262b', GREY = '#8d9494', WHITE = '#e4e6e1';
  const SLIM = 'M5 96Q7 77 31 71L48 80L65 71Q89 77 91 96z', BROAD = 'M-2 96Q0 72 28 67L48 77L68 67Q96 72 98 96z';
  const LAPELS = 'M37 69L48 95L59 69L67 73L54 96H42L29 73z', SHIRT = 'M38 68L48 96L58 68z', TIE = 'M45 78h6l2 18h-10z';
  const round2 = r => oval(40, 45, r) + oval(56, 45, r), LENS = 'rgba(244,245,240,.25)';
  const spectacles = (d, colour = INK) => [[LENS, d], [colour, d + 'M46 45q2 -2 4 0', 2]];
  const MOUTH = { flat: 'M43 57h10', smile: 'M42 55.500q6 5 12 0', smirk: 'M43 57.500q7 1 11 -3', down: 'M43 58q5 -2.500 10 0' };
  const PEOPLE = {
    you: { bg: RED, w: 17, jaw: 12, chin: 64, brow: 2.4, mouth: 'flat', coat: [[SLATE, SLIM], [PAPER, 'M37 68L48 86L59 68L62 71Q50 98 34 71z'], [INK, 'M34 70Q38 88 42 96M62 70Q58 88 54 96', 2]],
      hair: [[BLACK, 'M29 45Q23 19 41 14Q50 6 60 13Q74 18 67 45L64 34L59 28L54 34L48 26L42 34L38 28L33 35z']] },
    morita: { w: 20, jaw: 19, chin: 67, skin: 2, brow: 4, mouth: 'down', coat: [[DARK.shiranami, BROAD], [PAPER, 'M27 66Q48 92 69 66L74 74Q66 86 60 96H49L48 88L46 96H35Q30 84 22 74z'], [STEEL, 'M31 84l9-3M65 84l-9-3', 1.5]],
      face: [['#b98a66', 'M29 50Q32 66 48 67Q64 66 67 50Q63 53 58 52Q48 50 38 52Q33 53 29 50z']], hair: [['#4b5154', 'M26 42L27 18Q48 9 69 18L70 42L66 29Q48 25 30 29z']] },
    sakaki: { w: 16, jaw: 10, chin: 65, brow: 3.2, browColour: WHITE, mouth: 'flat', coat: [[DARK.hayase, SLIM], [CREAM, 'M35 69L52 96H44L30 73z'], [PAPER, 'M61 69L42 96H50L66 73z'], [INK, 'M66 73L51 96', 1.5]],
      face: [['#b98a66', 'M36 51q2 3 1 6M60 51q-2 3 -1 6M42 32h12', 1.2]], hair: [[WHITE, 'M31 50Q24 34 35 21Q48 12 61 21Q72 34 65 50Q65 36 59 27Q48 21 37 27Q31 36 31 50z'], [WHITE, 'M41 61Q48 57 55 61Q53 73 48 77Q43 73 41 61z']] },
    shindo: { w: 16, jaw: 11, chin: 65, brow: 2, mouth: 'flat', coat: [['#3b3350', SLIM], [PAPER, SHIRT], [GOLD, TIE], ['#574b74', LAPELS]],
      hair: [[BLACK, 'M30 43Q24 13 48 11Q72 13 66 43Q65 29 59 23Q48 27 37 23Q31 29 30 43z'], ['#5b6470', 'M39 19Q46 14 55 16M43 22Q50 18 58 20', 1.3]], over: spectacles(box(33, 41, 13, 8) + box(50, 41, 13, 8)) },
    kuga: { w: 18, jaw: 15, chin: 67, brow: 3.8, mouth: 'smirk', back: [['#4a2f2a', 'M29 40H67L70 66L63 71H33L26 66z']], coat: [[PAPER, BROAD], [DARK.hayase, 'M32 70L48 96L64 70L57 65L48 84L39 65z'], [GOLD, 'M37 74l3 1M41 82l3 1M59 74l-3 1M55 82l-3 1', 2]],
      face: [['rgba(74,47,42,.28)', 'M30 50Q32 66 48 67Q64 66 66 50Q62 59 57 54H39Q34 59 30 50z'], ['#4a2f2a', 'M45 62.500h6l-3 4z']],
      hair: [['#4a2f2a', 'M29 46L27 29Q27 12 45 9Q66 5 70 22L67 46L64 33Q58 27 50 27Q41 27 35 23L32 33z'], ['#754b3e', 'M36 17Q47 10 60 14M40 22Q50 17 63 20', 1.4]] },
    kenji: { w: 18, jaw: 13, chin: 64, skin: 1, brow: 3, mouth: 'smile', coat: [['#5d7049', SLIM], [PAPER, 'M38 68L48 82L58 68L60 72Q48 92 36 72z'], [GOLD, 'M31 70Q40 86 46 96M65 70Q56 86 50 96', 4]],
      face: [[PAPER, 'M55 50l8 -3l1.500 4l-8 3z']], hair: [['#6a412a', 'M28 42L21 29L30 27L26 14L39 18L45 6L53 16L67 10L65 23L76 27L68 42L64 31Q48 27 32 31z']] },
    ryo: { w: 16, jaw: 10, chin: 64, brow: 1.8, mouth: 'smirk', coat: [[BLACK, SLIM], ['#a9b3b8', 'M37 64Q48 70 59 64L61 74L48 96L35 74z'], ['#7d898f', 'M37 71Q48 77 59 71', 1.5]],
      hair: [['#2b3550', 'M29 52Q21 13 45 12L48 15L51 12Q75 13 67 52L63 48Q65 29 48 19Q31 29 33 48z']] },
    kido: { bg: '#b7c6d0', w: 17, jaw: 13, chin: 65, skin: 1, brow: 3, mouth: 'flat', coat: [['#b49a6c', BROAD], [PAPER, SHIRT], [SLATE, TIE], ['#8c7449', 'M35 66L48 96H36L18 80L27 68zM61 66L48 96H60L78 80L69 68z']],
      face: [['#a87b58', 'M36 50q4 2 7 0M53 50q4 2 7 0', 1.2], [BLACK, 'M38 57Q42 51 48 53Q54 51 58 57Q53 58 48 56Q43 58 38 57z']],
      hair: [[BLACK, 'M29 42Q24 13 46 13Q72 9 67 42Q65 32 61 26Q46 30 38 23Q32 30 29 42z'], [GREY, 'M29 44Q27 33 31 27Q33 34 32 44zM67 44Q69 33 64 27Q63 34 64 44z']], noMouth: true },
    suzu: { w: 16, jaw: 10, chin: 63, brow: 1.6, mouth: 'smile', lips: '#a8324a', back: [['#3a2430', oval(28, 34, 13) + oval(68, 34, 13) + oval(26, 51, 11) + oval(70, 51, 11) + oval(39, 19, 13) + oval(57, 19, 13) + oval(33, 63, 8) + oval(63, 63, 8)]],
      coat: [['#2f5f8a', SLIM], [SKIN[0], 'M36 69L48 88L60 69L57 64H39z'], [PAPER, [[38, 74], [42, 79], [48, 81], [54, 79], [58, 74]].map(p => oval(...p, 1.8)).join('')]],
      hair: [['#3a2430', 'M31 41Q29 17 48 17Q67 17 65 41Q62 30 54 27Q44 35 31 41z']], over: [[GOLD, oval(31, 56, 2.6) + oval(65, 56, 2.6)]] },
    hori: { w: 16, jaw: 10, chin: 63, brow: 1.8, mouth: 'smile', back: [[BLACK, 'M25 61Q18 11 48 10Q78 11 71 61L60 63V40H36V63z']], coat: [['#c98f2b', BROAD], [PAPER, SHIRT], [INK, 'M34 70L44 96M62 70L52 96', 2.5]],
      hair: [[BLACK, 'M30 39Q29 17 48 17Q67 17 66 39Q48 32 30 39z']], over: spectacles(round2(7), '#8a2f3f') },
    baba: { w: 19, jaw: 16, chin: 65, skin: 1, brow: 2.6, browColour: GREY, mouth: 'smile', coat: [['#2c3f63', BROAD], [PAPER, SHIRT], [INK, TIE], ['#40578a', LAPELS]],
      face: [[GREY, 'M37 55Q42 50 48 52Q54 50 59 55Q53 57 48 55Q43 57 37 55z']], hair: [[GREY, 'M28 44V30h4v12zM68 44V30h-4v12z'], ['#2c3f63', 'M23 24Q22 9 48 8Q74 9 73 24L67 31H29z'], [INK, 'M28 27h40v5h-40z'], [INK, 'M29 32Q48 27 67 32Q61 39 48 38Q35 39 29 32z'], [GOLD, oval(48, 20, 4)]] },
    enoki: { w: 17, jaw: 12, chin: 66, brow: 2.4, browColour: GREY, mouth: 'flat', coat: [[PAPER, SLIM], ['#7fa9a5', SHIRT], [STEEL, 'M37 69L46 96M59 69L50 96', 1.5], [INK, 'M34 71Q34 90 41 92M62 71Q63 84 60 88', 2], [STEEL, oval(60, 90, 3.5)]],
      hair: [[GREY, 'M31 50Q20 47 23 35Q25 26 33 25Q31 34 33 42zM65 50Q76 47 73 35Q71 26 63 25Q65 34 63 42z']], over: spectacles(round2(7.5)) },
    nobu: { w: 18, jaw: 13, chin: 65, skin: 2, brow: 2.8, mouth: 'smile', coat: [['#8a5a34', SLIM], [CREAM, 'M36 68L48 88L60 68L66 72L54 88L48 96L42 88L30 72z']],
      face: [['#b07f5a', 'M31 52Q35 64 48 65Q61 64 65 52Q61 60 48 60Q35 60 31 52z']], hair: [[BLACK, 'M28 48V28h5v14zM68 48V28h-5v14z'], [STEEL, 'M23 28Q20 13 44 11Q71 9 73 26Q74 31 66 31L30 32Q24 33 23 28z'], [SLATE, 'M24 29Q44 24 62 30Q42 38 27 35Q21 33 24 29z'], [SLATE, oval(47, 11, 2.5)]] },
    tani: { w: 16, jaw: 11, chin: 63, brow: 1.8, browColour: GREY, mouth: 'smile', back: [['#a7acab', oval(48, 12, 11) + 'M27 50Q20 15 48 15Q76 15 69 50z']], coat: [['#6d3f55', SLIM], [CREAM, 'M35 69L52 96H44L30 73z'], [PAPER, 'M61 69L42 96H50L66 73z'], ['#c98fa4', oval(20, 87, 3) + oval(76, 87, 3) + oval(72, 79, 2)]],
      face: [['#b98a66', 'M36 51q1 3 0 5M60 51q-1 3 0 5', 1.1]], hair: [['#a7acab', 'M30 44Q27 16 48 16Q69 16 66 44Q64 31 48 25Q32 31 30 44z'], ['#858c8b', 'M39 19Q48 23 57 19', 1.5], [RUST, 'M36 7L60 14', 2.5]], over: spectacles('M34 45h12q0 7 -6 7t-6 -7zM50 45h12q0 7 -6 7t-6 -7z', WOOD) },
    oda: { w: 19, jaw: 16, chin: 66, skin: 2, brow: 3.6, browColour: GREY, noMouth: true, coat: [['#39506b', BROAD], [PAPER, 'M12 78L18 96M84 78L78 96', 3], [CREAM, 'M29 66Q48 82 67 66L74 73Q66 84 66 96H56Q55 86 48 84Q41 86 40 96H30Q30 84 22 73z']],
      face: [[GREY, 'M29 47Q30 68 48 70Q66 68 67 47Q64 54 57 53Q48 50 39 53Q32 54 29 47z'], [BLACK, 'M43 59h10', 2]], hair: [['#e0b48c', 'M37 27Q43 21 50 22', 2.5]] },
  };
  const STAR = 'M48 16L56 38L79 39L61 53L67 75L48 62L29 75L35 53L17 39L40 38z';

  const bust = id => {
    if (id === 'hq') return art([['#2c3f63', box(0, 0, 96, 96)], [GOLD, STAR]]);
    const p = PEOPLE[id], who = D.people[id] || {}, skin = SKIN[p.skin || 0], { w, jaw, chin } = p;
    const [l, r] = [48 - w, 48 + w];
    const bg = p.bg || TINT[who.gang] || (who.type === 'rival' ? '#bcc6c4' : CREAM);
    const half = `Q${r} 18 ${r} 36V46C${r} 56 ${48 + jaw} ${chin} 48 ${chin}`;
    return art([
      [bg, box(0, 0, 96, 96)], ...(p.back || []), [skin, 'M39 54h18v18l-9 11l-9-11z'], ['rgba(20,34,42,.18)', `M39 58h18v6q-9 8 -18 0z`], ...p.coat,
      [skin, oval(l, 45, 4, 5) + oval(r, 45, 4, 5)],
      [skin, `M48 18${half}C${48 - jaw} ${chin} ${l} 56 ${l} 46V36Q${l} 18 48 18z`], ['rgba(20,34,42,.1)', `M54 18${half}Q58 56 57 40Q57 26 54 18z`],
      ...(p.face || []),
      [INK, oval(40.5, 45, 2.1, 2.5) + oval(55.5, 45, 2.1, 2.5)], [p.browColour || BLACK, 'M36 39.500Q40 37 44 39M52 39Q56 37 60 39.500', p.brow],
      ['#a8744f', 'M48.500 46l1.500 5h-3', 1.3], ...(p.noMouth ? [] : [[p.lips || '#7a3b33', MOUTH[p.mouth], p.lips ? 2.8 : 2]]),
      ...p.hair, ...(p.over || []),
    ]);
  };
  const portrait = (id, size = 48) =>
    `<svg class="portrait" viewBox="0 0 96 96" width="${size}" height="${size}" aria-hidden="true" focusable="false">${bust(id)}</svg>`;

  // ---- tokens
  const type = id => id === 'you' ? 'you' : id === 'hq' ? 'police' : D.people[id].type;
  const byType = t => Object.keys(D.people).filter(id => type(id) === t);
  const CONTACTS = byType('contact');
  const TOKENS = ['you', ...byType('rival'), ...byType('sponsor'), ...byType('police'), 'hq'];
  const nameOf = id => id === 'you' ? 'You' : id === 'hq' ? 'Police headquarters' : D.people[id].name;

  // On a narrow screen the land is stretched taller about the middle of the picture, so that names and faces have room.
  const TALL = [1.04, 1.5], VIEW = [8, 14, 984, 592];
  const narrow = ([x, y]) => [500 + (x - 500) * TALL[0], 310 + (y - 310) * TALL[1]];

  // Up to `max` in one row, otherwise two rows. Offsets from the district's spot.
  const slots = (n, max, pitch, one, two) => {
    const top = n > max ? Math.ceil(n / 2) : n;
    return Array.from({ length: n }, (_, i) => {
      const low = i >= top, count = low ? n - top : top;
      return [((low ? i - top : i) - (count - 1) / 2) * pitch, n > max ? two + low * pitch : one];
    });
  };
  // places: { personId: districtId } -> { personId: { x, y, nx, ny } }. nx, ny are for the narrow map,
  // which leaves out rivals and contacts, and where the first slot is kept free for the openings marker or the story strength (key '#districtId').
  const layout = places => {
    const out = {};
    for (const [d, [hx, hy]] of Object.entries(SPOTS)) {
      const here = TOKENS.filter(id => places[id] === d), wide = slots(here.length, 3, 33, 21, 18);
      const few = here.filter(id => type(id) !== 'rival'), tall = slots(few.length + 1, 2, 62, 13, 9), [nx, ny] = narrow([hx, hy]);
      out['#' + d] = { nx: nx + tall[0][0] - 3, ny: ny + tall[0][1] };
      here.forEach((id, i) => {
        const [dx, dy] = tall[few.indexOf(id) + 1]; // rivals are hidden there, at index 0
        out[id] = { x: hx + wide[i][0], y: hy + wide[i][1], nx: nx + dx, ny: ny + dy };
      });
      CONTACTS.filter(id => places[id] === d).forEach((id, i) => {
        const x = hx - 48, y = hy - 13 - (D.districts[d].gang ? -i : 1 - i) * 23;
        out[id] = { x, y, nx: x, ny: y };
      });
    }
    return out;
  };

  const token = id => {
    const kind = type(id), square = kind === 'police', small = kind === 'contact', r = small ? 8.5 : 12;
    const shape = (n, cls) => square ? `<rect class="${cls}" x="${-n}" y="${-n}" width="${2 * n}" height="${2 * n}" rx="3"/>` : `<circle class="${cls}" r="${n}"/>`;
    const frame = kind === 'sponsor' ? ` style="--frame:${DARK[D.people[id].gang]}"` : '';
    return `<g class="map-token map-at map-${kind}" data-k="t:${id}"><g${frame}>${small ? '' : shape(square ? 14 : 15, 'map-ear')}${shape(r, 'map-back')}`
      + `<g class="map-face" clip-path="url(#map-${square ? 'square' : 'circle'})" transform="scale(${round(r / 4.8) / 10}) translate(-48 -48)">${bust(id)}</g>${shape(r, 'map-frame')}`
      + (kind === 'sponsor' ? '<path class="map-slash" d="M-9 9L9 -9"/>' : '') + '</g></g>';
  };

  // ---- the map
  const BURST = 'M' + Array.from({ length: 24 }, (_, i) => {
    const r = i % 2 ? 15.5 : 19.5, a = i * Math.PI / 12;
    return `${round(r * Math.sin(a))} ${round(-r * Math.cos(a))}`;
  }).join('L') + 'z';
  const shortLines = d => { // the narrow map breaks names in two and puts the kanji on the shorter line
    const lines = d.name.split(' '), kanji = d.gang && D.gangs[d.gang].kanji;
    if (!kanji) return lines;
    const i = lines.at(-1).length < 7 ? lines.length - 1 : lines[0].length < 7 ? 0 : lines.push('') - 1;
    lines[i] += ` <tspan class="map-kanji" fill="${DARK[d.gang]}">${kanji}</tspan>`;
    return lines;
  };

  const drawing = () => {
    const all = Object.values(D.districts), land = Object.values(shapes).map(p => line(p) + 'z').join('');
    const each = fn => all.map(d => fn(d, ...SPOTS[d.id])).join('');
    const tint = d => TINT[d.gang || 'none'];
    return `<svg class="map-svg" viewBox="${VIEW.join(' ')}" style="--tall:matrix(${TALL[0]},0,0,${TALL[1]},${round(500 - 500 * TALL[0])},${round(310 - 310 * TALL[1])});--shape:${VIEW[2]}/${VIEW[3] * TALL[1]}" role="group" aria-label="Map of Kurohama">
<defs><clipPath id="map-circle"><circle cx="48" cy="48" r="48"/></clipPath><clipPath id="map-square"><rect width="96" height="96" rx="8"/></clipPath><clipPath id="map-land"><path d="${land}"/><path d="${land}" transform="translate(0 10)"/></clipPath></defs>
<g class="map-art" aria-hidden="true"><g class="map-ground">
<path class="map-shoal" d="${land}"/><path class="map-shallow" d="${land}"/><path class="map-wave" d="${WAVES}"/>
<path class="map-cliff" d="${SEASIDE.join('')}" transform="translate(0 6)"/><path class="map-pier" d="${SEASIDE.join('')}"/><g class="map-extra">${art(BOATS)}</g>
<path class="map-cliff" d="${land}" transform="translate(0 9)"/>
${each(d => `<path class="map-land" d="${line(shapes[d.id])}z" fill="${tint(d)}"/>`)}
<g clip-path="url(#map-land)"><path class="map-canal-wall" d="${CANAL}"/><path class="map-canal" d="${CANAL}"/></g>
<g class="map-extra">${each(d => filler(d.id))}</g>
${roads.map(r => `<path class="map-verge" d="${r.d}"/>`).join('')}${roads.map(r => `<path class="map-road" d="${r.d}"/>`).join('')}</g>
<g class="map-extra">${each((d, x, y, _, k = 1) => `<g transform="translate(${x} ${y}) scale(${k})">${art(LANDMARKS[d.id])}</g>`)}</g>
<g class="map-ground">${each(d => `<path class="map-dim" data-k="dim:${d.id}" d="${line(shapes[d.id])}z"/>`)}</g>
${roads.map(r => `<path class="map-trail" data-k="r:${r.id}" d="${r.d}"/>`).join('')}
${each((d, x, y, _, k = 1) => `<g class="map-name" data-k="name:${d.id}" stroke="${tint(d)}"><text class="map-extra" x="${x}" y="${y - 6 - 48 * k}">${d.name}</text>`
  + shortLines(d).map((t, i, all) => `<text class="map-short" x="${narrow([x, y])[0]}" y="${narrow([x, y])[1] - 30 - (all.length - 1 - i) * 36}">${t}</text>`).join('') + '</g>'
  + (d.gang ? `<g class="map-seal map-extra" transform="translate(${x - 14 - 34 * k} ${y - 36 * k})"><rect x="-9.500" y="-9.500" width="19" height="19" rx="2" fill="${DARK[d.gang]}"/><text y="5">${D.gangs[d.gang].kanji}</text></g>` : ''))}
${CONTACTS.map(token).join('')}${[...TOKENS].reverse().map(token).join('')}
${each((d, x, y, _, k = 1) => `<g class="map-at map-open" data-k="o:${d.id}" style="--x:${x + 15 + 34 * k}px;--y:${y - 28 * k}px"><path d="M-8 -12H8Q12 -12 12 -8V4Q12 8 8 8H1L-5 14V8H-8Q-12 8 -12 4V-8Q-12 -12 -8 -12z"/><text class="map-number" y="3.500" data-k="on:${d.id}"></text></g>`
  + `<g class="map-at map-strength" data-k="n:${d.id}" style="--x:${x}px;--y:${y - 26 * k}px"><path class="map-burst" d="${BURST}"/><circle r="16"/><text class="map-number" y="6.500" data-k="nn:${d.id}"></text></g>`)}
</g>
<g class="map-ground">${all.map(d => `<g class="map-district" data-k="d:${d.id}" data-id="${d.id}" role="button" tabindex="0" aria-label="${d.name}"><path class="map-line" d="${line(shapes[d.id])}z"/><path class="map-core" d="${line(shapes[d.id])}z"/></g>`).join('')}</g>
</svg>`;
  };

  const mount = (el, { onDistrict }) => {
    el.classList.add('map');
    el.innerHTML = drawing();
    const node = {}, last = {};
    for (const n of el.querySelectorAll('[data-k]')) node[n.getAttribute('data-k')] = n;
    const pick = e => {
      const g = e.target.closest('.map-district');
      if (!g || (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ')) return;
      e.preventDefault();
      if (!e.repeat) onDistrict(g.getAttribute('data-id'));
    };
    el.firstElementChild.addEventListener('click', pick);
    el.firstElementChild.addEventListener('keydown', pick);

    // Write to the page only when a value changed.
    const change = (key, what, value, write) => {
      const k = key + '|' + what;
      if (last[k] !== value) { last[k] = value; write(node[key], value); }
    };
    const toggle = (key, cls, on) => change(key, cls, !!on, (n, v) => n.classList.toggle(cls, v));
    const text = (key, value) => change(key, 'text', value, (n, v) => { n.textContent = v; });
    const css = (key, name, value) => change(key, name, value, (n, v) => n.style.setProperty(name, v));

    return {
      update(state, { selected = null, preview = null, story = null } = {}) {
        const places = {}, spoken = {};
        for (const id of [...TOKENS, ...CONTACTS]) {
          const at = places[id] = state.actors[id] ? state.actors[id].loc : Sim.loc(state, id);
          const taken = state.people[id] && state.people[id].taken;
          (spoken[at] ||= []).push(nameOf(id) + (taken ? ' (has taken someone in)' : ''));
          if (type(id) === 'sponsor') toggle('t:' + id, 'is-taken', taken);
        }
        const spots = layout(places);
        for (const id of [...TOKENS, ...CONTACTS])
          for (const axis of ['x', 'y', 'nx', 'ny']) css('t:' + id, '--' + axis, spots[id][axis] + 'px');

        const reach = preview ? preview.reach : story ? Sim.reach(story) : {}, origin = preview ? preview.at : story && story.at;
        const spreading = Object.keys(reach).length > 0;
        const hears = preview ? preview.hears.map(h => h.who) : story ? story.heard : [];
        for (const id of TOKENS) toggle('t:' + id, 'is-hearing', hears.includes(id));
        for (const r of roads) toggle('r:' + r.id, 'is-on', reach[r.a] && reach[r.b] && reach[r.a] !== reach[r.b]);

        for (const d of Object.values(D.districts)) {
          const strength = reach[d.id] || 0, open = state.openings.filter(o => o.at === d.id && !o.by).length;
          for (const key of ['o:', 'n:']) for (const axis of ['nx', 'ny']) css(key + d.id, '--' + axis, spots['#' + d.id][axis] + 'px');
          toggle('o:' + d.id, 'is-on', open && !spreading);
          if (open) text('on:' + d.id, String(open));
          for (const key of ['dim:', 'name:']) toggle(key + d.id, 'is-on', spreading && !strength);
          toggle('n:' + d.id, 'is-on', strength > 0);
          toggle('n:' + d.id, 'is-origin', d.id === origin);
          if (strength) {
            text('nn:' + d.id, String(strength));
            css('n:' + d.id, '--k', String(round(0.75 + 0.1 * Math.min(strength, 6))));
          }
          toggle('d:' + d.id, 'is-selected', d.id === selected);
          change('d:' + d.id, 'aria-label', [
            `${d.name}, ${d.gang ? D.gangs[d.gang].name : 'no gang'}`,
            spoken[d.id] ? 'Here: ' + spoken[d.id].join(', ') : 'Nobody you know is here',
            open ? `${open} opening${open > 1 ? 's' : ''}` : 'No openings',
            ...(strength ? [`Story strength ${strength}${d.id === origin ? ', starts here' : ''}`] : []),
          ].join('. '), (n, v) => n.setAttribute('aria-label', v));
        }
      },
    };
  };

  return { mount, portrait, outline, layout, narrow, SPOTS, colours: { INK, PAPER, SEA, TINT, DARK } };
})();
if (typeof module !== 'undefined') module.exports = GameMap;
