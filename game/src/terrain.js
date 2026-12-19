// Terrain: the height field of the archipelago and the colours it wears.
// One job: answer "how high is the ground here, and what does it look like".

import { ISLANDS, VOLCANO, FLIGHT, COLOURS } from "./config.js";

const RUN = FLIGHT.runway;

// Smooth island height: gaussian hills over a lagoon floor, a volcano cone
// with a crater dip, and a flattened plateau under the home strip.
export function terrainHeight(x, z) {
  let h = -16;
  for (const isle of ISLANDS) {
    const dx = x - isle.x, dz = z - isle.z;
    const d2 = (dx * dx + dz * dz) / (isle.r * isle.r);
    if (d2 < 9) h += isle.h * Math.exp(-d2 * 1.35);
  }
  const vdx = x - VOLCANO.x, vdz = z - VOLCANO.z;
  const vd = Math.sqrt(vdx * vdx + vdz * vdz);
  if (vd < VOLCANO.r) {
    const cone = VOLCANO.h * Math.pow(1 - vd / VOLCANO.r, 1.35);
    const craterDip = vd < VOLCANO.crater ? 46 * (1 - vd / VOLCANO.crater) : 0;
    h += cone - craterDip;
  }
  // Gentle swell so coasts are not perfect ellipses.
  h += 3.2 * Math.sin(x * 0.004 + z * 0.0021) * Math.cos(z * 0.0033 - x * 0.0017);
  // Flatten the home plateau so the strip sits level.
  const rx = Math.abs(x - RUN.x), rz = Math.abs(z - RUN.z);
  const plateau = smoothBox(rx, rz, 190, 640, 260);
  if (plateau > 0) h = h * (1 - plateau) + RUN.height * plateau;
  return h;
}

function smoothBox(rx, rz, halfX, halfZ, feather) {
  const fx = clamp01(1 - Math.max(0, rx - halfX) / feather);
  const fz = clamp01(1 - Math.max(0, rz - halfZ) / feather);
  return Math.min(fx, fz);
}

function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }

// True when a point lies on the paved strip (with a small shoulder margin).
export function onRunway(x, z, margin = 0) {
  return Math.abs(x - RUN.x) <= RUN.width / 2 + margin &&
    Math.abs(z - RUN.z) <= RUN.length / 2 + margin;
}

// Ground colour for a terrain quad, from its height, slope and field pattern.
// Terraced fields stripe the low slopes of Terrace Isle; ash caps the volcano.
export function groundColour(x, z, h, slope, sunFace) {
  let base;
  if (h < 1.2) base = COLOURS.sand;
  else if (h < 26) base = fieldColour(x, z);
  else if (h < 70) base = slope > 0.55 ? COLOURS.scrub : COLOURS.grassLow;
  else if (h < 150) base = slope > 0.4 ? COLOURS.rock : COLOURS.grassHigh;
  else if (h < 230) base = COLOURS.rock;
  else base = COLOURS.ash;
  const vdx = x - VOLCANO.x, vdz = z - VOLCANO.z;
  if (vdx * vdx + vdz * vdz < VOLCANO.crater * VOLCANO.crater && h > 180) base = COLOURS.crater;
  // Per-quad tonal jitter so big fields do not read as flat checkerboard.
  const hash = Math.abs(Math.sin(Math.floor(x / 70) * 127.1 + Math.floor(z / 70) * 311.7)) % 1;
  return shade(base, (0.72 + 0.42 * sunFace) * (0.93 + hash * 0.13));
}

// Patchwork fields: a coarse checker of crop colours on the low ground.
export function fieldColour(x, z) {
  const cx = Math.floor(x / 150), cz = Math.floor(z / 150);
  const pick = ((cx * 7 + cz * 13) % 5 + 5) % 5;
  if (pick === 0) return COLOURS.fieldB;
  if (pick === 1) return COLOURS.fieldC;
  if (pick === 2) return COLOURS.fieldA;
  return COLOURS.grassLow;
}

// Multiply a #rrggbb colour by a light factor, clamped.
export function shade(hex, factor) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.round(((n >> 16) & 255) * factor));
  const g = Math.min(255, Math.round(((n >> 8) & 255) * factor));
  const b = Math.min(255, Math.round((n & 255) * factor));
  return `rgb(${r},${g},${b})`;
}

// Slope estimate from the height field (rise over run), for shading and for
// deciding whether a touchdown is a landing or a hillside.
export function groundSlope(x, z) {
  const e = 14;
  const dx = terrainHeight(x + e, z) - terrainHeight(x - e, z);
  const dz = terrainHeight(x, z + e) - terrainHeight(x, z - e);
  return Math.sqrt(dx * dx + dz * dz) / (2 * e);
}

// Deterministic scatter of palms and houses so the islands read as lived-in.
// Positions are fixed by a tiny seeded generator, never by Math.random.
export function scatterProps() {
  const props = [];
  let seed = 20261219;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  for (const isle of ISLANDS) {
    const palms = Math.round(isle.r / 46);
    for (let i = 0; i < palms; i++) {
      const a = rnd() * Math.PI * 2, d = isle.r * (0.25 + rnd() * 0.6);
      const x = isle.x + Math.cos(a) * d, z = isle.z + Math.sin(a) * d;
      const h = terrainHeight(x, z);
      if (h > 2 && h < 55 && !onRunway(x, z, 40)) props.push({ kind: "palm", x, z, h, s: 0.8 + rnd() * 0.5 });
    }
  }
  // Village Cay houses cluster around the lighthouse.
  for (let i = 0; i < 16; i++) {
    const a = rnd() * Math.PI * 2, d = 90 + rnd() * 260;
    const x = 1250 + Math.cos(a) * d, z = 1050 + Math.sin(a) * d;
    const h = terrainHeight(x, z);
    if (h > 2) props.push({ kind: "house", x, z, h, s: 0.9 + rnd() * 0.4, rot: rnd() * Math.PI });
  }
  // A few boats anchored in the lagoon.
  for (let i = 0; i < 7; i++) {
    const x = -900 + rnd() * 2000, z = -400 + rnd() * 1400;
    if (terrainHeight(x, z) < -4) props.push({ kind: "boat", x, z, h: 0, s: 1, rot: rnd() * Math.PI * 2 });
  }
  return props;
}

// Clouds: fixed puffs the renderer projects as soft billboards.
export function cloudField() {
  const clouds = [];
  let seed = 77123;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
  for (let i = 0; i < 26; i++) {
    clouds.push({
      x: -4200 + rnd() * 8400, z: -5200 + rnd() * 8400,
      alt: 420 + rnd() * 320, w: 260 + rnd() * 420, drift: 1 + rnd() * 2,
    });
  }
  return clouds;
}
