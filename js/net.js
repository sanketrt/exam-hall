const PREFIX = 'examhall-v1-';
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const code = () => Array.from({ length: 5 }, () => ALPHA[Math.floor(Math.random() * ALPHA.length)]).join('');
const OPTS = { debug: 0 };

export function host({ onJoin, onMsg, onLeave, onError }) {
  return new Promise((resolve, reject) => {
    let tries = 0;
    const attempt = () => {
      const c = code(), peer = new Peer(PREFIX + c, OPTS);
      let ready = false;
      peer.on('open', () => { ready = true; resolve({ code: c, peer }); });
      peer.on('error', e => {
        if (!ready && e.type === 'unavailable-id' && tries++ < 5) { peer.destroy(); attempt(); }
        else if (!ready) reject(e); else onError?.(e);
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
