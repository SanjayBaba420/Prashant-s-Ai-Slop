# Kurohama, phase 1: Outsider

A single-player browser strategy game. You arrive in the fictional port city of Kurohama on 1 April 1985 and want a yakuza family to take you in. This is phase 1 of 3 (Outsider, The climb, The boss). Phases 2 and 3 are not built.

## The idea

**Word gets around.** Everything you do becomes a story. The story starts in the district where it happened and travels one district a day along the roads, getting weaker as it goes. If it reaches a sponsor who likes that kind of story, they respect you more. If it reaches the police, your heat rises. So where and when you act matters as much as what you do, and the game shows you who will hear before you commit.

**Everyone remembers.** People you help, use or betray keep a memory of it. Phase 2 will read those memories.

- **Win:** reach 60 respect with one of four sponsors, ask them, pass their test, take the oath.
- **Lose:** nobody takes you in by 30 September; you miss three rents; or you are arrested twice. (The engine also has a 'taken' ending for when no sponsor is left. Two rivals can never cause it, so do not mention it to the player.)
- **Rivals:** Kenji and Ryo want the same places and use the same commands as you.
- **Length:** 15 to 25 minutes. The clock runs while you are busy and stops when you must decide.
- **Tone:** an 1980s crime film. Dry, human, short sentences. Crime stays abstract: no methods, no gore, no sexual content.

## Files and owners

Plain scripts, no build step, no dependencies, must run by opening `index.html` from disk. Loaded in this order:

| File | Global | Job |
|---|---|---|
| `data.js` | `DATA` | City, people, constants. Done. Read it first. |
| `content.js` | `CONTENT` | Openings, scenes, favours. Data only, plus small text functions. |
| `sim.js` | `Sim` | All rules. No DOM, no Date, no Math.random. |
| `map.js` | `GameMap` | SVG city map and portraits. |
| `ui.js`, `index.html`, `style.css` | none | Screens, clock, saving. |

Each file is `const NAME = (() => { ... return {...}; })();` and ends with `if (typeof module !== 'undefined') module.exports = NAME;` (not `ui.js`). To use another file from Node: `const D = typeof DATA !== 'undefined' ? DATA : require('./data.js');`

## State

Plain JSON. `JSON.parse(JSON.stringify(s))` must continue identically.

```js
s = {
  v: 1, rng: uint32, hour: 0,            // hour 0 = Monday 1 April 1985, 00:00. The game starts at hour 8.
  bg: 'docker',
  actors: { you: A, kenji: A, ryo: A },
  people: { morita: P, ... },            // every id in DATA.people
  openings: [{ id, t, at, until, by }],  // t: CONTENT.openings id. at: district. until: hour it vanishes. by: actor doing it, or null
  stories: [{ id, who, kind, L, dirt, at, day, age, text, heard: ['kido'] }],
  scene: null | { id, arg },             // while set, time cannot advance
  done: { kenji1: true },                // scenes already shown
  flags: { rat: true },
  missedRent: 0, arrests: 0, nextId: 1,
  log: [{ hour, text, tone }],           // tone: 'good' | 'bad' | 'plain'. Newest last. Keep 80.
  result: null | { title, label, won, certain, say, story, money, heat, hurt, held },  // how your last opening or scene went
  over: null | { win, reason, member, day, text },  // reason: 'oath' | 'season' | 'rent' | 'prison' | 'taken'
}
A = { id, loc, act, money, heat, skills: { guts, wits, charm }, xp: { guts, wits, charm },
      respect: { morita, sakaki, shindo, kuga }, hurtUntil }
act = null | { type, arriveAt, until, dest, opening, choice, person }  // hours. loc becomes dest at arriveAt
P = { loy: 0, mem: [{ day, text }], taken: null | actorId, next: 0 }   // loy -100..100 is feeling towards you; next: hour you may visit again
```

Money is in thousands of yen. All state numbers are integers.

## Rules (engine)

- `step` advances one hour, in this order: `hour++`; if `hour % 24 === 0`, daily work (every story ages by 1 and is heard, heat falls by 1 for everyone, rent every 7th day, sponsors forget 1 respect every 5th day, season end); actors arrive or finish in the order you, kenji, ryo; at 06:00 spawn openings; rival AI; scene triggers.
- **Travel:** 3 hours a hop on the shortest path, 2 for you if Nobu's `loy >= 40`.
- **Chance** of a choice: `base` undefined means certain. Otherwise `base + 7 * skill - (hurt ? 25 : 0)`, clamped 5 to 95.
- **Success** gives 1 xp in that skill. At `4 * level` xp the skill rises by 1 (max 6) and xp resets.
- **Stories:** strength in a district at distance `d` is `L - d`, reached once `age >= d`. A story is heard once per listener, when the listener is in a reached district with strength above 0. A new story is heard at once in its own district (age 0). It dies when `age > L + 2`.
- **Sponsors** gain `strength * taste[kind]`; `rat` costs them `strength * 4`. Clamped 0 to 100. Applies to whichever actor the story is about.
- **Police listeners** are `kido` (moves by his week) and `hq` (always at `civic`). Each adds `strength * dirt` heat, `kido` counting double. `rat` stories add none.
- **Commands** (all go through `cmd`, for you and rivals). An actor who is busy, or any command while a scene is open or the game is over, returns an error string.

| Command | Effect |
|---|---|
| `{type:'do', opening, choice}` | Travel, then spend `hours`. `cost` is paid up front. One actor per opening. Then roll and apply `win` or `lose`; the opening is removed |
| `{type:'visit', person}` | Travel to them. 5 hours, costs 4. Contact or rival: `loy +8`. Sponsor: `respect +3`. Then `next = hour + 72`. Not Kido |
| `{type:'gift', person}` | 2 hours, costs 15. Contact or rival `loy +16`, sponsor `respect +5`. Shares `next` with visit |
| `{type:'favour', person}` | Contacts only, instant, needs `loy >= cost`, subtracts it, applies `CONTENT.favours[person]` |
| `{type:'work'}` | Day labour where you are. 10 hours, +9 money |
| `{type:'rest'}` | 24 hours, an extra 3 heat gone, and any injury heals 2 days sooner |
| `{type:'ask', member}` | Needs `respect >= DATA.NEED` and nobody taken by them. Travel, 2 hours, then for you opens scene `test_<member>`; for a rival a 50% roll: taken, or respect falls to 35 |
| `{type:'scene', choice}` | You only. Resolves the open scene |

- **Effect object**, used by openings, scenes and favours. All keys optional:
  `{ cash, heat, hurt: days, xp: {skill: n}, loy: {person: n}, respect: {member: n}, mem: {person: 'text'}, flag: 'name', story: {kind, L, dirt, text}, say: 'log line', tone, oath: true, fail: member, held: days, target: 'freeze'|'yield' }`
  - `story.text` may contain `{n}`, replaced by "You", "Kenji" or "Ryo". The story starts where the actor is.
  - `loy`, `mem`, `flag` apply only when the actor is you.
  - `oath` ends the game with a win, sponsor = scene arg. `fail` sets respect with that member to 35. `held` keeps you locked up at `civic` for that many days (`act.type = 'held'`).
  - `yield` makes Kenji stop chasing the sponsor you stand highest with; `freeze` makes Ryo do the same.
- **Special favours** have `special` instead of an effect: `'boost'` gives your newest live story `L + 2`; `'bury'` sets `dirt` to 0 on your live story with the highest `dirt * L`, or removes a live `rat` story about you if there is one.
- **Openings:** each morning at 06:00 spawn 1 or 2 while fewer than `DATA.MAX_OPENINGS` are live, never two live with the same `t`. They last 3 to 6 days. Start the game with 4.
- **Rent:** if you cannot pay, `missedRent++` and the log says so; paying resets it to 0. Rivals pay no rent.
- **Heat:** `kido` scene when yours first reaches 50. At 100: `arrests++`, then the `arrest` scene, or game over ('prison') on the second. A rival at 100 is held 20 days and drops to 30.
- **Scene triggers** (once each, only when no scene is open): `kenji1` day 8, `letter` day 30, `ryo` day 40, `kenji2` day 62 (only if kenji1 was shown).
- **Rival AI:** picks the live opening and choice with the best `chance * predicted respect` for its target sponsor (Kenji starts on morita, Ryo on shindo; if taken, the next free one). Asks at `NEED`. Rests between jobs so it does not outpace a decent player.

## Sim API

```js
Sim.create(seed, bg)                 // -> state
Sim.cmd(s, who, command)             // -> null, or an error string fit to show the player
Sim.step(s)                          // -> false if a scene is open or the game is over, else true
Sim.loc(s, personId)                 // district they are in now ('hq' -> 'civic'; rivals -> actor loc)
Sim.dist(a, b)                       // hops
Sim.travel(s, who, to)               // hours
Sim.chance(s, who, choice)           // 5..95, or 100 when certain
Sim.predict(s, who, openingId, i)    // if the choice succeeds: { travel, hours, chance,
                                     //   hears: [{ who, days, gain, type: 'respect'|'heat' }],  // days from now, soonest first
                                     //   reach: { districtId: strength } }                        // empty if no story
Sim.reach(story)                     // { districtId: strength } reached so far
Sim.scene(s)                         // null or { id, person, title, text, choices: [{ label, hint, chance, ok, why }] }
Sim.why(s, who, command)             // null if cmd would be accepted, else the reason. Changes nothing
```

`predict` must match what really happens when the choice succeeds. That is the game's promise to the player, so it is tested.

## Content shapes

```js
CONTENT.openings.sailors = {
  title: 'Sailors who won\'t pay', at: ['lantern', 'fish'], person: 'suzu' /* or null */,
  text: 'Two or three sentences.',
  choices: [{ label: 'Throw them out', skill: 'guts', base: 45, hours: 6, cost: 0, win: Effect, lose: Effect }],
}
CONTENT.scenes.kenji1 = {
  title, person: 'kenji', text: (s, arg) => '...',
  choices: [{ label, hint: '...', skill, base, cost, need: s => null | 'reason you cannot', when: s => bool, win: Effect, lose: Effect }],
}  // base may be a function of s. when: false hides the choice. No base: certain, uses win.
CONTENT.favours.suzu = { cost: 15, label: 'Spread the word', text: '...', special: 'boost' }  // or effect: Effect
```

## Look

The sea is the page. Deep teal water runs from the map out to the edges of the screen, with land and paper panels on top. One palette, day or night, because the mood is the game's own.

- **Colours:** sea `#0e4a55`, ink `#14222a`, paper `#f4f5f0`, one accent vermilion `#c62a17` for the main action, your marker and heat. Land tints: Shiranami `#a9d3cf`, Hayase `#e6cf93`, Togane `#cdb6d6`, no gang `#e3e6df`. Each gang also has its kanji, so colour is never the only sign.
- **Type:** Dela Gothic One for the title, names and numbers that matter, because it looks like 1980s Japanese shop signs. Zen Kaku Gothic New for everything else. Both from Google Fonts with system fallbacks, so it works offline.
- **Dials:** ENERGY 2, RHYTHM 2, MOTION 1. Things move only to show travel or a story spreading. No loops.
- **Focal point:** the map. While you weigh a choice, the map shows how far its story will travel and who will hear it.
- **Rules:** contrast 4.5:1, everything works by keyboard with visible focus, 44px targets, nothing wider than a 360px screen, motion off under `prefers-reduced-motion`. No em dashes, emoji, pills, glows, or coloured side stripes.
