// Rebindable keyboard controls. Bindings use KeyboardEvent.code (physical key), so they work on any layout.
const KEY = 'examhall-keys';
export const ACTIONS = [
  ['up', 'Move up', ['KeyW', 'ArrowUp']],
  ['down', 'Move down', ['KeyS', 'ArrowDown']],
  ['left', 'Move left', ['KeyA', 'ArrowLeft']],
  ['right', 'Move right', ['KeyD', 'ArrowRight']],
  ['copy', 'Copy (hold)', ['Space', null]],
  ['lock', 'Copy hands-free (toggle)', ['KeyE', null]],
  ['leave', 'Hand in & leave (cheater)', ['KeyH', null]],
  ['drink', 'Energy drink', ['KeyF', null]],
  ['smog', 'Smog grenade (cheater)', ['KeyG', null]],
  ['stun', 'Stun grenade (cheater)', ['KeyV', null]],
  ['trap', 'Drop a trap (teacher)', ['KeyT', null]],
];
const defaults = () => Object.fromEntries(ACTIONS.map(([id, , d]) => [id, [...d]]));
let map = load();
function load() {
  const m = defaults();
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s) for (const id in m) if (Array.isArray(s[id])) m[id] = [s[id][0] ?? null, s[id][1] ?? null]; } catch {}
  return m;
}
const save = () => localStorage.setItem(KEY, JSON.stringify(map));
export const bindings = () => map;
export function actionFor(code) { for (const id in map) if (map[id].includes(code)) return id; return null; }
// Bind code to action slot; a key used elsewhere is taken from that action. Returns the action it was taken from, if any.
export function bind(id, slot, code) {
  let from = null;
  if (code) for (const o in map) map[o] = map[o].map((c, i) => { if (c === code && !(o === id && i === slot)) { from = o; return null; } return c; });
  map[id][slot] = code; save(); return from;
}
export function resetKeys() { map = defaults(); save(); }
export const isDefault = () => JSON.stringify(map) === JSON.stringify(defaults());

const NAMES = { Space: 'Space', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Enter: 'Enter', Tab: 'Tab', ShiftLeft: 'L Shift', ShiftRight: 'R Shift', ControlLeft: 'L Ctrl', ControlRight: 'R Ctrl', AltLeft: 'L Alt', AltRight: 'R Alt', Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', CapsLock: 'Caps' };
export function codeLabel(code) {
  if (!code) return '';
  if (NAMES[code]) return NAMES[code];
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return 'Num ' + code.slice(6);
  return code;
}
// Label for an action, e.g. "F" or "W / ↑" (all=true lists both slots).
export function keyLabel(id, all = false) { const c = (map[id] || []).filter(Boolean).map(codeLabel); return all ? c.join(' / ') : c[0] || '—'; }
export const moveLabel = () => ['up', 'left', 'down', 'right'].map(a => keyLabel(a)).join('');
