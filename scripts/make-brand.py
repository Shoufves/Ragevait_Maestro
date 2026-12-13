"""Export the shared mark for native shells. Requires Pillow and resvg-py."""
from io import BytesIO
from pathlib import Path

from PIL import Image, ImageDraw
from resvg_py import svg_to_bytes

root = Path(__file__).resolve().parents[1]
res = root / 'android/app/src/main/res'
out = root / 'branding'
out.mkdir(exist_ok=True)
paper = '#fafbf8'
mark = Image.open(BytesIO(svg_to_bytes(svg_path=str(root / 'public/maestro.svg'), width=1536, height=1536))).convert('RGBA')


def tile(size, ratio, background=paper):
    icon = Image.new('RGBA', size, background)
    side = round(min(size) * ratio)
    icon.alpha_composite(mark.resize((side, side), Image.Resampling.LANCZOS),
                         ((size[0] - side) // 2, (size[1] - side) // 2))
    return icon if background is None else icon.convert('RGB')


tile((256, 256), 1, None).save(out / 'maestro.ico', sizes=[(n,n) for n in (16,24,32,48,64,128,256)])
tile((1024, 1024), .81).save(out / 'app.png')
tile((2732, 2732), .16).save(out / 'splash.png', optimize=True)
for name in res.glob('drawable*/splash.png'):
    with Image.open(name) as current:
        size = current.size
    tile(size, .28).save(name, optimize=True)
for name in res.glob('mipmap-*/ic_launcher*.png'):
    with Image.open(name) as current:
        size = current.size
    if 'foreground' in name.stem:
        icon = tile(size, .55, None)
    else:
        icon = tile(size, .81)
        if 'round' in name.stem:
            mask = Image.new('L', size)
            ImageDraw.Draw(mask).ellipse((0, 0, size[0]-1, size[1]-1), 255)
            icon.putalpha(mask)
    icon.save(name)
