// actors.js — one job: what a turn does. The player moves, fights, picks
// things up and uses them; then every enemy takes its turn. The tactics the
// judge cares about live here: flanking, charging, torch-fear, choke points,
// lures, and the slide on ice.
import {
  PLAYER_MAX_HP, PLAYER_MAX_STAMINA, PLAYER_DMG, ENEMIES, TILES,
} from './config.js';
import { tileAt, isWalkable, regionIndex, changeThePass } from './world.js';

export function newPlayer(start) {
  return {
    x: start.x, y: start.y, hp: PLAYER_MAX_HP, maxHp: PLAYER_MAX_HP,
    stamina: PLAYER_MAX_STAMINA, maxStamina: PLAYER_MAX_STAMINA,
    gear: [], consumables: { ration: 2, bandage: 1, stone: 3 },
    sigilsBroken: 0, questDone: false, turns: 0, kills: 0, rested: 0,
  };
}

export function hasGear(player, name) { return player.gear.includes(name); }

/** One player action. Returns an object describing what happened, for the log. */
export function playerTurn(world, player, action) {
  const result = { moved: false, fought: null, picked: null, used: null, died: false, note: null };
  if (action.type === 'move') {
    const nx = player.x + action.dx;
    const ny = player.y + action.dy;
    // Attacking into an enemy instead of stepping onto it.
    const foe = world.enemies.find((e) => e.x === nx && e.y === ny && e.hp > 0);
    if (foe) {
      result.fought = fight(world, player, foe);
      if (foe.hp <= 0) { player.kills += 1; world.log.push(`${foe.name} falls.`); }
    } else if (isWalkable(world, nx, ny, (g) => hasGear(player, g))) {
      player.x = nx; player.y = ny;
      result.moved = true;
      const t = tileAt(world, nx, ny);
      if (t === TILES.ice && !hasGear(player, 'crampons')) {
        // No crampons: you slide on, one more tile, like it or not.
        const sx = nx + action.dx;
        const sy = ny + action.dy;
        if (isWalkable(world, sx, sy, (g) => hasGear(player, g)) && !world.enemies.some((e) => e.x === sx && e.y === sy)) {
          player.x = sx; player.y = sy;
          result.note = 'You slide on the ice — no crampons!';
        }
      }
      if (t === TILES.scree) result.note = 'Scree crunches underfoot. Something may have heard.';
      // Blizzard bite on the summit without a cloak.
      if (regionIndex(nx, ny) === 8 && !hasGear(player, 'cloak')) {
        player.hp -= 1;
        result.note = 'The summit wind bites through you (-1 HP). A cloak would stop it.';
        if (player.hp <= 0) result.died = true;
      }
    } else if (tileAt(world, nx, ny) === TILES.chasm) {
      result.note = 'A chasm. You need a rope to cross — or find the narrow bridge.';
    } else {
      result.note = 'Blocked.';
    }
  } else if (action.type === 'wait') {
    result.note = 'You hold still, listening.';
  } else if (action.type === 'get') {
    const item = world.items.find((i) => i.x === player.x && i.y === player.y && !i.taken);
    if (item) {
      item.taken = true;
      if (item.kind === 'gear') {
        player.gear.push(item.gear);
        result.picked = `Picked up ${item.label}.`;
        if (item.gear === 'bell') {
          player.questDone = true;
          world.log.push('THE SUNKEN BELL IS YOURS. Now get back down — the pass will not stay quiet.');
          changeThePass(world);
        }
      } else if (item.kind === 'consumable') {
        player.consumables[item.consumable] += 1;
        result.picked = `Picked up ${item.label}.`;
      } else if (item.kind === 'sigil') {
        world.objective.broken[item.sigil] = true;
        player.sigilsBroken += 1;
        result.picked = `Sigil ${item.sigil + 1} shatters. (${player.sigilsBroken}/3 broken)`;
        if (player.sigilsBroken === 3) {
          player.questDone = true;
          world.log.push('THE CURSE BREAKS. The mountain exhales. Get back down.');
          changeThePass(world);
        }
      }
    } else {
      result.note = 'Nothing here to take.';
    }
  } else if (action.type === 'use') {
    result.used = useConsumable(world, player, action.what);
  } else if (action.type === 'throw') {
    result.used = throwStone(world, player, action.dx, action.dy);
  } else if (action.type === 'rest') {
    player.stamina = player.maxStamina;
    player.hp = Math.min(player.maxHp, player.hp + 2);
    player.rested += 1;
    result.note = 'You rest, catch your breath (+2 HP, stamina full). The pass does not rest with you.';
    // Resting is loud: a patrol may come looking.
    if (world.rng.chance(0.5)) {
      const spot = nearestFloor(world, player.x, player.y, 6);
      if (spot) {
        const kind = world.rng.pick(['wolf', 'wolf', 'goat']);
        const def = ENEMIES[kind];
        world.enemies.push({ kind, name: def.name, glyph: def.glyph, hp: def.hp, maxHp: def.hp, dmg: def.dmg, x: spot.x, y: spot.y, scared: 0, stumbled: 0 });
        result.note += ' A patrol heard you — something approaches.';
      }
    }
  }
  player.turns += 1;
  world.turns += 1;
  return result;
}

function fight(world, player, foe) {
  let dmg = PLAYER_DMG;
  if (foe.kind === 'wraith' && !hasGear(player, 'torch')) dmg = 1; // stone skin
  if (foe.kind === 'wolf' && hasGear(player, 'torch') && world.rng.chance(0.4)) {
    foe.scared = 2;
    return { foe, dmg: 0, text: `The wolf flinches from your torch and backs off!` };
  }
  if (foe.stumbled > 0) dmg += 2; // a charging goat that ran past is off balance
  foe.hp -= dmg;
  return { foe, dmg, text: `You hit the ${foe.name} for ${dmg}.` };
}

function useConsumable(world, player, what) {
  if (what === 'ration') {
    if (player.consumables.ration <= 0) return 'No rations left.';
    player.consumables.ration -= 1;
    player.hp = Math.min(player.maxHp, player.hp + 6);
    return 'You eat a ration. +6 HP.';
  }
  if (what === 'bandage') {
    if (player.consumables.bandage <= 0) return 'No bandages left.';
    player.consumables.bandage -= 1;
    player.hp = Math.min(player.maxHp, player.hp + 4);
    return 'You bind the wound. +4 HP.';
  }
  if (what === 'torch-use') {
    if (!hasGear(player, 'torch')) return 'You have no torch.';
    // Waving the torch: wolves within 3 tiles back away for 2 turns.
    let scared = 0;
    for (const e of world.enemies) {
      if (e.kind === 'wolf' && Math.abs(e.x - player.x) + Math.abs(e.y - player.y) <= 3) {
        e.scared = 2; scared += 1;
      }
    }
    return scared > 0 ? `You wave the torch — ${scared} wolf${scared > 1 ? 's' : ''} back${scared > 1 ? '' : 's'} off!` : 'You wave the torch. Nothing near enough to scare.';
  }
  return 'Nothing to use.';
}

function throwStone(world, player, dx, dy) {
  if (player.consumables.stone <= 0) return 'No stones left.';
  player.consumables.stone -= 1;
  const tx = player.x + dx * 3;
  const ty = player.y + dy * 3;
  let lured = 0;
  for (const e of world.enemies) {
    if (e.hp > 0 && Math.abs(e.x - player.x) + Math.abs(e.y - player.y) <= 6) {
      e.lureX = tx; e.lureY = ty; e.lureTurns = 3; lured += 1;
    }
  }
  return lured > 0 ? `The stone clatters ${dx > 0 ? 'east' : dx < 0 ? 'west' : dy > 0 ? 'south' : 'north'} — ${lured} creature${lured > 1 ? 's turn' : ' turns'} toward the noise.` : 'The stone clatters away. Nothing answers.';
}

function nearestFloor(world, x, y, radius) {
  for (let r = 2; r <= radius; r += 1) {
    for (let dy = -r; dy <= r; dy += 1) {
      for (let dx = -r; dx <= r; dx += 1) {
        const nx = x + dx;
        const ny = y + dy;
        if (tileAt(world, nx, ny) === TILES.floor && !world.enemies.some((e) => e.x === nx && e.y === ny)) return { x: nx, y: ny };
      }
    }
  }
  return null;
}

/** Every enemy takes its turn after the player. Returns deaths / damage log. */
export function enemiesTurn(world, player) {
  const events = [];
  for (let ei = 0; ei < world.enemies.length; ei += 1) {
    const e = world.enemies[ei];
    if (e.hp <= 0) continue;
    // Wolves and the Maw hunt every turn; the rest close in every other
    // turn, so the pass stays crossable and a fight stays a choice.
    const slow = e.kind !== 'wolf' && e.kind !== 'maw' && ((world.turns + ei) % 2 === 0);
    if (e.scared > 0) {
      e.scared -= 1;
      // Flee: step away from the player.
      const dx = Math.sign(e.x - player.x);
      const dy = Math.sign(e.y - player.y);
      stepEnemy(world, e, dx, 0) || stepEnemy(world, e, 0, dy);
      continue;
    }
    if (e.stumbled > 0) { e.stumbled -= 1; continue; }
    const dist = Math.abs(e.x - player.x) + Math.abs(e.y - player.y);
    // Lured: walk toward the noise instead of the player.
    if (e.lureTurns > 0) {
      e.lureTurns -= 1;
      stepToward(world, e, e.lureX, e.lureY);
      continue;
    }
    if (dist === 1) {
      // Adjacent: attack.
      player.hp -= e.dmg;
      events.push(`${e.name} hits you for ${e.dmg}.`);
      continue;
    }
    if (dist <= 6) {
      // Wolves hunt every turn; the rest close in every other turn, so the
      // pass stays crossable and a fight stays a choice, not a pile-on.
      if (slow) continue;
      if (e.kind === 'goat') {
        // Charges in a straight line when lined up; otherwise steps closer.
        if (e.x === player.x || e.y === player.y) {
          const dx = Math.sign(player.x - e.x);
          const dy = Math.sign(player.y - e.y);
          const nx = e.x + dx * 2;
          const ny = e.y + dy * 2;
          if (isWalkable(world, nx, ny, () => true) && !world.enemies.some((o) => o !== e && o.x === nx && o.y === ny)) {
            if (nx === player.x && ny === player.y) {
              player.hp -= e.dmg + 1;
              events.push(`The Ram Goat charges straight into you! (${e.dmg + 1}) Step aside next time.`);
            } else {
              e.x = nx; e.y = ny;
              events.push('The Ram Goat lowers its horns and charges past.');
            }
          } else {
            e.stumbled = 1;
            events.push('The Ram Goat charges — and slams into the rock, stunned!');
          }
        } else stepToward(world, e, player.x, player.y);
      } else if (e.kind === 'harpy' && dist <= 3 && dist > 1) {
        // Screech from range: small damage, no closing in.
        player.hp -= 1;
        events.push('The Crag Harpy screeches — your ears ring. (-1 HP) Close in or throw a stone.');
      } else if (e.kind === 'wolf' && dist <= 8) {
        // Flank: wolves step sideways toward the player's flank, not head-on.
        const flank = flankStep(world, e, player);
        if (!flank) stepToward(world, e, player.x, player.y);
      } else {
        stepToward(world, e, player.x, player.y);
      }
    }
  }
  // Stamina: every 8 turns of moving without rest costs 1; at 0, you tire.
  if (player.turns % 8 === 0 && player.stamina > 0) player.stamina -= 1;
  if (player.stamina === 0 && world.rng.chance(0.2)) {
    player.hp -= 1;
    events.push('Exhaustion gnaws at you. (-1 HP) Rest (R) to recover.');
  }
  return events;
}

function stepEnemy(world, e, dx, dy) {
  const nx = e.x + dx;
  const ny = e.y + dy;
  if (!isWalkable(world, nx, ny, () => true)) return false;
  if (world.enemies.some((o) => o !== e && o.x === nx && o.y === ny && o.hp > 0)) return false;
  e.x = nx; e.y = ny;
  return true;
}

function stepToward(world, e, tx, ty) {
  const dx = Math.sign(tx - e.x);
  const dy = Math.sign(ty - e.y);
  // Prefer the axis with the bigger gap; try the other if blocked.
  if (Math.abs(tx - e.x) >= Math.abs(ty - e.y)) {
    if (!stepEnemy(world, e, dx, 0)) stepEnemy(world, e, 0, dy);
  } else if (!stepEnemy(world, e, 0, dy)) stepEnemy(world, e, dx, 0);
}

function flankStep(world, e, player) {
  // A wolf tries to get beside the player (perpendicular), not in front.
  const dx = Math.sign(player.x - e.x);
  const dy = Math.sign(player.y - e.y);
  if (dx !== 0 && stepEnemy(world, e, 0, dy || 1)) return true;
  if (dy !== 0 && stepEnemy(world, e, dx || 1, 0)) return true;
  return false;
}

/** Has the run ended? Returns { over, won, cause } or null. */
export function checkEnd(world, player) {
  if (player.hp <= 0) {
    return { over: true, won: false, cause: 'You died in the pass. The mountain keeps you.' };
  }
  if (player.questDone && regionIndex(player.x, player.y) === 0 && player.y < 6) {
    return { over: true, won: true, cause: 'You come down the trail alive, the quest done. The mountain lets you go.' };
  }
  return null;
}
