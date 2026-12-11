import { DEFAULTS, sanitize, roomSize, makeLayout, Game, step, sees, SPEED, TSPEED, CELL, angDiff } from './sim.js';
import * as net from './net.js';
import { qrCanvas, scanQR } from './qr.js';
// Inside the Android app the page lives at https://localhost, so anything shared with other people points at the website.
const IN_APP = !!window.Capacitor?.isNativePlatform?.();
const SITE = IN_APP ? 'https://sanketr.com/exhall/' : location.origin + location.pathname;
// The app has no short /guide address, and new windows don't work there: open guide.html in place. Caught at click time,
// so links added later (like the one in the How to play card) work too.
if (IN_APP) { document.body.classList.add('inapp'); document.addEventListener('click', e => { const a = e.target.closest?.('a[href="guide"], a[href^="guide#"], a[href="privacy"], a[href^="privacy#"], a[href="terms"]'); if (a) { e.preventDefault(); const h = a.getAttribute('href'), i = h.search(/#|$/); location.href = h.slice(0, i) + '.html' + h.slice(i); } }, true); }
import { draw, toWorld, minimap } from './render.js';
import { icon } from './icons.js';
import { TOOLS, BINO_RANGE, DRINK_MUL, DRINK_SECS, SMOG_SECS, SMOG_LINGER, smogRange, STUN_SECS, stunRange, TRAP_N, TRAP_SECS, trapSpotOk, cleanLook, randomLook } from './looks.js';
import { P, onChange, configured, initAuth, signIn, signOutUser, kit, consume, useItem, recordGame, setUse, have, isAdmin, onGrant, adminUsers, adminGrant, deleteAccount, REQ, onRequests, requestCoins, cancelRequest, closeRequest } from './profile.js';
import { openShop, shopBack, openHistory, preview } from './shop.js';
import { startBackground, confetti, countUp, sfx, isMuted, setMuted, startAmbience, stopAmbience } from './fx.js';
import { startDemo, stopDemo } from './attract.js';
import { ACTIONS, bindings, bind, actionFor, resetKeys, isDefault, codeLabel, keyLabel, moveLabel } from './keys.js';

const $ = s => document.querySelector(s);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); for (const k of kids) e.append(k); return e; };
const BOT_NAMES = ['Alex', 'Bianca', 'Chip', 'Dottie', 'Echo', 'Finn', 'Gus', 'Hana', 'Ivy', 'Jojo', 'Kit', 'Lulu', 'Milo', 'Nia', 'Ozzy', 'Pip', 'Quinn', 'Rex'];
const RULES = ['rows', 'cols', 'questions', 'copySecs', 'examMin', 'angle', 'range', 'needPct'];
const touch = 'ontouchstart' in window || matchMedia('(pointer: coarse)').matches;
const phoneLand = matchMedia('(orientation: landscape) and (max-height: 560px)'); // same query as the landscape CSS
if (touch) document.body.classList.add('touch');

const app = { pid: null, isHost: false, conn: null, peer: null, code: null, lobby: null, view: null, screen: 'home' };
const H = { players: [], teacher: null, S: { ...DEFAULTS }, conns: new Map(), game: null, inGame: new Set(), nextPid: 1, loop: null, state: 'lobby' };

function show(id) {
  app.screen = id; document.body.dataset.screen = id; document.body.classList.toggle('noBg', id === 'game');
  document.querySelectorAll('.screen').forEach(s => s.classList.toggle('on', s.id === id));
  if (id === 'home') startDemo(); else stopDemo();
  if (id !== 'game') landscape(false);
  scrollTo(0, 0);
}
// Phones play in landscape: the room sits in the middle with the controls on either side. The app locks
// the orientation natively; Android browsers need fullscreen to lock it; iPhone browsers can't, so you rotate by hand.
let landOn = false;
async function landscape(on) {
  if (!touch || on === landOn) return;
  landOn = on;
  try {
    const so = window.Capacitor?.isNativePlatform?.() && (window.Capacitor.Plugins?.ScreenOrientation || window.Capacitor.registerPlugin?.('ScreenOrientation'));
    if (so) { await so.lock({ orientation: on ? 'landscape' : 'portrait' }); return; }
    if (on) { if (!document.fullscreenElement) await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }); await screen.orientation?.lock?.('landscape'); }
    else { screen.orientation?.unlock?.(); if (document.fullscreenElement) await document.exitFullscreen?.(); }
  } catch {}
}
function setRoomTag(code) { $('#leaveBtn').hidden = false; const t = $('#roomTag'); t.hidden = false; t.replaceChildren(...(code ? ['Room ', el('b', { textContent: code })] : [el('b', { textContent: 'Nearby game' })])); }
function homeMsg(txt, err) { const m = $('#homeMsg'); m.textContent = txt; m.classList.toggle('err', !!err); }
const hue = s => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
const avatar = (p, teach) => { const c = el('canvas', { className: 'av' }); requestAnimationFrame(() => preview(c, teach ? 'teacher' : 'student', teach ? p.looks?.teacher : p.looks?.student)); return p.bot ? el('span', { className: 'avw' }, c, el('span', { className: 'botb', textContent: '🤖' })) : el('span', { className: 'avw' }, c); };
const seenPids = new Set();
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
  return { type: 'lobby', code: app.code, players: H.players.map(({ pid, name, bot, noTeach, looks }) => ({ pid, name, bot: !!bot, noTeach: !!noTeach, host: pid === 'h', looks })), teacher: H.teacher, S: H.S, size: roomSize(H.S, cheaters), inGame: H.state !== 'lobby', reset: !!reset };
}
function broadcastLobby(reset) { const m = lobbyMsg(reset); for (const p of H.players) if (!p.bot) sendTo(p.pid, m); }
function hostMsg(pid, m) {
  if (!m || typeof m !== 'object') return;
  if (m.type === 'kit') {
    const p = pl(pid); if (!p) return;
    Object.assign(p, cleanKit(m)); broadcastLobby();
  } else if (m.type === 'noteach') {
    const p = pl(pid); if (!p || H.state !== 'lobby') return;
    p.noTeach = !p.noTeach;
    if (p.noTeach && H.teacher === pid) { H.teacher = null; fixTeacher(); }
    broadcastLobby();
  } else if (H.game && H.inGame.has(pid) && ['in', 'flag', 'handin', 'leavehall', 'use'].includes(m.type)) H.game.input(pid, m);
}
async function createRoom(nearby) {
  const name = cleanName($('#nameIn').value);
  homeMsg(nearby ? 'Setting up a nearby game…' : 'Creating room…');
  try {
    const handlers = {
      onJoin: () => {},
      onMsg: (conn, d) => {
        if (d?.type === 'hello' && !conn.pid) {
          if (H.players.length >= 40) { conn.send({ type: 'full' }); return; }
          const pid = 'p' + H.nextPid++; conn.pid = pid; H.conns.set(pid, conn);
          H.players.push({ pid, name: cleanName(d.name), ...cleanKit(d) }); fixTeacher();
          conn.send({ type: 'welcome', pid }); broadcastLobby();
        } else if (conn.pid) hostMsg(conn.pid, d);
      },
      onLeave: conn => {
        if (!conn.pid || !H.conns.has(conn.pid)) return;
        H.conns.delete(conn.pid); H.players = H.players.filter(p => p.pid !== conn.pid);
        if (H.game && H.inGame.has(conn.pid)) { H.inGame.delete(conn.pid); H.game.botControl(conn.pid, true); }
        fixTeacher(); broadcastLobby();
      },
    };
    let r = null;
    if (!nearby) try { r = await net.host(handlers); } catch (e) { if (!['network', 'server-error', 'socket-error', 'socket-closed', 'browser-incompatible'].includes(e.type)) throw e; }
    if (!r) { r = net.hostNearby(handlers); if (!nearby) toast("No internet, so this is a nearby game: add players by QR", 'y'); }
    const { code, peer } = r;
    Object.assign(app, { code, peer, isHost: true, pid: 'h' });
    H.players = [{ pid: 'h', name, ...cleanKit(kit()) }]; fixTeacher();
    if (code) history.replaceState(null, '', '?room=' + code);
    setRoomTag(code);
    broadcastLobby(true);
  } catch (e) { homeMsg('Could not create a room: ' + (e.message || e.type || e), true); }
}
function startGame() {
  if (H.players.length < 2) return;
  const ps = H.players.map(p => ({ pid: p.pid, name: p.name, bot: !!p.bot, looks: p.looks, tools: p.tools }));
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
    case 'full': homeMsg('That room is full.', true); break;
    case 'lobby':
      app.lobby = m;
      if (m.reset || app.screen === 'home' || app.screen === 'lobby') { app.view = null; show('lobby'); renderLobby(); setTimeout(syncKit); }
      break;
    case 'start': startView(m); break;
    case 'snap': if (app.view) onSnap(m); break;
    case 'end': app.view = null; stopAmbience(); sfx('bell'); showResults(m); break;
    case 'closed': goHome('The host closed the room.'); break;
  }
}
async function joinRoom(code) {
  code = code.trim().toUpperCase();
  if (code.length !== 5) { homeMsg('Room codes have 5 characters.', true); return; }
  homeMsg('Joining…');
  try {
    const { conn, peer } = await net.join(code, {
      onMsg: clientMsg,
      onClose: () => !app.leaving && goHome('The host closed the room.'),
    });
    Object.assign(app, { conn, peer, code, isHost: false });
    setRoomTag(code);
    conn.send({ type: 'hello', name: cleanName($('#nameIn').value), ...kit() });
  } catch (e) { homeMsg(e.message || String(e), true); }
}

/* ---------------- lobby UI ---------------- */
function renderLobby() {
  const m = app.lobby, host = app.isHost, me = m.players.find(p => p.pid === app.pid);
  const share = $('#share'); share.replaceChildren();
  if (m.code) {
    const link = SITE + '?room=' + m.code;
    const copyBtn = el('button', { className: 'small', textContent: 'Copy invite link', onclick: () => { navigator.clipboard?.writeText(link); copyBtn.textContent = 'Copied ✓'; setTimeout(() => copyBtn.textContent = 'Copy invite link', 1500); } });
    share.append(el('span', { className: 'code', textContent: m.code, title: 'Room code' }), copyBtn);
  } else share.append(el('span', { className: 'code nearby', textContent: 'Nearby game', title: 'Players join by QR, no internet needed' }));
  if (host && !m.inGame) share.append(el('button', { className: 'small' + (m.code ? '' : ' primary'), textContent: m.code ? 'Add nearby player' : 'Add player (QR)', title: 'Pair a phone on the same Wi‑Fi by QR, no internet needed', onclick: qrHost }));
  $('#pCount').textContent = m.players.length;
  const list = $('#playerList'); list.replaceChildren();
  for (const p of m.players) {
    const isT = p.pid === m.teacher, row = el('div', { className: 'pl' + (isT ? ' teach' : '') + (p.pid === app.pid ? ' me' : '') + (seenPids.has(p.pid) ? '' : ' new') }, avatar(p, isT), el('span', { className: 'nm', textContent: p.name }));
    if (p.pid === app.pid) row.append(el('span', { className: 'tag', textContent: 'you' }));
    if (p.host) row.append(el('span', { className: 'tag', textContent: 'host' }));
    row.append(el('span', { className: 'tag ' + (isT ? 't' : 'c'), textContent: isT ? '🔦 teacher' : 'cheater' }));
    if (!isT && p.noTeach) row.append(el('span', { className: 'tag', textContent: "won't teach" }));
    row.append(el('span', { className: 'sp' }));
    if (host && !m.inGame) {
      const acts = el('span', { className: 'acts' });
      if (!isT) acts.append(el('button', { className: 'small mk', title: 'Make teacher', onclick: () => { const q = pl(p.pid); if (q) q.noTeach = false; H.teacher = p.pid; broadcastLobby(); } }, '🔦', el('span', { className: 'lbl', textContent: ' Make teacher' })));
      if (p.bot) acts.append(el('button', { className: 'small icon', textContent: '×', title: 'Remove bot', onclick: () => { H.players = H.players.filter(q => q.pid !== p.pid); fixTeacher(); broadcastLobby(); } }));
      row.append(acts);
    }
    list.append(row); if (!seenPids.has(p.pid)) { seenPids.add(p.pid); if (seenPids.size > 1) sfx('pop'); }
  }
  $('#addBot').style.display = host && !m.inGame ? '' : 'none';
  $('#startBtn').style.display = host ? '' : 'none';
  $('#startBtn').disabled = m.inGame || m.players.length < 2;
  $('#noTeachBtn').textContent = me?.noTeach ? 'I can be the teacher' : "I won't be the teacher";
  $('#noTeachBtn').disabled = m.inGame;
  const t = m.players.find(p => p.pid === m.teacher);
  const note = $('#lobbyNote'); note.replaceChildren();
  if (m.inGame) note.append('An exam is in progress. You will join the next round.');
  else if (m.players.length < 2) note.append('Add a bot or invite a friend: you need at least 2 players.');
  else note.append(el('b', { textContent: t ? (t.pid === app.pid ? 'You' : t.name) : 'Nobody' }), ` will be the teacher, against ${m.players.length - 1} cheater${m.players.length > 2 ? 's' : ''}.`, host ? '' : ' Waiting for the host to start.');
  $('#rulesWho').textContent = host ? 'you set these' : 'the host sets these';
  const S = m.S, auto = $('#r_auto');
  auto.checked = S.auto; auto.disabled = !host;
  $('#r_tools').checked = S.tools; $('#r_tools').disabled = !host;
  renderKit(S);
  for (const k of RULES) {
    const i = $('#r_' + k);
    const v = (k === 'rows' || k === 'cols') && S.auto ? m.size[k] : S[k];
    if (document.activeElement !== i) i.value = v;
    i.disabled = !host || ((k === 'rows' || k === 'cols') && S.auto);
  }
  setNeedTxt(S.needPct);
}
function readRules() {
  const S = { auto: $('#r_auto').checked, tools: $('#r_tools').checked };
  for (const k of RULES) S[k] = $('#r_' + k).value;
  H.S = sanitize(S); broadcastLobby();
}
$('#r_auto').addEventListener('change', readRules);
$('#r_tools').addEventListener('change', readRules);
for (const k of RULES) { $('#r_' + k).addEventListener('change', readRules); }
$('#addBot').onclick = () => {
  const used = new Set(H.players.map(p => p.name)), nm = BOT_NAMES.find(n => !used.has('Bot ' + n)) || BOT_NAMES[0] + H.nextPid;
  H.players.push({ pid: 'b' + H.nextPid++, name: 'Bot ' + nm, bot: true, looks: { student: randomLook('student'), teacher: randomLook('teacher') }, tools: {} }); fixTeacher(); broadcastLobby();
};
$('#noTeachBtn').onclick = () => toHost({ type: 'noteach' });
$('#startBtn').onclick = () => app.isHost && startGame();
$('#backBtn').onclick = () => app.isHost && backToLobby();

/* ---------------- game view ---------------- */
const keys = new Set(), joy = { x: 0, y: 0 };
let copyHeld = false, copyLock = false, mouse = null, cam = null, lastRender = [];
function startView(m) {
  const L = makeLayout(m.rows, m.cols);
  app.view = { L, S: m.S, role: m.role, me: { ...m.you }, myNum: m.you.num, seat: m.you.seat, speed: m.you.speed || (m.role === 'teacher' ? TSPEED : SPEED), items: { ...m.items }, tlook: m.tlook, looks: new Map((m.looks || []).map(l => [l[0], l[3]])), deskItems: (m.looks || []).filter(l => l[3].desk !== 'none').map(l => [l[1], l[2], l[3].desk]), snap: null, disp: new Map(), teacher: { x: L.W / 2, y: 1.9, aim: Math.PI / 2 }, teacherName: m.teacherName, cap: m.cap, need: m.need, lastSend: 0, walking: false };
  document.body.classList.toggle('teacher', m.role === 'teacher'); document.body.classList.toggle('cheater', m.role === 'cheater');
  setTimeout(() => { if (m.bino) toast(m.role === 'teacher' ? `🔭 Binoculars on: your vision reaches ${BINO_RANGE} desks further` : `🔭 The teacher brought binoculars: their vision reaches ${BINO_RANGE} desks further`, m.role === 'teacher' ? 'g' : 'r'); if (m.used?.skates) toast('🛼 Skates on: you move 30% faster', 'g'); if (m.items?.drink) toast(`⚡ Energy drink ready: press ${touch ? 'its button' : keyLabel('drink')}`, 'y'); if (m.items?.smog) toast(`💨 Smog grenade ready: press ${touch ? 'its button' : keyLabel('smog')}`, 'y'); if (m.items?.stun) toast(`💥 Stun grenade ready: press ${touch ? 'its button' : keyLabel('stun')}`, 'y'); if (m.items?.trap) toast(`🪤 ${TRAP_N} traps ready: press ${touch ? 'its button' : keyLabel('trap')} in an aisle to drop one`, 'y'); }, 600);
  v_items();
  keys.clear(); copyHeld = false; setLock(false); hudKey = ''; $('#leaveHallBtn').hidden = true; $('#outBanner').hidden = true; cb.style.visibility = ''; app.view.prevKnown = 0; app.view.prevFlags = 0; app.view.floats = []; $('#fxBar').replaceChildren(); $('#boostFx').style.opacity = 0; show('game');
  consume(m.used);
  const T = m.role === 'teacher', ctrl = touch ? 'the joystick' : moveLabel();
  $('#introRole').textContent = T ? 'You are the' : 'You are a';
  $('#introRole').style.color = T ? 'var(--grn)' : 'var(--yel)';
  $('#introSub').textContent = T ? 'Teacher' : `Cheater · #${m.you.num}`;
  requestAnimationFrame(() => preview($('#introAv'), T ? 'teacher' : 'student', T ? m.tlook : app.view.looks.get(m.you.num), {}));
  sfx('bell'); startAmbience(); app.view.used = m.used || {};
  if (m.bino) setTimeout(() => sfx('zoom'), 700);
  const tips = T ? [`Walk with ${ctrl}; ${touch ? 'the right stick aims' : 'aim with the mouse'} your vision.`, 'NPCs never move. Anyone walking, or copying with their head turned, is a cheater.', `${touch ? 'Tap' : 'Click'} a student to note their ID. You can list ${m.cap} and need ${m.need} right.`]
    : [`Your seat is marked. Walk with ${ctrl}.`, `Stand next to the yellow topper (or a cheater with answers) and ${touch ? 'hold Copy, or tap it to keep copying' : `hold ${keyLabel('copy')}, or press ${keyLabel('lock')} to keep copying hands-free`}.`, 'Stay out of the teacher\'s green vision cone, and be back in your seat at the bell.'];
  $('#introTips').replaceChildren(...tips.map(t => el('li', { textContent: t })));
  $('#intro').hidden = false;
  clearTimeout(startView.t); startView.t = setTimeout(() => $('#intro').hidden = true, 7000);
}
$('#introBtn').onclick = () => { $('#intro').hidden = true; landscape(true); };
$('#gLeave').onclick = () => $('#leaveBtn').click();
const TOAST_ICON = { '💥': 'stun', '🔭': 'binoculars', '🛼': 'skates', '⚡': 'drink', '💨': 'smog', '🪤': 'trap' };
function toast(txt, cls = '') { const ic = Object.keys(TOAST_ICON).find(e => txt.startsWith(e)); const t = el('div', { className: 'toast ' + cls }); if (ic) { t.append(icon(TOAST_ICON[ic]), txt.slice(ic.length).trim()); } else t.textContent = txt; $('#toasts').append(t); setTimeout(() => t.remove(), 2300); }
function onSnap(m) {
  const v = app.view, p = v.snap || {};
  if (m.stun > 0 && !(p.stun > 0)) { v.stunFlash = 0; if (v.role === 'teacher') { toast('💥 Stunned! You can\'t see or move', 'r'); sfx('stunHit'); } else { toast('💥 Flashbang! The teacher is frozen: go!', 'g'); sfx('stun'); } }
  for (const [id, , , , hit, , mine] of m.blasts || []) if (mine && !(v.seenBlast ||= new Set()).has(id)) { v.seenBlast.add(id); if (!hit) { toast('💨 Missed! Grenades only work within about 2 desks: face the teacher and throw', 'y'); sfx('puff'); } }
  if (m.smog > 0 && !(p.smog > 0)) { toast(v.role === 'teacher' ? '💨 Smog! You can barely see for a few seconds' : '💨 Smog! The teacher is half blind: move now', v.role === 'teacher' ? 'r' : 'g'); sfx('smog'); }
  if (m.trapped > 0 && !(p.trapped > 0)) { toast('🪤 Trapped! Stuck for a moment, and the teacher heard it', 'r'); sfx('snap'); buzz(120); }
  if (v.role === 'teacher' && (m.alarms?.length || 0) > (p.alarms?.length || 0)) { toast('🪤 Snap! Someone stepped in a trap', 'g'); sfx('alarm'); }
  else if (v.role !== 'teacher' && !(m.trapped > 0) && (m.alarms?.length || 0) > (p.alarms?.length || 0)) toast('🪤 Someone got caught in a trap', 'y');
  if (m.items) {
    for (const k of ['drink', 'smog', 'stun']) if (v.items[k] && !m.items[k]) useItem(k);
    if (JSON.stringify(m.items) !== JSON.stringify(v.items)) { v.items = { ...m.items }; v_items(); }
  }
  app.view.snap = m;
}
const lerpA = (a, b, k) => a + angDiff(b, a) * k;
function frame(ts) {
  requestAnimationFrame(frame);
  const v = app.view;
  if (!v || app.screen !== 'game') { frame.last = ts; return; }
  const dt = Math.min(0.1, (ts - (frame.last || ts)) / 1000); frame.last = ts;
  let dx = (keys.has('right') ? 1 : 0) - (keys.has('left') ? 1 : 0) + joy.x;
  let dy = (keys.has('down') ? 1 : 0) - (keys.has('up') ? 1 : 0) + joy.y;
  const teach = v.role === 'teacher', me = v.me, ox = me.x, oy = me.y;
  v.out = !teach && !!v.snap?.me?.out;
  if (v.out) { dx = dy = 0; me.x = v.seat.x; me.y = v.seat.y; if (copyLock) setLock(false); }
  if (teach && v.snap?.stun > 0) dx = dy = 0;
  if (!teach && v.snap?.trapped > 0) { dx = dy = 0; const e = v.snap.st.find(e => e[0] === v.myNum); if (e) { me.x = e[1]; me.y = e[2]; } }
  if (Math.hypot(dx, dy) > 0.05) [me.x, me.y] = step(v.L, me.x, me.y, dx, dy, v.speed * (v.snap?.boost > 0 ? DRINK_MUL : 1), dt);
  if (!teach && v.seat) {
    const sx = v.seat.x - me.x, sy = v.seat.y - me.y, sd = Math.hypot(sx, sy), im = Math.hypot(dx, dy);
    if (sd > 0.002 && sd < 0.9 && (im < 0.05 || (dx * sx + dy * sy) / (im * sd) > 0.7)) {
      const st = Math.min(sd, dt * 3 + sd * Math.min(1, dt * 8));
      if (st >= sd - 0.01) { me.x = v.seat.x; me.y = v.seat.y; } else { me.x += sx / sd * st; me.y += sy / sd * st; }
    }
  }
  v.walking = Math.hypot(me.x - ox, me.y - oy) > 1e-4;
  audio(v, dt, teach);
  if (v.walking && copyLock) setLock(false);
  // With a mouse, grenades fly towards the pointer; on touch screens, the way you're facing.
  v.throwAim = null;
  if (!teach && mouse?.kind === 'mouse' && cam) { const [wx, wy] = toWorld(cam, mouse.x, mouse.y); if (Math.hypot(wx - me.x, wy - me.y) > 0.3) v.throwAim = Math.atan2(wy - me.y, wx - me.x); }
  if (teach && aimStick.on && Math.hypot(aimStick.x, aimStick.y) > 0.3 && !(v.snap?.stun > 0)) me.aim = Math.atan2(aimStick.y, aimStick.x);
  if (teach && mouse && cam && !(v.snap?.stun > 0)) { const [wx, wy] = toWorld(cam, mouse.x, mouse.y); if (Math.hypot(wx - me.x, wy - me.y) > 0.2) me.aim = Math.atan2(wy - me.y, wx - me.x); }
  if (ts - v.lastSend > 50) { v.lastSend = ts; toHost({ type: 'in', x: me.x, y: me.y, aim: me.aim, copy: copyHeld || copyLock || keys.has('copy') }); }
  const snap = v.snap, k = Math.min(1, dt * 14), students = [], seen = new Set(), vs = snap?.smog > 0 || snap?.stun > 0 ? { ...v.S, range: Math.min(smogRange(v.S.range, snap.smog || 0), stunRange(v.S.range, snap.stun || 0)) } : v.S;
  effects(v, snap, dt, ts);
  if (snap) {
    for (const e of snap.st) {
      const [num, x, y, face, bits, name, known, out] = e; seen.add(num);
      let d = v.disp.get(num);
      if (!d) { d = { x, y, face }; v.disp.set(num, d); }
      d.x += (x - d.x) * k; d.y += (y - d.y) * k; d.face = lerpA(d.face, face, k);
      const mine = num === v.myNum;
      if (teach && !sees(me, d.x, d.y, vs, 1, 0.3)) continue;
      students.push({ num, x: mine ? me.x : d.x, y: mine ? me.y : d.y, face: d.face, walking: mine ? v.walking : !!(bits & 1), copying: !!(bits & 2), writing: !!(bits & 4), topper: !!(bits & 8), flagged: !!(bits & 16), name, known, out: !!out, me: mine, look: v.looks.get(num) });
    }
    for (const n of v.disp.keys()) if (!seen.has(n)) v.disp.delete(n);
    if (!teach) { const t = v.teacher; t.x += (snap.T.x - t.x) * k; t.y += (snap.T.y - t.y) * k; t.aim = lerpA(t.aim, snap.T.aim, k); }
  }
  lastRender = students;
  v.danger = 0; v.prompt = null;
  if (!teach && snap && !v.out) {
    const T = v.teacher, d = Math.hypot(T.x - me.x, T.y - me.y);
    v.danger = sees(T, me.x, me.y, vs) ? 2 : sees(T, me.x, me.y, vs, 25, CELL) || d < 3 ? 1 : 0;
    const sm = snap.me;
    if (sm.src == null && sm.near != null && sm.known < v.S.questions) v.prompt = touch ? 'Copy' : `${keyLabel('copy')} / ${keyLabel('lock')}`;
    cb.classList.toggle('ready', !!v.prompt || sm.src != null);
  }
  if (v.danger === 2 && v.prevDanger !== 2) { sfx('seen'); buzz([70, 50, 70]); } v.prevDanger = v.danger;
  const dz = $('#danger'); dz.className = v.danger === 2 ? 'seen' : v.danger === 1 ? 'near' : '';
  $('#hud').classList.toggle('seen', v.danger === 2);
  const zoomed = touch && phoneLand.matches;
  cam = draw($('#cv'), { L: v.L, S: vs, smogT: v.smogT, stunT: v.stunT, boost: snap?.boost || 0, trail: v.trail, traps: snap?.traps, alarms: snap?.alarms, nades: snap?.nades, blasts: snap?.blasts, aimNade: v.role === 'cheater' && !!(snap?.items?.smog || snap?.items?.stun), throwAim: v.throwAim, trapped: snap?.trapped, role: v.role, teacher: teach ? me : v.teacher, students, teacherName: v.teacherName, tlook: v.tlook, deskItems: v.deskItems, seat: teach || v.out ? null : v.seat, copyFrac: !teach && snap?.me?.src != null ? snap.me.copyT / v.S.copySecs : 0, danger: v.danger, prompt: v.prompt, out: v.out, copyFrom: !teach && snap?.me?.src != null ? (s => s && [s.x, s.y])(students.find(s => s.num === snap.me.src)) : null, floats: v.floats, follow: zoomed ? (teach ? me : students.find(s => s.me) || v.teacher) : null }, ts / 1000);
  if (zoomed) { const mc = $('#mini'), cv = $('#cv'); mc.style.height = Math.round(mc.clientWidth * (v.L.H + 0.6) / (v.L.W + 0.6)) + 'px'; minimap(mc, { L: v.L, S: vs, role: v.role, teacher: teach ? me : v.teacher, students }, cam, cv.clientWidth, cv.clientHeight); }
  for (const f of v.floats) f.t += dt; v.floats = v.floats.filter(f => f.t < 1.4);
  hud(v);
}
requestAnimationFrame(frame);

// Game audio driven each frame: footsteps, the teacher's heels, pencil scratching, heartbeat.
// Timed item effects: smog timeline (with a lingering fade), sprint trail, and draining timer chips.
function effects(v, snap, dt, ts) {
  if (snap?.stun > 0) v.stunT = STUN_SECS - snap.stun; else if (v.stunT != null) { v.stunT += dt; if (v.stunT > STUN_SECS + 0.8) v.stunT = null; }
  if (snap?.smog > 0) v.smogT = SMOG_SECS - snap.smog;
  else if (v.smogT != null) { v.smogT += dt; if (v.smogT > SMOG_SECS + SMOG_LINGER) v.smogT = null; }
  const boost = snap?.boost || 0;
  v.trail ||= [];
  if (boost > 0 || v.trail.length) {
    v.trailT = (v.trailT || 0) - dt;
    if (boost > 0 && v.trailT <= 0) { v.trailT = 0.035; v.trail.unshift([v.me.x, v.me.y, v.me.aim ?? 0]); }
    else if (boost <= 0 && v.trailT <= 0) { v.trailT = 0.035; v.trail.pop(); }
    if (v.trail.length > 9) v.trail.length = 9;
  }
  const bf = $('#boostFx'); bf.style.opacity = boost > 0 ? Math.min(1, boost / 1.5) * (0.75 + 0.25 * Math.sin(ts / 90)) : 0;
  const chips = [];
  if (boost > 0) chips.push(['drink', 'Sprint', boost / DRINK_SECS, boost]);
  if (snap?.stun > 0) chips.push(['stun', v.role === 'teacher' ? 'Stunned' : 'Teacher stunned', snap.stun / STUN_SECS, snap.stun]);
  if (snap?.smog > 0) chips.push(['smog', v.role === 'teacher' ? 'Smogged' : 'Smog', snap.smog / SMOG_SECS, snap.smog]);
  if (snap?.trapped > 0) chips.push(['trap', 'Stuck', snap.trapped / TRAP_SECS, snap.trapped]);
  const bar = $('#fxBar'), have = new Set(chips.map(c => c[0]));
  for (const c of [...bar.children]) if (!have.has(c.dataset.k) && !c.classList.contains('out')) { c.classList.add('out'); setTimeout(() => c.remove(), 450); }
  for (const [k, name, frac, rem] of chips) {
    let c = bar.querySelector(`[data-k="${k}"]:not(.out)`);
    if (!c) { c = el('div', { className: 'fxChip ' + k }, icon(k), el('span', { className: 'fxName', textContent: name }), el('b'), el('i', {}, el('u'))); c.dataset.k = k; bar.append(c); }
    c.querySelector('b').textContent = rem.toFixed(1) + 's'; c.querySelector('u').style.width = Math.max(0, Math.min(1, frac)) * 100 + '%';
    c.classList.toggle('ending', rem < 1.5);
  }
}
function audio(v, dt, teach) {
  const a = v.aud ||= { step: 0, tstep: 0, scr: 0, beat: 0, tx: null, ty: null };
  const boost = v.snap?.boost > 0, skates = !!v.used?.skates;
  if (v.walking && !v.out) {
    a.step -= dt;
    if (a.step <= 0) { a.step = (skates ? 0.42 : 0.34) / (boost ? 1.5 : 1) / (skates ? 1 : 1); sfx(skates ? 'roll' : teach ? 'heel' : 'step'); }
  } else a.step = Math.min(a.step, 0.05);
  if (!teach && v.snap) {
    const T = v.teacher, mv = a.tx == null ? 0 : Math.hypot(T.x - a.tx, T.y - a.ty) / Math.max(dt, 1e-3); a.tx = T.x; a.ty = T.y;
    const d = Math.hypot(T.x - v.me.x, T.y - v.me.y);
    if (mv > 0.6 && d < 14) { a.tstep -= dt; if (a.tstep <= 0) { a.tstep = 0.42; sfx('heel', { vol: 0.16 * Math.max(0.08, 1 - d / 14) ** 1.5, pan: Math.max(-1, Math.min(1, (T.x - v.me.x) / 8)) }); } }
    if (v.snap.me?.src != null) { a.scr -= dt; if (a.scr <= 0) { a.scr = 0.22 + Math.random() * 0.15; sfx('scratch'); } }
    if (v.danger) { a.beat -= dt; if (a.beat <= 0) { a.beat = v.danger === 2 ? 0.5 : 0.85; sfx('beat'); } } else a.beat = 0;
  }
}
const fmt = t => { t = Math.max(0, Math.ceil(t)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
let hudKey = '';
function hud(v) {
  const s = v.snap; if (!s) return;
  const tm = $('#hudTime'), sec = Math.ceil(s.t); tm.textContent = fmt(s.t); tm.classList.toggle('low', s.t < 30);
  if (sec <= 10 && sec > 0 && sec !== v.lastTick) { v.lastTick = sec; sfx('tick'); tm.classList.remove('tickPop'); void tm.offsetWidth; tm.classList.add('tickPop'); }
  let hint, warn = false;
  if (v.role === 'teacher') {
    if (s.flags.length > v.prevFlags) { toast(`Noted #${s.flags[s.flags.length - 1]}`, 'r'); sfx('flag'); }
    v.prevFlags = s.flags.length;
    const key = 'T' + s.flags.join(',');
    if (key !== hudKey) {
      hudKey = key;
      $('#hudRole').replaceChildren(el('span', { className: 'dot', style: 'background:var(--grn)' }), 'Teacher');
      const box = $('#hudInfo'); box.replaceChildren(el('div', { className: 'listHead', innerHTML: `Your list <b>${s.flags.length}/${v.cap}</b> · need <b>${v.need}</b> right` }));
      const chips = el('div', { className: 'chips' });
      for (const n of s.flags) chips.append(el('span', { className: 'chip', textContent: `#${n} ×`, title: 'Remove from list', onclick: () => toHost({ type: 'flag', num: n }) }));
      for (let i = s.flags.length; i < v.cap; i++) chips.append(el('span', { className: 'chip empty', textContent: '#__' }));
      box.append(chips);
    }
    hint = s.flags.length >= v.cap ? 'List is full. Click an ID to remove it.' : touch ? 'Right stick aims. Tap a student to note them.' : 'Aim with the mouse. Click a student to note them.';
  } else {
    const me = s.me, Q = v.S.questions, seated = Math.hypot(v.me.x - v.seat.x, v.me.y - v.seat.y) < 0.5;
    $('#leaveHallBtn').hidden = !(me.known >= Q && seated && !me.out);
    $('#outBanner').hidden = !me.out;
    cb.style.visibility = me.out ? 'hidden' : '';
    if (me.out) {
      if (hudKey !== 'OUT') { hudKey = 'OUT'; $('#hudRole').replaceChildren(el('span', { className: 'dot', style: 'background:var(--grn)' }), `Cheater #${v.myNum}`, el('span', { className: 'cnt', textContent: `${Q}/${Q}` })); $('#hudInfo').replaceChildren(el('span', { className: 'seat ok', textContent: '📤 Sheet handed in' })); }
      const h = $('#hint'); h.textContent = 'A stand-in is sitting at your desk. Wait outside for the verdict.'; h.classList.remove('warn');
      return;
    }
    if (me.known > v.prevKnown) toast(me.known >= Q ? (seated ? 'All answers copied! Hand in & leave, or stay put' : 'All answers copied! Back to your seat') : `Copied answer ${me.known}/${Q}`, me.known >= Q ? 'g' : 'y');
    if (me.known > v.prevKnown) { sfx(me.known >= Q ? 'done' : 'copy'); buzz(me.known >= Q ? [40, 60, 40] : 30); const mm = lastRender.find(s => s.me); if (mm) v.floats.push({ x: mm.x, y: mm.y, t: 0, txt: me.known >= Q ? 'ALL DONE!' : `+1  Q${me.known}` }); }
    v.prevKnown = me.known;
    const frac = me.q >= 0 ? Math.round(me.copyT / v.S.copySecs * 50) : -1, key = `C${me.kb}|${me.q}|${frac}|${seated}`;
    if (key !== hudKey) {
      hudKey = key;
      $('#hudRole').replaceChildren(el('span', { className: 'dot', style: 'background:var(--yel)' }), `Cheater #${v.myNum}`, el('span', { className: 'cnt', textContent: `${me.known}/${Q}` }));
      const qs = el('div', { className: 'qs' });
      for (let i = 0; i < Q; i++) {
        const done = (me.kb >> i) & 1, cur = !done && i === me.q, w = done ? 100 : cur ? Math.min(100, me.copyT / v.S.copySecs * 100) : 0;
        qs.append(el('div', { className: 'q' + (done ? ' done' : cur ? ' cur' : '') }, el('div', { className: 'm' }, el('i', { style: `width:${w.toFixed(1)}%` })), el('small', { textContent: 'Q' + (i + 1) })));
      }
      $('#hudInfo').replaceChildren(qs, el('span', { className: 'seat ' + (seated ? 'ok' : 'no'), textContent: seated ? 'In your seat' : 'Out of seat' }));
    }
    if (copyLock && me.known >= Q) setLock(false);
    hint = me.src != null ? `Copying from ${me.who}… don't move${copyLock ? (touch ? ' (tap Copy to stop)' : ` (${keyLabel('lock')} to stop)`) : ''}` : me.known >= Q ? (seated ? `All answers! Stay put, or hand in and leave${touch ? '' : ` (${keyLabel('leave')})`}.` : 'All answers! Get back to your seat to hand in.')
      : me.near != null ? (touch ? `Tap or hold Copy to copy from ${me.who}` : `Hold ${keyLabel('copy')} or press ${keyLabel('lock')} to copy from ${me.who}`) : 'Find someone with an answer you lack. The topper is yellow.';
    if (s.t < 30 && !seated) { hint = 'The bell is coming: get back to your seat!'; warn = true; }
    if (v.danger === 2) { hint = me.src != null || keys.has('copy') || copyHeld || copyLock ? '👁 The teacher is looking at you! Stop copying!' : '👁 The teacher can see you. Freeze!'; warn = true; }
    else if (v.danger === 1 && !warn) { hint = '⚠ Teacher nearby. Careful…'; warn = true; }
  }
  const h = $('#hint'); h.textContent = hint; h.classList.toggle('warn', warn);
}

/* ---------------- input ---------------- */
const typing = e => e.target.tagName === 'INPUT';
addEventListener('keydown', e => {
  if (typing(e) || app.screen !== 'game' || !$('#keysModal').hidden || !$('#askModal').hidden || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = actionFor(e.code); if (!k) return;
  e.preventDefault(); keys.add(k);
  if (e.repeat) return;
  if (k === 'lock' && app.view?.role === 'cheater') setLock(!copyLock);
  if (k === 'leave' && app.view?.role === 'cheater' && !$('#leaveHallBtn').hidden) handInLeave();
  if (k === 'drink' || k === 'smog' || k === 'stun' || k === 'trap') useIt(k);
});
addEventListener('keyup', e => { const k = actionFor(e.code); if (k) keys.delete(k); });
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
cv.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' || down) mouse = { x: e.offsetX, y: e.offsetY, kind: e.pointerType }; });
cv.addEventListener('pointerdown', e => { down = { x: e.offsetX, y: e.offsetY, t: performance.now() }; mouse = { x: e.offsetX, y: e.offsetY, kind: e.pointerType }; cv.setPointerCapture(e.pointerId); });
function noteAt(px, py) { // teacher: tap a student to add them to (or take them off) the list
  if (app.view?.role !== 'teacher') return;
  const s = pick(px, py); if (s && app.view?.snap?.stun > 0) toast('You are stunned!', 'r'); else if (s) toHost({ type: 'flag', num: s.num });
}
cv.addEventListener('pointerup', e => {
  if (down && Math.hypot(e.offsetX - down.x, e.offsetY - down.y) < 12) noteAt(e.offsetX, e.offsetY);
  down = null;
});
cv.addEventListener('pointercancel', () => down = null);
// Floating joysticks (phone): touch anywhere in a zone and the stick appears under your thumb. The left one moves;
// the teacher's right one aims their vision. A quick tap in either zone still counts as a tap on the room, so
// students right next to a stick can be noted.
const JR = 62, aimStick = { x: 0, y: 0, on: false };
function stick(zone, base, knob, set) {
  let id = null, c = null, t0 = 0, moved = 0;
  const place = () => { const r = $('#game').getBoundingClientRect(); Object.assign(base.style, { left: c.x - r.left - JR + 'px', top: c.y - r.top - JR + 'px', right: 'auto', bottom: 'auto' }); };
  const move = e => {
    let x = (e.clientX - c.x) / JR, y = (e.clientY - c.y) / JR; const m = Math.hypot(x, y);
    moved = Math.max(moved, Math.hypot(e.clientX - c.x0, e.clientY - c.y0));
    if (m > 1) { x /= m; y /= m; if (m > 1.5) { c.x = e.clientX - x * JR; c.y = e.clientY - y * JR; place(); } } // the base follows a thumb that drifts far
    const dz = Math.hypot(x, y) < 0.15 ? 0 : 1;
    set(x * dz, y * dz, true); knob.style.transform = `translate(${x * JR * 0.7}px,${y * JR * 0.7}px)`;
  };
  const end = e => {
    if (e.pointerId !== id) return; id = null; set(0, 0, false); knob.style.transform = ''; base.classList.remove('on'); base.style.left = base.style.top = base.style.right = base.style.bottom = '';
    if (e.type === 'pointerup' && moved < 14 && performance.now() - t0 < 350) { const r = cv.getBoundingClientRect(); noteAt(e.clientX - r.left, e.clientY - r.top); }
  };
  zone.addEventListener('pointerdown', e => { if (id != null) return; e.preventDefault(); id = e.pointerId; zone.setPointerCapture(e.pointerId); c = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY }; t0 = performance.now(); moved = 0; place(); base.classList.add('on'); move(e); });
  zone.addEventListener('pointermove', e => e.pointerId === id && move(e));
  zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end);
}
stick($('#joyZone'), $('#joy'), $('#knob'), (x, y) => { joy.x = x; joy.y = y; });
stick($('#ajZone'), $('#ajoy'), $('#aknob'), (x, y, on) => { aimStick.x = x; aimStick.y = y; aimStick.on = on; if (on) mouse = null; });
const buzz = p => { if (touch) try { navigator.vibrate?.(p); } catch {} };
const cb = $('#copyBtn');
const setCopy = on => { copyHeld = on; cb.classList.toggle('held', on || copyLock); };
function setLock(on) { copyLock = on; cb.classList.toggle('held', on || copyHeld); cb.classList.toggle('locked', on); cb.querySelector('.abL').textContent = on ? 'Stop' : 'Copy'; cb.querySelector('.abI').textContent = on ? '✋' : '✍️'; }
let cbDown = 0;
cb.addEventListener('pointerdown', e => { e.preventDefault(); cb.setPointerCapture(e.pointerId); cbDown = performance.now(); if (copyLock) { setLock(false); cbDown = 0; } else setCopy(true); });
cb.addEventListener('pointerup', () => { if (cbDown && performance.now() - cbDown < 250) setLock(true); cbDown = 0; setCopy(false); });
for (const ev of ['pointercancel', 'lostpointercapture']) cb.addEventListener(ev, () => setCopy(false));
cb.addEventListener('contextmenu', e => e.preventDefault());
function useIt(item) {
  const v = app.view;
  if (!v || !v.items[item] || (v.out && item !== 'smog')) return;
  if (item === 'smog' || item === 'stun') { if (v.snap?.trapped > 0) { toast("You can't throw while trapped", 'y'); return; } toHost({ type: 'use', item, ...(v.throwAim != null && { aim: v.throwAim }) }); sfx('throw'); return; }
  if (item === 'trap') {
    const me = v.me;
    if (!trapSpotOk(v.L, me.x, me.y) || (v.snap?.traps || []).some(([x, y]) => Math.hypot(x - me.x, y - me.y) < 0.8)) { toast('Drop traps in an aisle, away from desks and other traps', 'y'); return; }
    toHost({ type: 'use', item }); toast(`🪤 Trap set (${v.items.trap - 1} left)`, 'g'); sfx('trapSet'); return;
  }
  toHost({ type: 'use', item });
  if (item === 'drink') toast('⚡ Glug glug: sprint for 6 seconds!', 'g'); if (item === 'drink') { sfx('gulp'); setTimeout(() => sfx('speed'), 1200); }
}
function v_items() {
  const v = app.view, bar = $('#itemBar'); bar.replaceChildren();
  if (!v) return;
  for (const [id, key] of ['drink', 'smog', 'stun', 'trap'].map(id => [id, keyLabel(id)])) if (v.items[id]) bar.append(el('button', { className: 'itemBtn slot-' + id, title: `${TOOLS[id].name} (${key})`, onpointerdown: e => { e.preventDefault(); useIt(id); }, onclick: e => { if (e.detail === 0) useIt(id); } }, icon(id), el('span', { className: 'abL', textContent: { drink: 'Drink', smog: 'Smog', stun: 'Stun', trap: 'Trap' }[id] }), el('kbd', { textContent: key }), typeof v.items[id] === 'number' ? el('b', { className: 'cnt', textContent: v.items[id] }) : ''));
}
// Yes/no questions as an in-page card rather than the browser's confirm(): it matches the game, and in the app it avoids a native dialog.
function ask(text, yes = 'OK') {
  return new Promise(res => {
    const m = $('#askModal'), done = v => { m.hidden = true; m.onpointerdown = $('#askYes').onclick = $('#askNo').onclick = null; res(v); };
    $('#askText').textContent = text; $('#askYes').textContent = yes; m.hidden = false; keys.clear();
    $('#askYes').focus({ preventScroll: true });
    $('#askYes').onclick = () => done(true); $('#askNo').onclick = () => done(false); m.onpointerdown = e => { if (e.target === m) done(false); };
  });
}
addEventListener('keydown', e => { const m = $('#askModal'); if (m.hidden) return; if (e.key === 'Escape') { e.preventDefault(); $('#askNo').click(); } }, true);
async function handInLeave() { if (!$('#askModal').hidden) return; if (await ask('Hand in your sheet and leave the hall? A stand-in will sit at your desk. You cannot come back in.', 'Hand in & leave')) { toHost({ type: 'leavehall' }); toast('Sheet handed in. You left the hall', 'g'); } }
$('#leaveHallBtn').onpointerdown = e => { e.preventDefault(); handInLeave(); }; $('#leaveHallBtn').onclick = e => { if (e.detail === 0) handInLeave(); };
$('#handinBtn').onclick = async () => { if (await ask('Hand in your list now? This ends the exam.', 'Hand in')) toHost({ type: 'handin' }); };

/* ---------------- leaving ---------------- */
function goHome(msg) {
  stopAmbience();
  if (msg) sessionStorage.setItem('examhall-msg', msg);
  location.href = location.pathname;
}
$('#leaveBtn').onclick = async () => {
  const inGame = app.screen === 'game';
  const q = app.isHost ? 'Leave and close the room? Everyone in it will be sent back to the start.' : inGame ? 'Leave the exam? A bot will take over your student.' : 'Leave this room?';
  if (!(await ask(q, 'Leave'))) return;
  app.leaving = true;
  if (app.isHost) { clearInterval(H.loop); for (const c of H.conns.values()) if (c.open) c.send({ type: 'closed' }); setTimeout(() => { app.peer?.destroy(); goHome(); }, 300); }
  else { app.conn?.close(); app.peer?.destroy(); goHome(); }
};

/* ---------------- results ---------------- */
function cuffs() {
  const d = el('span', { className: 'cuffs' });
  d.innerHTML = '<svg viewBox="0 0 64 48" aria-label="handcuffs"><g transform="rotate(-10 32 24)" fill="none" stroke="currentColor"><circle cx="15" cy="30" r="11" stroke-width="5"/><circle cx="49" cy="30" r="11" stroke-width="5"/><ellipse cx="26" cy="12" rx="3.2" ry="2.2" stroke-width="2"/><ellipse cx="32" cy="10.5" rx="3.2" ry="2.2" stroke-width="2"/><ellipse cx="38" cy="12" rx="3.2" ry="2.2" stroke-width="2"/></g><g transform="rotate(-10 32 24)" fill="currentColor"><rect x="9" y="11" width="12" height="9" rx="2.5"/><rect x="43" y="11" width="12" height="9" rx="2.5"/></g><g transform="rotate(-10 32 24)" fill="#121418"><circle cx="15" cy="15.5" r="1.6"/><circle cx="49" cy="15.5" r="1.6"/></g></svg>';
  return d;
}
function showResults(r) {
  document.body.classList.remove('teacher', 'cheater');
  const mine = r.cheaters.find(c => c.pid === app.pid), iAmT = r.teacherPid === app.pid;
  const win = iAmT ? r.teacherWin : mine ? mine.pass : !r.teacherWin;
  $('#resBanner').className = 'banner ' + (win ? 'win' : 'lose');
  setTimeout(() => { sfx(win ? 'win' : 'lose'); if (win) confetti(); }, 350);
  $('#resHead').textContent = iAmT ? (r.teacherWin ? '🔦 You caught them!' : '🙈 Too many got away')
    : mine ? (mine.pass ? '🎓 You passed!' : mine.flagged ? '🚨 Caught cheating' : '📉 You failed') : 'Exam over';
  $('#resSub').textContent = (r.why === 'allout' ? 'Every cheater handed in early. ' : r.why === 'handin' ? 'The teacher handed in early. ' : '') + `${r.teacher} named ${r.correct} of ${r.cap} cheaters correctly${r.wrong ? ` (plus ${r.wrong} innocent student${r.wrong === 1 ? '' : 's'})` : ''} and needed ${r.need}. ${r.teacherWin ? 'Teacher wins.' : 'Teacher loses.'}`;
  const order = c => c.pass ? 0 : c.flagged ? 2 : 1;
  const cs = [...r.cheaters].sort((x, y) => order(x) - order(y));
  const nPass = cs.filter(c => c.pass).length, nCaught = cs.filter(c => c.flagged).length, nFail = cs.length - nPass - nCaught;
  const sum = $('#resSummary'); sum.replaceChildren();
  if (nPass) sum.append(el('span', { className: 'sm pass' }, '😎 ', el('b', { textContent: nPass }), ' got away with it'));
  if (nCaught) sum.append(el('span', { className: 'sm caught' }, cuffs(), el('b', { textContent: nCaught }), ' caught'));
  if (nFail) sum.append(el('span', { className: 'sm fail' }, '😓 ', el('b', { textContent: nFail }), ' failed'));
  const list = $('#resList'); list.replaceChildren();
  cs.forEach((c, i) => {
    const st = c.pass ? 'pass' : c.flagged ? 'caught' : 'fail';
    const why = c.pass ? (c.out ? 'Handed in early and got away with it' : 'Copied everything and got away with it') : c.flagged ? (c.out ? 'Handed in early, but the teacher had their ID' : 'Caught by the teacher')
      : [c.known < r.Q && `missing ${r.Q - c.known} answer${r.Q - c.known === 1 ? '' : 's'}`, !c.seated && 'not in their seat at the bell'].filter(Boolean).join(', ').replace(/^./, m => m.toUpperCase());
    const dots = el('span', { className: 'dots' }); for (let q = 0; q < r.Q; q++) dots.append(el('i', { className: q < c.known ? 'on' : '' }));
    list.append(el('div', { className: `res ${st}${c.pid === app.pid ? ' me' : ''}`, style: `--d:${i * 90}ms` },
      el('div', { className: 'ricon' }, c.pass ? '😎' : c.flagged ? cuffs() : '😓'),
      el('div', { className: 'rmain' },
        el('div', { className: 'rname' }, el('span', { textContent: c.name }), c.pid === app.pid ? el('span', { className: 'tag', textContent: 'you' }) : '', el('span', { className: 'rid', textContent: '#' + c.num })),
        el('div', { className: 'rwhy', textContent: why }),
        el('div', { className: 'rstats' }, dots, el('span', { textContent: `${c.known}/${r.Q}` }), el('span', { className: c.seated ? 'yes' : 'no', textContent: c.seated ? '🪑 seated' : '🪑 out of seat' }))),
      el('span', { className: 'badge ' + st, textContent: c.pass ? 'PASSED' : c.flagged ? 'CAUGHT' : 'FAILED' })));
  });
  $('#backBtn').style.display = app.isHost ? '' : 'none';
  $('#resWait').style.display = app.isHost ? 'none' : '';
  const rc = $('#resCoins'); rc.hidden = true;
  recordGame(r, app.pid, { room: app.code || '' }).then(rw => { if (rw) { rc.replaceChildren('+', el('b', { textContent: '0' }), ' 🪙 coins'); rc.hidden = false; setTimeout(() => { countUp(rc.querySelector('b'), rw.coins, 1100); sfx('coin'); }, 700); } });
  show('results');
}

/* ---------------- profile, shop, account ---------------- */
function cleanKit(m) {
  const t = m?.tools || {};
  return { looks: { student: cleanLook('student', m?.looks?.student), teacher: cleanLook('teacher', m?.looks?.teacher) }, tools: Object.fromEntries(Object.keys(TOOLS).map(k => [k, !!t[k]])) };
}
function renderKit(S) {
  const k = $('#kit'); k.replaceChildren();
  const row = el('div', { className: 'kitRow' }, el('span', { className: 'kitLabel', textContent: 'Your kit' }));
  for (const [id, t] of Object.entries(TOOLS)) {
    const n = have(id), on = P.data.use[id] && n > 0;
    row.append(el('label', { className: 'kitTool' + (on && S.tools ? ' on' : '') + (!n || !S.tools ? ' off' : ''), title: t.desc },
      el('input', { type: 'checkbox', checked: on, disabled: !n || !S.tools, onchange: e => setUse(id, e.target.checked) }),
      icon(id), `${t.name} ×${n === Infinity ? '∞' : n}`));
  }
  row.append(el('button', { className: 'small', textContent: '🛍️ Shop & looks', onclick: () => { show('shop'); openShop('lobby'); } }));
  k.append(row);
  if (!S.tools) k.append(el('div', { className: 'muted small', textContent: 'The host switched shop tools off for this room.' }));
}
let lastKit = '';
// Tell the host about changed looks/tools, only while sitting in the lobby (never mid-game: a lobby broadcast would reset the view).
function syncKit() {
  if (app.screen !== 'lobby' || app.view || !app.lobby || !(app.isHost || app.conn)) return;
  const k = JSON.stringify(kit());
  if (k !== lastKit) { lastKit = k; toHost({ type: 'kit', ...kit() }); }
}
onChange(() => {
  $('#coinN').textContent = P.data.coins;
  const a = $('#acctBtn');
  a.hidden = !configured;
  if (configured) { a.replaceChildren(); if (P.user) { if (P.user.photoURL) a.append(el('img', { src: P.user.photoURL, alt: '', referrerPolicy: 'no-referrer' })); a.append((P.user.displayName || 'Account').split(' ')[0]); } else a.append(P.ready ? 'Sign in' : '…'); }
  $('#guestNote').textContent = P.user ? `Signed in as ${P.user.displayName || P.user.email}. Coins and history are saved to your account.` : configured ? 'Playing as a guest: coins and history are saved on this device. Sign in with Google to keep them everywhere.' : 'Coins, looks and history are saved on this device.';
  if (P.user && !$('#nameIn').value.trim()) $('#nameIn').value = (P.user.displayName || '').split(' ')[0].slice(0, 16);
  syncKit();
  if (app.screen === 'lobby' && app.lobby) renderKit(app.lobby.S);
});
$('#coinPill').onclick = () => { if (app.screen === 'game') return; const from = app.screen; show('shop'); openShop(from === 'shop' ? 'home' : from, 'tools'); };
const navFrom = () => app.screen === 'shop' || app.screen === 'history' ? (app.lobby ? 'lobby' : 'home') : app.screen;
$('#navShop').onclick = () => { if (app.screen === 'game') return; const f = navFrom(); show('shop'); openShop(f); };
$('#navHist').onclick = () => { if (app.screen === 'game') return; histFrom = navFrom(); show('history'); openHistory(); };
$('#brand').onclick = () => { if (app.screen === 'shop') $('#shopBack').click(); else if (app.screen === 'history') $('#histBack').click(); };
const muteIco = () => $('#muteBtn').textContent = isMuted() ? '🔇 Sound: off' : '🔊 Sound: on';
$('#muteBtn').onclick = e => { e.stopPropagation(); setMuted(!isMuted()); muteIco(); sfx('click'); }; muteIco();
$('#setBtn').onclick = e => { e.stopPropagation(); $('#acctMenu').hidden = true; $('#setMenu').hidden = !$('#setMenu').hidden; };
document.addEventListener('click', () => $('#setMenu').hidden = true);
document.addEventListener('pointerdown', e => { const b = e.target.closest('button'); if (b && !b.disabled && b.id !== 'copyBtn' && b.id !== 'muteBtn') sfx('click'); });
startBackground($('#bgfx'));

/* ---------------- admin: grant coins ---------------- */
let adminFrom = 'home', adminRows = [];
onGrant((n, note) => { toast(n >= 0 ? `🎁 You received ${n} coins${note ? ': ' + note : ''}` : `${-n} coins were removed${note ? ': ' + note : ''}`, n >= 0 ? 'g' : 'y'); if (n > 0) sfx('coin'); });
/* ---------------- coin requests ---------------- */
const ago = t => { const s = Math.max(0, (Date.now() - (t?.toMillis?.() ?? Date.now())) / 1000); return s < 60 ? 'just now' : s < 3600 ? `${s / 60 | 0} min ago` : s < 86400 ? `${s / 3600 | 0} h ago` : `${s / 86400 | 0} d ago`; };
function renderReq() {
  const b = $('#reqBody'); b.replaceChildren();
  if (!P.user) {
    b.append(el('p', { className: 'muted', textContent: 'Coins are kept on your Google account, so sign in first and then send the request.' }),
      el('button', { className: 'primary', textContent: 'Sign in with Google', onclick: async () => { try { await signIn(); } catch (err) { if (!/cancel|closed-by-user/i.test((err?.code || '') + (err?.message || ''))) toast('Sign-in failed: ' + (err?.message || err), 'r'); } } }));
    return;
  }
  if (REQ.mine) {
    b.append(el('p', {}, 'Your request for ', el('b', { textContent: `🪙 ${REQ.mine.coins}` }), ` was sent ${ago(REQ.mine.at)}.`),
      REQ.mine.note ? el('p', { className: 'muted small', textContent: '“' + REQ.mine.note + '”' }) : '',
      el('p', { className: 'muted small', textContent: "You'll get the coins as a gift the moment it's approved." }),
      el('button', { className: 'ghost', textContent: 'Cancel request', onclick: async e => { e.target.disabled = true; try { await cancelRequest(); toast('Request cancelled'); } catch (err) { toast('Failed: ' + err.message, 'r'); e.target.disabled = false; } } }));
    return;
  }
  let amt = 250;
  const pick = el('div', { className: 'seg reqAmts' }, ...[100, 250, 500, 1000].map(n => el('button', { textContent: '🪙 ' + n, className: n === amt ? 'on' : '', onclick: e => { amt = n; pick.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === e.target)); } })));
  const note = el('input', { placeholder: 'Why? (optional)', maxLength: 120, className: 'reqNote' });
  const send = el('button', { className: 'primary', textContent: 'Send request', onclick: async () => {
    send.disabled = true;
    try { await requestCoins(amt, note.value.trim()); toast('Request sent to the admin', 'g'); sfx('buy'); }
    catch (err) { toast(err.code === 'permission-denied' ? 'Requests are not switched on yet' : 'Failed: ' + err.message, 'r'); send.disabled = false; }
  } });
  b.append(el('p', { className: 'muted', textContent: 'Ask the admin for coins. They arrive as a gift if the request is approved.' }), pick, note, send);
}
function renderReqBtn() { const r = $('#reqBtn'); r.textContent = REQ.mine ? 'Request pending' : 'Request coins'; r.classList.toggle('pending', !!REQ.mine); }
$('#reqBtn').onclick = () => { renderReq(); $('#reqModal').hidden = false; };
$('#reqClose').onclick = () => $('#reqModal').hidden = true;
$('#reqModal').addEventListener('pointerdown', e => { if (e.target.id === 'reqModal') $('#reqModal').hidden = true; });
function renderAdminReqs() {
  const box = $('#adminReqs'), list = $('#adminReqList'); box.hidden = !REQ.all.length; list.replaceChildren();
  for (const r of REQ.all) {
    const act = async (grant, btn) => {
      btn.disabled = true;
      try { if (grant) await adminGrant(r.uid, r.coins, 'Your request was approved'); await closeRequest(r.uid); toast(grant ? `Sent ${r.coins} coins to ${r.name || r.email}` : 'Request dismissed', grant ? 'g' : ''); if (grant) sfx('buy'); }
      catch (e) { toast(e.code === 'permission-denied' ? 'Permission denied: publish the Firestore rules' : 'Failed: ' + e.message, 'r'); btn.disabled = false; }
    };
    const give = el('button', { className: 'primary small', textContent: `Give 🪙 ${r.coins}` }), no = el('button', { className: 'ghost small', textContent: 'Dismiss' });
    give.onclick = () => act(true, give); no.onclick = () => act(false, no);
    list.append(el('div', { className: 'adminRow reqRow' },
      r.photo ? el('img', { src: r.photo, alt: '', referrerPolicy: 'no-referrer' }) : el('span', { className: 'adminAv', textContent: (r.name || '?')[0] }),
      el('div', { className: 'adminWho' }, el('b', { textContent: r.name || '(no name)' }), el('span', { className: 'muted small', textContent: `${r.email} · ${ago(r.at)}` }), r.note ? el('span', { className: 'small reqNoteTxt', textContent: '“' + r.note + '”' }) : ''),
      el('div', { className: 'reqActs' }, give, no)));
  }
}
onRequests(fresh => {
  renderReqBtn(); renderAdminReqs(); if (!$('#reqModal').hidden) renderReq();
  for (const r of fresh) { toast(`🪙 ${r.name || r.email} asked for ${r.coins} coins: open Admin`, 'y'); sfx('coin'); }
});
$('#adminBack').onclick = () => show(adminFrom === 'lobby' && app.lobby ? 'lobby' : adminFrom === 'results' ? 'results' : 'home');
$('#adminReload').onclick = () => loadAdmin();
$('#adminSearch').addEventListener('input', () => renderAdmin());
async function loadAdmin() {
  const msg = $('#adminMsg'); msg.className = 'msg'; msg.textContent = 'Loading players…';
  try { adminRows = await adminUsers(); msg.textContent = `${adminRows.length} signed-in player${adminRows.length === 1 ? '' : 's'}.`; }
  catch (e) { adminRows = []; msg.className = 'msg err'; msg.textContent = e.code === 'permission-denied' ? 'Permission denied: publish the admin Firestore rules first.' : 'Could not load players: ' + e.message; }
  renderAdmin(); renderAdminReqs();
}
function renderAdmin() {
  const q = $('#adminSearch').value.trim().toLowerCase(), list = $('#adminList'); list.replaceChildren();
  for (const u of adminRows.filter(u => !q || u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q))) {
    const amt = el('input', { type: 'number', value: 100, step: 10, className: 'adminAmt' }), note = el('input', { placeholder: 'Note (optional)', maxLength: 80, className: 'adminNote' });
    const coins = el('b', { textContent: u.coins });
    const give = el('button', { className: 'primary small', textContent: 'Give', onclick: async () => {
      const n = Math.trunc(+amt.value); if (!n) return;
      if (!confirm(`${n > 0 ? 'Give' : 'Take'} ${Math.abs(n)} coins ${n > 0 ? 'to' : 'from'} ${u.name || u.email}?`)) return;
      give.disabled = true;
      try { await adminGrant(u.uid, n, note.value); u.coins = Math.max(0, u.coins + n); coins.textContent = u.coins + ' (pending)'; toast(`Sent ${n} coins to ${u.name || u.email}`, 'g'); sfx('buy'); note.value = ''; }
      catch (e) { toast(e.code === 'permission-denied' ? 'Permission denied: publish the admin rules' : 'Failed: ' + e.message, 'r'); }
      give.disabled = false;
    } });
    list.append(el('div', { className: 'adminRow' + (u.uid === P.user?.uid ? ' me' : '') },
      u.photo ? el('img', { src: u.photo, alt: '', referrerPolicy: 'no-referrer' }) : el('span', { className: 'adminAv', textContent: (u.name || '?')[0] }),
      el('div', { className: 'adminWho' }, el('b', { textContent: (u.name || '(no name)') + (u.uid === P.user?.uid ? ' (you)' : '') }), el('span', { textContent: u.email || u.uid })),
      el('div', { className: 'adminCoins' }, '🪙 ', coins, el('span', { textContent: `${u.games} games` })),
      el('div', { className: 'adminAct' }, amt, note, give)));
  }
  if (!list.children.length && adminRows.length) list.append(el('p', { className: 'muted', textContent: 'No players match.' }));
}

/* ---------------- keyboard controls panel ---------------- */
let capturing = null;
function renderKeys() {
  const list = $('#keysList'), m = bindings(); list.replaceChildren();
  for (const [id, name] of ACTIONS) {
    const slots = [0, 1].map(i => {
      const on = capturing && capturing.id === id && capturing.slot === i, code = m[id][i];
      return el('button', { className: 'keyBtn' + (on ? ' cap' : '') + (code ? '' : ' empty'), textContent: on ? 'Press a key…' : code ? codeLabel(code) : '+', onclick: () => { capturing = on ? null : { id, slot: i }; $('#keysNote').textContent = ''; renderKeys(); } });
    });
    list.append(el('div', { className: 'keyRow' }, el('span', { textContent: name }), ...slots));
  }
  $('#keysReset').disabled = isDefault();
}
const openKeys = () => { capturing = null; $('#keysNote').textContent = ''; renderKeys(); $('#keysModal').hidden = false; keys.clear(); };
const closeKeys = () => { capturing = null; $('#keysModal').hidden = true; };
$('#keysBtn').onclick = () => { $('#setMenu').hidden = true; openKeys(); }; $('#keysDone').onclick = closeKeys; $('#keysClose').onclick = closeKeys;
$('#keysModal').addEventListener('pointerdown', e => { if (e.target.id === 'keysModal') closeKeys(); });
$('#keysReset').onclick = () => { resetKeys(); capturing = null; $('#keysNote').textContent = 'Back to the default keys.'; renderKeys(); refreshKeyUi(); };
addEventListener('keydown', e => {
  if ($('#keysModal').hidden) return;
  e.preventDefault(); e.stopImmediatePropagation();
  if (!capturing) { if (e.code === 'Escape') closeKeys(); return; }
  if (e.code === 'Escape') { capturing = null; renderKeys(); return; }
  const code = e.code === 'Delete' || e.code === 'Backspace' ? null : e.code;
  if (code && ['MetaLeft', 'MetaRight', 'ContextMenu'].includes(code)) return;
  const name = ACTIONS.find(a => a[0] === capturing.id)[1], from = bind(capturing.id, capturing.slot, code);
  $('#keysNote').textContent = from ? `${codeLabel(code)} was moved from "${ACTIONS.find(a => a[0] === from)[1]}" to "${name}".` : '';
  capturing = null; renderKeys(); refreshKeyUi(); sfx('pop');
}, true);
function refreshKeyUi() { if (app.view) { v_items(); hudKey = ''; } }
$('#shopBack').onclick = () => { const b = shopBack(); show(b === 'lobby' && app.lobby ? 'lobby' : b === 'results' ? 'results' : 'home'); if (app.screen === 'lobby') renderLobby(); };
$('#histBack').onclick = () => show(histFrom === 'lobby' && app.lobby ? 'lobby' : histFrom === 'results' ? 'results' : 'home');
let histFrom = 'home';
function menuItem(txt, fn) { return el('button', { textContent: txt, onclick: () => { $('#acctMenu').hidden = true; fn(); } }); }
$('#acctBtn').onclick = async e => { $('#setMenu').hidden = true;
  e.stopPropagation();
  if (!P.user) { try { await signIn(); } catch (err) { if (err?.code !== 'auth/popup-closed-by-user' && !/cancel/i.test(err?.message || '')) alert('Sign-in failed: ' + (err?.message || err)); } return; }
  const m = $('#acctMenu'); m.replaceChildren(
    el('div', { className: 'menuHead', textContent: P.user.email || P.user.displayName }),
    menuItem('📜 History & stats', () => { if (app.screen === 'game') return; histFrom = app.screen; show('history'); openHistory(); }),
    menuItem('🛍️ Shop & looks', () => { if (app.screen === 'game') return; const f = app.screen; show('shop'); openShop(f); }),
    ...(isAdmin() ? [menuItem('🛠️ Admin' + (REQ.all.length ? ` (${REQ.all.length} request${REQ.all.length === 1 ? '' : 's'})` : ''), () => { if (app.screen === 'game') return; adminFrom = app.screen; show('admin'); loadAdmin(); })] : []),
    menuItem('🪪 Copy my player ID', () => { navigator.clipboard?.writeText(P.user.uid); toast('Player ID copied'); }),
    menuItem('Sign out', () => signOutUser()),
    Object.assign(menuItem('Delete my account', async () => {
      if (app.screen === 'game') return;
      if (!(await ask('Delete your Exam Hall account? Your coins, looks, tools and game history will be erased for good, and this device goes back to a fresh guest profile. Google may ask you to confirm your account first.', 'Delete for good'))) return;
      try { await deleteAccount(); toast('Your account and its data were deleted', 'g'); setTimeout(() => location.reload(), 1200); }
      catch (e) { if (!/cancel|closed-by-user/i.test((e?.code || '') + (e?.message || ''))) toast('Could not delete: ' + (e?.message || e) + '. Please try again.', 'r'); }
    }), { className: 'danger' }));
  m.hidden = !m.hidden;
};
document.addEventListener('click', () => $('#acctMenu').hidden = true);
$('#histWho').textContent = '';
initAuth();

/* ---------------- home ---------------- */
$('#nameIn').value = localStorage.getItem('examhall-name') || '';
$('#nameIn').addEventListener('change', () => localStorage.setItem('examhall-name', $('#nameIn').value.trim()));
const needName = () => { if (!$('#nameIn').value.trim()) { homeMsg('Enter your name first.', true); $('#nameIn').focus(); return false; } localStorage.setItem('examhall-name', $('#nameIn').value.trim()); return true; };
$('#createBtn').onclick = () => needName() && createRoom();
$('#nearbyBtn').onclick = () => needName() && createRoom(true);
$('#playNow').onclick = () => { const c = $('.card.play'); c.scrollIntoView({ behavior: 'smooth', block: 'center' }); setTimeout(() => ($('#nameIn').value.trim() ? $('#createBtn') : $('#nameIn')).focus(), 350); c.classList.remove('glow'); void c.offsetWidth; c.classList.add('glow'); };
// Android download: show the newest release's version and size (GitHub's API), and only once a build exists.
// In the app: offer the newest APK when GitHub has a newer release than the one installed (checked at launch and on return).
const verNum = v => String(v || '').replace(/^v/, '').split('.').map(n => parseInt(n, 10) || 0);
const newer = (a, b) => { const x = verNum(a), y = verNum(b); for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
async function checkUpdate() {
  if (!IN_APP || !navigator.onLine || Date.now() - (checkUpdate.at || 0) < 3600e3) return;
  checkUpdate.at = Date.now();
  try {
    const vj = await (await fetch('version.json', { cache: 'no-store' })).json(), mine = vj.version;
    if (vj.channel === 'play' || !/^\d/.test(mine)) return; // Play updates the app itself // a local dev build has no number to compare
    const rel = await (await fetch('https://api.github.com/repos/sanketrt/exam-hall/releases/latest', { cache: 'no-store' })).json();
    const a = rel?.assets?.find(x => x.name.endsWith('.apk')), latest = rel?.tag_name;
    if (!a || !newer(latest, mine) || sessionStorage.getItem('examhall-upd-later') === latest) return;
    const bar = $('#updBar');
    $('#updText').replaceChildren('Update available: ', el('b', { textContent: latest }), ` (${(a.size / 1048576).toFixed(1)} MB). You have v${mine}.`);
    $('#updGo').onclick = () => { $('#updText').textContent = 'Downloading in your browser. When it finishes, open the file and tap Update.'; $('#updGo').hidden = true; $('#updLater').textContent = 'OK'; location.href = a.browser_download_url; };
    $('#updLater').onclick = () => { bar.hidden = true; sessionStorage.setItem('examhall-upd-later', latest); };
    $('#updGo').hidden = false; $('#updLater').textContent = 'Later'; bar.hidden = false;
  } catch {}
}
if (IN_APP) { checkUpdate(); document.addEventListener('visibilitychange', () => { if (!document.hidden) checkUpdate(); }); }
if (!IN_APP) fetch('https://api.github.com/repos/sanketrt/exam-hall/releases/latest').then(r => r.ok ? r.json() : null).then(rel => {
  const a = rel?.assets?.find(x => x.name.endsWith('.apk')); if (!a) return;
  const b = $('#apkBtn'); b.href = a.browser_download_url; b.hidden = false;
  $('#apkMeta').textContent = `v${rel.tag_name.replace(/^v/, '')} · ${(a.size / 1048576).toFixed(1)} MB · APK`;
}).catch(() => {});

/* ---------------- nearby play by QR ---------------- */
let qrStop = null, qrCancel = null;
function qrOpen(title, text) {
  qrClean(); $('#qrTitle').textContent = title; $('#qrText').textContent = text; $('#qrBox').replaceChildren(); $('#qrBtns').replaceChildren(); qrMsg('');
  $('#qrModal').hidden = false;
}
function qrClean() { qrStop?.(); qrStop = null; }
function qrClose() { qrClean(); qrCancel?.(); qrCancel = null; $('#qrModal').hidden = true; }
const qrMsg = (t, err) => { const m = $('#qrMsg'); m.textContent = t; m.classList.toggle('err', !!err); };
const qrButtons = (...b) => $('#qrBtns').replaceChildren(...b);
$('#qrClose').onclick = qrClose;
async function qrShow(text, px) { const box = $('#qrBox'); box.replaceChildren(el('div', { className: 'qrWait', textContent: 'Making a code…' })); box.replaceChildren(await qrCanvas(text, px)); }
async function qrScan(onText) {
  qrClean(); qrMsg('Point the camera at the code.');
  try { qrStop = await scanQR($('#qrBox'), onText); }
  catch (e) { qrMsg(e.name === 'NotAllowedError' ? 'Camera blocked: allow camera access for this site, then try again.' : e.message || String(e), true); }
}
// Host: show an invite, then scan the reply from the joining phone.
async function qrHost() {
  qrOpen('Add a nearby player', 'Step 1 of 2: on their phone, scan this with the camera app (or press "Scan the host\'s QR" in Exam Hall).');
  let offer;
  try { offer = await net.qrOffer(); } catch (e) { qrMsg(e.message || String(e), true); return; }
  qrCancel = offer.cancel;
  await qrShow(SITE + '#join=' + offer.text, 270);
  const scanReply = () => {
    $('#qrText').textContent = 'Step 2 of 2: scan the code now showing on their phone.';
    qrButtons(el('button', { textContent: 'Back to invite', onclick: () => { qrClean(); qrShow(SITE + '#join=' + offer.text, 270); $('#qrText').textContent = 'Step 1 of 2: on their phone, scan this.'; qrButtons(el('button', { className: 'primary', textContent: 'Next: scan their reply', onclick: scanReply })); qrMsg(''); } }));
    qrScan(text => {
      qrMsg('Connecting…');
      offer.accept(text).then(() => {
        qrCancel = null; qrClean(); sfx('equip');
        $('#qrBox').replaceChildren(el('div', { className: 'qrDone', textContent: '✓' })); $('#qrText').textContent = 'Connected! They will appear in the player list.'; qrMsg('');
        qrButtons(el('button', { textContent: 'Done', onclick: qrClose }), el('button', { className: 'primary', textContent: 'Add another player', onclick: qrHost }));
      }).catch(e => { qrMsg(e.message || String(e), true); setTimeout(scanReply, 1800); });
    });
  };
  qrButtons(el('button', { className: 'primary', textContent: 'Next: scan their reply', onclick: scanReply }));
}
// Guest: answer the host's invite with a reply code, then wait for the link.
async function qrGuest(invite) {
  qrOpen('Join a nearby game', 'Getting ready…');
  try {
    const ans = await net.qrAnswer(invite, { onMsg: clientMsg, onClose: () => !app.leaving && goHome('Lost the connection to the host.') });
    qrCancel = ans.cancel;
    $('#qrText').textContent = 'Show this to the host: they press "Next: scan their reply" and point their camera here.';
    await qrShow(ans.text, 270);
    const slow = setTimeout(() => qrMsg('Still waiting… Check both phones are on the same Wi‑Fi or hotspot.', true), 45000);
    const { conn, peer } = await ans.ready; clearTimeout(slow);
    qrCancel = null; qrClose(); sfx('equip');
    Object.assign(app, { conn, peer, code: '', isHost: false });
    setRoomTag('');
    conn.send({ type: 'hello', name: cleanName($('#nameIn').value), ...kit() });
  } catch (e) { qrMsg(e.message || String(e), true); }
}
$('#qrJoinBtn').onclick = () => {
  if (!needName()) return;
  if (pendingInvite) { const i = pendingInvite; pendingInvite = null; qrGuest(i); return; }
  qrOpen('Join a nearby game', "Scan the invite code on the host's screen.");
  qrScan(text => { if (!net.isInvite(text)) { qrMsg("That's not an invite. Scan the code on the host's screen.", true); return false; } qrGuest(text); });
};
let pendingInvite = null;
if (location.hash.startsWith('#join=')) {
  pendingInvite = location.hash.slice(6); history.replaceState(null, '', location.pathname);
  $('#qrJoinBtn').textContent = 'Join the nearby game';
  if ($('#nameIn').value.trim()) setTimeout(() => $('#qrJoinBtn').click(), 300); else homeMsg('Enter your name, then press "Join the nearby game".');
}
$('#joinBtn').onclick = () => needName() && joinRoom($('#codeIn').value);
$('#codeIn').addEventListener('keydown', e => e.key === 'Enter' && $('#joinBtn').click());
const qr = new URLSearchParams(location.search).get('room');
if (qr) { $('#codeIn').value = qr.toUpperCase(); homeMsg('Enter your name and press Join.'); }
setNeedTxt(DEFAULTS.needPct);
const flash = sessionStorage.getItem('examhall-msg');
if (flash) { sessionStorage.removeItem('examhall-msg'); homeMsg(flash, true); history.replaceState(null, '', location.pathname); $('#codeIn').value = ''; }
show('home');
if (!IN_APP && 'serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').catch(() => {});
