# Levels and spectrograms of the rendered soundscapes: python3 tools/audiostat.py shots/audio_*.wav
import sys, numpy as np
from scipy.io import wavfile
from scipy.signal import spectrogram, butter, sosfilt
import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
files = sys.argv[1:]
fig, axs = plt.subplots(len(files), 1, figsize=(14, 2.3 * len(files)))
for ax, f in zip(np.atleast_1d(axs), files):
    sr, x = wavfile.read(f); x = x.astype(np.float32) / 32768; m = x.mean(1)
    # rough loudness: K-weighting approximated by a 100 Hz highpass + shelf-less RMS
    hp = sosfilt(butter(2, 100, 'hp', fs=sr, output='sos'), m)
    rms = 20 * np.log10(np.sqrt(np.mean(hp ** 2)) + 1e-9)
    sec = np.array([np.sqrt(np.mean(hp[i:i + sr] ** 2)) for i in range(0, len(hp) - sr, sr)])
    sdb = 20 * np.log10(sec + 1e-9)
    peak = 20 * np.log10(np.abs(x).max() + 1e-9)
    bands = {}
    for name, lo, hi in [('sub<80', 20, 80), ('low80-300', 80, 300), ('mid300-2k', 300, 2000), ('hi2k-6k', 2000, 6000), ('air>6k', 6000, sr / 2 - 100)]:
        sos = butter(4, [lo, hi], 'bp', fs=sr, output='sos'); bands[name] = 20 * np.log10(np.sqrt(np.mean(sosfilt(sos, m) ** 2)) + 1e-9)
    corr = np.corrcoef(x[:, 0], x[:, 1])[0, 1]
    print(f"{f.split('/')[-1]:20s} rms {rms:6.1f} dB  peak {peak:6.1f}  per-sec min/med/max {sdb.min():6.1f} {np.median(sdb):6.1f} {sdb.max():6.1f}  LR-corr {corr:.2f}  " + ' '.join(f'{k} {v:.0f}' for k, v in bands.items()))
    fr, t, S = spectrogram(m, sr, nperseg=1024, noverlap=512)
    ax.pcolormesh(t, fr, 10 * np.log10(S + 1e-12), vmin=-120, vmax=-50, shading='auto', cmap='magma'); ax.set_yscale('symlog', linthresh=500); ax.set_ylim(40, sr / 2)
    ax.set_title(f.split('/')[-1], fontsize=9, loc='left'); ax.plot(np.arange(len(sdb)) + 0.5, 1000 * 10 ** ((sdb + 60) / 20), 'c-', lw=1)
plt.tight_layout(); plt.savefig('shots/audio_spec.png', dpi=70)
