// Flight model: one step of physics, stall, ground contact and ring passes.
// One job: turn stick, throttle and wind into motion, and judge the result.

import { FLIGHT, SCORE, DROP_ZONE } from "./config.js";
import { terrainHeight, onRunway, groundSlope } from "./terrain.js";

export function newFlightState(mission) {
  const run = FLIGHT.runway;
  return {
    x: run.x, z: run.z + run.length / 2 - 90, alt: run.height + 2,
    heading: run.heading, pitch: 0, bank: 0, speed: 0, vy: 0,
    throttle: 0, fuel: mission.fuel, hull: 100, gear: true,
    airborne: false, stalled: false, engineOut: false,
    ringIndex: 0, ringsHit: 0, ringsClipped: 0, dropDone: false,
    score: 0, time: 0, lastRingFlash: -9, lastClipFlash: -9,
    outcome: null, // { kind: "landed"|"crashed"|"ditched", reason, smooth }
    prevRingSide: null,
  };
}

// Advance the aircraft by dt seconds. `stick` is { pitch, roll } in -1..1
// (pitch + = nose up), `keys` carries throttle and gear intents.
export function stepFlight(state, stick, keys, mission, dt) {
  if (state.outcome) return;
  state.time += dt;

  // Throttle and fuel: full power drinks, idle sips, empty sputters out.
  if (keys.throttleUp) state.throttle = Math.min(1, state.throttle + dt * 0.55);
  if (keys.throttleDown) state.throttle = Math.max(0, state.throttle - dt * 0.7);
  if (keys.gearToggle) state.gear = !state.gear;
  if (state.fuel > 0) {
    state.fuel = Math.max(0, state.fuel - FLIGHT.fuelBurnPerSecond * (0.12 + state.throttle) * dt);
  }
  state.engineOut = state.fuel <= 0;

  // Speed chases the throttle, trading height for pace in a dive or climb.
  const power = state.engineOut ? 0 : state.throttle;
  const targetSpeed = power * FLIGHT.maxSpeed - Math.sin(state.pitch) * 26;
  const accel = state.airborne ? 0.55 : 0.9;
  state.speed += (targetSpeed - state.speed) * Math.min(1, accel * dt);
  if (!state.airborne && state.throttle < 0.08) state.speed = Math.max(0, state.speed - dt * 7);

  // Attitude: the stick asks, the airframe answers with a little lag, and
  // the wings self-level gently when the stick is centred.
  const authority = Math.min(1, state.speed / 30 + 0.25);
  const wantPitch = stick.pitch * FLIGHT.maxPitch;
  const wantBank = stick.roll * FLIGHT.maxBank;
  state.pitch += (wantPitch - state.pitch) * Math.min(1, dt * 3.2 * authority);
  state.bank += (wantBank - state.bank) * Math.min(1, dt * 3.6 * authority);
  if (!state.airborne && state.speed < FLIGHT.rotateSpeed) {
    state.pitch = Math.max(0, Math.min(state.pitch, 0.05));
    state.bank *= Math.max(0, 1 - dt * 6);
  }

  // Stall: too slow and the nose drops no matter what the stick says.
  state.stalled = state.airborne && state.speed < FLIGHT.stallSpeed;
  let pitchUse = state.pitch;
  if (state.stalled) pitchUse = Math.min(pitchUse, -0.18 - (FLIGHT.stallSpeed - state.speed) * 0.012);

  // Turn comes from bank, stronger at low speed, exactly as it should feel.
  if (state.airborne) {
    const turnRate = Math.sin(state.bank) * FLIGHT.gravityTurn / Math.max(18, state.speed);
    state.heading = wrapAngle(state.heading + turnRate * dt);
  } else if (Math.abs(stick.roll) > 0.2 && state.speed > 3) {
    state.heading = wrapAngle(state.heading + stick.roll * dt * 0.35 * Math.min(1, state.speed / 20));
  }

  // Vertical: climb from pitch and speed, sink when slow or stalled.
  const sink = state.stalled ? 6 + (FLIGHT.stallSpeed - state.speed) * 0.55
    : Math.max(0, (30 - state.speed)) * 0.06;
  state.vy = Math.sin(pitchUse) * state.speed * 0.92 - sink;
  if (!state.airborne) state.vy = Math.max(0, state.vy);

  // Wind pushes the airframe sideways; gusts breathe with time.
  const gust = Math.sin(state.time * 0.7) * mission.gust + Math.sin(state.time * 2.3) * mission.gust * 0.4;
  const windX = mission.wind.x + gust, windZ = mission.wind.z + gust * 0.6;

  const fx = Math.sin(state.heading), fz = -Math.cos(state.heading);
  state.x += (fx * state.speed + windX) * dt;
  state.z += (fz * state.speed + windZ) * dt;
  state.alt += state.vy * dt;

  checkRingPass(state, mission);
  checkDropZone(state, mission);
  checkGroundContact(state, dt);
}

// A ring counts when the aircraft crosses its plane inside the hoop; crossing
// just outside the rim scrapes paint (and hull) instead.
export function checkRingPass(state, mission) {
  const ring = mission.rings[state.ringIndex];
  if (!ring || !state.airborne) { state.prevRingSide = null; return; }
  const nx = Math.sin(ring.face), nz = -Math.cos(ring.face);
  const side = (state.x - ring.x) * nx + (state.z - ring.z) * nz;
  if (state.prevRingSide !== null && state.prevRingSide < 0 && side >= 0) {
    const px = state.x - ring.x, pz = state.z - ring.z;
    const lateral = px * Math.cos(ring.face) + pz * Math.sin(ring.face);
    const dist = Math.hypot(lateral, state.alt - ring.alt);
    if (dist <= FLIGHT.ringRadius) {
      const centreBonus = dist < FLIGHT.ringRadius * 0.4 ? SCORE.ringCentre : 0;
      state.score += SCORE.ring + centreBonus;
      state.ringsHit++;
      state.ringIndex++;
      state.lastRingFlash = state.time;
      state.lastRingCentre = centreBonus > 0;
    } else if (dist <= FLIGHT.ringRadius + 14) {
      state.score += SCORE.ringClipPenalty;
      state.hull = Math.max(0, state.hull - 9);
      state.ringsClipped++;
      state.ringIndex++;
      state.lastClipFlash = state.time;
    }
  }
  state.prevRingSide = side;
}

// The delivery drop: a low, slow-ish pass over the lighthouse circle.
export function checkDropZone(state, mission) {
  if (!mission.drop || state.dropDone || state.ringIndex < mission.rings.length) return;
  const d = Math.hypot(state.x - DROP_ZONE.x, state.z - DROP_ZONE.z);
  if (d < DROP_ZONE.r && state.alt < DROP_ZONE.ceiling + 40 && state.airborne) {
    state.dropDone = true;
    state.score += SCORE.drop;
    state.lastRingFlash = state.time;
  }
}

// Ground contact is read, not guessed: runway + gentle descent + wings level
// is a landing; anything else names its own accident.
export function checkGroundContact(state, dt) {
  const ground = terrainHeight(state.x, state.z);
  const clearance = state.alt - ground;
  if (!state.airborne) {
    if (state.speed >= FLIGHT.rotateSpeed && state.pitch > 0.06) {
      state.airborne = true;
      state.alt = ground + 2.5;
    } else {
      state.alt = ground + 2;
      if (state.speed > 40 && !onRunway(state.x, state.z, 30)) {
        state.outcome = { kind: "crashed", reason: "Ran off the strip at speed and nosed into the rough." };
      }
    }
    return;
  }
  if (clearance > 2.2) return;

  const overStrip = onRunway(state.x, state.z, 6);
  const descent = -state.vy;
  const bankDeg = Math.abs(state.bank) * 57.3;
  if (ground < 0.5 && !overStrip) {
    state.outcome = { kind: "ditched", reason: "Ditched in the lagoon — the Kestrel floats, briefly." };
    return;
  }
  if (!overStrip) {
    const slope = groundSlope(state.x, state.z);
    state.outcome = { kind: "crashed", reason: slope > 0.5
      ? "Flew into a hillside — terrain rises faster than the Kestrel climbs."
      : "Touched down off-strip and ground-looped in the fields." };
    return;
  }
  if (bankDeg > 18) {
    state.outcome = { kind: "crashed", reason: `Wing dropped ${Math.round(bankDeg)}° at touchdown and dug in.` };
    return;
  }
  if (descent > 7.5) {
    state.outcome = { kind: "crashed", reason: `Hard impact — descent ${descent.toFixed(1)} m/s at the flare.` };
    return;
  }
  if (state.speed > 58) {
    state.outcome = { kind: "crashed", reason: "Touched down far too fast and ran out of strip." };
    return;
  }
  // A landing. Gear-up scrapes; a firm arrival costs hull but still counts.
  const smooth = descent <= 2.2 && state.gear;
  if (!state.gear) {
    state.hull = Math.max(0, state.hull - 22);
    state.score += 60;
  } else if (smooth) state.score += SCORE.landingSmooth;
  else { state.score += SCORE.landingFirm; state.hull = Math.max(0, state.hull - 6); }
  state.outcome = { kind: "landed", smooth, reason: state.gear
    ? (smooth ? "Greased it on — barely a chirp from the tyres." : "Firm arrival, but the Kestrel rolls out straight.")
    : "Belly landing — sparks, noise, and a long walk to the hangar." };
}

// Final debrief numbers once the sortie ends on the strip.
export function finalScore(state, mission) {
  if (!state.outcome || state.outcome.kind !== "landed") return state.score;
  const fuelBonus = Math.round(state.fuel) * SCORE.fuelPerPoint;
  const hullBonus = Math.round(state.hull) * SCORE.hullPerPoint;
  const timeBonus = Math.max(0, Math.round(mission.timeBonusAt - state.time)) * SCORE.timePerSecond;
  return state.score + fuelBonus + hullBonus + timeBonus;
}

export function scoreGrade(total, mission) {
  const maxRings = mission.rings.length * (SCORE.ring + SCORE.ringCentre);
  const ratio = total / Math.max(1, maxRings + SCORE.landingSmooth + 800);
  if (ratio >= 0.85) return "S";
  if (ratio >= 0.65) return "A";
  if (ratio >= 0.45) return "B";
  if (ratio >= 0.25) return "C";
  return "D";
}

export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// Heading in degrees 0..359 for the HUD, 0 = north.
export function headingDegrees(state) {
  return ((state.heading * 57.2958) % 360 + 360) % 360;
}
