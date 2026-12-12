// render.js — everything on screen.
// One job: draw the maze, lantern fog, wardens, items, minimap and HUD.
// Palette rule: deep blue night, warm lantern yellow, exit always green.

const TILE = 40;
const PALETTE = {
  floor: '#3d4462',
  floorAlt: '#353c56',
  wall: '#7d84ab',
  wallTop: '#b3b9d4',
  fog: 'rgba(6, 8, 20, 0.52)',
  lantern: '#ffd27a',
  exit: '#39e585',
  exitGlow: 'rgba(57, 229, 133, 0.55)',
  shard: '#ffd94d',
  oil: '#ff9d3c',
  key: '#e8c15a',
  door: '#8a6d2f',
  player: '#ffe9b0',
  warden: '#ff5d73',
  cone: 'rgba(255, 93, 115, 0.24)',
  text: '#e8e6df',
  dim: '#9aa0b5',
};

function cameraFor(state) {
  const focusX = (state.player.fx + 0.5) * TILE;
  const focusY = (state.player.fy + 0.5) * TILE;
  const mazeW = state.maze.cols * TILE;
  const mazeH = state.maze.rows * TILE;
  // Smaller than the screen: centre it. Bigger: follow the lantern.
  const x = mazeW <= state.viewW
    ? (mazeW - state.viewW) / 2
    : Math.max(0, Math.min(mazeW - state.viewW, focusX - state.viewW / 2));
  const y = mazeH <= state.viewH
    ? (mazeH - state.viewH) / 2
    : Math.max(0, Math.min(mazeH - state.viewH, focusY - state.viewH / 2));
  return { x, y };
}

function tileCentre(tile, camAxis) {
  return tile * TILE + TILE / 2 - camAxis;
}

// Thumbnail contrast pass: at contact-sheet size the maze must read in one
// second, so walls get a bright top edge and a darker foot, and explored
// floor tiles carry a faint warm tint where the lantern has already been.
// This is pure presentation — no mechanic reads these colours back.
function wallFace(ctx, sx, sy) {
  ctx.fillStyle = PALETTE.wall;
  ctx.fillRect(sx, sy, TILE, TILE);
  ctx.fillStyle = PALETTE.wallTop;
  ctx.fillRect(sx, sy, TILE, 6);
  ctx.fillStyle = 'rgba(10, 12, 26, 0.35)';
  ctx.fillRect(sx, sy + TILE - 5, TILE, 5);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
  ctx.fillRect(sx, sy, 3, TILE);
}

function floorFace(ctx, state, x, y, sx, sy) {
  const explored = state.visited.has(y * state.maze.cols + x);
  ctx.fillStyle = (x + y) % 2 === 0 ? PALETTE.floor : PALETTE.floorAlt;
  ctx.fillRect(sx, sy, TILE, TILE);
  if (explored) {
    // Ink the lantern left behind: warm, faint, permanent.
    ctx.fillStyle = 'rgba(255, 183, 77, 0.13)';
    ctx.fillRect(sx, sy, TILE, TILE);
  }
  ctx.strokeStyle = 'rgba(8, 10, 22, 0.45)';
  ctx.lineWidth = 1;
  ctx.strokeRect(sx + 0.5, sy + 0.5, TILE - 1, TILE - 1);
}

function drawMaze(ctx, state, cam) {
  const m = state.maze;
  const x0 = Math.max(0, Math.floor(cam.x / TILE));
  const x1 = Math.min(m.cols - 1, Math.ceil((cam.x + state.viewW) / TILE));
  const y0 = Math.max(0, Math.floor(cam.y / TILE));
  const y1 = Math.min(m.rows - 1, Math.ceil((cam.y + state.viewH) / TILE));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const sx = x * TILE - cam.x;
      const sy = y * TILE - cam.y;
      if (m.grid[y * m.cols + x] === 1) {
        wallFace(ctx, sx, sy);
      } else {
        floorFace(ctx, state, x, y, sx, sy);
      }
    }
  }
}

function drawExitBeacon(ctx, state, cam) {
  // Drawn AFTER the fog: the way out glows through the dark, always.
  const ex = tileCentre(state.exit.x, cam.x);
  const ey = tileCentre(state.exit.y, cam.y);
  const pulse = 0.75 + 0.25 * Math.sin(state.time * 3);
  const haloR = 130 * pulse;
  const halo = ctx.createRadialGradient(ex, ey, 4, ex, ey, haloR);
  halo.addColorStop(0, PALETTE.exitGlow);
  halo.addColorStop(1, 'rgba(57,229,133,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(ex - haloR, ey - haloR, haloR * 2, haloR * 2);
  ctx.strokeStyle = PALETTE.exit;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(ex, ey, 24 * pulse, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = PALETTE.exit;
  ctx.beginPath();
  ctx.arc(ex, ey, 16 * pulse, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#062b16';
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('EXIT', ex, ey);
}

function drawItems(ctx, state, cam) {
  for (const shard of state.shards) {
    if (shard.taken) continue;
    const sx = tileCentre(shard.x, cam.x);
    const sy = tileCentre(shard.y, cam.y);
    ctx.fillStyle = PALETTE.shard;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(-5, -5, 10, 10);
    ctx.restore();
  }
  for (const flask of state.oils) {
    if (flask.taken) continue;
    const sx = tileCentre(flask.x, cam.x);
    const sy = tileCentre(flask.y, cam.y);
    ctx.fillStyle = PALETTE.oil;
    ctx.beginPath();
    ctx.arc(sx, sy, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3a1c00';
    ctx.fillRect(sx - 2, sy - 8, 4, 6);
  }
  for (const key of state.keys) {
    if (key.taken) continue;
    const sx = tileCentre(key.x, cam.x);
    const sy = tileCentre(key.y, cam.y);
    ctx.strokeStyle = PALETTE.key;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(sx - 2, sy - 2, 5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(sx + 2, sy + 2);
    ctx.lineTo(sx + 7, sy + 7);
    ctx.stroke();
  }
  for (const compass of state.compasses) {
    if (compass.taken) continue;
    const sx = tileCentre(compass.x, cam.x);
    const sy = tileCentre(compass.y, cam.y);
    ctx.strokeStyle = '#7dd7ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sx, sy, 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + 5, sy - 5);
    ctx.stroke();
  }
  for (const door of state.doors) {
    if (door.open) continue;
    const sx = door.x * TILE - cam.x;
    const sy = door.y * TILE - cam.y;
    ctx.fillStyle = PALETTE.door;
    ctx.fillRect(sx + 2, sy + 2, TILE - 4, TILE - 4);
    ctx.fillStyle = '#3d2f10';
    ctx.beginPath();
    ctx.arc(sx + TILE / 2, sy + TILE / 2, 4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawWardens(ctx, state, cam) {
  for (const w of state.wardens) {
    const wx = (w.x + 0.5) * TILE - cam.x;
    const wy = (w.y + 0.5) * TILE - cam.y;
    if (w.state !== 'sleep') {
      const facing = Math.atan2(w.dirY, w.dirX);
      ctx.fillStyle = PALETTE.cone;
      ctx.beginPath();
      ctx.moveTo(wx, wy);
      ctx.arc(wx, wy, w.viewDist * TILE, facing - Math.PI / 4, facing + Math.PI / 4);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = w.state === 'sleep' ? '#7a6a8a' : PALETTE.warden;
    ctx.beginPath();
    ctx.arc(wx, wy, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2b0a10';
    for (const eyeDx of [-4, 4]) {
      ctx.beginPath();
      ctx.arc(wx + eyeDx, wy - 2, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    if (w.state === 'sleep') {
      ctx.fillStyle = PALETTE.dim;
      ctx.font = '11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Z z', wx, wy - 18);
    }
  }
}

function drawPlayer(ctx, state, cam) {
  const px = (state.player.fx + 0.5) * TILE - cam.x;
  const py = (state.player.fy + 0.5) * TILE - cam.y;
  const glow = ctx.createRadialGradient(px, py, 6, px, py, 46);
  glow.addColorStop(0, 'rgba(255, 210, 122, 0.55)');
  glow.addColorStop(1, 'rgba(255, 210, 122, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(px - 46, py - 46, 92, 92);
  ctx.fillStyle = PALETTE.player;
  ctx.beginPath();
  ctx.arc(px, py, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#5a3d00';
  for (const eyeDx of [-3.5, 3.5]) {
    ctx.beginPath();
    ctx.arc(px + eyeDx, py - 1, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawFog(ctx, state, cam) {
  // Darkness everywhere except the lantern circle; low oil shrinks it.
  const px = (state.player.fx + 0.5) * TILE - cam.x;
  const py = (state.player.fy + 0.5) * TILE - cam.y;
  const radius = 240 + state.player.oil * 0.5;
  const fctx = state.fogCanvas.getContext('2d');
  fctx.clearRect(0, 0, state.viewW, state.viewH);
  fctx.fillStyle = PALETTE.fog;
  fctx.fillRect(0, 0, state.viewW, state.viewH);
  fctx.globalCompositeOperation = 'destination-out';
  const hole = fctx.createRadialGradient(px, py, radius * 0.35, px, py, radius);
  hole.addColorStop(0, 'rgba(0,0,0,1)');
  hole.addColorStop(1, 'rgba(0,0,0,0)');
  fctx.fillStyle = hole;
  fctx.beginPath();
  fctx.arc(px, py, radius, 0, Math.PI * 2);
  fctx.fill();
  fctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(state.fogCanvas, 0, 0);
  if (state.player.oil < 20) {
    ctx.fillStyle = `rgba(180, 30, 30, ${0.12 + 0.1 * Math.sin(state.time * 4)})`;
    ctx.fillRect(0, 0, state.viewW, state.viewH);
  }
}

function drawMinimap(ctx, state) {
  const m = state.maze;
  const mapW = 150;
  const mapH = Math.round(150 * (m.rows / m.cols));
  const originX = state.viewW - mapW - 16;
  const originY = 16;
  const cellW = mapW / m.cols;
  const cellH = mapH / m.rows;
  ctx.fillStyle = 'rgba(5, 8, 18, 0.85)';
  ctx.fillRect(originX - 6, originY - 6, mapW + 12, mapH + 12);
  ctx.strokeStyle = '#3d4360';
  ctx.strokeRect(originX - 6, originY - 6, mapW + 12, mapH + 12);
  for (let y = 0; y < m.rows; y++) {
    for (let x = 0; x < m.cols; x++) {
      if (m.grid[y * m.cols + x] === 1) continue;
      // Ink only where the lantern has actually been.
      if (!state.visited.has(y * m.cols + x)) continue;
      ctx.fillStyle = '#c3caf0';
      ctx.fillRect(originX + x * cellW, originY + y * cellH, cellW + 0.5, cellH + 0.5);
    }
  }
  ctx.fillStyle = PALETTE.exit;
  ctx.fillRect(originX + state.exit.x * cellW - 2, originY + state.exit.y * cellH - 2, 5, 5);
  ctx.fillStyle = PALETTE.lantern;
  ctx.beginPath();
  ctx.arc(originX + (state.player.fx + 0.5) * cellW, originY + (state.player.fy + 0.5) * cellH, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.dim;
  ctx.font = '11px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`MAP ${state.visited.size}/${state.totalCorridor}`, originX - 4, originY + mapH + 22);
}

function fmtTime(totalSeconds) {
  const mins = Math.floor(totalSeconds / 60);
  const secs = Math.floor(totalSeconds % 60);
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function drawHud(ctx, state) {
  const p = state.player;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = 'rgba(5, 8, 18, 0.75)';
  ctx.fillRect(12, 12, 300, 86);
  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText(`FLOOR ${state.floor} / 12   ${state.modeName}`, 22, 34);
  ctx.font = '14px sans-serif';
  ctx.fillText(`TIME ${fmtTime(state.runTime)}   MOVES ${p.moves}   SHARDS ${p.shards}`, 22, 56);
  ctx.fillStyle = '#3a2c10';
  ctx.fillRect(22, 66, 180, 12);
  ctx.fillStyle = p.oil > 30 ? PALETTE.lantern : '#ff5d5d';
  ctx.fillRect(22, 66, 180 * (p.oil / p.oilMax), 12);
  ctx.fillStyle = PALETTE.text;
  ctx.font = '12px sans-serif';
  ctx.fillText(`OIL ${Math.ceil(p.oil)}  KEYS ${p.keys}  COMPASS ${p.compasses}  BELL ${p.bells}`, 210, 77);
  ctx.fillStyle = PALETTE.dim;
  ctx.fillText('WASD / arrows move · C compass · B bell · click a tile to walk · M mute', 22, state.viewH - 14);
  if (p.compassLeft > 0) {
    const ang = Math.atan2(state.exit.y - p.fy, state.exit.x - p.fx);
    const ax = state.viewW / 2 + Math.cos(ang) * 120;
    const ay = state.viewH / 2 + Math.sin(ang) * 120;
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(ang);
    ctx.fillStyle = '#7dd7ff';
    ctx.beginPath();
    ctx.moveTo(16, 0);
    ctx.lineTo(-10, -9);
    ctx.lineTo(-10, 9);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#7dd7ff';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('EXIT THAT WAY', ax, ay - 22);
  }
}

function drawOverlay(ctx, state, lines, accent) {
  ctx.fillStyle = 'rgba(6, 8, 20, 0.5)';
  ctx.fillRect(0, 0, state.viewW, state.viewH);
  ctx.textAlign = 'center';
  let y = state.viewH / 2 - 90;
  lines.forEach((line, index) => {
    const headline = index === 0;
    const stats = index === 1;
    ctx.fillStyle = headline ? (accent || PALETTE.lantern) : PALETTE.text;
    ctx.font = headline ? 'bold 52px sans-serif' : stats ? 'bold 32px sans-serif' : '19px sans-serif';
    ctx.fillText(line, state.viewW / 2, y);
    y += headline ? 72 : stats ? 52 : 34;
  });
}

function drawTitle(ctx, state) {
  ctx.fillStyle = '#141a33';
  ctx.fillRect(0, 0, state.viewW, state.viewH);
  ctx.strokeStyle = '#1d2338';
  ctx.lineWidth = 10;
  for (let i = 0; i < 9; i++) {
    ctx.beginPath();
    ctx.moveTo(60 + i * 60, 90);
    ctx.lineTo(60 + i * 60, state.viewH - 90);
    ctx.stroke();
  }
  const centre = state.viewW / 2;
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.lantern;
  ctx.font = 'bold 54px sans-serif';
  ctx.fillText('LANTERNLIGHT LABYRINTH', centre, 190);
  ctx.fillStyle = PALETTE.text;
  ctx.font = '20px sans-serif';
  ctx.fillText('12 floors · 48 seeded mazes · 120 shards · 3 modes', centre, 232);
  ctx.fillStyle = PALETTE.dim;
  ctx.font = '17px sans-serif';
  ctx.fillText('Your lantern oil is your clock. Light writes the map —', centre, 292);
  ctx.fillText('every step you light stays inked. Find the green exit before the dark eats your oil.', centre, 318);
  ctx.fillText('Wardens patrol with eyes you can learn. Wrong turns cost oil; death costs half your shards.', centre, 344);
  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 19px sans-serif';
  ctx.fillText('1 — STORY (12 floors)      2 — ENDLESS (seeds 13–48)      3 — TIME TRIAL (8 minutes)', centre, 420);
  ctx.fillStyle = PALETTE.dim;
  ctx.font = '15px sans-serif';
  ctx.fillText('WASD / arrows or click to move · C compass · B bell to lure wardens · M mute', centre, 470);
  ctx.fillText('A game built for make.fun — original art, sounds and names.', centre, 510);
}

function render(ctx, state) {
  ctx.clearRect(0, 0, state.viewW, state.viewH);
  ctx.fillStyle = '#10152a';
  ctx.fillRect(0, 0, state.viewW, state.viewH);
  if (state.screen === 'title') {
    drawTitle(ctx, state);
    return;
  }
  const cam = cameraFor(state);
  drawMaze(ctx, state, cam);
  drawItems(ctx, state, cam);
  drawWardens(ctx, state, cam);
  drawPlayer(ctx, state, cam);
  drawFog(ctx, state, cam);
  drawExitBeacon(ctx, state, cam);
  drawMinimap(ctx, state);
  drawHud(ctx, state);
  if (state.screen === 'floorDone') {
    drawOverlay(ctx, state, [
      `FLOOR ${state.floor} CLEAR`,
      `Time ${fmtTime(state.floorTime)}  ·  Moves ${state.player.moves}  ·  Shards kept ${state.player.shards}`,
      `Map explored ${state.visited.size}/${state.totalCorridor}  ·  Oil left ${Math.ceil(state.player.oil)}`,
      'Press ENTER for the next floor',
    ], PALETTE.exit);
  } else if (state.screen === 'gameOver') {
    drawOverlay(ctx, state, [
      'THE LANTERN WENT OUT',
      `You died on floor ${state.floor} — half your shards are lost (${state.shardsLost} gone).`,
      `Run time ${fmtTime(state.runTime)}  ·  Shards kept ${state.player.shards}`,
      'Press ENTER to try this floor again',
    ], '#ff5d73');
  } else if (state.screen === 'victory') {
    drawOverlay(ctx, state, [
      'YOU MAPPED ALL 12 FLOORS',
      `Total time ${fmtTime(state.runTime)}  ·  Moves ${state.player.moves}  ·  Shards ${state.player.shards} / 120`,
      `Deaths ${state.player.deaths}  ·  Map explored ${state.totalVisited} tiles`,
      'Press ENTER to play again',
    ], PALETTE.exit);
  }
}
