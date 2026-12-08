#!/usr/bin/env python3
"""Cuts the clips rendered by tools/video.mjs into a short trailer: title card, the nine places with their
location titles (as in the app), crossfades, and the offline-rendered soundscapes (tools/audio.mjs).
usage: python3 tools/video_compose.py out.mp4"""
import json, os, subprocess, sys
from PIL import Image, ImageDraw, ImageFilter, ImageFont

FPS, W, H, XF = 24, 1280, 720, 0.8
ROOT = 'shots/video'
JP = '/usr/share/fonts/opentype/ipafont-gothic/ipagp.ttf'
SERIF = '/usr/share/fonts/truetype/freefont/FreeSerif.ttf'
SERIF_I = '/usr/share/fonts/truetype/freefont/FreeSerifItalic.ttf'
CLIPS = [  # dir, audio, title (as in the app)
    ('1_fuji', 'fuji', ('逆さ富士', 'Fuji im Spiegel', 'Morgendämmerung am Kawaguchi-See', '暁')),
    ('1b_harbor', 'harbor', ('鴎浜漁港', 'Der Fischerhafen', 'Morgens, wenn die Boote zurück sind', '港')),
    ('2_torii', 'torii', ('千本鳥居', 'Tausend Tore', 'Morgen am Berg der Füchse', '朝')),
    ('3_sakura', 'sakura', ('花筏', 'Blütenflöße', 'Frühlingsmorgen am Kirschblütenkanal', '春')),
    ('3b_ajisai', 'ajisai', ('雨音寺', 'Hortensienweg', 'Ein Regentag im Juni', '雨')),
    ('4_bamboo', 'bamboo', ('竹林の小径', 'Der Bambushain', 'Mittag, wenn der Wind durch die Halme geht', '昼')),
    ('5_garden', 'garden', ('庭園', 'Der Tempelgarten', 'Herbstnachmittag am Koi-Teich', '秋')),
    ('6_train', 'train', ('各駅停車', 'Der Lokalzug', 'Abendfahrt ans Meer', '夕')),
    ('6b_matsuri', 'matsuri', ('灯川夏祭り', 'Sommerfest am Fluss', 'Ein Abend im August', '祭')),
    ('7_alley', 'alley', ('思い出横丁', 'Die Gasse der Erinnerungen', 'Abends, wenn die Laternen angehen', '宵')),
    ('8_neon', 'neon', ('夢見通り', 'Neon im Regen', 'Nachts in der Stadt', '夜')),
    ('9_onsen', 'onsen', ('雪見風呂', 'Bad im Schnee', 'Winternacht im Bergonsen', '冬')),
]
f = lambda p, s: ImageFont.truetype(p, s)
smooth = lambda a, b, x: 0.0 if x <= a else 1.0 if x >= b else (lambda u: u * u * (3 - 2 * u))((x - a) / (b - a))


def spaced(d, xy, text, font, fill, spacing):
    x, y = xy
    for ch in text:
        d.text((x, y), ch, font=font, fill=fill)
        x += d.textlength(ch, font=font) + spacing
    return x


def title_layer(jp, de, sub, hanko, a, line):
    """RGBA overlay with the location title at opacity a (0..1); line = 0..1 drawn length of the rule."""
    L = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    if a <= 0: return L
    x0, yb = int(W * 0.06), int(H * 0.91)
    # soft dark backdrop like the app's radial gradient
    sh = Image.new('L', (W, H), 0); ImageDraw.Draw(sh).ellipse((x0 - 90, yb - 170, x0 + 520, yb + 40), fill=int(110 * a)); sh = sh.filter(ImageFilter.GaussianBlur(60))
    L.paste(Image.new('RGBA', (W, H), (0, 0, 0, 255)), (0, 0), sh)
    d = ImageDraw.Draw(L)
    fj, fd, fs = f(JP, 50), f(SERIF, 20), f(SERIF_I, 15)
    col = lambda k=1.0: (244, 239, 230, int(255 * a * k))
    xe = spaced(d, (x0, yb - 150), jp, fj, col(), 12)
    d.line((x0, yb - 82, x0 + int(160 * line), yb - 82), fill=(255, 240, 225, int(180 * a)), width=1)
    spaced(d, (x0, yb - 70), de.upper(), fd, col(0.92), 6)
    d.text((x0, yb - 38), sub, font=fs, fill=col(0.78))
    # hanko seal
    hx, hy, hs = int(xe) + 26, yb - 146, 38
    d.rounded_rectangle((hx, hy, hx + hs, hy + hs), radius=3, outline=(200, 40, 30, int(230 * a)), width=3)
    fh = f(JP, 22); tw = d.textlength(hanko, font=fh); d.text((hx + (hs - tw) / 2, hy + 6), hanko, font=fh, fill=(210, 45, 35, int(240 * a)))
    return L


def intro_frames(dirname, dur=3.2):
    os.makedirs(dirname, exist_ok=True)
    n = int(dur * FPS)
    for i in range(n):
        t = i / FPS; a = smooth(0.2, 1.2, t) * (1 - smooth(dur - 0.9, dur - 0.1, t))
        im = Image.new('RGB', (W, H), (0, 0, 0))
        g = Image.new('L', (W, H), 0); ImageDraw.Draw(g).ellipse((W / 2 - 420, H * 0.6 - 300, W / 2 + 420, H * 0.6 + 300), fill=int(140 * a)); g = g.filter(ImageFilter.GaussianBlur(120))
        im.paste((60, 20, 24), (0, 0), g)
        d = ImageDraw.Draw(im, 'RGBA')
        c = lambda k: (243, 233, 220, int(255 * a * k))
        fk = f(JP, 190); tw = d.textlength('旅', font=fk); d.text(((W - tw) / 2, H * 0.17), '旅', font=fk, fill=c(1))
        ft = f(SERIF, 30); s = 'T A B I'; tw = d.textlength(s, font=ft); d.text(((W - tw) / 2, H * 0.6), s, font=ft, fill=c(0.85))
        fu = f(SERIF_I, 19); s = 'eine Reise durch Japan'; tw = d.textlength(s, font=fu); d.text(((W - tw) / 2, H * 0.6 + 46), s, font=fu, fill=c(0.6))
        im.save(f'{dirname}/o{i:05d}.jpg', quality=92)
    return n / FPS


def clip_frames(name, title):
    src = f'{ROOT}/{name}'
    files = sorted(x for x in os.listdir(src) if x.startswith('f'))
    n = len(files); dur = n / FPS
    for i, fn in enumerate(files):
        t = i / FPS
        a = smooth(0.7, 1.6, t) * (1 - smooth(dur - 1.5, dur - 0.7, t))
        im = Image.open(f'{src}/{fn}').convert('RGBA')
        if im.size != (W, H): im = im.resize((W, H), Image.LANCZOS)
        im = Image.alpha_composite(im, title_layer(*title, a, smooth(1.0, 2.6, t)))
        im.convert('RGB').save(f'{src}/o{i:05d}.jpg', quality=92)
    return dur


def main(out):
    durs, ins = [], []
    durs.append(intro_frames(f'{ROOT}/0_intro')); ins.append(f'{ROOT}/0_intro')
    auds = [None]
    for name, aud, title in CLIPS:
        if not os.path.isdir(f'{ROOT}/{name}'): print('skip', name); continue
        durs.append(clip_frames(name, title)); ins.append(f'{ROOT}/{name}'); auds.append(f'shots/audio_{aud}.wav')
    args = ['ffmpeg', '-y', '-loglevel', 'error']
    for d in ins: args += ['-framerate', str(FPS), '-i', f'{d}/o%05d.jpg']
    for a in auds[1:]: args += ['-i', a]
    nv = len(ins); fc = []
    # video: crossfade chain
    prev, off = '[0:v]', 0.0
    for k in range(1, nv):
        off += durs[k - 1] - XF
        lab = f'[v{k}]'; fc.append(f'{prev}[{k}:v]xfade=transition=fade:duration={XF}:offset={off:.3f}{lab}'); prev = lab
    total = sum(durs) - XF * (nv - 1)
    fc.append(f'{prev}fade=t=out:st={total - 1.0:.3f}:d=1.0,format=yuv420p[vout]')
    # audio: silence under the title card, then each soundscape trimmed to its clip, crossfaded the same way
    fc.append(f'anullsrc=r=44100:cl=stereo,atrim=0:{durs[0]:.3f}[a0]')
    for k in range(1, nv):
        fc.append(f'[{nv + k - 1}:a]aformat=sample_rates=44100:channel_layouts=stereo,atrim=0:{durs[k]:.3f},asetpts=PTS-STARTPTS[a{k}]')
    prev = '[a0]'
    for k in range(1, nv):
        lab = f'[ax{k}]'; fc.append(f'{prev}[a{k}]acrossfade=d={XF}:c1=tri:c2=tri{lab}'); prev = lab
    fc.append(f'{prev}afade=t=out:st={total - 1.2:.3f}:d=1.2[aout]')
    args += ['-filter_complex', ';'.join(fc), '-map', '[vout]', '-map', '[aout]', '-c:v', 'libx264', '-preset', 'slow', '-crf', '19',
             '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', out]
    subprocess.run(args, check=True)
    print('wrote', out, f'{total:.1f}s')


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'shots/tabi_sneak_peek.mp4')
