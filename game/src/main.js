// EMBERDEEP game loop and rules: descend the daily crystal mine, fetch the
// brass key through fog, unlock the ember door, and reach the EXIT portal
// before par time runs away. Keyboard, mouse click-to-walk, and an
// on-screen D-pad all drive the same smooth cell-to-cell movement.

import { cellAt, findPath, generateMine, DIRS } from './maze.js';
import { dailySeedLabel, levelSeed } from './rng.js';
import { drawGame, layoutFor, dpadButtons, FIELD } from './render.js';
import {
  ensureAudio, toggleMuted, soundStep, soundBump, soundGem, soundKey,
  soundDoor, soundTrap, soundWin, soundLose,
} from './audio.js';

const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');
document.getElementById('fallback').remove();

const MOVE_SPEED = 7.6; // cells per second
const GEM_POINTS = 50;
const TRAP_PENALTY = 150;

const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const shotSeed = params.get('seed') || '1';

let state = null;
const heldDirs = [];
let walkQueue = [];
let lastBumpAt = 0;

function objectiveText(s) {
  if (s.mode === 'title') return 'Find the brass key, then escape';
  if (s.mode === 'win') return 'Escaped! Next level is deeper';
  if (s.mode === 'lose') return 'The mine wins this time';
  if (!s.hasKey) return '🗝 Find the brass key';
  if (!s.doorOpen) return 'Unlock the ember door';
  return 'Run for the EXIT portal!';
}

function freshState(level, seedLabel) {
  const mine = generateMine(levelSeed(seedLabel, level), level);
  const s = {
    mine,
    level,
    seedLabel,
    mode: 'title',
    player: {
      x: mine.start.x, y: mine.start.y,
      px: mine.start.x, py: mine.start.y,
      face: 'east', moving: false, target: null,
    },
    explored: new Set(),
    hasKey: false,
    doorOpen: false,
    gemsTaken: new Set(),
    trapsSprung: new Set(),
    hearts: 3,
    steps: 0,
    gemsGot: 0,
    score: 0,
    elapsed: 0,
    bannerText: '',
    particles: [],
    shake: 0,
    flashRed: 0,
    hurtUntil: 0,
    pressedDir: null,
    breakdown: null,
  };
  revealAround(s, s.player.x, s.player.y);
  s.bannerText = objectiveText(s);
  return s;
}

function revealAround(s, cx, cy) {
  const r = s.mine.fogRadius + 0.4;
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
    for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      if (x < 0 || y < 0 || x >= s.mine.cols || y >= s.mine.rows) continue;
      if (Math.hypot(x - cx, y - cy) <= r) s.explored.add(`${x},${y}`);
    }
  }
}

function burst(s, x, y, color, count = 14) {
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4;
    s.particles.push({
      x, y,
      vx: Math.cos(angle) * (0.8 + Math.random() * 1.6),
      vy: Math.sin(angle) * (0.8 + Math.random() * 1.6) - 0.6,
      life: 1, size: 2 + Math.random() * 3, color,
    });
  }
}

function refreshScore(s) {
  const base = s.gemsGot * GEM_POINTS - s.trapsSprung.size * TRAP_PENALTY;
  s.score = Math.max(0, base + (s.breakdown ? s.breakdown.timeBonus + s.breakdown.escapeBonus : 0));
}

function enterCell(s, x, y, now) {
  const key = `${x},${y}`;
  revealAround(s, x, y);
  if (s.mine.gems.has(key) && !s.gemsTaken.has(key)) {
    s.gemsTaken.add(key);
    s.gemsGot += 1;
    burst(s, x, y, '#57d7ff', 12);
    soundGem();
  }
  if (s.mine.traps.has(key) && !s.trapsSprung.has(key)) {
    s.trapsSprung.add(key);
    s.hearts -= 1;
    s.flashRed = 1;
    s.shake = 9;
    s.hurtUntil = now + 650;
    burst(s, x, y, '#ff5470', 16);
    soundTrap();
    if (s.hearts <= 0) {
      s.mode = 'lose';
      soundLose();
    }
  }
  if (!s.hasKey && x === s.mine.keyCell.x && y === s.mine.keyCell.y) {
    s.hasKey = true;
    burst(s, x, y, '#ffd166', 20);
    soundKey();
  }
  if (!s.doorOpen && x === s.mine.door.x && y === s.mine.door.y && s.hasKey) {
    s.doorOpen = true;
    burst(s, x, y, '#ff7a3c', 22);
    soundDoor();
  }
  if (x === s.mine.exit.x && y === s.mine.exit.y && s.mode === 'play') {
    winRun(s);
  }
  refreshScore(s);
  s.bannerText = objectiveText(s);
}

function winRun(s) {
  s.mode = 'win';
  const timeBonus = Math.max(0, Math.round((s.mine.parSeconds - s.elapsed) * 10));
  const escapeBonus = 300 + s.level * 100;
  const stars = 1 + (s.elapsed <= s.mine.parSeconds ? 1 : 0) + (s.hearts === 3 ? 1 : 0);
  s.breakdown = {
    gemPoints: s.gemsGot * GEM_POINTS,
    trapPenalty: s.trapsSprung.size * TRAP_PENALTY,
    timeBonus,
    escapeBonus,
    stars,
  };
  refreshScore(s);
  burst(s, s.mine.exit.x, s.mine.exit.y, '#2ee6c8', 34);
  burst(s, s.mine.exit.x, s.mine.exit.y, '#ffd166', 22);
  soundWin();
  s.bannerText = objectiveText(s);
}

function canEnter(s, fromCell, dir) {
  if (fromCell.walls[dir.wall]) return null;
  const next = cellAt(s.mine, fromCell.x + dir.dx, fromCell.y + dir.dy);
  if (!next) return null;
  const isDoor = next.x === s.mine.door.x && next.y === s.mine.door.y;
  if (isDoor && !s.hasKey && !s.doorOpen) return 'locked';
  return next;
}

function tryStep(s, dirName, now) {
  const dir = DIRS.find((d) => d.name === dirName);
  const from = cellAt(s.mine, s.player.x, s.player.y);
  s.player.face = dirName;
  const next = canEnter(s, from, dir);
  if (!next) {
    if (now - lastBumpAt > 260) {
      soundBump();
      lastBumpAt = now;
    }
    return false;
  }
  if (next === 'locked') {
    s.bannerText = 'Locked! The brass key opens this door';
    if (now - lastBumpAt > 500) {
      soundBump();
      lastBumpAt = now;
    }
    return false;
  }
  s.player.target = { x: next.x, y: next.y };
  s.player.moving = true;
  return true;
}

function updateMovement(s, dt, now) {
  const p = s.player;
  if (!p.target) {
    if (s.mode !== 'play') return;
    if (walkQueue.length > 0) {
      const nextCell = walkQueue[0];
      const dx = nextCell.x - p.x;
      const dy = nextCell.y - p.y;
      const dirName = DIRS.find((d) => d.dx === dx && d.dy === dy)?.name;
      if (dirName && tryStep(s, dirName, now)) walkQueue.shift();
      else walkQueue = [];
    } else if (heldDirs.length > 0) {
      tryStep(s, heldDirs[heldDirs.length - 1], now);
    }
    if (!p.target) return;
  }
  const dx = p.target.x - p.px;
  const dy = p.target.y - p.py;
  const dist = Math.hypot(dx, dy);
  const step = MOVE_SPEED * dt;
  if (dist <= step) {
    p.px = p.target.x;
    p.py = p.target.y;
    p.x = p.target.x;
    p.y = p.target.y;
    p.target = null;
    p.moving = false;
    s.steps += 1;
    soundStep();
    enterCell(s, p.x, p.y, now);
  } else {
    p.px += (dx / dist) * step;
    p.py += (dy / dist) * step;
  }
}

function updateParticles(s, dt) {
  for (const p of s.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 2.2 * dt;
    p.life -= dt * 1.5;
  }
  s.particles = s.particles.filter((p) => p.life > 0);
  s.shake = Math.max(0, s.shake - dt * 26);
  s.flashRed = Math.max(0, s.flashRed - dt * 2.4);
}

function startRun(level, seedLabel) {
  state = freshState(level, seedLabel);
  state.mode = 'play';
  state.bannerText = objectiveText(state);
  walkQueue = [];
  heldDirs.length = 0;
}

// --- Screenshot states: deterministic, rich mid-run moments -----------------
// Each shot walks the real solution route (start → key → door → exit) so the
// explored map, collected gems and step count are exactly what play produces.

function routeCells(s) {
  const start = cellAt(s.mine, s.mine.start.x, s.mine.start.y);
  const key = cellAt(s.mine, s.mine.keyCell.x, s.mine.keyCell.y);
  const door = cellAt(s.mine, s.mine.door.x, s.mine.door.y);
  const exit = cellAt(s.mine, s.mine.exit.x, s.mine.exit.y);
  const toKey = findPath(s.mine, start, key, new Set([`${door.x},${door.y}`]));
  const toDoor = findPath(s.mine, key, door);
  const toExit = findPath(s.mine, door, exit);
  return { toKey, toDoor, toExit, full: [...toKey, ...toDoor.slice(1), ...toExit.slice(1)] };
}

function walkRoute(s, cells, { collect = true } = {}) {
  for (const cell of cells) {
    revealAround(s, cell.x, cell.y);
    const key = `${cell.x},${cell.y}`;
    if (collect && s.mine.gems.has(key) && !s.gemsTaken.has(key)) {
      s.gemsTaken.add(key);
      s.gemsGot += 1;
    }
  }
  const last = cells[cells.length - 1];
  s.player.x = last.x;
  s.player.y = last.y;
  s.player.px = last.x;
  s.player.py = last.y;
  s.steps = cells.length - 1;
}

/** A real run detours into dead ends for gems; mirror that in shot states by
 *  collecting some already-explored gems so score and count read honestly. */
function collectExploredGems(s, upTo) {
  for (const key of s.mine.gems) {
    if (s.gemsGot >= upTo) break;
    if (s.explored.has(key) && !s.gemsTaken.has(key)) {
      s.gemsTaken.add(key);
      s.gemsGot += 1;
    }
  }
}

function setupShot(name) {
  const seedLabel = `2026-12-13#${shotSeed}`;
  if (name === 'win') {
    const s = freshState(2, seedLabel);
    s.seedLabel = '2026-12-13';
    const route = routeCells(s);
    walkRoute(s, route.full);
    // A thorough run: side tunnels near the route are mapped too.
    for (const cell of route.full) revealAround(s, cell.x, cell.y);
    for (const cell of s.mine.cells) {
      if (s.explored.has(`${cell.x},${cell.y}`) && s.mine.gems.has(`${cell.x},${cell.y}`)
        && s.gemsGot < 11 && !s.gemsTaken.has(`${cell.x},${cell.y}`)) {
        s.gemsTaken.add(`${cell.x},${cell.y}`);
        s.gemsGot += 1;
      }
    }
    s.hasKey = true;
    s.doorOpen = true;
    s.elapsed = 96.2;
    s.steps = route.full.length + 41;
    s.mode = 'play';
    winRun(s);
    burst(s, s.mine.exit.x, s.mine.exit.y, '#2ee6c8', 26);
    return s;
  }
  const s = freshState(1, seedLabel);
  s.seedLabel = '2026-12-13';
  const route = routeCells(s);
  if (name === 'start') {
    walkRoute(s, route.toKey.slice(0, Math.ceil(route.toKey.length * 0.3)), { collect: false });
    s.player.x = s.mine.start.x;
    s.player.y = s.mine.start.y;
    s.player.px = s.mine.start.x;
    s.player.py = s.mine.start.y;
    s.steps = 0;
    s.mode = 'title';
  } else if (name === 'key') {
    const beforeDoor = [...route.toKey, ...route.toDoor.slice(1, -1)];
    walkRoute(s, beforeDoor);
    s.hasKey = true;
    collectExploredGems(s, 7);
    s.hearts = 2;
    const sprung = [...s.mine.traps].find((k) => s.explored.has(k));
    if (sprung) s.trapsSprung.add(sprung);
    s.elapsed = 96.4;
    s.mode = 'play';
    burst(s, s.player.x, s.player.y, '#ffd166', 16);
  } else { // play: deep in the fog, key just coming into lantern range
    const cut = Math.max(4, Math.floor(route.toKey.length * 0.72));
    walkRoute(s, route.toKey.slice(0, cut));
    collectExploredGems(s, 5);
    s.elapsed = 72.6;
    s.mode = 'play';
    burst(s, s.player.x, s.player.y, '#57d7ff', 10);
  }
  refreshScore(s);
  s.bannerText = objectiveText(s);
  if (name === 'key') s.bannerText = 'Brass key in hand — unlock the ember door!';
  return s;
}

// --- Input ------------------------------------------------------------------

const KEY_DIRS = {
  arrowup: 'north', w: 'north',
  arrowdown: 'south', s: 'south',
  arrowleft: 'west', a: 'west',
  arrowright: 'east', d: 'east',
};

function advanceFromOverlay() {
  ensureAudio();
  if (state.mode === 'title') {
    state.mode = 'play';
    state.bannerText = objectiveText(state);
  } else if (state.mode === 'win') {
    startRun(state.level + 1, state.seedLabel);
  } else if (state.mode === 'lose') {
    startRun(state.level, state.seedLabel);
  }
}

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (KEY_DIRS[key]) {
    event.preventDefault();
    ensureAudio();
    if (state.mode !== 'play') return;
    walkQueue = [];
    const dir = KEY_DIRS[key];
    if (!heldDirs.includes(dir)) heldDirs.push(dir);
    state.pressedDir = dir;
  } else if (key === 'enter' || key === ' ') {
    event.preventDefault();
    advanceFromOverlay();
  } else if (key === 'r') {
    ensureAudio();
    startRun(state.level, state.seedLabel);
  } else if (key === 'm') {
    toggleMuted();
  }
});

window.addEventListener('keyup', (event) => {
  const dir = KEY_DIRS[event.key.toLowerCase()];
  if (!dir) return;
  const i = heldDirs.indexOf(dir);
  if (i >= 0) heldDirs.splice(i, 1);
  if (state.pressedDir === dir) state.pressedDir = heldDirs[heldDirs.length - 1] || null;
});

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * canvas.width,
    y: ((event.clientY - rect.top) / rect.height) * canvas.height,
  };
}

let dpadHeld = null;
canvas.addEventListener('pointerdown', (event) => {
  ensureAudio();
  const point = canvasPoint(event);
  if (state.mode !== 'play') {
    advanceFromOverlay();
    return;
  }
  const btn = dpadButtons().find((b) => point.x >= b.x && point.x <= b.x + b.w
    && point.y >= b.y && point.y <= b.y + b.h);
  if (btn) {
    dpadHeld = btn.dir;
    walkQueue = [];
    if (!heldDirs.includes(btn.dir)) heldDirs.push(btn.dir);
    state.pressedDir = btn.dir;
    return;
  }
  if (point.x < FIELD.x || point.x > FIELD.x + FIELD.w || point.y < FIELD.y || point.y > FIELD.y + FIELD.h) return;
  const layout = layoutFor(state.mine);
  const cellX = Math.floor((point.x - layout.ox) / layout.cs);
  const cellY = Math.floor((point.y - layout.oy) / layout.cs);
  if (cellX < 0 || cellY < 0 || cellX >= state.mine.cols || cellY >= state.mine.rows) return;
  if (!state.explored.has(`${cellX},${cellY}`)) return; // no walking into unmapped dark
  const blocked = new Set();
  if (!state.hasKey && !state.doorOpen) blocked.add(`${state.mine.door.x},${state.mine.door.y}`);
  const path = findPath(
    state.mine,
    cellAt(state.mine, state.player.x, state.player.y),
    cellAt(state.mine, cellX, cellY),
    blocked,
  );
  if (path && path.length > 1) walkQueue = path.slice(1);
});

function releaseDpad() {
  if (!dpadHeld) return;
  const i = heldDirs.indexOf(dpadHeld);
  if (i >= 0) heldDirs.splice(i, 1);
  if (state.pressedDir === dpadHeld) state.pressedDir = null;
  dpadHeld = null;
}
canvas.addEventListener('pointerup', releaseDpad);
canvas.addEventListener('pointercancel', releaseDpad);
canvas.addEventListener('pointerleave', releaseDpad);

// --- Boot + loop --------------------------------------------------------------

state = shotName ? setupShot(shotName) : freshState(1, dailySeedLabel());

let lastFrame = performance.now();
function frame(now) {
  const dt = Math.min((now - lastFrame) / 1000, 0.05);
  lastFrame = now;
  if (!shotName) {
    if (state.mode === 'play') state.elapsed += dt;
    updateMovement(state, dt, now);
    updateParticles(state, dt);
  }
  drawGame(ctx, state, shotName ? 2600 : now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
