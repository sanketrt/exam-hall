const PREFIX = 'examhall-v1-';
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const code = () => Array.from({ length: 5 }, () => ALPHA[Math.floor(Math.random() * ALPHA.length)]).join('');
const OPTS = { debug: 0 };

export function host({ onJoin, onMsg, onLeave, onError }) {
  hostH = { onJoin, onMsg, onLeave }; // QR-paired players join the same room too
  return new Promise((resolve, reject) => {
    if (typeof Peer === 'undefined') { reject(Object.assign(new Error('offline'), { type: 'network' })); return; }
    let tries = 0, settled = false;
    const giveUp = setTimeout(() => { if (!settled) { settled = true; reject(Object.assign(new Error('offline'), { type: 'network' })); } }, 8000);
    const attempt = () => {
      const c = code(), peer = new Peer(PREFIX + c, OPTS);
      let ready = false;
      peer.on('open', () => {
        if (settled) { peer.destroy(); return; }
        ready = settled = true; clearTimeout(giveUp);
        const d = peer.destroy.bind(peer); peer.destroy = () => { closeLinks(); d(); };
        resolve({ code: c, peer });
      });
      peer.on('error', e => {
        if (!ready && e.type === 'unavailable-id' && tries++ < 5) { peer.destroy(); attempt(); }
        else if (!ready) { if (!settled) { settled = true; clearTimeout(giveUp); reject(e); } peer.destroy(); } else onError?.(e);
      });
      peer.on('disconnected', () => { if (!peer.destroyed) peer.reconnect(); });
      peer.on('connection', conn => {
        conn.on('open', () => onJoin(conn));
        conn.on('data', d => onMsg(conn, d));
        conn.on('close', () => onLeave(conn));
        conn.on('error', () => onLeave(conn));
      });
    };
    attempt();
  });
}

export function join(roomCode, { onMsg, onClose }) {
  return new Promise((resolve, reject) => {
    const peer = new Peer(OPTS);
    let opened = false;
    const fail = e => { if (!opened) { reject(e); peer.destroy(); } };
    const timer = setTimeout(() => fail(new Error('Could not reach that room. Check the code, or the host may have closed it.')), 15000);
    peer.on('error', e => fail(e.type === 'peer-unavailable' ? new Error('No room with that code.') : e));
    peer.on('open', () => {
      const conn = peer.connect(PREFIX + roomCode.toUpperCase(), { reliable: true, serialization: 'json' });
      conn.on('open', () => { opened = true; clearTimeout(timer); resolve({ conn, peer }); });
      conn.on('data', onMsg);
      conn.on('close', () => opened && onClose());
      conn.on('error', () => opened && onClose());
    });
  });
}

/* ---------- nearby play: a direct WebRTC link signalled by two QR codes (no server, works without internet) ----------
   The host shows an offer QR, the guest scans it and shows an answer QR, the host scans that. Only the parts of the
   SDP that differ per connection travel in the QR; the rest is rebuilt from a fixed data-channel template. */
const links = new Set();
let hostH = null;
const closeLinks = () => { for (const l of [...links]) l.close(); };
class Link {
  constructor(pc, dc) {
    Object.assign(this, { pc, dc, open: true, onData: null, onClose: null, pid: null });
    links.add(this);
    dc.onmessage = e => { let d; try { d = JSON.parse(e.data); } catch { return; } this.onData?.(d); };
    const end = () => { if (!this.open) return; this.open = false; links.delete(this); this.onClose?.(); };
    let dropT = 0;
    dc.onclose = end;
    pc.onconnectionstatechange = () => {
      const s = pc.connectionState; clearTimeout(dropT);
      if (s === 'failed' || s === 'closed') end(); else if (s === 'disconnected') dropT = setTimeout(end, 8000);
    };
  }
  send(m) { if (this.open && this.dc.readyState === 'open') this.dc.send(JSON.stringify(m)); }
  close() { this.open = false; links.delete(this); try { this.dc.close(); } catch {} try { this.pc.close(); } catch {} }
}
const b64u = a => btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const SETUP = { actpass: 'x', active: 'a', passive: 'p' }, UNSETUP = { x: 'actpass', a: 'active', p: 'passive' };
function pack(kind, sid, sdp) {
  const get = k => (sdp.match(new RegExp('^a=' + k + ':(.*)$', 'm')) || [])[1]?.trim() || '';
  const fp = get('fingerprint').split(' ')[1].split(':').map(h => parseInt(h, 16));
  const cands = [...sdp.matchAll(/^a=candidate:\S+ 1 udp \d+ (\S+) (\d+) typ host/gim)].map(m => m[1] + '!' + m[2]);
  if (!cands.length) throw new Error('This device has no local network address. Join a Wi‑Fi network or hotspot first.');
  return ['E1', kind, sid, get('ice-ufrag'), get('ice-pwd'), b64u(fp), SETUP[get('setup')] || 'x', get('mid') || '0', [...new Set(cands)].join(',')].join('~');
}
function unpack(s) {
  s = String(s).trim(); const i = s.indexOf('E1~'); if (i < 0) throw new Error("That QR code isn't from Exam Hall.");
  const [, kind, sid, ufrag, pwd, fp, setup, mid, cands] = decodeURIComponent(s.slice(i)).split('~');
  const fph = [...unb64u(fp)].map(b => b.toString(16).padStart(2, '0').toUpperCase()).join(':');
  const sdp = ['v=0', `o=- ${Date.now()} 2 IN IP4 127.0.0.1`, 's=-', 't=0 0', `a=group:BUNDLE ${mid}`, 'a=msid-semantic: WMS',
    'm=application 9 UDP/DTLS/SCTP webrtc-datachannel', 'c=IN IP4 0.0.0.0',
    ...cands.split(',').filter(Boolean).map((c, k) => { const [ip, port] = c.split('!'); return `a=candidate:${k + 1} 1 udp ${2122260223 - k} ${ip} ${port} typ host generation 0`; }),
    `a=ice-ufrag:${ufrag}`, `a=ice-pwd:${pwd}`, 'a=ice-options:trickle', `a=fingerprint:sha-256 ${fph}`, `a=setup:${UNSETUP[setup] || 'actpass'}`,
    `a=mid:${mid}`, 'a=sctp-port:5000', 'a=max-message-size:262144'].join('\r\n') + '\r\n';
  return { kind, sid, sdp };
}
const gather = pc => new Promise(r => {
  if (pc.iceGatheringState === 'complete') return r();
  const t = setTimeout(r, 3000);
  pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); r(); } });
});
const opened = (dc, pc) => new Promise((res, rej) => {
  const ok = () => res(new Link(pc, dc));
  if (dc.readyState === 'open') return ok();
  dc.onopen = ok;
  pc.addEventListener('connectionstatechange', () => pc.connectionState === 'failed' && rej(new Error("Couldn't connect. Make sure both phones are on the same Wi‑Fi or hotspot.")));
});
const RTC = { iceServers: [] };
// Host a room nobody can reach through the internet: players only join by QR.
export function hostNearby(h) { hostH = h; return { code: '', peer: { destroy: closeLinks } }; }
export const nearbyLinks = () => links.size;
// Host side: make an offer QR. accept(answerText) finishes the pairing and the player joins like any other.
export async function qrOffer() {
  const pc = new RTCPeerConnection(RTC), dc = pc.createDataChannel('eh', { ordered: true });
  await pc.setLocalDescription(await pc.createOffer()); await gather(pc);
  const sid = Math.random().toString(36).slice(2, 6), text = pack('o', sid, pc.localDescription.sdp);
  let done = false;
  return {
    text, cancel: () => { if (!done) pc.close(); },
    async accept(answer) {
      const a = unpack(answer);
      if (a.kind !== 'a') throw new Error("That's an invite code, not a reply. Scan the code on the joining player's screen.");
      if (a.sid !== sid) throw new Error("That reply is for a different invite. Ask them to scan this invite again.");
      await pc.setRemoteDescription({ type: 'answer', sdp: a.sdp });
      const link = await opened(dc, pc); done = true;
      link.onData = d => hostH?.onMsg(link, d); link.onClose = () => hostH?.onLeave(link); hostH?.onJoin(link);
      return link;
    },
  };
}
// Guest side: turn the host's offer into a reply QR; ready resolves once the link is up.
export async function qrAnswer(offer, { onMsg, onClose }) {
  const o = unpack(offer);
  if (o.kind !== 'o') throw new Error("That's a reply code. Scan the invite on the host's screen instead.");
  const pc = new RTCPeerConnection(RTC), dcP = new Promise(r => pc.ondatachannel = e => r(e.channel));
  await pc.setRemoteDescription({ type: 'offer', sdp: o.sdp });
  await pc.setLocalDescription(await pc.createAnswer()); await gather(pc);
  return {
    text: pack('a', o.sid, pc.localDescription.sdp), cancel: () => pc.close(),
    ready: dcP.then(dc => opened(dc, pc)).then(link => { link.onData = onMsg; link.onClose = onClose; return { conn: link, peer: { destroy: () => link.close() } }; }),
  };
}
export const isInvite = s => /E1~o~/.test(decodeURIComponent(String(s)));
