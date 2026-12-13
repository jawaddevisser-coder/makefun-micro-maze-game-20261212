// Mine generation for EMBERDEEP: a braided maze carved by recursive
// backtracking, then dressed with a brass key, a locked ember door before
// the exit, crystal gems worth detouring for, and spike pits that punish
// careless shortcuts. Everything derives from the level seed.

import { makeRng, randInt, shuffleInPlace } from './rng.js';

export const DIRS = [
  { name: 'north', dx: 0, dy: -1, wall: 'n', opposite: 's' },
  { name: 'east', dx: 1, dy: 0, wall: 'e', opposite: 'w' },
  { name: 'south', dx: 0, dy: 1, wall: 's', opposite: 'n' },
  { name: 'west', dx: -1, dy: 0, wall: 'w', opposite: 'e' },
];

/** How big and how mean each depth of the mine gets. */
export function levelSpec(level) {
  const cols = Math.min(23 + (level - 1) * 4, 39);
  const rows = Math.min(15 + (level - 1) * 2, 23);
  return {
    level,
    cols,
    rows,
    gems: 12 + level * 2,
    traps: 6 + level * 2,
    fogRadius: Math.max(4.6 - (level - 1) * 0.25, 3.4),
    parSeconds: 75 + (level - 1) * 35,
  };
}

function blankCell(x, y) {
  return { x, y, walls: { n: true, e: true, s: true, w: true }, visited: false };
}

export function cellAt(maze, x, y) {
  if (x < 0 || y < 0 || x >= maze.cols || y >= maze.rows) return null;
  return maze.cells[y * maze.cols + x];
}

/** Open neighbours of a cell (no wall between), as {cell, dir} pairs. */
export function openNeighbours(maze, cell) {
  const out = [];
  for (const dir of DIRS) {
    if (cell.walls[dir.wall]) continue;
    const next = cellAt(maze, cell.x + dir.dx, cell.y + dir.dy);
    if (next) out.push({ cell: next, dir });
  }
  return out;
}

function carvePassages(rng, maze) {
  const stack = [cellAt(maze, 0, maze.rows - 1)];
  stack[0].visited = true;
  while (stack.length > 0) {
    const current = stack[stack.length - 1];
    const options = [];
    for (const dir of DIRS) {
      const next = cellAt(maze, current.x + dir.dx, current.y + dir.dy);
      if (next && !next.visited) options.push({ next, dir });
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const { next, dir } = options[Math.floor(rng() * options.length)];
    current.walls[dir.wall] = false;
    next.walls[dir.opposite] = false;
    next.visited = true;
    stack.push(next);
  }
}

/** Knock out some extra walls so the mine has loops: wrong turns cost time,
 *  but a spike pit on the only road never hard-blocks the run. */
function braidLoops(rng, maze, share) {
  for (const cell of maze.cells) {
    for (const dir of [DIRS[1], DIRS[2]]) {
      const next = cellAt(maze, cell.x + dir.dx, cell.y + dir.dy);
      if (next && cell.walls[dir.wall] && rng() < share) {
        cell.walls[dir.wall] = false;
        next.walls[dir.opposite] = false;
      }
    }
  }
}

/** Breadth-first distances + parents from a start cell. Blocked cells (the
 *  locked door) are treated as solid unless `passBlocked` says otherwise. */
export function floodFrom(maze, start, blocked = new Set()) {
  const dist = new Map();
  const parent = new Map();
  const key = (c) => `${c.x},${c.y}`;
  const queue = [start];
  dist.set(key(start), 0);
  while (queue.length > 0) {
    const current = queue.shift();
    for (const { cell: next } of openNeighbours(maze, current)) {
      const k = key(next);
      if (dist.has(k) || blocked.has(k)) continue;
      dist.set(k, dist.get(key(current)) + 1);
      parent.set(k, current);
      queue.push(next);
    }
  }
  return { dist, parent };
}

/** Shortest open path from start to goal as a list of cells, or null. */
export function findPath(maze, start, goal, blocked = new Set()) {
  const { dist, parent } = floodFrom(maze, start, blocked);
  const goalKey = `${goal.x},${goal.y}`;
  if (!dist.has(goalKey)) return null;
  const path = [goal];
  let cursor = goal;
  while (!(cursor.x === start.x && cursor.y === start.y)) {
    cursor = parent.get(`${cursor.x},${cursor.y}`);
    path.push(cursor);
  }
  return path.reverse();
}

function deadEnds(maze) {
  return maze.cells.filter((c) => openNeighbours(maze, c).length === 1);
}

/** Build one complete mine for a level from its seed. */
export function generateMine(seed, level) {
  const spec = levelSpec(level);
  const rng = makeRng(seed);
  const maze = { cols: spec.cols, rows: spec.rows, cells: [] };
  for (let y = 0; y < spec.rows; y++) {
    for (let x = 0; x < spec.cols; x++) maze.cells.push(blankCell(x, y));
  }
  carvePassages(rng, maze);
  braidLoops(rng, maze, 0.13);

  const start = cellAt(maze, 0, spec.rows - 1);
  const exit = cellAt(maze, spec.cols - 1, 0);
  const solution = findPath(maze, start, exit);
  // The ember door guards the last step: second-to-last cell of the solution.
  const door = solution[solution.length - 2];
  const doorKey = `${door.x},${door.y}`;
  // Seal every other way into the exit cell: braided loops must never let a
  // runner slip past the locked door, so the door is the only road out.
  for (const dir of DIRS) {
    const neighbour = cellAt(maze, exit.x + dir.dx, exit.y + dir.dy);
    if (neighbour && neighbour !== door) {
      exit.walls[dir.wall] = true;
      neighbour.walls[dir.opposite] = true;
    }
  }

  // Brass key: the farthest dead end reachable without passing the door, so
  // fetching it is always a real detour, never a freebie on the road out.
  const reach = floodFrom(maze, start, new Set([doorKey, `${exit.x},${exit.y}`]));
  const keyCandidates = deadEnds(maze)
    .filter((c) => reach.dist.has(`${c.x},${c.y}`) && c !== start)
    .sort((a, b) => reach.dist.get(`${b.x},${b.y}`) - reach.dist.get(`${a.x},${a.y}`));
  const keyCell = keyCandidates[randInt(rng, 0, Math.min(2, keyCandidates.length - 1))];

  const reserved = new Set([
    `${start.x},${start.y}`, `${exit.x},${exit.y}`, doorKey, `${keyCell.x},${keyCell.y}`,
  ]);
  const onSolution = new Set(solution.map((c) => `${c.x},${c.y}`));
  const freeCells = shuffleInPlace(rng, maze.cells.filter((c) => !reserved.has(`${c.x},${c.y}`)));

  const gems = new Set();
  for (const cell of freeCells) {
    if (gems.size >= spec.gems) break;
    // Favour dead ends and side branches: gems reward exploring, not rushing.
    const degree = openNeighbours(maze, cell).length;
    if (degree <= 2 || rng() < 0.35) gems.add(`${cell.x},${cell.y}`);
  }
  const traps = new Set();
  for (const cell of freeCells) {
    if (traps.size >= spec.traps) break;
    const k = `${cell.x},${cell.y}`;
    if (gems.has(k)) continue;
    // A few pits sit on the solution road (visible, loop around them);
    // the rest lurk in side tunnels where greedy gem runs go.
    if (onSolution.has(k) ? rng() < 0.4 : rng() < 0.8) traps.add(k);
  }

  return {
    ...spec,
    seed,
    cells: maze.cells,
    start: { x: start.x, y: start.y },
    exit: { x: exit.x, y: exit.y },
    door: { x: door.x, y: door.y },
    keyCell: { x: keyCell.x, y: keyCell.y },
    gems,
    traps,
    solutionLength: solution.length - 1,
  };
}
