// Selat Runner — a ring-flight game over a fictional archipelago coast.
// Missions, palettes and tuning live here so world/state/render stay honest.

export const TITLE = 'Selat Runner';
export const SUBTITLE = 'Ring flight over the archipelago coast';

export const WORLD = {
  seaLevel: 0,
  runway: { x: 250, z0: -2650, z1: -1350, width: 64, elev: 20, name: 'RWY 36 · Pantai Kecil' },
  ringRadius: 58,
  ceiling: 1500,
};

export const MISSIONS = [
  {
    id: 'dawn', name: '1 · Dawn Coast Run', tag: 'Clear morning · light sea breeze',
    brief: 'Take off north, thread 12 rings up the coast, over the ridge and down the river, then land back on RWY 36.',
    time: 'dawn', weather: 'clear', wind: 2.2, fuel: 100, par: 210,
    sky: ['#2e6fb7', '#7fc4e8', '#f6d9a8'], sun: '#fff3c4', fog: '#cfe4ee', light: 1.0,
  },
  {
    id: 'storm', name: '2 · Storm Ridge Mail', tag: 'Dusk squall · gusting crosswind, rain',
    brief: 'The mail must cross the ridge before dark. Gusts will push you off the line — bank into them and mind the fuel.',
    time: 'dusk', weather: 'storm', wind: 7.5, fuel: 88, par: 240,
    sky: ['#2b3350', '#5d5a7d', '#e88a5a'], sun: '#ffb37a', fog: '#8d8aa8', light: 0.82,
  },
  {
    id: 'night', name: '3 · Night Lantern Run', tag: 'Night · lit rings, lit runway, calm air',
    brief: 'Fly the lantern course by instruments and ring-light alone. The runway edge lights are your way home.',
    time: 'night', weather: 'clear', wind: 1.2, fuel: 96, par: 225,
    sky: ['#050914', '#10203e', '#274a6b'], sun: '#e8f1ff', fog: '#16283f', light: 0.62,
  },
];

export const PLANE = {
  maxSpeed: 92,        // m/s at full throttle, level
  stallSpeed: 24,
  rotateSpeed: 34,     // lift-off
  turnRate: 0.62,      // rad/s at full bank
  pitchRate: 0.55,
  climb: 26,           // m/s vertical at full pitch & speed
};

export const SCORE = { ring: 500, centreBonus: 500, landing: 1500, timeBonusPerSec: 8, fuelBonus: 6 };
