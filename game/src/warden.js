// warden.js — the guards, in three learnable flavours.
// One job: move each warden and decide whether it can see the player.
//   patroller — walks a fixed waypoint loop, 90-degree vision cone;
//   chaser    — waits at its post, then hunts for five seconds on sight;
//   sleeper   — naps until you come close, then shadows the exit.
// Touching the player is the catch; main.js applies the punishment.

function lineOfSight(maze, x0, y0, x1, y1) {
  // Bresenham across tiles: any wall strictly between the ends blocks sight.
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const stepX = x0 < x1 ? 1 : -1;
  const stepY = y0 < y1 ? 1 : -1;
  let err = dx - dy;
  let x = x0;
  let y = y0;
  for (;;) {
    const atEnd = (x === x0 && y === y0) || (x === x1 && y === y1);
    if (!atEnd && isWall(maze, x, y)) return false;
    if (x === x1 && y === y1) return true;
    const doubled = 2 * err;
    if (doubled > -dy) { err -= dy; x += stepX; }
    if (doubled < dx) { err += dx; y += stepY; }
  }
}

function makeWarden(kind, tx, ty, waypoints, maze) {
  const fast = kind === 'chaser' || kind === 'sleeper';
  return {
    kind,
    x: tx,
    y: ty,
    px: tx,
    py: ty,
    dirX: 1,
    dirY: 0,
    state: kind === 'sleeper' ? 'sleep' : 'patrol',
    waypoints: waypoints && waypoints.length ? waypoints : [{ x: tx, y: ty }],
    wpIndex: 0,
    chaseLeft: 0,
    speed: fast ? 3.0 : 2.2,
    viewDist: kind === 'sleeper' ? 4 : 6,
    maze,
  };
}

function wardenSeesPlayer(w, px, py) {
  const dx = px - w.x;
  const dy = py - w.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.01) return true;
  if (dist > w.viewDist) return false;
  // Inside the 90-degree cone means within 45 degrees of facing.
  const facing = (dx * w.dirX + dy * w.dirY) / dist;
  if (facing < 0.7) return false;
  return lineOfSight(w.maze, Math.round(w.x), Math.round(w.y), Math.round(px), Math.round(py));
}

function stepToward(w, tx, ty, dt) {
  const dx = tx - w.x;
  const dy = ty - w.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.01) return true;
  const stride = Math.min(dist, w.speed * dt);
  w.dirX = dx / dist;
  w.dirY = dy / dist;
  w.x += w.dirX * stride;
  w.y += w.dirY * stride;
  return dist - stride < 0.05;
}

function updateWarden(w, dt, player, maze, exit) {
  const px = player.tileX;
  const py = player.tileY;
  if (w.kind === 'sleeper' && w.state === 'sleep') {
    if (Math.hypot(px - w.x, py - w.y) < 2.5) w.state = 'guard';
    return;
  }
  const sees = w.state !== 'sleep' && wardenSeesPlayer(w, px, py);
  if (w.kind === 'chaser' && w.state === 'patrol' && sees) {
    w.state = 'chase';
    w.chaseLeft = 5;
  }
  switch (w.state) {
    case 'chase': {
      w.chaseLeft -= dt;
      stepToward(w, px, py, dt);
      if (w.chaseLeft <= 0) w.state = 'return';
      return;
    }
    case 'guard': {
      // A woken sleeper camps halfway between you and the exit.
      stepToward(w, (exit.x + px) / 2, (exit.y + py) / 2, dt);
      if (Math.hypot(px - w.x, py - w.y) > 8) w.state = 'sleep';
      return;
    }
    case 'return': {
      const home = w.waypoints[0];
      if (stepToward(w, home.x, home.y, dt)) w.state = 'patrol';
      return;
    }
    default: {
      const target = w.waypoints[w.wpIndex];
      if (stepToward(w, target.x, target.y, dt)) {
        w.wpIndex = (w.wpIndex + 1) % w.waypoints.length;
      }
    }
  }
}

// Patrol loop: a handful of corridor cells reachable from the warden's post.
function patrolRoute(maze, sx, sy, rng, count) {
  const pool = corridorCells(maze).filter((c) => bfsDistance(maze, sx, sy, c.x, c.y) > 4);
  const route = [{ x: sx, y: sy }];
  while (route.length <= count && pool.length > 0) {
    route.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
  }
  return route.length > 1 ? route : [{ x: sx, y: sy }];
}
