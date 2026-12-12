// main.js — game loop, modes, floors, win/lose rules.
// One job: run Porcelain Tide from title screen to victory. The koi's
// wet glaze is clock, map ink and cat bait in one resource. Floors come
// from named seeds: Story uses the first twelve, Endless continues
// through the remaining thirty-six and then keeps getting harder.

const SEEDS = [
  101, 207, 313, 419, 523, 631, 739, 847, 953, 1061, 1163, 1277,
  1319, 1427, 1531, 1637, 1741, 1847, 1951, 2063, 2161, 2267, 2371, 2477,
  2579, 2683, 2789, 2897, 2999, 3109, 3217, 3313, 3413, 3511, 3613, 3719,
  3821, 3923, 4027, 4129, 4231, 4337, 4441, 4547, 4651, 4759, 4861, 4967,
];
const FLOOR_COUNT = 12;
const SHARDS_PER_FLOOR = 10;
const TOTAL_SHARDS = FLOOR_COUNT * SHARDS_PER_FLOOR;

function floorSize(floor) {
  // Each floor down is wider and taller; endless size caps at floor 14
  // while drain, cats and speed keep rising past floor 12.
  const capped = Math.min(floor, 14);
  return { cols: 15 + (capped - 1) * 2, rows: 11 + (capped - 1) * 2 };
}

function floorConfig(floor, mode) {
  return {
    wardens: Math.min(1 + Math.floor(floor / 2), floor > 12 ? 10 : 8),
    oilMax: 100,
    oilDrain: 0.55 + floor * 0.06 + Math.max(0, floor - 12) * 0.09,
    wardenSpeed: 1 + Math.max(0, floor - 12) * 0.07,
    timeLimit: mode === 'trial' ? 75 : null,
  };
}

function scatter(rng, pool, count) {
  const placed = [];
  while (placed.length < count && pool.length > 0) {
    const cell = pool.splice(Math.floor(rng() * pool.length), 1)[0];
    if (cell) placed.push({ x: cell.x, y: cell.y, taken: false });
  }
  return placed;
}

function buildFloor(state, floor, seed) {
  const { cols, rows } = floorSize(floor);
  const maze = createMaze(seed, cols, rows);
  const cfg = floorConfig(floor, state.mode);
  const start = { x: 1, y: 1 };
  // Exit sits at the corridor cell farthest from the entrance by path.
  let exit = { x: maze.cols - 2, y: maze.rows - 2 };
  let farthest = -1;
  for (const cell of corridorCells(maze)) {
    const d = bfsDistance(maze, start.x, start.y, cell.x, cell.y);
    if (d > farthest) {
      farthest = d;
      exit = cell;
    }
  }
  const rng = mulberry32(seed * 7 + 13);
  const pool = corridorCells(maze).filter((cell) => {
    const d = bfsDistance(maze, start.x, start.y, cell.x, cell.y);
    const isStart = cell.x === start.x && cell.y === start.y;
    const isExit = cell.x === exit.x && cell.y === exit.y;
    return d > farthest * 0.45 && !isStart && !isExit;
  });
  const shards = scatter(rng, pool, SHARDS_PER_FLOOR);
  const oils = scatter(rng, pool, 3);
  const keys = [];
  const doors = [];
  if (floor >= 3 && pool.length >= 2) {
    // Gate first, then a key on the entrance side of it: the key must be
    // reachable WITHOUT opening its own gate, or the pickup-to-unlock
    // loop is impossible. Prefer a gate that actually cuts the exit off,
    // so unlocking is the way through, not decoration.
    const reachableWithout = (blocked) => {
      const seen = new Set([start.y * maze.cols + start.x]);
      const queue = [[start.x, start.y]];
      while (queue.length > 0) {
        const [cx, cy] = queue.shift();
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = cx + dx;
          const ny = cy + dy;
          const id = ny * maze.cols + nx;
          if (isWall(maze, nx, ny) || seen.has(id)) continue;
          if (nx === blocked.x && ny === blocked.y) continue;
          seen.add(id);
          queue.push([nx, ny]);
        }
      }
      return seen;
    };
    let fallback = null;
    for (let attempt = 0; attempt < 60 && pool.length >= 2; attempt++) {
      const doorIdx = Math.floor(rng() * pool.length);
      const doorCell = pool[doorIdx];
      const seen = reachableWithout(doorCell);
      const keyIdxs = pool
        .map((cell, idx) => idx)
        .filter((idx) => idx !== doorIdx && seen.has(pool[idx].y * maze.cols + pool[idx].x));
      if (keyIdxs.length === 0) continue;
      const choice = { doorIdx, keyIdx: keyIdxs[Math.floor(rng() * keyIdxs.length)] };
      if (!seen.has(exit.y * maze.cols + exit.x)) { fallback = choice; break; }
      if (!fallback) fallback = choice;
    }
    if (fallback) {
      const doorCell = pool[fallback.doorIdx];
      const keyCell = pool[fallback.keyIdx];
      doors.push({ x: doorCell.x, y: doorCell.y, open: false });
      keys.push({ x: keyCell.x, y: keyCell.y, taken: false });
      pool.splice(Math.max(fallback.doorIdx, fallback.keyIdx), 1);
      pool.splice(Math.min(fallback.doorIdx, fallback.keyIdx), 1);
    }
  }
  const compasses = floor >= 2 ? scatter(rng, pool, 1) : [];
  // Warden kinds rotate; the first two floors stay gentle with patrollers.
  const kinds = floor < 3 ? ['patroller'] : ['patroller', 'chaser', 'sleeper'];
  const wardens = [];
  for (let i = 0; i < cfg.wardens && pool.length > 0; i++) {
    const post = pool.splice(Math.floor(rng() * pool.length), 1)[0];
    if (!post) break;
    const kind = kinds[i % kinds.length];
    const cat = makeWarden(kind, post.x, post.y, patrolRoute(maze, post.x, post.y, rng, 3), maze);
    cat.speed *= cfg.wardenSpeed;
    wardens.push(cat);
  }
  Object.assign(state, {
    maze,
    exit,
    shards,
    oils,
    keys,
    doors,
    compasses,
    wardens,
    player: makePlayer(start.x, start.y, cfg.oilMax),
    visited: new Set([start.y * maze.cols + start.x]),
    totalCorridor: corridorCells(maze).length,
    floorTime: 0,
    oilDrain: cfg.oilDrain,
    screen: 'playing',
    paused: false,
    paintTrail: [],
    timeLimitLeft: cfg.timeLimit,
  });
  if (state.carry) {
    state.player.shards = state.carry.shards;
    state.player.bells = state.carry.bells;
    state.player.deaths = state.carry.deaths;
    state.player.moves = state.carry.moves;
  }
  state.player.compasses = compasses.length > 0 ? 1 : 0;
}

function seedFor(state, floor) {
  return state.mode === 'endless' ? SEEDS[(floor - 1) % SEEDS.length] : SEEDS[floor - 1];
}

function newRun(mode) {
  const state = window.__lanternGame.state;
  state.mode = mode;
  state.modeName = mode === 'story' ? 'STORY' : mode === 'endless' ? 'ENDLESS' : 'TIME TRIAL';
  state.floor = 1;
  state.runTime = 0;
  state.totalVisited = 0;
  state.carry = null;
  state.trialLeft = mode === 'trial' ? 480 : null;
  buildFloor(state, 1, SEEDS[0]);
}

function snapshotCarry(state, bonusBell) {
  return {
    shards: state.player.shards,
    bells: state.player.bells + (bonusBell ? 1 : 0),
    deaths: state.player.deaths,
    moves: state.player.moves,
  };
}

function nextFloor(state) {
  state.carry = snapshotCarry(state, true);
  state.totalVisited += state.visited.size;
  state.floor += 1;
  if (state.mode === 'endless') {
    // Endless truly rises past floor 12: more cats, faster cats,
    // faster glaze drain (see floorConfig), seeds cycling 1-48.
    buildFloor(state, state.floor, seedFor(state, state.floor));
    return;
  }
  if (state.floor > FLOOR_COUNT) {
    state.screen = 'victory';
    if (!state.bestTime || state.runTime < state.bestTime) {
      state.bestTime = state.runTime;
      try { localStorage.setItem('porcelainTideBest', String(state.bestTime)); } catch (e) { /* private mode */ }
    }
    sfx.win();
    return;
  }
  buildFloor(state, state.floor, SEEDS[state.floor - 1]);
  sfx.floor();
}

function markVisited(state) {
  const p = state.player;
  const tx = Math.round(p.fx);
  const ty = Math.round(p.fy);
  state.visited.add(ty * state.maze.cols + tx);
  const last = state.paintTrail[state.paintTrail.length - 1];
  if (!last || last.x !== tx || last.y !== ty) {
    state.paintTrail.push({ x: tx, y: ty });
    if (state.paintTrail.length > 36) state.paintTrail.shift();
  }
}

function collectFrom(list, tx, ty, onTake) {
  for (const item of list) {
    if (!item.taken && item.x === tx && item.y === ty) {
      item.taken = true;
      onTake();
    }
  }
}

function checkPickups(state) {
  const p = state.player;
  const tx = Math.round(p.fx);
  const ty = Math.round(p.fy);
  collectFrom(state.shards, tx, ty, () => { p.shards += 1; p.oil = Math.min(p.oilMax, p.oil + 2); sfx.shard(); });
  collectFrom(state.oils, tx, ty, () => { p.oil = Math.min(p.oilMax, p.oil + 25); sfx.oil(); });
  collectFrom(state.keys, tx, ty, () => { p.keys += 1; sfx.key(); });
  collectFrom(state.compasses, tx, ty, () => { p.compasses += 1; sfx.compass(); });
  if (tx === state.exit.x && ty === state.exit.y) {
    state.screen = 'floorDone';
    sfx.exit();
  }
}

function checkCaught(state) {
  const p = state.player;
  if (p.invulnLeft > 0) return;
  for (const w of state.wardens) {
    if (Math.hypot(w.x - p.fx, w.y - p.fy) >= 0.6) continue;
    // Caught: lose oil, flash, brief mercy window, back to the entrance.
    p.oil = Math.max(0, p.oil - 10);
    p.caughtFlash = 0.6;
    p.invulnLeft = 2.5;
    p.tileX = 1;
    p.tileY = 1;
    p.fx = 1;
    p.fy = 1;
    p.fromX = 1;
    p.fromY = 1;
    p.toX = 1;
    p.toY = 1;
    p.moving = false;
    sfx.caught();
    return;
  }
}

function update(state, dt) {
  state.time += dt;
  if (state.screen !== 'playing' || state.paused) return;
  state.runTime += dt;
  state.floorTime += dt;
  for (const field of ['trialLeft', 'timeLimitLeft']) {
    if (state[field] === null) continue;
    state[field] -= dt;
    if (state[field] <= 0) {
      state.screen = 'gameOver';
      sfx.lose();
      return;
    }
  }
  playerUpdate(state.player, dt, state.oilDrain);
  if (state.player.oil <= 0) {
    // Death costs half the shards, permanently, then the floor restarts.
    state.shardsLost = Math.floor(state.player.shards / 2);
    state.player.shards -= state.shardsLost;
    state.player.deaths += 1;
    state.screen = 'gameOver';
    sfx.lose();
    return;
  }
  for (const w of state.wardens) updateWarden(w, dt, state.player, state.maze, state.exit);
  markVisited(state);
  checkPickups(state);
  if (state.screen === 'playing') checkCaught(state);
}

function bellLure(state) {
  if (!playerUseBell(state.player)) return;
  sfx.bell();
  for (const w of state.wardens) {
    if (w.state === 'sleep') {
      w.state = 'guard';
    } else {
      w.state = 'chase';
      w.chaseLeft = 4;
    }
  }
}

function initGame() {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const state = {
    viewW: 1280,
    viewH: 720,
    time: 0,
    screen: 'title',
    mode: 'story',
    modeName: 'STORY',
    floor: 1,
    runTime: 0,
    floorTime: 0,
    totalVisited: 0,
    maze: null,
    exit: { x: 1, y: 1 },
    player: makePlayer(1, 1, 100),
    shards: [],
    oils: [],
    keys: [],
    doors: [],
    compasses: [],
    wardens: [],
    visited: new Set(),
    totalCorridor: 1,
    oilDrain: 0.6,
    fogCanvas: document.createElement('canvas'),
    carry: null,
    trialLeft: null,
    timeLimitLeft: null,
    shardsLost: 0,
    clickPath: null,
    paused: false,
    paintTrail: [],
    bestTime: (() => { try { const v = Number(localStorage.getItem('porcelainTideBest')); return v > 0 ? v : null; } catch (e) { return null; } })(),
  };
  state.fogCanvas.width = 1280;
  state.fogCanvas.height = 720;
  window.__lanternGame = {
    state,
    solvePath() {
      const p = state.player;
      return bfsPath(state.maze, Math.round(p.fx), Math.round(p.fy), state.exit.x, state.exit.y);
    },
    startRun(mode, floor) {
      newRun(mode);
      if (floor && floor > 1) {
        state.carry = { shards: 0, bells: 2, deaths: 0, moves: 0 };
        state.floor = floor;
        buildFloor(state, floor, seedFor(state, floor));
      }
    },
  };

  const held = {};
  window.addEventListener('keydown', (e) => {
    ensureAudio();
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
    if (e.repeat) return;
    held[e.key] = true;
    if (state.screen === 'title') {
      if (e.key === '1') newRun('story');
      else if (e.key === '2') newRun('endless');
      else if (e.key === '3') newRun('trial');
      return;
    }
    if (e.key === 'Enter' && state.screen === 'floorDone') { nextFloor(state); return; }
    if (e.key === 'Enter' && state.screen === 'gameOver') {
      state.carry = snapshotCarry(state, false);
      buildFloor(state, state.floor, seedFor(state, state.floor));
      return;
    }
    if (e.key === 'Enter' && state.screen === 'victory') { state.screen = 'title'; return; }
    if (state.screen !== 'playing') return;
    const key = e.key.toLowerCase();
    if (key === 'p') { state.paused = !state.paused; return; }
    if (state.paused) return;
    if (key === 'c' && playerUseCompass(state.player)) sfx.compass();
    if (key === 'b') bellLure(state);
    if (key === 'm') toggleMute();
  });
  window.addEventListener('keyup', (e) => { held[e.key] = false; });

  canvas.addEventListener('click', (e) => {
    ensureAudio(); // click also starts the music loop
    if (state.screen === 'title') { newRun('story'); return; }
    if (state.screen !== 'playing' || state.paused) return;
    const rect = canvas.getBoundingClientRect();
    const mx = (e.clientX - rect.left) * (canvas.width / rect.width);
    const my = (e.clientY - rect.top) * (canvas.height / rect.height);
    const cam = cameraFor(state);
    const tx = Math.floor((mx - PLAY.x + cam.x) / TILE);
    const ty = Math.floor((my - PLAY.y + cam.y) / TILE);
    const path = bfsPath(state.maze, Math.round(state.player.fx), Math.round(state.player.fy), tx, ty);
    if (path && path.length > 1) state.clickPath = path.slice(1);
  });

  function keyboardDirection() {
    if (held.ArrowUp || held.w || held.W) return [0, -1];
    if (held.ArrowDown || held.s || held.S) return [0, 1];
    if (held.ArrowLeft || held.a || held.A) return [-1, 0];
    if (held.ArrowRight || held.d || held.D) return [1, 0];
    return null;
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const p = state.player;
    if (state.screen === 'playing' && !state.paused && !p.moving) {
      const dir = keyboardDirection();
      if (dir) {
        if (playerTryStep(p, dir[0], dir[1], state.maze, state.doors)) sfx.step();
      } else if (state.clickPath && state.clickPath.length > 0) {
        const next = state.clickPath[0];
        const sx = Math.round(p.fx);
        const sy = Math.round(p.fy);
        if (next.x === sx && next.y === sy) state.clickPath.shift();
        else if (playerTryStep(p, Math.sign(next.x - sx), Math.sign(next.y - sy), state.maze, state.doors)) sfx.step();
        else state.clickPath = null;
      }
    }
    update(state, dt);
    render(ctx, state);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

document.addEventListener('DOMContentLoaded', initGame);
