// The island: one deterministic heightfield shared by physics and painting.
// Sea in the west, a curving shore, patchwork fields, a winding river,
// forested hills and a rocky ridge in the east. No assets — pure functions.
import { WORLD } from './config.js';

export function hash2(x, z) {
  let n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return n - Math.floor(n);
}
function noise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash2(xi, zi), b = hash2(xi + 1, zi), c = hash2(xi, zi + 1), d = hash2(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, z) {
  return noise(x, z) * 0.55 + noise(x * 2.3 + 9, z * 2.3 + 4) * 0.3 + noise(x * 5.1 + 3, z * 5.1 + 7) * 0.15;
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export const shoreX = (z) => -650 + 520 * Math.sin(z * 0.00034) + 280 * Math.sin(z * 0.00113 + 2.1);
export const riverX = (z) => 1050 + 720 * Math.sin(z * 0.00042 + 1.7) + 180 * Math.sin(z * 0.0016);

export function terrainHeight(x, z) {
  const shore = shoreX(z);
  const inland = x - shore;
  if (inland < -60) return -9;                       // open sea
  let h = smooth(-60, 2400, inland) * 150;           // coastal plain rising east
  h += fbm(x * 0.00045, z * 0.00045) * 130 * smooth(200, 1600, inland); // rolling hills
  const ridge = smooth(1900, 3600, x);               // eastern mountain ridge
  h += ridge * (420 + fbm(x * 0.0008 + 5, z * 0.0008) * 520);
  h += smooth(5200, 9000, x) * 500;                  // far peaks close the horizon
  // river valley carves through the plain
  const rd = Math.abs(x - riverX(z));
  if (rd < 260 && x < 2600) h = h * smooth(60, 260, rd) + 14 * (1 - smooth(60, 260, rd));
  // airfield plateau: flat around the runway and apron
  const r = WORLD.runway;
  const dx = Math.max(0, Math.abs(x - r.x) - 130);
  const dz = Math.max(0, Math.max(r.z0 - 180 - z, z - (r.z1 + 180)));
  const flat = 1 - smooth(0, 420, Math.hypot(dx, dz));
  h = h * (1 - flat) + r.elev * flat;
  if (inland < 0) h = Math.min(h, 2 + inland * 0.05); // beach shelf into the sea
  return h;
}

// Surface kind at a point, for colour and for landing judgement.
export function surfaceAt(x, z, h = terrainHeight(x, z)) {
  const r = WORLD.runway;
  if (Math.abs(x - r.x) < r.width / 2 && z > r.z0 && z < r.z1) return 'runway';
  if (h <= 0.5) return 'sea';
  if (Math.abs(x - riverX(z)) < 62 && x < 2600 && h < 40) return 'river';
  if (h < 7) return 'sand';
  if (h > 880) return 'snow';
  if (h > 450) return 'rock';
  if (h > 190) return 'forest';
  // patchwork fields on the flat plain, forest patches elsewhere
  const cell = hash2(Math.floor(x / 340), Math.floor(z / 340));
  if (h < 120 && cell < 0.62) return 'field';
  return cell < 0.5 ? 'grass' : 'forest';
}

export const FIELD_COLOURS = ['#7fae4c', '#a9b84f', '#c9a94e', '#5d9448', '#8fae57', '#b5c063', '#6d9c52', '#d0b96a'];

// The 12-ring course: north up the coast, east over the ridge shoulder,
// south down the river, then a final gate lined up with the runway.
export const COURSE = [
  { x: 250, z: -700, y: 150, label: 'Climb-out' },
  { x: -250, z: 250, y: 190, label: 'Over the bay' },
  { x: -700, z: 1300, y: 230, label: 'Lighthouse turn' },
  { x: -150, z: 2400, y: 300, label: 'Coast road' },
  { x: 800, z: 3300, y: 420, label: 'Foothills' },
  { x: 1900, z: 3900, y: 640, label: 'Ridge gate' },
  { x: 2700, z: 3100, y: 760, label: 'High saddle' },
  { x: 2300, z: 1900, y: 560, label: 'Waterfall drop' },
  { x: 1400, z: 900, y: 330, label: 'River bend' },
  { x: 900, z: -200, y: 240, label: 'Paddy fields' },
  { x: 450, z: -1150, y: 170, label: 'Downwind' },
  { x: 250, z: -1750, y: 105, label: 'Final gate — land!' },
];

export const LANDMARKS = {
  lighthouse: { x: -980, z: 1450 },
  tower: { x: 430, z: -2050 },
  hangars: [{ x: 470, z: -2400 }, { x: 470, z: -2280 }, { x: 40, z: -1550 }],
  turbines: [{ x: 1500, z: 2650 }, { x: 1750, z: 2900 }, { x: 1250, z: 2400 }],
  boats: [{ x: -1900, z: 600, h: 0.6 }, { x: -1500, z: -900, h: 2.4 }, { x: -2300, z: 2100, h: 1.2 }],
};
