// Canvas drawing for Lantern Maze: the maze itself, the lantern
// light, the wandering wisps, and the little map that fills in as
// the bearer explores.

const FLOOR_A = '#1b2340';
const FLOOR_B = '#171e36';
const WALL = '#8a6f4d';
const WALL_TOP = '#d9b878';
const INK = '#05070f';

export function cellKey(x, y) {
  return y * 1000 + x;
}

function drawWalls(ctx, s) {
  const { cell } = s;
  ctx.lineCap = 'square';
  for (let y = 0; y < s.rows; y++) {
    for (let x = 0; x < s.cols; x++) {
      const w = s.walls[y][x];
      const px = x * cell;
      const py = y * cell;
      ctx.fillStyle = (x + y) % 2 === 0 ? FLOOR_A : FLOOR_B;
      ctx.fillRect(px, py, cell, cell);
      ctx.strokeStyle = WALL;
      ctx.lineWidth = 5;
      ctx.beginPath();
      if (w.n) {
        ctx.moveTo(px, py + 2);
        ctx.lineTo(px + cell, py + 2);
      }
      if (w.s) {
        ctx.moveTo(px, py + cell - 2);
        ctx.lineTo(px + cell, py + cell - 2);
      }
      if (w.w) {
        ctx.moveTo(px + 2, py);
        ctx.lineTo(px + 2, py + cell);
      }
      if (w.e) {
        ctx.moveTo(px + cell - 2, py);
        ctx.lineTo(px + cell - 2, py + cell);
      }
      ctx.stroke();
      ctx.strokeStyle = WALL_TOP;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      if (w.n) {
        ctx.moveTo(px, py + 4);
        ctx.lineTo(px + cell, py + 4);
      }
      if (w.w) {
        ctx.moveTo(px + 4, py);
        ctx.lineTo(px + 4, py + cell);
      }
      ctx.stroke();
    }
  }
}

function glowDot(ctx, cx, cy, radius, color, alpha) {
  const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, radius);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = alpha;
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

function drawPickups(ctx, s, now) {
  const { cell } = s;
  const pulse = 1 + 0.15 * Math.sin(now / 300);
  for (const e of s.embers) {
    if (e.taken) continue;
    const cx = e.x * cell + cell / 2;
    const cy = e.y * cell + cell / 2;
    glowDot(ctx, cx, cy, cell * 0.45 * pulse, 'rgba(255,170,60,0.55)', 0.8);
    ctx.fillStyle = '#ffb84d';
    ctx.beginPath();
    ctx.ellipse(cx, cy, 5 * pulse, 8 * pulse, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath();
    ctx.ellipse(cx, cy - 1, 2.5, 4, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (s.key && !s.key.taken) {
    const cx = s.key.x * cell + cell / 2;
    const cy = s.key.y * cell + cell / 2;
    glowDot(ctx, cx, cy, cell * 0.5, 'rgba(255,220,90,0.5)', 0.8);
    ctx.strokeStyle = '#ffd95a';
    ctx.fillStyle = '#ffd95a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx - 4, cy, 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx + 2, cy);
    ctx.lineTo(cx + 11, cy);
    ctx.moveTo(cx + 8, cy);
    ctx.lineTo(cx + 8, cy + 5);
    ctx.moveTo(cx + 11, cy);
    ctx.lineTo(cx + 11, cy + 5);
    ctx.stroke();
  }
}

function drawGate(ctx, s) {
  if (!s.gate) return;
  const { cell } = s;
  const gx = s.gate.x * cell;
  const gy = s.gate.y * cell;
  if (s.gateOpen) {
    ctx.fillStyle = 'rgba(255,217,90,0.25)';
    ctx.fillRect(gx + 2, gy + 2, cell - 4, cell - 4);
    return;
  }
  ctx.strokeStyle = '#ffd95a';
  ctx.lineWidth = 4;
  for (let i = 1; i <= 3; i++) {
    const x = gx + (cell * i) / 4;
    ctx.beginPath();
    ctx.moveTo(x, gy + 4);
    ctx.lineTo(x, gy + cell - 4);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(gx + 4, gy + cell / 2);
  ctx.lineTo(gx + cell - 4, gy + cell / 2);
  ctx.stroke();
}

function drawExit(ctx, s, now) {
  const { cell } = s;
  const cx = s.exit.x * cell + cell / 2;
  const cy = s.exit.y * cell + cell / 2;
  const pulse = 1 + 0.2 * Math.sin(now / 260);
  glowDot(ctx, cx, cy, cell * 0.9 * pulse, 'rgba(80,255,180,0.5)', 0.9);
  ctx.strokeStyle = '#50ffb4';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, cell * 0.3 * pulse, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#d8ffe9';
  ctx.font = `bold ${Math.max(11, cell * 0.28)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('EXIT', cx, cy - cell * 0.42);
}

function drawWisps(ctx, s, now) {
  const { cell } = s;
  for (const w of s.wisps) {
    const cx = w.px + cell / 2;
    const cy = w.py + cell / 2;
    const bob = Math.sin(now / 220 + w.phase) * 3;
    glowDot(ctx, cx, cy + bob, cell * 0.55, 'rgba(178,102,255,0.45)', 0.85);
    ctx.fillStyle = '#c9a0ff';
    ctx.beginPath();
    ctx.arc(cx, cy + bob, cell * 0.22, Math.PI, 0);
    ctx.lineTo(cx + cell * 0.22, cy + bob + cell * 0.18);
    ctx.lineTo(cx + cell * 0.11, cy + bob + cell * 0.08);
    ctx.lineTo(cx, cy + bob + cell * 0.18);
    ctx.lineTo(cx - cell * 0.11, cy + bob + cell * 0.08);
    ctx.lineTo(cx - cell * 0.22, cy + bob + cell * 0.18);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#1b1030';
    ctx.beginPath();
    ctx.arc(cx - 4, cy + bob - 2, 2.4, 0, Math.PI * 2);
    ctx.arc(cx + 4, cy + bob - 2, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPlayer(ctx, s, now) {
  const { cell } = s;
  const cx = s.player.px + cell / 2;
  const cy = s.player.py + cell / 2;
  const flicker = 1 + 0.08 * Math.sin(now / 130) + 0.05 * Math.sin(now / 47);
  glowDot(ctx, cx, cy, cell * 1.5 * flicker, 'rgba(255,190,90,0.4)', 0.9);
  // Hooded bearer.
  ctx.fillStyle = '#3d5a99';
  ctx.beginPath();
  ctx.arc(cx, cy, cell * 0.26, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffd9a0';
  ctx.beginPath();
  ctx.arc(cx, cy - 2, cell * 0.13, 0, Math.PI * 2);
  ctx.fill();
  // The lantern, held out to one side.
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath();
  ctx.arc(cx + cell * 0.3, cy - cell * 0.12, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#8a6f4d';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx + cell * 0.14, cy);
  ctx.lineTo(cx + cell * 0.3, cy - cell * 0.12);
  ctx.stroke();
}

function drawDarkness(ctx, s, now) {
  const { cell } = s;
  const cx = s.player.px + cell / 2;
  const cy = s.player.py + cell / 2;
  const radius = cell * (s.burstActive ? 9 : 3.4);
  const w = s.cols * cell;
  const h = s.rows * cell;
  const g = ctx.createRadialGradient(cx, cy, radius * 0.35, cx, cy, radius);
  g.addColorStop(0, 'rgba(5,7,15,0)');
  g.addColorStop(0.75, 'rgba(5,7,15,0.55)');
  g.addColorStop(1, 'rgba(5,7,15,0.88)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  void now;
}

function drawPathPreview(ctx, s) {
  if (!s.pathPreview || s.pathPreview.length === 0) return;
  const { cell } = s;
  ctx.fillStyle = 'rgba(255,217,90,0.35)';
  for (const step of s.pathPreview) {
    ctx.beginPath();
    ctx.arc(step.x * cell + cell / 2, step.y * cell + cell / 2, cell * 0.12, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawScene(ctx, s, now) {
  const w = s.cols * s.cell;
  const h = s.rows * s.cell;
  ctx.save();
  if (s.shakeUntil > now) {
    const mag = 4;
    ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
  }
  ctx.fillStyle = INK;
  ctx.fillRect(0, 0, w, h);
  drawWalls(ctx, s);
  drawPickups(ctx, s, now);
  drawGate(ctx, s);
  drawExit(ctx, s, now);
  drawPathPreview(ctx, s);
  drawWisps(ctx, s, now);
  drawPlayer(ctx, s, now);
  drawDarkness(ctx, s, now);
  ctx.restore();
}

// The little map: only cells the bearer has stepped on (or seen in a
// lantern burst) are drawn. It fills in as the run goes on.
export function drawMinimap(mctx, s, size) {
  const cw = size / s.cols;
  const ch = size / s.rows;
  mctx.fillStyle = '#070a16';
  mctx.fillRect(0, 0, size, size);
  const revealed = s.burstActive;
  for (let y = 0; y < s.rows; y++) {
    for (let x = 0; x < s.cols; x++) {
      if (!revealed && !s.explored.has(cellKey(x, y))) continue;
      const w = s.walls[y][x];
      mctx.fillStyle = '#2a3358';
      mctx.fillRect(x * cw, y * ch, cw, ch);
      mctx.strokeStyle = '#0d1122';
      mctx.lineWidth = 1;
      mctx.beginPath();
      if (w.n) {
        mctx.moveTo(x * cw, y * ch);
        mctx.lineTo((x + 1) * cw, y * ch);
      }
      if (w.w) {
        mctx.moveTo(x * cw, y * ch);
        mctx.lineTo(x * cw, (y + 1) * ch);
      }
      mctx.stroke();
    }
  }
  const drawDot = (x, y, color, r) => {
    mctx.fillStyle = color;
    mctx.beginPath();
    mctx.arc(x * cw + cw / 2, y * ch + ch / 2, r, 0, Math.PI * 2);
    mctx.fill();
  };
  for (const e of s.embers) {
    if (!e.taken && (revealed || s.explored.has(cellKey(e.x, e.y)))) drawDot(e.x, e.y, '#ffb84d', Math.max(2, cw * 0.22));
  }
  if (revealed || s.explored.has(cellKey(s.exit.x, s.exit.y))) drawDot(s.exit.x, s.exit.y, '#50ffb4', Math.max(2.5, cw * 0.3));
  drawDot(s.player.x, s.player.y, '#ffe9a8', Math.max(3, cw * 0.34));
}
