import { SLOTS, TOOLS, itemKey, drawDesk, defaultLook } from './looks.js';
import { person } from './render.js';
import { icon } from './icons.js';
import { sfx } from './fx.js';
import { P, onChange, have, owns, buyItem, equip, buyTool, setUse, history } from './profile.js';

const $ = s => document.querySelector(s);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); for (const k of kids) e.append(k); return e; };
const { PI, sin } = Math;

// Draw an avatar (or a desk item) into a canvas, sized by CSS.
export function preview(cv, kind, look, opts = {}) {
  const dpr = window.devicePixelRatio || 1, w = cv.clientWidth || 90, h = cv.clientHeight || 90;
  cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
  const ctx = cv.getContext('2d'), sc = Math.min(w, h) / (opts.desk ? 1.6 : 1.15);
  ctx.setTransform(dpr * sc, 0, 0, dpr * sc, dpr * w / 2, dpr * h / 2);
  if (opts.desk) {
    ctx.fillStyle = '#b08a5a'; ctx.fillRect(-0.6, -0.38, 1.2, 0.55); ctx.fillStyle = '#efe9dc'; ctx.fillRect(-0.2, -0.26, 0.4, 0.3);
    drawDesk(ctx, opts.desk, 0, 0.53);
    return;
  }
  if (opts.big && kind === 'student') {
    ctx.translate(0, -0.22);
    ctx.fillStyle = '#b08a5a'; ctx.fillRect(-0.6, 0.42, 1.2, 0.4); ctx.fillStyle = '#efe9dc'; ctx.fillRect(-0.16, 0.48, 0.34, 0.26);
    drawDesk(ctx, look?.desk, -0.34 + 0.42, 0.6 + 0.62);
  }
  person(ctx, { x: 0, y: 0.02, face: PI / 2 + (opts.t ? sin(opts.t) * 0.5 : 0), num: 0, teacher: kind === 'teacher', look }, 0, false);
}

let tab = 'student', pvKind = 'student', back = 'home', raf = 0, tryOn = null;
const pvLook = () => tryOn?.kind === pvKind ? { ...P.data.look[pvKind], [tryOn.slot]: tryOn.id } : P.data.look[pvKind];
export function openShop(from, startTab) {
  back = from; tryOn = null; if (startTab) tab = startTab;
  if (tab !== 'tools') pvKind = tab;
  render(); spin();
}
function spin() {
  cancelAnimationFrame(raf);
  const loop = t => { if (!$('#shop').classList.contains('on')) return; preview($('#pv'), pvKind, pvLook(), { t: t / 900, big: true }); raf = requestAnimationFrame(loop); };
  raf = requestAnimationFrame(loop);
}
export const shopBack = () => back;
function buyBtn(kind, slot, id, price, big) {
  const short = price - P.data.coins;
  return el('button', { className: 'buy' + (big ? ' big' : ''), disabled: short > 0, textContent: short > 0 ? `Need 🪙 ${short} more` : `Buy · 🪙 ${price}`,
    onclick: e => { e.stopPropagation(); if (buyItem(kind, slot, id)) { sfx('buy'); tryOn = null; render(); } } });
}
function renderTry() {
  const t = $('#pvTry'); t.replaceChildren();
  if (!tryOn || tryOn.kind !== pvKind) { t.append(el('span', { className: 'muted small', textContent: 'Tap any item to try it on.' })); return; }
  t.append(el('b', { textContent: `Trying on: ${tryOn.name}` }), el('div', { className: 'tryRow' },
    buyBtn(tryOn.kind, tryOn.slot, tryOn.id, tryOn.price, true),
    el('button', { className: 'small', textContent: 'Take off', onclick: () => { tryOn = null; render(); } })));
}

function render() {
  $('#shopCoins').textContent = P.data.coins;
  document.querySelectorAll('#shopTabs button').forEach(b => b.classList.toggle('on', b.dataset.t === tab));
  document.querySelectorAll('#pvTabs button').forEach(b => b.classList.toggle('on', b.dataset.k === pvKind));
  renderTry();
  const body = $('#shopBody'); body.replaceChildren();
  if (tab === 'tools') {
    const g = el('div', { className: 'tools' });
    for (const [id, t] of Object.entries(TOOLS)) {
      const n = have(id), use = P.data.use[id];
      const tog = el('label', { className: 'useTog' + (n ? '' : ' off') }, el('input', { type: 'checkbox', checked: use && n > 0, disabled: !n, onchange: e => setUse(id, e.target.checked) }), ` Bring one to my next game${t.role === 'teacher' ? ' (used if I\'m the teacher)' : t.role === 'cheater' ? ' (used if I\'m a cheater)' : ''}`);
      g.append(el('div', { className: 'tool' },
        el('div', { className: 'ticon' }, icon(id)),
        el('div', { className: 'tmain' }, el('b', { textContent: t.name }), el('p', { textContent: t.desc }), el('div', { className: 'have', textContent: n === Infinity ? 'Unlimited (tester)' : `You have ${n}` }), tog),
        el('button', { className: 'primary', disabled: P.data.coins < t.price, textContent: `Buy · 🪙 ${t.price}`, onclick: () => { if (buyTool(id)) sfx('buy'); } })));
    }
    body.append(g, el('p', { className: 'muted', textContent: 'Skates and binoculars last one exam. Drinks and smog are used up only when you use them mid-game. The host can switch tools off for a fair game.' }));
    return;
  }
  const kind = tab;
  for (const s of SLOTS[kind]) {
    const grid = el('div', { className: 'items' });
    for (const [id, name, price] of s.items) {
      const key = itemKey(kind, s.id, id), have = owns(key), on = P.data.look[kind][s.id] === id;
      const trying = !have && tryOn?.kind === kind && tryOn.slot === s.id && tryOn.id === id;
      const cv = el('canvas', { className: 'ipv' });
      const price$ = trying ? buyBtn(kind, s.id, id, price) : el('span', { className: 'iprice', textContent: on ? 'Wearing' : have ? 'Owned' : `🪙 ${price}` });
      const card = el('div', { className: 'item' + (on ? ' on' : '') + (have ? ' have' : '') + (trying ? ' trying' : '') + (!have && P.data.coins < price ? ' poor' : ''), title: name, role: 'button', tabIndex: 0 },
        cv, el('span', { className: 'iname', textContent: name }), price$);
      card.onclick = () => { pvKind = kind; if (have) { tryOn = null; equip(kind, s.id, id); sfx('equip'); } else { tryOn = trying ? null : { kind, slot: s.id, id, name, price }; sfx('pop'); } render(); };
      card.onkeydown = e => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), card.click());
      grid.append(card);
      requestAnimationFrame(() => preview(cv, kind, { ...defaultLook(kind), [s.id]: id }, s.id === 'desk' ? { desk: id } : {}));
    }
    body.append(el('h3', { textContent: s.name }), grid);
  }
}
onChange(() => { if ($('#shop')?.classList.contains('on')) render(); });
document.querySelectorAll('#shopTabs button').forEach(b => b.onclick = () => { tab = b.dataset.t; if (tab !== 'tools') pvKind = tab; render(); });
document.querySelectorAll('#pvTabs button').forEach(b => b.onclick = () => { pvKind = b.dataset.k; if (tab !== 'tools') tab = pvKind; render(); });

export async function openHistory() {
  const st = P.data.stats, tiles = $('#hStats');
  const tile = (n, l) => el('div', { className: 'tile' }, el('b', { textContent: n }), el('span', { textContent: l }));
  tiles.replaceChildren(tile(st.games, 'exams played'), tile(st.passes, 'passed as cheater'), tile(st.caught, 'times caught'), tile(`${st.teacherWins}/${st.teacherGames}`, 'won as teacher'), tile(st.coinsEarned, 'coins earned'));
  const list = $('#hList'); list.replaceChildren(el('p', { className: 'muted', textContent: 'Loading…' }));
  let h = [];
  try { h = await history(); } catch (e) { list.replaceChildren(el('p', { className: 'msg err', textContent: 'Could not load history: ' + e.message })); return; }
  list.replaceChildren();
  if (!h.length) { list.append(el('p', { className: 'muted', textContent: 'No exams yet. Play one!' })); return; }
  for (const g of h) {
    const d = new Date(g.at), T = g.role === 'teacher';
    const res = T ? (g.won ? 'Won as teacher' : 'Lost as teacher') : g.won ? 'Passed' : g.caught ? 'Caught' : 'Failed';
    const sub = T ? `Caught ${g.correct} of ${g.cheaters}, needed ${g.need}` : `${g.known}/${g.Q} answers · teacher: ${g.teacher}`;
    list.append(el('div', { className: 'hrow ' + (g.won ? 'w' : 'l') },
      el('div', { className: 'hico', textContent: T ? '🔦' : g.won ? '😎' : g.caught ? '🚨' : '😓' }),
      el('div', { className: 'hmain' }, el('b', { textContent: res }), el('span', { textContent: sub })),
      el('div', { className: 'hside' }, el('b', { textContent: `+${g.coins} 🪙` }), el('span', { textContent: d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) + ' ' + d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }) }))));
  }
}
