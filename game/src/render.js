// Renderer: perspective projection of the archipelago, sky, water, strip,
// rings and props onto a 2D canvas, far things first.
// One job: turn world coordinates into a recognisable place to fly over.

import { VIEW, FLIGHT, SKIES, LIGHTHOUSE, DROP_ZONE, ISLANDS, VOLCANO } from "./config.js";
import { terrainHeight, groundColour, groundSlope, onRunway } from "./terrain.js";

const W = VIEW.width, H = VIEW.height;
const FOCAL = (H / 2) / Math.tan(VIEW.fov / 2);

// Camera basis from the aircraft: chase sits behind and above, cockpit sits
// in the seat. The horizon rolls with a share of the bank so the world tilts
// the way a pilot feels it, without the camera ever fighting the stick.
export function makeCamera(state, mode, lag) {
  const fx = Math.sin(state.heading), fz = -Math.cos(state.heading);
  const pitch = state.pitch * (mode === "cockpit" ? 1 : 0.72);
  const roll = state.bank * (mode === "cockpit" ? 0.95 : 0.58);
  let cx, cy, cz;
  if (mode === "cockpit") {
    cx = state.x + fx * 3; cy = state.alt + 3.2; cz = state.z + fz * 3;
  } else {
    cx = state.x - fx * 42 + (lag ? lag.x : 0);
    cy = state.alt + 13 + (lag ? lag.y : 0);
    cz = state.z - fz * 42 + (lag ? lag.z : 0);
  }
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const fwd = { x: fx * cp, y: sp, z: fz * cp };
  const right0 = { x: Math.cos(state.heading), y: 0, z: Math.sin(state.heading) };
  const up0 = {
    x: right0.y * fwd.z - right0.z * fwd.y,
    y: right0.z * fwd.x - right0.x * fwd.z,
    z: right0.x * fwd.y - right0.y * fwd.x,
  };
  const cr = Math.cos(roll), sr = Math.sin(roll);
  const right = { x: right0.x * cr + up0.x * sr, y: right0.y * cr + up0.y * sr, z: right0.z * cr + up0.z * sr };
  const up = { x: up0.x * cr - right0.x * sr, y: up0.y * cr - right0.y * sr, z: up0.z * cr - right0.z * sr };
  return { x: cx, y: cy, z: cz, fwd, right, up, heading: state.heading };
}

// Project a world point; returns null when behind the camera.
export function project(cam, x, y, z) {
  const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
  const cz = dx * cam.fwd.x + dy * cam.fwd.y + dz * cam.fwd.z;
  if (cz < 2.5) return null;
  const cx = dx * cam.right.x + dy * cam.right.y + dz * cam.right.z;
  const cy = dx * cam.up.x + dy * cam.up.y + dz * cam.up.z;
  return { x: W / 2 + (cx / cz) * FOCAL, y: H / 2 - (cy / cz) * FOCAL, z: cz, s: FOCAL / cz };
}

export function drawSky(ctx, cam, skyKey, time) {
  const sky = SKIES[skyKey];
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, sky.skyTop);
  grad.addColorStop(0.55, sky.skyMid);
  grad.addColorStop(0.78, sky.skyLow);
  grad.addColorStop(1, sky.waterShallow);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  // Sun disc and glow, placed by azimuth/elevation against the heading.
  const rel = wrapPi(sky.sunAzimuth - cam.heading);
  if (Math.abs(rel) < 1.6) {
    const sx = W / 2 + Math.tan(rel) * FOCAL * 0.9;
    const sy = H / 2 - Math.tan(sky.sunElevation - 0.25) * FOCAL * 0.55;
    const glow = ctx.createRadialGradient(sx, sy, 4, sx, sy, 190);
    glow.addColorStop(0, sky.sunGlow);
    glow.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(sx - 200, sy - 200, 400, 400);
    ctx.fillStyle = sky.sun;
    ctx.beginPath(); ctx.arc(sx, sy, 26, 0, Math.PI * 2); ctx.fill();
  }
  drawClouds(ctx, cam, sky, time);
}

function drawClouds(ctx, cam, sky, time, clouds) {
  // Clouds are drawn by drawWorld with the shared field; sky pass stays light.
}

export function drawCloudField(ctx, cam, skyKey, clouds, time) {
  const sky = SKIES[skyKey];
  const sorted = clouds.map((c) => ({ c, p: project(cam, c.x + time * c.drift % 600, c.alt, c.z) }))
    .filter((e) => e.p && e.p.z < 9000).sort((a, b) => b.p.z - a.p.z);
  for (const { c, p } of sorted) {
    const w = c.w * p.s, h = w * 0.2;
    if (w < 8) continue;
    ctx.fillStyle = sky.cloud;
    ctx.globalAlpha = Math.max(0.2, 0.88 - p.z / 10000);
    // A cluster of overlapping puffs with a flatter base reads as a cloud.
    const puffs = [[-0.32, 0.06, 0.2], [-0.12, -0.1, 0.27], [0.1, -0.16, 0.3], [0.3, -0.04, 0.22], [0, 0.1, 0.34]];
    for (const [ox, oy, rr] of puffs) {
      ctx.beginPath();
      ctx.arc(p.x + ox * w, p.y + oy * h * 2.2, rr * w, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

// Distant isles beyond the terrain mesh: hazy mounds on the horizon so the
// archipelago never ends at the mesh edge.
export function drawDistantIsles(ctx, cam, skyKey) {
  const sky = SKIES[skyKey];
  const mounds = ISLANDS.map((i) => ({ x: i.x, z: i.z, r: i.r, h: i.h, volcano: false }));
  mounds.push({ x: VOLCANO.x, z: VOLCANO.z, r: VOLCANO.r, h: VOLCANO.h, volcano: true });
  const items = mounds.map((m) => ({ m, p: project(cam, m.x, m.h * 0.5, m.z) }))
    .filter((e) => e.p && e.p.z > 1500 && e.p.z < 12000).sort((a, b) => b.p.z - a.p.z);
  for (const { m, p } of items) {
    const w = m.r * 1.7 * p.s, h = m.h * 0.62 * p.s;
    if (w < 6) continue;
    ctx.globalAlpha = Math.max(0.35, 0.9 - p.z / 14000);
    ctx.fillStyle = m.volcano ? "#6d6258" : "#5d8560";
    ctx.beginPath();
    if (m.volcano) {
      ctx.moveTo(p.x - w / 2, p.y + h * 0.5); ctx.lineTo(p.x, p.y - h * 0.6); ctx.lineTo(p.x + w / 2, p.y + h * 0.5);
    } else {
      ctx.ellipse(p.x, p.y + h * 0.4, w / 2, h * 0.55, 0, Math.PI, Math.PI * 2);
    }
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = sky.fog;
    ctx.globalAlpha *= 0.5;
    ctx.fillRect(p.x - w / 2, p.y - h * 0.2, w, h * 0.75);
    ctx.globalAlpha = 1;
  }
}

// The terrain mesh: a snapped grid around the camera, quads painted far to
// near, coloured by height and lit by the sun's face.
export function drawTerrainMesh(ctx, cam, skyKey) {
  const sky = SKIES[skyKey];
  const cell = 70, reach = 34;
  const gx = Math.floor(cam.x / cell), gz = Math.floor(cam.z / cell);
  const sunX = Math.sin(sky.sunAzimuth), sunZ = -Math.cos(sky.sunAzimuth);
  const quads = [];
  const heights = new Map();
  const hAt = (i, j) => {
    const key = i + "," + j;
    if (!heights.has(key)) heights.set(key, terrainHeight(i * cell, j * cell));
    return heights.get(key);
  };
  for (let j = gz - reach; j < gz + reach; j++) {
    for (let i = gx - reach; i < gx + reach; i++) {
      const x0 = i * cell, z0 = j * cell, x1 = x0 + cell, z1 = z0 + cell;
      const h00 = hAt(i, j), h10 = hAt(i + 1, j), h11 = hAt(i + 1, j + 1), h01 = hAt(i, j + 1);
      const hMid = (h00 + h10 + h11 + h01) / 4;
      if (hMid < -6) continue; // open lagoon: the water pass owns it
      const p00 = project(cam, x0, Math.max(h00, 0), z0);
      const p10 = project(cam, x1, Math.max(h10, 0), z0);
      const p11 = project(cam, x1, Math.max(h11, 0), z1);
      const p01 = project(cam, x0, Math.max(h01, 0), z1);
      if (!p00 || !p10 || !p11 || !p01) continue;
      const depth = (p00.z + p11.z) / 2;
      if (depth > 5200) continue;
      const slope = Math.abs(h10 - h00) / cell + Math.abs(h01 - h00) / cell;
      const face = 0.5 + 0.5 * ((h00 - h10) * sunX + (h00 - h01) * sunZ) / (cell * 0.9);
      quads.push({ p00, p10, p11, p01, depth, colour: groundColour(x0 + cell / 2, z0 + cell / 2, hMid, slope, Math.max(0, Math.min(1, face))) });
    }
  }
  quads.sort((a, b) => b.depth - a.depth);
  for (const q of quads) {
    ctx.fillStyle = q.colour;
    ctx.beginPath();
    ctx.moveTo(q.p00.x, q.p00.y); ctx.lineTo(q.p10.x, q.p10.y);
    ctx.lineTo(q.p11.x, q.p11.y); ctx.lineTo(q.p01.x, q.p01.y);
    ctx.closePath(); ctx.fill();
  }
}

// Lagoon water: a wide sheet at sea level with a sun glitter path.
export function drawWater(ctx, cam, skyKey, time) {
  const sky = SKIES[skyKey];
  // Fill from the true horizon down, so the lagoon always meets the sky
  // even when the projected sea corners fall behind the camera.
  const horizonY = Math.max(-80, Math.min(H + 80, H / 2 + Math.asin(Math.max(-1, Math.min(1, cam.fwd.y))) * FOCAL));
  const grad = ctx.createLinearGradient(0, Math.max(0, horizonY), 0, H);
  grad.addColorStop(0, sky.waterShallow);
  grad.addColorStop(1, sky.waterDeep);
  ctx.fillStyle = grad;
  ctx.fillRect(0, Math.max(0, horizonY), W, H - Math.max(0, horizonY));
  ctx.fillStyle = sky.fog;
  ctx.fillRect(0, Math.max(0, horizonY - 14), W, 16);
  // Sparkle flecks drift with time so the lagoon feels alive from the air.
  ctx.fillStyle = "rgba(255,255,255,0.5)";
  for (let i = 0; i < 46; i++) {
    const wx = cam.x + Math.sin(i * 37.7 + Math.floor(time * 2) * 0.13) * 2400;
    const wz = cam.z + Math.cos(i * 53.1) * 2400;
    if (terrainHeight(wx, wz) > -2) continue;
    const p = project(cam, wx, 0.4, wz);
    if (!p || p.z > 2600) continue;
    const w = Math.max(2, 26 * p.s);
    ctx.globalAlpha = 0.16 + 0.2 * Math.abs(Math.sin(time * 1.7 + i));
    ctx.fillRect(p.x - w / 2, p.y, w, Math.max(1, 2.2 * p.s));
  }
  ctx.globalAlpha = 1;
}

// The home strip: asphalt, threshold bars, centreline, edge lights, windsock.
export function drawRunway(ctx, cam, time, dusk) {
  const run = FLIGHT.runway;
  const hw = run.width / 2, hl = run.length / 2;
  const y = run.height + 0.6;
  const corners = [
    project(cam, run.x - hw, y, run.z - hl), project(cam, run.x + hw, y, run.z - hl),
    project(cam, run.x + hw, y, run.z + hl), project(cam, run.x - hw, y, run.z + hl),
  ];
  if (corners.some((p) => !p)) return;
  ctx.fillStyle = "#3c4148";
  poly(ctx, corners); ctx.fill();
  ctx.strokeStyle = "#f4f6f8"; ctx.lineWidth = Math.max(1, 3 * corners[0].s);
  poly(ctx, corners); ctx.stroke();
  // Threshold piano keys at both ends.
  ctx.fillStyle = "#f4f6f8";
  for (const endZ of [run.z - hl + 26, run.z + hl - 26]) {
    for (let i = -2; i <= 2; i++) {
      const a = project(cam, run.x + i * 11 - 3.4, y + 0.2, endZ - 14);
      const b = project(cam, run.x + i * 11 + 3.4, y + 0.2, endZ - 14);
      const c = project(cam, run.x + i * 11 + 3.4, y + 0.2, endZ + 14);
      const d = project(cam, run.x + i * 11 - 3.4, y + 0.2, endZ + 14);
      if (a && b && c && d) { poly(ctx, [a, b, c, d]); ctx.fill(); }
    }
  }
  // Dashed centreline.
  for (let z = run.z - hl + 70; z < run.z + hl - 70; z += 90) {
    const a = project(cam, run.x - 1.6, y + 0.2, z);
    const b = project(cam, run.x + 1.6, y + 0.2, z);
    const c = project(cam, run.x + 1.6, y + 0.2, z + 44);
    const d = project(cam, run.x - 1.6, y + 0.2, z + 44);
    if (a && b && c && d) { poly(ctx, [a, b, c, d]); ctx.fill(); }
  }
  // Edge lights glow harder as the light fades.
  const glow = dusk ? 1 : 0.55;
  for (let z = run.z - hl; z <= run.z + hl; z += 95) {
    for (const side of [-1, 1]) {
      const p = project(cam, run.x + side * (hw + 4), y + 1.4, z);
      if (!p || p.z > 3400) continue;
      ctx.fillStyle = `rgba(255,214,120,${glow})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1.2, 3.2 * p.s), 0, Math.PI * 2); ctx.fill();
    }
  }
  drawWindsock(ctx, cam, time);
}

function drawWindsock(ctx, cam, time) {
  const run = FLIGHT.runway;
  const bx = run.x + run.width / 2 + 34, bz = run.z + 120, by = run.height;
  const base = project(cam, bx, by, bz), top = project(cam, bx, by + 11, bz);
  if (!base || !top || base.z > 2400) return;
  ctx.strokeStyle = "#dfe6ec"; ctx.lineWidth = Math.max(1, 2 * base.s);
  ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(top.x, top.y); ctx.stroke();
  const flap = Math.sin(time * 6) * 0.14;
  const tip = project(cam, bx + 7, by + 10.2 + flap * 3, bz + 2);
  if (tip) {
    ctx.fillStyle = "#ff7a3c";
    ctx.beginPath(); ctx.moveTo(top.x, top.y); ctx.lineTo(tip.x, tip.y);
    ctx.lineTo(tip.x, tip.y + Math.max(2, 3 * base.s)); ctx.closePath(); ctx.fill();
  }
}

// Rings: 24-gon hoops in their course plane. Next ring pulses amber with a
// light pillar; done rings fade green; the rest wait in teal.
export function drawRings(ctx, cam, state, mission, time) {
  const order = mission.rings.map((ring, i) => ({ ring, i, p: project(cam, ring.x, ring.alt, ring.z) }))
    .filter((e) => e.p).sort((a, b) => b.p.z - a.p.z);
  for (const { ring, i, p } of order) {
    if (p.z > 6000) continue;
    const done = i < state.ringIndex;
    const next = i === state.ringIndex;
    const colour = done ? "#52e07a" : next ? "#ffb020" : "#39d0d8";
    const rx = Math.cos(ring.face), rz = Math.sin(ring.face);
    ctx.beginPath();
    for (let k = 0; k <= 24; k++) {
      const a = (k / 24) * Math.PI * 2;
      const lx = Math.cos(a) * FLIGHT.ringRadius, ly = Math.sin(a) * FLIGHT.ringRadius;
      const pt = project(cam, ring.x + rx * lx, ring.alt + ly, ring.z + rz * lx);
      if (!pt) continue;
      if (k === 0) ctx.moveTo(pt.x, pt.y); else ctx.lineTo(pt.x, pt.y);
    }
    ctx.strokeStyle = colour;
    ctx.globalAlpha = done ? 0.35 : 1;
    ctx.lineWidth = Math.max(2.4, (next ? 3.4 + Math.sin(time * 5) * 0.5 : 2.5) * p.s);
    ctx.stroke();
    ctx.globalAlpha = done ? 0.12 : 0.22;
    ctx.lineWidth *= 2.6; ctx.stroke();
    ctx.globalAlpha = 1;
    if (next) {
      // Light pillar so the objective reads from across the lagoon.
      const top = project(cam, ring.x, ring.alt + 260, ring.z);
      const bot = project(cam, ring.x, Math.max(0, ring.alt - 260), ring.z);
      if (top && bot) {
        const g = ctx.createLinearGradient(top.x, top.y, bot.x, bot.y);
        g.addColorStop(0, "rgba(255,176,32,0)");
        g.addColorStop(0.5, "rgba(255,176,32,0.30)");
        g.addColorStop(1, "rgba(255,176,32,0)");
        ctx.fillStyle = g;
        const w = Math.max(3, 10 * p.s);
        ctx.fillRect(p.x - w / 2, top.y, w, bot.y - top.y);
      }
      // Ring number badge.
      ctx.fillStyle = "#ffb020";
      ctx.font = `bold ${Math.max(12, Math.min(30, 20 * p.s))}px system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.fillText(String(i + 1), p.x, p.y - FLIGHT.ringRadius * p.s - 10);
    }
  }
  if (mission.drop && !state.dropDone && state.ringIndex >= mission.rings.length) {
    drawDropZone(ctx, cam, time);
  }
}

function drawDropZone(ctx, cam, time) {
  const y = terrainHeight(DROP_ZONE.x, DROP_ZONE.z) + 1.2;
  ctx.beginPath();
  for (let k = 0; k <= 28; k++) {
    const a = (k / 28) * Math.PI * 2;
    const p = project(cam, DROP_ZONE.x + Math.cos(a) * DROP_ZONE.r, y, DROP_ZONE.z + Math.sin(a) * DROP_ZONE.r);
    if (!p) continue;
    if (k === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
  }
  ctx.strokeStyle = "#ff5ad2";
  ctx.lineWidth = 4 + Math.sin(time * 4) * 1.2;
  ctx.stroke();
}

// Palms, houses, boats and the lighthouse, painted far to near.
export function drawProps(ctx, cam, props, time, dusk) {
  const items = props.map((pr) => ({ pr, p: project(cam, pr.x, pr.h, pr.z) }))
    .filter((e) => e.p && e.p.z > 55 && e.p.z < 3200).sort((a, b) => b.p.z - a.p.z);
  for (const { pr, p } of items) {
    if (pr.kind === "palm") drawPalm(ctx, p, pr.s);
    else if (pr.kind === "house") drawHouse(ctx, p, pr.s, dusk);
    else drawBoat(ctx, p, time);
  }
  drawLighthouse(ctx, cam, time, dusk);
}

function drawPalm(ctx, p, s) {
  const h = 13 * p.s * s;
  if (h < 3) return;
  ctx.strokeStyle = "#6b4a2c"; ctx.lineWidth = Math.max(1, h * 0.09);
  ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.quadraticCurveTo(p.x + h * 0.12, p.y - h * 0.6, p.x + h * 0.2, p.y - h); ctx.stroke();
  ctx.strokeStyle = "#2e7d3a"; ctx.lineWidth = Math.max(1, h * 0.07);
  for (let i = 0; i < 5; i++) {
    const a = -0.4 + i * 0.5;
    ctx.beginPath();
    ctx.moveTo(p.x + h * 0.2, p.y - h);
    ctx.quadraticCurveTo(p.x + h * 0.2 + Math.cos(a) * h * 0.34, p.y - h - Math.sin(a) * h * 0.2,
      p.x + h * 0.2 + Math.cos(a) * h * 0.5, p.y - h - Math.sin(a) * h * 0.08 + h * 0.14);
    ctx.stroke();
  }
}

function drawHouse(ctx, p, s, dusk) {
  const w = 11 * p.s * s, h = w * 0.5;
  if (w < 3) return;
  ctx.fillStyle = "#efe6d4";
  ctx.fillRect(p.x - w / 2, p.y - h, w, h);
  ctx.fillStyle = "#b0523c";
  ctx.beginPath();
  ctx.moveTo(p.x - w * 0.58, p.y - h); ctx.lineTo(p.x, p.y - h * 1.55); ctx.lineTo(p.x + w * 0.58, p.y - h);
  ctx.closePath(); ctx.fill();
  if (dusk) {
    ctx.fillStyle = "rgba(255,205,110,0.95)";
    ctx.fillRect(p.x - w * 0.22, p.y - h * 0.62, w * 0.16, h * 0.3);
    ctx.fillRect(p.x + w * 0.08, p.y - h * 0.62, w * 0.16, h * 0.3);
  }
}

function drawBoat(ctx, p, time) {
  const w = 14 * p.s;
  if (w < 4) return;
  const bob = Math.sin(time * 1.4 + p.x) * 0.3 * p.s;
  ctx.fillStyle = "#f2f4f6";
  ctx.beginPath();
  ctx.moveTo(p.x - w / 2, p.y + bob); ctx.lineTo(p.x + w / 2, p.y + bob); ctx.lineTo(p.x + w * 0.3, p.y + w * 0.14 + bob);
  ctx.lineTo(p.x - w * 0.3, p.y + w * 0.14 + bob); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "#8a94a0"; ctx.lineWidth = Math.max(1, w * 0.03);
  ctx.beginPath(); ctx.moveTo(p.x, p.y + bob); ctx.lineTo(p.x, p.y - w * 0.5 + bob); ctx.stroke();
  ctx.fillStyle = "rgba(255,255,255,0.9)";
  ctx.beginPath(); ctx.moveTo(p.x, p.y - w * 0.5 + bob); ctx.lineTo(p.x, p.y + bob); ctx.lineTo(p.x + w * 0.34, p.y + bob); ctx.closePath(); ctx.fill();
}

function drawLighthouse(ctx, cam, time, dusk) {
  const baseH = terrainHeight(LIGHTHOUSE.x, LIGHTHOUSE.z);
  const base = project(cam, LIGHTHOUSE.x, baseH, LIGHTHOUSE.z);
  const top = project(cam, LIGHTHOUSE.x, baseH + LIGHTHOUSE.top, LIGHTHOUSE.z);
  if (!base || !top || base.z > 4200) return;
  const w = Math.max(2, 7 * base.s);
  for (let i = 0; i < 4; i++) {
    const y0 = base.y + (top.y - base.y) * (i / 4);
    const y1 = base.y + (top.y - base.y) * ((i + 1) / 4);
    ctx.fillStyle = i % 2 ? "#e8e4da" : "#d84a3c";
    ctx.fillRect(base.x - w / 2 + i * w * 0.03, y1, w - i * w * 0.06, y0 - y1);
  }
  ctx.fillStyle = "#24303e";
  ctx.fillRect(base.x - w * 0.42, top.y - w * 0.22, w * 0.84, w * 0.22);
  const lampOn = dusk || Math.sin(time * 2.2) > 0.2;
  ctx.fillStyle = lampOn ? "#ffe9a8" : "#9fb4c4";
  ctx.beginPath(); ctx.arc(base.x, top.y - w * 0.1, Math.max(1.5, w * 0.14), 0, Math.PI * 2); ctx.fill();
  if (dusk) {
    const sweep = Math.sin(time * 0.8) * 0.7;
    ctx.fillStyle = "rgba(255,233,168,0.16)";
    ctx.beginPath();
    ctx.moveTo(base.x, top.y - w * 0.1);
    ctx.lineTo(base.x + Math.cos(sweep) * 320 * base.s, top.y + 60 * base.s);
    ctx.lineTo(base.x + Math.cos(sweep) * 320 * base.s, top.y + 120 * base.s);
    ctx.closePath(); ctx.fill();
  }
}

// Aircraft ground shadow: a soft blob on the terrain below, so height reads.
export function drawAircraftShadow(ctx, cam, state) {
  const ground = Math.max(0, terrainHeight(state.x, state.z));
  const p = project(cam, state.x, ground + 0.8, state.z);
  if (!p || p.z < 130 || p.z > 3000) return;
  const heightAbove = Math.max(0, state.alt - ground);
  const r = Math.min(90, Math.max(3, 7 * p.s * (1 + heightAbove / 600)));
  ctx.fillStyle = `rgba(10,30,20,${Math.max(0.08, 0.34 - heightAbove / 1400)})`;
  ctx.beginPath(); ctx.ellipse(p.x, p.y, r, r * 0.34, 0, 0, Math.PI * 2); ctx.fill();
}

export function poly(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
}

export function wrapPi(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
