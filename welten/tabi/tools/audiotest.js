// Offline render of one soundscape (bundled by tools/audio.mjs and run in headless Chromium).
import { Audio } from '../src/audio.js';
window.renderScape = async (name, sec, infoSrc, events = []) => {
  const sr = 44100, oac = new OfflineAudioContext(2, Math.floor(sr * sec), sr);
  const A = new Audio(); A.start(oac); A.play(name);
  const info = new Function('t', 'return (' + infoSrc + ')(t)');
  const dt = 1 / 20;
  A.update(dt, info(0));
  for (let i = 1; i * dt < sec - 0.05; i++) {
    const t = i * dt;
    oac.suspend(t).then(() => {
      A.update(dt, info(t));
      for (const e of events) if (Math.abs(e.t - t) < dt / 2) A.scape.def.station(A.scape, e.what);
      oac.resume();
    });
  }
  const buf = await oac.startRendering();
  return enc(buf.getChannelData(0), buf.getChannelData(1), sr);
};
function enc(L, R, sr) {
  // 16-bit WAV as base64
  const n = L.length, b = new ArrayBuffer(44 + n * 4), v = new DataView(b);
  const ws = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  ws(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); ws(8, 'WAVE'); ws(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); ws(36, 'data'); v.setUint32(40, n * 4, true);
  for (let i = 0; i < n; i++) { v.setInt16(44 + i * 4, Math.max(-1, Math.min(1, L[i])) * 32767, true); v.setInt16(46 + i * 4, Math.max(-1, Math.min(1, R[i])) * 32767, true); }
  let s = ''; const u = new Uint8Array(b); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
  return btoa(s);
}
import * as B from '../src/audiobufs.js';
// dump one synthesised buffer: kind = 'crowdBuffer' etc., opts object
window.dumpBuf = async (kind, opts) => { const oac = new OfflineAudioContext(2, 44100, 44100); const buf = B[kind](oac, opts); return enc(buf.getChannelData(0), buf.getChannelData(1), 44100); };
window.ready = true;
