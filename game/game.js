// Lantern Maze: game state, levels, movement, wisps, scoring.
// The bearer carries a lantern through a dark labyrinth, gathering
// embers, finding the key where a gate bars the way, and reaching
// the glowing exit before the run's time eats the bonus.

import { generateMaze, findPath, farthestCell, makeRandom } from './maze.js';
import { drawScene, drawMinimap, cellKey } from './render.js';
import { bindInput } from './input.js';
import * as sound from './audio.js';

const CELL = 36;
const STEP_MS = 120;
const WISP_MS = 430;

const LEVELS = [
  { cols: 13, rows: 13, wisps: 1, embers: 5, key: false, par: 75 },
  { cols: 17, rows: 17, wisps: 2, embers: 7, key: true, par: 140 },
  { cols: 21, rows: 21, wisps: 3, embers: 9, key: true, par: 210 },
];

const params = new URLSearchParams(location.search);
const RUN_SEED = Number.parseInt(params.get('seed') ?? '', 10) || (Date.now() % 100000);

const view = document.getElementById('view');
const mapView = document.getElementById('map');
const ctx = view.getContext('2d');
const mctx = mapView.getContext('2d');
const overlay = document.getElementById('overlay');
const ovTitle = document.getElementById('ovTitle');
const ovText = document.getElementById('ovText');
const ovBtn = document.getElementById('ovBtn');
const hud = {
  time: document.getElementById('hudTime'),
  steps: document.getElementById('hudSteps'),
  embers: document.getElementById('hudEmbers'),
  level: document.getElementById('hudLevel'),
  score: document.getElementById('hudScore'),
  burst: document.getElementById('hudBurst'),
  msg: document.getElementById('msg'),
};

const state = {
  walls: [],
  cols: 0,
  rows: 0,
  cell: CELL,
  player: { x: 0, y: 0, px: 0, py: 0 },
  exit: { x: 0, y: 0 },
  gate: null,
  gateOpen: false,
  embers: [],
  key: null,
  wisps: [],
  explored: new Set(),
  pathPreview: [],
  burstActive: false,
  burstUntil: 0,
  burstCharges: 2,
  shakeUntil: 0,
  status: 'title',
  level: 0,
  steps: 0,
  embersGot: 0,
  levelsCleared: 0,
  score: 0,
  elapsed: 0,
  levelStartedAt: 0,
  runStartedAt: 0,
  invulnerableUntil: 0,
  hoverCell: null,
};

let moveQueue = [];
let moving = null; // {fromX, fromY, toX, toY, startedAt}
let wispTimer = 0;
let lastFrame = 0;

function openSides(walls, x, y) {
  const w = walls[y][x];
  let n = 0;
  if (!w.n) n++;
  if (!w.e) n++;
  if (!w.s) n++;
  if (!w.w) n++;
  return n;
}

function blockedCell(x, y) {
  if (state.gate && !state.gateOpen && x === state.gate.x && y === state.gate.y) return true;
  return false;
}

function markExplored(x, y) {
  state.explored.add(cellKey(x, y));
  const w = state.walls[y][x];
  if (!w.n && y > 0) state.explored.add(cellKey(x, y - 1));
  if (!w.s && y < state.rows - 1) state.explored.add(cellKey(x, y + 1));
  if (!w.w && x > 0) state.explored.add(cellKey(x - 1, y));
  if (!w.e && x < state.cols - 1) state.explored.add(cellKey(x + 1, y));
}

function buildLevel(index) {
  const cfg = LEVELS[index];
  const rand = makeRandom(RUN_SEED + index * 101);
  const walls = generateMaze(cfg.cols, cfg.rows, RUN_SEED + index * 101);
  const start = { x: 0, y: 0 };
  const { cell: exitCell } = farthestCell(walls, cfg.cols, cfg.rows, start);
  const solution = findPath(walls, cfg.cols, cfg.rows, start, exitCell, null);

  state.walls = walls;
  state.cols = cfg.cols;
  state.rows = cfg.rows;
  state.exit = exitCell;
  state.explored = new Set();
  state.pathPreview = [];
  state.gateOpen = false;
  state.burstCharges = 2;
  state.burstActive = false;
  moveQueue = [];
  moving = null;

  // The gate bars a cell partway along the only short route out.
  state.gate = null;
  if (cfg.key && solution.length > 6) {
    const at = solution[Math.floor(solution.length * 0.6)];
    state.gate = { x: at.x, y: at.y };
  }

  // The key hides in a dead end off the short route.
  state.key = null;
  if (cfg.key) {
    const onRoute = new Set(solution.map((c) => cellKey(c.x, c.y)));
    const deadEnds = [];
    for (let y = 0; y < cfg.rows; y++) {
      for (let x = 0; x < cfg.cols; x++) {
        if (openSides(walls, x, y) !== 1) continue;
        if (x === 0 && y === 0) continue;
        if (x === exitCell.x && y === exitCell.y) continue;
        if (state.gate && x === state.gate.x && y === state.gate.y) continue;
        if (onRoute.has(cellKey(x, y))) continue;
        deadEnds.push({ x, y });
      }
    }
    const spot = deadEnds[Math.floor(rand() * deadEnds.length)] ?? { x: cfg.cols - 1, y: 0 };
    state.key = { x: spot.x, y: spot.y, taken: false };
  }

  // Embers gather in corners and dead ends, away from the start.
  const taken = new Set([cellKey(0, 0), cellKey(exitCell.x, exitCell.y)]);
  if (state.gate) taken.add(cellKey(state.gate.x, state.gate.y));
  if (state.key) taken.add(cellKey(state.key.x, state.key.y));
  const spots = [];
  for (let y = 0; y < cfg.rows; y++) {
    for (let x = 0; x < cfg.cols; x++) {
      if (taken.has(cellKey(x, y))) continue;
      spots.push({ x, y, dead: openSides(walls, x, y) === 1 });
    }
  }
  spots.sort(() => rand() - 0.5);
  spots.sort((a, b) => (b.dead ? 1 : 0) - (a.dead ? 1 : 0));
  state.embers = spots.slice(0, cfg.embers).map((c) => ({ x: c.x, y: c.y, taken: false }));

  // Wisps haunt the corridors, far from the entrance.
  state.wisps = [];
  for (let i = 0; i < cfg.wisps; i++) {
    let spot = { x: 1, y: 1 };
    for (let tries = 0; tries < 60; tries++) {
      const x = Math.floor(rand() * cfg.cols);
      const y = Math.floor(rand() * cfg.rows);
      if (Math.abs(x) + Math.abs(y) < 5) continue;
      if (x === exitCell.x && y === exitCell.y) continue;
      if (taken.has(cellKey(x, y))) continue;
      spot = { x, y };
      break;
    }
    state.wisps.push({
      x: spot.x,
      y: spot.y,
      px: spot.x * CELL,
      py: spot.y * CELL,
      phase: rand() * Math.PI * 2,
      path: [],
      pathI: 0,
      fromX: spot.x,
      fromY: spot.y,
      startedAt: 0,
    });
  }

  state.player = { x: 0, y: 0, px: 0, py: 0 };
  markExplored(0, 0);
  view.width = cfg.cols * CELL;
  view.height = cfg.rows * CELL;
  state.level = index;
  state.levelStartedAt = performance.now();
}

function fmtTime(ms) {
  const total = Math.floor(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function liveScore() {
  return state.embersGot * 100 + state.levelsCleared * 250;
}

function updateHud() {
  hud.time.textContent = fmtTime(state.elapsed);
  hud.steps.textContent = String(state.steps);
  hud.embers.textContent = `${state.embersGot}/${state.embers.length}`;
  hud.level.textContent = `${state.level + 1}/${LEVELS.length}`;
  hud.score.textContent = String(liveScore());
  hud.burst.textContent = state.burstCharges > 0 ? `✦ ${state.burstCharges}` : '✦ —';
}

function say(text) {
  hud.msg.textContent = text;
}

function showOverlay(title, text, button) {
  ovTitle.textContent = title;
  ovText.textContent = text;
  ovBtn.textContent = button;
  overlay.classList.remove('hidden');
}

function hideOverlay() {
  overlay.classList.add('hidden');
}

function queueStep(nx, ny) {
  moveQueue.push({ x: nx, y: ny });
}

function arrive() {
  const p = state.player;
  state.steps++;
  markExplored(p.x, p.y);
  sound.playStep();
  for (const w of state.wisps) {
    if (w.x === p.x && w.y === p.y) wispHit(performance.now());
  }
  for (const e of state.embers) {
    if (!e.taken && e.x === p.x && e.y === p.y) {
      e.taken = true;
      state.embersGot++;
      sound.playEmber();
      say('An ember joins your light.');
    }
  }
  if (state.key && !state.key.taken && state.key.x === p.x && state.key.y === p.y) {
    state.key.taken = true;
    state.gateOpen = true;
    sound.playKey();
    say('The golden key turns — the gate stands open.');
  }
  if (p.x === state.exit.x && p.y === state.exit.y) {
    finishLevel();
  }
}

function finishLevel() {
  const levelTime = performance.now() - state.levelStartedAt;
  const par = LEVELS[state.level].par * 1000;
  const bonus = Math.max(0, Math.floor((par - levelTime) / 1000)) * 5;
  state.score += bonus;
  state.levelsCleared++;
  sound.playWin();
  if (state.level === LEVELS.length - 1) {
    state.status = 'won';
    const total = liveScore() + state.score;
    showOverlay(
      'The maze lets you out.',
      `Every ember gathered, every gate opened. Final score ${total} in ${fmtTime(state.elapsed)} over ${state.steps} steps.`,
      'Play again',
    );
  } else {
    state.status = 'leveldone';
    showOverlay(
      `Level ${state.level + 1} cleared.`,
      `Time bonus +${bonus}. The next maze is bigger, and more wisps walk it.`,
      'Next level',
    );
  }
}

function wispHit(now) {
  if (now < state.invulnerableUntil) return;
  state.invulnerableUntil = now + 2000;
  state.shakeUntil = now + 350;
  state.elapsed += 10000;
  state.score = Math.max(0, state.score - 50);
  sound.playWisp();
  say('A wisp brushes your light: +10 seconds, −50 score.');
  for (const w of state.wisps) {
    w.x = Math.floor(Math.random() * state.cols);
    w.y = Math.floor(Math.random() * state.rows);
    w.px = w.x * CELL;
    w.py = w.y * CELL;
    w.path = [];
  }
}

function updateWisps(now) {
  if (state.status !== 'playing') return;
  const frozen = now < state.burstUntil;
  if (frozen) return;
  if (now - wispTimer < WISP_MS) return;
  wispTimer = now;
  for (const w of state.wisps) {
    if (w.pathI < w.path.length) {
      const next = w.path[w.pathI++];
      w.fromX = w.x;
      w.fromY = w.y;
      w.x = next.x;
      w.y = next.y;
      w.startedAt = now;
    } else {
      const target = { x: Math.floor(Math.random() * state.cols), y: Math.floor(Math.random() * state.rows) };
      w.path = findPath(state.walls, state.cols, state.rows, { x: w.x, y: w.y }, target, null);
      w.pathI = 0;
    }
    const t = Math.min(1, (now - w.startedAt) / WISP_MS);
    w.px = (w.fromX + (w.x - w.fromX) * t) * CELL;
    w.py = (w.fromY + (w.y - w.fromY) * t) * CELL;
    if (w.x === state.player.x && w.y === state.player.y) wispHit(now);
  }
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = lastFrame === 0 ? 0 : now - lastFrame;
  lastFrame = now;
  void dt;

  if (state.status === 'playing') {
    state.elapsed += 16.7;
    // Smooth the player between cells.
    if (!moving && moveQueue.length > 0) {
      const next = moveQueue.shift();
      moving = { fromX: state.player.x, fromY: state.player.y, toX: next.x, toY: next.y, startedAt: now };
    }
    if (moving) {
      const t = Math.min(1, (now - moving.startedAt) / STEP_MS);
      state.player.px = (moving.fromX + (moving.toX - moving.fromX) * t) * CELL;
      state.player.py = (moving.fromY + (moving.toY - moving.fromY) * t) * CELL;
      if (t >= 1) {
        state.player.x = moving.toX;
        state.player.y = moving.toY;
        state.player.px = moving.toX * CELL;
        state.player.py = moving.toY * CELL;
        moving = null;
        arrive();
      }
    }
    // Wisps glide between their cells too.
    for (const w of state.wisps) {
      const t = Math.min(1, (now - w.startedAt) / WISP_MS);
      w.px = (w.fromX + (w.x - w.fromX) * t) * CELL;
      w.py = (w.fromY + (w.y - w.fromY) * t) * CELL;
    }
    updateWisps(now);
    state.burstActive = now < state.burstUntil;
  }

  drawScene(ctx, state, now);
  drawMinimap(mctx, state, 200);
  updateHud();
}

function startRun() {
  state.steps = 0;
  state.embersGot = 0;
  state.levelsCleared = 0;
  state.score = 0;
  state.elapsed = 0;
  state.runStartedAt = performance.now();
  buildLevel(0);
  state.status = 'playing';
  hideOverlay();
  say('Find the glowing exit. The map fills as you explore.');
}

function onDirection(dx, dy) {
  if (state.status !== 'playing') return;
  // A fresh key press steers by hand and drops any clicked route.
  if (moveQueue.length > 0 && !moving) {
    moveQueue = [];
    state.pathPreview = [];
  }
  const from = moving
    ? { x: moving.toX, y: moving.toY }
    : { x: state.player.x, y: state.player.y };
  const nx = from.x + dx;
  const ny = from.y + dy;
  if (nx < 0 || nx >= state.cols || ny < 0 || ny >= state.rows) {
    sound.playBump();
    return;
  }
  const w = state.walls[from.y][from.x];
  if ((dx === 0 && dy === -1 && w.n) || (dx === 1 && w.e) || (dx === 0 && dy === 1 && w.s) || (dx === -1 && w.w)) {
    sound.playBump();
    return;
  }
  if (blockedCell(nx, ny)) {
    say('A golden gate bars the way — find the key first.');
    sound.playBump();
    return;
  }
  queueStep(nx, ny);
}

function onCellClick(px, py) {
  if (state.status !== 'playing') return;
  const tx = Math.floor(px / CELL);
  const ty = Math.floor(py / CELL);
  if (tx < 0 || tx >= state.cols || ty < 0 || ty >= state.rows) return;
  if (tx === state.player.x && ty === state.player.y) return;
  const from = moving ? { x: moving.toX, y: moving.toY } : { x: state.player.x, y: state.player.y };
  const path = findPath(state.walls, state.cols, state.rows, from, { x: tx, y: ty }, blockedCell);
  if (path.length === 0) {
    say('No open way there from here.');
    return;
  }
  moveQueue = path;
  state.pathPreview = path;
  if (path.length > 0) {
    const last = path[path.length - 1];
    if (last.x === state.exit.x && last.y === state.exit.y) say('Walking to the exit.');
  }
}

function onBurst() {
  if (state.status !== 'playing') return;
  if (state.burstCharges <= 0) {
    say('No lantern bursts left on this level.');
    return;
  }
  state.burstCharges--;
  state.burstUntil = performance.now() + 4000;
  state.burstActive = true;
  sound.playBurst();
  say('The lantern flares — the whole map shows, and the wisps freeze.');
}

function onActivate() {
  if (state.status === 'title') startRun();
  else if (state.status === 'leveldone') {
    buildLevel(state.level + 1);
    state.status = 'playing';
    hideOverlay();
    say('A bigger maze. Mind the wisps.');
  } else if (state.status === 'won') startRun();
}

function onMute() {
  sound.setMuted(!sound.isMuted());
  document.getElementById('muteBtn').textContent = sound.isMuted() ? '🔇 Sound off' : '🔊 Sound on';
}

bindInput(view, {
  onDirection,
  onBurst,
  onActivate,
  onMute,
  onRestart() {
    if (state.status !== 'title') startRun();
  },
  onCellClick,
  onHover(px, py) {
    const tx = Math.floor(px / CELL);
    const ty = Math.floor(py / CELL);
    state.hoverCell = tx >= 0 && tx < state.cols && ty >= 0 && ty < state.rows ? { x: tx, y: ty } : null;
  },
});

ovBtn.addEventListener('click', onActivate);
document.getElementById('restartBtn').addEventListener('click', () => {
  startRun();
});
document.getElementById('muteBtn').addEventListener('click', onMute);

buildLevel(0);
showOverlay(
  'Lantern Maze',
  'Carry your lantern out of the dark. Gather embers, find the key where a gate bars the way, and dodge the wisps. Keyboard: WASD or arrows. Mouse: click a corridor to walk there. Space: lantern burst.',
  'Light the lantern',
);
updateHud();
requestAnimationFrame(frame);

// A small handle for play-testing: the route from the bearer to a
// cell, as one step per cell, through open passages.
window.__lantern = {
  state,
  pathTo(x, y) {
    const from = moving ? { x: moving.toX, y: moving.toY } : { x: state.player.x, y: state.player.y };
    const path = findPath(state.walls, state.cols, state.rows, from, { x, y }, blockedCell);
    const dirs = [];
    let prev = from;
    for (const step of path) {
      dirs.push({ dx: step.x - prev.x, dy: step.y - prev.y });
      prev = step;
    }
    return dirs;
  },
};
