// A quiet system readout in the bottom right corner.
// The browser itself only knows frame rate, resolution and which GPU it renders on. CPU/GPU load and
// temperatures come from the small helper in monitor/ (tabi-monitor), which serves them on localhost.
// Without the helper the readout simply shows the browser part.

const PORT = 47811;
const URL_STATS = `http://localhost:${PORT}/`;

function gpuName(renderer) {
  try {
    const gl = renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info');
    const s = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    return short(s);
  } catch (e) { return ''; }
}
// "ANGLE (NVIDIA, NVIDIA GeForce GT 1030 (0x00001D01) Direct3D11 vs_5_0 ps_5_0, D3D11)" -> "GeForce GT 1030"
function short(s) {
  if (!s) return '';
  const m = s.match(/(GeForce|Quadro|RTX|GTX|Radeon|Arc|Iris|UHD|HD Graphics|Intel|Apple M\d|Mali|Adreno|SwiftShader|llvmpipe)[^,()]*/i);
  return (m ? m[0] : s).replace(/\s+/g, ' ').replace(/^NVIDIA\s+/i, '').trim().slice(0, 28);
}

const n0 = (v) => (v == null || !isFinite(v) ? null : Math.round(v));
const gb = (mb) => (mb / 1024).toFixed(mb >= 10240 ? 0 : 1);
function temp(v) {
  const t = n0(v); if (t == null) return '';
  const cls = t >= 88 ? 'hot' : t >= 78 ? 'warm' : '';
  return ` <span class="${cls}">${t}&thinsp;°C</span>`;
}

export class Hud {
  constructor(renderer, info, { on = true } = {}) {
    this.info = info; this.gpu = gpuName(renderer);
    this.el = document.createElement('div'); this.el.id = 'hud'; document.body.appendChild(this.el);
    this.on = on; this.sys = null; this.sysAt = 0; this.nextPoll = 0; this.misses = 0; this.lastDraw = 0;
    this.el.classList.toggle('on', on);
  }
  toggle() { this.on = !this.on; this.el.classList.toggle('on', this.on); return this.on; }
  async poll() {
    const ac = new AbortController(), to = setTimeout(() => ac.abort(), 1500);
    try {
      const r = await fetch(URL_STATS, { signal: ac.signal, cache: 'no-store' });
      this.sys = await r.json(); this.sysAt = performance.now(); this.misses = 0;
    } catch (e) { this.misses++; }
    clearTimeout(to);
  }
  tick(now) {
    if (!this.on) return;
    // poll every 2 s while the helper answers, back off to 15 s when it is not running
    if (now > this.nextPoll) { this.nextPoll = now + (this.misses > 2 ? 15000 : 2000); this.poll(); }
    if (now - this.lastDraw < 1000) return;
    this.lastDraw = now;
    const i = this.info(), s = now - this.sysAt < 8000 ? this.sys : null, L = [];
    if (s && s.cpu) {
      const c = s.cpu;
      L.push(`CPU ${n0(c.load) ?? '–'}&thinsp;%${temp(c.temp)}${s.ram ? `<span class="gap"></span>RAM ${gb(s.ram.used)}/${gb(s.ram.total)}&thinsp;GB` : ''}`);
    }
    const g = s && s.gpu;
    if (g) {
      L.push(`${short(g.name) || this.gpu || 'GPU'} ${n0(g.load) ?? '–'}&thinsp;%${temp(g.temp)}` +
        (g.memTotal ? `<span class="gap"></span>VRAM ${gb(g.memUsed)}/${gb(g.memTotal)}&thinsp;GB` : '') +
        (g.power ? `<span class="gap"></span>${n0(g.power)}&thinsp;W` : '') +
        (g.fan != null ? `<span class="gap"></span>Lüfter ${n0(g.fan)}&thinsp;%` : ''));
    } else if (this.gpu) L.push(this.gpu);
    L.push(`${Math.round(i.fps)} fps<span class="gap"></span>${i.w}×${i.h}<span class="gap"></span>${i.q}`);
    this.el.innerHTML = L.join('<br>');
  }
}
