#!/usr/bin/env python3
"""在截圖上畫紫色框＋編號（PRD 左圖用）。需要 Pillow（pip install pillow）。
用法：python3 annotate.py IN.png OUT.png "x0,y0,x1,y1;x0,y0,x1,y1;..."
  - 座標是圖片像素（左上為原點）；第 1 組標 1、第 2 組標 2，依此類推（對應說明裡的 ①②③）。
  - 樣式固定：框線 (200,30,245) 3px、編號圓 r=12、白色粗體數字。整份 PRD 用同一個樣式。
"""
import sys
from PIL import Image, ImageDraw, ImageFont

C = (200, 30, 245)
FONTS = [
    ('/System/Library/Fonts/Helvetica.ttc', 1),            # macOS
    ('C:/Windows/Fonts/arialbd.ttf', 0),                   # Windows
    ('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 0),  # Linux
]


def font():
    for path, idx in FONTS:
        try:
            return ImageFont.truetype(path, 15, index=idx)
        except Exception:
            pass
    return ImageFont.load_default()


def main():
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    src, dst, spec = sys.argv[1], sys.argv[2], sys.argv[3]
    im = Image.open(src).convert('RGB')
    W, H = im.size
    d = ImageDraw.Draw(im)
    f = font()
    boxes = [tuple(int(float(v)) for v in b.split(',')) for b in spec.split(';') if b.strip()]
    for i, (x0, y0, x1, y1) in enumerate(boxes, 1):
        x0, y0 = max(1, x0), max(1, y0)
        x1, y1 = min(W - 2, x1), min(H - 2, y1)
        d.rectangle([x0, y0, x1, y1], outline=C, width=3)
        cx = min(max(x0, 13), W - 13)
        cy = min(max(y0, 13), H - 13)
        d.ellipse([cx - 12, cy - 12, cx + 12, cy + 12], fill=C, outline=(255, 255, 255), width=1)
        t = str(i)
        bb = d.textbbox((0, 0), t, font=f)
        d.text((cx - (bb[2] - bb[0]) / 2 - bb[0], cy - (bb[3] - bb[1]) / 2 - bb[1]), t, fill=(255, 255, 255), font=f)
    im.save(dst)
    print('saved', dst, im.size, len(boxes), 'boxes')


main()
