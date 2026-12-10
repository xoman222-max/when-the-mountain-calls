// main.js — one job: own the game object and the loop. Keyboard turns in,
// render out. ?shot=start|play|return|end stages a screenshot scene instead
// of a live game, deterministically, from the same rules.
import { buildWorld } from './world.js';
import { newPlayer, playerTurn, enemiesTurn, checkEnd } from './actors.js';
import { draw } from './render.js';
import { keyToAction, useMenuKey } from './input.js';
import { stageShot } from './shots.js';
import { seedFromString } from './random.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');

function fitCanvas() {
  canvas.width = 1280;
  canvas.height = 800;
}

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const seedParam = params.get('seed');
const startSeed = seedParam ? seedFromString(seedParam) : 1;

const game = {
  world: buildWorld(startSeed),
  player: null,
  visited: new Set([0]),
  screen: 'title', // title | play | over
  outcome: null,
  showHelp: false,
  useMenu: false,
  lastDir: [0, -1],
};
game.player = newPlayer(game.world.start);
game.player.visitedCount = 1;

if (shot) {
  stageShot(shot, game);
  fitCanvas();
  draw(ctx, game);
} else {
  fitCanvas();
  draw(ctx, game);
  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(event.key)) event.preventDefault();
    if (game.useMenu) {
      const action = useMenuKey(event.key, game.player);
      if (action) {
        game.useMenu = false;
        if (action.type === 'use') doTurn(action);
        draw(ctx, game);
      }
      return;
    }
    const action = keyToAction(event.key, game);
    if (!action) return;
    if (action.type === 'help') { game.showHelp = !game.showHelp; draw(ctx, game); return; }
    if (action.type === 'quest') {
      game.world.log.push(`Quest: ${game.world.quest.name} — ${game.world.quest.intro}`);
      game.world.log.push(`Clue: ${game.world.clue}`);
      draw(ctx, game);
      return;
    }
    if (action.type === 'new-seed') {
      const seed = Math.floor(Math.random() * 100000);
      game.world = buildWorld(seed);
      game.player = newPlayer(game.world.start);
      game.visited = new Set([0]);
      game.player.visitedCount = 1;
      game.screen = 'title';
      game.outcome = null;
      draw(ctx, game);
      return;
    }
    if (action.type === 'use-menu') {
      game.useMenu = true;
      game.world.log.push('Use: [1] Ration (+6 HP)  [2] Bandage (+4 HP)  [3] Wave torch (scare wolves)  [Esc] cancel');
      draw(ctx, game);
      return;
    }
    if (game.screen === 'title') game.screen = 'play';
    if (game.screen === 'over') return;
    doTurn(action);
    draw(ctx, game);
  });
}

function doTurn(action) {
  const result = playerTurn(game.world, game.player, action);
  if (result.fought) game.world.log.push(result.fought.text);
  if (result.picked) game.world.log.push(result.picked);
  if (result.used) game.world.log.push(result.used);
  if (result.note) game.world.log.push(result.note);
  if (result.died || game.player.hp <= 0) {
    game.screen = 'over';
    game.outcome = { won: false, cause: 'You died in the pass. The mountain keeps you.' };
    return;
  }
  const events = enemiesTurn(game.world, game.player);
  for (const e of events) game.world.log.push(e);
  const r = Math.floor(game.player.y / 9) * 3 + Math.floor(game.player.x / 22);
  game.visited.add(r);
  game.player.visitedCount = game.visited.size;
  const end = checkEnd(game.world, game.player);
  if (end) {
    game.screen = 'over';
    game.outcome = end;
  }
  status.textContent = `Region ${r + 1} of 9. HP ${game.player.hp}. ${game.world.quest.name}.`;
}
