// HUD and instruments: the lit panel the pilot actually flies by.
// One job: altitude, speed and heading at a glance, round gauges that move,
// warning lamps, the objective ribbon and the minimap.

import { VIEW, FLIGHT, COLOURS, DROP_ZONE } from "./config.js";
import { headingDegrees, wrapAngle } from "./flight.js";
import { terrainHeight } from "./terrain.js";

const W = VIEW.width, H = VIEW.height;

// Top strip: ALT / SPD / HDG tapes, compass ribbon, score and clock.
export function drawHudTop(ctx, state, mission) {
  ctx.fillStyle = "rgba(10,20,32,0.62)";
  roundRect(ctx, 14, 12, 472, 64, 10); ctx.fill();
  ctx.strokeStyle = "rgba(140,190,225,0.35)"; ctx.lineWidth = 1; ctx.stroke();

  const altFt = Math.round(state.alt * 3.281);
  const spdKt = Math.round(state.speed * 1.944);
  const hdg = Math.round(headingDegrees(state));
  hudReadout(ctx, 30, 30, "ALT", `${altFt.toLocaleString("en-US")} ft`, state.alt < 60 && state.airborne);
  hudReadout(ctx, 172, 30, "SPD", `${spdKt} kt`, state.stalled);
  hudReadout(ctx, 288, 30, "HDG", `${String(hdg).padStart(3, "0")}°`, false);
  hudReadout(ctx, 392, 30, "VSI", `${state.vy >= 0 ? "+" : ""}${Math.round(state.vy * 197)}`, false);

  drawCompassTape(ctx, state);
  drawObjectiveRibbon(ctx, state, mission);
  drawScoreBlock(ctx, state);
}

function hudReadout(ctx, x, y, label, value, warn) {
  ctx.textAlign = "left";
  ctx.fillStyle = warn ? COLOURS.hudRed : COLOURS.hudGreen;
  ctx.font = "bold 12px system-ui, sans-serif";
  ctx.fillText(label, x, y);
  ctx.fillStyle = warn ? "#ffd2cc" : COLOURS.hudText;
  ctx.font = "bold 27px system-ui, sans-serif";
  ctx.fillText(value, x, y + 30);
}

// Scrolling compass ribbon centred on the current heading.
export function drawCompassTape(ctx, state) {
  const cx = 726, y = 22, half = 168;
  ctx.fillStyle = "rgba(10,20,32,0.82)";
  roundRect(ctx, cx - half, y - 6, half * 2, 34, 8); ctx.fill();
  const hdg = headingDegrees(state);
  ctx.font = "bold 13px system-ui, sans-serif"; ctx.textAlign = "center";
  for (let d = -50; d <= 50; d += 10) {
    const deg = ((Math.round(hdg / 10) * 10 + d) % 360 + 360) % 360;
    const diff = deg - hdg > 180 ? deg - hdg - 360 : deg - hdg < -180 ? deg - hdg + 360 : deg - hdg;
    const x = cx + diff * 3.2;
    if (Math.abs(x - cx) > half - 10) continue;
    const card = deg === 0 ? "N" : deg === 90 ? "E" : deg === 180 ? "S" : deg === 270 ? "W" : null;
    ctx.fillStyle = card ? COLOURS.hudAmber : "rgba(234,246,255,0.75)";
    ctx.fillText(card || String(deg / 10), x, y + 12);
    ctx.fillRect(x - 0.7, y + 17, 1.4, card ? 7 : 4);
  }
  ctx.fillStyle = COLOURS.hudAmber;
  ctx.beginPath(); ctx.moveTo(cx - 6, y - 6); ctx.lineTo(cx + 6, y - 6); ctx.lineTo(cx, y + 2); ctx.closePath(); ctx.fill();
}

// Objective ribbon: next ring (or drop zone, or home strip) with range and a
// steering arrow, plus the ring progress pips.
export function drawObjectiveRibbon(ctx, state, mission) {
  const target = currentTarget(state, mission);
  ctx.fillStyle = "rgba(10,20,32,0.62)";
  roundRect(ctx, W / 2 - 230, 64, 460, 44, 10); ctx.fill();
  ctx.strokeStyle = "rgba(255,176,32,0.4)"; ctx.stroke();
  ctx.textAlign = "center";
  ctx.fillStyle = COLOURS.hudText;
  ctx.font = "bold 19px system-ui, sans-serif";
  const km = (target.dist / 1000).toFixed(1);
  ctx.fillText(`${target.label} · ${km} km`, W / 2 - 26, 93);
  // Steering arrow: bearing error as a rotated chevron.
  const err = wrapAngle(target.bearing - state.heading);
  ctx.save();
  ctx.translate(W / 2 + 168, 86); ctx.rotate(err);
  ctx.fillStyle = Math.abs(err) < 0.12 ? COLOURS.hudGreen : COLOURS.hudAmber;
  ctx.beginPath(); ctx.moveTo(0, -13); ctx.lineTo(9, 8); ctx.lineTo(0, 3); ctx.lineTo(-9, 8); ctx.closePath(); ctx.fill();
  ctx.restore();
  // Ring pips.
  const total = mission.rings.length + (mission.drop ? 1 : 0);
  const done = state.ringIndex + (state.dropDone ? 1 : 0);
  for (let i = 0; i < total; i++) {
    ctx.fillStyle = i < done ? COLOURS.ringDone : i === done ? COLOURS.ringNext : "rgba(234,246,255,0.3)";
    ctx.beginPath(); ctx.arc(W / 2 - (total - 1) * 11 + i * 22, 120, 5.4, 0, Math.PI * 2); ctx.fill();
  }
}

export function currentTarget(state, mission) {
  const ring = mission.rings[state.ringIndex];
  if (ring) {
    return {
      label: `RING ${state.ringIndex + 1}/${mission.rings.length}`,
      dist: Math.hypot(ring.x - state.x, ring.z - state.z, ring.alt - state.alt),
      bearing: Math.atan2(ring.x - state.x, -(ring.z - state.z)),
      x: ring.x, z: ring.z, alt: ring.alt,
    };
  }
  if (mission.drop && !state.dropDone) {
    return {
      label: "DROP ZONE — LOW PASS",
      dist: Math.hypot(DROP_ZONE.x - state.x, DROP_ZONE.z - state.z),
      bearing: Math.atan2(DROP_ZONE.x - state.x, -(DROP_ZONE.z - state.z)),
      x: DROP_ZONE.x, z: DROP_ZONE.z, alt: 60,
    };
  }
  const run = FLIGHT.runway;
  return {
    label: state.airborne ? "LAND ON HOME CAY STRIP" : "TAKE OFF — THROTTLE UP",
    dist: Math.hypot(run.x - state.x, run.z - state.z),
    bearing: Math.atan2(run.x - state.x, -(run.z - state.z)),
    x: run.x, z: run.z, alt: run.height,
  };
}

function drawScoreBlock(ctx, state) {
  ctx.fillStyle = "rgba(10,20,32,0.62)";
  roundRect(ctx, W - 264, 12, 250, 64, 10); ctx.fill();
  ctx.strokeStyle = "rgba(140,190,225,0.35)"; ctx.stroke();
  ctx.textAlign = "right";
  ctx.fillStyle = COLOURS.hudGreen; ctx.font = "bold 12px system-ui, sans-serif";
  ctx.fillText("SCORE", W - 30, 30);
  ctx.fillStyle = COLOURS.hudText; ctx.font = "bold 27px system-ui, sans-serif";
  ctx.fillText(state.score.toLocaleString("en-US"), W - 30, 60);
  ctx.textAlign = "left";
  ctx.fillStyle = COLOURS.hudGreen; ctx.font = "bold 12px system-ui, sans-serif";
  ctx.fillText("TIME", W - 250, 30);
  ctx.fillStyle = COLOURS.hudText; ctx.font = "bold 27px system-ui, sans-serif";
  const mm = Math.floor(state.time / 60), ss = Math.floor(state.time % 60);
  ctx.fillText(`${mm}:${String(ss).padStart(2, "0")}`, W - 250, 60);
}

// The instrument panel: a lit dashboard across the bottom of the frame.
// Airspeed, attitude, altimeter, compass card, VSI, fuel, throttle lever
// and warning lamps — every needle driven by the live flight state.
export function drawInstrumentPanel(ctx, state, mode, time) {
  const panelH = mode === "cockpit" ? 168 : 128;
  const y0 = H - panelH;
  const grad = ctx.createLinearGradient(0, y0, 0, H);
  grad.addColorStop(0, "#232f3e"); grad.addColorStop(0.12, "#1b2430"); grad.addColorStop(1, "#121a24");
  ctx.fillStyle = grad;
  ctx.fillRect(0, y0, W, panelH);
  ctx.fillStyle = "#39465a"; ctx.fillRect(0, y0, W, 3);
  // Warm backlight wash so the panel reads as lit, not printed.
  const glow = ctx.createRadialGradient(W / 2, y0 + panelH * 0.4, 60, W / 2, y0 + panelH * 0.4, 620);
  glow.addColorStop(0, "rgba(255,205,120,0.13)"); glow.addColorStop(1, "rgba(255,205,120,0)");
  ctx.fillStyle = glow; ctx.fillRect(0, y0, W, panelH);

  const cy = y0 + panelH * 0.58;
  const r = panelH * 0.31;
  drawAirspeedGauge(ctx, 140, cy, r, state);
  drawAttitudeGauge(ctx, 320, cy, r, state);
  drawAltimeterGauge(ctx, 500, cy, r, state);
  drawCompassCard(ctx, 680, cy, r, state);
  drawVsiGauge(ctx, 845, cy, r * 0.84, state);
  drawFuelGauge(ctx, 975, cy, r * 0.84, state);
  drawThrottleQuadrant(ctx, 1196, y0, panelH, state);
  drawWarningLamps(ctx, state, y0, time);
  drawAltitudeTape(ctx, state);
}

function gaugeBase(ctx, x, y, r, label) {
  const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.2, x, y, r);
  g.addColorStop(0, "#1c2836"); g.addColorStop(1, "#0c1219");
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#54657c"; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.strokeStyle = "rgba(255,217,138,0.5)"; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(x, y, r - 3, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = COLOURS.gaugeLit;
  ctx.font = `bold ${Math.max(8, r * 0.19)}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.fillText(label, x, y - r * 0.3);
}

function needle(ctx, x, y, r, angle, colour = "#ffd98a") {
  ctx.strokeStyle = colour; ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x - Math.sin(angle) * r * 0.18, y + Math.cos(angle) * r * 0.18);
  ctx.lineTo(x + Math.sin(angle) * r * 0.8, y - Math.cos(angle) * r * 0.8);
  ctx.stroke();
  ctx.fillStyle = "#e8eef4";
  ctx.beginPath(); ctx.arc(x, y, 3.6, 0, Math.PI * 2); ctx.fill();
}

export function drawAirspeedGauge(ctx, x, y, r, state) {
  gaugeBase(ctx, x, y, r, "KNOTS");
  const kt = state.speed * 1.944;
  ctx.font = `bold ${r * 0.22}px system-ui, sans-serif`; ctx.textAlign = "center";
  for (let v = 0; v <= 180; v += 40) {
    const a = (-225 + v * 1.5) * Math.PI / 180;
    ctx.fillStyle = v < 46 ? COLOURS.hudRed : COLOURS.hudText;
    ctx.fillText(String(v), x + Math.sin(a) * r * 0.68, y - Math.cos(a) * r * 0.68 + 4);
    ctx.fillRect(x + Math.sin(a) * r * 0.86 - 1, y - Math.cos(a) * r * 0.86 - 1, 2, 5);
  }
  needle(ctx, x, y, r, (-225 + Math.min(180, kt) * 1.5) * Math.PI / 180);
}

export function drawAttitudeGauge(ctx, x, y, r, state) {
  gaugeBase(ctx, x, y, r, "ATTITUDE");
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r - 4, 0, Math.PI * 2); ctx.clip();
  ctx.translate(x, y); ctx.rotate(-state.bank);
  const pitchPx = state.pitch * r * 1.5;
  ctx.fillStyle = "#3d7ea6"; ctx.fillRect(-r, -r + pitchPx, r * 2, r - pitchPx);
  ctx.fillStyle = "#7a5a38"; ctx.fillRect(-r, pitchPx, r * 2, r);
  ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-r, pitchPx); ctx.lineTo(r, pitchPx); ctx.stroke();
  ctx.restore();
  // Fixed aircraft symbol over the moving horizon.
  ctx.strokeStyle = "#ffd98a"; ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x - r * 0.55, y); ctx.lineTo(x - r * 0.16, y); ctx.lineTo(x - r * 0.16, y + r * 0.12);
  ctx.moveTo(x + r * 0.55, y); ctx.lineTo(x + r * 0.16, y); ctx.lineTo(x + r * 0.16, y + r * 0.12);
  ctx.stroke();
  ctx.fillStyle = "#ffd98a";
  ctx.beginPath(); ctx.arc(x, y, 3.2, 0, Math.PI * 2); ctx.fill();
}

export function drawAltimeterGauge(ctx, x, y, r, state) {
  gaugeBase(ctx, x, y, r, "ALT ×100 FT");
  const ft = state.alt * 3.281;
  ctx.font = `bold ${r * 0.24}px system-ui, sans-serif`; ctx.textAlign = "center";
  ctx.fillStyle = COLOURS.hudText;
  for (let v = 0; v < 10; v++) {
    const a = v * Math.PI / 5;
    ctx.fillText(String(v), x + Math.sin(a) * r * 0.68, y - Math.cos(a) * r * 0.68 + 4);
  }
  needle(ctx, x, y, r, (ft % 1000) / 1000 * Math.PI * 2);
  ctx.fillStyle = "#0c1219";
  roundRect(ctx, x - r * 0.4, y + r * 0.18, r * 0.8, r * 0.3, 3); ctx.fill();
  ctx.fillStyle = COLOURS.hudGreen; ctx.font = `bold ${r * 0.26}px system-ui, sans-serif`;
  ctx.fillText(String(Math.round(ft)), x, y + r * 0.42);
}

export function drawCompassCard(ctx, x, y, r, state) {
  gaugeBase(ctx, x, y, r, "HDG");
  const hdg = headingDegrees(state);
  ctx.font = `bold ${r * 0.26}px system-ui, sans-serif`; ctx.textAlign = "center";
  for (let d = 0; d < 360; d += 30) {
    const a = (d - hdg) * Math.PI / 180;
    const label = d === 0 ? "N" : d === 90 ? "E" : d === 180 ? "S" : d === 270 ? "W" : String(d / 10);
    ctx.fillStyle = d === 0 ? COLOURS.hudAmber : COLOURS.hudText;
    ctx.fillText(label, x + Math.sin(a) * r * 0.66, y - Math.cos(a) * r * 0.66 + 4);
  }
  ctx.fillStyle = COLOURS.hudAmber;
  ctx.beginPath(); ctx.moveTo(x - 6, y - r + 2); ctx.lineTo(x + 6, y - r + 2); ctx.lineTo(x, y - r + 13); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#ffd98a";
  ctx.beginPath(); ctx.arc(x, y, 3.4, 0, Math.PI * 2); ctx.fill();
}

export function drawVsiGauge(ctx, x, y, r, state) {
  gaugeBase(ctx, x, y, r, "VSI");
  const fpm = Math.max(-2000, Math.min(2000, state.vy * 197));
  ctx.font = `bold ${r * 0.3}px system-ui, sans-serif`; ctx.textAlign = "center";
  ctx.fillStyle = COLOURS.hudText;
  ctx.fillText("+", x, y - r * 0.55);
  ctx.fillText("−", x, y + r * 0.78);
  needle(ctx, x, y, r, (-90 + fpm / 2000 * 130) * Math.PI / 180, "#7dffb0");
}

export function drawFuelGauge(ctx, x, y, r, state) {
  gaugeBase(ctx, x, y, r, "FUEL");
  ctx.strokeStyle = COLOURS.hudRed; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(x, y, r * 0.78, Math.PI * 0.75, Math.PI * 0.95); ctx.stroke();
  ctx.fillStyle = COLOURS.hudText; ctx.font = `bold ${r * 0.28}px system-ui, sans-serif`; ctx.textAlign = "center";
  ctx.fillText("E", x - r * 0.62, y + r * 0.5);
  ctx.fillText("F", x + r * 0.62, y + r * 0.5);
  needle(ctx, x, y, r, (-120 + Math.min(100, state.fuel) * 2.4) * Math.PI / 180, state.fuel < 20 ? "#ff5a4e" : "#ffd98a");
  ctx.fillStyle = state.fuel < 20 ? COLOURS.hudRed : COLOURS.hudGreen;
  ctx.font = `bold ${r * 0.3}px system-ui, sans-serif`;
  ctx.fillText(`${Math.round(state.fuel)}%`, x, y + r * 0.42);
}

export function drawThrottleQuadrant(ctx, x, y0, panelH, state) {
  ctx.fillStyle = "#0c1219";
  roundRect(ctx, x - 26, y0 + 16, 52, panelH - 32, 8); ctx.fill();
  ctx.strokeStyle = "#54657c"; ctx.lineWidth = 1.6; ctx.stroke();
  const top = y0 + 30, bot = y0 + panelH - 34;
  ctx.strokeStyle = "#39465a"; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, bot); ctx.stroke();
  const ly = bot - state.throttle * (bot - top);
  ctx.fillStyle = "#ffb020";
  roundRect(ctx, x - 17, ly - 7, 34, 14, 5); ctx.fill();
  ctx.fillStyle = COLOURS.gaugeLit; ctx.font = "bold 11px system-ui, sans-serif"; ctx.textAlign = "center";
  ctx.fillText("THR", x, y0 + panelH - 8);
  ctx.fillStyle = state.engineOut ? COLOURS.hudRed : COLOURS.hudText;
  ctx.font = "bold 15px system-ui, sans-serif";
  ctx.fillText(state.engineOut ? "OUT" : `${Math.round(state.throttle * 100)}%`, x, top - 6);
}

export function drawWarningLamps(ctx, state, y0, time) {
  const lamps = [
    { label: "STALL", on: state.stalled, colour: "#ff5a4e", blink: true },
    { label: "GEAR", on: state.gear, colour: "#52e07a", blink: false },
    { label: "FUEL", on: state.fuel < 20, colour: "#ffb020", blink: state.fuel < 10 },
    { label: "HULL", on: state.hull < 55, colour: "#ff5a4e", blink: false },
  ];
  lamps.forEach((lamp, i) => {
    const x = 34 + i * 78, y = y0 + 7;
    const lit = lamp.on && (!lamp.blink || Math.sin(time * 7) > -0.2);
    ctx.fillStyle = lit ? lamp.colour : "#26313f";
    roundRect(ctx, x, y, 68, 20, 5); ctx.fill();
    ctx.fillStyle = lit ? "#10161f" : "#5d7086";
    ctx.font = "bold 12px system-ui, sans-serif"; ctx.textAlign = "center";
    ctx.fillText(lamp.label, x + 34, y + 14);
  });
  // Hull bar beside the lamps, clear of the gauge tops.
  ctx.fillStyle = "#26313f"; roundRect(ctx, 360, y0 + 7, 170, 20, 5); ctx.fill();
  ctx.fillStyle = state.hull > 55 ? "#52e07a" : state.hull > 28 ? "#ffb020" : "#ff5a4e";
  roundRect(ctx, 362, y0 + 9, 166 * Math.max(0, state.hull) / 100, 16, 4); ctx.fill();
  ctx.fillStyle = "#10161f"; ctx.font = "bold 12px system-ui, sans-serif";
  ctx.fillText(`HULL ${Math.round(state.hull)}`, 445, y0 + 21);
}

// Radio-altitude callout when low: height above the ground itself, the
// number that matters on final approach.
export function drawAltitudeTape(ctx, state) {
  if (!state.airborne) return;
  const agl = Math.max(0, Math.round((state.alt - terrainHeight(state.x, state.z)) * 3.281));
  if (agl > 900) return;
  ctx.fillStyle = agl < 120 ? "rgba(255,90,78,0.85)" : "rgba(10,20,32,0.7)";
  roundRect(ctx, 14, 92, 184, 34, 8); ctx.fill();
  ctx.fillStyle = "#ffffff"; ctx.font = "bold 19px system-ui, sans-serif"; ctx.textAlign = "center";
  ctx.fillText(`RAD ALT ${agl} ft`, 106, 115);
}

// Circular minimap: islands, strip, rings, drop zone and the Kestrel.
export function drawMinimap(ctx, state, mission) {
  const cx = W - 118, cy = 196, r = 92, scale = r / 3800;
  ctx.fillStyle = "rgba(10,26,40,0.78)";
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "rgba(140,190,225,0.5)"; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r - 2, 0, Math.PI * 2); ctx.clip();
  const px = (x) => cx + (x - state.x) * scale;
  const pz = (z) => cy + (z - state.z) * scale;
  // Island blobs sampled from the height field.
  for (let gz = -3600; gz <= 3600; gz += 260) {
    for (let gx = -3600; gx <= 3600; gx += 260) {
      const wx = state.x + gx, wz = state.z + gz;
      const h = terrainHeight(wx, wz);
      if (h < 0) continue;
      ctx.fillStyle = h > 160 ? "#8a7a5e" : h > 40 ? "#4c8a44" : "#d8c488";
      ctx.beginPath(); ctx.arc(px(wx), pz(wz), 6.5, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Home strip.
  ctx.strokeStyle = "#f4f6f8"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(px(0), pz(FLIGHT.runway.z - 470)); ctx.lineTo(px(0), pz(FLIGHT.runway.z + 470)); ctx.stroke();
  // Rings.
  mission.rings.forEach((ring, i) => {
    ctx.fillStyle = i < state.ringIndex ? COLOURS.ringDone : i === state.ringIndex ? COLOURS.ringNext : COLOURS.ringFuture;
    ctx.beginPath(); ctx.arc(px(ring.x), pz(ring.z), i === state.ringIndex ? 5 : 3.6, 0, Math.PI * 2); ctx.fill();
  });
  if (mission.drop && !state.dropDone) {
    ctx.fillStyle = "#ff5ad2";
    ctx.beginPath(); ctx.arc(px(DROP_ZONE.x), pz(DROP_ZONE.z), 5, 0, Math.PI * 2); ctx.fill();
  }
  // Target bearing line.
  const target = currentTarget(state, mission);
  ctx.strokeStyle = "rgba(255,176,32,0.65)"; ctx.lineWidth = 1.6;
  ctx.setLineDash([5, 5]);
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(px(target.x), pz(target.z)); ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
  // Kestrel triangle, nose up the map by heading.
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(state.heading);
  ctx.fillStyle = "#ffffff";
  ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(6, 7); ctx.lineTo(0, 3); ctx.lineTo(-6, 7); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = COLOURS.hudAmber; ctx.font = "bold 13px system-ui, sans-serif"; ctx.textAlign = "center";
  ctx.fillText("N", cx, cy - r + 16);
}

// Transient banners: ring scored, clip scrape, stall and engine warnings.
export function drawBanners(ctx, state, time) {
  ctx.textAlign = "center";
  if (time - state.lastRingFlash < 1.5) {
    ctx.fillStyle = COLOURS.ringDone; ctx.font = "bold 40px system-ui, sans-serif";
    ctx.fillText(state.lastRingCentre ? "CENTRE RING +750" : "RING +500", W / 2, 190);
  } else if (time - state.lastClipFlash < 1.5) {
    ctx.fillStyle = COLOURS.hudRed; ctx.font = "bold 34px system-ui, sans-serif";
    ctx.fillText("RING CLIP — PAINT AND PRIDE LOST", W / 2, 190);
  }
  if (state.stalled) {
    ctx.fillStyle = Math.sin(time * 9) > 0 ? COLOURS.hudRed : "#ffd2cc";
    ctx.font = "bold 30px system-ui, sans-serif";
    ctx.fillText("STALL — NOSE DOWN, POWER UP", W / 2, 236);
  } else if (state.engineOut && state.airborne) {
    ctx.fillStyle = COLOURS.hudAmber; ctx.font = "bold 26px system-ui, sans-serif";
    ctx.fillText("ENGINE OUT — GLIDE FOR THE STRIP", W / 2, 236);
  }
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
