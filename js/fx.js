// Visual and audio flourishes: drifting background, confetti, sound effects, number count-up.
const { random: rnd, PI, sin, cos, min } = Math;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- background: drifting exam sheets, pencils and stars ---------- */
export function startBackground(cv) {
  const ctx = cv.getContext('2d'), items = [];
  let w = 0, h = 0, dpr = 1;
  const resize = () => { dpr = Math.min(2, devicePixelRatio || 1); w = innerWidth; h = innerHeight; cv.width = w * dpr; cv.height = h * dpr; };
  resize(); addEventListener('resize', resize);
  const kinds = ['sheet', 'sheet', 'pencil', 'star', 'star', 'check'];
  const spawn = y => ({ k: kinds[(rnd() * kinds.length) | 0], x: rnd() * w, y: y ?? h + 40, s: 0.6 + rnd() * 0.9, r: rnd() * PI * 2, vr: (rnd() - 0.5) * 0.4, vy: 8 + rnd() * 14, ph: rnd() * 9, a: 0.05 + rnd() * 0.08 });
  const n = Math.round(Math.min(26, (innerWidth * innerHeight) / 50000));
  for (let i = 0; i < n; i++) items.push(spawn(rnd() * h));
  let last = performance.now();
  const loop = t => {
    if (t - last < 31) { requestAnimationFrame(loop); return; } // slow drift: 30 fps is plenty
    const dt = Math.min(0.08, (t - last) / 1000); last = t;
    if (!document.body.classList.contains('noBg') && !document.hidden) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
      for (const o of items) {
        if (!reduced) { o.y -= o.vy * dt; o.r += o.vr * dt; o.x += sin(t / 2000 + o.ph) * 6 * dt; }
        if (o.y < -60) Object.assign(o, spawn());
        ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(o.r); ctx.scale(o.s, o.s); ctx.globalAlpha = o.a;
        drawThing(ctx, o.k); ctx.restore();
      }
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
function drawThing(c, k) {
  c.lineCap = 'round';
  if (k === 'sheet') {
    c.fillStyle = '#e9e4d8'; c.beginPath(); c.roundRect(-16, -21, 32, 42, 4); c.fill();
    c.strokeStyle = '#8c95a3'; c.lineWidth = 2.2; for (const y of [-11, -4, 3]) { c.beginPath(); c.moveTo(-9, y); c.lineTo(9, y); c.stroke(); }
    c.strokeStyle = '#2f9e5b'; c.lineWidth = 3; c.beginPath(); c.moveTo(-8, 11); c.lineTo(-4, 15); c.lineTo(4, 7); c.stroke();
  } else if (k === 'pencil') {
    c.fillStyle = '#f0c94a'; c.fillRect(-22, -4, 36, 8); c.fillStyle = '#e8b98f'; c.beginPath(); c.moveTo(14, -4); c.lineTo(24, 0); c.lineTo(14, 4); c.fill();
    c.fillStyle = '#ff8fa3'; c.fillRect(-28, -4, 6, 8);
  } else if (k === 'star') {
    c.fillStyle = '#f0c94a'; c.beginPath(); for (let i = 0; i < 10; i++) { const a = i * PI / 5 - PI / 2, r = i % 2 ? 5 : 12; c.lineTo(cos(a) * r, sin(a) * r); } c.fill();
  } else {
    c.strokeStyle = '#4fdc8a'; c.lineWidth = 5; c.beginPath(); c.moveTo(-10, 0); c.lineTo(-3, 8); c.lineTo(12, -9); c.stroke();
  }
}

/* ---------- confetti ---------- */
let cfx = null;
export function confetti(n = 140, colors = ['#f0c94a', '#4fdc8a', '#6d8ff0', '#ff6b7a', '#ffffff', '#ff9bd2']) {
  if (reduced) return;
  if (!cfx) { cfx = document.createElement('canvas'); cfx.className = 'confetti'; document.body.append(cfx); }
  const dpr = Math.min(2, devicePixelRatio || 1), W = innerWidth, H = innerHeight; cfx.width = W * dpr; cfx.height = H * dpr;
  const c = cfx.getContext('2d'), ps = [];
  for (let i = 0; i < n; i++) {
    const left = i % 2, a = (left ? -1 : 1) * (0.35 + rnd() * 0.6) - PI / 2 + (left ? 0 : 0), sp = 9 + rnd() * 9;
    ps.push({ x: left ? 0 : W, y: H * 0.75, vx: (left ? 1 : -1) * Math.abs(cos(a)) * sp, vy: -Math.abs(sin(a)) * sp * 1.25, r: rnd() * 6, vr: (rnd() - .5) * .4, w: 6 + rnd() * 6, h: 4 + rnd() * 5, col: colors[i % colors.length], t: 0 });
  }
  let last = performance.now();
  const loop = t => {
    const dt = Math.min(2, (t - last) / 16.7); last = t;
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
    let alive = 0;
    for (const p of ps) {
      p.vy += 0.32 * dt; p.vx *= 0.985; p.vy *= 0.985; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt; p.t += dt;
      if (p.y > H + 20) continue; alive++;
      c.save(); c.translate(p.x, p.y); c.rotate(p.r); c.scale(1, Math.abs(sin(p.t * 0.15)) + 0.2); c.fillStyle = p.col; c.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); c.restore();
    }
    if (alive) requestAnimationFrame(loop); else c.clearRect(0, 0, W, H);
  };
  requestAnimationFrame(loop);
}

/* ---------- count-up ---------- */
export function countUp(el, to, ms = 900, fmt = n => n) {
  const from = 0, t0 = performance.now();
  const step = t => { const k = min(1, (t - t0) / ms), e = 1 - (1 - k) ** 3; el.textContent = fmt(Math.round(from + (to - from) * e)); if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}

/* ---------- sound: everything synthesized with WebAudio ---------- */
let ac = null, master = null, noiseBuf = null, muted = localStorage.getItem('examhall-mute') === '1';
export const isMuted = () => muted;
export function setMuted(m) { muted = m; localStorage.setItem('examhall-mute', m ? '1' : '0'); if (m) stopAmbience(); }
function A() {
  if (!ac) {
    try { ac = new AudioContext(); } catch { return null; }
    master = ac.createGain(); master.gain.value = 0.9;
    const comp = ac.createDynamicsCompressor(); master.connect(comp).connect(ac.destination);
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = rnd() * 2 - 1;
  }
  if (ac.state === 'suspended') ac.resume();
  return ac;
}
const env = (g, t, a, d, v) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); };
// pitched tone
function tone(f, d = 0.15, type = 'sine', vol = 0.08, when = 0, slide = 0, pan = 0) {
  const a = A(); if (!a) return;
  const t = a.currentTime + when, o = a.createOscillator(), g = a.createGain(), p = a.createStereoPanner(); p.pan.value = pan;
  o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(f * slide, t + d);
  env(g, t, 0.005, d, vol); o.connect(g).connect(p).connect(master); o.start(t); o.stop(t + d + 0.05);
}
// filtered noise burst
function noise(d = 0.1, vol = 0.1, type = 'lowpass', f = 1000, q = 1, when = 0, f2 = 0, pan = 0, attack = 0.004) {
  const a = A(); if (!a) return;
  const t = a.currentTime + when, s = a.createBufferSource(), fl = a.createBiquadFilter(), g = a.createGain(), p = a.createStereoPanner();
  s.buffer = noiseBuf; s.loop = true; fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q; if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + d); p.pan.value = pan;
  env(g, t, attack, d, vol); s.connect(fl).connect(g).connect(p).connect(master); s.start(t, rnd()); s.stop(t + attack + d + 0.05);
}
let stepAlt = 0;
const SFX = {
  // ui
  click: () => tone(700, 0.05, 'triangle', 0.035),
  throw: () => { noise(0.35, 0.12, 'bandpass', 900, 1.2, 0, 2600); tone(300, 0.15, 'sine', 0.03, 0, 1.8); },
  puff: () => { noise(0.4, 0.12, 'lowpass', 700, 0.8, 0, 300); },
  pop: () => { tone(520, 0.07, 'triangle', 0.05, 0, 1.5); tone(900, 0.08, 'sine', 0.03, 0.04); },
  buy: () => { noise(0.05, 0.05, 'highpass', 4000); [1319, 1760, 2093].forEach((f, i) => tone(f, 0.18, 'square', 0.022, 0.05 + i * 0.07)); },
  equip: () => { noise(0.12, 0.06, 'bandpass', 1800, 2, 0, 600); tone(660, 0.1, 'triangle', 0.04, 0.05, 1.4); },
  coin: () => { tone(988, 0.07, 'square', 0.03); tone(1319, 0.3, 'square', 0.03, 0.07); },
  // movement
  step: (o = {}) => { const pan = o.pan || 0, v = o.vol ?? 0.11; stepAlt ^= 1; noise(0.06, v, 'lowpass', stepAlt ? 380 : 330, 1.2, 0, 0, pan); tone(stepAlt ? 85 : 75, 0.05, 'sine', v * 0.5, 0, 0.7, pan); },
  heel: (o = {}) => { const pan = o.pan || 0, v = o.vol ?? 0.1; stepAlt ^= 1; noise(0.035, v, 'bandpass', stepAlt ? 2600 : 2300, 4, 0, 0, pan); tone(stepAlt ? 420 : 380, 0.04, 'triangle', v * 0.35, 0, 0.6, pan); },
  roll: (o = {}) => { noise(0.2, (o.vol ?? 0.05), 'bandpass', 900, 3, 0, 700, o.pan || 0, 0.03); tone(60 + rnd() * 10, 0.18, 'sawtooth', 0.012, 0, 1, o.pan || 0); },
  // copying
  scratch: () => { const n = 2 + (rnd() * 3 | 0); for (let i = 0; i < n; i++) noise(0.03 + rnd() * 0.05, 0.035, 'bandpass', 3000 + rnd() * 2500, 6, i * 0.07); },
  copy: () => { noise(0.08, 0.05, 'highpass', 3000); tone(880, 0.09, 'triangle', 0.05, 0.02); tone(1320, 0.16, 'triangle', 0.045, 0.09); },
  done: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.2, 'triangle', 0.055, i * 0.08)),
  // tension
  beat: () => { tone(58, 0.12, 'sine', 0.22, 0, 0.6); tone(52, 0.14, 'sine', 0.18, 0.17, 0.6); },
  seen: () => { tone(330, 0.16, 'square', 0.035); tone(247, 0.24, 'square', 0.035, 0.14); noise(0.25, 0.04, 'bandpass', 1200, 2, 0, 400); },
  flag: () => { noise(0.03, 0.08, 'highpass', 5000); tone(1800, 0.03, 'square', 0.03, 0.01); noise(0.18, 0.04, 'bandpass', 3500, 3, 0.05, 2000); },
  // items
  snap: () => { noise(0.04, 0.35, 'highpass', 2500); tone(2400, 0.08, 'square', 0.05, 0, 0.4); noise(0.12, 0.25, 'lowpass', 300, 1, 0.01); tone(110, 0.15, 'sine', 0.2, 0.01, 0.5); for (let i = 0; i < 5; i++) tone(700 - i * 60, 0.06, 'triangle', 0.03 * (1 - i / 5), 0.08 + i * 0.06, 1.3); },
  trapSet: () => { tone(300, 0.06, 'square', 0.03, 0, 2); noise(0.05, 0.08, 'bandpass', 2000, 3, 0.04); tone(1500, 0.05, 'triangle', 0.04, 0.1); },
  alarm: () => { for (let i = 0; i < 6; i++) tone(i % 2 ? 660 : 990, 0.11, 'square', 0.03, i * 0.12); },
  smog: () => { tone(1800, 0.04, 'triangle', 0.05); noise(0.05, 0.06, 'highpass', 5000, 1, 0.02); tone(240, 0.08, 'square', 0.04, 0.25, 0.5); noise(0.15, 0.3, 'lowpass', 800, 1, 0.3); noise(2.2, 0.14, 'bandpass', 3500, 0.8, 0.32, 900, 0, 0.15); },
  gulp: () => { noise(0.12, 0.12, 'highpass', 3000, 1, 0, 6000); noise(0.06, 0.08, 'bandpass', 1500, 4, 0.05); [0.3, 0.6, 0.9].forEach(w => { tone(220, 0.09, 'sine', 0.12, w, 1.8); noise(0.05, 0.03, 'lowpass', 600, 2, w); }); tone(300, 0.3, 'sine', 0.05, 1.15, 2.5); },
  stun: () => { tone(1800, 0.04, 'triangle', 0.05); noise(0.04, 0.05, 'highpass', 5000, 1, 0.02); tone(900, 0.05, 'triangle', 0.04, 0.2); noise(0.35, 0.45, 'lowpass', 1800, 0.7, 0.35, 120); tone(70, 0.4, 'sine', 0.3, 0.35, 0.5); },
  stunHit: () => { noise(0.5, 0.5, 'lowpass', 2400, 0.7, 0, 100); tone(60, 0.5, 'sine', 0.35, 0, 0.5); tone(3600, 2.8, 'sine', 0.045, 0.15); tone(3620, 2.8, 'sine', 0.03, 0.15); },
  zoom: () => { noise(0.5, 0.06, 'bandpass', 400, 3, 0, 3000, 0, 0.2); tone(500, 0.3, 'sine', 0.03, 0.1, 2); },
  speed: () => { noise(0.4, 0.06, 'bandpass', 600, 2, 0, 4000, 0, 0.1); },
  // rounds
  bell: () => { for (let i = 0; i < 14; i++) { tone(1250 + rnd() * 30, 0.08, 'square', 0.025, i * 0.07); tone(2510, 0.06, 'sine', 0.015, i * 0.07); } tone(1250, 1.2, 'sine', 0.04, 1); },
  win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.28, 'triangle', 0.06, i * 0.1)),
  lose: () => [392, 349, 311, 262].forEach((f, i) => tone(f, 0.32, 'triangle', 0.05, i * 0.17)),
  tick: () => { noise(0.02, 0.08, 'highpass', 6000); tone(1500, 0.03, 'square', 0.02); },
};
export function sfx(name, o) { if (!muted) try { SFX[name]?.(o); } catch {} }

/* ambience: clock tick, paper rustles, the odd cough or sniff */
let amb = null;
export function startAmbience() {
  if (muted || amb) return;
  let n = 0;
  amb = setInterval(() => {
    if (muted || document.hidden) return;
    n++; noise(0.015, n % 2 ? 0.025 : 0.018, 'highpass', 5000, 1, 0, 0, 0.6);
    const r = rnd();
    if (r < 0.12) { const pan = rnd() * 2 - 1; noise(0.25 + rnd() * 0.2, 0.02, 'bandpass', 2500 + rnd() * 2000, 1.5, 0, 0, pan, 0.05); }
    else if (r < 0.14) { const pan = rnd() * 2 - 1; noise(0.12, 0.05, 'bandpass', 500, 2, 0, 300, pan); noise(0.1, 0.04, 'bandpass', 450, 2, 0.16, 280, pan); }
    else if (r < 0.16) { const pan = rnd() * 2 - 1; for (let i = 0; i < 6; i++) noise(0.03, 0.015, 'bandpass', 3500, 5, i * 0.09, 0, pan); }
  }, 1000);
}
export function stopAmbience() { clearInterval(amb); amb = null; }
