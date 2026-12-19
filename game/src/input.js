// Input: keyboard stick and throttle, mouse steering, one-shot commands.
// One job: turn hands into a stick position the flight model can read.

export function makeInput(canvas) {
  const keys = new Set();
  const input = {
    keys,
    mouse: { x: 0.5, y: 0.5, active: false, down: false },
    pressed: new Set(), // one-shot commands consumed once per frame
    stick: { pitch: 0, roll: 0 },
  };

  window.addEventListener("keydown", (e) => {
    const k = e.key.toLowerCase();
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) e.preventDefault();
    if (!keys.has(k)) input.pressed.add(k);
    keys.add(k);
  });
  window.addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener("blur", () => keys.clear());

  canvas.addEventListener("mousemove", (e) => {
    const rect = canvas.getBoundingClientRect();
    input.mouse.x = (e.clientX - rect.left) / rect.width;
    input.mouse.y = (e.clientY - rect.top) / rect.height;
    input.mouse.active = true;
  });
  canvas.addEventListener("mousedown", () => { input.mouse.down = true; input.pressed.add("click"); });
  window.addEventListener("mouseup", () => { input.mouse.down = false; });
  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    input.pressed.add(e.deltaY < 0 ? "wheelup" : "wheeldown");
  }, { passive: false });
  canvas.addEventListener("mouseleave", () => { input.mouse.active = false; });

  return input;
}

// Read the current stick: arrows/WASD win while held, otherwise the mouse
// position steers (centre = level, edges = full deflection, with a deadzone).
export function readStick(input) {
  const k = input.keys;
  let pitch = 0, roll = 0, keyboard = false;
  if (k.has("arrowup") || k.has("w")) { pitch += 1; keyboard = true; }
  if (k.has("arrowdown") || k.has("s")) { pitch -= 1; keyboard = true; }
  if (k.has("arrowleft") || k.has("a")) { roll -= 1; keyboard = true; }
  if (k.has("arrowright") || k.has("d")) { roll += 1; keyboard = true; }
  if (!keyboard && input.mouse.active) {
    roll = deadzone((input.mouse.x - 0.5) * 2.4);
    pitch = deadzone((0.5 - input.mouse.y) * 2.4);
  }
  input.stick.pitch = clamp(pitch);
  input.stick.roll = clamp(roll);
  return input.stick;
}

function deadzone(v) {
  const d = 0.07;
  if (Math.abs(v) < d) return 0;
  return clamp((v - Math.sign(v) * d) / (1 - d));
}

function clamp(v) { return Math.max(-1, Math.min(1, v)); }

// Throttle and gear intents for this frame, from held keys and the wheel.
export function readThrottle(input) {
  const k = input.keys;
  return {
    throttleUp: k.has("shift") || k.has("r") || k.has("+") || k.has("=") || input.pressed.has("wheelup"),
    throttleDown: k.has("control") || k.has("f") || k.has("-") || input.pressed.has("wheeldown"),
    gearToggle: input.pressed.has("g"),
  };
}

// Consume a one-shot command (start, pause, restart, camera, mute, help).
export function takePress(input, key) {
  if (input.pressed.has(key)) { input.pressed.delete(key); return true; }
  return false;
}

export function endFrameInput(input) {
  input.pressed.clear();
}
