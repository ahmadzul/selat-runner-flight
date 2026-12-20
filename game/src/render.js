// Painting the world: a projected heightfield grid (sea, shore, fields,
// river, forest, ridge), scattered trees and houses, landmarks, glowing
// rings, the aircraft in chase view or a cockpit frame, and weather.
// Everything is drawn from the same functions the physics uses.
import { WORLD } from './config.js';
import { FIELD_COLOURS, LANDMARKS, hash2, shoreX, surfaceAt, terrainHeight } from './world.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

const rgbCache = new Map();
function rgb(hex) {
  if (!rgbCache.has(hex)) rgbCache.set(hex, [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)]);
  return rgbCache.get(hex);
}
export function mix(hexA, hexB, t) {
  const a = rgb(hexA), b = rgb(hexB);
  return `rgb(${Math.round(lerp(a[0], b[0], t))},${Math.round(lerp(a[1], b[1], t))},${Math.round(lerp(a[2], b[2], t))})`;
}
export function shade(hex, f) {
  const a = rgb(hex);
  return `rgb(${clamp(Math.round(a[0] * f), 0, 255)},${clamp(Math.round(a[1] * f), 0, 255)},${clamp(Math.round(a[2] * f), 0, 255)})`;
}

// Camera: behind and above the aircraft (chase) or at the pilot's eyes.
export function makeCamera(g, W, H) {
  const p = g.plane;
  const fx = Math.sin(p.heading), fz = Math.cos(p.heading);
  const chase = g.camMode === 'chase';
  const back = chase ? 46 : -2, up = chase ? 15 : 4.5;
  const cam = {
    x: p.x - fx * back, z: p.z - fz * back, y: p.y + up,
    heading: p.heading, pitch: p.pitch * (chase ? 0.5 : 0.85) - (chase ? 0.045 : 0),
    roll: p.roll * (chase ? 0.52 : 0.88), focal: H * 1.02, cx: W / 2, cy: H * 0.52,
  };
  cam.fx = fx; cam.fz = fz; cam.rx = Math.cos(p.heading); cam.rz = -Math.sin(p.heading);
  return cam;
}

export function project(cam, x, y, z) {
  const dx = x - cam.x, dz = z - cam.z, dy = y - cam.y;
  const depth0 = dx * cam.fx + dz * cam.fz;
  const side = dx * cam.rx + dz * cam.rz;
  const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
  const depth = depth0 * cp + dy * sp;
  const up = dy * cp - depth0 * sp;
  if (depth < 4) return null;
  let sx = cam.cx + (side / depth) * cam.focal;
  let sy = cam.cy - (up / depth) * cam.focal;
  const cr = Math.cos(-cam.roll), sr = Math.sin(-cam.roll);
  const ox = sx - cam.cx, oy = sy - cam.cy;
  sx = cam.cx + ox * cr - oy * sr; sy = cam.cy + ox * sr + oy * cr;
  return { x: sx, y: sy, depth, scale: cam.focal / depth };
}

const SURFACE = {
  sea: '#1d6f9e', river: '#2b84b4', sand: '#e6d29a', grass: '#6da34e', forest: '#3e7040',
  rock: '#8a7f74', snow: '#eef3f6', runway: '#3c4148',
};

function groundColour(g, x, z, h, depth) {
  const m = g.mission;
  const kind = surfaceAt(x, z, h);
  let base = SURFACE[kind];
  if (kind === 'field') base = FIELD_COLOURS[Math.floor(hash2(Math.floor(x / 340) * 3, Math.floor(z / 340) * 7) * FIELD_COLOURS.length)];
  if (kind === 'sea') base = hash2(Math.floor(x / 70), Math.floor(z / 70)) > 0.965 ? '#8fd0e4' : (hash2(Math.floor(x / 420), Math.floor(z / 420)) > 0.5 ? '#1d6f9e' : '#226f96'); // sun glints
  if (kind === 'forest') base = hash2(Math.floor(x / 130), Math.floor(z / 130)) > 0.5 ? '#35663a' : '#47804a';
  const slopeLight = clamp(0.86 + (terrainHeight(x + 60, z) - h) / 260, 0.62, 1.18);
  let col = shade(base, slopeLight * m.light * (kind === 'sea' ? 1.05 : 1));
  const fogT = clamp((depth - 900) / 6200, 0, 0.88);
  if (fogT > 0.02) {
    const nums = col.match(/\d+/g).map(Number), f = rgb(m.fog);
    col = `rgb(${Math.round(lerp(nums[0], f[0], fogT))},${Math.round(lerp(nums[1], f[1], fogT))},${Math.round(lerp(nums[2], f[2], fogT))})`;
  }
  return col;
}

function drawTerrain(ctx, g, cam, W, H) {
  const rows = 52, cols = 62;
  const depths = [];
  for (let i = 0; i < rows; i++) depths.push(44 * Math.pow(1.106, i)); // 44 m … ~7.4 km
  const grid = [];
  for (let i = 0; i < rows; i++) {
    const d = depths[i], row = [];
    for (let j = 0; j <= cols; j++) {
      const side = (j / cols - 0.5) * 2 * d * 1.35;
      const x = cam.x + cam.fx * d + cam.rx * side;
      const z = cam.z + cam.fz * d + cam.rz * side;
      const h = terrainHeight(x, z);
      row.push({ x, z, h, pt: project(cam, x, Math.max(h, 0), z) });
    }
    grid.push(row);
  }
  for (let i = rows - 2; i >= 0; i--) {
    for (let j = 0; j < cols; j++) {
      const a = grid[i][j], b = grid[i][j + 1], c = grid[i + 1][j + 1], d = grid[i + 1][j];
      if (!a.pt || !b.pt || !c.pt || !d.pt) continue;
      if (Math.max(a.pt.y, b.pt.y, c.pt.y, d.pt.y) < -80) continue;
      const mx = (a.x + c.x) / 2, mz = (a.z + c.z) / 2, mh = (a.h + c.h) / 2;
      const col = groundColour(g, mx, mz, mh, depths[i]);
      ctx.fillStyle = col; ctx.strokeStyle = col; ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(a.pt.x, a.pt.y); ctx.lineTo(b.pt.x, b.pt.y); ctx.lineTo(c.pt.x, c.pt.y); ctx.lineTo(d.pt.x, d.pt.y);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
  }
}

function poly(ctx, pts, fill) {
  if (pts.some((p) => !p)) return;
  ctx.fillStyle = fill; ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath(); ctx.fill();
}

function drawRunway(ctx, g, cam) {
  const r = WORLD.runway, hw = r.width / 2;
  const seg = (z0, z1, x0, x1, y, fill) => poly(ctx, [
    project(cam, x0, y, z0), project(cam, x1, y, z0), project(cam, x1, y, z1), project(cam, x0, y, z1)], fill);
  seg(r.z0 - 30, r.z1 + 30, r.x - hw - 26, r.x + hw + 26, r.elev + 0.4, shade('#5d8a4a', g.mission.light)); // grass strip
  seg(r.z0, r.z1, r.x - hw, r.x + hw, r.elev + 0.8, shade('#3c4148', g.mission.light + 0.15));
  for (let z = r.z0 + 90; z < r.z1 - 60; z += 120) seg(z, z + 55, r.x - 2.2, r.x + 2.2, r.elev + 1.1, '#f2f4f6'); // centreline
  for (const zz of [r.z0 + 26, r.z1 - 66]) for (let i = -3; i <= 3; i++) // threshold piano keys
    if (i !== 0) seg(zz, zz + 40, r.x + i * 8 - 2.6, r.x + i * 8 + 2.6, r.elev + 1.1, '#f2f4f6');
  seg(r.z0, r.z1, r.x - hw, r.x - hw + 2.4, r.elev + 1.1, '#dfe6ea');
  seg(r.z0, r.z1, r.x + hw - 2.4, r.x + hw, r.elev + 1.1, '#dfe6ea');
  // edge + approach lights, lit at dusk/night and in the storm
  const lit = g.mission.time !== 'dawn' || g.mission.weather === 'storm';
  for (let z = r.z0 - 320; z <= r.z1 + 320; z += 80) {
    for (const xx of [r.x - hw - 7, r.x + hw + 7]) {
      if (z < r.z0 - 20 || z > r.z1 + 20) continue;
      const pt = project(cam, xx, r.elev + 2.5, z);
      if (!pt) continue;
      const s = clamp(pt.scale * 2.4, 1, 7);
      ctx.fillStyle = lit ? '#ffe9a3' : '#cfd8dc';
      ctx.beginPath(); ctx.arc(pt.x, pt.y, s, 0, 7); ctx.fill();
      if (lit) { ctx.fillStyle = 'rgba(255,220,130,0.25)'; ctx.beginPath(); ctx.arc(pt.x, pt.y, s * 3, 0, 7); ctx.fill(); }
    }
  }
  for (let i = 1; i <= 5; i++) { // approach light bar south of threshold
    const pt = project(cam, r.x, r.elev + 2, r.z0 - i * 70);
    if (pt) { ctx.fillStyle = lit ? '#fff6cf' : '#b9c4c9'; ctx.beginPath(); ctx.arc(pt.x, pt.y, clamp(pt.scale * 3, 1, 8), 0, 7); ctx.fill(); }
  }
  const num = project(cam, r.x, r.elev + 1.4, r.z0 + 150);
  if (num && num.depth < 1600) {
    ctx.save(); ctx.translate(num.x, num.y); ctx.rotate(-cam.roll);
    ctx.fillStyle = 'rgba(242,244,246,0.92)'; ctx.font = `bold ${clamp(num.scale * 34, 8, 64)}px sans-serif`;
    ctx.textAlign = 'center'; ctx.fillText('36', 0, 0); ctx.restore();
  }
}

function drawCoastRoad(ctx, g, cam) {
  ctx.strokeStyle = shade('#9a8f7d', g.mission.light);
  ctx.lineCap = 'round';
  let prev = null;
  for (let z = -4200; z <= 5200; z += 220) {
    const x = shoreX(z) + 210;
    const pt = project(cam, x, Math.max(terrainHeight(x, z), 2) + 1.5, z);
    if (pt && prev && pt.depth < 5200) {
      ctx.lineWidth = clamp(pt.scale * 13, 1, 16);
      ctx.beginPath(); ctx.moveTo(prev.x, prev.y); ctx.lineTo(pt.x, pt.y); ctx.stroke();
    }
    prev = pt;
  }
}

// Scattered trees, town houses, boats — deterministic per world cell.
function scatter(ctx, g, cam, W, H) {
  const p = g.plane, cell = 170, R = 2400, items = [];
  const cx0 = Math.floor((p.x - R) / cell), cx1 = Math.floor((p.x + R) / cell);
  const cz0 = Math.floor((p.z - R) / cell), cz1 = Math.floor((p.z + R) / cell);
  for (let ix = cx0; ix <= cx1; ix++) for (let iz = cz0; iz <= cz1; iz++) {
    const hsh = hash2(ix * 1.7, iz * 2.3);
    const x = ix * cell + hsh * 120, z = iz * cell + hash2(iz, ix) * 120;
    const h = terrainHeight(x, z), kind = surfaceAt(x, z, h);
    const inTown = x > 520 && x < 1150 && z > -2750 && z < -1250;
    if (inTown && hsh < 0.72) items.push({ kind: 'house', x, z, y: h, seed: hsh });
    else if ((kind === 'forest' || kind === 'grass') && hsh < 0.55) items.push({ kind: 'tree', x, z, y: h, seed: hsh });
    else if (kind === 'field' && hsh > 0.93) items.push({ kind: 'tree', x, z, y: h, seed: hsh });
  }
  for (const b of LANDMARKS.boats) items.push({ kind: 'boat', x: b.x, z: b.z, y: 0, seed: b.h });
  const drawn = [];
  for (const it of items) {
    const pt = project(cam, it.x, it.y, it.z);
    if (pt && pt.depth < 2600 && pt.x > -80 && pt.x < W + 80 && pt.y > -60 && pt.y < H + 40) drawn.push({ ...it, pt });
  }
  drawn.sort((a, b) => b.pt.depth - a.pt.depth);
  const L = g.mission.light;
  for (const it of drawn) {
    const s = it.pt.scale;
    if (it.kind === 'tree') {
      const th = clamp(s * (15 + it.seed * 12), 2, 64), tw = th * 0.42;
      ctx.fillStyle = shade('#5b4632', L);
      ctx.fillRect(it.pt.x - tw * 0.07, it.pt.y - th * 0.32, tw * 0.14, th * 0.32);
      ctx.fillStyle = shade(it.seed > 0.4 ? '#2f6136' : '#3d7a42', L);
      ctx.beginPath();
      ctx.moveTo(it.pt.x, it.pt.y - th); ctx.lineTo(it.pt.x - tw / 2, it.pt.y - th * 0.25); ctx.lineTo(it.pt.x + tw / 2, it.pt.y - th * 0.25);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = shade('#4c8a4e', L);
      ctx.beginPath();
      ctx.moveTo(it.pt.x, it.pt.y - th * 1.12); ctx.lineTo(it.pt.x - tw * 0.34, it.pt.y - th * 0.55); ctx.lineTo(it.pt.x + tw * 0.34, it.pt.y - th * 0.55);
      ctx.closePath(); ctx.fill();
    } else if (it.kind === 'house') {
      const w = clamp(s * 30, 3, 90), hgt = w * (0.42 + it.seed * 0.3);
      const walls = ['#e8dcc4', '#d9c8a8', '#cfe0e4', '#ecd9c9'][Math.floor(it.seed * 9) % 4];
      ctx.fillStyle = shade(walls, L); ctx.fillRect(it.pt.x - w / 2, it.pt.y - hgt, w, hgt);
      ctx.fillStyle = shade(it.seed > 0.5 ? '#a8503c' : '#7a5a48', L);
      ctx.beginPath();
      ctx.moveTo(it.pt.x - w * 0.58, it.pt.y - hgt); ctx.lineTo(it.pt.x, it.pt.y - hgt - w * 0.34); ctx.lineTo(it.pt.x + w * 0.58, it.pt.y - hgt);
      ctx.closePath(); ctx.fill();
      if (g.mission.time === 'night' && w > 12) { ctx.fillStyle = '#ffd98a'; ctx.fillRect(it.pt.x - w * 0.28, it.pt.y - hgt * 0.62, w * 0.16, hgt * 0.3); ctx.fillRect(it.pt.x + w * 0.12, it.pt.y - hgt * 0.62, w * 0.16, hgt * 0.3); }
    } else if (it.kind === 'boat') {
      const w = clamp(s * 46, 4, 120);
      ctx.fillStyle = shade('#e8ecee', L);
      ctx.beginPath();
      ctx.moveTo(it.pt.x - w / 2, it.pt.y); ctx.lineTo(it.pt.x + w / 2, it.pt.y); ctx.lineTo(it.pt.x + w * 0.34, it.pt.y + w * 0.16); ctx.lineTo(it.pt.x - w * 0.34, it.pt.y + w * 0.16);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = shade('#c8503c', L); ctx.fillRect(it.pt.x - w * 0.16, it.pt.y - w * 0.2, w * 0.32, w * 0.2);
      ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = Math.max(1, w * 0.03);
      ctx.beginPath(); ctx.moveTo(it.pt.x - w * 0.9, it.pt.y + w * 0.22); ctx.lineTo(it.pt.x + w * 0.9, it.pt.y + w * 0.22); ctx.stroke();
    }
  }
}

function drawLandmarks(ctx, g, cam, W, H) {
  const L = g.mission.light, t = g.time;
  const box = (x, z, w, hgt, d, wall, roof) => {
    const y = terrainHeight(x, z);
    const c = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];
    const base = c.map(([dx, dz]) => project(cam, x + dx, y, z + dz));
    const top = c.map(([dx, dz]) => project(cam, x + dx, y + hgt, z + dz));
    if (base.some((q) => !q) || top.some((q) => !q)) return;
    poly(ctx, [base[0], base[1], top[1], top[0]], shade(wall, L * 0.82));
    poly(ctx, [base[1], base[2], top[2], top[1]], shade(wall, L));
    poly(ctx, top, shade(roof, L));
  };
  for (const hg of LANDMARKS.hangars) box(hg.x, hg.z, 74, 20, 52, '#b9c4c9', '#5d7a8a');
  // control tower with lit cab
  const tw = LANDMARKS.tower;
  box(tw.x, tw.z, 20, 44, 20, '#d8dee2', '#46606e');
  const cab = project(cam, tw.x, terrainHeight(tw.x, tw.z) + 48, tw.z);
  if (cab) {
    const s = clamp(cab.scale * 15, 2, 42);
    ctx.fillStyle = g.mission.time === 'dawn' ? '#7fb6c9' : '#ffe2a0';
    ctx.fillRect(cab.x - s, cab.y - s * 0.55, s * 2, s * 0.8);
  }
  // lighthouse: striped tower, rotating beam at dusk/night
  const lh = LANDMARKS.lighthouse, ly = Math.max(terrainHeight(lh.x, lh.z), 2);
  const lb = project(cam, lh.x, ly, lh.z), lt = project(cam, lh.x, ly + 58, lh.z);
  if (lb && lt) {
    const w = clamp(lb.scale * 13, 2, 40);
    for (let i = 0; i < 5; i++) {
      const y0 = lerp(lb.y, lt.y, i / 5), y1 = lerp(lb.y, lt.y, (i + 1) / 5);
      ctx.fillStyle = shade(i % 2 ? '#c8503c' : '#f0ece2', L);
      ctx.beginPath();
      ctx.moveTo(lb.x - w * (1 - i * 0.09), y0); ctx.lineTo(lb.x + w * (1 - i * 0.09), y0);
      ctx.lineTo(lb.x + w * (0.91 - i * 0.09), y1); ctx.lineTo(lb.x - w * (0.91 - i * 0.09), y1);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#ffe9a3'; ctx.beginPath(); ctx.arc(lt.x, lt.y - w * 0.4, w * 0.55, 0, 7); ctx.fill();
    if (g.mission.time !== 'dawn') {
      const a = t * 0.55;
      ctx.fillStyle = 'rgba(255,233,163,0.16)';
      ctx.beginPath(); ctx.moveTo(lt.x, lt.y - w * 0.4);
      ctx.lineTo(lt.x + Math.cos(a) * 340, lt.y - w * 0.4 + Math.sin(a) * 90 - 26);
      ctx.lineTo(lt.x + Math.cos(a) * 340, lt.y - w * 0.4 + Math.sin(a) * 90 + 26);
      ctx.closePath(); ctx.fill();
    }
  }
  // wind turbines on the foothills
  for (const tb of LANDMARKS.turbines) {
    const y = terrainHeight(tb.x, tb.z);
    const b = project(cam, tb.x, y, tb.z), top = project(cam, tb.x, y + 72, tb.z);
    if (!b || !top) continue;
    ctx.strokeStyle = shade('#e6ebee', L); ctx.lineWidth = clamp(b.scale * 3.4, 1, 7);
    ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(top.x, top.y); ctx.stroke();
    const bl = clamp(top.scale * 34, 3, 74);
    ctx.lineWidth = clamp(top.scale * 2.4, 1, 5);
    for (let i = 0; i < 3; i++) {
      const a = t * 1.6 + i * (Math.PI * 2 / 3) + tb.x;
      ctx.beginPath(); ctx.moveTo(top.x, top.y);
      ctx.lineTo(top.x + Math.cos(a) * bl, top.y + Math.sin(a) * bl); ctx.stroke();
    }
  }
}

function drawRings(ctx, g, cam) {
  const R = WORLD.ringRadius;
  const sorted = [...g.rings].map((r) => ({ r, pt: project(cam, r.x, r.y, r.z) }))
    .filter((o) => o.pt).sort((a, b) => b.pt.depth - a.pt.depth);
  for (const { r, pt } of sorted) {
    const next = r.state === 'next', done = r.state === 'done';
    const pulse = next ? 1 + Math.sin(g.time * 4) * 0.05 : 1;
    const idx = g.rings.indexOf(r);
    const prevR = g.rings[Math.max(0, idx - 1)], nextR = g.rings[Math.min(g.rings.length - 1, idx + 1)];
    let dx = nextR.x - prevR.x, dz = nextR.z - prevR.z;
    const dl = Math.hypot(dx, dz) || 1; dx /= dl; dz /= dl;
    const rx = dz, rz = -dx; // horizontal axis of the ring plane, across the course
    const pts = [];
    for (let i = 0; i <= 30; i++) {
      const a = (i / 30) * Math.PI * 2;
      const q = project(cam, r.x + rx * Math.cos(a) * R * pulse, r.y + Math.sin(a) * R * pulse, r.z + rz * Math.cos(a) * R * pulse);
      if (!q) { pts.length = 0; break; }
      pts.push(q);
    }
    if (!pts.length) continue;
    const col = done ? 'rgba(110,220,140,0.4)' : next ? '#ffd24d' : 'rgba(96,220,255,0.85)';
    if (next) { // light pillar to the ground so the gate reads from far away
      const foot = project(cam, r.x, Math.max(terrainHeight(r.x, r.z), 0), r.z);
      if (foot) {
        ctx.strokeStyle = 'rgba(255,210,77,0.4)'; ctx.lineWidth = clamp(pt.scale * 7, 1, 9);
        ctx.setLineDash([10, 12]); ctx.beginPath(); ctx.moveTo(pt.x, pt.y); ctx.lineTo(foot.x, foot.y); ctx.stroke(); ctx.setLineDash([]);
      }
    }
    ctx.strokeStyle = col;
    ctx.lineWidth = clamp(pt.scale * (next ? 5.2 : 3.6), 1.6, 15);
    ctx.beginPath();
    pts.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = Math.max(1, clamp(pt.scale * 1.5, 0.8, 4));
    ctx.beginPath();
    pts.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
    ctx.stroke();
    // chevrons on the next ring
    if (next && pt.depth < 2600) {
      ctx.fillStyle = '#ffd24d';
      const s = clamp(pt.scale * 13, 5, 30), bob = Math.sin(g.time * 4) * s * 0.18;
      for (const dy of [-R * pt.scale - s * 1.5 + bob]) {
        ctx.beginPath();
        ctx.moveTo(pt.x - s, pt.y + dy); ctx.lineTo(pt.x, pt.y + dy + s * 0.8); ctx.lineTo(pt.x + s, pt.y + dy);
        ctx.lineTo(pt.x + s * 0.55, pt.y + dy); ctx.lineTo(pt.x, pt.y + dy + s * 0.42); ctx.lineTo(pt.x - s * 0.55, pt.y + dy);
        ctx.closePath(); ctx.fill();
      }
    }
  }
}

function drawClouds(ctx, g, cam, W, H) {
  const storm = g.mission.weather === 'storm';
  const p = g.plane;
  for (let i = 0; i < 46; i++) {
    const gx = Math.floor(p.x / 1600) + (i % 8) - 4, gz = Math.floor(p.z / 1600) + Math.floor(i / 8) - 3;
    const x = gx * 1600 + hash2(gx, gz) * 1300 + g.time * 6 % 1600;
    const z = gz * 1600 + hash2(gz, gx) * 1300;
    const y = 680 + hash2(gx * 3, gz) * 460;
    const pt = project(cam, x, y, z);
    if (!pt || pt.depth > 9000 || pt.x < -300 || pt.x > W + 300) continue;
    const s = clamp(pt.scale * 215, 16, 270);
    const base = storm ? 'rgba(74,76,98,0.78)' : g.mission.time === 'night' ? 'rgba(38,52,78,0.8)' : 'rgba(255,252,246,0.92)';
    const shadeCol = storm ? 'rgba(46,48,66,0.9)' : g.mission.time === 'night' ? 'rgba(24,34,54,0.85)' : 'rgba(214,226,238,0.9)';
    ctx.fillStyle = shadeCol;
    for (const [dx, dy, r] of [[-0.5, 0.1, 0.42], [0, -0.12, 0.55], [0.52, 0.08, 0.44], [0.15, 0.16, 0.5]]) {
      ctx.beginPath(); ctx.ellipse(pt.x + dx * s, pt.y + dy * s + s * 0.1, r * s, r * s * 0.42, 0, 0, 7); ctx.fill();
    }
    ctx.fillStyle = base;
    for (const [dx, dy, r] of [[-0.5, 0.02, 0.42], [0, -0.2, 0.55], [0.52, 0, 0.44]]) {
      ctx.beginPath(); ctx.ellipse(pt.x + dx * s, pt.y + dy * s, r * s, r * s * 0.42, 0, 0, 7); ctx.fill();
    }
  }
}

function drawSky(ctx, g, cam, W, H) {
  const m = g.mission;
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, m.sky[0]); grad.addColorStop(0.52, m.sky[1]); grad.addColorStop(0.78, m.sky[2]); grad.addColorStop(1, m.fog);
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
  if (m.time === 'night') {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 170; i++) {
      const x = hash2(i, 7) * W, y = hash2(i, 13) * H * 0.55;
      ctx.globalAlpha = 0.35 + hash2(i, 3) * 0.65;
      ctx.fillRect(x, y, hash2(i, 5) > 0.9 ? 2.4 : 1.4, 1.4);
    }
    ctx.globalAlpha = 1;
  }
  // sun / moon placed by azimuth so turning swings it across the sky
  const sunAz = m.time === 'dawn' ? 1.25 : m.time === 'dusk' ? -1.9 : 2.6;
  let rel = Math.atan2(Math.sin(sunAz - cam.heading), Math.cos(sunAz - cam.heading));
  if (Math.abs(rel) < 1.5) {
    const sx = cam.cx + Math.tan(rel) * cam.focal;
    const sy = H * (m.time === 'night' ? 0.16 : 0.34) + cam.pitch * cam.focal * 0.7;
    const glow = ctx.createRadialGradient(sx, sy, 4, sx, sy, H * 0.34);
    glow.addColorStop(0, m.time === 'night' ? 'rgba(210,228,255,0.5)' : 'rgba(255,236,180,0.75)');
    glow.addColorStop(1, 'rgba(255,236,180,0)');
    ctx.fillStyle = glow; ctx.fillRect(sx - H * 0.34, sy - H * 0.34, H * 0.68, H * 0.68);
    ctx.fillStyle = m.sun; ctx.beginPath(); ctx.arc(sx, sy, m.time === 'night' ? 24 : 34, 0, 7); ctx.fill();
    if (m.time === 'night') { ctx.fillStyle = 'rgba(180,198,220,0.8)'; ctx.beginPath(); ctx.arc(sx - 8, sy - 5, 5, 0, 7); ctx.arc(sx + 9, sy + 8, 4, 0, 7); ctx.fill(); }
  }
  // distant ridge silhouette so the horizon never looks empty
  ctx.fillStyle = mix(m.fog, m.sky[0], 0.22);
  ctx.beginPath();
  const horizonY = cam.cy + cam.pitch * cam.focal;
  ctx.moveTo(0, horizonY + 40);
  for (let x = 0; x <= W; x += 46) {
    const a = cam.heading + (x - cam.cx) / cam.focal;
    const peak = Math.max(0, Math.sin(a * 3.1 + 1.4)) * 34 + Math.max(0, Math.sin(a * 7.3)) * 16;
    ctx.lineTo(x, horizonY - peak + cam.roll * (x - cam.cx) * 0.5);
  }
  ctx.lineTo(W, horizonY + 60); ctx.closePath(); ctx.fill();
}

// The aircraft, seen from behind-above: striped wings, spinning prop disc,
// canopy glint, blinking nav lights, gear and flaps that match the state.
export function drawPlane(ctx, g, W, H) {
  const p = g.plane;
  const cx = W / 2, cy = H * 0.6 + p.pitch * H * 0.06, s = H / 720;
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(p.roll * 0.92); ctx.scale(s, s);
  const body = '#e8b13c', trim = '#b83a2e', dark = '#2c3440';
  // main wing
  const wing = (dir) => {
    ctx.fillStyle = body; ctx.beginPath();
    ctx.moveTo(dir * 16, -6); ctx.lineTo(dir * 196, 26); ctx.lineTo(dir * 204, 44); ctx.lineTo(dir * 20, 30);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = trim; ctx.beginPath();
    ctx.moveTo(dir * 150, 17); ctx.lineTo(dir * 196, 26); ctx.lineTo(dir * 204, 44); ctx.lineTo(dir * 152, 36);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.arc(dir * 122, 24, 13, 0, 7); ctx.fill();
    ctx.fillStyle = trim; ctx.beginPath(); ctx.arc(dir * 122, 24, 8, 0, 7); ctx.fill();
    if (p.flaps) { ctx.fillStyle = shade('#c9962e', 0.9); ctx.fillRect(dir > 0 ? 24 : -104, 30, 80, 13); }
    // aileron hint + nav light
    const blink = Math.sin(g.time * 5) > 0.55;
    ctx.fillStyle = dir < 0 ? (blink ? '#ff5a4d' : '#8a2d26') : (blink ? '#5aff8a' : '#2d7a44');
    ctx.beginPath(); ctx.arc(dir * 202, 38, 6, 0, 7); ctx.fill();
  };
  wing(-1); wing(1);
  // tailplane + fin
  ctx.fillStyle = body; ctx.beginPath();
  ctx.moveTo(-72, 92); ctx.lineTo(72, 92); ctx.lineTo(60, 110); ctx.lineTo(-60, 110); ctx.closePath(); ctx.fill();
  ctx.fillStyle = trim; ctx.beginPath();
  ctx.moveTo(-7, 108); ctx.lineTo(0, 52); ctx.lineTo(9, 108); ctx.closePath(); ctx.fill();
  // fuselage
  const fus = ctx.createLinearGradient(-30, 0, 30, 0);
  fus.addColorStop(0, '#c9962e'); fus.addColorStop(0.5, '#f4cd6a'); fus.addColorStop(1, '#c9962e');
  ctx.fillStyle = fus; ctx.beginPath();
  ctx.moveTo(0, -118);
  ctx.bezierCurveTo(30, -96, 34, -30, 26, 34);
  ctx.bezierCurveTo(20, 84, 10, 112, 0, 118);
  ctx.bezierCurveTo(-10, 112, -20, 84, -26, 34);
  ctx.bezierCurveTo(-34, -30, -30, -96, 0, -118);
  ctx.fill();
  ctx.fillStyle = trim; ctx.fillRect(-27, 18, 54, 12);
  // canopy
  const can = ctx.createLinearGradient(-18, -70, 18, -10);
  can.addColorStop(0, '#bfe6f4'); can.addColorStop(0.55, '#4d84a8'); can.addColorStop(1, '#2c4d68');
  ctx.fillStyle = can; ctx.beginPath();
  ctx.moveTo(0, -76); ctx.bezierCurveTo(19, -62, 20, -26, 13, -6); ctx.lineTo(-13, -6);
  ctx.bezierCurveTo(-20, -26, -19, -62, 0, -76); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath(); ctx.ellipse(-7, -48, 5, 17, 0.25, 0, 7); ctx.fill();
  // pilot helmet dot
  ctx.fillStyle = '#f2f4f6'; ctx.beginPath(); ctx.arc(0, -26, 8, 0, 7); ctx.fill();
  ctx.fillStyle = trim; ctx.fillRect(-8, -29, 16, 4);
  // prop disc + blades ahead of the nose
  ctx.fillStyle = 'rgba(30,36,44,0.16)';
  ctx.beginPath(); ctx.ellipse(0, -122, 70, 13, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(30,36,44,0.5)'; ctx.lineWidth = 5;
  const pa = p.prop;
  ctx.beginPath();
  ctx.moveTo(Math.cos(pa) * -82, -122 + Math.sin(pa) * 13);
  ctx.lineTo(Math.cos(pa) * 82, -122 - Math.sin(pa) * 13);
  ctx.stroke();
  ctx.fillStyle = dark; ctx.beginPath(); ctx.arc(0, -118, 9, 0, 7); ctx.fill();
  // gear legs + wheels
  if (p.gear) {
    ctx.strokeStyle = dark; ctx.lineWidth = 6;
    for (const dir of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(dir * 24, 26); ctx.lineTo(dir * 44, 58); ctx.stroke();
      ctx.fillStyle = '#1c2129'; ctx.beginPath(); ctx.ellipse(dir * 46, 66, 11, 15, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#aeb8bf'; ctx.beginPath(); ctx.arc(dir * 46, 66, 4.5, 0, 7); ctx.fill();
    }
  }
  ctx.restore();
}

function drawShadow(ctx, g, cam) {
  const p = g.plane;
  const gy = Math.max(terrainHeight(p.x, p.z), 0);
  const pt = project(cam, p.x, gy + 1, p.z);
  if (!pt) return;
  const alt = p.y - gy;
  const s = clamp(pt.scale * 30 * clamp(1 - alt / 700, 0.25, 1), 4, 150);
  ctx.fillStyle = `rgba(10,20,16,${clamp(0.42 - alt / 1600, 0.06, 0.42)})`;
  ctx.save(); ctx.translate(pt.x, pt.y); ctx.rotate(-cam.roll);
  ctx.beginPath(); ctx.ellipse(0, 0, s * 1.7, s * 0.42, 0, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, 0, s * 0.4, s * 0.95, 0, 0, 7); ctx.fill();
  ctx.restore();
}

function drawParticles(ctx, g, cam) {
  for (const q of g.particles) {
    const pt = project(cam, q.x, q.y, q.z);
    if (!pt) continue;
    const t = q.life / q.max;
    if (q.kind === 'spark') {
      ctx.fillStyle = `rgba(255,${190 - t * 90},70,${1 - t})`;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, clamp(pt.scale * 2.6, 1, 7), 0, 7); ctx.fill();
    } else {
      ctx.fillStyle = q.kind === 'vapour' ? `rgba(255,255,255,${0.5 * (1 - t)})` : `rgba(200,205,210,${0.34 * (1 - t)})`;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, clamp(pt.scale * (3 + t * 9), 1, 26), 0, 7); ctx.fill();
    }
  }
}

function drawWeather(ctx, g, W, H) {
  const m = g.mission;
  if (m.weather === 'storm') {
    ctx.strokeStyle = 'rgba(200,220,240,0.4)'; ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i < 130; i++) {
      const x = ((hash2(i, 21) * W + g.time * 340) % (W + 60)) - 30;
      const y = ((hash2(i, 33) * H + g.time * 980) % (H + 40)) - 20;
      ctx.moveTo(x, y); ctx.lineTo(x - 9, y + 26);
    }
    ctx.stroke();
    // occasional lightning wash
    const flash = Math.sin(g.time * 0.37) > 0.996 || Math.sin(g.time * 1.13 + 2) > 0.998;
    if (flash) { ctx.fillStyle = 'rgba(230,238,255,0.34)'; ctx.fillRect(0, 0, W, H); }
    ctx.fillStyle = 'rgba(40,44,66,0.16)'; ctx.fillRect(0, 0, W, H);
  }
  if (m.time === 'night') { ctx.fillStyle = 'rgba(4,10,24,0.14)'; ctx.fillRect(0, 0, W, H); }
  // gentle vignette for depth
  const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(6,12,20,0.3)');
  ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
}

// Cockpit frame: pillars, glareshield and a yoke that moves with the stick.
export function drawCockpit(ctx, g, W, H) {
  const p = g.plane, s = H / 720;
  ctx.fillStyle = '#232a33';
  ctx.beginPath(); // left pillar
  ctx.moveTo(0, 0); ctx.lineTo(W * 0.16, 0); ctx.lineTo(W * 0.055, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
  ctx.beginPath(); // right pillar
  ctx.moveTo(W, 0); ctx.lineTo(W * 0.84, 0); ctx.lineTo(W * 0.945, H); ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  ctx.fillRect(0, 0, W, H * 0.055); // brow
  ctx.fillStyle = '#2e3742'; ctx.fillRect(W * 0.47, 0, W * 0.06, H * 0.1); // centre post top
  // rivets
  ctx.fillStyle = '#4a5563';
  for (let i = 0; i < 9; i++) {
    ctx.beginPath(); ctx.arc(W * 0.045 + i * 2, H * 0.12 + i * H * 0.1, 3 * s, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(W * 0.955 - i * 2, H * 0.12 + i * H * 0.1, 3 * s, 0, 7); ctx.fill();
  }
  // yoke
  const yx = W / 2 + p.roll * W * 0.05, yy = H * 0.695 + p.pitch * H * 0.04;
  ctx.strokeStyle = '#141a21'; ctx.lineWidth = 13 * s; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(W / 2, H * 1.02); ctx.lineTo(yx, yy + 26 * s); ctx.stroke();
  ctx.save(); ctx.translate(yx, yy); ctx.rotate(p.roll * 0.8);
  ctx.strokeStyle = '#1b222c'; ctx.lineWidth = 15 * s;
  ctx.beginPath(); ctx.arc(0, 0, 54 * s, Math.PI * 0.08, Math.PI * 0.92, false); ctx.stroke();
  ctx.fillStyle = '#39434f'; ctx.beginPath(); ctx.arc(0, 16 * s, 17 * s, 0, 7); ctx.fill();
  ctx.fillStyle = '#e8b13c'; ctx.font = `bold ${15 * s}px sans-serif`; ctx.textAlign = 'center';
  ctx.fillText('SR', 0, 21 * s);
  ctx.restore();
}

export function drawWorld(ctx, g, W, H) {
  const cam = makeCamera(g, W, H);
  drawSky(ctx, g, cam, W, H);
  drawTerrain(ctx, g, cam, W, H);
  drawCoastRoad(ctx, g, cam);
  drawRunway(ctx, g, cam);
  scatter(ctx, g, cam, W, H);
  drawLandmarks(ctx, g, cam, W, H);
  drawRings(ctx, g, cam);
  drawShadow(ctx, g, cam);
  drawClouds(ctx, g, cam, W, H);
  drawParticles(ctx, g, cam);
  if (g.camMode === 'chase') drawPlane(ctx, g, W, H);
  drawWeather(ctx, g, W, H);
  if (g.camMode === 'cockpit') drawCockpit(ctx, g, W, H);
  return cam;
}
