// Config: every tunable number for When the Mountain Calls lives here, so the
// other files read like rules, not arithmetic. One file, one job: constants.
export const MAP_W = 66;
export const MAP_H = 27;

// The pass is a 3x3 grid of regions; each region is one cell block of the map.
export const REGION_COLS = 3;
export const REGION_ROWS = 3;
export const REGION_W = Math.floor(MAP_W / REGION_COLS); // 22
export const REGION_H = Math.floor(MAP_H / REGION_ROWS); // 9

export const REGIONS = [
  { name: 'Trailhead', theme: 'meadow', blurb: 'Wildflowers. The climb begins.' },
  { name: 'Pinewood', theme: 'pines', blurb: 'Needles underfoot. Something watches.' },
  { name: 'Scree Slope', theme: 'scree', blurb: 'Loose stone. Every step talks.' },
  { name: 'Wind Gap', theme: 'wind', blurb: 'The wind takes your words.' },
  { name: 'Icefall', theme: 'ice', blurb: 'Blue ice. No crampons, no footing.' },
  { name: 'Old Shrine', theme: 'shrine', blurb: 'A bell that has not rung in years.' },
  { name: 'Cursed Hollow', theme: 'dark', blurb: 'Light dies two steps in.' },
  { name: 'Beast Den', theme: 'den', blurb: 'Bones, picked clean, in a ring.' },
  { name: 'The Summit', theme: 'summit', blurb: 'The sky, close enough to touch.' },
];

export const QUESTS = {
  relic: {
    name: 'Recover the Relic',
    goal: 'the Sunken Bell',
    verb: 'Recover',
    intro: 'The Sunken Bell lies somewhere in the pass. Bring it home.',
  },
  curse: {
    name: 'Break the Curse',
    goal: 'the three Sigils',
    verb: 'Break',
    intro: 'Three sigils bind the mountain. Shatter them all.',
  },
  beast: {
    name: 'Drive Out the Beast',
    goal: 'the White Maw',
    verb: 'Drive out',
    intro: 'The White Maw dens in the high pass. Drive it out or die trying.',
  },
};

// Gear: what it is, what danger it opens, and its one-line story.
export const GEAR = {
  rope: { name: 'Rope', glyph: '/', blurb: 'Crosses the chasm. Without it, the gap is a wall.' },
  crampons: { name: 'Crampons', glyph: 'x', blurb: 'Bites the ice. Without them you slide.' },
  torch: { name: 'Torch', glyph: '!', blurb: 'Burns the dark back. Wraiths fear its light.' },
  cloak: { name: 'Warm Cloak', glyph: 'C', blurb: 'Holds the blizzard off your skin.' },
  bell: { name: 'Sunken Bell', glyph: 'B', blurb: 'The relic. Heavy, cold, and finally found.' },
};

export const CONSUMABLES = {
  ration: { name: 'Ration', glyph: '%', blurb: 'Eat: +6 HP, -1 turn of hunger.' },
  bandage: { name: 'Bandage', glyph: '+', blurb: 'Bind a wound: +4 HP now.' },
  stone: { name: 'Throwing Stone', glyph: '*', blurb: 'Throw: noise pulls one enemy to the spot.' },
};

// Enemies: hp, damage, speed (moves per player turn, 1 = every turn), and how
// a thinking player beats them without trading blows.
export const ENEMIES = {
  wolf: {
    name: 'Grey Wolf', glyph: 'w', hp: 6, dmg: 2, speed: 1,
    tactic: 'Hunts in pairs and flanks. Fears torchlight; a choke point stops the flank.',
  },
  goat: {
    name: 'Ram Goat', glyph: 'g', hp: 8, dmg: 3, speed: 1,
    tactic: 'Charges in a straight line. Step aside and it stumbles past you.',
  },
  harpy: {
    name: 'Crag Harpy', glyph: 'h', hp: 5, dmg: 2, speed: 1,
    tactic: 'Screeches from two tiles away. Close the distance or throw a stone.',
  },
  wraith: {
    name: 'Stone Wraith', glyph: 'W', hp: 10, dmg: 3, speed: 1,
    tactic: 'Armoured stone. Only torchlight cracks it: your blade does 1 without a torch.',
  },
  maw: {
    name: 'The White Maw', glyph: 'M', hp: 22, dmg: 5, speed: 1,
    tactic: 'The beast itself. It charges; the narrows are your only friend.',
  },
};

export const PLAYER_MAX_HP = 20;
export const PLAYER_MAX_STAMINA = 10;
export const PLAYER_DMG = 3;

// Terrain glyphs on the map.
export const TILES = {
  wall: '#', floor: '.', grass: ',', tree: 'T', pine: 't', rock: '^',
  scree: ':', ice: '=', chasm: '~', dark: ' ', shrine: 'S', altar: 'A',
  rockfall: 'X', gap: '"', snow: '*', bones: 'b', water: 'o',
};

export const COLORS = {
  bg: '#0d0f14', panel: '#12151d', panelEdge: '#2a3040', text: '#d8d3c3',
  dim: '#8a8578', bright: '#f2ead8', gold: '#e8b64c', red: '#e05a4e',
  green: '#7fb069', blue: '#6aa9d8', cyan: '#5ec8c0', purple: '#b08fd8',
  orange: '#e08a3c', grey: '#6e6a60',
};

export const KEYS_HELP = [
  'Arrows / HJKL move   . wait   G get   U use item   T throw stone',
  'R rest (stamina+, patrol may come)   Q quest   ? help   N new seed',
];
