"""Compose the 5 renders into a reference-style contact sheet."""
import os
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
R = os.path.join(HERE, "renders")
FONT = "/System/Library/Fonts/Supplemental/Arial.ttf"

ROW_H = 540
GAP = 26
BG = (214, 216, 219)
FG = (40, 42, 46)


def load(name, h=ROW_H):
    im = Image.open(os.path.join(R, name)).convert("RGB")
    w = int(round(im.width * h / im.height))
    return im.resize((w, h), Image.LANCZOS)


row1 = [("front.png", "FRONT"), ("side.png", "SIDE (LEFT)"), ("rear.png", "REAR")]
row2 = [("top.png", "TOP"), ("hero.png", "3/4 PERSPECTIVE")]

imgs1 = [(load(f), lab) for f, lab in row1]
imgs2 = [(load(f), lab) for f, lab in row2]

w1 = sum(i.width for i, _ in imgs1) + GAP * (len(imgs1) - 1)
w2 = sum(i.width for i, _ in imgs2) + GAP * (len(imgs2) - 1)
W = max(w1, w2) + 2 * GAP
LAB_H = 44
H = GAP + ROW_H + LAB_H + GAP + ROW_H + LAB_H + GAP

canvas = Image.new("RGB", (W, H), BG)
d = ImageDraw.Draw(canvas)
font = ImageFont.truetype(FONT, 22)

for row_imgs, y in ((imgs1, GAP), (imgs2, GAP * 2 + ROW_H + LAB_H)):
    total = sum(i.width for i, _ in row_imgs) + GAP * (len(row_imgs) - 1)
    x = (W - total) // 2
    for im, lab in row_imgs:
        canvas.paste(im, (x, y))
        bb = d.textbbox((0, 0), lab, font=font)
        tw = bb[2] - bb[0]
        d.text((x + (im.width - tw) // 2, y + ROW_H + 12), lab, font=font, fill=FG)
        x += im.width + GAP

out = os.path.join(HERE, "fiat125p_arkusz.png")
canvas.save(out)
print("SHEET_OK", out, canvas.size)
