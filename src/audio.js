// Small synthesised soundscape, no audio files needed.
let ctx, master, rain, murmur, engine, engGain, noiseBuf;
export function start() {
  if (ctx) { ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  ctx = new AC(); master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const loop = (type, f, q) => { const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = ctx.createGain(); g.gain.value = 0; s.connect(fl).connect(g).connect(master); s.start(); return g; };
  rain = loop('highpass', 2600, 0.3); murmur = loop('bandpass', 420, 1.2);
  engine = ctx.createOscillator(); engine.type = 'sawtooth'; engine.frequency.value = 45; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 260; engGain = ctx.createGain(); engGain.gain.value = 0; engine.connect(lp).connect(engGain).connect(master); engine.start();
}
const to = (p, v, t = 0.4) => p && p.setTargetAtTime(v, ctx.currentTime, t);
export function place(where) { if (!ctx) return; to(rain.gain, where === 'street' ? 0.07 : 0.012); to(murmur.gain, where === 'bar' ? 0.16 : 0.0); }
export function motor(on, v = 0) { if (!ctx) return; to(engGain.gain, on ? 0.13 + Math.abs(v) * 0.006 : 0, 0.08); to(engine.frequency, 42 + (Math.abs(v) % 7) * 9 + Math.abs(v) * 3, 0.06); }
export function pause() { if (ctx) ctx.suspend(); }
function burst(f, dur, gain, type = 'bandpass', q = 1) { if (!ctx) return; const s = ctx.createBufferSource(); s.buffer = noiseBuf; const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = ctx.createGain(), t = ctx.currentTime; g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(fl).connect(g).connect(master); s.start(t, Math.random()); s.stop(t + dur); }
function tone(f0, f1, dur, gain, type = 'sine', when = 0) { if (!ctx) return; const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + when; o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.02); }
export const step = (run) => burst(run ? 900 : 700, 0.07, run ? 0.3 : 0.18, 'bandpass', 0.8);
export const sip = () => { tone(210 + Math.random() * 60, 430, 0.09, 0.28); burst(1800, 0.05, 0.05); };
export const beep = (hi) => tone(hi ? 990 : 520, hi ? 990 : 520, hi ? 0.35 : 0.12, 0.2, 'triangle');
export const clink = () => { tone(2900, 2850, 0.5, 0.12); tone(4300, 4250, 0.35, 0.06); };
export const door = () => { burst(240, 0.25, 0.5, 'lowpass'); };
export const crash = () => { burst(500, 0.4, 0.6, 'lowpass'); burst(3000, 0.2, 0.15); };
export const win = () => [523, 659, 784, 1046].forEach((f, i) => tone(f, f, 0.3, 0.16, 'triangle', i * 0.1));
