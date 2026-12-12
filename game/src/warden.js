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
    speed: fast ? 2.2 : 1.6,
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

// Cats walk corridors only: every move follows a BFS tile path, so a cat
// can never cross (or catch the koi through) a wall. The path is recomputed
// when the goal tile changes or on a short timer while chasing.
function nearestCorridor(maze, tx, ty) {
  const cx = Math.round(tx);
  const cy = Math.round(ty);
  if (!isWall(maze, cx, cy)) return { x: cx, y: cy };
  for (let r = 1; r < Math.max(maze.cols, maze.rows); r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        if (!isWall(maze, cx + dx, cy + dy)) return { x: cx + dx, y: cy + dy };
      }
    }
  }
  return { x: cx, y: cy };
}

function stepAlongPath(w, maze, gx, gy, dt, repathEvery) {
  const goal = nearestCorridor(maze, gx, gy);
  w.repathIn = (w.repathIn || 0) - dt;
  const goalChanged = !w.pathGoal || w.pathGoal.x !== goal.x || w.pathGoal.y !== goal.y;
  if (goalChanged || !w.path || w.path.length === 0 || (repathEvery && w.repathIn <= 0)) {
    const start = nearestCorridor(maze, w.x, w.y);
    w.path = bfsPath(maze, start.x, start.y, goal.x, goal.y) || [];
    w.pathGoal = goal;
    w.repathIn = repathEvery || 0;
  }
  // Drop path tiles already reached; head for the next tile centre.
  while (w.path.length > 0 && Math.hypot(w.path[0].x - w.x, w.path[0].y - w.y) < 0.05) {
    w.path.shift();
  }
  if (w.path.length === 0) return true;
  const next = w.path[0];
  const dx = next.x - w.x;
  const dy = next.y - w.y;
  const dist = Math.hypot(dx, dy);
  const stride = Math.min(dist, w.speed * dt);
  w.dirX = dx / dist;
  w.dirY = dy / dist;
  w.x += w.dirX * stride;
  w.y += w.dirY * stride;
  const arrived = w.path.length === 1 && dist - stride < 0.05;
  if (arrived) w.path.shift();
  return arrived;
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
      stepAlongPath(w, maze, px, py, dt, 0.35);
      if (w.chaseLeft <= 0) w.state = 'return';
      return;
    }
    case 'guard': {
      // A woken sleeper camps halfway between you and the exit.
      stepAlongPath(w, maze, (exit.x + px) / 2, (exit.y + py) / 2, dt, 0.5);
      if (Math.hypot(px - w.x, py - w.y) > 8) w.state = 'sleep';
      return;
    }
    case 'return': {
      const home = w.waypoints[0];
      if (stepAlongPath(w, maze, home.x, home.y, dt, 0)) w.state = 'patrol';
      return;
    }
    default: {
      const target = w.waypoints[w.wpIndex];
      if (stepAlongPath(w, maze, target.x, target.y, dt, 0)) {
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
