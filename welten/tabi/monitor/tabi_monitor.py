#!/usr/bin/env python3
"""Tabi system monitor for Linux (and macOS without GPU values).

Serves CPU/GPU load, temperatures and memory as JSON on http://localhost:47811/ so that the
Tabi page can show them in its corner. Reads only. Uses psutil if installed, otherwise /proc and /sys.
Start: python3 tabi_monitor.py   Stop: Ctrl+C
"""
import json, os, shutil, subprocess, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PORT = 47811
try:
    import psutil  # optional
except ImportError:
    psutil = None

SMI = shutil.which('nvidia-smi')
data = {}


def num(s):
    try:
        return float(s.strip())
    except (ValueError, AttributeError):
        return None


def gpu():
    if not SMI:
        return None
    try:
        out = subprocess.run([SMI, '--query-gpu=name,utilization.gpu,temperature.gpu,memory.used,memory.total,power.draw,fan.speed',
                              '--format=csv,noheader,nounits'], capture_output=True, text=True, timeout=3).stdout.splitlines()
    except Exception:
        return None
    if not out:
        return None
    f = out[0].split(',')
    return {'name': f[0].strip(), 'load': num(f[1]), 'temp': num(f[2]), 'memUsed': num(f[3]), 'memTotal': num(f[4]), 'power': num(f[5]), 'fan': num(f[6])}


_prev = None


def cpu_load():
    global _prev
    if psutil:
        return psutil.cpu_percent(interval=None)
    try:
        with open('/proc/stat') as fh:
            v = [int(x) for x in fh.readline().split()[1:]]
    except OSError:
        return None
    idle, total = v[3] + v[4], sum(v)
    load = None
    if _prev:
        dt, di = total - _prev[1], idle - _prev[0]
        load = 100.0 * (1 - di / dt) if dt > 0 else None
    _prev = (idle, total)
    return load


def cpu_temp():
    if psutil and hasattr(psutil, 'sensors_temperatures'):
        t = psutil.sensors_temperatures() or {}
        for key in ('k10temp', 'coretemp', 'zenpower', 'cpu_thermal', 'acpitz'):
            for e in t.get(key, []):
                if key in ('k10temp', 'zenpower') and e.label not in ('Tctl', 'Tdie', ''):
                    continue
                if key == 'coretemp' and not e.label.startswith('Package'):
                    continue
                return e.current
    base = '/sys/class/hwmon'
    if os.path.isdir(base):
        for h in sorted(os.listdir(base)):
            try:
                name = open(f'{base}/{h}/name').read().strip()
            except OSError:
                continue
            if name in ('k10temp', 'coretemp', 'zenpower', 'cpu_thermal'):
                try:
                    return int(open(f'{base}/{h}/temp1_input').read()) / 1000
                except OSError:
                    pass
    return None


def ram():
    if psutil:
        m = psutil.virtual_memory()
        return {'used': round((m.total - m.available) / 2**20), 'total': round(m.total / 2**20)}
    try:
        info = {l.split(':')[0]: int(l.split()[1]) for l in open('/proc/meminfo')}
        return {'used': round((info['MemTotal'] - info['MemAvailable']) / 1024), 'total': round(info['MemTotal'] / 1024)}
    except (OSError, KeyError):
        return None


def sampler():
    global data
    while True:
        data = {'cpu': {'load': cpu_load(), 'temp': cpu_temp()}, 'ram': ram(), 'gpu': gpu(), 't': int(time.time() * 1000)}
        time.sleep(2)


class H(BaseHTTPRequestHandler):
    def _head(self, code):
        self.send_response(code)
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Private-Network', 'true')
        self.send_header('Cache-Control', 'no-store')

    def do_OPTIONS(self):
        self._head(204); self.send_header('Access-Control-Allow-Methods', 'GET'); self.end_headers()

    def do_GET(self):
        b = json.dumps(data).encode()
        self._head(200); self.send_header('Content-Type', 'application/json'); self.send_header('Content-Length', str(len(b))); self.end_headers()
        self.wfile.write(b)

    def log_message(self, *a):
        pass


if __name__ == '__main__':
    cpu_load()
    threading.Thread(target=sampler, daemon=True).start()
    print(f'Tabi-Monitor läuft auf http://localhost:{PORT}/  (Strg+C beendet)')
    if not SMI:
        print('nvidia-smi nicht gefunden – GPU-Werte fehlen.')
    try:
        ThreadingHTTPServer(('localhost', PORT), H).serve_forever()
    except KeyboardInterrupt:
        pass
