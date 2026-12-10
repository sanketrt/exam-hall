import { DEFAULTS, sanitize, roomSize, makeLayout, Game, step, sees, SPEED, TSPEED, angDiff } from './sim.js';
import * as net from './net.js';
import { draw, toWorld } from './render.js';

const $ = s => document.querySelector(s);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); for (const k of kids) e.append(k); return e; };
const BOT_NAMES = ['Alex', 'Bianca', 'Chip', 'Dottie', 'Echo', 'Finn', 'Gus', 'Hana', 'Ivy', 'Jojo', 'Kit', 'Lulu', 'Milo', 'Nia', 'Ozzy', 'Pip', 'Quinn', 'Rex'];
const RULES = ['rows', 'cols', 'questions', 'copySecs', 'examMin', 'angle', 'range', 'needPct'];
const touch = 'ontouchstart' in window || matchMedia('(pointer: coarse)').matches;
if (touch) document.body.classList.add('touch');

const app = { pid: null, isHost: false, conn: null, peer: null, code: null, lobby: null, view: null, screen: 'home' };
const H = { players: [], teacher: null, S: { ...DEFAULTS }, conns: new Map(), game: null, inGame: new Set(), nextPid: 1, loop: null, state: 'lobby' };

function show(id) { app.screen = id; document.querySelectorAll('.screen').forEach(s => s.classList.toggle('on', s.id === id)); }
const cleanName = n => (String(n || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 16)) || 'Player';

for (const b of document.querySelectorAll('.howtoBody')) b.append($('#howtoTpl').content.cloneNode(true));
const setNeedTxt = p => document.querySelectorAll('.needTxt').forEach(e => e.textContent = p + '%');

/* ---------------- host ---------------- */
const pl = pid => H.players.find(p => p.pid === pid);
function fixTeacher() {
  if (H.teacher && pl(H.teacher)) return;
  const willing = H.players.filter(p => !p.noTeach), humans = willing.filter(p => !p.bot);
  const pool = humans.length ? humans : willing.length ? willing : H.players;
  H.teacher = pool.length ? pool[Math.floor(Math.random() * pool.length)].pid : null;
}
function sendTo(pid, m) { if (pid === 'h') clientMsg(m); else { const c = H.conns.get(pid); if (c?.open) c.send(m); } }
function lobbyMsg(reset) {
  const cheaters = Math.max(0, H.players.length - 1);
  return { type: 'lobby', code: app.code, players: H.players.map(({ pid, name, bot, noTeach }) => ({ pid, name, bot: !!bot, noTeach: !!noTeach, host: pid === 'h' })), teacher: H.teacher, S: H.S, size: roomSize(H.S, cheaters), inGame: H.state !== 'lobby', reset: !!reset };
}
function broadcastLobby(reset) { const m = lobbyMsg(reset); for (const p of H.players) if (!p.bot) sendTo(p.pid, m); }
function hostMsg(pid, m) {
  if (!m || typeof m !== 'object') return;
  if (m.type === 'noteach') {
    const p = pl(pid); if (!p || H.state !== 'lobby') return;
    p.noTeach = !p.noTeach;
    if (p.noTeach && H.teacher === pid) { H.teacher = null; fixTeacher(); }
    broadcastLobby();
  } else if (H.game && H.inGame.has(pid) && ['in', 'flag', 'handin'].includes(m.type)) H.game.input(pid, m);
}
async function createRoom() {
  const name = cleanName($('#nameIn').value);
  $('#homeMsg').textContent = 'Creating room…';
  try {
    const { code, peer } = await net.host({
      onJoin: () => {},
      onMsg: (conn, d) => {
        if (d?.type === 'hello' && !conn.pid) {
          if (H.players.length >= 40) { conn.send({ type: 'full' }); return; }
          const pid = 'p' + H.nextPid++; conn.pid = pid; H.conns.set(pid, conn);
          H.players.push({ pid, name: cleanName(d.name) }); fixTeacher();
          conn.send({ type: 'welcome', pid }); broadcastLobby();
        } else if (conn.pid) hostMsg(conn.pid, d);
      },
      onLeave: conn => {
        if (!conn.pid || !H.conns.has(conn.pid)) return;
        H.conns.delete(conn.pid); H.players = H.players.filter(p => p.pid !== conn.pid);
        if (H.game && H.inGame.has(conn.pid)) { H.inGame.delete(conn.pid); H.game.botControl(conn.pid, true); }
        fixTeacher(); broadcastLobby();
      },
    });
    Object.assign(app, { code, peer, isHost: true, pid: 'h' });
    H.players = [{ pid: 'h', name }]; fixTeacher();
    history.replaceState(null, '', '?room=' + code);
    $('#roomTag').textContent = 'Room ' + code;
    broadcastLobby(true);
  } catch (e) { $('#homeMsg').textContent = 'Could not create a room: ' + (e.message || e.type || e); }
}
function startGame() {
  if (H.players.length < 2) return;
  const ps = H.players.map(p => ({ pid: p.pid, name: p.name, bot: !!p.bot }));
  const g = H.game = new Game(ps, H.teacher, H.S);
  H.state = 'game'; H.inGame = new Set(ps.filter(p => !p.bot).map(p => p.pid));
  for (const pid of H.inGame) sendTo(pid, g.startInfo(pid));
  broadcastLobby();
  let last = performance.now(), acc = 0;
  clearInterval(H.loop);
  H.loop = setInterval(() => {
    const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
    g.tick(dt); acc += dt;
    if (g.over) {
      clearInterval(H.loop); H.state = 'results';
      for (const pid of H.inGame) sendTo(pid, g.result);
      broadcastLobby(); return;
    }
    if (acc >= 0.05) { acc = 0; for (const pid of H.inGame) sendTo(pid, g.snap(pid)); }
  }, 1000 / 30);
}
function backToLobby() { clearInterval(H.loop); H.game = null; H.state = 'lobby'; H.inGame.clear(); fixTeacher(); broadcastLobby(true); }

/* ---------------- client ---------------- */
function toHost(m) { if (app.isHost) hostMsg('h', m); else if (app.conn?.open) app.conn.send(m); }
function clientMsg(m) {
  switch (m.type) {
    case 'welcome': app.pid = m.pid; break;
    case 'full': $('#homeMsg').textContent = 'That room is full.'; break;
    case 'lobby':
      app.lobby = m;
      if (m.reset || app.screen === 'home' || app.screen === 'lobby') { app.view = null; show('lobby'); renderLobby(); }
      break;
    case 'start': startView(m); break;
    case 'snap': if (app.view) onSnap(m); break;
    case 'end': app.view = null; showResults(m); break;
  }
}
async function joinRoom(code) {
  code = code.trim().toUpperCase();
  if (code.length !== 5) { $('#homeMsg').textContent = 'Room codes have 5 characters.'; return; }
  $('#homeMsg').textContent = 'Joining…';
  try {
    const { conn, peer } = await net.join(code, {
      onMsg: clientMsg,
      onClose: () => { alert('The host closed the room.'); location.href = location.pathname; },
    });
    Object.assign(app, { conn, peer, code, isHost: false });
    $('#roomTag').textContent = 'Room ' + code;
    conn.send({ type: 'hello', name: cleanName($('#nameIn').value) });
  } catch (e) { $('#homeMsg').textContent = e.message || String(e); }
}

/* ---------------- lobby UI ---------------- */
function renderLobby() {
  const m = app.lobby, host = app.isHost, me = m.players.find(p => p.pid === app.pid);
  const share = $('#share'); share.replaceChildren();
  const link = location.origin + location.pathname + '?room=' + m.code;
  const copyBtn = el('button', { className: 'small', textContent: 'Copy invite link', onclick: () => { navigator.clipboard?.writeText(link); copyBtn.textContent = 'Copied'; } });
  share.append('Room code', el('code', { textContent: m.code }), copyBtn);
  const list = $('#playerList'); list.replaceChildren();
  for (const p of m.players) {
    const row = el('div', { className: 'pl' }, el('span', { className: 'nm', textContent: p.name }));
    if (p.pid === app.pid) row.append(el('span', { className: 'tag', textContent: 'you' }));
    if (p.host) row.append(el('span', { className: 'tag', textContent: 'host' }));
    if (p.bot) row.append(el('span', { className: 'tag', textContent: 'bot' }));
    if (p.pid === m.teacher) row.append(el('span', { className: 'tag t', textContent: 'teacher' }));
    else if (p.noTeach) row.append(el('span', { className: 'tag', textContent: "won't teach" }));
    row.append(el('span', { className: 'sp' }));
    if (host && !m.inGame) {
      if (p.pid !== m.teacher) row.append(el('button', { className: 'small', textContent: 'Make teacher', onclick: () => { const q = pl(p.pid); if (q) q.noTeach = false; H.teacher = p.pid; broadcastLobby(); } }));
      if (p.bot) row.append(el('button', { className: 'small', textContent: '×', title: 'Remove bot', onclick: () => { H.players = H.players.filter(q => q.pid !== p.pid); fixTeacher(); broadcastLobby(); } }));
    }
    list.append(row);
  }
  $('#addBot').style.display = host && !m.inGame ? '' : 'none';
  $('#startBtn').style.display = host ? '' : 'none';
  $('#startBtn').disabled = m.inGame || m.players.length < 2;
  $('#noTeachBtn').textContent = me?.noTeach ? 'I can be the teacher' : "I won't be the teacher";
  $('#noTeachBtn').disabled = m.inGame;
  const t = m.players.find(p => p.pid === m.teacher);
  $('#lobbyNote').textContent = m.inGame ? 'An exam is in progress. You will join the next round.'
    : m.players.length < 2 ? 'Add a bot or invite a friend: you need at least 2 players.'
    : `${t ? (t.pid === app.pid ? 'You' : t.name) : 'Nobody'} will be the teacher. ${m.players.length - 1} cheater${m.players.length > 2 ? 's' : ''}.`;
  $('#rulesWho').textContent = host ? 'you set these' : 'the host sets these';
  const S = m.S, auto = $('#r_auto');
  auto.checked = S.auto; auto.disabled = !host;
  for (const k of RULES) {
    const i = $('#r_' + k);
    const v = (k === 'rows' || k === 'cols') && S.auto ? m.size[k] : S[k];
    if (document.activeElement !== i) i.value = v;
    i.disabled = !host || ((k === 'rows' || k === 'cols') && S.auto);
  }
  setNeedTxt(S.needPct);
}
function readRules() {
  const S = { auto: $('#r_auto').checked };
  for (const k of RULES) S[k] = $('#r_' + k).value;
  H.S = sanitize(S); broadcastLobby();
}
$('#r_auto').addEventListener('change', readRules);
for (const k of RULES) { $('#r_' + k).addEventListener('change', readRules); }
$('#addBot').onclick = () => {
  const used = new Set(H.players.map(p => p.name)), nm = BOT_NAMES.find(n => !used.has('Bot ' + n)) || BOT_NAMES[0] + H.nextPid;
  H.players.push({ pid: 'b' + H.nextPid++, name: 'Bot ' + nm, bot: true }); fixTeacher(); broadcastLobby();
};
$('#noTeachBtn').onclick = () => toHost({ type: 'noteach' });
$('#startBtn').onclick = () => app.isHost && startGame();
$('#backBtn').onclick = () => app.isHost && backToLobby();

/* ---------------- game view ---------------- */
const keys = new Set(), joy = { x: 0, y: 0 };
let copyHeld = false, mouse = null, cam = null, lastRender = [];
function startView(m) {
  const L = makeLayout(m.rows, m.cols);
  app.view = { L, S: m.S, role: m.role, me: { ...m.you }, myNum: m.you.num, seat: m.you.seat, snap: null, disp: new Map(), teacher: { x: L.W / 2, y: 1.9, aim: Math.PI / 2 }, teacherName: m.teacherName, cap: m.cap, need: m.need, lastSend: 0, walking: false };
  document.body.classList.toggle('teacher', m.role === 'teacher'); document.body.classList.toggle('cheater', m.role === 'cheater');
  keys.clear(); copyHeld = false; show('game');
}
function onSnap(m) { app.view.snap = m; }
const lerpA = (a, b, k) => a + angDiff(b, a) * k;
function frame(ts) {
  requestAnimationFrame(frame);
  const v = app.view;
  if (!v || app.screen !== 'game') { frame.last = ts; return; }
  const dt = Math.min(0.1, (ts - (frame.last || ts)) / 1000); frame.last = ts;
  let dx = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0) + joy.x;
  let dy = (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - (keys.has('w') || keys.has('arrowup') ? 1 : 0) + joy.y;
  const teach = v.role === 'teacher', me = v.me, ox = me.x, oy = me.y;
  if (Math.hypot(dx, dy) > 0.05) [me.x, me.y] = step(v.L, me.x, me.y, dx, dy, teach ? TSPEED : SPEED, dt);
  v.walking = Math.hypot(me.x - ox, me.y - oy) > 1e-4;
  if (teach && mouse && cam) { const [wx, wy] = toWorld(cam, mouse.x, mouse.y); if (Math.hypot(wx - me.x, wy - me.y) > 0.2) me.aim = Math.atan2(wy - me.y, wx - me.x); }
  if (ts - v.lastSend > 50) { v.lastSend = ts; toHost({ type: 'in', x: me.x, y: me.y, aim: me.aim, copy: copyHeld || keys.has(' ') }); }
  const snap = v.snap, k = Math.min(1, dt * 14), students = [], seen = new Set();
  if (snap) {
    for (const e of snap.st) {
      const [num, x, y, face, bits, name, known] = e; seen.add(num);
      let d = v.disp.get(num);
      if (!d) { d = { x, y, face }; v.disp.set(num, d); }
      d.x += (x - d.x) * k; d.y += (y - d.y) * k; d.face = lerpA(d.face, face, k);
      const mine = num === v.myNum;
      if (teach && !sees(me, d.x, d.y, v.S, 1, 0.3)) continue;
      students.push({ num, x: mine ? me.x : d.x, y: mine ? me.y : d.y, face: d.face, walking: mine ? v.walking : !!(bits & 1), copying: !!(bits & 2), writing: !!(bits & 4), topper: !!(bits & 8), flagged: !!(bits & 16), name, known, me: mine });
    }
    for (const n of v.disp.keys()) if (!seen.has(n)) v.disp.delete(n);
    if (!teach) { const t = v.teacher; t.x += (snap.T.x - t.x) * k; t.y += (snap.T.y - t.y) * k; t.aim = lerpA(t.aim, snap.T.aim, k); }
  }
  lastRender = students;
  cam = draw($('#cv'), { L: v.L, S: v.S, role: v.role, teacher: teach ? me : v.teacher, students, teacherName: v.teacherName }, ts / 1000);
  hud(v);
}
requestAnimationFrame(frame);

const fmt = t => { t = Math.max(0, Math.ceil(t)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
let hudKey = '';
function hud(v) {
  const s = v.snap; if (!s) return;
  $('#hudTime').textContent = fmt(s.t); $('#hudTime').classList.toggle('low', s.t < 30);
  $('#hudRole').textContent = v.role === 'teacher' ? 'You are the teacher' : `You are #${v.myNum}, a cheater`;
  let html, hint;
  if (v.role === 'teacher') {
    const key = 'T' + s.flags.join(',');
    if (key !== hudKey) {
      hudKey = key;
      const box = $('#hudInfo'); box.replaceChildren(el('div', { textContent: `Your list: ${s.flags.length}/${v.cap} (need ${v.need} correct)` }));
      const chips = el('div', { className: 'chips' });
      for (const n of s.flags) chips.append(el('span', { className: 'chip', textContent: `#${n} ×`, title: 'Remove from list', onclick: () => toHost({ type: 'flag', num: n }) }));
      box.append(chips);
    }
    hint = s.flags.length >= v.cap ? 'List is full. Click a name to remove it.' : touch ? 'Drag to look around, tap a student to note them.' : 'Aim with the mouse, click a student to note them.';
  } else {
    const me = s.me, Q = v.S.questions, seated = Math.hypot(v.me.x - v.seat.x, v.me.y - v.seat.y) < 0.5;
    html = `<div>Answers <span class="pips">${'●'.repeat(me.known)}${'○'.repeat(Q - me.known)}</span> ${me.known}/${Q} · ${seated ? 'in your seat ✓' : '<b>out of seat</b>'}</div><div class="bar"><i style="width:${(me.copyT / v.S.copySecs * 100).toFixed(1)}%"></i></div>`;
    if (html !== hudKey) { hudKey = html; $('#hudInfo').innerHTML = html; }
    hint = me.src != null ? `Copying from #${me.src}…` : me.known >= Q ? (seated ? 'All answers. Stay in your seat!' : 'All answers! Get back to your seat.')
      : me.near != null ? `${touch ? 'Hold Copy' : 'Hold Space'} to copy from #${me.near}` : 'Stand next to someone with an answer you lack (the topper is yellow).';
    if (s.t < 30 && !seated) hint = 'Time is almost up: get back to your seat!';
  }
  $('#hint').textContent = hint;
}

/* ---------------- input ---------------- */
const typing = e => e.target.tagName === 'INPUT';
addEventListener('keydown', e => {
  if (typing(e) || app.screen !== 'game') return;
  const k = e.key.toLowerCase(); keys.add(k);
  if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
});
addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
addEventListener('blur', () => { keys.clear(); copyHeld = false; });
const cv = $('#cv');
function pick(px, py) {
  if (!cam) return null;
  const [wx, wy] = toWorld(cam, px, py);
  let best = null, bd = 0.5;
  for (const s of lastRender) { const d = Math.hypot(s.x - wx, s.y - wy); if (d < bd) { bd = d; best = s; } }
  return best;
}
let down = null;
cv.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' || down) mouse = { x: e.offsetX, y: e.offsetY }; });
cv.addEventListener('pointerdown', e => { down = { x: e.offsetX, y: e.offsetY, t: performance.now() }; mouse = { x: e.offsetX, y: e.offsetY }; cv.setPointerCapture(e.pointerId); });
cv.addEventListener('pointerup', e => {
  if (down && app.view?.role === 'teacher' && Math.hypot(e.offsetX - down.x, e.offsetY - down.y) < 12) {
    const s = pick(e.offsetX, e.offsetY); if (s) toHost({ type: 'flag', num: s.num });
  }
  down = null;
});
cv.addEventListener('pointercancel', () => down = null);
const joyEl = $('#joy'), knob = $('#knob');
let joyId = null;
const joyMove = e => {
  const r = joyEl.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, R = r.width / 2;
  let x = (e.clientX - cx) / R, y = (e.clientY - cy) / R; const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
  joy.x = x; joy.y = y; knob.style.transform = `translate(${x * R * 0.6}px,${y * R * 0.6}px)`;
};
joyEl.addEventListener('pointerdown', e => { joyId = e.pointerId; joyEl.setPointerCapture(e.pointerId); joyMove(e); });
joyEl.addEventListener('pointermove', e => e.pointerId === joyId && joyMove(e));
const joyEnd = e => { if (e.pointerId !== joyId) return; joyId = null; joy.x = joy.y = 0; knob.style.transform = ''; };
joyEl.addEventListener('pointerup', joyEnd); joyEl.addEventListener('pointercancel', joyEnd);
const cb = $('#copyBtn');
const setCopy = on => { copyHeld = on; cb.classList.toggle('held', on); };
cb.addEventListener('pointerdown', e => { e.preventDefault(); cb.setPointerCapture(e.pointerId); setCopy(true); });
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) cb.addEventListener(ev, () => setCopy(false));
cb.addEventListener('contextmenu', e => e.preventDefault());
$('#handinBtn').onclick = () => { if (confirm('Hand in your list now? This ends the exam.')) toHost({ type: 'handin' }); };

/* ---------------- results ---------------- */
function showResults(r) {
  document.body.classList.remove('teacher', 'cheater');
  const mine = r.cheaters.find(c => c.pid === app.pid), iAmT = r.teacherPid === app.pid;
  $('#resHead').textContent = iAmT ? (r.teacherWin ? 'You caught them. Teacher wins!' : 'Too many got away. Teacher loses.')
    : mine ? (mine.pass ? 'You passed!' : 'You failed.') : 'Exam over';
  $('#resSub').textContent = `${r.teacher} (teacher) named ${r.correct} cheater${r.correct === 1 ? '' : 's'} correctly${r.wrong ? ` and ${r.wrong} innocent student${r.wrong === 1 ? '' : 's'}` : ''}; needed ${r.need} of ${r.cap}. ${r.teacherWin ? 'Teacher wins.' : 'Teacher loses.'}`;
  const t = $('#resTable'); t.replaceChildren();
  t.append(el('tr', {}, ...['Cheater', 'ID', 'Answers', 'In seat', 'On list', 'Result'].map(h => el('th', { textContent: h }))));
  for (const c of r.cheaters) t.append(el('tr', {},
    el('td', { textContent: c.name + (c.pid === app.pid ? ' (you)' : '') }), el('td', { textContent: '#' + c.num }), el('td', { textContent: `${c.known}/${r.Q}` }),
    el('td', { textContent: c.seated ? 'yes' : 'no' }), el('td', { textContent: c.flagged ? 'yes' : 'no' }),
    el('td', { className: c.pass ? 'pass' : 'fail', textContent: c.pass ? 'PASS' : 'FAIL' })));
  $('#backBtn').style.display = app.isHost ? '' : 'none';
  $('#resWait').style.display = app.isHost ? 'none' : '';
  show('results');
}

/* ---------------- home ---------------- */
$('#nameIn').value = localStorage.getItem('examhall-name') || '';
$('#nameIn').addEventListener('change', () => localStorage.setItem('examhall-name', $('#nameIn').value.trim()));
const needName = () => { if (!$('#nameIn').value.trim()) { $('#homeMsg').textContent = 'Enter your name first.'; $('#nameIn').focus(); return false; } localStorage.setItem('examhall-name', $('#nameIn').value.trim()); return true; };
$('#createBtn').onclick = () => needName() && createRoom();
$('#joinBtn').onclick = () => needName() && joinRoom($('#codeIn').value);
$('#codeIn').addEventListener('keydown', e => e.key === 'Enter' && $('#joinBtn').click());
const qr = new URLSearchParams(location.search).get('room');
if (qr) { $('#codeIn').value = qr.toUpperCase(); $('#homeMsg').textContent = 'Enter your name and press Join.'; }
setNeedTxt(DEFAULTS.needPct);
show('home');
