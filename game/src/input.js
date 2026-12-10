// input.js — one job: turn key presses into game actions. Arrows and HJKL
// (with QEZC diagonals), G get, U use, T throw, R rest, . wait, ? help.
export const DIRS = {
  ArrowUp: [-0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  k: [0, -1], j: [0, 1], h: [-1, 0], l: [1, 0],
  y: [-1, -1], u: [1, -1], b: [-1, 1], n: [1, 1],
  q: [-1, -1], e: [1, -1], z: [-1, 1], c: [1, 1],
};

export function keyToAction(key, game) {
  const lower = key.length === 1 ? key.toLowerCase() : key;
  if (DIRS[lower] || DIRS[key]) {
    const [dx, dy] = DIRS[lower] || DIRS[key];
    game.lastDir = [dx, dy];
    return { type: 'move', dx, dy };
  }
  switch (lower) {
    case '.': return { type: 'wait' };
    case 'g': return { type: 'get' };
    case 'r': return { type: 'rest' };
    case 't': {
      const [dx, dy] = game.lastDir || [0, -1];
      return { type: 'throw', dx, dy };
    }
    case 'u': return { type: 'use-menu' };
    case '?': return { type: 'help' };
    case 'q': return { type: 'quest' };
    case 'n': return { type: 'new-seed' };
    default: return null;
  }
}

/** The U menu: pick a consumable by number. Returns the action or null. */
export function useMenuKey(key, player) {
  if (key === '1') return { type: 'use', what: 'ration' };
  if (key === '2') return { type: 'use', what: 'bandage' };
  if (key === '3') return { type: 'use', what: 'torch-use' };
  if (key === 'Escape') return { type: 'cancel' };
  return null;
}
