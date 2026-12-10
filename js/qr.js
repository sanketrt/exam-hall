// Draw and scan QR codes. Both libraries are bundled in js/vendor so this works offline; each loads on first use.
const base = new URL('.', import.meta.url);
const loaded = {};
const load = (file, global) => loaded[file] ||= new Promise((res, rej) => {
  if (window[global]) return res(window[global]);
  const s = document.createElement('script'); s.src = new URL('vendor/' + file, base).href;
  s.onload = () => res(window[global]); s.onerror = () => rej(new Error('Could not load the QR reader.'));
  document.head.append(s);
});

// A crisp QR canvas: dark modules on white with a quiet zone, scaled to `px` CSS pixels.
export async function qrCanvas(text, px = 260) {
  const qrcode = await load('qrcode.js', 'qrcode');
  const q = qrcode(0, 'L'); q.addData(text, 'Byte'); q.make();
  const n = q.getModuleCount(), quiet = 3, cells = n + quiet * 2, dpr = Math.min(3, devicePixelRatio || 1);
  const cell = Math.max(1, Math.floor(px * dpr / cells)), size = cell * cells;
  const c = document.createElement('canvas'); c.width = c.height = size; c.className = 'qrImg';
  c.style.width = c.style.height = size / dpr + 'px';
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, size, size); g.fillStyle = '#000';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) g.fillRect((x + quiet) * cell, (y + quiet) * cell, cell, cell);
  return c;
}

// Open the back camera in `box` and call onText with the first QR that decodes. Returns stop().
export async function scanQR(box, onText) {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('This browser cannot use the camera.');
  const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } }, audio: false });
  const video = Object.assign(document.createElement('video'), { playsInline: true, muted: true, srcObject: stream });
  video.setAttribute('playsinline', ''); box.replaceChildren(video, Object.assign(document.createElement('div'), { className: 'scanFrame' }));
  await video.play();
  let det = null;
  try { if ('BarcodeDetector' in window && (await BarcodeDetector.getSupportedFormats()).includes('qr_code')) det = new BarcodeDetector({ formats: ['qr_code'] }); } catch {}
  const jsQR = det ? null : await load('jsQR.js', 'jsQR');
  const cv = document.createElement('canvas'), g = cv.getContext('2d', { willReadFrequently: true });
  let live = true, busy = false;
  const stop = () => { live = false; clearInterval(t); stream.getTracks().forEach(k => k.stop()); video.remove(); };
  const t = setInterval(async () => {
    if (!live || busy || video.readyState < 2) return;
    busy = true;
    try {
      let text = null;
      if (det) text = (await det.detect(video))[0]?.rawValue;
      else {
        const k = Math.min(1, 720 / Math.max(video.videoWidth, video.videoHeight)); cv.width = video.videoWidth * k | 0; cv.height = video.videoHeight * k | 0;
        g.drawImage(video, 0, 0, cv.width, cv.height); text = jsQR(g.getImageData(0, 0, cv.width, cv.height).data, cv.width, cv.height, { inversionAttempts: 'dontInvert' })?.data;
      }
      if (text && live) { if (onText(text) !== false) stop(); }
    } catch {}
    busy = false;
  }, 160);
  return stop;
}
