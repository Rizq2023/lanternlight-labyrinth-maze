// player.js — the koi.
// One job: player state, stepping, glaze burn, and spending tools.
// Wet glaze is the life clock: it drains constantly, paints the map,
// and empty means the paint — and the run — runs dry.

function makePlayer(startX, startY, oilMax) {
  return {
    tileX: startX,
    tileY: startY,
    fx: startX,
    fy: startY,
    moving: false,
    fromX: startX,
    fromY: startY,
    toX: startX,
    toY: startY,
    moveT: 0,
    moveDur: 0.16,
    dirX: 0,
    dirY: 1,
    oil: oilMax,
    oilMax,
    shards: 0,
    keys: 0,
    compasses: 0,
    bells: 2,
    compassLeft: 0,
    moves: 0,
    deaths: 0,
    caughtFlash: 0,
    invulnLeft: 0,
  };
}

function playerTryStep(p, dx, dy, maze, lockedDoors) {
  if (p.moving) return false;
  const nx = p.tileX + dx;
  const ny = p.tileY + dy;
  if (isWall(maze, nx, ny)) return false;
  const door = (lockedDoors || []).find((d) => d.x === nx && d.y === ny && !d.open);
  if (door) {
    if (p.keys <= 0) return false;
    p.keys -= 1;
    door.open = true;
  }
  p.fromX = p.tileX;
  p.fromY = p.tileY;
  p.toX = nx;
  p.toY = ny;
  p.tileX = nx;
  p.tileY = ny;
  p.dirX = dx;
  p.dirY = dy;
  p.moving = true;
  p.moveT = 0;
  p.moves += 1;
  return true;
}

function tickDown(value, dt) {
  return value > 0 ? Math.max(0, value - dt) : value;
}

function playerUpdate(p, dt, oilDrain) {
  if (p.moving) {
    p.moveT += dt;
    const t = Math.min(1, p.moveT / p.moveDur);
    p.fx = p.fromX + (p.toX - p.fromX) * t;
    p.fy = p.fromY + (p.toY - p.fromY) * t;
    if (t >= 1) {
      p.moving = false;
      p.fx = p.toX;
      p.fy = p.toY;
    }
  }
  p.oil = Math.max(0, p.oil - oilDrain * dt);
  p.compassLeft = tickDown(p.compassLeft, dt);
  p.caughtFlash = tickDown(p.caughtFlash, dt);
  p.invulnLeft = tickDown(p.invulnLeft, dt);
}

function playerUseCompass(p) {
  if (p.compasses <= 0 || p.compassLeft > 0) return false;
  p.compasses -= 1;
  p.compassLeft = 8;
  return true;
}

function playerUseBell(p) {
  if (p.bells <= 0) return false;
  p.bells -= 1;
  return true;
}
