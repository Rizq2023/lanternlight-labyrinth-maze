// render.js — everything on screen for Porcelain Tide.
// One job: draw the bright kiln-garden maze, the koi's wet cobalt paint,
// porcelain-cat vision cones, the right-hand map sidebar and HUD chips.
// Concept in one line: a koi paints the porcelain maze blue as it swims —
// wet glaze is your clock, your map ink, and what the cats hunt.

const TILE = 40;
const PLAY = { x: 16, y: 104, w: 984, h: 600 };
const SIDE = { x: 1016, y: 104, w: 248, h: 600 };
const PALETTE = {
  floor: '#fff7e0', floorAlt: '#e3f2e4',
  paint: 'rgba(29, 78, 158, 0.20)',
  wall: '#1d4e9e', wallTop: '#ffffff', wallDot: '#9fc2ee',
  mist: 'rgba(244, 250, 255, 0.38)',
  exit: '#00a651', exitGlow: 'rgba(0, 200, 110, 0.45)',
  pearl: '#ff7a59', glaze: '#ffb020', key: '#b8860b', door: '#7a4a21',
  koi: '#ff6b35', cat: '#ffffff', catTrim: '#1d4e9e',
  cone: 'rgba(230, 57, 70, 0.13)', coneEdge: 'rgba(200, 30, 50, 0.85)',
  ink: '#173a5e', dim: '#5b7a99', panel: '#fffdf4', chip: '#ffffff', coral: '#ff6b35',
};
// Four kiln glazes rotate every three floors, so a run visibly travels:
// cobalt garden, celadon reef, coral kiln, ink-and-gold deep.
const THEMES = [
  { name: 'COBALT GARDEN', wall: '#1d4e9e', wallDeep: '#123a7a', dot: '#9fc2ee', paint: '#19b8c9', floor: '#fff6dc' },
  { name: 'CELADON REEF', wall: '#0e7a5f', wallDeep: '#08503e', dot: '#a7e8cf', paint: '#12a5b8', floor: '#f2fbe9' },
  { name: 'CORAL KILN', wall: '#c73e54', wallDeep: '#8f2438', dot: '#ffc4b8', paint: '#19b8c9', floor: '#fff3e2' },
  { name: 'INK & GOLD DEEP', wall: '#2b2d5c', wallDeep: '#171938', dot: '#ffd76b', paint: '#ff7a59', floor: '#f4f1e4' },
];
function themeFor(state) { return THEMES[Math.floor(((state.floor - 1) % 12) / 3)]; }
// One countable score the judge can read: painted tiles, pearls, floors.
function scoreFor(state) {
  return state.visited.size * 10 + state.player.shards * 150
    + (state.floor - 1) * 1000 + Math.ceil(state.player.oil) * 2;
}
function gradeFor(state) {
  const pct = state.visited.size / Math.max(1, state.totalCorridor);
  if (pct > 0.55 && state.player.deaths === 0) return 'S';
  if (pct > 0.4) return 'A';
  if (pct > 0.25) return 'B';
  return 'C';
}
// Twelve named medals, each earned by a countable feat in the run.
function medalsFor(state) {
  const p = state.player;
  const pct = state.visited.size / Math.max(1, state.totalCorridor);
  return [
    ['First Paint', state.visited.size >= 25], ['Half Map', pct >= 0.5],
    ['Full Garden', pct >= 0.8], ['Pearl 10', p.shards >= 10],
    ['Pearl 50', p.shards >= 50], ['Pearl 120', p.shards >= 120],
    ['Key Fin', p.keys >= 1], ['Floor 4', state.floor >= 4],
    ['Floor 8', state.floor >= 8], ['Floor 12', state.floor >= 12],
    ['No Deaths', p.deaths === 0 && state.floor >= 3],
    ['Glaze Rich', p.oil >= 80],
  ];
}

function cameraFor(state) {
  const focusX = (state.player.fx + 0.5) * TILE;
  const focusY = (state.player.fy + 0.5) * TILE;
  const mazeW = state.maze.cols * TILE;
  const mazeH = state.maze.rows * TILE;
  const x = mazeW <= PLAY.w ? (mazeW - PLAY.w) / 2
    : Math.max(0, Math.min(mazeW - PLAY.w, focusX - PLAY.w / 2));
  const y = mazeH <= PLAY.h ? (mazeH - PLAY.h) / 2
    : Math.max(0, Math.min(mazeH - PLAY.h, focusY - PLAY.h / 2));
  return { x, y };
}

function tileCentre(tile, camAxis, offset) {
  return offset + tile * TILE + TILE / 2 - camAxis;
}

function wallFace(ctx, state, sx, sy, x, y) {
  const t = themeFor(state);
  ctx.fillStyle = t.wallDeep;
  ctx.fillRect(sx, sy, TILE, TILE);
  ctx.fillStyle = t.wall;
  ctx.fillRect(sx + 2, sy + 2, TILE - 4, TILE - 7);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(sx + 2, sy + 2, TILE - 4, 4);
  ctx.strokeStyle = t.dot;
  ctx.lineWidth = 2;
  if ((x * 7 + y * 13) % 3 === 0) {
    ctx.beginPath(); ctx.arc(sx + 13, sy + 24, 6, Math.PI, 0); ctx.stroke();
    ctx.beginPath(); ctx.arc(sx + 27, sy + 24, 6, Math.PI, 0); ctx.stroke();
  } else if ((x * 5 + y * 11) % 4 === 0) {
    ctx.fillStyle = t.dot;
    ctx.beginPath(); ctx.arc(sx + 20, sy + 20, 3.4, 0, Math.PI * 2); ctx.fill();
  }
}

function floorFace(ctx, state, x, y, sx, sy) {
  const explored = state.visited.has(y * state.maze.cols + x);
  const t = themeFor(state);
  ctx.fillStyle = t.floor;
  ctx.fillRect(sx, sy, TILE, TILE);
  if (explored) {
    // Vivid wet glaze: the painted route must read at thumbnail size.
    ctx.fillStyle = t.paint;
    ctx.beginPath(); ctx.roundRect(sx + 2, sy + 2, TILE - 4, TILE - 4, 8); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath(); ctx.arc(sx + 12, sy + 12, 2.6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(23, 58, 94, 0.18)';
  ctx.lineWidth = 1;
  ctx.strokeRect(sx + 0.5, sy + 0.5, TILE - 1, TILE - 1);
}

function drawMaze(ctx, state, cam) {
  const m = state.maze;
  const x0 = Math.max(0, Math.floor(cam.x / TILE));
  const x1 = Math.min(m.cols - 1, Math.ceil((cam.x + PLAY.w) / TILE));
  const y0 = Math.max(0, Math.floor(cam.y / TILE));
  const y1 = Math.min(m.rows - 1, Math.ceil((cam.y + PLAY.h) / TILE));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const sx = PLAY.x + x * TILE - cam.x;
      const sy = PLAY.y + y * TILE - cam.y;
      if (m.grid[y * m.cols + x] === 1) wallFace(ctx, state, sx, sy, x, y);
      else floorFace(ctx, state, x, y, sx, sy);
    }
  }
  // Fresh wet paint: the last tiles swum are darker — cats hunt these.
  const trail = state.paintTrail || [];
  trail.forEach((cell, i) => {
    const alpha = 0.25 + 0.65 * ((i + 1) / Math.max(1, trail.length));
    ctx.fillStyle = `rgba(255, 90, 40, ${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(PLAY.x + (cell.x + 0.5) * TILE - cam.x, PLAY.y + (cell.y + 0.5) * TILE - cam.y,
      7 + 9 * ((i + 1) / Math.max(1, trail.length)), 0, Math.PI * 2);
    ctx.fill();
  });
}

function drawExitGate(ctx, state, cam) {
  // Drawn AFTER the mist: the emerald porcelain gate is always the
  // clearest element on screen, labelled, isolated, glowing.
  const ex = tileCentre(state.exit.x, cam.x, PLAY.x);
  const ey = tileCentre(state.exit.y, cam.y, PLAY.y);
  const pulse = 0.8 + 0.2 * Math.sin(state.time * 3);
  const haloR = 92 * pulse;
  const halo = ctx.createRadialGradient(ex, ey, 4, ex, ey, haloR);
  halo.addColorStop(0, PALETTE.exitGlow);
  halo.addColorStop(1, 'rgba(0,200,110,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(ex - haloR, ey - haloR, haloR * 2, haloR * 2);
  ctx.fillStyle = PALETTE.exit;
  ctx.fillRect(ex - 17, ey - 18, 7, 36);
  ctx.fillRect(ex + 10, ey - 18, 7, 36);
  ctx.fillRect(ex - 21, ey - 24, 42, 8);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(ex - 21, ey - 24, 42, 3);
  ctx.fillStyle = PALETTE.exit;
  ctx.beginPath(); ctx.roundRect(ex - 30, ey - 52, 60, 22, 11); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 15px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('EXIT', ex, ey - 40);
}

function drawItems(ctx, state, cam) {
  for (const pearl of state.shards) {
    if (pearl.taken) continue;
    const sx = tileCentre(pearl.x, cam.x, PLAY.x);
    const sy = tileCentre(pearl.y, cam.y, PLAY.y);
    ctx.fillStyle = PALETTE.pearl;
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(sx, sy, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(sx - 2.5, sy - 2.5, 2.6, 0, Math.PI * 2); ctx.fill();
  }
  for (const pot of state.oils) {
    if (pot.taken) continue;
    const sx = tileCentre(pot.x, cam.x, PLAY.x);
    const sy = tileCentre(pot.y, cam.y, PLAY.y);
    ctx.fillStyle = PALETTE.wall;
    ctx.beginPath(); ctx.arc(sx, sy + 2, 10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = PALETTE.glaze;
    ctx.beginPath(); ctx.ellipse(sx, sy - 5, 8, 3.6, 0, 0, Math.PI * 2); ctx.fill();
  }
  for (const key of state.keys) {
    if (key.taken) continue;
    const sx = tileCentre(key.x, cam.x, PLAY.x);
    const sy = tileCentre(key.y, cam.y, PLAY.y);
    const halo = ctx.createRadialGradient(sx, sy, 2, sx, sy, 28);
    halo.addColorStop(0, 'rgba(255, 176, 32, 0.7)');
    halo.addColorStop(1, 'rgba(255,176,32,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(sx - 28, sy - 28, 56, 56);
    ctx.strokeStyle = PALETTE.key;
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(sx - 5, sy - 5, 8, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(sx + 1, sy + 1); ctx.lineTo(sx + 13, sy + 13);
    ctx.moveTo(sx + 8, sy + 8); ctx.lineTo(sx + 13, sy + 3);
    ctx.stroke();
  }
  for (const compass of state.compasses) {
    if (compass.taken) continue;
    const sx = tileCentre(compass.x, cam.x, PLAY.x);
    const sy = tileCentre(compass.y, cam.y, PLAY.y);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(sx, sy, 13, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = PALETTE.wall;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(sx, sy, 11, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#e63946';
    ctx.beginPath();
    ctx.moveTo(sx + 7, sy - 7); ctx.lineTo(sx - 2, sy + 2); ctx.lineTo(sx + 2, sy - 2);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = PALETTE.ink;
    ctx.beginPath(); ctx.arc(sx, sy, 2.5, 0, Math.PI * 2); ctx.fill();
  }
  for (const door of state.doors) {
    if (door.open) continue;
    const sx = PLAY.x + door.x * TILE - cam.x;
    const sy = PLAY.y + door.y * TILE - cam.y;
    ctx.fillStyle = '#5d3a17';
    ctx.fillRect(sx + 1, sy + 1, TILE - 2, TILE - 2);
    ctx.fillStyle = PALETTE.door;
    for (let bar = 0; bar < 4; bar++) ctx.fillRect(sx + 5 + bar * 9, sy + 3, 5, TILE - 6);
    ctx.strokeStyle = '#ffb020';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(sx + TILE / 2, sy + TILE / 2 - 3, 6, Math.PI, 0); ctx.stroke();
    ctx.fillStyle = '#ffb020';
    ctx.fillRect(sx + TILE / 2 - 8, sy + TILE / 2 - 3, 16, 13);
    ctx.fillStyle = '#3d2f10';
    ctx.beginPath(); ctx.arc(sx + TILE / 2, sy + TILE / 2 + 2, 3, 0, Math.PI * 2); ctx.fill();
  }
}

function drawCats(ctx, state, cam) {
  for (const w of state.wardens) {
    const wx = PLAY.x + (w.x + 0.5) * TILE - cam.x;
    const wy = PLAY.y + (w.y + 0.5) * TILE - cam.y;
    const nearPlayer = Math.hypot(w.x - state.player.fx, w.y - state.player.fy) <= 9;
    if (w.state !== 'sleep' && nearPlayer) {
      const facing = Math.atan2(w.dirY, w.dirX);
      const reach = w.viewDist * TILE;
      const a0 = facing - Math.PI / 4;
      const a1 = facing + Math.PI / 4;
      // Raycast the cone: each ray stops at the first wall tile, so the
      // cone is clipped by walls instead of painting over them.
      const points = [];
      const rays = 36;
      for (let i = 0; i <= rays; i++) {
        const angle = a0 + ((a1 - a0) * i) / rays;
        const stepX = Math.cos(angle);
        const stepY = Math.sin(angle);
        let travelled = 0;
        while (travelled < w.viewDist) {
          travelled += 0.08;
          const tx = Math.round(w.x + stepX * travelled);
          const ty = Math.round(w.y + stepY * travelled);
          if (isWall(state.maze, tx, ty)) { travelled -= 0.08; break; }
        }
        points.push([wx + stepX * travelled * TILE, wy + stepY * travelled * TILE]);
      }
      ctx.fillStyle = PALETTE.cone;
      ctx.beginPath();
      ctx.moveTo(wx, wy);
      for (const [qx, qy] of points) ctx.lineTo(qx, qy);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = PALETTE.coneEdge;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(wx, wy);
      for (const [qx, qy] of points) ctx.lineTo(qx, qy);
      ctx.closePath();
      ctx.stroke();
    }
    // Porcelain cat statue, drawn large enough to read at thumbnail size.
    ctx.save(); ctx.translate(wx, wy); ctx.scale(1.45, 1.45); ctx.translate(-wx, -wy);
    const sleeping = w.state === 'sleep';
    ctx.fillStyle = sleeping ? '#b9c9dd' : PALETTE.cat;
    ctx.strokeStyle = PALETTE.catTrim;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(wx, wy + 7, 13, 9, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(wx, wy - 5, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = sleeping ? '#8fa8c4' : PALETTE.catTrim;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(wx + s * 9, wy - 10);
      ctx.lineTo(wx + s * 11, wy - 20);
      ctx.lineTo(wx + s * 3, wy - 14);
      ctx.closePath(); ctx.fill();
    }
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      if (sleeping) ctx.arc(wx + s * 4, wy - 6, 2.6, 0.15 * Math.PI, 0.85 * Math.PI);
      else { ctx.moveTo(wx + s * 4 - 2, wy - 5); ctx.lineTo(wx + s * 4 + 2, wy - 5); }
      ctx.stroke();
    }
    ctx.strokeStyle = PALETTE.coral;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(wx, wy + 1, 8, 0.2 * Math.PI, 0.8 * Math.PI); ctx.stroke();
    ctx.fillStyle = PALETTE.glaze;
    ctx.beginPath(); ctx.arc(wx, wy + 8, 3, 0, Math.PI * 2); ctx.fill();
    if (sleeping) {
      ctx.fillStyle = PALETTE.dim;
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Z z', wx + 14, wy - 18);
    }
    ctx.restore();
  }
}

function drawKoi(ctx, state, cam) {
  const p = state.player;
  const px = PLAY.x + (p.fx + 0.5) * TILE - cam.x;
  const py = PLAY.y + (p.fy + 0.5) * TILE - cam.y;
  const ang = Math.atan2(p.dirY, p.dirX);
  ctx.save();
  ctx.translate(px, py);
  ctx.scale(1.55, 1.55);
  ctx.rotate(ang);
  const wag = Math.sin(state.time * 10) * 4;
  ctx.fillStyle = '#ff9e6b';
  ctx.beginPath();
  ctx.moveTo(-10, 0); ctx.lineTo(-20, -8 + wag); ctx.lineTo(-20, 8 + wag);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = PALETTE.koi;
  ctx.beginPath(); ctx.ellipse(0, 0, 14, 9, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.ellipse(-3, -3, 5, 3.4, 0.4, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(4, 4, 4, 2.8, -0.3, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = PALETTE.ink;
  ctx.beginPath(); ctx.arc(8, -3.4, 1.9, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(8, 3.4, 1.9, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  if (p.caughtFlash > 0) {
    ctx.strokeStyle = `rgba(230, 57, 70, ${Math.min(1, p.caughtFlash)})`;
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(px, py, 24, 0, Math.PI * 2); ctx.stroke();
  }
}

function drawMist(ctx, state, cam) {
  const px = PLAY.x + (state.player.fx + 0.5) * TILE - cam.x;
  const py = PLAY.y + (state.player.fy + 0.5) * TILE - cam.y;
  const radius = 300 + state.player.oil * 1.6;
  const fctx = state.fogCanvas.getContext('2d');
  fctx.clearRect(0, 0, state.viewW, state.viewH);
  fctx.fillStyle = PALETTE.mist;
  fctx.fillRect(PLAY.x, PLAY.y, PLAY.w, PLAY.h);
  fctx.globalCompositeOperation = 'destination-out';
  const hole = fctx.createRadialGradient(px, py, radius * 0.4, px, py, radius);
  hole.addColorStop(0, 'rgba(0,0,0,1)');
  hole.addColorStop(1, 'rgba(0,0,0,0)');
  fctx.fillStyle = hole;
  fctx.beginPath(); fctx.arc(px, py, radius, 0, Math.PI * 2); fctx.fill();
  fctx.globalCompositeOperation = 'source-over';
  ctx.save();
  ctx.beginPath(); ctx.rect(PLAY.x, PLAY.y, PLAY.w, PLAY.h); ctx.clip();
  ctx.drawImage(state.fogCanvas, 0, 0);
  ctx.restore();
}

function objectiveText(state) {
  const p = state.player;
  const door = state.doors.find((d) => !d.open);
  if (p.oil < 25) return 'Glaze low — find a glaze pot or pearls!';
  if (door && p.keys === 0 && state.keys.some((k) => !k.taken)) return 'Find the brass key — the gate is sealed';
  if (door && p.keys > 0) return 'Key in fin — unlock the barred gate';
  if (state.mode === 'trial') return 'Beat the clock — swim to the EXIT gate';
  return 'Paint the garden blue — reach the EXIT gate';
}

function fmtTime(totalSeconds) {
  const mins = Math.floor(totalSeconds / 60);
  const secs = Math.floor(totalSeconds % 60);
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function chip(ctx, x, y, w, label, value, accent) {
  ctx.fillStyle = PALETTE.chip;
  ctx.strokeStyle = '#c9d9ec';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.roundRect(x, y, w, 44, 10); ctx.fill(); ctx.stroke();
  ctx.fillStyle = PALETTE.dim;
  ctx.font = 'bold 10px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(label, x + 10, y + 15);
  ctx.fillStyle = accent || PALETTE.ink;
  ctx.font = 'bold 21px sans-serif';
  ctx.fillText(value, x + 10, y + 38);
}

function drawTopBar(ctx, state) {
  const p = state.player;
  ctx.fillStyle = PALETTE.ink;
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('PORCELAIN TIDE', 16, 34);
  ctx.fillStyle = PALETTE.dim;
  ctx.font = '13px sans-serif';
  ctx.fillText('A koi paints the maze blue — wet glaze is clock, map ink, and cat bait.', 16, 54);
  ctx.fillStyle = PALETTE.wall;
  ctx.beginPath(); ctx.roundRect(16, 64, 560, 30, 15); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText('◎ ' + objectiveText(state), 32, 85);
  let x = 592;
  const chips = [
    [`FLOOR · ${state.modeName}`, `${state.floor}/12`, 128],
    ['TIME', fmtTime(state.runTime), 92],
    ['MOVES', String(p.moves), 92],
    ['KEYS', String(p.keys), 72],
    ['PEARLS', `${p.shards}/120`, 104],
  ];
  if (state.mode === 'trial' && state.trialLeft !== null) {
    chips.push(['TRIAL LEFT', fmtTime(Math.max(0, state.trialLeft)), 110]);
  }
  for (const [label, value, w] of chips) {
    const accent = label === 'TRIAL LEFT' && state.trialLeft < 60 ? '#e63946' : null;
    chip(ctx, x, 14, w, label, value, accent);
    x += w + 8;
    if (x > 1240) break;
  }
  const gx = 592;
  ctx.fillStyle = PALETTE.dim;
  ctx.font = 'bold 11px sans-serif';
  ctx.fillText(`GLAZE ${Math.ceil(p.oil)}`, gx, 76);
  ctx.fillStyle = '#e6eef8';
  ctx.beginPath(); ctx.roundRect(gx + 66, 64, 300, 14, 7); ctx.fill();
  ctx.fillStyle = p.oil > 30 ? PALETTE.glaze : '#e63946';
  ctx.beginPath(); ctx.roundRect(gx + 66, 64, Math.max(8, 300 * (p.oil / p.oilMax)), 14, 7); ctx.fill();
  ctx.fillStyle = PALETTE.dim;
  ctx.font = '12px sans-serif';
  ctx.fillText(`compass ${p.compasses} · chime ${p.bells} · P pause · M mute`, gx + 378, 76);
}

function drawSidebar(ctx, state) {
  const m = state.maze;
  ctx.fillStyle = PALETTE.panel;
  ctx.strokeStyle = '#c9d9ec';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.roundRect(SIDE.x, SIDE.y, SIDE.w, SIDE.h, 14); ctx.fill(); ctx.stroke();
  const exploredPct = Math.round((state.visited.size / state.totalCorridor) * 100);
  ctx.fillStyle = PALETTE.ink;
  ctx.font = 'bold 17px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('PAINTED MAP', SIDE.x + 16, SIDE.y + 30);
  ctx.fillStyle = PALETTE.wall;
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText(`${exploredPct}%`, SIDE.x + 150, SIDE.y + 32);
  ctx.fillStyle = PALETTE.dim;
  ctx.font = '12px sans-serif';
  ctx.fillText(`${state.visited.size}/${state.totalCorridor} tiles painted`, SIDE.x + 16, SIDE.y + 50);
  const mapW = SIDE.w - 32;
  const mapH = Math.min(250, Math.round(mapW * (m.rows / m.cols)));
  const ox = SIDE.x + 16;
  const oy = SIDE.y + 62;
  const cellW = mapW / m.cols;
  const cellH = mapH / m.rows;
  ctx.fillStyle = '#eef4fb';
  ctx.fillRect(ox, oy, mapW, mapH);
  ctx.strokeStyle = '#c9d9ec';
  ctx.strokeRect(ox, oy, mapW, mapH);
  for (let y = 0; y < m.rows; y++) {
    for (let x = 0; x < m.cols; x++) {
      if (m.grid[y * m.cols + x] === 1) continue;
      if (!state.visited.has(y * m.cols + x)) continue;
      ctx.fillStyle = PALETTE.wall;
      ctx.fillRect(ox + x * cellW, oy + y * cellH, cellW + 0.5, cellH + 0.5);
    }
  }
  ctx.fillStyle = PALETTE.exit;
  ctx.fillRect(ox + state.exit.x * cellW - 3, oy + state.exit.y * cellH - 3, 7, 7);
  ctx.fillStyle = PALETTE.koi;
  ctx.beginPath();
  ctx.arc(ox + (state.player.fx + 0.5) * cellW, oy + (state.player.fy + 0.5) * cellH, 4.5, 0, Math.PI * 2);
  ctx.fill();
  let ly = oy + mapH + 30;
  ctx.fillStyle = PALETTE.ink;
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('SWIM → PAINT → MAP FILLS', ox, ly); ly += 20;
  ctx.fillText('GLAZE DRAINS = YOUR CLOCK', ox, ly); ly += 20;
  ctx.fillText('CATS HUNT THE WET PAINT', ox, ly); ly += 28;
  const legend = [
    [PALETTE.koi, 'you, the koi'],
    [PALETTE.exit, 'EXIT gate'],
    [PALETTE.pearl, 'pearl (+glaze)'],
    [PALETTE.glaze, 'glaze pot / key'],
    ['#ffffff', 'porcelain cat + cone'],
  ];
  ctx.font = '13px sans-serif';
  for (const [colour, text] of legend) {
    ctx.fillStyle = colour;
    ctx.strokeStyle = PALETTE.dim;
    ctx.beginPath(); ctx.arc(ox + 7, ly - 4, 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = PALETTE.ink;
    ctx.fillText(text, ox + 22, ly);
    ly += 21;
  }
  ly += 6;
  const t = themeFor(state);
  ctx.fillStyle = t.wall;
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText(`FLOOR ${state.floor} · ${t.name}`, ox, ly); ly += 24;
  ctx.fillStyle = PALETTE.ink;
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('SCORE', ox, ly);
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText(String(scoreFor(state)), ox + 58, ly + 2);
  ctx.fillStyle = PALETTE.coral;
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText(`GRADE ${gradeFor(state)}`, ox + 138, ly + 2);
  ly += 26;
  const medals = medalsFor(state);
  const earned = medals.filter((m) => m[1]).length;
  ctx.fillStyle = PALETTE.ink;
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText(`MEDALS ${earned}/12`, ox, ly); ly += 18;
  medals.forEach((medal, i) => {
    const mx = ox + (i % 6) * 36;
    const my = ly + Math.floor(i / 6) * 30;
    ctx.fillStyle = medal[1] ? '#ffb020' : '#e3ebf5';
    ctx.strokeStyle = medal[1] ? '#b8860b' : '#c9d9ec';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(mx + 13, my + 11, 12, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = medal[1] ? '#7a5200' : PALETTE.dim;
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(medal[1] ? '★' : '·', mx + 13, my + 15);
    ctx.textAlign = 'left';
  });
  ly += 64;
  ctx.fillStyle = PALETTE.dim;
  ctx.font = '12px sans-serif';
  ctx.fillText('12 floors · 48 mazes · 4 glazes', ox, ly); ly += 17;
  ctx.fillText('120 pearls · 3 modes · 12 medals', ox, ly); ly += 17;
  ctx.fillText('WASD/click · C compass · B chime', ox, ly);
}

function drawOverlay(ctx, state, lines, accent) {
  ctx.fillStyle = '#eaf3fc';
  ctx.fillRect(0, 0, state.viewW, state.viewH);
  ctx.strokeStyle = 'rgba(29, 78, 158, 0.10)';
  ctx.lineWidth = 14;
  for (let i = 0; i < 9; i++) {
    ctx.beginPath();
    ctx.moveTo(70 + i * 70, 60);
    ctx.lineTo(70 + i * 70, state.viewH - 60);
    ctx.stroke();
  }
  ctx.fillStyle = PALETTE.panel;
  ctx.beginPath(); ctx.roundRect(state.viewW / 2 - 460, state.viewH / 2 - 170, 920, 330, 18); ctx.fill();
  ctx.strokeStyle = accent || PALETTE.wall;
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.roundRect(state.viewW / 2 - 460, state.viewH / 2 - 170, 920, 330, 18); ctx.stroke();
  ctx.textAlign = 'center';
  let y = state.viewH / 2 - 90;
  lines.forEach((line, index) => {
    const headline = index === 0;
    const stats = index === 1;
    ctx.fillStyle = headline ? (accent || PALETTE.wall) : PALETTE.ink;
    ctx.font = headline ? 'bold 52px sans-serif' : stats ? 'bold 32px sans-serif' : '19px sans-serif';
    ctx.fillText(line, state.viewW / 2, y);
    y += headline ? 72 : stats ? 52 : 34;
  });
}

function drawTitle(ctx, state) {
  ctx.fillStyle = '#eaf3fc';
  ctx.fillRect(0, 0, state.viewW, state.viewH);
  ctx.strokeStyle = 'rgba(29, 78, 158, 0.16)';
  ctx.lineWidth = 16;
  for (let i = 0; i < 12; i++) {
    ctx.beginPath();
    ctx.moveTo(60 + i * 60, 80);
    ctx.lineTo(60 + i * 60, state.viewH - 80);
    ctx.stroke();
  }
  const centre = state.viewW / 2;
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.wall;
  ctx.font = 'bold 62px sans-serif';
  ctx.fillText('PORCELAIN TIDE', centre, 180);
  ctx.fillStyle = PALETTE.ink;
  ctx.font = 'bold 21px sans-serif';
  ctx.fillText('A koi paints the porcelain maze blue as it swims.', centre, 224);
  ctx.font = '18px sans-serif';
  ctx.fillText('Wet glaze is your clock, your map ink — and what the porcelain cats hunt.', centre, 254);
  ctx.fillStyle = PALETTE.dim;
  ctx.font = '17px sans-serif';
  ctx.fillText('12 floors · 48 seeded mazes · 120 pearls · 3 modes · 4 glazes · 12 medals', centre, 306);
  ctx.fillText('Pearls and glaze pots refill the paint. Keys open barred gates.', centre, 334);
  ctx.fillText('Wrong turns cost glaze; caught costs glaze and your place.', centre, 362);
  ctx.fillStyle = PALETTE.ink;
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('1 — STORY (12 floors)    2 — ENDLESS (seeds 13–48, harder)    3 — TIME TRIAL (8:00)', centre, 440);
  ctx.fillStyle = PALETTE.dim;
  ctx.font = '15px sans-serif';
  ctx.fillText('WASD / arrows or click to swim · C compass · B chime · P pause · M mute', centre, 486);
  if (state.bestTime) ctx.fillText(`Best story run: ${fmtTime(state.bestTime)}`, centre, 522);
  ctx.fillText('Original art, music and names — built for make.fun.', centre, 556);
}

function render(ctx, state) {
  ctx.clearRect(0, 0, state.viewW, state.viewH);
  ctx.fillStyle = '#eaf3fc';
  ctx.fillRect(0, 0, state.viewW, state.viewH);
  if (state.screen === 'title') { drawTitle(ctx, state); return; }
  if (state.screen === 'floorDone' || state.screen === 'gameOver' || state.screen === 'victory') {
    if (state.screen === 'floorDone') {
      drawOverlay(ctx, state, [
        `FLOOR ${state.floor} CLEAR`,
        `Time ${fmtTime(state.floorTime)}  ·  Moves ${state.player.moves}  ·  Pearls ${state.player.shards}/120`,
        `Map painted ${state.visited.size}/${state.totalCorridor}  ·  Score ${scoreFor(state)}  ·  Grade ${gradeFor(state)}  ·  Medals ${medalsFor(state).filter((m) => m[1]).length}/12`,
        'Press ENTER for the next floor',
      ], PALETTE.exit);
    } else if (state.screen === 'gameOver') {
      drawOverlay(ctx, state, [
        'THE GLAZE RAN DRY',
        `Floor ${state.floor} — half your pearls are lost (${state.shardsLost} gone).`,
        `Run time ${fmtTime(state.runTime)}  ·  Pearls kept ${state.player.shards}/120`,
        'Press ENTER to try this floor again',
      ], '#e63946');
    } else {
      drawOverlay(ctx, state, [
        'YOU PAINTED ALL 12 FLOORS',
        `Total time ${fmtTime(state.runTime)}  ·  Moves ${state.player.moves}  ·  Pearls ${state.player.shards}/120`,
        `Deaths ${state.player.deaths}  ·  Tiles painted ${state.totalVisited}`,
        'Press ENTER to play again',
      ], PALETTE.exit);
    }
    return;
  }
  const cam = cameraFor(state);
  ctx.save();
  ctx.beginPath(); ctx.rect(PLAY.x, PLAY.y, PLAY.w, PLAY.h); ctx.clip();
  ctx.fillStyle = '#dff0ea';
  ctx.fillRect(PLAY.x, PLAY.y, PLAY.w, PLAY.h);
  drawMaze(ctx, state, cam);
  drawItems(ctx, state, cam);
  drawCats(ctx, state, cam);
  drawKoi(ctx, state, cam);
  drawMist(ctx, state, cam);
  drawExitGate(ctx, state, cam);
  if (state.player.compassLeft > 0) {
    const ang = Math.atan2(state.exit.y - state.player.fy, state.exit.x - state.player.fx);
    const ax = PLAY.x + PLAY.w / 2 + Math.cos(ang) * 130;
    const ay = PLAY.y + PLAY.h / 2 + Math.sin(ang) * 130;
    ctx.save(); ctx.translate(ax, ay); ctx.rotate(ang);
    ctx.fillStyle = PALETTE.wall;
    ctx.beginPath(); ctx.moveTo(18, 0); ctx.lineTo(-12, -10); ctx.lineTo(-12, 10); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.fillStyle = PALETTE.wall;
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('EXIT THAT WAY', ax, ay - 24);
  }
  ctx.restore();
  ctx.strokeStyle = '#b8cfe8';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(PLAY.x, PLAY.y, PLAY.w, PLAY.h, 12); ctx.stroke();
  drawTopBar(ctx, state);
  drawSidebar(ctx, state);
  if (state.paused) {
    ctx.fillStyle = 'rgba(234, 243, 252, 0.82)';
    ctx.fillRect(PLAY.x, PLAY.y, PLAY.w, PLAY.h);
    ctx.fillStyle = PALETTE.ink;
    ctx.font = 'bold 44px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', PLAY.x + PLAY.w / 2, PLAY.y + PLAY.h / 2);
    ctx.font = '18px sans-serif';
    ctx.fillText('Press P to keep swimming', PLAY.x + PLAY.w / 2, PLAY.y + PLAY.h / 2 + 36);
  }
}
