import { CELL, BOARD } from './sim.js';
import { bodyColor, drawHead, drawBody, drawDesk, SMOG_SECS as SMOG_T } from './looks.js';
const { PI, cos, sin, max, min } = Math;
let dark = null;

export function camera(L, cw, ch) {
  const pad = 8, sc = min((cw - 2 * pad) / L.W, (ch - 2 * pad) / L.H);
  return { sc, ox: (cw - L.W * sc) / 2, oy: (ch - L.H * sc) / 2 };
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

export function draw(canvas, v, time) {
  const dpr = window.devicePixelRatio || 1, cw = canvas.clientWidth, ch = canvas.clientHeight;
  if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) { canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr); }
  const ctx = canvas.getContext('2d'), { L, S } = v, cam = camera(L, cw, ch), teach = v.role === 'teacher';
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.fillStyle = '#0b0d11'; ctx.fillRect(0, 0, cw, ch);
  ctx.setTransform(cam.sc * dpr, 0, 0, cam.sc * dpr, cam.ox * dpr, cam.oy * dpr);
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 30; ctx.fillStyle = '#6b5236'; ctx.fillRect(0, 0, L.W, L.H); ctx.restore();
  ctx.strokeStyle = '#2e2216'; ctx.lineWidth = 0.18; ctx.strokeRect(-0.09, -0.09, L.W + 0.18, L.H + 0.18);
  ctx.strokeStyle = 'rgba(0,0,0,.12)'; ctx.lineWidth = 0.03;
  for (let y = 0.5; y < L.H; y += 0.5) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(L.W, y); ctx.stroke(); }
  ctx.fillStyle = '#1f3d2b'; ctx.fillRect(1, 0, L.W - 2, BOARD);
  const td = L.tdesk; ctx.fillStyle = '#4a321c'; ctx.fillRect(td.x, td.y, td.w, td.h);
  for (const d of L.desks) { ctx.fillStyle = '#b08a5a'; ctx.fillRect(d.x, d.y, d.w, d.h); ctx.fillStyle = '#efe9dc'; ctx.fillRect(d.x + 0.4, d.y + 0.12, 0.4, 0.3); }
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
    ctx.save(); ctx.translate(x, y); ctx.globalAlpha = a;
    ctx.beginPath(); ctx.arc(0, 0, 0.32, 0, 2 * PI); ctx.fillStyle = 'rgba(40,40,44,.75)'; ctx.fill(); ctx.lineWidth = 0.05; ctx.strokeStyle = '#a7adb7'; ctx.stroke();
    for (let i = 0; i < 10; i++) { const an = i * PI / 5, r1 = shut ? 0.1 : 0.2; ctx.beginPath(); ctx.moveTo(cos(an) * 0.3, sin(an) * 0.3); ctx.lineTo(cos(an + 0.3) * r1, sin(an + 0.3) * r1); ctx.stroke(); }
    ctx.restore();
  };
  if (!teach) for (const [x, y] of v.traps || []) trapAt(x, y, false, 0.55);
  for (const s of v.students) person(ctx, s, time, s.me && !v.out && ring);
  if (v.copyFrac > 0) {
    const me = v.students.find(s => s.me);
    if (me) { ctx.beginPath(); ctx.arc(me.x, me.y, 0.55, -PI / 2, -PI / 2 + 2 * PI * min(1, v.copyFrac)); ctx.strokeStyle = '#f0c94a'; ctx.lineWidth = 0.1; ctx.lineCap = 'round'; ctx.stroke(); ctx.lineCap = 'butt'; }
  }
  person(ctx, { x: T.x, y: T.y, face: T.aim, teacher: true, num: 0, look: v.tlook }, time, teach);
  if (teach) {
    if (!dark) dark = document.createElement('canvas');
    if (dark.width !== canvas.width || dark.height !== canvas.height) { dark.width = canvas.width; dark.height = canvas.height; }
    const dc = dark.getContext('2d');
    dc.setTransform(1, 0, 0, 1, 0, 0); dc.globalCompositeOperation = 'source-over'; dc.clearRect(0, 0, dark.width, dark.height);
    dc.fillStyle = 'rgba(0,0,0,.93)'; dc.fillRect(0, 0, dark.width, dark.height);
    dc.setTransform(cam.sc * dpr, 0, 0, cam.sc * dpr, cam.ox * dpr, cam.oy * dpr); dc.globalCompositeOperation = 'destination-out'; dc.save(); dc.beginPath(); dc.rect(0, 0, L.W, L.H); dc.clip();
    torch(dc, T, S, rad, '0,0,0', 1, 0.5); dc.fillStyle = '#000'; dc.beginPath(); dc.arc(T.x, T.y, 0.7, 0, 2 * PI); dc.fill(); dc.restore();
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(dark, 0, 0);
    ctx.setTransform(cam.sc * dpr, 0, 0, cam.sc * dpr, cam.ox * dpr, cam.oy * dpr);
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, L.W, L.H); ctx.clip(); cone(ctx, T, S, rad); ctx.strokeStyle = 'rgba(70,230,120,.12)'; ctx.lineWidth = 0.04; ctx.stroke(); ctx.restore();
  }
  if (v.smog > 0) {
    const a = min(1, v.smog / 0.6, (SMOG_T - v.smog + 0.2) / 0.6) * (teach ? 0.75 : 0.55);
    for (let i = 0; i < 14; i++) {
      const ang = i * 2.4 + time * 0.4 * (i % 2 ? 1 : -1), r = 0.4 + (i % 5) * 0.45 + sin(time * 1.3 + i) * 0.2;
      ctx.beginPath(); ctx.arc(T.x + cos(ang) * r, T.y + sin(ang) * r * 0.8, 0.9 + (i % 3) * 0.35, 0, 2 * PI); ctx.fillStyle = `rgba(185,188,196,${a * 0.35})`; ctx.fill();
    }
    if (teach) { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = `rgba(150,152,160,${a * 0.35})`; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.restore(); }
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
