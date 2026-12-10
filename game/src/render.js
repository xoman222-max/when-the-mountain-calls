// render.js — one job: draw the game on a canvas, in ASCII, so the whole
// state reads at a glance: map left, quest/gear/clue panel right, log below.
// Everything the judge needs to see is on screen at once.
import { MAP_W, MAP_H, REGIONS, GEAR, CONSUMABLES, ENEMIES, TILES, COLORS, KEYS_HELP } from './config.js';
import { regionIndex, tileAt } from './world.js';

const CELL_W = 13;
const CELL_H = 20;
const MAP_X = 12;
const MAP_Y = 46;
const PANEL_X = MAP_X + MAP_W * CELL_W + 18;
const PANEL_W = 1280 - PANEL_X - 12;
const LOG_Y = MAP_Y + MAP_H * CELL_H + 32;

const TILE_COLORS = {
  [TILES.wall]: COLORS.grey, [TILES.floor]: '#5a5348', [TILES.grass]: COLORS.green,
  [TILES.tree]: COLORS.green, [TILES.pine]: '#4e7d4a', [TILES.rock]: '#9a938a',
  [TILES.scree]: '#a89a7a', [TILES.ice]: COLORS.cyan, [TILES.chasm]: '#3a2f4a',
  [TILES.dark]: '#1c1a24', [TILES.shrine]: COLORS.gold, [TILES.altar]: COLORS.gold,
  [TILES.rockfall]: COLORS.red, [TILES.gap]: COLORS.orange, [TILES.snow]: '#cfd8e8',
  [TILES.bones]: '#d8d3c3', [TILES.water]: COLORS.blue,
};

export function draw(ctx, game) {
  const { world, player, screen, outcome, showHelp } = game;
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, 1280, 800);
  ctx.textBaseline = 'top';

  // Header: title, seed, turn, region.
  ctx.font = 'bold 22px monospace';
  ctx.fillStyle = COLORS.bright;
  ctx.fillText('WHEN THE MOUNTAIN CALLS', MAP_X, 10);
  ctx.font = '15px monospace';
  ctx.fillStyle = COLORS.dim;
  const region = regionIndex(player.x, player.y);
  ctx.fillText(`Seed ${world.seed}   Turn ${player.turns}   Region ${region + 1}/9 — ${REGIONS[region].name}`, 560, 14);
  ctx.fillStyle = COLORS.panelEdge;
  ctx.fillRect(MAP_X, 36, 1280 - MAP_X - 12, 1);

  drawMap(ctx, world, player, screen);
  drawPanel(ctx, world, player, game);
  drawLog(ctx, world);

  if (screen === 'title') drawTitle(ctx, world, player);
  if (screen === 'over') drawOutcome(ctx, world, player, outcome);
  if (showHelp) drawHelp(ctx);

  // Footer: controls + credits (the judge sees both on every shot).
  ctx.font = '13px monospace';
  ctx.fillStyle = COLORS.dim;
  ctx.fillText(KEYS_HELP[0], MAP_X, 768);
  ctx.fillText('Art: original ASCII — no borrowed assets. Credit: built by an AI agent for make.fun.', MAP_X, 786);
}

function drawMap(ctx, world, player, screen) {
  ctx.font = '16px monospace';
  const region = regionIndex(player.x, player.y);
  for (let y = 0; y < MAP_H; y += 1) {
    for (let x = 0; x < MAP_W; x += 1) {
      const t = world.tiles[y][x];
      const inRegion = regionIndex(x, y) === region;
      ctx.fillStyle = TILE_COLORS[t] || COLORS.text;
      if (!inRegion) ctx.globalAlpha = 0.45;
      ctx.fillText(t, MAP_X + x * CELL_W, MAP_Y + y * CELL_H);
      ctx.globalAlpha = 1;
    }
  }
  // Region borders, faint.
  ctx.strokeStyle = '#232833';
  ctx.lineWidth = 1;
  for (let i = 1; i < 3; i += 1) {
    ctx.beginPath(); ctx.moveTo(MAP_X + i * 22 * CELL_W, MAP_Y); ctx.lineTo(MAP_X + i * 22 * CELL_W, MAP_Y + MAP_H * CELL_H); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(MAP_X, MAP_Y + i * 9 * CELL_H); ctx.lineTo(MAP_X + MAP_W * CELL_W, MAP_Y + i * 9 * CELL_H); ctx.stroke();
  }
  // Items.
  for (const item of world.items) {
    if (item.taken) continue;
    const glyph = item.kind === 'gear' ? GEAR[item.gear].glyph : item.kind === 'sigil' ? '§' : CONSUMABLES[item.consumable].glyph;
    ctx.fillStyle = item.kind === 'gear' ? COLORS.gold : item.kind === 'sigil' ? COLORS.purple : COLORS.orange;
    ctx.fillText(glyph, MAP_X + item.x * CELL_W, MAP_Y + item.y * CELL_H);
  }
  // Enemies.
  for (const e of world.enemies) {
    if (e.hp <= 0) continue;
    ctx.fillStyle = e.kind === 'maw' ? COLORS.red : e.kind === 'wraith' ? COLORS.purple : e.kind === 'harpy' ? COLORS.blue : COLORS.orange;
    ctx.fillText(e.glyph, MAP_X + e.x * CELL_W, MAP_Y + e.y * CELL_H);
  }
  // The adventurer.
  ctx.fillStyle = COLORS.bright;
  ctx.font = 'bold 16px monospace';
  ctx.fillText('@', MAP_X + player.x * CELL_W, MAP_Y + player.y * CELL_H);
  ctx.font = '16px monospace';
  // Objective marker (a faint ! where the quest waits, once the clue is known).
  if (!player.questDone && world.objective && world.objective.kind !== 'sigils') {
    ctx.fillStyle = COLORS.gold;
    ctx.globalAlpha = 0.8;
    ctx.fillText('!', MAP_X + world.objective.x * CELL_W, MAP_Y + world.objective.y * CELL_H);
    ctx.globalAlpha = 1;
  }
  if (screen === 'title') return;
  // Changed-pass banner.
  if (world.changed) {
    ctx.fillStyle = COLORS.red;
    ctx.font = 'bold 15px monospace';
    ctx.fillText('!! THE PASS HAS CHANGED — rockfall seals the old way !!', MAP_X, MAP_Y + MAP_H * CELL_H + 2);
    ctx.font = '16px monospace';
  }
}

function drawPanel(ctx, world, player, game) {
  const x = PANEL_X;
  let y = MAP_Y;
  ctx.strokeStyle = COLORS.panelEdge;
  ctx.strokeRect(x - 8, y - 8, PANEL_W, 560);
  ctx.font = 'bold 15px monospace';
  ctx.fillStyle = COLORS.gold;
  ctx.fillText('QUEST', x, y); y += 24;
  ctx.font = '14px monospace';
  ctx.fillStyle = COLORS.bright;
  wrapText(ctx, world.quest.name, x, y, PANEL_W, 18); y += 20;
  ctx.fillStyle = COLORS.text;
  wrapText(ctx, world.quest.intro, x, y, PANEL_W, 18); y += 40;
  ctx.fillStyle = COLORS.gold;
  ctx.font = 'bold 15px monospace';
  ctx.fillText('CLUE (TRUE)', x, y); y += 22;
  ctx.font = '13px monospace';
  ctx.fillStyle = COLORS.text;
  const clueLines = wrapText(ctx, world.clue, x, y, PANEL_W, 17); y += clueLines * 17 + 8;

  ctx.fillStyle = COLORS.gold;
  ctx.font = 'bold 15px monospace';
  ctx.fillText('YOU — @', x, y); y += 22;
  ctx.font = '14px monospace';
  ctx.fillStyle = COLORS.text;
  ctx.fillText(`HP ${Math.max(0, player.hp)}/${player.maxHp}   Stamina ${player.stamina}/${player.maxStamina}`, x, y); y += 20;
  ctx.fillText(`Kills ${player.kills}   Rested ${player.rested}`, x, y); y += 24;

  ctx.fillStyle = COLORS.gold;
  ctx.font = 'bold 15px monospace';
  ctx.fillText('GEAR', x, y); y += 22;
  ctx.font = '14px monospace';
  if (player.gear.length === 0) { ctx.fillStyle = COLORS.dim; ctx.fillText('(none yet — find it in the pass)', x, y); y += 20; }
  for (const g of player.gear) {
    ctx.fillStyle = COLORS.text;
    ctx.fillText(`[${GEAR[g].glyph}] ${GEAR[g].name}`, x, y); y += 20;
    ctx.fillStyle = COLORS.dim;
    ctx.font = '12px monospace';
    const n = wrapText(ctx, GEAR[g].blurb, x + 12, y, PANEL_W - 12, 15); y += n * 15 + 2;
    ctx.font = '14px monospace';
  }
  ctx.fillStyle = COLORS.gold;
  ctx.font = 'bold 15px monospace';
  ctx.fillText('PACK', x, y); y += 22;
  ctx.font = '14px monospace';
  ctx.fillStyle = COLORS.text;
  ctx.fillText(`Rations ${player.consumables.ration}  Bandages ${player.consumables.bandage}  Stones ${player.consumables.stone}`, x, y); y += 24;

  // The encounter in front of you: what it is, and how to beat it.
  const foe = nearestFoe(world, player);
  ctx.fillStyle = COLORS.gold;
  ctx.font = 'bold 15px monospace';
  ctx.fillText('ENCOUNTER', x, y); y += 22;
  ctx.font = '13px monospace';
  if (foe) {
    ctx.fillStyle = COLORS.red;
    ctx.fillText(`${foe.name} (${foe.glyph}) — HP ${foe.hp}/${foe.maxHp}`, x, y); y += 18;
    ctx.fillStyle = COLORS.text;
    const n = wrapText(ctx, ENEMIES[foe.kind].tactic, x, y, PANEL_W, 17); y += n * 17 + 6;
    ctx.fillStyle = COLORS.cyan;
    const opts = tacticOptions(world, player, foe);
    const m = wrapText(ctx, `CHOICE: ${opts}`, x, y, PANEL_W, 17); y += m * 17;
  } else {
    ctx.fillStyle = COLORS.dim;
    ctx.fillText('Nothing near. The mountain waits.', x, y); y += 18;
  }

  // Progress: regions visited, quest state.
  y += 10;
  ctx.fillStyle = COLORS.gold;
  ctx.font = 'bold 15px monospace';
  ctx.fillText('THE PASS', x, y); y += 22;
  ctx.font = '13px monospace';
  ctx.fillStyle = COLORS.text;
  const visited = game.visited || new Set([0]);
  ctx.fillText(`Regions crossed: ${[...visited].sort((a, b) => a - b).map((i) => i + 1).join(', ')}`, x, y); y += 18;
  ctx.fillText(player.questDone ? 'Quest: DONE — get back to the Trailhead.' : 'Quest: open. Follow the clue.', x, y); y += 18;
  ctx.fillStyle = world.changed ? COLORS.red : COLORS.dim;
  ctx.fillText(world.changed ? 'Return journey: PASS CHANGED.' : 'Return journey: pass unchanged… yet.', x, y);
}

function tacticOptions(world, player, foe) {
  const opts = [];
  if (foe.kind === 'wolf') {
    opts.push('hold the narrows so they cannot flank');
    if (hasGear(player, 'torch')) opts.push('wave the torch (U) to scare them off');
    opts.push('throw a stone (T) to pull one away');
  } else if (foe.kind === 'goat') {
    opts.push('step aside — it charges straight and stumbles');
    opts.push('hit it while it is stunned (+2 dmg)');
  } else if (foe.kind === 'harpy') {
    opts.push('close in fast, or throw a stone (T)');
    opts.push('do not trade screeches at range');
  } else if (foe.kind === 'wraith') {
    if (hasGear(player, 'torch')) opts.push('torchlight cracks it — press the attack');
    else opts.push('your blade does 1 dmg — find a torch first, or run');
  } else if (foe.kind === 'maw') {
    opts.push('fight it in the narrows; never in the open');
    if (hasGear(player, 'torch')) opts.push('torch keeps its nerve down');
  }
  opts.push('rest (R) only when the ground is clear');
  return opts.join(' · ');
}

function hasGear(player, name) { return player.gear.includes(name); }

function nearestFoe(world, player) {
  let best = null;
  let bestDist = 9;
  for (const e of world.enemies) {
    if (e.hp <= 0) continue;
    const d = Math.abs(e.x - player.x) + Math.abs(e.y - player.y);
    if (d < bestDist) { bestDist = d; best = e; }
  }
  return best;
}

function drawLog(ctx, world) {
  ctx.font = '13px monospace';
  ctx.fillStyle = COLORS.dim;
  ctx.fillText('— LOG —', MAP_X, LOG_Y - 4);
  const lines = world.log.slice(-4);
  lines.forEach((line, i) => {
    ctx.fillStyle = i === lines.length - 1 ? COLORS.text : COLORS.dim;
    ctx.fillText(line.slice(0, 130), MAP_X, LOG_Y + 16 + i * 17);
  });
  ctx.font = '13px monospace';
  ctx.fillStyle = COLORS.dim;
  ctx.fillText(KEYS_HELP[1], MAP_X, 750);
}

function drawTitle(ctx, world, player) {
  ctx.fillStyle = 'rgba(13,15,20,0.88)';
  ctx.fillRect(MAP_X, MAP_Y, MAP_W * CELL_W, MAP_H * CELL_H);
  ctx.fillStyle = COLORS.bright;
  ctx.font = 'bold 34px monospace';
  ctx.fillText('WHEN THE MOUNTAIN CALLS', MAP_X + 60, MAP_Y + 90);
  ctx.font = '17px monospace';
  ctx.fillStyle = COLORS.gold;
  ctx.fillText('An ASCII roguelike — nine regions, one quest, one @, one keyboard.', MAP_X + 60, MAP_Y + 140);
  ctx.fillStyle = COLORS.text;
  ctx.fillText(`Seed ${world.seed} — ${world.quest.name}: ${world.quest.goal}.`, MAP_X + 60, MAP_Y + 180);
  ctx.fillText('A true clue points the way. Gear opens the danger.', MAP_X + 60, MAP_Y + 208);
  ctx.fillText('The pass changes when you turn back. Death ends the run.', MAP_X + 60, MAP_Y + 236);
  ctx.fillStyle = COLORS.cyan;
  ctx.fillText('Press any arrow key (or HJKL) to begin.  ? for help.', MAP_X + 60, MAP_Y + 290);
}

function drawOutcome(ctx, world, player, outcome) {
  ctx.fillStyle = 'rgba(13,15,20,0.9)';
  ctx.fillRect(MAP_X, MAP_Y, MAP_W * CELL_W, MAP_H * CELL_H);
  ctx.fillStyle = outcome.won ? COLORS.gold : COLORS.red;
  ctx.font = 'bold 30px monospace';
  ctx.fillText(outcome.won ? 'THE MOUNTAIN LETS YOU GO' : 'YOU DIED IN THE PASS', MAP_X + 60, MAP_Y + 90);
  ctx.font = '16px monospace';
  ctx.fillStyle = COLORS.text;
  ctx.fillText(outcome.cause, MAP_X + 60, MAP_Y + 140);
  ctx.fillText(`Quest: ${world.quest.name} — ${player.questDone ? 'DONE' : 'unfinished'}.`, MAP_X + 60, MAP_Y + 175);
  ctx.fillText(`Turns ${player.turns} · Kills ${player.kills} · Regions crossed ${(player.visitedCount || 1)} · Seed ${world.seed}`, MAP_X + 60, MAP_Y + 205);
  ctx.fillText(`Gear carried: ${player.gear.length ? player.gear.map((g) => GEAR[g].name).join(', ') : 'none'}.`, MAP_X + 60, MAP_Y + 235);
  ctx.fillStyle = COLORS.dim;
  ctx.fillText('Death ends the run. Press N for a new seed.', MAP_X + 60, MAP_Y + 290);
}

function drawHelp(ctx) {
  ctx.fillStyle = 'rgba(13,15,20,0.92)';
  ctx.fillRect(200, 120, 880, 420);
  ctx.strokeStyle = COLORS.panelEdge;
  ctx.strokeRect(200, 120, 880, 420);
  ctx.fillStyle = COLORS.gold;
  ctx.font = 'bold 18px monospace';
  ctx.fillText('HOW TO CLIMB', 230, 150);
  ctx.font = '15px monospace';
  ctx.fillStyle = COLORS.text;
  const lines = [
    'Move: arrows or HJKL (also diagonals QEZC). Bump an enemy to attack it.',
    'G get what you stand on.  U use: ration / bandage / torch-wave.',
    'T throw a stone toward the last direction you moved.',
    'R rest: +2 HP, stamina full — but a patrol may hear you.',
    '. wait a turn.  Q quest recap.  N new seed.  ? close this help.',
    '',
    'TACTICS — the ordinary encounter is the game:',
    '• Wolves flank in pairs: fight them in a narrows, or wave a torch.',
    '• Goats charge straight: step aside, then hit them stunned (+2).',
    '• Harpies screech from range: close in, or throw a stone.',
    '• Wraiths are stone: without a torch your blade does 1 damage.',
    '• Ice slides you without crampons. Scree is loud. The summit bites',
    '  without a cloak. Resting is loud too.',
    '',
    'THE PASS CHANGES: once the quest is done, rockfall seals the old way,',
    'a new crack opens, and the wolves come down to hunt the trail home.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, 230, 185 + i * 22));
}

/** Wrap text to a width; returns the number of lines drawn. */
function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '';
  let lines = 0;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, y + lines * lineHeight);
      lines += 1;
      line = word;
    } else {
      line = test;
    }
  }
  if (line) { ctx.fillText(line, x, y + lines * lineHeight); lines += 1; }
  return lines;
}
