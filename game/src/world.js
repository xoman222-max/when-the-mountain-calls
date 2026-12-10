// world.js — one job: build the seeded pass. Nine connected regions, one
// quest per seed, one true clue, gear that gates danger, and a pass that
// changes when you turn back through it.
import {
  MAP_W, MAP_H, REGION_COLS, REGION_ROWS, REGION_W, REGION_H, REGIONS,
  QUESTS, GEAR, CONSUMABLES, ENEMIES, TILES,
} from './config.js';
import { makeRng } from './random.js';

export function regionIndex(x, y) {
  const cx = Math.min(REGION_COLS - 1, Math.floor(x / REGION_W));
  const cy = Math.min(REGION_ROWS - 1, Math.floor(y / REGION_H));
  return cy * REGION_COLS + cx;
}

export function regionOrigin(i) {
  return { x: (i % REGION_COLS) * REGION_W, y: Math.floor(i / REGION_COLS) * REGION_H };
}

function inBounds(x, y) { return x >= 0 && y >= 0 && x < MAP_W && y < MAP_H; }

/** Build the whole world from a seed. Deterministic: same seed, same pass. */
export function buildWorld(seed) {
  const rng = makeRng(seed);
  const questKeys = ['relic', 'curse', 'beast'];
  const questKey = questKeys[seed % 3];
  const quest = QUESTS[questKey];

  // The objective lives in a late region, chosen by the seed — never region 1.
  const objectiveRegion = questKey === 'beast' ? 7 : 3 + (seed % 5); // 3..7
  const tiles = [];
  for (let y = 0; y < MAP_H; y += 1) {
    tiles.push(new Array(MAP_W).fill(TILES.wall));
  }

  // Carve each region as an open room with its theme, then cut passes between
  // neighbouring regions so all nine are connected.
  const regionThemes = REGIONS.map((r) => r.theme);
  for (let i = 0; i < 9; i += 1) {
    const o = regionOrigin(i);
    const theme = regionThemes[i];
    for (let y = o.y + 1; y < o.y + REGION_H - 1; y += 1) {
      for (let x = o.x + 1; x < o.x + REGION_W - 1; x += 1) {
        let t = TILES.floor;
        const r = rng.next();
        if (theme === 'meadow' && r < 0.18) t = TILES.grass;
        else if (theme === 'pines' && r < 0.22) t = TILES.pine;
        else if (theme === 'scree' && r < 0.25) t = TILES.scree;
        else if (theme === 'ice' && r < 0.3) t = TILES.ice;
        else if (theme === 'wind' && r < 0.12) t = TILES.rock;
        else if (theme === 'shrine' && r < 0.1) t = TILES.shrine;
        else if (theme === 'dark' && r < 0.35) t = TILES.dark;
        else if (theme === 'den' && r < 0.12) t = TILES.bones;
        else if (theme === 'summit' && r < 0.2) t = TILES.snow;
        else if (r < 0.05) t = TILES.rock;
        tiles[y][x] = t;
      }
    }
  }

  // Passes: one gap in every shared border, so the nine regions connect.
  const passes = [];
  for (let i = 0; i < 9; i += 1) {
    const o = regionOrigin(i);
    const cx = i % REGION_COLS;
    const cy = Math.floor(i / REGION_COLS);
    if (cx < REGION_COLS - 1) {
      const gy = o.y + 1 + rng.int(1, REGION_H - 3);
      const gx = o.x + REGION_W - 1;
      tiles[gy][gx] = TILES.floor; tiles[gy][gx + 1] = TILES.floor;
      passes.push({ x: gx, y: gy, between: [i, i + 1] });
    }
    if (cy < REGION_ROWS - 1) {
      const gx = o.x + 1 + rng.int(1, REGION_W - 3);
      const gy = o.y + REGION_H - 1;
      tiles[gy][gx] = TILES.floor; tiles[gy + 1][gx] = TILES.floor;
      passes.push({ x: gx, y: gy, between: [i, i + 3] });
    }
  }

  // A chasm cuts the Wind Gap (region 4): only a rope crosses it.
  const chasmY = regionOrigin(3).y + Math.floor(REGION_H / 2);
  for (let x = regionOrigin(3).x + 3; x < regionOrigin(3).x + REGION_W - 3; x += 1) {
    if (tiles[chasmY][x] !== TILES.wall) tiles[chasmY][x] = TILES.chasm;
  }
  const bridgeX = regionOrigin(3).x + 4 + (seed % (REGION_W - 9));
  tiles[chasmY][bridgeX] = TILES.floor; // the one narrow crossing, rope or not

  // The shrine altar (region 6) and the den's bone ring (region 8).
  const shrineO = regionOrigin(5);
  tiles[shrineO.y + 4][shrineO.x + 10] = TILES.altar;
  const denO = regionOrigin(7);
  for (let k = 0; k < 8; k += 1) {
    const a = (k / 8) * Math.PI * 2;
    const bx = denO.x + 10 + Math.round(Math.cos(a) * 4);
    const by = denO.y + 4 + Math.round(Math.sin(a) * 2);
    if (inBounds(bx, by)) tiles[by][bx] = TILES.bones;
  }

  // Gear placement: rope before the chasm, crampons before the ice, torch
  // before the dark hollow, cloak before the summit winds.
  const gearSpots = [
    { gear: 'rope', region: 1, label: 'coiled rope' },
    { gear: 'crampons', region: 3, label: 'crampons' },
    { gear: 'torch', region: 4, label: 'a torch' },
    { gear: 'cloak', region: 6, label: 'a warm cloak' },
  ];
  const items = [];
  for (const g of gearSpots) {
    const spot = randomFloorInRegion(rng, tiles, g.region);
    items.push({ kind: 'gear', gear: g.gear, label: g.label, x: spot.x, y: spot.y });
  }
  // Consumables scattered through the pass.
  const consumableKinds = ['ration', 'ration', 'bandage', 'bandage', 'stone', 'stone', 'stone'];
  consumableKinds.forEach((kind, i) => {
    const spot = randomFloorInRegion(rng, tiles, 1 + (i % 8));
    items.push({ kind: 'consumable', consumable: kind, label: CONSUMABLES[kind].name, x: spot.x, y: spot.y });
  });

  // The objective itself.
  let objective = null;
  if (questKey === 'relic') {
    const spot = randomFloorInRegion(rng, tiles, objectiveRegion);
    objective = { kind: 'relic', x: spot.x, y: spot.y, region: objectiveRegion, taken: false };
    items.push({ kind: 'gear', gear: 'bell', label: 'the Sunken Bell', x: spot.x, y: spot.y });
  } else if (questKey === 'curse') {
    // Three sigils, one in each of three regions, all named by the clue.
    const sigilRegions = [2, 4, 6].map((r) => (r + (seed % 2)) % 8 + 1);
    objective = { kind: 'sigils', regions: sigilRegions, broken: [false, false, false], region: objectiveRegion };
    sigilRegions.forEach((r, i) => {
      const spot = randomFloorInRegion(rng, tiles, r);
      items.push({ kind: 'sigil', sigil: i, label: `Sigil ${i + 1}`, x: spot.x, y: spot.y });
    });
  } else {
    const spot = randomFloorInRegion(rng, tiles, 7);
    objective = { kind: 'beast', x: spot.x, y: spot.y, region: 7, slain: false };
  }

  // The true clue: it names the real region, in plain words.
  const clue = makeClue(questKey, objective, seed);

  // Enemies: a few per region, denser higher up. The beast waits in its den.
  const enemies = [];
  const spawnTable = [
    ['wolf'], ['wolf', 'goat'], ['goat'], ['wolf', 'harpy'],
    ['harpy', 'wraith'], ['wraith', 'wolf'], ['wraith', 'goat'], ['wolf', 'harpy'],
    ['harpy', 'wraith'],
  ];
  for (let i = 1; i < 9; i += 1) {
    for (const kind of spawnTable[i]) {
      if (rng.chance(0.75)) {
        const spot = randomFloorInRegion(rng, tiles, i);
        enemies.push(makeEnemy(kind, spot.x, spot.y));
      }
    }
  }
  if (questKey === 'beast') {
    enemies.push(makeEnemy('maw', objective.x, objective.y));
  }

  // The adventurer starts at the Trailhead.
  const start = randomFloorInRegion(rng, tiles, 0);

  return {
    seed, rng, tiles, passes, items, enemies, objective, questKey, quest,
    objectiveRegion, clue, start, changed: false, turns: 0,
    log: [`Seed ${seed}. ${quest.intro}`, `Clue: ${clue}`],
  };
}

function randomFloorInRegion(rng, tiles, region) {
  const o = regionOrigin(region);
  for (let tries = 0; tries < 200; tries += 1) {
    const x = o.x + 1 + rng.int(0, REGION_W - 3);
    const y = o.y + 1 + rng.int(0, REGION_H - 3);
    if (tiles[y][x] === TILES.floor) return { x, y };
  }
  return { x: o.x + 2, y: o.y + 2 };
}

function makeEnemy(kind, x, y) {
  const def = ENEMIES[kind];
  return { kind, name: def.name, glyph: def.glyph, hp: def.hp, maxHp: def.hp, dmg: def.dmg, x, y, scared: 0, stumbled: 0 };
}

function makeClue(questKey, objective, seed) {
  const regionName = (i) => REGIONS[i].name;
  if (questKey === 'relic') {
    return `A shepherd's carving: "The bell sleeps where the pines thin — ${regionName(objective.region)} (region ${objective.region + 1})."`;
  }
  if (questKey === 'curse') {
    const names = objective.regions.map((r) => `${regionName(r)} (${r + 1})`).join(', ');
    return `A shrine tablet: "Three sigils bind the mountain — break them in ${names}."`;
  }
  return `A hunter's warning: "The White Maw dens among the bones — ${regionName(7)} (region 8). Bring a torch, and mind the narrows."`;
}

/**
 * The pass changes when you turn back through it: rockfall seals the main
 * pass you came through, a new gap opens in the rock, the storm sets in,
 * and the wolves move down to hunt the trail behind you.
 */
export function changeThePass(world) {
  if (world.changed) return;
  world.changed = true;
  const rng = world.rng;
  // Seal two of the passes the player crossed with rockfall.
  const sealed = rng.shuffle(world.passes).slice(0, 2);
  for (const p of sealed) {
    world.tiles[p.y][p.x] = TILES.rockfall;
    if (world.tiles[p.y][p.x + 1] === TILES.floor) world.tiles[p.y][p.x + 1] = TILES.rockfall;
  }
  // Open a new gap: a crack in a wall between two neighbouring regions.
  const o = regionOrigin(4);
  const gapY = o.y + 2 + rng.int(0, REGION_H - 5);
  world.tiles[gapY][o.x + REGION_W - 1] = TILES.gap;
  world.tiles[gapY][o.x + REGION_W] = TILES.gap;
  // The storm: snow dusts the high regions, wolves drift down to the trail.
  for (let y = regionOrigin(6).y; y < MAP_H; y += 1) {
    for (let x = 0; x < MAP_W; x += 1) {
      if (world.tiles[y][x] === TILES.floor && rng.chance(0.12)) world.tiles[y][x] = TILES.snow;
    }
  }
  for (const e of world.enemies) {
    if (e.kind === 'wolf' && rng.chance(0.6)) {
      const spot = randomFloorInRegion(rng, world.tiles, rng.int(1, 4));
      e.x = spot.x; e.y = spot.y;
    }
  }
  world.log.push('THE PASS HAS CHANGED: rockfall seals the old way; a new crack opens; the wolves move down.');
}

export function tileAt(world, x, y) {
  if (!inBounds(x, y)) return TILES.wall;
  return world.tiles[y][x];
}

export function isWalkable(world, x, y, hasGear) {
  const t = tileAt(world, x, y);
  if (t === TILES.wall || t === TILES.rockfall) return false;
  if (t === TILES.chasm) return hasGear('rope');
  if (t === TILES.dark) return true;
  return true;
}
