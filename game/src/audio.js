// Synthesized sound: engine hum, wind, ring chimes, warnings, thunder.
// No audio files — oscillators and filtered noise only.
let ctx = null, master = null, engine = null, engineGain = null, windGain = null, muted = false;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = muted ? 0 : 0.55; master.connect(ctx.destination);
  // engine: two detuned saws through a lowpass, pitch follows throttle
  engineGain = ctx.createGain(); engineGain.gain.value = 0;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520;
  engine = [ctx.createOscillator(), ctx.createOscillator()];
  engine[0].type = 'sawtooth'; engine[1].type = 'square';
  engine[0].frequency.value = 55; engine[1].frequency.value = 27.5;
  engine.forEach((o) => { o.connect(lp); o.start(); });
  lp.connect(engineGain); engineGain.connect(master);
  // wind: looped noise through a bandpass, gain follows airspeed
  const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const noise = ctx.createBufferSource(); noise.buffer = buf; noise.loop = true;
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = 0.6;
  windGain = ctx.createGain(); windGain.gain.value = 0;
  noise.connect(bp); bp.connect(windGain); windGain.connect(master); noise.start();
}

export function setMuted(m) { muted = m; if (master) master.gain.value = m ? 0 : 0.55; }

export function updateAudio(g) {
  if (!ctx || !engine) return;
  const p = g.plane, flying = g.screen === 'fly';
  const rpm = flying ? 48 + p.throttle * 95 : 0;
  engine[0].frequency.setTargetAtTime(rpm, ctx.currentTime, 0.08);
  engine[1].frequency.setTargetAtTime(rpm / 2 + 1.5, ctx.currentTime, 0.08);
  engineGain.gain.setTargetAtTime(flying ? 0.05 + p.throttle * 0.11 : 0, ctx.currentTime, 0.1);
  windGain.gain.setTargetAtTime(flying ? Math.min(0.16, p.speed / 620) : 0, ctx.currentTime, 0.15);
}

function tone(freq, t0, dur, type = 'sine', gain = 0.16, slideTo = null) {
  if (!ctx) return;
  const o = ctx.createOscillator(), gn = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, ctx.currentTime + t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + t0 + dur);
  gn.gain.setValueAtTime(0, ctx.currentTime + t0);
  gn.gain.linearRampToValueAtTime(gain, ctx.currentTime + t0 + 0.015);
  gn.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t0 + dur);
  o.connect(gn); gn.connect(master); o.start(ctx.currentTime + t0); o.stop(ctx.currentTime + t0 + dur + 0.05);
}

export function playEvent(kind) {
  if (!ctx) return;
  if (kind === 'ring') { tone(880, 0, 0.22, 'sine', 0.18); tone(1174, 0.07, 0.26, 'sine', 0.18); tone(1568, 0.14, 0.4, 'sine', 0.16); }
  else if (kind === 'takeoff') { tone(392, 0, 0.3, 'triangle', 0.14); tone(587, 0.12, 0.42, 'triangle', 0.14); }
  else if (kind === 'warn') { tone(1244, 0, 0.13, 'square', 0.07); tone(1244, 0.18, 0.13, 'square', 0.07); }
  else if (kind === 'thud') { tone(74, 0, 0.32, 'sine', 0.34, 38); }
  else if (kind === 'crash') { tone(120, 0, 0.9, 'sawtooth', 0.26, 30); tone(58, 0.05, 1.1, 'sine', 0.4, 26); }
  else if (kind === 'landed') { [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.13, 0.5, 'triangle', 0.17)); }
  else if (kind === 'click') { tone(660, 0, 0.07, 'triangle', 0.1); }
  else if (kind === 'gear') { tone(220, 0, 0.16, 'square', 0.06, 160); }
}
