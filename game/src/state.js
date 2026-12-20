// Flight model and sortie rules: takeoff, rings, fuel, damage, landing grade.
// Arcade-honest: throttle, pitch and bank interact, stalls bite, and a
// landing is judged on sink rate, speed, alignment and where the wheels are.
import { MISSIONS, PLANE, SCORE, WORLD } from './config.js';
import { COURSE, surfaceAt, terrainHeight } from './world.js';

export const SCREEN = { MENU: 'menu', FLY: 'fly', PAUSE: 'pause', END: 'end' };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function createGame() {
  const g = {
    screen: SCREEN.MENU, missionIndex: 0, mission: MISSIONS[0],
    time: 0, sortieTime: 0, score: 0, best: 0, events: [],
    camMode: 'chase', muted: false, message: '', messageT: 0,
    plane: null, rings: [], result: null, particles: [],
  };
  resetSortie(g, 0);
  g.screen = SCREEN.MENU;
  return g;
}

export function resetSortie(g, missionIndex = g.missionIndex) {
  g.missionIndex = missionIndex;
  g.mission = MISSIONS[missionIndex];
  const r = WORLD.runway;
  g.plane = {
    x: r.x, z: r.z0 + 140, y: r.elev + 3, heading: 0, pitch: 0, roll: 0,
    speed: 0, throttle: 0, vy: 0, fuel: g.mission.fuel, hull: 100,
    gear: true, flaps: false, airborne: false, stalled: false, prop: 0,
  };
  g.rings = COURSE.map((c) => ({ ...c, state: 'open' })); // open | next | done | missed
  g.rings[0].state = 'next';
  g.score = 0; g.sortieTime = 0; g.result = null; g.particles = []; g.flew = false;
  g.message = 'Throttle up with W — rotate at 120 km/h'; g.messageT = 6;
  g.screen = SCREEN.FLY;
}

export const nextRing = (g) => g.rings.find((r) => r.state === 'next') || null;
export const ringsDone = (g) => g.rings.filter((r) => r.state === 'done').length;

function say(g, text, t = 3.5) { g.message = text; g.messageT = t; }
function emit(g, kind, data = {}) { g.events.push({ kind, ...data }); }

function finish(g, kind, headline, detail) {
  const p = g.plane;
  let bonus = 0;
  if (kind === 'landed') {
    bonus = SCORE.landing + Math.round(p.fuel * SCORE.fuelBonus)
      + Math.max(0, Math.round((g.mission.par - g.sortieTime) * SCORE.timeBonusPerSec));
    g.score += bonus;
  }
  const maxScore = COURSE.length * (SCORE.ring + SCORE.centreBonus) + SCORE.landing + 900;
  const frac = g.score / maxScore;
  const grade = kind !== 'landed' ? '—' : frac > 0.82 ? 'S' : frac > 0.66 ? 'A' : frac > 0.5 ? 'B' : frac > 0.36 ? 'C' : 'D';
  g.result = { kind, headline, detail, bonus, grade, rings: ringsDone(g), time: g.sortieTime, fuel: Math.round(p.fuel), hull: Math.round(p.hull) };
  g.best = Math.max(g.best, g.score);
  g.screen = SCREEN.END;
  emit(g, kind === 'landed' ? 'landed' : 'crash');
}

// input: {pitch:-1..1, roll:-1..1, throttleDelta, brake}
export function step(g, dt, input) {
  g.time += dt;
  if (g.messageT > 0) g.messageT -= dt;
  updateParticles(g, dt);
  if (g.screen !== SCREEN.FLY) return;
  const p = g.plane, m = g.mission;
  g.sortieTime += dt;

  // --- controls -----------------------------------------------------------
  p.throttle = clamp(p.throttle + input.throttleDelta * dt * 0.55, 0, 1);
  if (p.fuel <= 0) p.throttle = 0;
  const authority = clamp(p.speed / 45, 0.25, 1);
  p.roll += ((input.roll * 1.05) - p.roll) * Math.min(1, dt * 3.2);
  p.pitch += ((input.pitch * 0.62) - p.pitch) * Math.min(1, dt * 2.6);

  // --- airspeed: thrust, drag, gravity along the flight path, brakes ------
  const flapDrag = p.flaps ? 4 : 0, gearDrag = p.gear ? 2 : 0;
  const target = p.throttle * PLANE.maxSpeed - flapDrag - gearDrag;
  p.speed += (target - p.speed) * dt * 0.35;
  p.speed -= Math.sin(p.pitch) * 17 * dt;              // climbing bleeds speed
  if (input.brake && !p.airborne) p.speed = Math.max(0, p.speed - 26 * dt);
  p.speed = clamp(p.speed, 0, 118);

  // --- stall: nose drops, lift fades --------------------------------------
  p.stalled = p.airborne && p.speed < PLANE.stallSpeed;
  if (p.stalled) p.pitch = Math.max(-0.5, p.pitch - dt * 0.9);

  // --- heading from bank, wind drift (gusting in the storm) ---------------
  if (p.airborne) p.heading = wrapAngle(p.heading + Math.sin(p.roll) * PLANE.turnRate * authority * dt);
  else p.heading = wrapAngle(p.heading + input.roll * 0.35 * dt * clamp(p.speed / 20, 0, 1)); // nose-wheel steering
  const gust = m.weather === 'storm' ? Math.sin(g.time * 0.9) * 4 + Math.sin(g.time * 2.7) * 2.2 : Math.sin(g.time * 0.4) * 0.7;
  const windX = (m.wind + gust) * 0.85, windZ = (m.wind + gust) * 0.3;

  // --- vertical: pitch climbs only with speed to spend --------------------
  const lift = clamp((p.speed - PLANE.stallSpeed * 0.72) / 30, 0, 1.25);
  let vy = Math.sin(p.pitch) * p.speed * 0.62 * lift;
  if (p.stalled) vy -= 9;
  if (!p.airborne) vy = p.pitch > 0.16 && p.speed > PLANE.rotateSpeed ? 4.5 : 0;
  p.vy += (vy - p.vy) * Math.min(1, dt * 2.4);

  const fx = Math.sin(p.heading), fz = Math.cos(p.heading);
  p.x += (fx * p.speed + (p.airborne ? windX : 0)) * dt;
  p.z += (fz * p.speed + (p.airborne ? windZ : 0)) * dt;
  p.y += p.vy * dt;
  p.prop += dt * (6 + p.throttle * 55);
  p.fuel = Math.max(0, p.fuel - dt * (0.05 + p.throttle * 0.22));
  if (p.fuel > 0 && p.fuel < 12 && Math.floor(g.sortieTime * 2) !== Math.floor((g.sortieTime - dt) * 2)) emit(g, 'warn');

  // exhaust / wingtip vapour
  if (p.throttle > 0.25 && Math.random() < dt * 22) spawnPuff(g, p.x - fx * 9, p.y - 1, p.z - fz * 9, 'exhaust');
  if (Math.abs(p.roll) > 0.75 && p.airborne) {
    const rx = Math.cos(p.heading), rz = -Math.sin(p.heading);
    spawnPuff(g, p.x + rx * 11, p.y, p.z + rz * 11, 'vapour');
    spawnPuff(g, p.x - rx * 11, p.y, p.z - rz * 11, 'vapour');
  }

  // --- ground contact ------------------------------------------------------
  const ground = terrainHeight(p.x, p.z);
  const surface = surfaceAt(p.x, p.z, ground);
  const floorY = Math.max(ground, 0) + 3;
  if (p.y <= floorY && p.vy <= 0.4) {
    const wasAirborne = p.airborne;
    const sink = -p.vy;
    p.y = floorY;
    if (wasAirborne && sink > 11) return finish(g, 'crash', 'Hard impact', `You hit the ${surface} at ${Math.round(sink * 3.6)} km/h sink. Flare earlier, land slower.`);
    if (wasAirborne && surface === 'sea') return finish(g, 'crash', 'Ditched in the sea', 'The Selat Runner floats — briefly. The boat crew sends regards.');
    if (wasAirborne && surface === 'river') return finish(g, 'crash', 'River landing', 'A fine splash, a poor runway. The mail is soggy.');
    if (wasAirborne && Math.abs(p.roll) > 0.55) return finish(g, 'crash', 'Wingtip strike', 'You touched down banked over. Wings level over the threshold.');
    if (wasAirborne && sink > 6.5) { p.hull -= 22; emit(g, 'thud'); say(g, 'Heavy landing — hull damaged!'); if (p.hull <= 0) return finish(g, 'crash', 'Airframe gave up', 'One landing too many for the old frame.'); }
    p.airborne = false; p.vy = 0;
    if (wasAirborne) { p.pitch *= 0.6; p.roll *= 0.5; } // settle on touchdown, not while rolling
    if (surface !== 'runway' && p.speed > 30) { // rough-field rollout tears at the gear
      p.hull -= dt * 26; p.speed = Math.max(0, p.speed - 20 * dt);
      if (Math.random() < dt * 8) emit(g, 'thud');
      if (p.hull <= 0) return finish(g, 'crash', 'Bogged and broken', `The ${surface} was never going to be a runway.`);
    }
    // sortie complete: stopped (or nearly) on the runway after the course
    if (surface === 'runway' && g.sortieTime > 25 && p.speed < 9 && ringsDone(g) >= 6) {
      const all = ringsDone(g) === COURSE.length;
      return finish(g, 'landed', all ? 'Perfect circuit — home!' : 'Home on RWY 36',
        all ? 'Every ring threaded and a landing to sign. The lanterns approve.'
            : `${ringsDone(g)} of ${COURSE.length} rings, then a safe landing. The rest keep for next time.`);
    }
    if (surface !== 'runway' && g.flew && g.sortieTime > 40 && p.speed < 2.5) {
      return finish(g, 'field', 'Field landing', `Down safely on the ${surface} with ${ringsDone(g)} rings flown — but the bonus lives on RWY 36.`);
    }
    if (surface === 'runway' && g.sortieTime > 25 && p.speed < 9 && ringsDone(g) < 6 && p.fuel <= 0) {
      return finish(g, 'landed', 'Rolled home on fumes', 'Out of fuel with rings unflown — but the aircraft is whole.');
    }
  } else if (p.y > floorY + 2.5) {
    if (!p.airborne && p.speed > PLANE.rotateSpeed) { say(g, 'Airborne! Follow the gold ring'); emit(g, 'takeoff'); }
    p.airborne = true; g.flew = true;
  }
  if (p.y > WORLD.ceiling) { p.y = WORLD.ceiling; p.vy = Math.min(p.vy, 0); say(g, 'Ceiling — the ridge air is thin up here'); }

  // --- rings ---------------------------------------------------------------
  const ring = nextRing(g);
  if (ring && p.airborne) {
    const d = Math.hypot(p.x - ring.x, p.y - ring.y, p.z - ring.z);
    if (d < WORLD.ringRadius) {
      ring.state = 'done';
      const centre = Math.round((1 - d / WORLD.ringRadius) * SCORE.centreBonus);
      const gained = SCORE.ring + centre;
      g.score += gained;
      emit(g, 'ring', { centre });
      burst(g, ring.x, ring.y, ring.z);
      const nxt = g.rings.find((r) => r.state === 'open');
      if (nxt) { nxt.state = 'next'; say(g, `Ring ${ringsDone(g)}/${COURSE.length}  +${gained} — next: ${nxt.label}`); }
      else say(g, `All rings! +${gained} — bring her home to RWY 36`, 5);
    }
  }
}

function spawnPuff(g, x, y, z, kind) {
  g.particles.push({ x, y, z, vx: (Math.random() - 0.5) * 2, vy: 1.2, vz: (Math.random() - 0.5) * 2, life: 0, max: kind === 'vapour' ? 0.9 : 1.6, kind });
  if (g.particles.length > 260) g.particles.splice(0, g.particles.length - 260);
}
export function burst(g, x, y, z) {
  for (let i = 0; i < 42; i++) {
    const a = Math.random() * Math.PI * 2, s = 9 + Math.random() * 20;
    g.particles.push({ x, y, z, vx: Math.cos(a) * s, vy: (Math.random() - 0.3) * 16, vz: Math.sin(a) * s, life: 0, max: 1.1, kind: 'spark' });
  }
}
function updateParticles(g, dt) {
  for (const q of g.particles) { q.life += dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; }
  g.particles = g.particles.filter((q) => q.life < q.max);
}

export const headingDeg = (p) => ((p.heading * 180 / Math.PI) % 360 + 360) % 360;
export const compassName = (deg) => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(deg / 45) % 8];
export function bearingTo(p, tx, tz) {
  return ((Math.atan2(tx - p.x, tz - p.z) * 180 / Math.PI) % 360 + 360) % 360;
}
