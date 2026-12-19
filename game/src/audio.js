// Sound: every noise synthesized with WebAudio — engine, wind, chimes.
// One job: make throttle, speed and success audible without any audio file.

export function makeAudio() {
  let ctx = null, engine = null, engineGain = null, wind = null, windGain = null;
  let muted = false;

  function ensure() {
    if (ctx) return true;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch { return false; }
    engine = ctx.createOscillator();
    engine.type = "sawtooth";
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass"; filter.frequency.value = 420;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engine.connect(filter); filter.connect(engineGain); engineGain.connect(ctx.destination);
    engine.start();
    // Wind: looped filtered noise, gain follows airspeed.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    wind = ctx.createBufferSource(); wind.buffer = buffer; wind.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = "bandpass"; windFilter.frequency.value = 900; windFilter.Q.value = 0.6;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    wind.connect(windFilter); windFilter.connect(windGain); windGain.connect(ctx.destination);
    wind.start();
    return true;
  }

  function tone(freq, dur, type = "sine", gain = 0.16, slide = 0) {
    if (!ensure() || muted) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type; osc.frequency.value = freq;
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), ctx.currentTime + dur);
    g.gain.setValueAtTime(gain, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    osc.connect(g); g.connect(ctx.destination);
    osc.start(); osc.stop(ctx.currentTime + dur);
  }

  return {
    unlock() { if (ensure() && ctx.state === "suspended") ctx.resume(); },
    toggleMute() { muted = !muted; if (muted && engineGain) { engineGain.gain.value = 0; windGain.gain.value = 0; } return muted; },
    get muted() { return muted; },
    update(state, flying) {
      if (!ctx || muted) return;
      const rpm = state.engineOut ? 0 : 42 + state.throttle * 96;
      engine.frequency.setTargetAtTime(rpm, ctx.currentTime, 0.08);
      engineGain.gain.setTargetAtTime(flying && !state.engineOut ? 0.028 + state.throttle * 0.05 : 0, ctx.currentTime, 0.1);
      windGain.gain.setTargetAtTime(flying ? Math.min(0.11, state.speed * 0.0012) : 0, ctx.currentTime, 0.15);
    },
    ring(centre) { tone(centre ? 1046 : 784, 0.22, "sine", 0.2); tone(centre ? 1568 : 1175, 0.3, "sine", 0.14); },
    clip() { tone(180, 0.2, "square", 0.14, -90); },
    drop() { tone(660, 0.16, "sine", 0.18); tone(990, 0.24, "sine", 0.16); },
    stallWarn() { tone(880, 0.12, "square", 0.07); },
    touchdown(smooth) { tone(smooth ? 320 : 140, 0.25, "sine", 0.2, -60); },
    crash() { tone(90, 0.7, "sawtooth", 0.3, -50); tone(55, 0.9, "square", 0.2, -20); },
    click() { tone(520, 0.06, "sine", 0.1); },
    fanfare() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.3, "triangle", 0.16), i * 110)); },
  };
}
