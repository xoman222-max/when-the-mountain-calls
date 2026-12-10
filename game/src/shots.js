// shots.js — one job: stage the four screenshots. Each one plays the real
// rules forward from a fresh world for a fixed, scripted sequence, so the
// frame is what a short game really looks like and the same seed always
// gives the same frame. No state is faked: the shots move, fight, pick up
// and die through the same functions the keyboard calls. Walks re-plan a
// few steps at a time from the player's real tile, so wandering enemies
// cannot knock a long walk off its route.
import { buildWorld, regionOrigin, isWalkable, tileAt } from './world.js';
import { newPlayer, playerTurn, enemiesTurn, checkEnd, hasGear } from './actors.js';
import { TILES } from './config.js';

/** Drive the game with a list of actions, one turn each. */
function drive(game, actions) {
  for (const action of actions) {
    if (game.screen === 'over') break;
    const result = playerTurn(game.world, game.player, action);
    pushResultLog(game, result);
    if (result.died || game.player.hp <= 0) { endRun(game, 'You died in the pass. The mountain keeps you.'); break; }
    const events = enemiesTurn(game.world, game.player);
    for (const e of events) game.world.log.push(e);
    // Autopilot first aid: eat when hurt, so a long scripted walk survives
    // the odd bite. Real rules, real consumables, real turns.
    if (game.player.hp <= 7 && game.player.consumables.ration > 0) {
      const r = playerTurn(game.world, game.player, { type: 'use', what: 'ration' });
      if (r.used) game.world.log.push(r.used);
      enemiesTurn(game.world, game.player);
    } else if (game.player.hp <= 4 && game.player.consumables.bandage > 0) {
      const r = playerTurn(game.world, game.player, { type: 'use', what: 'bandage' });
      if (r.used) game.world.log.push(r.used);
      enemiesTurn(game.world, game.player);
    }
    // Autopilot rest: stamina spent, ground clear — catch your breath
    // before the next leg, or exhaustion eats the run alive.
    const near = game.world.enemies.some((e) => e.hp > 0 && Math.abs(e.x - game.player.x) + Math.abs(e.y - game.player.y) <= 4);
    if (game.player.stamina === 0 && !near) {
      const r = playerTurn(game.world, game.player, { type: 'rest' });
      if (r.note) game.world.log.push(r.note);
      enemiesTurn(game.world, game.player);
    }
    trackVisited(game);
    const end = checkEnd(game.world, game.player);
    if (end) { endRun(game, end.cause, end.won); break; }
  }
}

function pushResultLog(game, result) {
  if (result.fought) game.world.log.push(result.fought.text);
  if (result.picked) game.world.log.push(result.picked);
  if (result.used) game.world.log.push(result.used);
  if (result.note) game.world.log.push(result.note);
}

function trackVisited(game) {
  const r = Math.floor(game.player.y / 9) * 3 + Math.floor(game.player.x / 22);
  game.visited.add(r);
  game.player.visitedCount = game.visited.size;
}

function endRun(game, cause, won = false) {
  game.screen = 'over';
  game.outcome = { won, cause };
}

function move(dx, dy) { return { type: 'move', dx, dy }; }

/** Is (x, y) a tile the player may step on right now, per the real rules? */
function passable(game, x, y) {
  if (!isWalkable(game.world, x, y, (g) => hasGear(game.player, g))) return false;
  // Without crampons, ice slides you an extra tile the plan cannot see:
  // route around it instead.
  if (tileAt(game.world, x, y) === TILES.ice && !hasGear(game.player, 'crampons')) return false;
  return true;
}

/** Is a live enemy standing on, or right beside, (x, y)? */
function threatened(game, x, y) {
  return game.world.enemies.some((e) => e.hp > 0 && Math.abs(e.x - x) <= 1 && Math.abs(e.y - y) <= 1);
}

/**
 * Plan a short walk (at most `steps` moves) from the player's current tile
 * toward (tx, ty): breadth-first search over the real rules, so the route
 * goes through the passes instead of pushing at walls. Tiles beside live
 * enemies are avoided unless `ignoreThreat`; a tile an enemy stands on is
 * never stepped on. Returns [] when no route exists.
 */
function planSteps(game, tx, ty, steps, ignoreThreat = false) {
  const W = 66;
  const H = 27;
  const start = game.player.x + game.player.y * W;
  const goal = tx + ty * W;
  const prev = new Map([[start, -1]]);
  const queue = [start];
  const blocked = (x, y) => {
    if (!passable(game, x, y)) return true;
    if (game.world.enemies.some((e) => e.hp > 0 && e.x === x && e.y === y)) return true;
    if (!ignoreThreat && !(x === tx && y === ty) && threatened(game, x, y)) return true;
    return false;
  };
  while (queue.length > 0) {
    const cur = queue.shift();
    if (cur === goal) break;
    const cx = cur % W;
    const cy = Math.floor(cur / W);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const key = nx + ny * W;
      if (prev.has(key) || blocked(nx, ny)) continue;
      prev.set(key, cur);
      queue.push(key);
    }
  }
  if (!prev.has(goal)) return [];
  const path = [];
  let cur = goal;
  while (cur !== start) {
    path.push(cur);
    cur = prev.get(cur);
  }
  path.reverse();
  const actions = [];
  let px = game.player.x;
  let py = game.player.y;
  for (const cell of path.slice(0, steps)) {
    const nx = cell % W;
    const ny = Math.floor(cell / W);
    actions.push(move(Math.sign(nx - px), Math.sign(ny - py)));
    px = nx; py = ny;
  }
  return actions;
}

/** A walkable tile beside a foe, nearest to the player — never a wall. */
function adjacentTarget(game, foe) {
  const cands = [[1, 0], [-1, 0], [0, 1], [0, -1]]
    .map(([dx, dy]) => ({ x: foe.x + dx, y: foe.y + dy }))
    .filter((t) => passable(game, t.x, t.y)
      && !game.world.enemies.some((e) => e.hp > 0 && e.x === t.x && e.y === t.y));
  cands.sort((a, b) => (Math.abs(a.x - game.player.x) + Math.abs(a.y - game.player.y))
    - (Math.abs(b.x - game.player.x) + Math.abs(b.y - game.player.y)));
  return cands[0] || { x: foe.x, y: foe.y };
}

/** Walk to (tx, ty), re-planning every few steps from the real position. */
function walkToLive(game, tx, ty, maxTurns = 300) {
  let spent = 0;
  while ((game.player.x !== tx || game.player.y !== ty) && game.screen !== 'over' && spent < maxTurns) {
    const steps = planSteps(game, tx, ty, 6);
    if (steps.length === 0) {
      const forced = planSteps(game, tx, ty, 1, true);
      if (forced.length === 0) {
        // A live enemy blocks the only way through. Fight it — unless it
        // is a wraith and we have no torch, when a blade does 1 damage
        // and standing to fight is suicide: sidestep and let it drift.
        const foe = adjacentFoe(game);
        if (foe) {
          if (foe.kind === 'wraith' && !hasGear(game.player, 'torch')) {
            const dodge = dodgeStep(game);
            if (dodge) { drive(game, [dodge]); spent += 1; continue; }
          } else {
            drive(game, [move(Math.sign(foe.x - game.player.x), Math.sign(foe.y - game.player.y))]);
            spent += 1;
            continue;
          }
        }
        drive(game, [{ type: 'wait' }]);
        spent += 1;
        continue;
      }
      drive(game, forced);
      spent += 1;
      continue;
    }
    drive(game, steps);
    spent += steps.length;
  }
}

/** A live enemy orthogonally adjacent to the player, if any. */
function adjacentFoe(game) {
  return game.world.enemies.find((e) => e.hp > 0 && Math.abs(e.x - game.player.x) + Math.abs(e.y - game.player.y) === 1) || null;
}

/** One step to a passable tile no enemy threatens, or null. */
function dodgeStep(game) {
  for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
    const nx = game.player.x + dx;
    const ny = game.player.y + dy;
    if (passable(game, nx, ny) && !threatened(game, nx, ny)) return move(dx, dy);
  }
  return null;
}

/**
 * Set `game` to the named scene (start, play, return or end) and return the
 * screen to draw. Seed is fixed per scene so every run matches.
 */
export function stageShot(name, game) {
  // Seed % 3 picks the quest: 0 relic, 1 curse, 2 beast.
  const seed = name === 'play' ? 7 : name === 'return' ? 12 : name === 'end' ? 5 : 1;
  game.world = buildWorld(seed);
  game.player = newPlayer(game.world.start);
  game.visited = new Set([0]);
  game.player.visitedCount = 1;
  game.screen = 'play';
  game.outcome = null;
  game.showHelp = false;

  if (name === 'start') {
    // A few steps into the Trailhead, title screen over the map.
    drive(game, [move(1, 0), move(1, 0), move(0, 1), move(1, 0)]);
    game.screen = 'title';
    return game.screen;
  }

  if (name === 'play') {
    // Seed 7, curse quest. Gear up — rope, crampons, torch — then close
    // on the nearest wolf and fight it, torch in hand, in the open.
    for (const gear of ['rope', 'crampons', 'torch']) {
      const item = game.world.items.find((i) => i.gear === gear);
      if (!item) continue;
      walkToLive(game, item.x, item.y);
      drive(game, [{ type: 'get' }]);
      if (game.screen === 'over') return game.screen;
    }
    const wolf = game.world.enemies.find((e) => e.kind === 'wolf' && e.hp > 0);
    if (wolf) {
      const spot = adjacentTarget(game, wolf);
      walkToLive(game, spot.x, spot.y, 120);
      const dx = Math.sign(wolf.x - game.player.x);
      const dy = Math.sign(wolf.y - game.player.y);
      drive(game, [move(dx, dy), move(dx, dy), { type: 'use', what: 'torch-use' }]);
    }
    return game.screen;
  }

  if (name === 'return') {
    // Seed 12, relic quest. Gear up first (a torch cracks the wraiths
    // that guard the shrine), walk to the Sunken Bell, take it — the pass
    // changes behind you — then turn back down the trail.
    for (const gear of ['rope', 'crampons', 'torch']) {
      const item = game.world.items.find((i) => i.gear === gear);
      if (!item) continue;
      walkToLive(game, item.x, item.y);
      drive(game, [{ type: 'get' }]);
      if (game.screen === 'over') return game.screen;
    }
    const bell = game.world.items.find((i) => i.gear === 'bell');
    if (bell) {
      walkToLive(game, bell.x, bell.y);
      drive(game, [{ type: 'get' }]);
      const o = regionOrigin(1);
      walkToLive(game, o.x + 10, o.y + 4, 120);
    }
    return game.screen;
  }

  // end: walk up the pass with no gear and keep fighting whatever comes
  // until the run ends. Wolves, harpies and the beast do the work.
  for (let round = 0; round < 12 && game.screen !== 'over'; round += 1) {
    const foe = game.world.enemies
      .filter((e) => e.hp > 0)
      .sort((a, b) => (Math.abs(a.x - game.player.x) + Math.abs(a.y - game.player.y))
        - (Math.abs(b.x - game.player.x) + Math.abs(b.y - game.player.y)))[0];
    if (!foe) break;
    const spot = adjacentTarget(game, foe);
    walkToLive(game, spot.x, spot.y, 60);
    for (let i = 0; i < 12 && game.screen !== 'over'; i += 1) {
      const dx = Math.sign(foe.x - game.player.x);
      const dy = Math.sign(foe.y - game.player.y);
      drive(game, [Math.abs(foe.x - game.player.x) >= Math.abs(foe.y - game.player.y) ? move(dx, 0) : move(0, dy)]);
    }
  }
  return game.screen;
}
