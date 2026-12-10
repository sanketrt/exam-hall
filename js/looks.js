const { PI, cos, sin } = Math;

// Shop catalog. price 0 = free default.
export const TOOLS = {
  skates: { name: 'Skates', icon: '🛼', price: 30, role: 'any', desc: 'Move 30% faster for a whole exam, as a cheater or as the teacher.' },
  drink: { name: 'Energy drink', icon: '⚡', price: 15, role: 'any', desc: 'Drink it mid-exam for a 6-second sprint (+70% speed). Press F or tap its button.' },
  smog: { name: 'Smog grenade', icon: '💨', price: 40, role: 'cheater', desc: 'Thrown 2 desks the way you face. If it bursts next to the teacher, their vision shrinks to 1 desk for 5 seconds. Press G or tap its button.' },
  stun: { name: 'Stun grenade', icon: '💥', price: 50, role: 'cheater', desc: 'A flashbang, thrown 2 desks the way you face. If it bursts next to the teacher, they are frozen for 2.5 s, blinded at first, and can\'t note anyone. Press V or tap its button.' },
  trap: { name: 'Trap', icon: '🪤', price: 35, role: 'teacher', desc: '3 hidden traps for one exam. Press T or tap its button to drop one in an aisle. A cheater who walks over it is stuck for 1 s, and you get an alarm.' },
  binoculars: { name: 'Binoculars', icon: '🔭', price: 30, role: 'teacher', desc: 'Your vision reaches 2 desks further for a whole exam.' },
};
export const SKATE_MUL = 1.3, BINO_RANGE = 2, DRINK_MUL = 1.7, DRINK_SECS = 6, SMOG_SECS = 5, SMOG_RANGE = 1;
export const TRAP_N = 3, TRAP_SECS = 1, TRAP_R = 0.45;
export const trapSpotOk = (L, x, y) => L.seats.every(s => Math.hypot(s.x - x, s.y - y) > 0.75) && y > 2.6;
// Vision grows back over the smog's last SMOG_RECOVER seconds instead of snapping back.
export const SMOG_RECOVER = 1.2, SMOG_LINGER = 1.6;
export const smogRange = (base, rem) => rem > 0 ? base - (base - Math.min(base, SMOG_RANGE)) * Math.min(1, rem / SMOG_RECOVER) : base;
// Stun: teacher frozen for STUN_SECS; blind for STUN_BLIND, then sight returns linearly.
export const STUN_SECS = 2.5, STUN_BLIND = 1;
// Grenades are thrown the way you face: they fly THROW units (2 desks), bursting early if they pass the teacher,
// and only work if the teacher is within BLAST units (under a desk) of the burst.
export const THROW = 4, BLAST = 1.6, NADE_FLY = 0.55;
export function throwPath(L, x, y, face, tx, ty) {
  const dx = Math.cos(face), dy = Math.sin(face);
  let ex = x, ey = y;
  for (let d = 0.1; d <= THROW + 1e-9; d += 0.1) {
    const px = x + dx * d, py = y + dy * d;
    if (px < 0.3 || px > L.W - 0.3 || py < 0.6 || py > L.H - 0.3) break;
    ex = px; ey = py;
    if (tx != null && Math.hypot(px - tx, py - ty) < 0.45) break; // straight at the teacher: bursts on them
  }
  return { x: ex, y: ey };
}
export const stunRange = (base, rem) => rem > 0 ? base * Math.max(0, Math.min(1, (STUN_SECS - rem - STUN_BLIND) / (STUN_SECS - STUN_BLIND))) : base;
export const roleOk = (t, role) => TOOLS[t].role === 'any' || TOOLS[t].role === role;

export const SLOTS = {
  student: [
    { id: 'shirt', name: 'Shirt', items: [['blue', 'Classic blue', 0, '#4f72c9'], ['red', 'Red', 40, '#d9534f'], ['green', 'Green', 40, '#3fae6a'], ['purple', 'Purple', 40, '#8a63d2'], ['orange', 'Orange', 40, '#e8833a'], ['pink', 'Pink', 60, '#e66fa8'], ['black', 'Black', 60, '#2b2f36'], ['white', 'White', 60, '#e4e4e4']] },
    { id: 'hat', name: 'Hat', items: [['none', 'No hat', 0], ['cap', 'Cap', 50], ['beanie', 'Beanie', 50], ['headphones', 'Headphones', 90], ['grad', 'Graduation cap', 80], ['party', 'Party hat', 60], ['crown', 'Crown', 200]] },
    { id: 'glasses', name: 'Glasses', items: [['none', 'None', 0], ['specs', 'Round specs', 40], ['nerd', 'Thick frames', 50], ['shades', 'Shades', 70]] },
    { id: 'desk', name: 'Desk item', items: [['none', 'Nothing', 0], ['bottle', 'Sipper bottle', 40], ['pencilbox', 'Pencil box', 40], ['apple', 'Apple', 30], ['books', 'Book stack', 50], ['mug', 'Coffee mug', 50]] },
  ],
  teacher: [
    { id: 'coat', name: 'Coat', items: [['green', 'Classic green', 0, '#2f9e5b'], ['brown', 'Tweed brown', 40, '#8a5a35'], ['navy', 'Navy', 40, '#2c4a86'], ['maroon', 'Maroon', 40, '#8c2f45'], ['grey', 'Grey', 40, '#6c737d'], ['black', 'Black', 60, '#23262b']] },
    { id: 'hat', name: 'Hat', items: [['none', 'No hat', 0], ['bowler', 'Bowler hat', 60], ['beret', 'Beret', 60], ['tophat', 'Top hat', 120], ['grad', 'Graduation cap', 80]] },
    { id: 'glasses', name: 'Glasses', items: [['none', 'None', 0], ['halfmoon', 'Reading glasses', 50], ['specs', 'Round specs', 40], ['shades', 'Shades', 80]] },
    { id: 'face', name: 'Extras', items: [['none', 'None', 0], ['mustache', 'Mustache', 50], ['beard', 'Beard', 70], ['bowtie', 'Bow tie', 60]] },
  ],
};
export const itemKey = (kind, slot, id) => `${kind}.${slot}.${id}`;
export const FREE = Object.entries(SLOTS).flatMap(([k, ss]) => ss.flatMap(s => s.items.filter(i => !i[2]).map(i => itemKey(k, s.id, i[0]))));
export const defaultLook = kind => Object.fromEntries(SLOTS[kind].map(s => [s.id, s.items[0][0]]));
export function cleanLook(kind, l) {
  const o = defaultLook(kind);
  if (l && typeof l === 'object') for (const s of SLOTS[kind]) if (s.items.some(i => i[0] === l[s.id])) o[s.id] = l[s.id];
  return o;
}
export function randomLook(kind, rnd = Math.random) {
  return Object.fromEntries(SLOTS[kind].map(s => [s.id, rnd() < 0.55 ? s.items[Math.floor(rnd() * s.items.length)][0] : s.items[0][0]]));
}
const color = (kind, slot, id) => SLOTS[kind].find(s => s.id === slot).items.find(i => i[0] === id)?.[3];
export const bodyColor = (kind, look) => look ? color(kind, kind === 'student' ? 'shirt' : 'coat', look[kind === 'student' ? 'shirt' : 'coat']) : null;

// Drawn in the person's local frame: origin at body centre, head at (hx,hy), facing angle f. Units are metres-ish (body radius 0.3).
export function drawHead(ctx, kind, look, f, hx, hy) {
  if (!look) return;
  const fx = hx + cos(f) * 0.07, fy = hy + sin(f) * 0.07, px = -sin(f), py = cos(f);
  const g = look.glasses, h = look.hat;
  if (kind === 'teacher' && look.face === 'beard') { ctx.beginPath(); ctx.arc(fx, fy, 0.125, f - 1.3, f + 1.3); ctx.lineWidth = 0.06; ctx.strokeStyle = '#4a3423'; ctx.stroke(); }
  if (kind === 'teacher' && look.face === 'mustache') { const mx = fx + cos(f) * 0.08, my = fy + sin(f) * 0.08; ctx.beginPath(); ctx.moveTo(mx + px * 0.07, my + py * 0.07); ctx.quadraticCurveTo(mx + cos(f) * 0.03, my + sin(f) * 0.03, mx - px * 0.07, my - py * 0.07); ctx.lineWidth = 0.035; ctx.lineCap = 'round'; ctx.strokeStyle = '#3a2a20'; ctx.stroke(); ctx.lineCap = 'butt'; }
  if (g && g !== 'none') {
    const r = g === 'nerd' ? 0.045 : 0.04, e = [-0.6, 0.6].map(a => [fx + cos(f + a) * 0.07, fy + sin(f + a) * 0.07]);
    ctx.lineWidth = g === 'nerd' ? 0.025 : 0.014; ctx.strokeStyle = g === 'specs' ? '#c9a227' : '#111';
    for (const [x, y] of e) {
      ctx.beginPath();
      if (g === 'halfmoon') ctx.arc(x, y, r, f - PI / 2, f + PI / 2); else ctx.arc(x, y, r, 0, 2 * PI);
      if (g === 'shades') { ctx.fillStyle = '#111'; ctx.fill(); }
      ctx.stroke();
    }
    ctx.beginPath(); ctx.moveTo(e[0][0], e[0][1]); ctx.lineTo(e[1][0], e[1][1]); ctx.stroke();
  }
  if (!h || h === 'none') return;
  const bx = hx - cos(f) * 0.03, by = hy - sin(f) * 0.03;
  ctx.save(); ctx.translate(bx, by); ctx.rotate(f);
  const circ = (r, c) => { ctx.beginPath(); ctx.arc(0, 0, r, 0, 2 * PI); ctx.fillStyle = c; ctx.fill(); };
  switch (h) {
    case 'cap': circ(0.165, '#d23a3a'); ctx.beginPath(); ctx.ellipse(0.15, 0, 0.09, 0.13, 0, -PI / 2, PI / 2); ctx.fillStyle = '#a82424'; ctx.fill(); circ(0.025, '#f2f2f2'); break;
    case 'beanie': circ(0.165, '#7c4dbf'); ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 0.025; for (const r of [0.08, 0.13]) { ctx.beginPath(); ctx.arc(0, 0, r, 0, 2 * PI); ctx.stroke(); } circ(0.05, '#f2f2f2'); break;
    case 'headphones': ctx.beginPath(); ctx.arc(0, 0, 0.17, PI / 2 + 0.3, PI * 1.5 - 0.3, true); ctx.lineWidth = 0.04; ctx.strokeStyle = '#222'; ctx.stroke(); for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(0, s * 0.17, 0.07, 0.05, 0, 0, 2 * PI); ctx.fillStyle = '#e04f8a'; ctx.fill(); } break;
    case 'grad': ctx.save(); ctx.rotate(PI / 4); ctx.fillStyle = '#1a1a1a'; ctx.fillRect(-0.17, -0.17, 0.34, 0.34); ctx.restore(); circ(0.03, '#f0c94a'); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-0.05, 0.2); ctx.lineWidth = 0.025; ctx.strokeStyle = '#f0c94a'; ctx.stroke(); break;
    case 'party': circ(0.15, '#2bb5c9'); ctx.fillStyle = '#ffe36e'; for (let a = 0; a < 6; a++) { ctx.beginPath(); ctx.arc(cos(a) * 0.09, sin(a) * 0.09, 0.02, 0, 2 * PI); ctx.fill(); } circ(0.04, '#ff5d8f'); break;
    case 'crown': ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = i * PI / 5, r = i % 2 ? 0.12 : 0.21; ctx.lineTo(cos(a) * r, sin(a) * r); } ctx.closePath(); ctx.fillStyle = '#f2c230'; ctx.fill(); ctx.lineWidth = 0.015; ctx.strokeStyle = '#a8801a'; ctx.stroke(); circ(0.035, '#e0413a'); break;
    case 'bowler': circ(0.2, '#1f1f22'); circ(0.14, '#333438'); break;
    case 'beret': ctx.beginPath(); ctx.ellipse(-0.02, 0.02, 0.19, 0.17, 0.4, 0, 2 * PI); ctx.fillStyle = '#b8262f'; ctx.fill(); circ(0.02, '#5a1015'); break;
    case 'tophat': circ(0.21, '#111'); circ(0.135, '#26272b'); ctx.beginPath(); ctx.arc(0, 0, 0.135, 0, 2 * PI); ctx.lineWidth = 0.03; ctx.strokeStyle = '#8c2f45'; ctx.stroke(); break;
  }
  ctx.restore();
}
export function drawBody(ctx, kind, look, f) {
  if (kind === 'teacher' && look?.face === 'bowtie') {
    ctx.save(); ctx.translate(cos(f) * 0.24, sin(f) * 0.24); ctx.rotate(f + PI / 2); ctx.fillStyle = '#d13b4b';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-0.08, -0.04); ctx.lineTo(-0.08, 0.04); ctx.closePath(); ctx.moveTo(0, 0); ctx.lineTo(0.08, -0.04); ctx.lineTo(0.08, 0.04); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
}
// Desk item, in world coords, for the desk in front of a seat.
export function drawDesk(ctx, item, sx, sy) {
  if (!item || item === 'none') return;
  const x = sx - 0.42, y = sy - 0.62;
  ctx.save(); ctx.translate(x, y);
  switch (item) {
    case 'bottle': ctx.fillStyle = 'rgba(80,170,240,.85)'; ctx.beginPath(); ctx.roundRect(-0.06, -0.05, 0.12, 0.2, 0.04); ctx.fill(); ctx.fillStyle = '#e04f8a'; ctx.fillRect(-0.05, -0.1, 0.1, 0.06); ctx.strokeStyle = '#fff'; ctx.lineWidth = 0.015; ctx.beginPath(); ctx.moveTo(0.02, -0.1); ctx.lineTo(0.05, -0.17); ctx.stroke(); break;
    case 'pencilbox': ctx.fillStyle = '#3a6fd8'; ctx.beginPath(); ctx.roundRect(-0.1, -0.06, 0.24, 0.12, 0.03); ctx.fill(); ctx.strokeStyle = '#f0c94a'; ctx.lineWidth = 0.015; ctx.beginPath(); ctx.moveTo(-0.08, 0); ctx.lineTo(0.12, 0); ctx.stroke(); break;
    case 'apple': ctx.fillStyle = '#d8343a'; ctx.beginPath(); ctx.arc(0, 0.01, 0.075, 0, 2 * PI); ctx.fill(); ctx.fillStyle = '#3fae6a'; ctx.beginPath(); ctx.ellipse(0.04, -0.07, 0.04, 0.02, -0.6, 0, 2 * PI); ctx.fill(); break;
    case 'books': for (const [c, o] of [['#8c2f45', 0.03], ['#2c4a86', -0.02], ['#3fae6a', -0.06]]) { ctx.fillStyle = c; ctx.fillRect(-0.11 + o, -0.07 + o, 0.2, 0.13); } break;
    case 'mug': ctx.fillStyle = '#f2efe8'; ctx.beginPath(); ctx.arc(0, 0, 0.07, 0, 2 * PI); ctx.fill(); ctx.fillStyle = '#6b4226'; ctx.beginPath(); ctx.arc(0, 0, 0.05, 0, 2 * PI); ctx.fill(); ctx.strokeStyle = '#f2efe8'; ctx.lineWidth = 0.025; ctx.beginPath(); ctx.arc(0.09, 0, 0.035, -PI / 2, PI / 2); ctx.stroke(); break;
  }
  ctx.restore();
}
