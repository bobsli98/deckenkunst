# contact sheet: python3 tools/sheet.py out.png [--cols N] files...  (labels each tile with its file name)
import sys, os
from PIL import Image, ImageDraw
args = sys.argv[1:]; out = args.pop(0); cols = 2
if args and args[0] == '--cols': cols = int(args[1]); args = args[2:]
ims = [Image.open(f).convert('RGB') for f in args]
w, h = ims[0].size; rows = (len(ims) + cols - 1) // cols
sheet = Image.new('RGB', (w * cols, h * rows))
d = ImageDraw.Draw(sheet)
for i, (f, im) in enumerate(zip(args, ims)):
    x, y = (i % cols) * w, (i // cols) * h
    sheet.paste(im, (x, y)); d.text((x + 6, y + 4), os.path.basename(f), fill=(255, 255, 0))
sheet.save(out)
