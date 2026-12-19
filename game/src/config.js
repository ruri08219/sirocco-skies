// Sirocco Skies — tuning, palettes, islands and missions.
// One job: every number and name the rest of the game reads, in one place.

export const VIEW = { width: 1280, height: 720, fov: 1.12 };

export const FLIGHT = {
  maxSpeed: 92,          // m/s at full throttle, level
  stallSpeed: 23,        // m/s below which the wing quits
  rotateSpeed: 29,       // m/s at which the nose can lift off the strip
  maxPitch: 0.46,        // rad, stick fully back or forward
  maxBank: 1.05,         // rad, stick fully over
  gravityTurn: 9.81,
  fuelBurnPerSecond: 0.62, // at full throttle; idle sips
  ringRadius: 46,
  runway: { x: 0, z: 120, length: 940, width: 64, heading: 0, height: 14 },
};

// The archipelago: smooth gaussian islands over a lagoon floor, one volcano,
// one flattened home island carrying the strip. Heights in metres.
export const ISLANDS = [
  { x: 0, z: 0, r: 620, h: 52, name: "Home Cay" },
  { x: -1450, z: -900, r: 520, h: 88, name: "Terrace Isle" },
  { x: 1500, z: -1250, r: 560, h: 74, name: "Palm Shoal" },
  { x: -900, z: -2300, r: 640, h: 120, name: "Twin Peaks" },
  { x: 1250, z: 1050, r: 480, h: 64, name: "Village Cay" },
  { x: -1700, z: 900, r: 430, h: 58, name: "Gull Rock" },
  { x: 300, z: -3300, r: 700, h: 96, name: "Far Atoll" },
  { x: 2600, z: -300, r: 520, h: 80, name: "East Reef" },
  { x: -2600, z: -1600, r: 500, h: 70, name: "West Reef" },
];

export const VOLCANO = { x: 700, z: -2100, r: 620, h: 300, crater: 90 };

export const LIGHTHOUSE = { x: 1250, z: 1050, top: 46 };
export const DROP_ZONE = { x: 1250, z: 1050, r: 130, ceiling: 70 };

export const SKIES = {
  morning: {
    skyTop: "#2e6fd8", skyMid: "#7db8ec", skyLow: "#d8ecf7",
    sun: "#fff3c4", sunGlow: "rgba(255,240,190,0.55)",
    waterDeep: "#14608f", waterShallow: "#2fa3b8", fog: "rgba(190,220,240,0.35)",
    sunAzimuth: 0.7, sunElevation: 0.62, cloud: "rgba(255,255,255,0.92)",
  },
  noon: {
    skyTop: "#1f63c8", skyMid: "#63a8e8", skyLow: "#cfeaf8",
    sun: "#ffffff", sunGlow: "rgba(255,255,255,0.5)",
    waterDeep: "#0f5b8f", waterShallow: "#35b3c4", fog: "rgba(175,215,240,0.3)",
    sunAzimuth: 2.6, sunElevation: 1.05, cloud: "rgba(255,255,255,0.95)",
  },
  dusk: {
    skyTop: "#3a3f7d", skyMid: "#b05a7a", skyLow: "#f7b26a",
    sun: "#ffb347", sunGlow: "rgba(255,150,70,0.6)",
    waterDeep: "#1d3a63", waterShallow: "#3d6f8f", fog: "rgba(240,170,120,0.28)",
    sunAzimuth: 4.9, sunElevation: 0.16, cloud: "rgba(255,205,170,0.85)",
  },
};

// Ring courses. Each ring faces back along the course so the pilot flies
// through its face; `face` is the heading (rad) a clean pass is flown on.
export const MISSIONS = [
  {
    id: "tour", name: "Island Ring Tour", sky: "morning",
    brief: "Lift off Home Cay, thread six rings over the terraces and the lagoon, then grease it back onto the strip.",
    fuel: 100, wind: { x: 2.2, z: -1.2 }, gust: 0.6, timeBonusAt: 240,
    rings: [
      { x: -260, z: -700, alt: 170, face: -0.35 },
      { x: -1100, z: -1100, alt: 210, face: -0.9 },
      { x: -1450, z: -500, alt: 190, face: 2.9 },
      { x: -500, z: -150, alt: 150, face: 1.2 },
      { x: 700, z: -600, alt: 200, face: 0.9 },
      { x: 900, z: 350, alt: 160, face: 2.6 },
    ],
    drop: false,
  },
  {
    id: "slalom", name: "Volcano Slalom", sky: "noon",
    brief: "Eight tighter rings around the volcano cone and Twin Peaks. Gusts shove you sideways — bank discipline pays.",
    fuel: 100, wind: { x: -3.4, z: 1.8 }, gust: 1.6, timeBonusAt: 300,
    rings: [
      { x: 250, z: -900, alt: 230, face: 0.25 },
      { x: 700, z: -1500, alt: 290, face: 0.1 },
      { x: 1250, z: -2150, alt: 320, face: 1.5 },
      { x: 500, z: -2700, alt: 300, face: 3.0 },
      { x: -300, z: -2450, alt: 280, face: -1.4 },
      { x: -950, z: -2250, alt: 300, face: -0.6 },
      { x: -1200, z: -1500, alt: 240, face: 2.8 },
      { x: -450, z: -600, alt: 190, face: 2.4 },
    ],
    drop: false,
  },
  {
    id: "delivery", name: "Dusk Delivery", sky: "dusk",
    brief: "Two rings, then a low pass over the lighthouse drop zone on Village Cay, and home before the light dies. Fuel is tight.",
    fuel: 62, wind: { x: 1.6, z: 2.4 }, gust: 0.9, timeBonusAt: 260,
    rings: [
      { x: 450, z: -500, alt: 180, face: 0.7 },
      { x: 1100, z: 250, alt: 170, face: 0.35 },
    ],
    drop: true,
  },
];

export const SCORE = {
  ring: 500, ringCentre: 250, ringClipPenalty: -150,
  drop: 700, landingSmooth: 600, landingFirm: 250,
  fuelPerPoint: 4, hullPerPoint: 6, timePerSecond: 3,
};

export const COLOURS = {
  sand: "#e8d29a", grassLow: "#5da24e", grassHigh: "#3f7d3c",
  fieldA: "#7ab648", fieldB: "#c9b458", fieldC: "#8a9a3f",
  scrub: "#6b7d44", rock: "#7d7468", ash: "#4c4542", crater: "#8a3b26",
  runway: "#3c4148", runwayLine: "#f4f6f8", ringNext: "#ffb020",
  ringFuture: "#39d0d8", ringDone: "#52e07a", ringClip: "#ff5a4e",
  ink: "#10202e", panel: "#1b2430", panelEdge: "#39465a",
  gaugeFace: "#10161f", gaugeLit: "#ffd98a", hudGreen: "#7dffb0",
  hudAmber: "#ffb020", hudRed: "#ff5a4e", hudText: "#eaf6ff",
};
