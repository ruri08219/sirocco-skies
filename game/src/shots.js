// Screenshot scenes: deterministic flight states the maker renders to show
// the game at its best. Each scene parks the Kestrel mid-sortie with the
// terrain, a ring or the strip ahead, and the instruments alive.
// One job: set up honest, repeatable moments for screenshots/.

import { MISSIONS } from "./config.js";
import { newFlightState } from "./flight.js";

// Scene table: mission, position, attitude and progress for each shot.
// Positions were chosen so the named ring or the strip sits in frame.
export const SHOT_SCENES = {
  // Cover: chase view over the lagoon, ring 2 dead ahead, terraces below.
  cover: {
    mission: 0, camera: "chase", time: 96,
    state: { x: -748, z: -820, alt: 188, heading: -0.84, pitch: 0.05, bank: -0.26, speed: 52, throttle: 0.72, fuel: 81, hull: 100, ringIndex: 1, ringsHit: 1, score: 750, airborne: true, gear: false, vy: 1.8 },
  },
  // Volcano slalom: banked hard around the cone, next ring on the nose.
  volcano: {
    mission: 1, camera: "chase", time: 98,
    state: { x: 657, z: -1072, alt: 282, heading: 0.12, pitch: 0.06, bank: 0.38, speed: 58, throttle: 0.8, fuel: 72, hull: 100, ringIndex: 1, ringsHit: 1, score: 750, airborne: true, gear: false, vy: 2.6 },
  },
  // Cockpit: in the seat on final approach, strip centred, panel lit.
  cockpit: {
    mission: 0, camera: "cockpit", time: 188,
    state: { x: 8, z: 960, alt: 84, heading: 0.01, pitch: -0.07, bank: 0.04, speed: 36, throttle: 0.34, fuel: 47, hull: 100, ringIndex: 6, ringsHit: 6, score: 4250, airborne: true, gear: true, vy: -2.4 },
  },
  // Dusk delivery: low over Village Cay toward the drop zone, sun sinking.
  dusk: {
    mission: 2, camera: "chase", time: 122,
    state: { x: 1760, z: 1510, alt: 92, heading: -0.84, pitch: -0.03, bank: -0.18, speed: 44, throttle: 0.58, fuel: 31, hull: 100, ringIndex: 2, ringsHit: 2, score: 1500, airborne: true, gear: false, vy: -1.2 },
  },
};

// Build the flight state for a named scene (null when the name is unknown).
export function shotState(name) {
  const scene = SHOT_SCENES[name];
  if (!scene) return null;
  const mission = MISSIONS[scene.mission];
  const state = newFlightState(mission);
  Object.assign(state, scene.state);
  state.time = scene.time;
  state.lastRingFlash = -9;
  state.lastClipFlash = -9;
  return { mission, state, camera: scene.camera };
}

// Gentle autopilot sway so a shot scene still breathes like flight: the
// airframe rocks a degree or two and the prop keeps turning.
export function swayShotState(state, elapsed) {
  state.bank += Math.sin(elapsed * 0.9) * 0.0006;
  state.pitch += Math.sin(elapsed * 1.3 + 1) * 0.0004;
  state.alt += Math.sin(elapsed * 1.7) * 0.012;
}
