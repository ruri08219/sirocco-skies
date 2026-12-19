// Aircraft art: the Kestrel drawn as a built machine, not a triangle.
// One job: paint the aeroplane (chase view) and the cockpit nose + wing tips
// (cockpit view), with nav lights, prop blur, exhaust and gear that read.

import { VIEW } from "./config.js";

const W = VIEW.width, H = VIEW.height;

// Chase view: the Kestrel from behind-above, banking with the stick. The
// fuselage is a tapered body with a high wing, tail feathers, canopy glint,
// wheel spats and blinking nav lights; exhaust puffs trail the throttle.
export function drawChaseAircraft(ctx, state, time, particles) {
  const cx = W / 2 - state.bank * 26;
  const cy = H * 0.64 + state.pitch * 60;
  const s = 1.26; // screen scale of the airframe
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(state.bank * 0.82);
  ctx.scale(s, s);

  const wingBend = state.bank * 7;
  // Main wing (high-wing, slight dihedral that flexes with bank).
  ctx.fillStyle = "#e8eef4";
  ctx.strokeStyle = "#8fa3b5"; ctx.lineWidth = 1.4;
  wingShape(ctx, -118, -6 - wingBend, -16, 4);
  wingShape(ctx, 118, -6 + wingBend, 16, 4);
  // Wing stripes in house teal.
  ctx.fillStyle = "#1f9db4";
  ctx.fillRect(-104, -7 - wingBend * 0.8, 30, 5);
  ctx.fillRect(74, -7 + wingBend * 0.8, 30, 5);
  // Aileron deflection mirrors the roll input.
  ctx.fillStyle = "#c7d3de";
  ctx.fillRect(-116, 1 - wingBend - state.bank * 4, 26, 4);
  ctx.fillRect(90, 1 + wingBend + state.bank * 4, 26, 4);

  // Tailplane and fin.
  ctx.fillStyle = "#dfe8f0";
  ctx.beginPath();
  ctx.moveTo(-34, 34); ctx.lineTo(34, 34); ctx.lineTo(26, 42); ctx.lineTo(-26, 42); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#1f9db4";
  ctx.beginPath();
  ctx.moveTo(-3, 40); ctx.lineTo(3, 40); ctx.lineTo(2, 16); ctx.lineTo(-4, 14); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#ffb020";
  ctx.fillRect(-3.4, 15, 6.8, 5);

  // Fuselage: tapered body from tail cone to engine cowling.
  const body = ctx.createLinearGradient(-16, 0, 16, 0);
  body.addColorStop(0, "#aebfce"); body.addColorStop(0.45, "#f4f8fb"); body.addColorStop(1, "#9db2c4");
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(0, 46);
  ctx.bezierCurveTo(-7, 30, -13, 8, -14, -8);
  ctx.bezierCurveTo(-14, -26, -9, -40, 0, -44);
  ctx.bezierCurveTo(9, -40, 14, -26, 14, -8);
  ctx.bezierCurveTo(13, 8, 7, 30, 0, 46);
  ctx.fill(); ctx.stroke();

  // Teal cheatline along the flank.
  ctx.strokeStyle = "#1f9db4"; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.moveTo(-12.5, 6); ctx.quadraticCurveTo(-13, -14, -8, -30); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(12.5, 6); ctx.quadraticCurveTo(13, -14, 8, -30); ctx.stroke();

  // Canopy with a sun glint.
  const canopy = ctx.createLinearGradient(-8, -34, 8, -10);
  canopy.addColorStop(0, "#bfe6f5"); canopy.addColorStop(0.5, "#3d7ea6"); canopy.addColorStop(1, "#1d3f57");
  ctx.fillStyle = canopy;
  ctx.beginPath(); ctx.ellipse(0, -22, 8.4, 13, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.beginPath(); ctx.ellipse(-3, -28, 2.4, 5, -0.4, 0, Math.PI * 2); ctx.fill();

  // Engine cowling and propeller blur disc (faster with throttle).
  ctx.fillStyle = "#2c3a48";
  ctx.beginPath(); ctx.ellipse(0, -43, 8.6, 5.4, 0, 0, Math.PI * 2); ctx.fill();
  if (state.speed > 2 || state.throttle > 0.05) {
    const blur = 0.1 + state.throttle * 0.22;
    ctx.fillStyle = `rgba(30,40,52,${blur})`;
    ctx.beginPath(); ctx.ellipse(0, -47, 30, 4.6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = `rgba(200,215,228,${blur + 0.12})`; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.ellipse(0, -47, 30, 4.6, 0, 0, Math.PI * 2); ctx.stroke();
    const blade = (time * (6 + state.throttle * 40)) % Math.PI;
    ctx.strokeStyle = "rgba(24,32,42,0.55)"; ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(Math.cos(blade) * -28, -47 + Math.sin(blade) * -4);
    ctx.lineTo(Math.cos(blade) * 28, -47 + Math.sin(blade) * 4);
    ctx.stroke();
  }

  // Landing gear: legs and spats when down, tucked clean when up.
  if (state.gear) {
    ctx.strokeStyle = "#5a6b7a"; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(-9, 2); ctx.lineTo(-15, 17); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(9, 2); ctx.lineTo(15, 17); ctx.stroke();
    ctx.fillStyle = "#33414f";
    ctx.beginPath(); ctx.ellipse(-16, 20, 5.4, 7.6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(16, 20, 5.4, 7.6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#e8eef4";
    ctx.beginPath(); ctx.ellipse(-16, 17, 5.8, 4.6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(16, 17, 5.8, 4.6, 0, 0, Math.PI * 2); ctx.fill();
  }

  // Nav lights: port red, starboard green, tail strobe on the blink.
  const blink = Math.sin(time * 5.2) > 0.55;
  navLight(ctx, -118, -4 - wingBend, "#ff4a3c", 3.4);
  navLight(ctx, 118, -4 + wingBend, "#3cff7a", 3.4);
  if (blink) navLight(ctx, 0, 45, "#ffffff", 4.6);

  ctx.restore();
  drawExhaust(ctx, cx, cy, state, particles);
}

function wingShape(ctx, tipX, tipY, rootX, rootY) {
  ctx.beginPath();
  ctx.moveTo(rootX, rootY - 7);
  ctx.lineTo(tipX, tipY - 3);
  ctx.quadraticCurveTo(tipX + (tipX < 0 ? -4 : 4), tipY + 1, tipX, tipY + 5);
  ctx.lineTo(rootX, rootY + 8);
  ctx.closePath(); ctx.fill(); ctx.stroke();
}

function navLight(ctx, x, y, colour, r) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r * 3.2);
  g.addColorStop(0, colour); g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r * 3.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = colour;
  ctx.beginPath(); ctx.arc(x, y, r * 0.55, 0, Math.PI * 2); ctx.fill();
}

// Exhaust puffs spawn with throttle and drift down-screen, thinning out.
export function drawExhaust(ctx, cx, cy, state, particles) {
  for (const p of particles) {
    ctx.fillStyle = `rgba(220,228,235,${p.alpha})`;
    ctx.beginPath(); ctx.arc(cx + p.x, cy + p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
}

export function stepExhaust(particles, state, dt) {
  if (state.throttle > 0.12 && !state.engineOut) {
    particles.push({ x: (Math.sin(state.time * 31) * 9), y: 60, r: 2 + state.throttle * 3, alpha: 0.16 });
  }
  for (const p of particles) { p.y += dt * 95; p.x += dt * 22 * state.bank; p.r += dt * 11; p.alpha -= dt * 0.55; }
  return particles.filter((p) => p.alpha > 0.02);
}

// Cockpit view dressing: nose cowling, prop arc and wing tips at the frame
// edges, so the pilot still sees the machine they are flying.
export function drawCockpitFrame(ctx, state, time) {
  // Wing tips low in the corners.
  ctx.fillStyle = "#dfe8f0"; ctx.strokeStyle = "#8fa3b5"; ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, H * 0.74); ctx.lineTo(W * 0.17, H * 0.68); ctx.lineTo(W * 0.19, H * 0.73); ctx.lineTo(0, H * 0.82);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(W, H * 0.74); ctx.lineTo(W * 0.83, H * 0.68); ctx.lineTo(W * 0.81, H * 0.73); ctx.lineTo(W, H * 0.82);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#1f9db4";
  ctx.fillRect(W * 0.02, H * 0.735, W * 0.05, 7);
  ctx.fillRect(W * 0.93, H * 0.735, W * 0.05, 7);
  // Cowling nose and prop blur ahead of the panel.
  const noseY = H * 0.66 + state.pitch * 30;
  const nose = ctx.createLinearGradient(W / 2 - 90, 0, W / 2 + 90, 0);
  nose.addColorStop(0, "#7e94a8"); nose.addColorStop(0.5, "#eef4f9"); nose.addColorStop(1, "#7e94a8");
  ctx.fillStyle = nose;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 96, H * 0.78); ctx.quadraticCurveTo(W / 2, noseY - 26, W / 2 + 96, H * 0.78);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  if (state.throttle > 0.04 || state.speed > 4) {
    ctx.fillStyle = `rgba(30,40,52,${0.08 + state.throttle * 0.16})`;
    ctx.beginPath(); ctx.ellipse(W / 2, noseY - 16, 210, 15, 0, 0, Math.PI * 2); ctx.fill();
    const blade = (time * (6 + state.throttle * 40)) % Math.PI;
    ctx.strokeStyle = "rgba(24,32,42,0.5)"; ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(W / 2 + Math.cos(blade) * -200, noseY - 16 + Math.sin(blade) * -13);
    ctx.lineTo(W / 2 + Math.cos(blade) * 200, noseY - 16 + Math.sin(blade) * 13);
    ctx.stroke();
  }
  // Windscreen pillars.
  ctx.strokeStyle = "rgba(20,30,42,0.8)"; ctx.lineWidth = 10;
  ctx.beginPath(); ctx.moveTo(W * 0.06, H * 0.78); ctx.lineTo(W * 0.17, H * 0.09); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(W * 0.94, H * 0.78); ctx.lineTo(W * 0.83, H * 0.09); ctx.stroke();
  ctx.lineWidth = 7;
  ctx.beginPath(); ctx.moveTo(W * 0.17, H * 0.09); ctx.lineTo(W * 0.83, H * 0.09); ctx.stroke();
}
