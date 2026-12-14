// data.js — every unit class, terrain rule, battlefield and boon in Embergrid.
// The engine reads these tables; nothing here knows about canvas or the DOM.

export const GRID_W = 11;
export const GRID_H = 8;
export const TILE = 68;

// Terrain: moveCost to enter, cover = hit-chance penalty for a defender standing
// there, blocks = impassable and breaks line of sight.
export const TERRAIN = {
  '.': { name: 'Ash plain', moveCost: 1, cover: 0, blocks: false, note: 'Open ground.' },
  f: { name: 'Cinder pines', moveCost: 2, cover: 25, blocks: false, note: 'Cover: attackers −25% to hit. Slow to enter.' },
  r: { name: 'Ruined wall', moveCost: 99, cover: 0, blocks: true, note: 'Blocks movement and line of sight.' },
  h: { name: 'High ground', moveCost: 2, cover: 0, blocks: false, high: true, note: '+15% to hit, +1 damage, +1 range from here.' },
  w: { name: 'Tar marsh', moveCost: 3, cover: 0, blocks: false, note: 'Very slow to cross.' },
  e: { name: 'Ember vent', moveCost: 1, cover: 0, blocks: false, hazard: 3, note: 'Burns for 3 at the start of your activation.' },
  s: { name: 'Wayshrine', moveCost: 1, cover: 10, blocks: false, shrine: true, note: 'Heals 4 at the start of your activation. Light cover.' },
};

// range is [min, max] in Manhattan tiles. speed sets initiative order each round.
// ability.kind is interpreted by engine.js: stun / pierce / blast / heal /
// poison / summon — every class fights differently on purpose.
export const CLASSES = {
  vanguard: {
    side: 'hero', name: 'Vanguard', heroName: 'Bram', glyph: 'V', color: '#ffd166',
    hp: 38, move: 4, range: [1, 1], dmg: 10, armor: 3, speed: 6,
    blurb: 'Shield-wall of the company. Shrugs off blows, breaks lines.',
    ability: { name: 'Shield Slam', kind: 'stun', cd: 3, range: [1, 1], dmg: 5, text: '5 dmg and STUN: the foe loses its next activation.' },
  },
  ranger: {
    side: 'hero', name: 'Ranger', heroName: 'Sella', glyph: 'R', color: '#7bf1a8',
    hp: 24, move: 5, range: [2, 4], dmg: 9, armor: 1, speed: 9,
    blurb: 'Longbow from the pine line. Deadly from high ground, frail up close.',
    ability: { name: 'Piercing Shot', kind: 'pierce', cd: 3, range: [2, 5], dmg: 10, text: '10 dmg through armor, +20% to hit, ignores cover.' },
  },
  adept: {
    side: 'hero', name: 'Ember Adept', heroName: 'Ivo', glyph: 'A', color: '#ff9f6e',
    hp: 22, move: 4, range: [1, 3], dmg: 8, armor: 0, speed: 7,
    blurb: 'Bottled wildfire. His blasts punish anything standing shoulder to shoulder.',
    ability: { name: 'Cinder Blast', kind: 'blast', cd: 3, range: [1, 4], dmg: 8, text: '8 dmg to a 3×3 area. Friendly fire is real.' },
  },
  mender: {
    side: 'hero', name: 'Mender', heroName: 'Mira', glyph: 'M', color: '#8ecbff',
    hp: 26, move: 4, range: [1, 3], dmg: 6, armor: 1, speed: 8,
    blurb: 'Wayshrine keeper. Keeps the company standing, smites what gets close.',
    ability: { name: 'Mend', kind: 'heal', cd: 2, range: [0, 3], dmg: 12, text: 'Restore 12 HP to an ally (or herself).' },
  },
  husk: {
    side: 'foe', name: 'Ash Husk', glyph: 'H', color: '#e4572e',
    hp: 24, move: 4, range: [1, 1], dmg: 7, armor: 2, speed: 5,
    blurb: 'A cinder-filled shell that walks. Slow, stubborn, hits like a falling beam.',
    ability: { name: 'Cinder Maul', kind: 'stun', cd: 4, range: [1, 1], dmg: 6, text: 'Heavy blow that can stun.' },
  },
  spitter: {
    side: 'foe', name: 'Tar Spitter', glyph: 'S', color: '#b8e356',
    hp: 18, move: 4, range: [2, 4], dmg: 6, armor: 0, speed: 7,
    blurb: 'Lobs burning tar from the back line and poisons what it splashes.',
    ability: { name: 'Tar Glob', kind: 'poison', cd: 3, range: [2, 4], dmg: 4, text: 'Poisons: 3 dmg at the start of each activation, 2 rounds.' },
  },
  skitter: {
    side: 'foe', name: 'Skitter', glyph: 'K', color: '#f15bb5',
    hp: 16, move: 6, range: [1, 1], dmg: 7, armor: 0, speed: 11,
    blurb: 'All legs and teeth. Crosses the field in one activation to reach your back line.',
    ability: { name: 'Hamstring', kind: 'stun', cd: 4, range: [1, 1], dmg: 4, text: 'Bite that can stun.' },
  },
  acolyte: {
    side: 'foe', name: 'Gloam Acolyte', glyph: 'G', color: '#9b5de5',
    hp: 20, move: 4, range: [1, 3], dmg: 6, armor: 1, speed: 8,
    blurb: 'Mends the Ashen host and curses heroes from behind the wall.',
    ability: { name: 'Dark Mend', kind: 'heal', cd: 2, range: [0, 3], dmg: 10, text: 'Restores 10 HP to a wounded foe.' },
  },
  warden: {
    side: 'foe', name: 'The Ember Warden', glyph: 'W', color: '#ff3860', boss: true,
    hp: 52, move: 3, range: [1, 2], dmg: 11, armor: 3, speed: 6,
    blurb: 'Keeper of the last vent. Armored like a gate; calls skitters from the ash.',
    ability: { name: 'Call the Ash', kind: 'summon', cd: 4, range: [0, 0], dmg: 0, text: 'Summons a Skitter beside him.' },
  },
};

export const HERO_ORDER = ['vanguard', 'ranger', 'adept', 'mender'];

// Three hand-built battlefields. Rows are GRID_W wide, GRID_H tall; heroes enter
// from the west, the Ashen host holds the east. A map ends: clear every foe.
export const LEVELS = [
  {
    name: 'I · The Ashen Ford',
    objective: 'Clear the ford. Use the pines for cover; the shrine mends whoever holds it.',
    map: [
      '..f....f...',
      '.f..ww...h.',
      '....ww..f..',
      '.h..rr...s.',
      '....rr..f..',
      '..f....ee..',
      '.f...ww....',
      '..s..ww..f.',
    ],
    heroes: [[0, 2], [0, 4], [1, 3], [0, 6]],
    foes: [
      ['husk', 8, 3], ['husk', 9, 5], ['spitter', 10, 2],
      ['skitter', 8, 6], ['spitter', 10, 6],
    ],
  },
  {
    name: 'II · The Sunken Chapel',
    objective: 'Break the chapel guard. Their acolyte mends — kill the mender first.',
    map: [
      '.f..r...f..',
      '....r.h....',
      '..f.....ff.',
      '.h..rr..s..',
      '....rr.....',
      '..w...r.f..',
      '.ww......h.',
      '..s..r..f..',
    ],
    heroes: [[0, 2], [0, 5], [1, 3], [0, 7]],
    foes: [
      ['husk', 7, 3], ['husk', 8, 5], ['acolyte', 10, 4], ['spitter', 9, 1],
      ['skitter', 8, 7], ['skitter', 9, 6], ['spitter', 10, 7],
    ],
  },
  {
    name: 'III · The Ember Throne',
    objective: 'Slay the Ember Warden. He summons skitters — burn him down between calls.',
    map: [
      '..f...e.f..',
      '.h..rr...h.',
      '....rr..f..',
      '.f...ss..e.',
      '..e..ss....',
      '.f..rr..f..',
      '....rr...h.',
      '..f...e..f.',
    ],
    heroes: [[0, 2], [0, 5], [1, 4], [0, 7]],
    foes: [
      ['warden', 9, 3], ['husk', 7, 2], ['acolyte', 10, 6],
      ['spitter', 10, 1], ['skitter', 8, 7],
    ],
  },
];

// One boon after each cleared battlefield — the company grows between maps.
export const BOONS = [
  { id: 'plating', name: 'Riveted Plating', text: 'Every hero: +6 max HP and heal 6.' },
  { id: 'boots', name: 'Ashwalker Boots', text: 'Every hero: +1 movement.' },
  { id: 'edge', name: 'Whetstone Oath', text: 'Every hero: +2 damage.' },
  { id: 'focus', name: 'Shrine Focus', text: 'Abilities recharge 1 round faster (min 1).' },
  { id: 'ward', name: 'Cinder Ward', text: 'Every hero: +1 armor.' },
];
