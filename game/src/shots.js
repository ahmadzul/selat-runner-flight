// Screenshot scenes (?shot=cover|runway|cockpit|victory): each stages the
// real game state mid-sortie so the frame is what playing actually looks like.
import { SCREEN, burst, resetSortie } from './state.js';

function place(g, o) { Object.assign(g.plane, o); g.plane.airborne = o.airborne !== false; }

export function stageShot(name, g) {
  if (name === 'runway') {
    resetSortie(g, 2); // night final: lit runway, town windows, gold gate
    g.rings.forEach((r, i) => { r.state = i < 11 ? 'done' : 'next'; });
    place(g, { x: 30, z: -960, y: 114, heading: Math.PI - 0.15, pitch: -0.06, roll: 0.08, speed: 44, throttle: 0.34, vy: -3.2, fuel: 44, gear: true, flaps: true });
    g.score = 10230; g.sortieTime = 201; g.time = 40;
    g.message = 'Final gate — land!  Gear down, flare over the numbers'; g.messageT = 9;
  } else if (name === 'cockpit') {
    resetSortie(g, 1);
    g.camMode = 'cockpit';
    g.rings.forEach((r, i) => { r.state = i < 5 ? 'done' : i === 5 ? 'next' : 'open'; });
    place(g, { x: 1150, z: 3450, y: 585, heading: 1.05, pitch: 0.1, roll: -0.34, speed: 71, throttle: 0.86, vy: 6, fuel: 57, gear: false, flaps: false });
    g.score = 5210; g.sortieTime = 118; g.time = 23.7;
    g.message = 'Ring 5/12 — next: Ridge gate · gusting crosswind'; g.messageT = 9;
  } else if (name === 'victory') {
    resetSortie(g, 0);
    g.rings.forEach((r) => { r.state = 'done'; });
    place(g, { x: 250, z: -1980, y: 23, heading: Math.PI, pitch: 0, roll: 0, speed: 4, throttle: 0, vy: 0, fuel: 38, gear: true, flaps: true, airborne: false });
    g.score = 12460; g.sortieTime = 188; g.time = 60; g.best = 12460;
    g.result = {
      kind: 'landed', headline: 'Perfect circuit — home!',
      detail: 'Every ring threaded and a landing to sign. The lanterns approve.',
      bonus: 2140, grade: 'S', rings: 12, time: 188, fuel: 38, hull: 100,
    };
    g.screen = SCREEN.END; g.message = ''; g.messageT = 0;
    burst(g, 250, 60, -2100); burst(g, 180, 80, -1900); burst(g, 330, 70, -2050);
    for (const q of g.particles) q.life = 0.35;
  } else { // cover: dawn over the bay, banking toward the lighthouse ring
    resetSortie(g, 0);
    g.rings.forEach((r, i) => { r.state = i < 3 ? 'done' : i === 3 ? 'next' : 'open'; });
    place(g, { x: -390, z: 2040, y: 292, heading: 0.58, pitch: 0.07, roll: 0.3, speed: 69, throttle: 0.78, vy: 4.5, fuel: 79, gear: false, flaps: false });
    g.score = 2840; g.sortieTime = 71; g.time = 12.4;
    g.message = 'Ring 3/12  +970 — next: Coast road'; g.messageT = 9;
    burst(g, -640, 252, 1520);
    for (const q of g.particles) q.life = 0.3;
  }
  return g;
}
