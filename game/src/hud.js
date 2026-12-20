// Instruments and screens: compass tape, speed/altitude tapes, a lit
// instrument panel (artificial horizon, gauges, fuel/hull), minimap,
// objective banner, menu, pause and the landing summary.
import { MISSIONS, TITLE, SUBTITLE, WORLD } from './config.js';
import { SCREEN, bearingTo, compassName, headingDeg, nextRing, ringsDone } from './state.js';
import { COURSE } from './world.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function panel(ctx, x, y, w, h, alpha = 0.78) {
  ctx.fillStyle = `rgba(10,18,28,${alpha})`; rr(ctx, x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(140,200,235,0.35)'; ctx.lineWidth = 1.4; rr(ctx, x, y, w, h, 12); ctx.stroke();
}
function text(ctx, str, x, y, size, colour = '#eaf4fb', align = 'center', weight = 'bold') {
  ctx.fillStyle = colour; ctx.font = `${weight} ${size}px sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillText(str, x, y);
}

function compassTape(ctx, g, W, s) {
  const p = g.plane, deg = headingDeg(p);
  const w = 460 * s, x = W / 2 - w / 2, y = 14 * s;
  panel(ctx, x, y, w, 44 * s, 0.66);
  ctx.save(); rr(ctx, x, y, w, 44 * s, 12); ctx.clip();
  for (let d = -60; d <= 60; d += 5) {
    const hd = ((Math.round(deg / 5) * 5 + d) % 360 + 360) % 360;
    const tx = W / 2 + (d - (deg - Math.round(deg / 5) * 5)) * 3.4 * s;
    const major = hd % 30 === 0;
    ctx.strokeStyle = 'rgba(220,240,252,0.85)'; ctx.lineWidth = major ? 2.4 : 1.2;
    ctx.beginPath(); ctx.moveTo(tx, y + 30 * s); ctx.lineTo(tx, y + (major ? 16 : 23) * s); ctx.stroke();
    if (major) text(ctx, hd === 0 ? 'N' : hd === 90 ? 'E' : hd === 180 ? 'S' : hd === 270 ? 'W' : String(hd / 10), tx, y + 10 * s, 13 * s, hd === 0 ? '#ffd24d' : '#cfe8f6');
  }
  ctx.restore();
  ctx.fillStyle = '#ffd24d';
  ctx.beginPath(); ctx.moveTo(W / 2 - 8 * s, y + 44 * s); ctx.lineTo(W / 2 + 8 * s, y + 44 * s); ctx.lineTo(W / 2, y + 34 * s); ctx.closePath(); ctx.fill();
  text(ctx, `${String(Math.round(deg)).padStart(3, '0')}° ${compassName(deg)}`, W / 2, y + 58 * s, 17 * s, '#ffd24d');
}

function tape(ctx, x, y, w, h, value, step, fmt, label, s, danger) {
  panel(ctx, x, y, w, h, 0.66);
  ctx.save(); rr(ctx, x, y, w, h, 12); ctx.clip();
  const cy = y + h / 2;
  for (let d = -4; d <= 4; d++) {
    const v = Math.round(value / step) * step + d * step;
    if (v < 0) continue;
    const ty = cy - (v - value) * (h / (step * 7));
    if (ty < y + 8 || ty > y + h - 8) continue;
    ctx.strokeStyle = 'rgba(220,240,252,0.7)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(x + w - 16 * s, ty); ctx.lineTo(x + w - 6 * s, ty); ctx.stroke();
    text(ctx, fmt(v), x + w - 22 * s, ty, 13 * s, '#cfe8f6', 'right');
  }
  ctx.restore();
  ctx.fillStyle = danger ? '#c0392b' : '#17384f';
  rr(ctx, x + 4 * s, cy - 17 * s, w - 8 * s, 34 * s, 7 * s); ctx.fill();
  ctx.strokeStyle = danger ? '#ff8a7a' : '#7fc4e8'; ctx.lineWidth = 1.6; rr(ctx, x + 4 * s, cy - 17 * s, w - 8 * s, 34 * s, 7 * s); ctx.stroke();
  text(ctx, fmt(Math.round(value)), x + w / 2, cy, 21 * s, '#ffffff');
  text(ctx, label, x + w / 2, y - 13 * s, 13 * s, '#9fd0ea');
}

function horizonGauge(ctx, g, cx, cy, r) {
  const p = g.plane;
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.clip();
  ctx.translate(cx, cy); ctx.rotate(-p.roll);
  const pitchPx = p.pitch * r * 1.15;
  ctx.fillStyle = '#3d84b8'; ctx.fillRect(-r * 1.6, -r * 1.6 + pitchPx, r * 3.2, r * 1.6);
  ctx.fillStyle = '#8a6a42'; ctx.fillRect(-r * 1.6, pitchPx, r * 3.2, r * 1.6);
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(-r * 1.6, pitchPx); ctx.lineTo(r * 1.6, pitchPx); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 1.6;
  for (const d of [-0.5, -0.25, 0.25, 0.5]) {
    ctx.beginPath(); ctx.moveTo(-r * 0.34, pitchPx + d * r); ctx.lineTo(r * 0.34, pitchPx + d * r); ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = '#0c141e'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.stroke();
  ctx.strokeStyle = 'rgba(160,215,245,0.8)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.stroke();
  // fixed aircraft symbol
  ctx.strokeStyle = '#ffd24d'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.62, cy); ctx.lineTo(cx - r * 0.2, cy); ctx.lineTo(cx - r * 0.2, cy + r * 0.14);
  ctx.moveTo(cx + r * 0.62, cy); ctx.lineTo(cx + r * 0.2, cy); ctx.lineTo(cx + r * 0.2, cy + r * 0.14);
  ctx.stroke();
  ctx.fillStyle = '#ffd24d'; ctx.beginPath(); ctx.arc(cx, cy, 3.4, 0, 7); ctx.fill();
}

function dial(ctx, cx, cy, r, frac, label, value, colour, s) {
  ctx.fillStyle = '#101c28'; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(160,215,245,0.55)'; ctx.lineWidth = 1.6; ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    ctx.strokeStyle = i >= 9 ? '#ff8a7a' : '#cfe8f6'; ctx.lineWidth = i % 5 === 0 ? 2.6 : 1.3;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r * 0.8, cy + Math.sin(a) * r * 0.8);
    ctx.lineTo(cx + Math.cos(a) * r * 0.94, cy + Math.sin(a) * r * 0.94);
    ctx.stroke();
  }
  const a = Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = colour; ctx.lineWidth = 3.4 * s; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * r * 0.78, cy + Math.sin(a) * r * 0.78); ctx.stroke();
  ctx.fillStyle = '#eaf4fb'; ctx.beginPath(); ctx.arc(cx, cy, 4 * s, 0, 7); ctx.fill();
  text(ctx, label, cx, cy + r * 0.52, 11.5 * s, '#9fd0ea');
  text(ctx, value, cx, cy + r * 0.78, 13 * s, '#ffffff');
}

function bar(ctx, x, y, w, h, frac, label, colour, s, warn) {
  text(ctx, label, x, y + h / 2, 12.5 * s, warn ? '#ffb0a3' : '#9fd0ea', 'left');
  const bx = x + 52 * s, bw = w - 52 * s;
  ctx.fillStyle = 'rgba(255,255,255,0.14)'; rr(ctx, bx, y, bw, h, h / 2); ctx.fill();
  ctx.fillStyle = warn && Math.sin(performance.now() / 160) > 0 ? '#ff5a4d' : colour;
  if (frac > 0.01) { rr(ctx, bx, y, Math.max(h, bw * clamp(frac, 0, 1)), h, h / 2); ctx.fill(); }
}

function minimap(ctx, g, x, y, size, s) {
  panel(ctx, x, y, size, size, 0.72);
  const px = (wx) => x + ((wx + 2600) / 6600) * size;
  const pz = (wz) => y + size - ((wz + 3600) / 9200) * size;
  ctx.save(); rr(ctx, x, y, size, size, 12); ctx.clip();
  ctx.fillStyle = '#1d5f86'; ctx.fillRect(x, y, size, size);
  ctx.fillStyle = '#4d7d46';
  ctx.beginPath(); ctx.moveTo(px(-650), y + size);
  for (let wz = -3600; wz <= 5600; wz += 400) ctx.lineTo(px(-650 + 520 * Math.sin(wz * 0.00034) + 280 * Math.sin(wz * 0.00113 + 2.1)), pz(wz));
  ctx.lineTo(x + size, y); ctx.lineTo(x + size, y + size); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#7a6a58'; ctx.fillRect(px(2100), y, size * 0.34, size); // ridge
  const r = WORLD.runway;
  ctx.strokeStyle = '#f2f4f6'; ctx.lineWidth = 3.4 * s;
  ctx.beginPath(); ctx.moveTo(px(r.x), pz(r.z0)); ctx.lineTo(px(r.x), pz(r.z1)); ctx.stroke();
  text(ctx, '36', px(r.x) + 13 * s, pz(r.z0) + 6 * s, 11 * s, '#ffffff');
  for (const ring of g.rings) {
    ctx.fillStyle = ring.state === 'done' ? '#6edc8c' : ring.state === 'next' ? '#ffd24d' : '#60dcff';
    ctx.beginPath(); ctx.arc(px(ring.x), pz(ring.z), ring.state === 'next' ? 5.4 * s : 3.6 * s, 0, 7); ctx.fill();
    if (ring.state === 'next') { ctx.strokeStyle = 'rgba(255,210,77,0.7)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(px(ring.x), pz(ring.z), (8 + Math.sin(g.time * 4) * 2) * s, 0, 7); ctx.stroke(); }
  }
  const p = g.plane;
  ctx.save(); ctx.translate(px(p.x), pz(p.z)); ctx.rotate(p.heading);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.moveTo(0, -9 * s); ctx.lineTo(6 * s, 7 * s); ctx.lineTo(0, 3.4 * s); ctx.lineTo(-6 * s, 7 * s); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.restore();
  text(ctx, 'N ↑', x + size - 22 * s, y + 15 * s, 12 * s, '#cfe8f6');
}

export function drawHud(ctx, g, W, H) {
  const p = g.plane, s = H / 720;
  compassTape(ctx, g, W, s);
  tape(ctx, 26 * s, H * 0.3, 108 * s, 250 * s, p.speed * 3.6, 20, (v) => String(v), 'km/h', s, p.stalled);
  tape(ctx, W - 134 * s, H * 0.3, 108 * s, 250 * s, Math.max(0, p.y), 50, (v) => String(v), 'ALT m', s, false);
  // vertical speed + throttle readout under alt tape
  text(ctx, `${p.vy >= 0 ? '▲' : '▼'} ${Math.abs(p.vy).toFixed(1)} m/s`, W - 80 * s, H * 0.3 + 272 * s, 15 * s, p.vy < -7 ? '#ffb0a3' : '#cfe8f6');

  // objective / score block, top-left
  panel(ctx, 22 * s, 16 * s, 292 * s, 96 * s, 0.7);
  text(ctx, g.mission.name.toUpperCase(), 38 * s, 38 * s, 14.5 * s, '#9fd0ea', 'left');
  text(ctx, `SCORE ${g.score.toLocaleString('en-US')}`, 38 * s, 64 * s, 25 * s, '#ffffff', 'left');
  const mm = Math.floor(g.sortieTime / 60), ss = Math.floor(g.sortieTime % 60);
  text(ctx, `⏱ ${mm}:${String(ss).padStart(2, '0')}   RINGS ${ringsDone(g)}/${COURSE.length}`, 38 * s, 94 * s, 16 * s, '#ffd24d', 'left');

  // next-ring guidance, top-right
  const ring = nextRing(g);
  panel(ctx, W - 314 * s, 16 * s, 292 * s, 96 * s, 0.7);
  if (ring) {
    const dist = Math.hypot(p.x - ring.x, p.z - ring.z);
    const rel = ((bearingTo(p, ring.x, ring.z) - headingDeg(p) + 540) % 360) - 180;
    text(ctx, `NEXT · ${ring.label.toUpperCase()}`, W - 38 * s, 38 * s, 14.5 * s, '#9fd0ea', 'right');
    text(ctx, `${dist > 1000 ? (dist / 1000).toFixed(1) + ' km' : Math.round(dist) + ' m'}  ·  ${Math.round(ring.y)} m`, W - 38 * s, 64 * s, 23 * s, '#ffd24d', 'right');
    ctx.save(); ctx.translate(W - 66 * s, 92 * s); ctx.rotate(rel * Math.PI / 180);
    ctx.fillStyle = '#ffd24d';
    ctx.beginPath(); ctx.moveTo(0, -11 * s); ctx.lineTo(7 * s, 8 * s); ctx.lineTo(0, 3 * s); ctx.lineTo(-7 * s, 8 * s); ctx.closePath(); ctx.fill();
    ctx.restore();
    text(ctx, rel > 12 ? 'turn right →' : rel < -12 ? '← turn left' : 'straight on', W - 92 * s, 94 * s, 15 * s, '#cfe8f6', 'right');
  } else {
    text(ctx, 'COURSE CLEAR', W - 38 * s, 40 * s, 15 * s, '#6edc8c', 'right');
    text(ctx, 'Land on RWY 36', W - 38 * s, 68 * s, 23 * s, '#ffffff', 'right');
    text(ctx, 'slow · gear down · flare', W - 38 * s, 94 * s, 15 * s, '#cfe8f6', 'right');
  }

  // instrument panel, bottom centre
  const pw = 560 * s, ph = 132 * s, px0 = W / 2 - pw / 2, py0 = H - ph - 14 * s;
  panel(ctx, px0, py0, pw, ph, 0.82);
  horizonGauge(ctx, g, px0 + 84 * s, py0 + ph / 2, 52 * s);
  dial(ctx, px0 + 196 * s, py0 + ph / 2 - 6 * s, 44 * s, p.throttle, 'THROTTLE', `${Math.round(p.throttle * 100)}%`, '#ffd24d', s);
  dial(ctx, px0 + 296 * s, py0 + ph / 2 - 6 * s, 44 * s, clamp(p.speed / 110, 0, 1), 'AIRSPEED', `${Math.round(p.speed * 3.6)}`, '#7fc4e8', s);
  const bx = px0 + 362 * s, bw = pw - 382 * s;
  bar(ctx, bx, py0 + 22 * s, bw, 15 * s, p.fuel / 100, 'FUEL', '#6edc8c', s, p.fuel < 14);
  bar(ctx, bx, py0 + 50 * s, bw, 15 * s, p.hull / 100, 'HULL', '#7fc4e8', s, p.hull < 35);
  // gear / flap lamps
  const lamp = (lx, label, on, col) => {
    ctx.fillStyle = on ? col : 'rgba(255,255,255,0.16)';
    ctx.beginPath(); ctx.arc(lx, py0 + 92 * s, 8 * s, 0, 7); ctx.fill();
    text(ctx, label, lx + 14 * s, py0 + 92 * s, 13 * s, on ? '#ffffff' : '#8aa4b5', 'left');
  };
  lamp(bx + 8 * s, 'GEAR', p.gear, '#6edc8c');
  lamp(bx + 96 * s, 'FLAPS', p.flaps, '#ffd24d');
  text(ctx, g.camMode === 'chase' ? 'CHASE · C' : 'COCKPIT · C', bx + bw, py0 + 116 * s, 12 * s, '#8aa4b5', 'right');

  minimap(ctx, g, W - 196 * s, H - 196 * s, 174 * s, s);

  // warnings + message line
  if (p.stalled) {
    ctx.fillStyle = Math.sin(g.time * 9) > 0 ? 'rgba(192,57,43,0.92)' : 'rgba(120,30,22,0.92)';
    rr(ctx, W / 2 - 130 * s, H * 0.24, 260 * s, 46 * s, 10 * s); ctx.fill();
    text(ctx, '⚠ STALL — nose down!', W / 2, H * 0.24 + 24 * s, 21 * s, '#ffffff');
  } else if (p.airborne && p.y - 0 < 90 && p.vy < -6) {
    text(ctx, '⚠ SINK RATE', W / 2, H * 0.26, 20 * s, '#ffb0a3');
  }
  if (g.messageT > 0 && g.message) {
    ctx.font = `bold ${19 * s}px sans-serif`;
    const tw = ctx.measureText(g.message).width + 44 * s;
    panel(ctx, W / 2 - tw / 2, H * 0.155, tw, 42 * s, 0.72);
    text(ctx, g.message, W / 2, H * 0.155 + 22 * s, 19 * s, '#fff3cf');
  }

}

// Clickable mission cards (also used by input hit-testing).
export function missionCards(W, H) {
  const s = H / 720, cw = 356 * s, ch = 168 * s, gap = 26 * s;
  const x0 = W / 2 - (cw * 3 + gap * 2) / 2, y = H * 0.56;
  return MISSIONS.map((m, i) => ({ x: x0 + i * (cw + gap), y, w: cw, h: ch, mission: m, index: i }));
}

export function drawMenu(ctx, g, W, H, hover = -1) {
  const s = H / 720;
  ctx.fillStyle = 'rgba(6,14,24,0.34)'; ctx.fillRect(0, 0, W, H);
  text(ctx, '✈', W / 2, H * 0.13, 44 * s, '#ffd24d');
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 18 * s; ctx.shadowOffsetY = 4 * s;
  text(ctx, TITLE.toUpperCase(), W / 2, H * 0.225, 84 * s, '#ffffff');
  ctx.restore();
  text(ctx, SUBTITLE, W / 2, H * 0.305, 25 * s, '#ffe9b0', 'center', 'normal');
  text(ctx, 'Take off from Pantai Kecil, thread 12 glowing rings over coast, ridge and river — then land her home.',
    W / 2, H * 0.355, 18.5 * s, '#e6f2fa', 'center', 'normal');
  for (const card of missionCards(W, H)) {
    const active = card.index === g.missionIndex || card.index === hover;
    panel(ctx, card.x, card.y, card.w, card.h, active ? 0.92 : 0.78);
    if (active) { ctx.strokeStyle = '#ffd24d'; ctx.lineWidth = 2.6; rr(ctx, card.x, card.y, card.w, card.h, 12); ctx.stroke(); }
    const m = card.mission;
    text(ctx, m.time === 'dawn' ? '🌅' : m.time === 'dusk' ? '⛈' : '🌙', card.x + 34 * s, card.y + 36 * s, 30 * s);
    text(ctx, m.name, card.x + 64 * s, card.y + 36 * s, 21 * s, '#ffffff', 'left');
    text(ctx, m.tag, card.x + 24 * s, card.y + 68 * s, 14.5 * s, '#ffd24d', 'left', 'normal');
    wrapText(ctx, m.brief, card.x + 24 * s, card.y + 94 * s, card.w - 48 * s, 18 * s, 14.5 * s, '#d7e9f4');
    text(ctx, `par ${Math.floor(m.par / 60)}:${String(m.par % 60).padStart(2, '0')} · fuel ${m.fuel}%`, card.x + 24 * s, card.y + card.h - 20 * s, 13.5 * s, '#9fd0ea', 'left');
  }
  text(ctx, 'Click a sortie (or press 1 · 2 · 3) — Enter flies the highlighted one', W / 2, H * 0.845, 18 * s, '#ffffff');
  text(ctx, 'W/S throttle · mouse / arrows steer · F flaps · G gear · C camera · Space brake · P pause',
    W / 2, H * 0.89, 15.5 * s, '#cfe8f6', 'center', 'normal');
  if (g.best > 0) text(ctx, `Best score ${g.best.toLocaleString('en-US')}`, W / 2, H * 0.935, 16 * s, '#ffd24d');
}

function wrapText(ctx, str, x, y, maxW, lineH, size, colour) {
  ctx.font = `normal ${size}px sans-serif`; ctx.fillStyle = colour; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  const words = str.split(' '); let line = '', yy = y;
  for (const w of words) {
    if (ctx.measureText(line + w).width > maxW && line) { ctx.fillText(line.trim(), x, yy); yy += lineH; line = ''; }
    line += w + ' ';
  }
  if (line.trim()) ctx.fillText(line.trim(), x, yy);
}

export function drawPause(ctx, g, W, H) {
  const s = H / 720;
  ctx.fillStyle = 'rgba(6,14,24,0.55)'; ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 260 * s, H * 0.3, 520 * s, 300 * s, 0.92);
  text(ctx, '⏸ PAUSED', W / 2, H * 0.3 + 56 * s, 40 * s, '#ffffff');
  const rows = [
    ['W / S', 'throttle up / down'], ['Mouse or ← → ↑ ↓', 'bank & pitch'],
    ['F / G', 'flaps / landing gear'], ['Space', 'wheel brake'],
    ['C', 'chase ⇄ cockpit camera'], ['R', 'restart sortie'], ['M', 'mute'],
  ];
  rows.forEach(([k, v], i) => {
    text(ctx, k, W / 2 - 30 * s, H * 0.3 + 108 * s + i * 27 * s, 16.5 * s, '#ffd24d', 'right');
    text(ctx, v, W / 2 + 4 * s, H * 0.3 + 108 * s + i * 27 * s, 16.5 * s, '#e6f2fa', 'left', 'normal');
  });
  text(ctx, 'P or Esc to fly on', W / 2, H * 0.3 + 108 * s + rows.length * 27 * s + 8 * s, 16 * s, '#9fd0ea');
}

export function drawEnd(ctx, g, W, H) {
  const s = H / 720, r = g.result;
  if (!r) return;
  ctx.fillStyle = r.kind === 'landed' ? 'rgba(8,26,18,0.42)' : 'rgba(30,10,8,0.5)';
  ctx.fillRect(0, 0, W, H);
  const pw = 620 * s, ph = 470 * s, x = W / 2 - pw / 2, y = H / 2 - ph / 2;
  panel(ctx, x, y, pw, ph, 0.94);
  text(ctx, '✈', W / 2, y + 50 * s, 44 * s, r.kind === 'landed' ? '#ffd24d' : '#ff8a7a');
  text(ctx, r.headline, W / 2 - 40 * s, y + 104 * s, 34 * s, r.kind === 'landed' ? '#a8ecc0' : '#ffb0a3');
  wrapText(ctx, r.detail, x + 60 * s, y + 142 * s, pw - 210 * s, 22 * s, 17 * s, '#d7e9f4');
  if (r.kind === 'landed') {
    ctx.fillStyle = '#ffd24d'; ctx.beginPath(); ctx.arc(x + pw - 84 * s, y + 92 * s, 38 * s, 0, 7); ctx.fill();
    ctx.strokeStyle = '#b8860b'; ctx.lineWidth = 3; ctx.stroke();
    text(ctx, r.grade, x + pw - 84 * s, y + 94 * s, 40 * s, '#5a3d00');
    text(ctx, 'GRADE', x + pw - 84 * s, y + 144 * s, 12 * s, '#9fd0ea');
  }
  const mm = Math.floor(r.time / 60), ss = Math.floor(r.time % 60);
  const rows = [
    ['Rings threaded', `${r.rings} / ${COURSE.length}`],
    ['Sortie time', `${mm}:${String(ss).padStart(2, '0')}  (par ${Math.floor(g.mission.par / 60)}:${String(g.mission.par % 60).padStart(2, '0')})`],
    ['Fuel remaining', `${r.fuel}%`],
    ['Hull', `${r.hull}%`],
    ['Landing + time + fuel bonus', r.bonus ? `+${r.bonus.toLocaleString('en-US')}` : '—'],
  ];
  rows.forEach(([k, v], i) => {
    const yy = y + 196 * s + i * 34 * s;
    text(ctx, k, x + 64 * s, yy, 17.5 * s, '#9fd0ea', 'left', 'normal');
    text(ctx, v, x + pw - 64 * s, yy, 18.5 * s, '#ffffff', 'right');
    ctx.strokeStyle = 'rgba(140,200,235,0.18)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x + 64 * s, yy + 17 * s); ctx.lineTo(x + pw - 64 * s, yy + 17 * s); ctx.stroke();
  });
  text(ctx, `SCORE  ${g.score.toLocaleString('en-US')}`, W / 2, y + ph - 74 * s, 32 * s, '#ffd24d');
  text(ctx, 'Enter / click — fly again      Esc — menu', W / 2, y + ph - 32 * s, 16.5 * s, '#cfe8f6', 'center', 'normal');
}

export { SCREEN };
