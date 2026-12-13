// All drawing for EMBERDEEP: a lantern-lit crystal mine in deep indigo,
// amber and teal. The play field shows only what the lantern reaches;
// explored tunnels stay dimly remembered, and the HUD map fills in as
// the miner goes. Nothing here mutates game state.

import { cellAt } from './maze.js';
import { cellNoise } from './rng.js';

export const VIEW = { width: 1280, height: 720 };
export const FIELD = { x: 20, y: 80, w: 876, h: 620 };
export const HUD = { x: 912, y: 16, w: 348, h: 688 };

export const PALETTE = {
  backdrop: '#0b0e1d',
  panel: '#141a30',
  panelEdge: '#2e3862',
  ink: '#f3ead8',
  muted: '#9aa3c7',
  amber: '#ffb054',
  ember: '#ff7a3c',
  teal: '#2ee6c8',
  crystal: '#57d7ff',
  danger: '#ff5470',
  floorA: '#262e52',
  floorB: '#202747',
  rock: '#454f7d',
  rockTop: '#6b76ab',
  rockDark: '#2c3357',
  fog: '#080b18',
};

const DISPLAY = '"Trebuchet MS", Verdana, sans-serif';
const MONO = 'Consolas, "Lucida Console", monospace';

/** Pixel geometry of the mine inside the field for this level's grid. */
export function layoutFor(mine) {
  const cs = Math.floor(Math.min(FIELD.w / mine.cols, FIELD.h / mine.rows));
  return {
    cs,
    ox: FIELD.x + Math.round((FIELD.w - cs * mine.cols) / 2),
    oy: FIELD.y + Math.round((FIELD.h - cs * mine.rows) / 2),
  };
}

export function cellCenter(layout, x, y) {
  return { px: layout.ox + (x + 0.5) * layout.cs, py: layout.oy + (y + 0.5) * layout.cs };
}

export function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(1).padStart(4, '0')}`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panelBox(ctx, x, y, w, h, fill = PALETTE.panel) {
  roundRect(ctx, x, y, w, h, 14);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function label(ctx, text, x, y, size = 13, color = PALETTE.muted, align = 'left', weight = 700) {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px ${DISPLAY}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(text, x, y);
}

/** On-screen D-pad geometry, shared with the input handler in main.js. */
export function dpadButtons() {
  const cx = HUD.x + HUD.w - 78;
  const cy = 618;
  const s = 44;
  const gap = 6;
  return [
    { dir: 'north', label: '▲', x: cx - s / 2, y: cy - s - gap, w: s, h: s },
    { dir: 'west', label: '◀', x: cx - s - gap - s / 2, y: cy, w: s, h: s },
    { dir: 'south', label: '▼', x: cx - s / 2, y: cy, w: s, h: s },
    { dir: 'east', label: '▶', x: cx + gap + s / 2, y: cy, w: s, h: s },
  ];
}

function isExplored(state, x, y) {
  return state.explored.has(`${x},${y}`);
}

function lanternDistance(state, x, y) {
  return Math.hypot(x - state.player.px, y - state.player.py);
}

function drawBackdrop(ctx) {
  const grad = ctx.createRadialGradient(460, 380, 120, 640, 360, 900);
  grad.addColorStop(0, '#1a2142');
  grad.addColorStop(0.55, '#10142a');
  grad.addColorStop(1, PALETTE.backdrop);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Faint crystal glints in the dark around the stage.
  for (let i = 0; i < 46; i++) {
    const x = cellNoise(i, 7, 3) * VIEW.width;
    const y = cellNoise(i, 11, 5) * VIEW.height;
    ctx.fillStyle = `rgba(87,215,255,${0.05 + cellNoise(i, 3, 9) * 0.1})`;
    ctx.beginPath();
    ctx.arc(x, y, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawFloorCell(ctx, layout, cell, brightness) {
  const { cs, ox, oy } = layout;
  const x = ox + cell.x * cs;
  const y = oy + cell.y * cs;
  ctx.fillStyle = (cell.x + cell.y) % 2 === 0 ? PALETTE.floorA : PALETTE.floorB;
  ctx.fillRect(x, y, cs, cs);
  // Slate speckles and a worn centre stone, seeded per cell.
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  for (let i = 0; i < 3; i++) {
    const sx = x + cellNoise(cell.x, cell.y, i) * cs;
    const sy = y + cellNoise(cell.x, cell.y, i + 8) * cs;
    ctx.fillRect(sx, sy, 2.2, 2.2);
  }
  if (brightness < 1) {
    ctx.fillStyle = `rgba(5,7,16,${(1 - brightness) * 0.72})`;
    ctx.fillRect(x, y, cs, cs);
  }
}

function drawRockSegment(ctx, x, y, w, h, seedX, seedY, brightness) {
  ctx.fillStyle = PALETTE.rockDark;
  roundRect(ctx, x, y + 3, w, h, 5);
  ctx.fill();
  ctx.fillStyle = PALETTE.rock;
  roundRect(ctx, x, y, w, h - 3, 5);
  ctx.fill();
  ctx.fillStyle = PALETTE.rockTop;
  roundRect(ctx, x + 2, y + 1.5, Math.max(w - 4, 2), 3.5, 2);
  ctx.fill();
  // Chisel cracks.
  ctx.strokeStyle = 'rgba(16,20,40,0.55)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  const cx = x + w * (0.25 + cellNoise(seedX, seedY, 21) * 0.5);
  const cy = y + h * 0.3;
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + (cellNoise(seedX, seedY, 22) - 0.5) * 9, cy + h * 0.42);
  ctx.stroke();
  if (brightness < 1) {
    ctx.fillStyle = `rgba(5,7,16,${(1 - brightness) * 0.72})`;
    roundRect(ctx, x, y, w, h, 5);
    ctx.fill();
  }
}

function drawWalls(ctx, state, layout) {
  const { cs, ox, oy } = layout;
  const t = Math.max(9, cs * 0.3);
  for (const cell of state.mine.cells) {
    if (!isExplored(state, cell.x, cell.y)) continue;
    const d = lanternDistance(state, cell.x, cell.y);
    const brightness = d <= state.mine.fogRadius ? 1 : 0.42;
    const x = ox + cell.x * cs;
    const y = oy + cell.y * cs;
    if (cell.walls.n) drawRockSegment(ctx, x - 1, y - t / 2, cs + 2, t, cell.x, cell.y * 3, brightness);
    if (cell.walls.w) drawRockSegment(ctx, x - t / 2, y - 1, t, cs + 2, cell.x * 3, cell.y, brightness);
    if (cell.y === state.mine.rows - 1 && cell.walls.s) {
      drawRockSegment(ctx, x - 1, y + cs - t / 2, cs + 2, t, cell.x, cell.y * 3 + 1, brightness);
    }
    if (cell.x === state.mine.cols - 1 && cell.walls.e) {
      drawRockSegment(ctx, x + cs - t / 2, y - 1, t, cs + 2, cell.x * 3 + 1, cell.y, brightness);
    }
  }
}

function drawCrystalGem(ctx, px, py, size, now, hue) {
  const bob = Math.sin(now / 420 + px * 0.05) * size * 0.08;
  ctx.save();
  ctx.translate(px, py + bob);
  ctx.shadowColor = hue;
  ctx.shadowBlur = 14;
  ctx.fillStyle = hue;
  ctx.beginPath();
  ctx.moveTo(0, -size);
  ctx.lineTo(size * 0.62, -size * 0.1);
  ctx.lineTo(size * 0.34, size * 0.85);
  ctx.lineTo(-size * 0.34, size * 0.85);
  ctx.lineTo(-size * 0.62, -size * 0.1);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.moveTo(0, -size);
  ctx.lineTo(size * 0.3, -size * 0.05);
  ctx.lineTo(0, size * 0.5);
  ctx.lineTo(-size * 0.3, -size * 0.05);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawBrassKey(ctx, px, py, size, now) {
  const bob = Math.sin(now / 380) * size * 0.1;
  ctx.save();
  ctx.translate(px, py + bob);
  ctx.rotate(-0.5);
  ctx.shadowColor = PALETTE.amber;
  ctx.shadowBlur = 18;
  ctx.strokeStyle = '#ffd166';
  ctx.fillStyle = '#ffd166';
  ctx.lineWidth = size * 0.22;
  ctx.beginPath();
  ctx.arc(-size * 0.55, 0, size * 0.42, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-size * 0.15, 0);
  ctx.lineTo(size * 0.95, 0);
  ctx.stroke();
  ctx.fillRect(size * 0.55, 0, size * 0.2, size * 0.5);
  ctx.fillRect(size * 0.85, 0, size * 0.2, size * 0.68);
  ctx.restore();
}

function drawSpikePit(ctx, px, py, cs, sprung) {
  ctx.save();
  ctx.translate(px, py);
  ctx.fillStyle = '#0a0d1f';
  ctx.beginPath();
  ctx.ellipse(0, cs * 0.08, cs * 0.4, cs * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,84,112,0.5)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  const lift = sprung ? 0.45 : 1;
  for (let i = -1; i <= 1; i++) {
    const bx = i * cs * 0.24;
    ctx.fillStyle = sprung ? '#8b93b8' : '#c7cee8';
    ctx.beginPath();
    ctx.moveTo(bx - cs * 0.11, cs * 0.22);
    ctx.lineTo(bx, cs * 0.22 - cs * 0.52 * lift);
    ctx.lineTo(bx + cs * 0.11, cs * 0.22);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.danger;
    ctx.beginPath();
    ctx.moveTo(bx - cs * 0.045, cs * 0.22 - cs * 0.34 * lift);
    ctx.lineTo(bx, cs * 0.22 - cs * 0.52 * lift);
    ctx.lineTo(bx + cs * 0.045, cs * 0.22 - cs * 0.34 * lift);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawEmberDoor(ctx, state, layout, now) {
  const { cs } = layout;
  const { px, py } = cellCenter(layout, state.mine.door.x, state.mine.door.y);
  const w = cs * 0.94;
  const h = cs * 1.02;
  ctx.save();
  ctx.translate(px, py);
  if (state.doorOpen) {
    ctx.fillStyle = 'rgba(255,122,60,0.16)';
    roundRect(ctx, -w / 2, -h / 2, w, h, 8);
    ctx.fill();
    label(ctx, 'OPEN', 0, h / 2 + 15, 11, PALETTE.ember, 'center');
    ctx.restore();
    return;
  }
  ctx.shadowColor = PALETTE.ember;
  ctx.shadowBlur = 16 + Math.sin(now / 300) * 5;
  ctx.fillStyle = '#5a2b18';
  roundRect(ctx, -w / 2, -h / 2, w, h, 8);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#7c3c1e';
  for (let i = 0; i < 4; i++) {
    ctx.fillRect(-w / 2 + 4 + i * (w - 8) / 4, -h / 2 + 4, (w - 8) / 4 - 3, h - 8);
  }
  ctx.fillStyle = '#2b1608';
  ctx.fillRect(-w / 2, -4, w, 8);
  // Padlock.
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.arc(0, -2, 7, Math.PI, 0);
  ctx.stroke();
  ctx.fillStyle = '#ffd166';
  roundRect(ctx, -9, -3, 18, 15, 3);
  ctx.fill();
  ctx.fillStyle = '#5a2b18';
  ctx.beginPath();
  ctx.arc(0, 3, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(-1.6, 3, 3.2, 6);
  ctx.fillStyle = 'rgba(20,10,4,0.82)';
  roundRect(ctx, -30, h / 2 + 3, 60, 17, 8);
  ctx.fill();
  label(ctx, 'LOCKED', 0, h / 2 + 16, 11, '#ffb054', 'center', 800);
  ctx.restore();
}

function drawExitPortal(ctx, state, layout, now) {
  const { cs } = layout;
  const { px, py } = cellCenter(layout, state.mine.exit.x, state.mine.exit.y);
  ctx.save();
  ctx.translate(px, py);
  const pulse = 0.75 + Math.sin(now / 340) * 0.25;
  ctx.shadowColor = PALETTE.teal;
  ctx.shadowBlur = 26 * pulse;
  const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, cs * 0.55);
  grad.addColorStop(0, '#d8fff4');
  grad.addColorStop(0.45, PALETTE.teal);
  grad.addColorStop(1, 'rgba(46,230,200,0.08)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(0, 0, cs * 0.4, cs * 0.52, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#baffec';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.ellipse(0, 0, cs * 0.4, cs * 0.52, 0, 0, Math.PI * 2);
  ctx.stroke();
  // Up-arrow: the way out, readable at a glance.
  ctx.fillStyle = '#06382e';
  ctx.beginPath();
  ctx.moveTo(0, -cs * 0.3);
  ctx.lineTo(cs * 0.17, -cs * 0.05);
  ctx.lineTo(cs * 0.07, -cs * 0.05);
  ctx.lineTo(cs * 0.07, cs * 0.3);
  ctx.lineTo(-cs * 0.07, cs * 0.3);
  ctx.lineTo(-cs * 0.07, -cs * 0.05);
  ctx.lineTo(-cs * 0.17, -cs * 0.05);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  const labelY = state.mine.exit.y === 0 ? py + cs * 0.78 : py - cs * 0.62;
  label(ctx, 'EXIT', px, labelY, 14, PALETTE.teal, 'center', 800);
}

function drawItems(ctx, state, layout, now) {
  const { cs } = layout;
  for (const key of state.mine.gems) {
    if (state.gemsTaken.has(key)) continue;
    const [x, y] = key.split(',').map(Number);
    if (!isExplored(state, x, y)) continue;
    const { px, py } = cellCenter(layout, x, y);
    const near = lanternDistance(state, x, y) <= state.mine.fogRadius;
    ctx.globalAlpha = near ? 1 : 0.45;
    drawCrystalGem(ctx, px, py, cs * 0.3, now + x * 130 + y * 70, PALETTE.crystal);
    ctx.globalAlpha = 1;
  }
  for (const key of state.mine.traps) {
    const [x, y] = key.split(',').map(Number);
    if (!isExplored(state, x, y)) continue;
    const { px, py } = cellCenter(layout, x, y);
    const near = lanternDistance(state, x, y) <= state.mine.fogRadius;
    ctx.globalAlpha = near ? 1 : 0.5;
    drawSpikePit(ctx, px, py, cs, state.trapsSprung.has(key));
    ctx.globalAlpha = 1;
  }
  const kc = state.mine.keyCell;
  if (!state.hasKey && isExplored(state, kc.x, kc.y)) {
    const { px, py } = cellCenter(layout, kc.x, kc.y);
    drawBrassKey(ctx, px, py, cs * 0.42, now);
    label(ctx, 'KEY', px, py - cs * 0.58, 12, '#ffd166', 'center', 800);
  }
  if (isExplored(state, state.mine.door.x, state.mine.door.y)) drawEmberDoor(ctx, state, layout, now);
  if (isExplored(state, state.mine.exit.x, state.mine.exit.y)) drawExitPortal(ctx, state, layout, now);
  // Start shaft marker.
  const s = cellCenter(layout, state.mine.start.x, state.mine.start.y);
  label(ctx, 'START', s.px, s.py + cs * 0.62, 10, PALETTE.muted, 'center');
}

function drawFog(ctx, state, layout) {
  const { cs, ox, oy } = layout;
  for (const cell of state.mine.cells) {
    if (isExplored(state, cell.x, cell.y)) continue;
    const x = ox + cell.x * cs;
    const y = oy + cell.y * cs;
    ctx.fillStyle = PALETTE.fog;
    ctx.fillRect(x, y, cs, cs);
    // Buried rock hints so the dark still reads as solid mine, not void.
    if (cellNoise(cell.x, cell.y, 31) > 0.55) {
      ctx.fillStyle = 'rgba(90,102,160,0.13)';
      ctx.beginPath();
      ctx.ellipse(
        x + cs * (0.3 + cellNoise(cell.x, cell.y, 32) * 0.4),
        y + cs * (0.3 + cellNoise(cell.x, cell.y, 33) * 0.4),
        cs * 0.22, cs * 0.14, cellNoise(cell.x, cell.y, 34) * 3, 0, Math.PI * 2,
      );
      ctx.fill();
    }
  }
  // Warm lantern falloff over the visible ring.
  const p = cellCenter(layout, state.player.px, state.player.py);
  const r = state.mine.fogRadius * cs;
  const glow = ctx.createRadialGradient(p.px, p.py, cs * 0.4, p.px, p.py, r);
  glow.addColorStop(0, 'rgba(255,176,84,0.20)');
  glow.addColorStop(0.7, 'rgba(255,150,60,0.07)');
  glow.addColorStop(1, 'rgba(255,140,50,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(FIELD.x, FIELD.y, FIELD.w, FIELD.h);
}

function drawMiner(ctx, state, layout, now) {
  const { cs } = layout;
  const { px, py } = cellCenter(layout, state.player.px, state.player.py);
  const moving = state.player.moving;
  const bob = moving ? Math.abs(Math.sin(now / 95)) * cs * 0.07 : Math.sin(now / 600) * cs * 0.02;
  const hurt = state.hurtUntil && now < state.hurtUntil;
  ctx.save();
  ctx.translate(px, py - bob);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(0, cs * 0.36 + bob, cs * 0.3, cs * 0.11, 0, 0, Math.PI * 2);
  ctx.fill();
  // Coat.
  ctx.fillStyle = hurt ? '#ff8fa5' : '#e4572e';
  roundRect(ctx, -cs * 0.24, -cs * 0.02, cs * 0.48, cs * 0.4, cs * 0.14);
  ctx.fill();
  ctx.fillStyle = '#b93f1d';
  ctx.fillRect(-cs * 0.24, cs * 0.24, cs * 0.48, cs * 0.07);
  // Head.
  ctx.fillStyle = '#f2c094';
  ctx.beginPath();
  ctx.arc(0, -cs * 0.2, cs * 0.24, 0, Math.PI * 2);
  ctx.fill();
  // Eyes look toward travel.
  const look = { north: [0, -2], south: [0, 2], east: [3, 0], west: [-3, 0] }[state.player.face] || [0, 0];
  ctx.fillStyle = '#23203a';
  ctx.beginPath();
  ctx.arc(-cs * 0.09 + look[0], -cs * 0.18 + look[1], cs * 0.035, 0, Math.PI * 2);
  ctx.arc(cs * 0.09 + look[0], -cs * 0.18 + look[1], cs * 0.035, 0, Math.PI * 2);
  ctx.fill();
  // Helmet + lamp.
  ctx.fillStyle = '#ffb054';
  ctx.beginPath();
  ctx.arc(0, -cs * 0.26, cs * 0.27, Math.PI, 0);
  ctx.fill();
  ctx.fillRect(-cs * 0.31, -cs * 0.28, cs * 0.62, cs * 0.07);
  ctx.shadowColor = '#ffd166';
  ctx.shadowBlur = 16;
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath();
  ctx.arc(0, -cs * 0.44, cs * 0.085, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  // Lantern in hand.
  const side = state.player.face === 'west' ? -1 : 1;
  ctx.strokeStyle = '#8a5a2b';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(side * cs * 0.24, cs * 0.08);
  ctx.lineTo(side * cs * 0.38, cs * 0.2);
  ctx.stroke();
  ctx.shadowColor = PALETTE.amber;
  ctx.shadowBlur = 18;
  ctx.fillStyle = '#ffd166';
  roundRect(ctx, side * cs * 0.38 - cs * 0.09, cs * 0.18, cs * 0.18, cs * 0.24, 3);
  ctx.fill();
  ctx.restore();
}

function drawParticles(ctx, state, layout) {
  for (const p of state.particles) {
    const { px, py } = cellCenter(layout, p.x, p.y);
    ctx.globalAlpha = Math.max(p.life, 0);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(px, py, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** Labelled edge arrows: the exit (and the key, until held) are always
 *  marked, even through fog — finding the route is the game, not guessing
 *  which way the goal lies. */
function drawEdgeBeacons(ctx, state, layout, now) {
  const targets = [];
  if (!state.hasKey) targets.push({ cell: state.mine.keyCell, text: 'KEY', color: '#ffd166' });
  targets.push({ cell: state.mine.exit, text: 'EXIT', color: PALETTE.teal });
  const p = cellCenter(layout, state.player.px, state.player.py);
  for (const target of targets) {
    const t = cellCenter(layout, target.cell.x, target.cell.y);
    const dx = t.px - p.px;
    const dy = t.py - p.py;
    const dist = Math.hypot(dx, dy);
    if (dist < layout.cs * 2.2) continue;
    // No beacon when the goal itself is already lit by the lantern.
    if (isExplored(state, target.cell.x, target.cell.y)
      && lanternDistance(state, target.cell.x, target.cell.y) <= state.mine.fogRadius) continue;
    const reach = Math.min(dist - layout.cs * 1.1, 150);
    const bx = p.px + (dx / dist) * reach;
    const by = p.py + (dy / dist) * reach;
    const pulse = 0.65 + Math.sin(now / 280) * 0.35;
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(Math.atan2(dy, dx));
    ctx.globalAlpha = pulse;
    ctx.fillStyle = target.color;
    ctx.beginPath();
    ctx.moveTo(13, 0);
    ctx.lineTo(-6, -8);
    ctx.lineTo(-2, 0);
    ctx.lineTo(-6, 8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.globalAlpha = 1;
    label(ctx, target.text, bx, by - 14, 11, target.color, 'center', 800);
  }
}

function drawTopBar(ctx, state) {
  label(ctx, 'EMBERDEEP', FIELD.x + 2, 44, 30, PALETTE.ink, 'left', 800);
  label(ctx, 'the crystal mine maze', FIELD.x + 196, 44, 15, PALETTE.amber, 'left', 700);
  // Objective banner pill.
  const text = state.bannerText;
  ctx.font = `700 16px ${DISPLAY}`;
  const w = ctx.measureText(text).width + 44;
  const x = FIELD.x + FIELD.w - w;
  roundRect(ctx, x, 18, w, 40, 20);
  ctx.fillStyle = 'rgba(255,122,60,0.16)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,176,84,0.65)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  label(ctx, text, x + w / 2, 44, 16, '#ffd9a8', 'center', 700);
}

function drawMinimap(ctx, state) {
  const x = HUD.x + 20;
  const y = 398;
  const w = HUD.w - 40;
  const h = 164;
  label(ctx, 'MAP — fills as you explore', x, y - 10, 13, PALETTE.muted);
  panelBox(ctx, x, y, w, h, '#0d1126');
  const cs = Math.min(w / state.mine.cols, h / state.mine.rows);
  const ox = x + (w - cs * state.mine.cols) / 2;
  const oy = y + (h - cs * state.mine.rows) / 2;
  for (const cell of state.mine.cells) {
    if (!isExplored(state, cell.x, cell.y)) continue;
    ctx.fillStyle = '#2c3a6e';
    ctx.fillRect(ox + cell.x * cs, oy + cell.y * cs, cs, cs);
  }
  ctx.strokeStyle = 'rgba(160,175,230,0.75)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  for (const cell of state.mine.cells) {
    if (!isExplored(state, cell.x, cell.y)) continue;
    const cx = ox + cell.x * cs;
    const cy = oy + cell.y * cs;
    if (cell.walls.n) { ctx.moveTo(cx, cy); ctx.lineTo(cx + cs, cy); }
    if (cell.walls.w) { ctx.moveTo(cx, cy); ctx.lineTo(cx, cy + cs); }
    if (cell.y === state.mine.rows - 1 && cell.walls.s) { ctx.moveTo(cx, cy + cs); ctx.lineTo(cx + cs, cy + cs); }
    if (cell.x === state.mine.cols - 1 && cell.walls.e) { ctx.moveTo(cx + cs, cy); ctx.lineTo(cx + cs, cy + cs); }
  }
  ctx.stroke();
  const dot = (cell, color, r) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(ox + (cell.x + 0.5) * cs, oy + (cell.y + 0.5) * cs, r, 0, Math.PI * 2);
    ctx.fill();
  };
  if (isExplored(state, state.mine.door.x, state.mine.door.y)) dot(state.mine.door, PALETTE.ember, 4);
  if (isExplored(state, state.mine.exit.x, state.mine.exit.y)) {
    dot(state.mine.exit, PALETTE.teal, 5);
    const exitLabelY = state.mine.exit.y === 0
      ? oy + (state.mine.exit.y + 1) * cs + 11
      : oy + state.mine.exit.y * cs - 4;
    label(ctx, 'EXIT', ox + (state.mine.exit.x + 0.5) * cs, exitLabelY, 10, PALETTE.teal, 'center', 800);
  }
  if (!state.hasKey && isExplored(state, state.mine.keyCell.x, state.mine.keyCell.y)) {
    dot(state.mine.keyCell, '#ffd166', 4);
  }
  // Miner dot with a white ring so it never gets lost on the map.
  const px = ox + (state.player.px + 0.5) * cs;
  const py = oy + (state.player.py + 0.5) * cs;
  ctx.fillStyle = PALETTE.amber;
  ctx.beginPath();
  ctx.arc(px, py, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  const exploredShare = Math.round((state.explored.size / state.mine.cells.length) * 100);
  label(ctx, `${exploredShare}% explored`, x + w, y - 10, 13, PALETTE.teal, 'right');
}

function drawHud(ctx, state) {
  panelBox(ctx, HUD.x, HUD.y, HUD.w, HUD.h);
  const x = HUD.x + 20;
  const right = HUD.x + HUD.w - 20;
  label(ctx, `LEVEL ${state.level}  ·  DAILY MINE ${state.seedLabel}`, x, 48, 14, PALETTE.amber);
  // Timer + par.
  label(ctx, 'TIME', x, 82, 13, PALETTE.muted);
  label(ctx, `PAR ${formatTime(state.mine.parSeconds)}`, right, 82, 13, PALETTE.muted, 'right');
  ctx.fillStyle = state.elapsed > state.mine.parSeconds ? PALETTE.danger : PALETTE.ink;
  ctx.font = `700 44px ${MONO}`;
  ctx.textAlign = 'left';
  ctx.fillText(formatTime(state.elapsed), x, 126);
  // Score.
  label(ctx, 'SCORE', x, 162, 13, PALETTE.muted);
  ctx.fillStyle = PALETTE.teal;
  ctx.font = `700 38px ${MONO}`;
  ctx.fillText(String(state.score).padStart(5, '0'), x, 202);
  // Steps / gems / hearts row.
  label(ctx, 'STEPS', x, 238, 12, PALETTE.muted);
  label(ctx, 'GEMS', x + 108, 238, 12, PALETTE.muted);
  label(ctx, 'HEARTS', x + 208, 238, 12, PALETTE.muted);
  ctx.font = `700 26px ${MONO}`;
  ctx.fillStyle = PALETTE.ink;
  ctx.fillText(String(state.steps), x, 268);
  ctx.fillStyle = PALETTE.crystal;
  ctx.fillText(`${state.gemsGot}/${state.mine.gems.size}`, x + 108, 268);
  ctx.font = `700 24px ${DISPLAY}`;
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i < state.hearts ? PALETTE.danger : '#3a4066';
    ctx.fillText('♥', x + 208 + i * 30, 268);
  }
  // Key status + objective checklist.
  label(ctx, state.hasKey ? '🗝 BRASS KEY — in hand' : '🗝 BRASS KEY — not yet found',
    x, 300, 15, state.hasKey ? '#ffd166' : PALETTE.muted);
  const goals = [
    { done: state.hasKey, text: 'Find the brass key' },
    { done: state.doorOpen, text: 'Unlock the ember door' },
    { done: state.mode === 'win', text: 'Reach the EXIT portal' },
  ];
  goals.forEach((goal, i) => {
    label(ctx, `${goal.done ? '☑' : '☐'} ${goal.text}`, x, 326 + i * 21, 14,
      goal.done ? PALETTE.teal : PALETTE.muted);
  });
  drawMinimap(ctx, state);
  // Controls + D-pad.
  label(ctx, 'WASD / arrows — move', x, 592, 14, PALETTE.muted);
  label(ctx, 'Click a tunnel — walk there', x, 614, 14, PALETTE.muted);
  label(ctx, 'R restart · M mute', x, 636, 14, PALETTE.muted);
  label(ctx, 'Gems +50 · spikes −150 & ♥', x, 658, 13, PALETTE.amber);
  for (const btn of dpadButtons()) {
    roundRect(ctx, btn.x, btn.y, btn.w, btn.h, 10);
    ctx.fillStyle = state.pressedDir === btn.dir ? 'rgba(255,176,84,0.45)' : 'rgba(46,56,98,0.85)';
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    label(ctx, btn.label, btn.x + btn.w / 2, btn.y + btn.h / 2 + 7, 18, PALETTE.ink, 'center');
  }
}

function drawTitleOverlay(ctx, state, now) {
  ctx.fillStyle = 'rgba(6,8,18,0.62)';
  roundRect(ctx, FIELD.x, FIELD.y, FIELD.w, FIELD.h, 16);
  ctx.fill();
  const cx = FIELD.x + FIELD.w / 2;
  label(ctx, 'EMBERDEEP', cx, 218, 84, PALETTE.ink, 'center', 800);
  label(ctx, 'THE CRYSTAL MINE MAZE', cx, 256, 22, PALETTE.amber, 'center', 800);
  label(ctx, 'Your lantern shows only a few tunnels. The map fills as you explore.', cx, 300, 18, '#d8def5', 'center', 600);
  const lines = [
    '🗝  Find the brass key — the ember door before the EXIT is locked',
    '◆  Crystal gems +50 each, hidden in dead ends worth the detour',
    '▲  Spike pits cost a heart and 150 points — loop around them',
    '◷  Beat par time for a bonus. Every day, a new mine; every level, deeper',
  ];
  lines.forEach((line, i) => label(ctx, line, cx, 352 + i * 34, 17, '#c3cbec', 'center', 600));
  const pulse = 0.75 + Math.sin(now / 320) * 0.25;
  ctx.globalAlpha = pulse;
  roundRect(ctx, cx - 210, 512, 420, 58, 29);
  ctx.fillStyle = PALETTE.ember;
  ctx.fill();
  ctx.globalAlpha = 1;
  label(ctx, 'PRESS ENTER OR CLICK TO DESCEND', cx, 549, 19, '#fff7ea', 'center', 800);
  label(ctx, `Daily mine ${state.seedLabel} · Level ${state.level} · ${state.mine.cols}×${state.mine.rows} tunnels · par ${formatTime(state.mine.parSeconds)}`,
    cx, 606, 15, PALETTE.muted, 'center', 600);
}

function drawEndOverlay(ctx, state, now) {
  const won = state.mode === 'win';
  ctx.fillStyle = 'rgba(6,8,18,0.66)';
  roundRect(ctx, FIELD.x, FIELD.y, FIELD.w, FIELD.h, 16);
  ctx.fill();
  const cx = FIELD.x + FIELD.w / 2;
  const cardW = 520;
  const cardX = cx - cardW / 2;
  panelBox(ctx, cardX, 150, cardW, 430, 'rgba(20,26,48,0.97)');
  label(ctx, won ? 'YOU ESCAPED THE DEEP!' : 'THE MINE KEEPS YOU…', cx, 216, 38,
    won ? PALETTE.teal : PALETTE.danger, 'center', 800);
  label(ctx, won
    ? `Level ${state.level} cleared — the portal spits you into daylight.`
    : 'Three spike pits were one too many. The lantern gutters out.',
  cx, 248, 16, '#c3cbec', 'center', 600);
  if (won && state.breakdown) {
    const b = state.breakdown;
    const rows = [
      ['Time', formatTime(state.elapsed)],
      ['Steps', String(state.steps)],
      [`Gems  ${state.gemsGot} × 50`, `+${b.gemPoints}`],
      ['Spike pits', b.trapPenalty ? `−${b.trapPenalty}` : '0'],
      ['Par-time bonus', `+${b.timeBonus}`],
      ['Escape bonus', `+${b.escapeBonus}`],
    ];
    rows.forEach(([name, value], i) => {
      const y = 292 + i * 34;
      label(ctx, name, cardX + 56, y, 17, PALETTE.muted);
      ctx.font = `700 19px ${MONO}`;
      ctx.fillStyle = PALETTE.ink;
      ctx.textAlign = 'right';
      ctx.fillText(value, cardX + cardW - 56, y);
    });
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.beginPath();
    ctx.moveTo(cardX + 56, 292 + rows.length * 34 - 22);
    ctx.lineTo(cardX + cardW - 56, 292 + rows.length * 34 - 22);
    ctx.stroke();
    label(ctx, 'FINAL SCORE', cardX + 56, 292 + rows.length * 34 + 16, 18, PALETTE.amber);
    ctx.font = `700 34px ${MONO}`;
    ctx.fillStyle = PALETTE.teal;
    ctx.textAlign = 'right';
    ctx.fillText(String(state.score), cardX + cardW - 56, 292 + rows.length * 34 + 18);
    const stars = '★'.repeat(b.stars) + '☆'.repeat(3 - b.stars);
    label(ctx, stars, cx, 292 + rows.length * 34 + 58, 30, '#ffd166', 'center');
  } else {
    label(ctx, `Score ${state.score} · ${state.steps} steps · ${formatTime(state.elapsed)}`, cx, 320, 20, PALETTE.ink, 'center', 700);
  }
  const pulse = 0.78 + Math.sin(now / 320) * 0.22;
  ctx.globalAlpha = pulse;
  label(ctx, won ? 'ENTER — descend to the next level   ·   R — replay this mine'
    : 'ENTER / R — try this mine again', cx, 622, 17, '#ffd9a8', 'center', 800);
  ctx.globalAlpha = 1;
}

/** Draw one whole frame: backdrop, mine, fog, miner, HUD, overlays. */
export function drawGame(ctx, state, now) {
  const layout = layoutFor(state.mine);
  drawBackdrop(ctx);
  panelBox(ctx, FIELD.x - 6, FIELD.y - 6, FIELD.w + 12, FIELD.h + 12, '#0d1126');
  ctx.save();
  roundRect(ctx, FIELD.x, FIELD.y, FIELD.w, FIELD.h, 12);
  ctx.clip();
  if (state.shake > 0) {
    ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
  }
  for (const cell of state.mine.cells) {
    if (!isExplored(state, cell.x, cell.y)) continue;
    const d = lanternDistance(state, cell.x, cell.y);
    drawFloorCell(ctx, layout, cell, d <= state.mine.fogRadius ? 1 : 0.42);
  }
  drawFog(ctx, state, layout);
  drawItems(ctx, state, layout, now);
  drawWalls(ctx, state, layout);
  drawParticles(ctx, state, layout);
  drawMiner(ctx, state, layout, now);
  if (state.mode === 'play') drawEdgeBeacons(ctx, state, layout, now);
  if (state.flashRed > 0) {
    ctx.fillStyle = `rgba(255,60,90,${state.flashRed * 0.22})`;
    ctx.fillRect(FIELD.x, FIELD.y, FIELD.w, FIELD.h);
  }
  ctx.restore();
  drawTopBar(ctx, state);
  drawHud(ctx, state);
  if (state.mode === 'title') drawTitleOverlay(ctx, state, now);
  if (state.mode === 'win' || state.mode === 'lose') drawEndOverlay(ctx, state, now);
}
