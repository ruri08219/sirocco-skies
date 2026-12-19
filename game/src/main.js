// Sirocco Skies — main loop, screens and sortie flow.
// One job: run the game: title and mission pick, the flight itself,
// pause and help, and the debrief or accident report at the end.

import { VIEW, MISSIONS, COLOURS } from "./config.js";
import { scatterProps, cloudField } from "./terrain.js";
import { newFlightState, stepFlight, finalScore, scoreGrade } from "./flight.js";
import { makeCamera, drawSky, drawCloudField, drawWater, drawDistantIsles, drawTerrainMesh, drawRunway, drawRings, drawProps, drawAircraftShadow } from "./render.js";
import { drawChaseAircraft, drawCockpitFrame, stepExhaust } from "./aircraft.js";
import { drawHudTop, drawInstrumentPanel, drawMinimap, drawBanners, roundRect } from "./hud.js";
import { makeInput, readStick, readThrottle, takePress, endFrameInput } from "./input.js";
import { makeAudio } from "./audio.js";
import { shotState, swayShotState } from "./shots.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
canvas.width = VIEW.width;
canvas.height = VIEW.height;

const props = scatterProps();
const clouds = cloudField();
const input = makeInput(canvas);
const audio = makeAudio();

const params = new URLSearchParams(location.search);
const shot = shotState(params.get("shot") || "");

const game = {
  screen: shot ? "shot" : "title", // title | briefing | flying | paused | help | debrief | crashed
  missionIndex: shot ? MISSIONS.indexOf(shot.mission) : 0,
  mission: shot ? shot.mission : MISSIONS[0],
  state: shot ? shot.state : newFlightState(MISSIONS[0]),
  camera: shot ? shot.camera : "chase",
  lag: { x: 0, y: 0, z: 0 },
  particles: [],
  elapsed: 0,
  stallBeepAt: 0,
  prevRings: 0, prevClips: 0, prevDrop: false,
  titleOrbit: 0,
};

function startSortie(index) {
  game.missionIndex = index;
  game.mission = MISSIONS[index];
  game.state = newFlightState(game.mission);
  game.camera = "chase";
  game.particles = [];
  game.prevRings = 0; game.prevClips = 0; game.prevDrop = false;
  game.screen = "briefing";
  audio.unlock(); audio.click();
}

function launch() {
  game.screen = "flying";
  audio.unlock(); audio.click();
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, frame.last ? (now - frame.last) / 1000 : 0.016);
  frame.last = now;
  game.elapsed += dt;

  handleCommands();

  if (game.screen === "flying") {
    const stick = readStick(input);
    const thr = readThrottle(input);
    const before = game.state;
    stepFlight(before, stick, thr, game.mission, dt);
    game.particles = stepExhaust(game.particles, before, dt);
    soundEvents(before);
    if (before.outcome) {
      game.screen = before.outcome.kind === "landed" ? "debrief" : "crashed";
      if (before.outcome.kind === "landed") { audio.touchdown(before.outcome.smooth); audio.fanfare(); }
      else audio.crash();
    }
  } else if (game.screen === "shot") {
    swayShotState(game.state, game.elapsed);
    game.particles = stepExhaust(game.particles, game.state, dt);
  } else if (game.screen === "title") {
    game.titleOrbit += dt * 0.12;
    game.state.heading = Math.sin(game.titleOrbit) * 0.4;
  }

  render();
  endFrameInput(input);
}

// One-shot commands per screen: mission pick, launch, pause, camera, retry.
function handleCommands() {
  if (takePress(input, "m")) audio.toggleMute();
  if (game.screen === "title") {
    if (takePress(input, "1")) startSortie(0);
    else if (takePress(input, "2")) startSortie(1);
    else if (takePress(input, "3")) startSortie(2);
    else if (takePress(input, "enter") || takePress(input, " ")) startSortie(game.missionIndex);
    else if (takePress(input, "click")) {
      const pick = titlePick(input.mouse.y);
      if (pick >= 0) startSortie(pick);
    }
    if (takePress(input, "arrowup") || takePress(input, "w")) game.missionIndex = (game.missionIndex + 2) % 3;
    if (takePress(input, "arrowdown") || takePress(input, "s")) game.missionIndex = (game.missionIndex + 1) % 3;
  } else if (game.screen === "briefing") {
    if (takePress(input, "enter") || takePress(input, " ") || takePress(input, "click")) launch();
    if (takePress(input, "escape")) game.screen = "title";
  } else if (game.screen === "flying") {
    if (takePress(input, "p") || takePress(input, "escape")) game.screen = "paused";
    if (takePress(input, "c")) { game.camera = game.camera === "chase" ? "cockpit" : "chase"; audio.click(); }
    if (takePress(input, "h")) game.screen = "help";
    if (takePress(input, "r")) startSortie(game.missionIndex);
  } else if (game.screen === "paused" || game.screen === "help") {
    if (takePress(input, "p") || takePress(input, "escape") || takePress(input, "enter") || takePress(input, "h")) game.screen = "flying";
    if (takePress(input, "r")) startSortie(game.missionIndex);
    if (takePress(input, "q")) game.screen = "title";
  } else if (game.screen === "debrief" || game.screen === "crashed") {
    if (takePress(input, "r") || takePress(input, "enter")) startSortie(game.missionIndex);
    if (takePress(input, "escape") || takePress(input, "q")) game.screen = "title";
    if (takePress(input, "n") && game.missionIndex < 2) startSortie(game.missionIndex + 1);
  }
}

function titlePick(mouseY) {
  for (let i = 0; i < 3; i++) {
    const y = 0.52 + i * 0.105;
    if (mouseY > y && mouseY < y + 0.09) return i;
  }
  return -1;
}

// Sound cues tied to flight events: rings, clips, the drop, stall warnings.
function soundEvents(state) {
  audio.update(state, game.screen === "flying");
  if (state.ringsHit > game.prevRings) { audio.ring(state.lastRingCentre); game.prevRings = state.ringsHit; }
  if (state.ringsClipped > game.prevClips) { audio.clip(); game.prevClips = state.ringsClipped; }
  if (state.dropDone && !game.prevDrop) { audio.drop(); game.prevDrop = true; }
  if (state.stalled && game.elapsed - game.stallBeepAt > 0.9) { audio.stallWarn(); game.stallBeepAt = game.elapsed; }
}

// Draw the world, then the machine, then the instruments, then the screen.
function render() {
  const state = game.state;
  const mission = game.mission;
  const dusk = mission.sky === "dusk";
  const cam = makeCamera(state, game.camera, game.lag);
  // Chase lag: the camera trails a breath behind manoeuvres.
  game.lag.x += (Math.sin(state.heading) * state.bank * 4 - game.lag.x) * 0.06;
  game.lag.y += (state.pitch * -6 - game.lag.y) * 0.06;

  drawSky(ctx, cam, mission.sky, game.elapsed);
  drawWater(ctx, cam, mission.sky, game.elapsed);
  drawDistantIsles(ctx, cam, mission.sky);
  drawTerrainMesh(ctx, cam, mission.sky);
  drawRunway(ctx, cam, game.elapsed, dusk);
  drawProps(ctx, cam, props, game.elapsed, dusk);
  drawRings(ctx, cam, state, mission, game.elapsed);
  drawAircraftShadow(ctx, cam, state);
  drawCloudField(ctx, cam, mission.sky, clouds, game.elapsed);

  if (game.camera === "cockpit" && game.screen !== "title") drawCockpitFrame(ctx, state, game.elapsed);
  else drawChaseAircraft(ctx, state, game.elapsed, game.particles);

  if (game.screen !== "title") {
    drawHudTop(ctx, state, mission);
    drawMinimap(ctx, state, mission);
    drawInstrumentPanel(ctx, state, game.camera, game.elapsed);
    drawBanners(ctx, state, game.elapsed);
    drawControlsHint();
  }

  if (game.screen === "title") drawTitleScreen();
  else if (game.screen === "briefing") drawBriefingScreen();
  else if (game.screen === "paused") drawPausedScreen();
  else if (game.screen === "help") drawHelpScreen();
  else if (game.screen === "debrief") drawDebriefScreen();
  else if (game.screen === "crashed") drawCrashScreen();
}

function drawControlsHint() {
  ctx.fillStyle = "rgba(10,20,32,0.55)";
  roundRect(ctx, 14, VIEW.height - 196, 348, 30, 8); ctx.fill();
  ctx.fillStyle = "rgba(234,246,255,0.85)";
  ctx.font = "13px system-ui, sans-serif"; ctx.textAlign = "left";
  ctx.fillText("WASD / mouse steer · R/F throttle · G gear · C camera · P pause", 24, VIEW.height - 176);
}

function panel(x, y, w, h) {
  ctx.fillStyle = "rgba(12,22,34,0.88)";
  roundRect(ctx, x, y, w, h, 16); ctx.fill();
  ctx.strokeStyle = "rgba(255,176,32,0.55)"; ctx.lineWidth = 2; ctx.stroke();
}

function drawTitleScreen() {
  panel(240, 86, 800, 520);
  ctx.textAlign = "center";
  ctx.fillStyle = COLOURS.hudAmber;
  ctx.font = "bold 58px system-ui, sans-serif";
  ctx.fillText("SIROCCO SKIES", VIEW.width / 2, 168);
  ctx.fillStyle = COLOURS.hudText;
  ctx.font = "20px system-ui, sans-serif";
  ctx.fillText("Fly the Kestrel over the Coral Isles — rings, a volcano, a dusk delivery.", VIEW.width / 2, 202);
  ctx.font = "16px system-ui, sans-serif";
  ctx.fillStyle = "rgba(234,246,255,0.75)";
  ctx.fillText("Throttle and turn discipline earn the score. Fuel and hull turn every sortie into decisions.", VIEW.width / 2, 228);

  MISSIONS.forEach((m, i) => {
    const y = 374 + i * 76;
    const selected = i === game.missionIndex;
    ctx.fillStyle = selected ? "rgba(255,176,32,0.22)" : "rgba(255,255,255,0.05)";
    roundRect(ctx, 330, y - 30, 620, 64, 10); ctx.fill();
    if (selected) { ctx.strokeStyle = COLOURS.hudAmber; ctx.lineWidth = 2; ctx.stroke(); }
    ctx.textAlign = "left";
    ctx.fillStyle = selected ? COLOURS.hudAmber : COLOURS.hudText;
    ctx.font = "bold 22px system-ui, sans-serif";
    ctx.fillText(`${i + 1}. ${m.name}`, 356, y - 2);
    ctx.font = "14px system-ui, sans-serif";
    ctx.fillStyle = "rgba(234,246,255,0.72)";
    ctx.fillText(`${m.rings.length} rings${m.drop ? " + drop zone" : ""} · fuel ${m.fuel}% · wind ${Math.hypot(m.wind.x, m.wind.z).toFixed(1)} m/s`, 356, y + 20);
  });

  ctx.textAlign = "center";
  ctx.fillStyle = COLOURS.hudGreen;
  ctx.font = "bold 19px system-ui, sans-serif";
  ctx.fillText("Press 1–3 or click a mission · Enter to fly the highlighted one", VIEW.width / 2, 580);
}

function drawBriefingScreen() {
  const m = game.mission;
  panel(300, 150, 680, 420);
  ctx.textAlign = "center";
  ctx.fillStyle = COLOURS.hudAmber; ctx.font = "bold 36px system-ui, sans-serif";
  ctx.fillText(m.name, VIEW.width / 2, 216);
  ctx.fillStyle = COLOURS.hudText; ctx.font = "18px system-ui, sans-serif";
  wrapText(m.brief, VIEW.width / 2, 256, 560, 26);
  ctx.textAlign = "left"; ctx.font = "17px system-ui, sans-serif";
  const lines = [
    "Take off: R or Shift for throttle, then W / ↑ to climb past 55 kt.",
    "Steer: WASD / arrows, or move the mouse. Wheel trims throttle.",
    "Rings score 500, dead-centre 750. Clipping the rim costs hull.",
    "Land: gear down (G), under 110 kt, gentle descent, wings level.",
    "Watch the stall: slow + nose-up drops a wing. Dive to recover.",
    "C swaps chase/cockpit · P pauses · M mutes · R restarts.",
  ];
  lines.forEach((line, i) => ctx.fillText(line, 356, 348 + i * 30));
  ctx.textAlign = "center";
  ctx.fillStyle = COLOURS.hudGreen; ctx.font = "bold 21px system-ui, sans-serif";
  ctx.fillText("Enter / click — engine start", VIEW.width / 2, 548);
}

function drawPausedScreen() {
  panel(440, 250, 400, 210);
  ctx.textAlign = "center";
  ctx.fillStyle = COLOURS.hudAmber; ctx.font = "bold 38px system-ui, sans-serif";
  ctx.fillText("PAUSED", VIEW.width / 2, 322);
  ctx.fillStyle = COLOURS.hudText; ctx.font = "18px system-ui, sans-serif";
  ctx.fillText("P / Enter — resume · R — restart sortie", VIEW.width / 2, 366);
  ctx.fillText("Q — back to mission select", VIEW.width / 2, 396);
}

function drawHelpScreen() {
  panel(300, 130, 680, 460);
  ctx.textAlign = "center";
  ctx.fillStyle = COLOURS.hudAmber; ctx.font = "bold 34px system-ui, sans-serif";
  ctx.fillText("FLYING THE KESTREL", VIEW.width / 2, 196);
  ctx.textAlign = "left"; ctx.fillStyle = COLOURS.hudText; ctx.font = "17px system-ui, sans-serif";
  const lines = [
    "Pitch — W / ↑ climbs, S / ↓ descends (arcade stick, mouse the same).",
    "Roll — ←→ / A D banks; the turn follows the bank, tighter when slow.",
    "Throttle — R/Shift up, F/Ctrl down, mouse wheel trims.",
    "Gear — G. Three green lamps mean down; belly landings scrape hull.",
    "Camera — C. Cockpit for landings, chase for rings.",
    "Stall — below 45 kt the nose drops and the STALL lamp lights.",
    "Fuel — full throttle drinks. An empty tank glides, briefly.",
    "Rings — amber is next; the arrow and minimap keep you honest.",
    "Landing — on the strip, slow, flat, gentle. The RAD ALT calls height.",
  ];
  lines.forEach((line, i) => ctx.fillText(line, 348, 248 + i * 34));
  ctx.textAlign = "center"; ctx.fillStyle = COLOURS.hudGreen; ctx.font = "bold 19px system-ui, sans-serif";
  ctx.fillText("H / Enter — back to the sky", VIEW.width / 2, 566);
}

function drawDebriefScreen() {
  const state = game.state, m = game.mission;
  const total = finalScore(state, m);
  panel(330, 120, 620, 480);
  ctx.textAlign = "center";
  ctx.fillStyle = COLOURS.ringDone; ctx.font = "bold 40px system-ui, sans-serif";
  ctx.fillText("SORTIE COMPLETE", VIEW.width / 2, 190);
  ctx.fillStyle = COLOURS.hudText; ctx.font = "18px system-ui, sans-serif";
  wrapText(state.outcome.reason, VIEW.width / 2, 228, 520, 25);
  ctx.textAlign = "left"; ctx.font = "19px system-ui, sans-serif";
  const rows = [
    ["Rings threaded", `${state.ringsHit}/${m.rings.length}`],
    ["Rim clips", String(state.ringsClipped)],
    ...(m.drop ? [["Delivery drop", state.dropDone ? "made" : "missed"]] : []),
    ["Flight time", `${Math.floor(state.time / 60)}:${String(Math.floor(state.time % 60)).padStart(2, "0")}`],
    ["Fuel remaining", `${Math.round(state.fuel)}%`],
    ["Hull", `${Math.round(state.hull)}%`],
    ["Landing", state.outcome.smooth ? "greased" : "firm"],
  ];
  rows.forEach(([k, v], i) => {
    ctx.fillStyle = "rgba(234,246,255,0.75)"; ctx.fillText(k, 420, 308 + i * 32);
    ctx.fillStyle = COLOURS.hudText; ctx.textAlign = "right"; ctx.fillText(v, 860, 308 + i * 32); ctx.textAlign = "left";
  });
  ctx.textAlign = "center";
  ctx.fillStyle = COLOURS.hudAmber; ctx.font = "bold 34px system-ui, sans-serif";
  ctx.fillText(`SCORE ${total.toLocaleString("en-US")} · GRADE ${scoreGrade(total, m)}`, VIEW.width / 2, 548);
  ctx.fillStyle = COLOURS.hudGreen; ctx.font = "bold 18px system-ui, sans-serif";
  ctx.fillText(game.missionIndex < 2 ? "R — fly again · N — next mission · Q — mission select" : "R — fly again · Q — mission select", VIEW.width / 2, 580);
}

function drawCrashScreen() {
  const state = game.state;
  ctx.fillStyle = "rgba(60,10,8,0.35)";
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(330, 170, 620, 380);
  ctx.textAlign = "center";
  ctx.fillStyle = COLOURS.hudRed; ctx.font = "bold 40px system-ui, sans-serif";
  ctx.fillText(state.outcome.kind === "ditched" ? "DITCHED" : "KESTREL DOWN", VIEW.width / 2, 246);
  ctx.fillStyle = COLOURS.hudText; ctx.font = "19px system-ui, sans-serif";
  wrapText(state.outcome.reason, VIEW.width / 2, 290, 520, 27);
  ctx.font = "18px system-ui, sans-serif";
  ctx.fillText(`Rings ${state.ringsHit}/${game.mission.rings.length} · score ${state.score.toLocaleString("en-US")} · ${Math.round(state.time)} s airborne`, VIEW.width / 2, 380);
  ctx.fillStyle = "rgba(234,246,255,0.75)"; ctx.font = "16px system-ui, sans-serif";
  wrapText("The accident board blames the last decision, not the weather. Walk it off and fly it cleaner.", VIEW.width / 2, 420, 500, 24);
  ctx.fillStyle = COLOURS.hudGreen; ctx.font = "bold 20px system-ui, sans-serif";
  ctx.fillText("R / Enter — new Kestrel, same sky", VIEW.width / 2, 520);
}

function wrapText(text, cx, y, maxWidth, lineHeight) {
  const words = text.split(" ");
  let line = "", yy = y;
  for (const word of words) {
    const test = line ? line + " " + word : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, cx, yy); line = word; yy += lineHeight;
    } else line = test;
  }
  if (line) ctx.fillText(line, cx, yy);
  return yy;
}

requestAnimationFrame(frame);
