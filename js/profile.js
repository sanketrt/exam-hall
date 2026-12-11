import cfg from './firebase-config.js';
import { FREE, TOOLS, SLOTS, itemKey, defaultLook, cleanLook } from './looks.js';

const FB = '10.12.2', START_COINS = 100, LKEY = 'examhall-profile', HKEY = 'examhall-history';
// Inside the Android app Google blocks web pop-ups, so sign-in uses the native account picker
// (@capacitor-firebase/authentication) and hands its token to the same Firebase web SDK as the website.
export const inApp = !!window.Capacitor?.isNativePlatform?.();
const nativeAuth = () => inApp && (window.Capacitor.Plugins?.FirebaseAuthentication || window.Capacitor.registerPlugin?.('FirebaseAuthentication'));
export const configured = !!cfg;
const blank = () => ({ coins: START_COINS, inv: Object.fromEntries(Object.keys(TOOLS).map(t => [t, 0])), owned: [...FREE], look: { student: defaultLook('student'), teacher: defaultLook('teacher') }, use: Object.fromEntries(Object.keys(TOOLS).map(t => [t, false])), stats: { games: 0, passes: 0, caught: 0, teacherGames: 0, teacherWins: 0, coinsEarned: 0 } });
function normalize(d) {
  const b = blank(), o = { ...b, ...d };
  o.inv = { ...b.inv, ...d?.inv }; for (const t in o.inv) o.inv[t] = Math.max(0, Math.floor(Number(o.inv[t]) || 0)); o.stats = { ...b.stats, ...d?.stats }; o.use = { ...b.use, ...d?.use };
  o.owned = [...new Set([...FREE, ...(Array.isArray(d?.owned) ? d.owned : [])])];
  o.look = { student: cleanLook('student', d?.look?.student), teacher: cleanLook('teacher', d?.look?.teacher) };
  for (const k of ['student', 'teacher']) for (const s of SLOTS[k]) if (!o.owned.includes(itemKey(k, s.id, o.look[k][s.id]))) o.look[k][s.id] = defaultLook(k)[s.id];
  o.coins = Math.max(0, Math.floor(Number(o.coins) || 0));
  return o;
}
const loadLocal = () => { try { return normalize(JSON.parse(localStorage.getItem(LKEY)) || {}); } catch { return blank(); } };

export const P = { user: null, data: loadLocal(), ready: !cfg };
const subs = new Set();
export const onChange = f => { subs.add(f); f(P); };
const emit = () => subs.forEach(f => f(P));

let fb = null, saveT = null;
async function initFb() {
  if (fb || !cfg) return fb;
  const u = m => `https://www.gstatic.com/firebasejs/${FB}/firebase-${m}.js`;
  const [app, auth, fs] = await Promise.all([import(u('app')), import(u('auth')), import(u('firestore'))]);
  const a = app.initializeApp(cfg);
  fb = { ...auth, ...fs, auth: auth.getAuth(a), db: fs.getFirestore(a) };
  return fb;
}
function save() {
  emit();
  if (P.user) {
    clearTimeout(saveT);
    const uid = P.user.uid, data = { ...P.data, name: P.user.displayName || '', photo: P.user.photoURL || '', email: P.user.email || '' };
    saveT = setTimeout(() => fb.setDoc(fb.doc(fb.db, 'users', uid), { ...data, updated: fb.serverTimestamp() }, { merge: true }).catch(e => console.warn('save failed', e)), 400);
  } else localStorage.setItem(LKEY, JSON.stringify(P.data));
}

export async function initAuth() {
  if (!cfg) return;
  try {
    const f = await initFb();
    f.onAuthStateChanged(f.auth, async user => {
      if (user) {
        try {
          const ref = f.doc(f.db, 'users', user.uid), snap = await f.getDoc(ref);
          P.user = user;
          if (snap.exists()) P.data = normalize(snap.data());
          else { P.data = loadLocal(); localStorage.removeItem(LKEY); save(); } // first sign-in: carry guest progress into the account
        } catch (e) { console.warn('profile load failed', e); P.user = user; }
      } else { P.user = null; P.data = loadLocal(); }
      if (isDev() && !Object.values(P.data.use).some(Boolean)) { for (const t of Object.keys(TOOLS)) P.data.use[t] = true; save(); }
      watchGrants(user); watchRequests(user);
      P.ready = true; emit();
    });
  } catch (e) { console.warn('Firebase failed to load', e); P.ready = true; emit(); }
}
export async function signIn() {
  const f = await initFb();
  if (!f) throw new Error('Sign-in needs an internet connection.');
  const na = nativeAuth();
  if (na) {
    const r = await na.signInWithGoogle();
    const tok = r?.credential?.idToken;
    if (!tok) throw new Error('Google sign-in was cancelled.');
    await f.signInWithCredential(f.auth, f.GoogleAuthProvider.credential(tok, r.credential.accessToken));
  } else await f.signInWithPopup(f.auth, new f.GoogleAuthProvider());
}
export async function signOutUser() {
  if (fb) await fb.signOut(fb.auth);
  try { await nativeAuth()?.signOut(); } catch {} // so the account picker shows again next time
}

/* ---------- deleting an account: all of its Firestore data, then the sign-in itself ---------- */
async function reauth(f, u) {
  const na = nativeAuth();
  if (na) { const r = await na.signInWithGoogle(); await f.reauthenticateWithCredential(u, f.GoogleAuthProvider.credential(r.credential.idToken, r.credential.accessToken)); }
  else await f.reauthenticateWithPopup(u, new f.GoogleAuthProvider());
}
export async function deleteAccount() {
  const f = fb, u = P.user;
  if (!f || !u) return;
  // Firebase only deletes a sign-in made in the last few minutes, so confirm the Google account first if it's older
  // (straight away, while this still counts as the player's tap, so the browser allows the pop-up).
  if (Date.now() - Date.parse(u.metadata.lastSignInTime || 0) > 4 * 60e3) await reauth(f, u);
  clearTimeout(saveT); unGrants?.(); unReq?.(); unAllReq?.(); unGrants = unReq = unAllReq = null; // nothing may write the profile back
  for (const sub of ['games', 'grants']) { const s = await f.getDocs(f.collection(f.db, 'users', u.uid, sub)); await Promise.all(s.docs.map(d => f.deleteDoc(d.ref))); }
  await f.deleteDoc(f.doc(f.db, 'coinRequests', u.uid)).catch(() => {});
  await f.deleteDoc(f.doc(f.db, 'users', u.uid));
  try { await f.deleteUser(u); }
  catch (e) { if (e.code !== 'auth/requires-recent-login') throw e; await reauth(f, u); await f.deleteUser(u); }
  try { await nativeAuth()?.signOut(); } catch {}
  localStorage.removeItem(LKEY); localStorage.removeItem(HKEY);
}

// Testers with unlimited tools (Firebase UIDs: opaque, safe to publish).
const DEV_UIDS = ['sT8m4qgKFGNqZAR94KI99NaoJ0V2'];
export const isDev = () => !!P.user && DEV_UIDS.includes(P.user.uid);
export const isAdmin = isDev;

/* ---------- coin grants: admin leaves a gift doc; the owner's client claims it exactly once ---------- */
let unGrants = null;
const grantSubs = new Set();
export const onGrant = f => grantSubs.add(f);
function watchGrants(user) {
  unGrants?.(); unGrants = null;
  if (!user || !fb) return;
  unGrants = fb.onSnapshot(fb.collection(fb.db, 'users', user.uid, 'grants'), snap => {
    for (const d of snap.docs) claim(user, d.ref);
  }, e => console.warn('grants watch failed', e));
}
async function claim(user, ref) {
  try {
    // the transaction makes sure two open tabs can't both claim the same gift
    const g = await fb.runTransaction(fb.db, async tx => { const s = await tx.get(ref); if (!s.exists()) return null; tx.delete(ref); return s.data(); });
    if (!g || P.user?.uid !== user.uid) return;
    const n = Math.trunc(Number(g.coins) || 0);
    P.data.coins = Math.max(0, P.data.coins + n); save();
    grantSubs.forEach(f => f(n, g.note || ''));
  } catch (e) { console.warn('claim failed', e); }
}
/* ---------- coin requests: each player keeps at most one open request (doc id = their uid); the admin grants or dismisses it ---------- */
export const REQ = { mine: null, all: [], loaded: false };
const reqSubs = new Set();
export const onRequests = f => { reqSubs.add(f); f([]); };
const reqEmit = fresh => reqSubs.forEach(f => f(fresh));
let unReq = null, unAllReq = null;
function watchRequests(user) {
  unReq?.(); unAllReq?.(); unReq = unAllReq = null; REQ.mine = null; REQ.all = []; REQ.loaded = false;
  if (!user || !fb) return reqEmit([]);
  unReq = fb.onSnapshot(fb.doc(fb.db, 'coinRequests', user.uid), s => { REQ.mine = s.exists() ? s.data() : null; reqEmit([]); }, e => console.warn('request watch failed', e));
  if (!isAdmin()) return;
  unAllReq = fb.onSnapshot(fb.query(fb.collection(fb.db, 'coinRequests'), fb.orderBy('at', 'desc'), fb.limit(100)), s => {
    const seen = new Set(REQ.all.map(r => r.uid + '/' + r.at?.seconds)), first = !REQ.loaded;
    REQ.all = s.docs.map(d => ({ uid: d.id, ...d.data() })); REQ.loaded = true;
    reqEmit(first ? [] : REQ.all.filter(r => r.at && !seen.has(r.uid + '/' + r.at.seconds) && r.uid !== user.uid));
  }, e => console.warn('admin request watch failed', e));
}
export async function requestCoins(coins, note) {
  const u = P.user;
  await fb.setDoc(fb.doc(fb.db, 'coinRequests', u.uid), { name: (u.displayName || '').slice(0, 80), email: (u.email || '').slice(0, 120), photo: (u.photoURL || '').slice(0, 500), coins: Math.trunc(coins), note: String(note || '').slice(0, 120), at: fb.serverTimestamp() });
}
export const cancelRequest = () => fb.deleteDoc(fb.doc(fb.db, 'coinRequests', P.user.uid));
export const closeRequest = uid => fb.deleteDoc(fb.doc(fb.db, 'coinRequests', uid));
export async function adminUsers() {
  const q = fb.query(fb.collection(fb.db, 'users'), fb.orderBy('updated', 'desc'), fb.limit(200));
  return (await fb.getDocs(q)).docs.map(d => { const x = d.data(); return { uid: d.id, name: x.name || '', email: x.email || '', photo: x.photo || '', coins: x.coins ?? 0, games: x.stats?.games ?? 0, updated: x.updated?.toMillis?.() ?? 0 }; });
}
export async function adminGrant(uid, coins, note) {
  await fb.addDoc(fb.collection(fb.db, 'users', uid, 'grants'), { coins: Math.trunc(coins), note: String(note || '').slice(0, 80), by: P.user.uid, at: fb.serverTimestamp() });
}
export const have = t => isDev() ? Infinity : P.data.inv[t] || 0;
export const owns = key => P.data.owned.includes(key);
export function buyItem(kind, slot, id) {
  const it = SLOTS[kind].find(s => s.id === slot)?.items.find(i => i[0] === id), key = itemKey(kind, slot, id);
  if (!it || owns(key) || P.data.coins < it[2]) return false;
  P.data.coins -= it[2]; P.data.owned.push(key); P.data.look[kind][slot] = id; save(); return true;
}
export function equip(kind, slot, id) { if (!owns(itemKey(kind, slot, id))) return false; P.data.look[kind][slot] = id; save(); return true; }
export function buyTool(t) { const it = TOOLS[t]; if (!it || P.data.coins < it.price) return false; P.data.coins -= it.price; P.data.inv[t]++; save(); return true; }
export function setUse(t, on) { P.data.use[t] = !!on && have(t) > 0; save(); }
export function useItem(t) { if (!isDev() && P.data.inv[t] > 0) { P.data.inv[t]--; if (!P.data.inv[t]) P.data.use[t] = false; save(); } }
export function consume(used) {
  if (isDev()) return;
  for (const t of Object.keys(TOOLS)) if (used?.[t] && P.data.inv[t] > 0) { P.data.inv[t]--; if (!P.data.inv[t]) P.data.use[t] = false; }
  save();
}
// What this player brings to a room: looks are always sent; tools only if they own one and switched it on.
export const kit = () => ({ looks: P.data.look, tools: Object.fromEntries(Object.keys(TOOLS).map(t => [t, !!P.data.use[t] && have(t) > 0])) });

export function rewardFor(r, pid) {
  if (r.teacherPid === pid) return { role: 'teacher', won: r.teacherWin, coins: Math.max(5, 10 + 10 * r.correct - 5 * r.wrong + (r.teacherWin ? 40 : 0)) };
  const c = r.cheaters.find(x => x.pid === pid);
  if (!c) return null;
  return { role: 'cheater', won: c.pass, caught: c.flagged, coins: 5 + 2 * c.known + (c.pass ? 40 + (c.out ? 10 : 0) : 0) };
}
export async function recordGame(r, pid, extra) {
  const rw = rewardFor(r, pid);
  if (!rw) return null;
  const st = P.data.stats;
  P.data.coins += rw.coins; st.coinsEarned += rw.coins; st.games++;
  if (rw.role === 'teacher') { st.teacherGames++; if (rw.won) st.teacherWins++; }
  else { if (rw.won) st.passes++; if (rw.caught) st.caught++; }
  save();
  const mine = r.cheaters.find(x => x.pid === pid);
  const entry = { ...rw, ...extra, Q: r.Q, cheaters: r.cheaters.length, correct: r.correct, need: r.need, teacherWin: r.teacherWin, teacher: r.teacher, known: mine?.known ?? null, why: r.why || 'time' };
  try {
    if (P.user) await fb.addDoc(fb.collection(fb.db, 'users', P.user.uid, 'games'), { ...entry, at: fb.serverTimestamp() });
    else { const h = JSON.parse(localStorage.getItem(HKEY) || '[]'); h.unshift({ ...entry, at: Date.now() }); localStorage.setItem(HKEY, JSON.stringify(h.slice(0, 50))); }
  } catch (e) { console.warn('history save failed', e); }
  return rw;
}
export async function history() {
  if (P.user) {
    const q = fb.query(fb.collection(fb.db, 'users', P.user.uid, 'games'), fb.orderBy('at', 'desc'), fb.limit(50));
    return (await fb.getDocs(q)).docs.map(d => { const x = d.data(); return { ...x, at: x.at?.toMillis?.() ?? Date.now() }; });
  }
  try { return JSON.parse(localStorage.getItem(HKEY) || '[]'); } catch { return []; }
}
