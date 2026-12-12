// maze.js — seeded maze generation plus shortest-path queries.
// One job: turn a seed number into a solvable labyrinth (every corridor
// reachable from the entrance) and answer distance/path questions about it.

function mulberry32(seed) {
  let state = seed >>> 0;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Recursive backtracker on an odd-sized cell grid. 1 = wall, 0 = corridor.
function createMaze(seed, wantCols, wantRows) {
  const rng = mulberry32(seed);
  const cols = wantCols % 2 === 0 ? wantCols + 1 : wantCols;
  const rows = wantRows % 2 === 0 ? wantRows + 1 : wantRows;
  const grid = new Uint8Array(cols * rows).fill(1);
  const read = (x, y) => grid[y * cols + x];
  const carve = (x, y) => { grid[y * cols + x] = 0; };
  const stack = [[1, 1]];
  carve(1, 1);
  const jumps = [[2, 0], [-2, 0], [0, 2], [0, -2]];
  while (stack.length > 0) {
    const [cx, cy] = stack[stack.length - 1];
    const candidates = [];
    for (const [dx, dy] of jumps) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx > 0 && nx < cols - 1 && ny > 0 && ny < rows - 1 && read(nx, ny) === 1) {
        candidates.push({ nx, ny, wx: cx + dx / 2, wy: cy + dy / 2 });
      }
    }
    if (candidates.length === 0) {
      stack.pop();
      continue;
    }
    const chosen = candidates[Math.floor(rng() * candidates.length)];
    carve(chosen.wx, chosen.wy);
    carve(chosen.nx, chosen.ny);
    stack.push([chosen.nx, chosen.ny]);
  }
  // Knock a few extra holes so routes loop instead of forcing one long snake.
  const extraLoops = Math.floor((cols * rows) / 90);
  for (let i = 0; i < extraLoops; i++) {
    const x = 1 + Math.floor(rng() * (cols - 2));
    const y = 1 + Math.floor(rng() * (rows - 2));
    if (read(x, y) !== 1) continue;
    const horizontal = read(x - 1, y) === 0 && read(x + 1, y) === 0;
    const vertical = read(x, y - 1) === 0 && read(x, y + 1) === 0;
    if (horizontal || vertical) carve(x, y);
  }
  return { seed, cols, rows, grid, rng };
}

function isWall(maze, x, y) {
  if (x < 0 || y < 0 || x >= maze.cols || y >= maze.rows) return true;
  return maze.grid[y * maze.cols + x] === 1;
}

function corridorCells(maze) {
  const cells = [];
  for (let y = 1; y < maze.rows - 1; y++) {
    for (let x = 1; x < maze.cols - 1; x++) {
      if (maze.grid[y * maze.cols + x] === 0) cells.push({ x, y });
    }
  }
  return cells;
}

// Breadth-first search: the tile path from start to goal, or null.
function bfsPath(maze, sx, sy, gx, gy) {
  const id = (x, y) => y * maze.cols + x;
  const cameFrom = new Map();
  const visited = new Set([id(sx, sy)]);
  const frontier = [[sx, sy]];
  while (frontier.length > 0) {
    const [x, y] = frontier.shift();
    if (x === gx && y === gy) {
      const path = [];
      let cursor = [gx, gy];
      while (cursor) {
        path.unshift({ x: cursor[0], y: cursor[1] });
        cursor = cameFrom.get(id(cursor[0], cursor[1]));
      }
      return path;
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (isWall(maze, nx, ny) || visited.has(id(nx, ny))) continue;
      visited.add(id(nx, ny));
      cameFrom.set(id(nx, ny), [x, y]);
      frontier.push([nx, ny]);
    }
  }
  return null;
}

function bfsDistance(maze, sx, sy, gx, gy) {
  const path = bfsPath(maze, sx, sy, gx, gy);
  return path ? path.length - 1 : -1;
}
