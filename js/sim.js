import { cleanLook, SKATE_MUL, BINO_RANGE, DRINK_MUL, DRINK_SECS, SMOG_SECS, SMOG_RANGE, TRAP_N, TRAP_SECS, TRAP_R, trapSpotOk, smogRange, STUN_SECS, stunRange, THROW, BLAST, NADE_FLY, throwPath } from './looks.js';
export const CELL = 2, FRONT = 3, R = 0.28, SPEED = 3, TSPEED = 3.2, COPY_DIST = 2.2, BOARD = 0.35;
export const DEFAULTS = { auto: false, rows: 6, cols: 6, questions: 5, copySecs: 5, examMin: 5, angle: 70, range: 4, needPct: 60, tools: true };
export const LIMITS = { rows: [2, 12], cols: [2, 12], questions: [1, 20], copySecs: [1, 120], examMin: [1, 30], angle: [10, 180], range: [1, 20], needPct: [1, 100] };
const { PI, hypot, atan2, sin, cos, min, max, floor, ceil, abs, sqrt } = Math;
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const angDiff = (a, b) => { const d = a - b; return atan2(sin(d), cos(d)); };
const r2 = v => Math.round(v * 100) / 100;

export function sanitize(S) {
  const o = { ...DEFAULTS, ...S };
  for (const k in LIMITS) { const v = Math.round(Number(o[k])); o[k] = Number.isFinite(v) ? clamp(v, ...LIMITS[k]) : DEFAULTS[k]; }
  o.auto = !!o.auto; o.tools = o.tools !== false;
  return o;
}

export function autoSize(n) {
  const seats = max(12, n * 4 + 4), cols = clamp(ceil(sqrt(seats * 1.15)), 3, 12);
  return { rows: clamp(ceil(seats / cols), 2, 12), cols };
}

export function roomSize(S, nCheaters) {
  let { rows, cols } = S.auto ? autoSize(nCheaters) : S;
  while (rows * cols < nCheaters + 3) rows < 12 ? rows++ : cols++;
  return { rows, cols };
}

export function makeLayout(rows, cols) {
  const W = cols * CELL + 1, H = FRONT + rows * CELL + 0.5, desks = [], seats = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const cx = 0.5 + c * CELL + CELL / 2, cy = FRONT + r * CELL + CELL / 2;
    desks.push({ x: cx - 0.6, y: cy - 0.75, w: 1.2, h: 0.55 });
    seats.push({ x: cx, y: cy + 0.15 });
  }
  const tdesk = { x: 0.6, y: 0.6, w: 2.2, h: 0.7 };
  return { W, H, rows, cols, desks, seats, tdesk, obstacles: [...desks, tdesk] };
}

export function blocked(L, x, y, r) {
  if (x < r || x > L.W - r || y < BOARD + r || y > L.H - r) return true;
  for (const o of L.obstacles) {
    const dx = x - clamp(x, o.x, o.x + o.w), dy = y - clamp(y, o.y, o.y + o.h);
    if (dx * dx + dy * dy < r * r) return true;
  }
  return false;
}

export function resolve(L, x, y, r = R) {
  for (let it = 0; it < 3; it++) {
    for (const o of L.obstacles) {
      const cx = clamp(x, o.x, o.x + o.w), cy = clamp(y, o.y, o.y + o.h);
      const dx = x - cx, dy = y - cy, d2 = dx * dx + dy * dy;
      if (d2 >= r * r) continue;
      if (d2 < 1e-9) {
        const l = x - o.x, rr = o.x + o.w - x, t = y - o.y, b = o.y + o.h - y, m = min(l, rr, t, b);
        if (m === l) x = o.x - r; else if (m === rr) x = o.x + o.w + r; else if (m === t) y = o.y - r; else y = o.y + o.h + r;
      } else { const d = sqrt(d2); x = cx + dx / d * r; y = cy + dy / d * r; }
    }
    x = clamp(x, r, L.W - r); y = clamp(y, BOARD + r, L.H - r);
  }
  return [x, y];
}

export function step(L, x, y, dx, dy, speed, dt) {
  const m = hypot(dx, dy);
  if (m > 1) { dx /= m; dy /= m; }
  return resolve(L, x + dx * speed * dt, y + dy * speed * dt);
}

export function sees(T, x, y, S, extraDeg = 0, extraR = 0) {
  const dx = x - T.x, dy = y - T.y, d = hypot(dx, dy);
  if (d > S.range * CELL + extraR) return false;
  if (d < 0.6) return true;
  return abs(angDiff(atan2(dy, dx), T.aim)) <= (S.angle / 2 + extraDeg) * PI / 180;
}

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
export class Grid {
  constructor(L, r = R + 0.02) {
    const s = this.s = 0.2;
    this.nx = ceil(L.W / s); this.ny = ceil(L.H / s);
    this.free = new Uint8Array(this.nx * this.ny);
    for (let j = 0; j < this.ny; j++) for (let i = 0; i < this.nx; i++)
      this.free[j * this.nx + i] = blocked(L, (i + .5) * s, (j + .5) * s, r) ? 0 : 1;
  }
  idx(x, y) { return clamp(floor(y / this.s), 0, this.ny - 1) * this.nx + clamp(floor(x / this.s), 0, this.nx - 1); }
  pt(k) { return [(k % this.nx + .5) * this.s, (floor(k / this.nx) + .5) * this.s]; }
  los(ax, ay, bx, by) {
    const n = ceil(hypot(bx - ax, by - ay) / 0.08);
    for (let t = 1; t <= n; t++) if (!this.free[this.idx(ax + (bx - ax) * t / n, ay + (by - ay) * t / n)]) return false;
    return true;
  }
  bfs(st, pass, goal) {
    const { nx, ny } = this, prev = new Int32Array(nx * ny).fill(-2), q = new Int32Array(nx * ny);
    let h = 0, t = 0; q[t++] = st; prev[st] = -1;
    while (h < t) {
      const k = q[h++];
      if (goal(k)) return { k, prev };
      const i = k % nx, j = (k - i) / nx;
      for (const [di, dj] of DIRS) {
        const a = i + di, b = j + dj;
        if (a < 0 || b < 0 || a >= nx || b >= ny) continue;
        const n = b * nx + a;
        if (prev[n] !== -2 || !pass(n)) continue;
        if (di && dj && (!pass(j * nx + a) || !pass(b * nx + i))) continue;
        prev[n] = k; q[t++] = n;
      }
    }
    return null;
  }
  path(x, y, goal) {
    let st = this.idx(x, y);
    if (!this.free[st]) { const f = this.bfs(st, () => true, k => this.free[k]); if (!f) return null; st = f.k; }
    const f = this.bfs(st, k => this.free[k], k => goal(...this.pt(k)));
    if (!f) return null;
    const cells = [];
    for (let k = f.k; k !== -1; k = f.prev[k]) cells.push(k);
    cells.reverse();
    const pts = cells.map(k => this.pt(k)), out = [];
    if (pts.length === 1) return [pts[0]];
    let cur = [x, y], i = 0;
    while (i < pts.length - 1) {
      let j = pts.length - 1;
      while (j > i + 1 && !this.los(cur[0], cur[1], pts[j][0], pts[j][1])) j--;
      out.push(pts[j]); cur = pts[j]; i = j;
    }
    return out;
  }
}

function shuffle(a, rnd) { for (let i = a.length - 1; i > 0; i--) { const j = floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const NPC_NAMES = 'Aarav Priya Rohan Meera Kabir Ananya Arjun Diya Ishaan Saanvi Vihaan Tara Neel Kiara Dev Riya Aditya Zoya Yash Nisha Omar Lena Hugo Mia Leo Ava Noah Zara Ethan Chloe Ravi Pooja Karan Sana Manav Isha Felix Nora Theo Ivy Sam Ruby Max Lily Jay Emma Owen Maya Luca Ella Kai Anya Reza Tanvi Vikram Aisha Rahul Neha Jonah Sofia Mateo Hana Ollie Grace Arnav Lara Milan Gia Rafael Ines Bruno Elif Kenji Yuna Dhruv Kavya Sid Asha Nikhil Rhea Tom Bea Ari Juno Cole Iris Abe Vera Ezra Nell Ben Amy Joe Kim Zane Fay Rex Liv Gus Uma'.split(' ');
const range = (a, b) => Array.from({ length: b - a }, (_, i) => a + i);
const newCheaterAI = r => ({ start: 2 + r() * 14, react: 0.1 + r() * 0.6, resume: 0.4 + r() * 1.5, mA: r() * 22, mR: 0.5 + r() * 1.5, seen: 0, clear: 9, frozen: false, path: null, goal: null, repath: 0, spd: 0.7 + r() * 0.3, caution: r() });
const newTeacherAI = r => ({ walkT: 4 + r() * 6, path: [], phase: r() * 6, focus: null, focusT: 0, react: 0.9 + r() * 0.9, susp: new Map(), glance: 3 + r() * 4 });

export class Game {
  constructor(players, teacherPid, S, rnd = Math.random) {
    this.S = sanitize(S); this.rnd = rnd;
    const cheaters = players.filter(p => p.pid !== teacherPid), tp = players.find(p => p.pid === teacherPid);
    const { rows, cols } = roomSize(this.S, cheaters.length);
    this.L = makeLayout(rows, cols); this.grid = new Grid(this.L);
    const n = rows * cols, order = shuffle(range(0, n), rnd), pool = shuffle(n > 80 ? range(100, 1000) : range(10, 100), rnd);
    this.students = order.map((si, k) => {
      const seat = this.L.seats[si];
      return { i: k, num: pool[k], seat, x: seat.x, y: seat.y, face: -PI / 2, topper: false, pid: null, name: '', bot: false, known: new Set(), copy: null, prog: null, walking: false, lastMove: -9, lastIn: null, mvx: 0, mvy: 0, writing: 0, flagged: false, inp: { copy: false }, ai: null };
    });
    cheaters.forEach((p, k) => { const s = this.students[k]; s.pid = p.pid; s.name = p.name; s.bot = !!p.bot; if (s.bot) s.ai = newCheaterAI(rnd); s.look = cleanLook('student', p.looks?.student); const t = this.S.tools ? p.tools || {} : {}; s.skates = !!t.skates; s.drink = !!t.drink; s.smog = !!t.smog; s.stun = !!t.stun; });
    for (const s of this.students) s.spd = SPEED * (s.skates ? SKATE_MUL : 1);
    this.students[cheaters.length].topper = true;
    const taken = new Set(players.map(p => p.name)), names = shuffle(NPC_NAMES.filter(n => !taken.has(n)), rnd);
    this.students.forEach((s, k) => { if (!s.pid) s.name = names[k % names.length]; });
    shuffle(this.students, rnd).forEach((s, i) => s.i = i);
    this.byPid = new Map(this.students.filter(s => s.pid).map(s => [s.pid, s]));
    this.byNum = new Map(this.students.map(s => [s.num, s]));
    this.bino = this.S.tools && !!tp.tools?.binoculars;
    if (this.bino) this.S.range += BINO_RANGE;
    this.baseRange = this.S.range; this.smogUntil = -1; this.stunUntil = -1; this.traps = []; this.alarms = []; this.nades = []; this.blasts = []; this.nadeId = 0;
    const tt = this.S.tools ? tp.tools || {} : {};
    this.teacher = { pid: teacherPid, name: tp.name, bot: !!tp.bot, look: cleanLook('teacher', tp.looks?.teacher), skates: !!tt.skates, drink: !!tt.drink, spd: TSPEED * (tt.skates ? SKATE_MUL : 1), boostUntil: -1, traps: tt.trap ? TRAP_N : 0, x: this.L.W / 2, y: 1.9, aim: PI / 2, lastIn: null, lastMove: -9, ai: tp.bot ? newTeacherAI(rnd) : null };
    this.cap = cheaters.length; this.need = max(1, ceil(this.S.needPct / 100 * this.cap));
    this.flags = []; this.timeLeft = this.S.examMin * 60; this.now = 0; this.over = false; this.result = null;
  }
  startInfo(pid) {
    const T = this.teacher, s = this.byPid.get(pid), base = { type: 'start', rows: this.L.rows, cols: this.L.cols, S: this.S, teacherName: T.name, cap: this.cap, need: this.need };
    base.tlook = T.look; base.bino = this.bino;
    if (pid === T.pid) return { ...base, role: 'teacher', used: { binoculars: this.bino, skates: T.skates, trap: T.traps > 0 }, items: { drink: T.drink, trap: T.traps }, you: { x: T.x, y: T.y, aim: T.aim, speed: T.spd } };
    base.looks = this.students.filter(o => o.pid).map(o => [o.num, o.seat.x, o.seat.y, o.look]);
    return { ...base, role: 'cheater', used: { skates: !!s.skates }, items: { drink: s.drink, smog: s.smog }, you: { x: s.x, y: s.y, num: s.num, seat: s.seat, speed: s.spd } };
  }
  knows(s, q) { return s.topper || s.known.has(q); }
  lacks(s, src) { for (let q = 0; q < this.S.questions; q++) if (!s.known.has(q) && this.knows(src, q)) return q; return -1; }
  findSource(s) {
    let best = null, bd = COPY_DIST;
    for (const o of this.students) {
      if (o === s) continue;
      const d = hypot(o.x - s.x, o.y - s.y);
      if (d <= bd && this.lacks(s, o) >= 0) { best = o; bd = d; }
    }
    return best;
  }
  pickTarget(s) {
    let best = null, bd = 1e9;
    for (const o of this.students) {
      if (o === s || this.lacks(s, o) < 0) continue;
      const d = hypot(o.x - s.x, o.y - s.y) + this.rnd() * 0.5;
      if (d < bd) { best = o; bd = d; }
    }
    return best;
  }
  moveTo(o, x, y, speed) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const dt = o.lastIn == null ? 0.1 : this.now - o.lastIn, lim = speed * max(dt, 0.05) * 1.6 + 0.25;
    let dx = x - o.x, dy = y - o.y; const d = hypot(dx, dy);
    if (d > lim) { dx *= lim / d; dy *= lim / d; }
    const [nx, ny] = resolve(this.L, o.x + dx, o.y + dy);
    if (hypot(nx - o.x, ny - o.y) > 0.003) { o.lastMove = this.now; o.mvx = nx - o.x; o.mvy = ny - o.y; }
    o.x = nx; o.y = ny; o.lastIn = this.now;
  }
  input(pid, m) {
    if (this.over) return;
    const T = this.teacher;
    if (pid === T.pid) {
      if (T.bot) return;
      const stunned = this.now < this.stunUntil;
      if (m.type === 'in') { if (stunned) { T.lastIn = this.now; return; } this.moveTo(T, m.x, m.y, T.spd * this.boost(T)); if (Number.isFinite(m.aim)) T.aim = m.aim; }
      else if (stunned) return;
      else if (m.type === 'use') this.use(T, m.item, true);
      else if (m.type === 'flag') this.flag(m.num, true);
      else if (m.type === 'handin') this.finish('handin');
      return;
    }
    const s = this.byPid.get(pid);
    if (!s || s.bot || s.out) return;
    if (m.type === 'leavehall') { this.leaveHall(s); return; }
    if (m.type === 'use') { this.use(s, m.item, false, m.aim); return; }
    if (m.type !== 'in') return;
    if (!(this.now < s.trappedUntil)) this.moveTo(s, m.x, m.y, s.spd * this.boost(s)); s.inp.copy = !!m.copy;
  }
  boost(o) { return this.now < o.boostUntil ? DRINK_MUL : 1; }
  use(o, item, isT, aim) {
    if (item === 'drink' && o.drink) { o.drink = false; o.boostUntil = this.now + DRINK_SECS; return true; }
    if ((item === 'stun' || item === 'smog') && !isT && o[item] && !(o.trappedUntil > this.now)) {
      o[item] = false; const T = this.teacher, to = throwPath(this.L, o.x, o.y, Number.isFinite(aim) ? aim : o.face ?? -PI / 2, T.x, T.y);
      this.nades.push({ id: ++this.nadeId, kind: item, by: o.num, x0: o.x, y0: o.y, x: to.x, y: to.y, t0: this.now }); return true;
    }
    if (item === 'trap' && isT && o.traps > 0 && this.traps.length < 6 && trapSpotOk(this.L, o.x, o.y) && this.traps.every(t => hypot(t.x - o.x, t.y - o.y) > 0.8)) { o.traps--; this.traps.push({ x: o.x, y: o.y }); return true; }
    return false;
  }
  leaveHall(s) {
    if (s.out || s.known.size < this.S.questions || hypot(s.x - s.seat.x, s.y - s.seat.y) > 0.5) return false;
    Object.assign(s, { out: true, x: s.seat.x, y: s.seat.y, copy: null, prog: null, face: -PI / 2 }); s.inp.copy = false;
    return true;
  }
  flag(num, checkSight) {
    const s = this.byNum.get(num);
    if (!s) return;
    if (s.flagged) { s.flagged = false; this.flags = this.flags.filter(n => n !== num); return; }
    if (this.flags.length >= this.cap) return;
    if (checkSight && !sees(this.teacher, s.x, s.y, this.S, 3, 0.6)) return;
    s.flagged = true; this.flags.push(num);
  }
  botControl(pid, on) {
    if (this.teacher.pid === pid) { this.teacher.bot = on; if (on && !this.teacher.ai) this.teacher.ai = newTeacherAI(this.rnd); return; }
    const s = this.byPid.get(pid);
    if (s) { s.bot = on; s.inp.copy = false; if (on && !s.ai) { s.ai = newCheaterAI(this.rnd); s.ai.start = 0; } }
  }
  follow(o, path, spd, dt) {
    if (this.now < o.trappedUntil) return;
    let rem = spd * dt; const x0 = o.x, y0 = o.y;
    while (rem > 0 && path && path.length) {
      const [px, py] = path[0], dx = px - o.x, dy = py - o.y, d = hypot(dx, dy);
      if (d <= rem) { o.x = px; o.y = py; rem -= d; path.shift(); }
      else { o.x += dx / d * rem; o.y += dy / d * rem; rem = 0; }
    }
    if (hypot(o.x - x0, o.y - y0) > 1e-4) { o.lastMove = this.now; o.mvx = o.x - x0; o.mvy = o.y - y0; }
  }
  botCheater(s, dt) {
    const ai = s.ai, S = this.S;
    s.inp.copy = false;
    if ((ai.start -= dt) > 0) return;
    if (sees(this.teacher, s.x, s.y, S, ai.mA, ai.mR)) { ai.seen += dt; ai.clear = 0; } else { ai.clear += dt; ai.seen = 0; }
    if (ai.frozen) { if (ai.clear >= ai.resume) ai.frozen = false; } else if (ai.seen >= ai.react) ai.frozen = true;
    const go = !ai.frozen, dSeat = hypot(s.x - s.seat.x, s.y - s.seat.y);
    const done = s.known.size >= S.questions, late = this.timeLeft < dSeat * 1.6 / SPEED + 5 + ai.caution * 10;
    if (!done && !late && this.findSource(s)) { ai.path = null; ai.goal = null; s.inp.copy = go; return; }
    if (!go) return;
    let key, goalFn, tail = null;
    const tgt = done || late ? null : this.pickTarget(s);
    if (!tgt) {
      if (dSeat < 0.02) { if (done && (ai.handT = (ai.handT ?? 2 + this.rnd() * 8) - dt) <= 0) this.leaveHall(s); return; }
      key = 'seat'; goalFn = (x, y) => hypot(x - s.seat.x, y - s.seat.y) < 0.25; tail = [s.seat.x, s.seat.y];
    } else { key = 's' + tgt.i; goalFn = (x, y) => hypot(x - tgt.x, y - tgt.y) < COPY_DIST - 0.5; }
    ai.repath -= dt;
    if (ai.goal !== key || !ai.path || ai.repath <= 0) {
      ai.goal = key; ai.repath = 1.5;
      ai.path = this.grid.path(s.x, s.y, goalFn) || [];
      if (tail) ai.path.push(tail);
    }
    this.follow(s, ai.path, s.spd * this.boost(s) * ai.spd, dt);
  }
  botTeacher(dt) {
    const T = this.teacher, ai = T.ai, L = this.L, S = this.S, rnd = this.rnd;
    if ((ai.walkT -= dt) <= 0) {
      ai.walkT = 8 + rnd() * 10;
      const tx = 0.5 + rnd() * (L.W - 1), ty = 1.6 + rnd() * (L.H - 2.2);
      ai.path = this.grid.path(T.x, T.y, (x, y) => hypot(x - tx, y - ty) < 0.6) || [];
    }
    this.follow(T, ai.path, T.spd * this.boost(T) * 0.55, dt);
    let target;
    if (ai.focus && ai.focusT > 0) { ai.focusT -= dt; target = atan2(ai.focus.y - T.y, ai.focus.x - T.x); }
    else {
      if ((ai.glance -= dt) <= 0) { ai.glance = 2 + rnd() * 3.5; const o = this.students[floor(rnd() * this.students.length)]; ai.phase = atan2(o.y - T.y, o.x - T.x); }
      target = ai.phase;
    }
    const d = angDiff(target, T.aim);
    T.aim += clamp(d, -1.6 * dt, 1.6 * dt);
    for (const s of this.students) {
      let k = ai.susp.get(s.i) || 0;
      if (!s.flagged && sees(T, s.x, s.y, S)) {
        if (s.walking || s.copy) k += dt;
        else if (hypot(s.x - s.seat.x, s.y - s.seat.y) > 0.4) k += dt * 0.08;
        else k = max(0, k - dt * 0.5);
        if (k > ai.react) { ai.focus = s; ai.focusT = 0.6; if (this.flags.length < this.cap) this.flag(s.num, false); k = 0; }
      } else k = max(0, k - dt * 0.3);
      ai.susp.set(s.i, k);
    }
  }
  tick(dt) {
    if (this.over) return;
    this.now += dt; this.timeLeft -= dt;
    for (const n of this.nades) if (this.now - n.t0 >= NADE_FLY) {
      const T = this.teacher, hit = hypot(T.x - n.x, T.y - n.y) <= BLAST;
      if (hit && n.kind === 'stun') this.stunUntil = Math.max(this.stunUntil, this.now + STUN_SECS);
      if (hit && n.kind === 'smog') this.smogUntil = Math.max(this.smogUntil, this.now + SMOG_SECS);
      this.blasts.push({ id: n.id, kind: n.kind, by: n.by, x: n.x, y: n.y, hit, until: this.now + 1.2 }); n.done = true;
    }
    this.nades = this.nades.filter(n => !n.done); this.blasts = this.blasts.filter(b => this.now < b.until);
    this.S.range = Math.min(smogRange(this.baseRange, this.smogUntil - this.now), stunRange(this.baseRange, this.stunUntil - this.now));
    if (this.teacher.bot && !(this.now < this.stunUntil)) this.botTeacher(dt);
    for (const s of this.students) if (s.bot && !s.out) this.botCheater(s, dt);
    const S = this.S;
    for (const s of this.students) {
      s.walking = this.now - s.lastMove < 0.2;
      if (s.pid && !s.out && s.walking && !(this.now < s.trappedUntil)) {
        const k = this.traps.findIndex(t => hypot(t.x - s.x, t.y - s.y) < TRAP_R);
        if (k >= 0) { const [t] = this.traps.splice(k, 1); s.trappedUntil = this.now + TRAP_SECS; s.x = t.x; s.y = t.y; this.alarms.push({ x: t.x, y: t.y, until: this.now + Math.max(TRAP_SECS, 2.5), num: s.num }); }
      }
      if (s.pid) {
        if (s.walking) s.prog = null;
        const src = s.inp.copy && !s.walking ? this.findSource(s) : null;
        if (!src) s.copy = null;
        else {
          const q = this.lacks(s, src);
          if (!s.prog || s.prog.q !== q) s.prog = { q, t: 0 };
          s.copy = { src: src.i };
          if ((s.prog.t += dt) >= S.copySecs) { s.known.add(q); s.prog = null; }
        }
      }
      const atSeat = hypot(s.x - s.seat.x, s.y - s.seat.y) < 0.3;
      if (s.walking) s.face = atan2(s.mvy, s.mvx);
      else if (s.copy) { const o = this.students[s.copy.src]; s.face = atan2(o.y - s.y, o.x - s.x); }
      else if (atSeat) s.face = -PI / 2;
      if (atSeat && !s.walking && !s.copy) { if (s.writing > 0) s.writing -= dt; else if (this.rnd() < dt * 0.07) s.writing = 2 + this.rnd() * 4; }
      else s.writing = 0;
    }
    if (this.timeLeft <= 0) this.finish('time');
    else if (this.students.every(s => !s.pid || s.out)) this.finish('allout');
  }
  finish(why = 'time') {
    if (this.over) return;
    this.over = true; this.timeLeft = max(0, this.timeLeft);
    const Q = this.S.questions;
    const cheaters = this.students.filter(s => s.pid).map(s => {
      const seated = hypot(s.x - s.seat.x, s.y - s.seat.y) < 0.5, known = s.known.size;
      return { pid: s.pid, name: s.name, bot: s.bot, num: s.num, known, seated, out: !!s.out, flagged: s.flagged, pass: known >= Q && seated && !s.flagged };
    });
    const correct = cheaters.filter(c => c.flagged).length;
    this.result = { type: 'end', why, Q, teacher: this.teacher.name, teacherPid: this.teacher.pid, cap: this.cap, need: this.need, correct, wrong: this.flags.length - correct, teacherWin: correct >= this.need, cheaters };
  }
  snap(pid) {
    const T = this.teacher, isT = pid === T.pid, me = this.byPid.get(pid), st = [];
    for (const s of this.students) {
      if (isT && !sees(T, s.x, s.y, this.S, 4, 0.8)) continue;
      const bits = (s.walking ? 1 : 0) | (s.copy ? 2 : 0) | (s.writing > 0 ? 4 : 0) | (s.topper && !isT ? 8 : 0) | (isT && s.flagged ? 16 : 0);
      const e = [s.num, r2(s.x), r2(s.y), r2(s.face), bits];
      if (!isT && s.pid) e.push(s.name, s.known.size, s.out ? 1 : 0);
      st.push(e);
    }
    const o = { type: 'snap', t: r2(this.timeLeft), T: { x: r2(T.x), y: r2(T.y), aim: r2(T.aim) }, st };
    if (this.now < this.smogUntil) o.smog = r2(this.smogUntil - this.now);
    if (this.now < this.stunUntil) o.stun = r2(this.stunUntil - this.now);
    const who = isT ? T : me;
    if (who) { if (this.now < who.boostUntil) o.boost = r2(who.boostUntil - this.now); o.items = isT ? { drink: !!who.drink, trap: who.traps } : { drink: !!who.drink, smog: !!who.smog, stun: !!who.stun }; }
    this.alarms = this.alarms.filter(a => this.now < a.until);
    if (isT) { o.traps = this.traps.map(t => [r2(t.x), r2(t.y)]); o.alarms = this.alarms.map(a => [r2(a.x), r2(a.y), r2(a.until - this.now)]); }
    else if (me) {
      o.alarms = this.alarms.map(a => [r2(a.x), r2(a.y), r2(a.until - this.now)]);
      if (this.now < me.trappedUntil) o.trapped = r2(me.trappedUntil - this.now);
    }
    if (this.nades.length) o.nades = this.nades.map(n => [n.id, n.kind === 'stun' ? 1 : 0, r2(n.x0), r2(n.y0), r2(n.x), r2(n.y), r2(Math.min(1, (this.now - n.t0) / NADE_FLY))]);
    if (this.blasts.length) o.blasts = this.blasts.map(b => [b.id, b.kind === 'stun' ? 1 : 0, r2(b.x), r2(b.y), b.hit ? 1 : 0, r2(b.until - this.now), !isT && me && b.by === me.num ? 1 : 0]);
    if (isT) o.flags = this.flags;
    else if (me) {
      const src = me.copy && this.students[me.copy.src];
      o.me = { out: !!me.out, known: me.known.size, kb: [...me.known].reduce((a, q) => a | (1 << q), 0), q: me.prog ? me.prog.q : -1, copyT: me.prog ? r2(me.prog.t) : 0, src: src ? src.num : null, near: (src || this.findSource(me))?.num ?? null, who: (o => o ? o.name + (o.topper ? ' (topper)' : '') : null)(src || this.findSource(me)) };
    }
    return o;
  }
}
