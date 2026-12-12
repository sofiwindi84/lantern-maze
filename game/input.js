// Keyboard and mouse input for Lantern Maze. Arrow keys and WASD
// step through the maze; clicking an open cell walks there along
// the shortest open route; Space spends a lantern burst.

const KEY_DIRS = {
  ArrowUp: { dx: 0, dy: -1 },
  ArrowDown: { dx: 0, dy: 1 },
  ArrowLeft: { dx: -1, dy: 0 },
  ArrowRight: { dx: 1, dy: 0 },
  w: { dx: 0, dy: -1 },
  s: { dx: 0, dy: 1 },
  a: { dx: -1, dy: 0 },
  d: { dx: 1, dy: 0 },
  W: { dx: 0, dy: -1 },
  S: { dx: 0, dy: 1 },
  A: { dx: -1, dy: 0 },
  D: { dx: 1, dy: 0 },
};

export function bindInput(canvas, hooks) {
  const held = new Set();

  function press(dir) {
    hooks.onDirection(dir.dx, dir.dy);
  }

  window.addEventListener('keydown', (ev) => {
    if (ev.repeat) return;
    if (ev.key === ' ') {
      ev.preventDefault();
      hooks.onBurst();
      return;
    }
    if (ev.key === 'Enter') {
      hooks.onActivate();
      return;
    }
    if (ev.key === 'm' || ev.key === 'M') {
      hooks.onMute();
      return;
    }
    if (ev.key === 'r' || ev.key === 'R') {
      hooks.onRestart();
      return;
    }
    const dir = KEY_DIRS[ev.key];
    if (dir) {
      ev.preventDefault();
      held.add(ev.key);
      press(dir);
    }
  });

  window.addEventListener('keyup', (ev) => {
    held.delete(ev.key);
  });

  // Holding a key repeats steps: poll the held keys on a timer so
  // movement keeps answering while a key is down.
  setInterval(() => {
    if (held.size === 0) return;
    const last = [...held].pop();
    const dir = KEY_DIRS[last];
    if (dir) press(dir);
  }, 130);

  canvas.addEventListener('click', (ev) => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const px = (ev.clientX - rect.left) * scaleX;
    const py = (ev.clientY - rect.top) * scaleY;
    hooks.onCellClick(px, py);
  });

  canvas.addEventListener('mousemove', (ev) => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const px = (ev.clientX - rect.left) * scaleX;
    const py = (ev.clientY - rect.top) * scaleY;
    hooks.onHover(px, py);
  });
}
