// Browser wiring: canvas sizing, the fixed-step loop, menu/pause/end flow,
// and sound events drained from the simulation.
import { initAudio, playEvent, setMuted, updateAudio } from './audio.js';
import { drawEnd, drawHud, drawMenu, drawPause, missionCards } from './hud.js';
import { createInput } from './input.js';
import { drawWorld } from './render.js';
import { stageShot } from './shots.js';
import { SCREEN, createGame, resetSortie, step } from './state.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const game = createGame();
let W = 1280, H = 720, hover = -1;

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
if (shot) stageShot(shot, game);

function announce() {
  status.textContent = game.screen === SCREEN.MENU
    ? 'Selat Runner menu. Press 1, 2 or 3 to choose a sortie, Enter to fly.'
    : game.screen === SCREEN.END && game.result
      ? `${game.result.headline} Score ${game.score}. Press Enter to fly again.`
      : `Flying. Score ${game.score}.`;
}

function startMission(index) {
  initAudio(); playEvent('click');
  game.camMode = 'chase';
  resetSortie(game, index);
  announce();
}

const input = createInput(canvas, {
  onKey(code) {
    initAudio();
    const g = game;
    if (code === 'KeyM') { g.muted = !g.muted; setMuted(g.muted); return; }
    if (g.screen === SCREEN.MENU) {
      if (code === 'Digit1') startMission(0);
      else if (code === 'Digit2') startMission(1);
      else if (code === 'Digit3') startMission(2);
      else if (code === 'Enter' || code === 'Space') startMission(g.missionIndex);
      else if (code === 'ArrowRight') g.missionIndex = (g.missionIndex + 1) % 3;
      else if (code === 'ArrowLeft') g.missionIndex = (g.missionIndex + 2) % 3;
      return;
    }
    if (g.screen === SCREEN.END) {
      if (code === 'Enter' || code === 'Space' || code === 'KeyR') startMission(g.missionIndex);
      else if (code === 'Escape') { g.screen = SCREEN.MENU; resetSortie(g, g.missionIndex); g.screen = SCREEN.MENU; announce(); }
      return;
    }
    if (code === 'KeyP' || code === 'Escape') {
      g.screen = g.screen === SCREEN.PAUSE ? SCREEN.FLY : SCREEN.PAUSE;
      return;
    }
    if (g.screen !== SCREEN.FLY) return;
    if (code === 'KeyR') startMission(g.missionIndex);
    else if (code === 'KeyC') { g.camMode = g.camMode === 'chase' ? 'cockpit' : 'chase'; playEvent('click'); }
    else if (code === 'KeyF') { g.plane.flaps = !g.plane.flaps; playEvent('gear'); }
    else if (code === 'KeyG') {
      if (g.plane.airborne) { g.plane.gear = !g.plane.gear; playEvent('gear'); }
    }
  },
  onHover(nx, ny) {
    hover = -1;
    if (game.screen !== SCREEN.MENU) return;
    for (const card of missionCards(W, H)) {
      if (nx * W >= card.x && nx * W <= card.x + card.w && ny * H >= card.y && ny * H <= card.y + card.h) hover = card.index;
    }
    canvas.style.cursor = hover >= 0 ? 'pointer' : 'default';
  },
  onClick(nx, ny) {
    initAudio();
    if (game.screen === SCREEN.MENU) {
      for (const card of missionCards(W, H)) {
        if (nx * W >= card.x && nx * W <= card.x + card.w && ny * H >= card.y && ny * H <= card.y + card.h) {
          startMission(card.index); return;
        }
      }
    } else if (game.screen === SCREEN.END) startMission(game.missionIndex);
  },
});

let last = performance.now(), acc = 0;
const STEP = 1 / 60;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (shot) dt = 0; // staged screenshot scenes hold still
  acc += dt;
  const inp = input.poll();
  while (acc >= STEP) {
    if (game.screen === SCREEN.MENU) {
      // menu backdrop: slow dawn circuit over the bay
      game.time += STEP;
      const p = game.plane, a = game.time * 0.045;
      p.x = -500 + Math.sin(a) * 900; p.z = 500 + Math.cos(a) * 900;
      p.y = 270 + Math.sin(game.time * 0.3) * 26;
      p.heading = a + Math.PI / 2 + Math.PI; p.roll = -0.32; p.pitch = 0.04;
      p.speed = 66; p.throttle = 0.72; p.gear = false; p.prop += STEP * 40;
    } else {
      step(game, STEP, inp);
    }
    acc -= STEP;
  }
  for (const ev of game.events.splice(0)) playEvent(ev.kind);
  updateAudio(game);

  drawWorld(ctx, game, W, H);
  if (game.screen === SCREEN.MENU) drawMenu(ctx, game, W, H, hover);
  else {
    drawHud(ctx, game, W, H);
    if (game.screen === SCREEN.PAUSE) drawPause(ctx, game, W, H);
    if (game.screen === SCREEN.END) drawEnd(ctx, game, W, H);
  }
}
announce();
requestAnimationFrame(frame);
