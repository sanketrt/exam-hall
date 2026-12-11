import { CELL, BOARD } from './sim.js';
import { bodyColor, drawHead, drawBody, drawDesk, SMOG_SECS as SMOG_T, SMOG_LINGER, STUN_SECS, BLAST, throwPath } from './looks.js';
const { PI, cos, sin, max, min } = Math;
let dark = null;

export function camera(L, cw, ch) {
  const pad = 8, sc = min((cw - 2 * pad) / L.W, (ch - 2 * pad) / L.H);
  return { sc, ox: (cw - L.W * sc) / 2, oy: (ch - L.H * sc) / 2 };
}
// Phones in landscape: zoom in so the room fills the screen, and glide along with the player (a minimap shows the rest).
function follow(canvas, L, cw, ch, f, time) {
  const fit = min((cw - 16) / L.W, (ch - 16) / L.H), sc = max(fit, min(cw * 0.9 / L.W, ch / (L.H * 0.5))), M = 16;
  const axis = (span, view, p) => span + 2 * M <= view ? (view - span) / 2 : min(M, max(view - span - M, view / 2 - p));
  const tx = axis(L.W * sc, cw, f.x * sc), ty = axis(L.H * sc, ch, f.y * sc);
  let c = canvas._cam;
  if (!c || c.sc !== sc || c.L !== L) c = canvas._cam = { sc, L, x: tx, y: ty, t: time };
  const k = 1 - Math.exp(-max(0, min(0.1, time - c.t)) * 7); c.x += (tx - c.x) * k; c.y += (ty - c.y) * k; c.t = time;
  return { sc, ox: c.x, oy: c.y };
}
export const toWorld = (cam, px, py) => [(px - cam.ox) / cam.sc, (py - cam.oy) / cam.sc];

const LAYERS = [[1, 1]];
function torch(c, T, S, rad, rgb, k, far) {
  for (const [w, a] of LAYERS) {
    const g = c.createRadialGradient(T.x, T.y, 0, T.x, T.y, rad);
    g.addColorStop(0, `rgba(${rgb},${a * k})`); g.addColorStop(0.15, `rgba(${rgb},${a * k})`); g.addColorStop(1, `rgba(${rgb},${a * k * far})`);
    cone(c, T, S, rad, w); c.fillStyle = g; c.fill();
  }
}
function cone(ctx, T, S, rad, w = 1) {
  const h = S.angle / 2 * PI / 180 * w;
  ctx.beginPath(); ctx.moveTo(T.x, T.y); ctx.arc(T.x, T.y, rad, T.aim - h, T.aim + h); ctx.closePath();
}

export function person(ctx, s, time, me) {
  const kind = s.teacher ? 'teacher' : 'student';
  const bob = s.walking ? sin(time * 14 + s.num) * 0.03 : 0;
  ctx.save(); ctx.translate(s.x, s.y + bob);
  if (me) { ctx.beginPath(); ctx.arc(0, 0, 0.42, 0, 2 * PI); ctx.strokeStyle = typeof me === 'string' ? me : '#fff'; ctx.lineWidth = typeof me === 'string' ? 0.09 : 0.06; ctx.stroke(); }
  if (s.flagged) { ctx.beginPath(); ctx.arc(0, 0, 0.46, 0, 2 * PI); ctx.strokeStyle = '#ff5468'; ctx.lineWidth = 0.08; ctx.stroke(); }
  ctx.beginPath(); ctx.ellipse(0.05, 0.08, 0.32, 0.3, 0, 0, 2 * PI); ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fill();
  ctx.beginPath(); ctx.arc(0, 0, 0.3, 0, 2 * PI); ctx.fillStyle = s.topper ? '#e9c443' : bodyColor(kind, s.look) || (s.teacher ? '#2f9e5b' : '#4f72c9'); ctx.fill();
  ctx.lineWidth = 0.03; ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.stroke();
  drawBody(ctx, kind, s.look, s.face);
  const f = s.face, hx = cos(f) * 0.06, hy = sin(f) * 0.06;
  ctx.beginPath(); ctx.arc(hx, hy, 0.18, 0, 2 * PI); ctx.fillStyle = '#3a2a20'; ctx.fill();
  const fx = hx + cos(f) * 0.07, fy = hy + sin(f) * 0.07;
  ctx.beginPath(); ctx.arc(fx, fy, 0.12, 0, 2 * PI); ctx.fillStyle = '#e8b98f'; ctx.fill();
  for (const e of [-0.6, 0.6]) { ctx.beginPath(); ctx.arc(fx + cos(f + e) * 0.07, fy + sin(f + e) * 0.07, 0.022, 0, 2 * PI); ctx.fillStyle = '#222'; ctx.fill(); }
  drawHead(ctx, kind, s.look, f, hx, hy);
  if (s.writing || s.copying) {
    const w = sin(time * 18 + s.num) * 0.05;
    ctx.save(); ctx.translate(0.2 + w, -0.28); ctx.rotate(0.6);
    ctx.fillStyle = '#f5d04c'; ctx.fillRect(-0.025, -0.16, 0.05, 0.22);
    ctx.fillStyle = '#333'; ctx.beginPath(); ctx.moveTo(-0.025, 0.06); ctx.lineTo(0.025, 0.06); ctx.lineTo(0, 0.11); ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

const RP = 40; // margin around the cached room for its drop shadow
function roomLayer(g, L, sc, dpr) {
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, g.canvas.width, g.canvas.height);
  g.setTransform(sc * dpr, 0, 0, sc * dpr, RP * dpr, RP * dpr);
  g.save(); g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 30; g.fillStyle = '#6b5236'; g.fillRect(0, 0, L.W, L.H); g.restore();
  g.strokeStyle = '#2e2216'; g.lineWidth = 0.18; g.strokeRect(-0.09, -0.09, L.W + 0.18, L.H + 0.18);
  for (let i = 0, y = 0; y < L.H; i++, y += 0.5) {
    const h = ((i * 73) % 11) / 11; g.fillStyle = `rgba(${h > .5 ? '255,230,190' : '0,0,0'},${0.025 + (h % .5) * 0.06})`; g.fillRect(0, y, L.W, 0.5);
    g.fillStyle = 'rgba(0,0,0,.14)'; g.fillRect(0, y, L.W, 0.025);
    for (let x = ((i * 37) % 7) * 0.55; x < L.W; x += 3.1 + ((i * 13 + x * 7) % 5) * 0.3) g.fillRect(x, y, 0.025, 0.5);
  }
  const vg = g.createRadialGradient(L.W / 2, L.H / 2, Math.min(L.W, L.H) * 0.3, L.W / 2, L.H / 2, Math.max(L.W, L.H) * 0.75);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.28)'); g.fillStyle = vg; g.fillRect(0, 0, L.W, L.H);
  g.fillStyle = '#1f3d2b'; g.fillRect(1, 0, L.W - 2, BOARD); g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(1, BOARD - 0.06, L.W - 2, 0.06);
  const td = L.tdesk; g.fillStyle = '#4a321c'; g.fillRect(td.x, td.y, td.w, td.h);
  for (const d of L.desks) {
    g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(d.x + 0.06, d.y + 0.1, d.w, d.h);
    g.fillStyle = '#b08a5a'; g.fillRect(d.x, d.y, d.w, d.h); g.fillStyle = '#c29b69'; g.fillRect(d.x, d.y, d.w, 0.07); g.fillStyle = '#8f6c42'; g.fillRect(d.x, d.y + d.h - 0.05, d.w, 0.05);
    g.fillStyle = '#efe9dc'; g.fillRect(d.x + 0.4, d.y + 0.12, 0.4, 0.3); g.fillStyle = 'rgba(90,100,120,.35)'; for (let k = 0; k < 3; k++) g.fillRect(d.x + 0.45, d.y + 0.18 + k * 0.08, 0.28 - k * 0.05, 0.02);
  }
}
export function draw(canvas, v, time) {
  const dpr = Math.min(2, window.devicePixelRatio || 1), cw = canvas.clientWidth, ch = canvas.clientHeight; // >2x costs pixels nobody can see
  if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) { canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr); }
  const ctx = canvas.getContext('2d'), { L, S } = v, cam = v.follow ? follow(canvas, L, cw, ch, v.follow, time) : camera(L, cw, ch), teach = v.role === 'teacher';
  cam.ox = Math.round(cam.ox * dpr) / dpr; cam.oy = Math.round(cam.oy * dpr) / dpr; // whole device pixels, so the cached room lines up
  // The room itself (floor, planks, vignette, board, desks) never changes mid-exam: draw it once at this zoom, then copy it each frame.
  let st = canvas._room;
  const rk = `${cam.sc}/${dpr}`;
  if (!st || st.key !== rk || st.L !== L) {
    st = canvas._room = st || { c: document.createElement('canvas') };
    st.key = rk; st.L = L; st.c.width = Math.ceil((L.W * cam.sc + 2 * RP) * dpr); st.c.height = Math.ceil((L.H * cam.sc + 2 * RP) * dpr);
    roomLayer(st.c.getContext('2d'), L, cam.sc, dpr);
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#0b0d11'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(st.c, Math.round((cam.ox - RP) * dpr), Math.round((cam.oy - RP) * dpr));
  ctx.setTransform(cam.sc * dpr, 0, 0, cam.sc * dpr, cam.ox * dpr, cam.oy * dpr);
  const T = v.teacher, rad = S.range * CELL;
  if (!teach) { ctx.save(); ctx.beginPath(); ctx.rect(0, 0, L.W, L.H); ctx.clip(); torch(ctx, T, S, rad, '70,230,120', 0.24, 0.3); cone(ctx, T, S, rad); ctx.strokeStyle = 'rgba(70,230,120,.55)'; ctx.lineWidth = 0.05; ctx.stroke(); ctx.restore(); }
  if (v.seat) {
    const me = v.students.find(s => s.me), away = !me || Math.hypot(me.x - v.seat.x, me.y - v.seat.y) > 0.5;
    ctx.save(); ctx.setLineDash([0.12, 0.1]); ctx.lineDashOffset = -time * 0.3;
    ctx.beginPath(); ctx.arc(v.seat.x, v.seat.y, 0.42, 0, 2 * PI); ctx.strokeStyle = away ? `rgba(240,201,74,${0.6 + 0.4 * sin(time * 5)})` : 'rgba(240,201,74,.5)'; ctx.lineWidth = 0.06; ctx.stroke();
    ctx.restore();
  }
  const ring = v.danger === 2 ? `rgba(255,77,94,${0.7 + 0.3 * sin(time * 12)})` : v.danger === 1 ? '#ffb347' : true;
  for (const [x, y, item] of v.deskItems || []) drawDesk(ctx, item, x, y);
  const trapAt = (x, y, shut, a) => {
    // classic spring mousetrap from above: wooden board, coil across the middle, brass trigger, U-shaped snap bar
    ctx.save(); ctx.translate(x, y); ctx.rotate(-0.2); ctx.globalAlpha = a;
    const w = 0.42, h = 0.62, rr = (X, Y, W, H, r) => { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(X, Y, W, H, r) : ctx.rect(X, Y, W, H); };
    ctx.fillStyle = 'rgba(0,0,0,.35)'; rr(-w / 2 + 0.03, -h / 2 + 0.05, w, h, 0.05); ctx.fill();
    ctx.fillStyle = '#c99250'; rr(-w / 2, -h / 2, w, h, 0.05); ctx.fill();
    ctx.strokeStyle = 'rgba(140,90,40,.6)'; ctx.lineWidth = 0.015;
    for (const gx of [-0.12, 0.02, 0.13]) { ctx.beginPath(); ctx.moveTo(gx, -h / 2 + 0.04); ctx.quadraticCurveTo(gx + 0.03, 0, gx - 0.01, h / 2 - 0.04); ctx.stroke(); }
    ctx.fillStyle = '#e3bf55'; rr(-0.08, 0.13, 0.16, 0.11, 0.02); ctx.fill();
    ctx.strokeStyle = '#7b828e'; ctx.lineWidth = 0.035; ctx.beginPath(); ctx.moveTo(-w / 2 + 0.02, 0.02); ctx.lineTo(w / 2 - 0.02, 0.02); ctx.stroke();
    ctx.lineWidth = 0.02; ctx.strokeStyle = '#c4cad4'; for (const cx of [-0.15, -0.11, 0.11, 0.15]) { ctx.beginPath(); ctx.ellipse(cx, 0.02, 0.03, 0.045, 0, 0, 2 * PI); ctx.stroke(); }
    ctx.strokeStyle = '#e4e8ef'; ctx.lineWidth = 0.035; ctx.lineJoin = 'round'; ctx.beginPath();
    if (shut) { ctx.moveTo(-0.15, 0.02); ctx.lineTo(-0.15, 0.27); ctx.lineTo(0.15, 0.27); ctx.lineTo(0.15, 0.02); } // snapped down over the trigger
    else { ctx.moveTo(-0.15, 0.02); ctx.lineTo(-0.15, -0.27); ctx.lineTo(0.15, -0.27); ctx.lineTo(0.15, 0.02); ctx.moveTo(0, -0.27); ctx.lineTo(0, 0.15); } // cocked, held by the wire
    ctx.stroke(); ctx.restore();
  };
  if (!teach) for (const [x, y] of v.traps || []) trapAt(x, y, false, 0.55);
  const meS = v.students.find(s => s.me);
  if (meS && v.trail?.length) {
    const fade = v.boost > 0 ? min(1, v.boost / 1.5) : 0.5;
    v.trail.forEach(([x, y], i) => { if (i === 0) return; ctx.globalAlpha = fade * 0.32 * (1 - i / v.trail.length); ctx.beginPath(); ctx.arc(x, y, 0.3 * (1 - i * 0.04), 0, 2 * PI); ctx.fillStyle = '#ffd84a'; ctx.fill(); });
    ctx.globalAlpha = 1;
  }
  if (meS && v.boost > 0) {
    const fade = min(1, v.boost / 1.5), pr = 0.62 + sin(time * 14) * 0.05;
    const g = ctx.createRadialGradient(meS.x, meS.y, 0.2, meS.x, meS.y, pr);
    g.addColorStop(0, `rgba(255,220,80,${0.55 * fade})`); g.addColorStop(1, 'rgba(255,220,80,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(meS.x, meS.y, pr, 0, 2 * PI); ctx.fill();
    for (let k = 0; k < 6; k++) { const an = time * 5 + k * PI / 3, rr = 0.48 + sin(time * 9 + k) * 0.06; ctx.beginPath(); ctx.arc(meS.x + cos(an) * rr, meS.y + sin(an) * rr, 0.035, 0, 2 * PI); ctx.fillStyle = `rgba(255,236,140,${0.9 * fade})`; ctx.fill(); }
  }
  for (const s of v.students) person(ctx, s, time, s.me && !v.out && ring);
  if (v.copyFrom) {
    const me = v.students.find(s => s.me);
    if (me) {
      const [sx, sy] = v.copyFrom; ctx.save(); ctx.setLineDash([0.08, 0.16]); ctx.lineDashOffset = -time * 1.2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(me.x, me.y); ctx.strokeStyle = 'rgba(240,201,74,.75)'; ctx.lineWidth = 0.06; ctx.stroke(); ctx.restore();
      for (let k = 0; k < 3; k++) { const f = (time * 0.9 + k / 3) % 1, px = sx + (me.x - sx) * f, py = sy + (me.y - sy) * f - sin(f * PI) * 0.35;
        ctx.save(); ctx.translate(px, py); ctx.rotate(time * 3 + k); ctx.globalAlpha = sin(f * PI); ctx.fillStyle = '#fff8e0'; ctx.fillRect(-0.07, -0.09, 0.14, 0.18); ctx.restore(); }
    }
  }
  if (v.copyFrac > 0) {
    const me = v.students.find(s => s.me);
    if (me) { ctx.beginPath(); ctx.arc(me.x, me.y, 0.55, -PI / 2, -PI / 2 + 2 * PI * min(1, v.copyFrac)); ctx.strokeStyle = '#f0c94a'; ctx.lineWidth = 0.1; ctx.lineCap = 'round'; ctx.stroke(); ctx.lineCap = 'butt'; }
  }
  if (v.aimNade && meS && !v.out) { // where a grenade would land from here, green if the teacher is in the blast
    const to = throwPath(L, meS.x, meS.y, v.throwAim ?? meS.face ?? -PI / 2, T.x, T.y), ok = Math.hypot(T.x - to.x, T.y - to.y) <= BLAST, col = ok ? '90,230,130' : '255,255,255';
    ctx.save(); ctx.setLineDash([0.12, 0.14]); ctx.lineDashOffset = -time * 0.8; ctx.lineWidth = 0.05; ctx.strokeStyle = `rgba(${col},${ok ? 0.75 : 0.28})`;
    const mx = (meS.x + to.x) / 2, my = (meS.y + to.y) / 2 - Math.hypot(to.x - meS.x, to.y - meS.y) * 0.25;
    ctx.beginPath(); ctx.moveTo(meS.x, meS.y); ctx.quadraticCurveTo(mx, my, to.x, to.y); ctx.stroke();
    ctx.beginPath(); ctx.arc(to.x, to.y, BLAST, 0, 2 * PI); ctx.fillStyle = `rgba(${col},${ok ? 0.12 : 0.04})`; ctx.fill(); ctx.stroke(); ctx.restore();
  }
  person(ctx, { x: T.x, y: T.y, face: T.aim, teacher: true, num: 0, look: v.tlook }, time, teach);
  for (const [, k, x0, y0, x1, y1, f] of v.nades || []) { // grenade in flight: an arc with a spinning can
    const x = x0 + (x1 - x0) * f, y = y0 + (y1 - y0) * f - sin(f * PI) * 0.9;
    ctx.beginPath(); ctx.ellipse(x0 + (x1 - x0) * f, y0 + (y1 - y0) * f + 0.1, 0.14, 0.07, 0, 0, 2 * PI); ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.fill();
    ctx.save(); ctx.translate(x, y); ctx.rotate(time * 14); ctx.fillStyle = k ? '#dfe3ea' : '#6f8a4a'; ctx.fillRect(-0.09, -0.13, 0.18, 0.26); ctx.fillStyle = '#333'; ctx.fillRect(-0.05, -0.18, 0.1, 0.06); ctx.restore();
  }
  for (const [, k, x, y, hit, rem] of v.blasts || []) { // burst where it landed; a miss just puffs
    const f = 1 - rem / 1.2, a = max(0, 1 - f);
    ctx.beginPath(); ctx.arc(x, y, 0.2 + f * BLAST, 0, 2 * PI); ctx.strokeStyle = k ? `rgba(255,250,220,${a})` : `rgba(200,203,210,${a})`; ctx.lineWidth = 0.12 * a + 0.02; ctx.stroke();
    if (!hit) { const g = ctx.createRadialGradient(x, y, 0, x, y, 0.5 + f * BLAST * 0.8); g.addColorStop(0, `rgba(190,193,200,${a * 0.5})`); g.addColorStop(1, 'rgba(190,193,200,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 0.5 + f * BLAST * 0.8, 0, 2 * PI); ctx.fill(); }
  }
  if (teach) {
    if (!dark) dark = document.createElement('canvas');
    // the darkness is a soft mask, so half resolution looks the same and fills a quarter of the pixels
    const dw = Math.ceil(canvas.width / 2), dh = Math.ceil(canvas.height / 2), hk = dpr / 2;
    if (dark.width !== dw || dark.height !== dh) { dark.width = dw; dark.height = dh; }
    const dc = dark.getContext('2d');
    dc.setTransform(1, 0, 0, 1, 0, 0); dc.globalCompositeOperation = 'source-over'; dc.clearRect(0, 0, dark.width, dark.height);
    dc.fillStyle = 'rgba(0,0,0,.93)'; dc.fillRect(0, 0, dark.width, dark.height);
    dc.setTransform(cam.sc * hk, 0, 0, cam.sc * hk, cam.ox * hk, cam.oy * hk); dc.globalCompositeOperation = 'destination-out'; dc.save(); dc.beginPath(); dc.rect(0, 0, L.W, L.H); dc.clip();
    torch(dc, T, S, rad, '0,0,0', 1, 0.5); dc.fillStyle = '#000'; dc.beginPath(); dc.arc(T.x, T.y, 0.7, 0, 2 * PI); dc.fill(); dc.restore();
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = true; ctx.drawImage(dark, 0, 0, canvas.width, canvas.height);
    ctx.setTransform(cam.sc * dpr, 0, 0, cam.sc * dpr, cam.ox * dpr, cam.oy * dpr);
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, L.W, L.H); ctx.clip(); cone(ctx, T, S, rad); ctx.strokeStyle = 'rgba(70,230,120,.12)'; ctx.lineWidth = 0.04; ctx.stroke(); ctx.restore();
  }
  if (v.smogT != null) {
    // timeline: burst in (0.35s), hold, then from 1.2s before the end drift outward and thin out through the linger
    const t = v.smogT, fadeFrom = SMOG_T - 1.2, fadeLen = 1.2 + SMOG_LINGER;
    const a = min(1, t / 0.35) * (t > fadeFrom ? max(0, 1 - (t - fadeFrom) / fadeLen) ** 1.3 : 1) * (teach ? 0.8 : 0.6);
    const grow = 0.35 + 0.65 * min(1, t / 0.5) ** 0.5 + max(0, t - fadeFrom) * 0.45, drift = max(0, t - fadeFrom) * 0.9;
    for (let i = 0; i < 16; i++) {
      const ang = i * 2.4 + time * 0.4 * (i % 2 ? 1 : -1), r = (0.4 + (i % 5) * 0.45 + sin(time * 1.3 + i) * 0.2) * grow + drift * (0.6 + (i % 3) * 0.3);
      const pr = (0.9 + (i % 3) * 0.35) * grow;
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, pr);
      g.addColorStop(0, `rgba(196,199,206,${a * 0.42})`); g.addColorStop(0.65, `rgba(185,188,196,${a * 0.3})`); g.addColorStop(1, 'rgba(185,188,196,0)');
      ctx.save(); ctx.translate(T.x + cos(ang) * r, T.y + sin(ang) * r * 0.8); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, pr, 0, 2 * PI); ctx.fill(); ctx.restore();
    }
    if (teach) { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = `rgba(150,152,160,${a * 0.4})`; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.restore(); }
  }
  if (v.stunT != null) {
    const t = v.stunT;
    // burst: expanding ring + flash at the teacher for everyone
    if (t < 0.6) { const k = t / 0.6; ctx.beginPath(); ctx.arc(T.x, T.y, 0.3 + k * 4, 0, 2 * PI); ctx.strokeStyle = `rgba(255,250,220,${(1 - k) * 0.9})`; ctx.lineWidth = 0.25 * (1 - k) + 0.03; ctx.stroke();
      const g = ctx.createRadialGradient(T.x, T.y, 0, T.x, T.y, 3); g.addColorStop(0, `rgba(255,255,240,${(1 - k) * 0.9})`); g.addColorStop(1, 'rgba(255,255,240,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(T.x, T.y, 3, 0, 2 * PI); ctx.fill(); }
    // dizzy stars circling the teacher's head while frozen
    const sa = t < STUN_SECS ? min(1, t / 0.3) : max(0, 1 - (t - STUN_SECS) / 0.8);
    for (let k = 0; k < 4; k++) {
      const an = time * 4 + k * PI / 2, sx = T.x + cos(an) * 0.5, sy = T.y - 0.15 + sin(an) * 0.22;
      ctx.save(); ctx.translate(sx, sy); ctx.rotate(time * 6); ctx.globalAlpha = sa; ctx.fillStyle = '#ffe36e'; ctx.beginPath();
      for (let i = 0; i < 10; i++) { const a = i * PI / 5, r = i % 2 ? 0.05 : 0.12; ctx.lineTo(cos(a) * r, sin(a) * r); } ctx.fill(); ctx.restore();
    }
    ctx.globalAlpha = 1;
    if (teach) { // white-out that eases back to normal
      const w = t < STUN_SECS ? (t < 1 ? 0.95 - t * 0.25 : 0.7 * (1 - (t - 1) / (STUN_SECS - 1)) + 0.05) : max(0, 0.05 * (1 - (t - STUN_SECS) / 0.8));
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = `rgba(255,252,240,${max(0, w)})`; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.restore();
    }
  }
  if (teach) for (const [x, y] of v.traps || []) trapAt(x, y, false, 0.8);
  for (const [x, y, rem] of v.alarms || []) {
    const ph = (time * 2.2) % 1;
    ctx.beginPath(); ctx.arc(x, y, 0.5 + ph * 1.6, 0, 2 * PI); ctx.strokeStyle = `rgba(255,84,104,${(1 - ph) * 0.9})`; ctx.lineWidth = 0.12; ctx.stroke();
    trapAt(x, y, true, min(1, rem));
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const fs = max(10, min(14, cam.sc * 0.32)); ctx.font = `600 ${fs}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
  const label = (txt, x, y, col) => { const px = cam.ox + x * cam.sc, py = cam.oy + (y - 0.42) * cam.sc; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.strokeText(txt, px, py); ctx.fillStyle = col; ctx.fillText(txt, px, py); };
  for (const s of v.students) {
    if (teach) label('#' + s.num, s.x, s.y, s.flagged ? '#ff7a88' : '#e6e6e6');
    else if (s.me) label(v.out ? 'your stand-in' : v.trapped > 0 ? `TRAPPED ${v.trapped.toFixed(1)}s` : 'you', s.x, s.y, v.out ? '#9fe8bd' : v.trapped > 0 ? '#ff7a88' : '#fff');
    else if (s.name) label(s.out ? `${s.name} ✓ left` : `${s.name} ${s.known}/${S.questions}`, s.x, s.y, s.out ? '#9fe8bd' : '#bcd0ff');
  }
  if (!teach) label(v.teacherName + ' (teacher)', T.x, T.y, '#8ef0b0');
  for (const f of v.floats || []) {
    const k = f.t / 1.4, px = cam.ox + f.x * cam.sc, py = cam.oy + (f.y - 0.9) * cam.sc - k * 50, sc = k < 0.15 ? 0.6 + k / 0.15 * 0.6 : 1.2 - min(0.2, (k - 0.15));
    ctx.save(); ctx.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1; ctx.translate(px, py); ctx.scale(sc, sc);
    ctx.font = `800 ${fs + 6}px Fredoka, system-ui, sans-serif`; ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(0,0,0,.8)'; ctx.strokeText(f.txt, 0, 0); ctx.fillStyle = '#ffe36e'; ctx.fillText(f.txt, 0, 0); ctx.restore();
  }
  const me = v.prompt && v.students.find(s => s.me);
  if (me) {
    const px = cam.ox + me.x * cam.sc, py = cam.oy + (me.y - 0.42) * cam.sc - fs - 8 + sin(time * 4) * 2;
    ctx.font = `700 ${fs}px system-ui, sans-serif`; const w = ctx.measureText(v.prompt).width + 18, h = fs + 10;
    ctx.fillStyle = '#f0c94a'; ctx.beginPath(); ctx.roundRect(px - w / 2, py - h, w, h, h / 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(px - 5, py); ctx.lineTo(px + 5, py); ctx.lineTo(px, py + 5); ctx.fill();
    ctx.fillStyle = '#17150c'; ctx.textBaseline = 'middle'; ctx.fillText(v.prompt, px, py - h / 2 + 1);
  }
  return cam;
}

// Minimap for the zoomed phone view: the whole room, the teacher's dot and vision cone, you, and the part on screen.
export function minimap(canvas, v, cam, cw, ch) {
  const dpr = Math.min(2, window.devicePixelRatio || 1), w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
  const { L, S } = v, T = v.teacher, g = canvas.getContext('2d'), pad = 4, k = min((w - 2 * pad) / L.W, (h - 2 * pad) / L.H);
  const ox = (w - L.W * k) / 2, oy = (h - L.H * k) / 2, px = 1 / k;
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, canvas.width, canvas.height);
  g.setTransform(k * dpr, 0, 0, k * dpr, ox * dpr, oy * dpr);
  g.fillStyle = '#5a4430'; g.fillRect(0, 0, L.W, L.H);
  g.fillStyle = '#1f3d2b'; g.fillRect(1, 0, L.W - 2, BOARD * 1.5);
  g.fillStyle = 'rgba(0,0,0,.28)'; for (const d of L.desks) g.fillRect(d.x, d.y, d.w, d.h);
  g.save(); g.beginPath(); g.rect(0, 0, L.W, L.H); g.clip();
  cone(g, T, S, S.range * CELL); g.fillStyle = 'rgba(70,230,120,.38)'; g.fill(); g.strokeStyle = 'rgba(120,255,160,.8)'; g.lineWidth = px; g.stroke();
  g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 1.2 * px; g.strokeRect(-cam.ox / cam.sc, -cam.oy / cam.sc, cw / cam.sc, ch / cam.sc);
  g.restore();
  const dot = (x, y, r, fill, ring) => { g.beginPath(); g.arc(x, y, r * px, 0, 2 * PI); g.fillStyle = fill; g.fill(); g.lineWidth = 1.5 * px; g.strokeStyle = ring; g.stroke(); };
  const me = v.role === 'teacher' ? null : v.students.find(s => s.me);
  dot(T.x, T.y, v.role === 'teacher' ? 5 : 4, '#3fd27a', v.role === 'teacher' ? '#fff' : '#0b1a10');
  if (me) dot(me.x, me.y, 4.5, '#f0c94a', '#fff');
}
