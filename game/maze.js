// Seeded random numbers and maze generation for Lantern Maze.
// Every maze is built from one integer seed, so the same seed always
// grows the same labyrinth. The generator carves passages with a
// recursive backtracker, then knocks a few extra walls down so the
// maze holds loops and more than one way around.

export function makeRandom(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A maze is a grid of cells. Each cell is open on four sides; a wall
// stands between two neighbours until the carver removes it.
export function generateMaze(cols, rows, seed) {
  const rand = makeRandom(seed);
  const walls = [];
  for (let y = 0; y < rows; y++) {
    const row = [];
    for (let x = 0; x < cols; x++) row.push({ n: true, e: true, s: true, w: true, seen: false });
    walls.push(row);
  }
  const stack = [{ x: 0, y: 0 }];
  walls[0][0].seen = true;
  const dirs = [
    { dx: 0, dy: -1, here: 'n', there: 's' },
    { dx: 1, dy: 0, here: 'e', there: 'w' },
    { dx: 0, dy: 1, here: 's', there: 'n' },
    { dx: -1, dy: 0, here: 'w', there: 'e' },
  ];
  while (stack.length > 0) {
    const cell = stack[stack.length - 1];
    const options = dirs.filter((d) => {
      const nx = cell.x + d.dx;
      const ny = cell.y + d.dy;
      return nx >= 0 && nx < cols && ny >= 0 && ny < rows && !walls[ny][nx].seen;
    });
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const pick = options[Math.floor(rand() * options.length)];
    const nx = cell.x + pick.dx;
    const ny = cell.y + pick.dy;
    walls[cell.y][cell.x][pick.here] = false;
    walls[ny][nx][pick.there] = false;
    walls[ny][nx].seen = true;
    stack.push({ x: nx, y: ny });
  }
  // Knock down a few extra walls so loops appear and a wrong turn
  // is not always a dead end.
  const loops = Math.floor((cols * rows) / 12);
  for (let i = 0; i < loops; i++) {
    const x = Math.floor(rand() * (cols - 1));
    const y = Math.floor(rand() * rows);
    walls[y][x].e = false;
    walls[y][x + 1].w = false;
  }
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) delete walls[y][x].seen;
  }
  return walls;
}

// Breadth-first walk from `from` to `to` through open passages.
// Returns the list of cells to step through, not counting `from`.
export function findPath(walls, cols, rows, from, to, blocked) {
  const key = (x, y) => y * cols + x;
  const prev = new Map();
  const queue = [from];
  prev.set(key(from.x, from.y), null);
  while (queue.length > 0) {
    const cell = queue.shift();
    if (cell.x === to.x && cell.y === to.y) break;
    const wall = walls[cell.y][cell.x];
    const steps = [
      { dx: 0, dy: -1, open: !wall.n },
      { dx: 1, dy: 0, open: !wall.e },
      { dx: 0, dy: 1, open: !wall.s },
      { dx: -1, dy: 0, open: !wall.w },
    ];
    for (const step of steps) {
      if (!step.open) continue;
      const nx = cell.x + step.dx;
      const ny = cell.y + step.dy;
      if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) continue;
      if (blocked && blocked(nx, ny)) continue;
      const k = key(nx, ny);
      if (prev.has(k)) continue;
      prev.set(k, cell);
      queue.push({ x: nx, y: ny });
    }
  }
  const endKey = key(to.x, to.y);
  if (!prev.has(endKey)) return [];
  const path = [];
  let cur = to;
  while (cur && !(cur.x === from.x && cur.y === from.y)) {
    path.unshift(cur);
    cur = prev.get(key(cur.x, cur.y));
  }
  return path;
}

// The farthest open cell from the start, by walking distance: the
// exit is always worth finding.
export function farthestCell(walls, cols, rows, from) {
  const dist = new Map();
  const key = (x, y) => y * cols + x;
  const queue = [from];
  dist.set(key(from.x, from.y), 0);
  let best = from;
  let bestDist = 0;
  while (queue.length > 0) {
    const cell = queue.shift();
    const d = dist.get(key(cell.x, cell.y));
    if (d > bestDist) {
      bestDist = d;
      best = cell;
    }
    const wall = walls[cell.y][cell.x];
    const steps = [
      { dx: 0, dy: -1, open: !wall.n },
      { dx: 1, dy: 0, open: !wall.e },
      { dx: 0, dy: 1, open: !wall.s },
      { dx: -1, dy: 0, open: !wall.w },
    ];
    for (const step of steps) {
      if (!step.open) continue;
      const nx = cell.x + step.dx;
      const ny = cell.y + step.dy;
      if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) continue;
      const k = key(nx, ny);
      if (dist.has(k)) continue;
      dist.set(k, d + 1);
      queue.push({ x: nx, y: ny });
    }
  }
  return { cell: best, distance: bestDist };
}
