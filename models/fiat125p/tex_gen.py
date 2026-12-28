"""Generate PBR-ish textures for the Fiat 125p Kombi model (Nocna Poczta)."""
import os, math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "tex")
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(125)
random.seed(125)

FONT_BOLD = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"
FONT_SERIF = "/System/Library/Fonts/Supplemental/Times New Roman Bold.ttf"


def pnoise(shape, g, rng, smooth=True):
    """Periodic (tileable) value noise via a random grid g=(gh,gw)."""
    h, w = shape
    gh, gw = g
    grid = rng.random((gh, gw))
    ys = np.linspace(0, gh, h, endpoint=False)
    xs = np.linspace(0, gw, w, endpoint=False)
    y0 = ys.astype(int); x0 = xs.astype(int)
    fy = (ys - y0)[:, None]; fx = (xs - x0)[None, :]
    if smooth:
        fy = fy * fy * (3 - 2 * fy); fx = fx * fx * (3 - 2 * fx)
    y1 = (y0 + 1) % gh; x1 = (x0 + 1) % gw
    v = (grid[y0][:, x0] * (1 - fx) + grid[y0][:, x1] * fx) * (1 - fy) + \
        (grid[y1][:, x0] * (1 - fx) + grid[y1][:, x1] * fx) * fy
    return v


def fbm(shape, base, octaves=4, rng=rng):
    tot = np.zeros(shape); amp = 1.0; norm = 0.0; g = base
    for _ in range(octaves):
        tot += amp * pnoise(shape, g, rng)
        norm += amp; amp *= 0.5; g = (g[0] * 2, g[1] * 2)
    return tot / norm


# ---------------------------------------------------------------- paint
def make_paint():
    S = 1024
    base = np.array([142.0, 26.0, 18.0])
    n1 = fbm((S, S), (4, 4), 4) - 0.5
    n2 = fbm((S, S), (18, 18), 3) - 0.5
    img = np.zeros((S, S, 3))
    shade = 1.0 + 0.20 * n1 + 0.10 * n2
    img[:] = base[None, None, :] * shade[:, :, None]
    # sun-faded patches (pinkish, desaturated)
    fade = np.clip((fbm((S, S), (6, 6), 4) - 0.62) * 3.0, 0, 1)
    faded = np.array([170.0, 70.0, 52.0])
    img = img * (1 - fade[:, :, None] * 0.40) + faded[None, None, :] * (fade[:, :, None] * 0.40)
    # dark grime blotches
    grime = np.clip((fbm((S, S), (10, 10), 4) - 0.62) * 4.0, 0, 1)
    img = img * (1 - grime[:, :, None] * 0.30)
    img = np.clip(img, 0, 255).astype(np.uint8)
    im = Image.fromarray(img, "RGB").convert("RGBA")
    d = ImageDraw.Draw(im, "RGBA")
    # scratches
    for _ in range(60):
        x = random.randint(0, S); y = random.randint(0, S)
        L = random.randint(12, 60); a = random.uniform(-0.5, 0.5)
        dx, dy = math.cos(a) * L, math.sin(a) * L
        c = (195, 120, 100, random.randint(14, 34))
        for ox in (-S, 0, S):
            for oy in (-S, 0, S):
                d.line([(x + ox, y + oy), (x + ox + dx, y + oy + dy)], fill=c, width=random.choice([1, 1, 2]))
    # paint chips (bare metal / primer)
    for _ in range(90):
        x = random.randint(0, S); y = random.randint(0, S)
        r = random.randint(1, 4)
        col = random.choice([(96, 86, 80, 190), (120, 108, 96, 170), (70, 60, 55, 200)])
        d.ellipse([x - r, y - r, x + r, y + r], fill=col)
    # dirt drips (vertical)
    for _ in range(60):
        x = random.randint(0, S); y = random.randint(0, S)
        L = random.randint(40, 200)
        c = (55, 28, 20, random.randint(18, 46))
        d.line([(x, y), (x + random.randint(-3, 3), y + L)], fill=c, width=random.randint(1, 4))
    im = im.filter(ImageFilter.GaussianBlur(0.4)).convert("RGB")
    im.save(os.path.join(OUT, "paint_red.png"))


# ---------------------------------------------------------------- cardboard
def make_cardboard():
    S = 512
    base = np.array([172.0, 136.0, 96.0])
    n1 = fbm((S, S), (5, 5), 4) - 0.5
    img = base[None, None, :] * (1.0 + 0.28 * n1[:, :, None])
    # corrugation lines (vertical ridges, tileable period 8)
    xs = np.arange(S)
    ridge = 0.95 + 0.05 * np.sin(xs * 2 * math.pi / 8.0)
    img *= ridge[None, :, None]
    # stains
    st = np.clip((fbm((S, S), (7, 7), 3) - 0.6) * 3.0, 0, 1)
    img = img * (1 - 0.3 * st[:, :, None])
    # darker fiber specks
    spec = (rng.random((S, S)) > 0.985).astype(float)
    img *= (1 - 0.35 * spec[:, :, None])
    im = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8), "RGB")
    im.save(os.path.join(OUT, "cardboard.png"))


# ---------------------------------------------------------------- plate
def make_plate():
    W, H = 512, 128
    im = Image.new("RGB", (W, H), (236, 233, 222))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle([5, 5, W - 6, H - 6], radius=10, outline=(25, 25, 25), width=4)
    f = ImageFont.truetype(FONT_BOLD, 62)
    txt = "NOCNA POCZTA"
    bb = d.textbbox((0, 0), txt, font=f)
    tw = bb[2] - bb[0]; th = bb[3] - bb[1]
    d.text(((W - tw) / 2 - bb[0], (H - th) / 2 - bb[1]), txt, font=f, fill=(18, 18, 18))
    # subtle dirt
    a = np.array(im).astype(float)
    n = pnoise((H, W), (6, 12), rng) - 0.5
    a *= (1 + 0.10 * n[:, :, None])
    Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), "RGB").save(os.path.join(OUT, "plate.png"))


# ---------------------------------------------------------------- Poczta door decal
def make_decal():
    S = 512
    im = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    gold = (205, 165, 62, 255)
    dark = (150, 112, 30, 255)
    # text POCZTA
    f = ImageFont.truetype(FONT_BOLD, 96)
    txt = "POCZTA"
    bb = d.textbbox((0, 0), txt, font=f)
    tw = bb[2] - bb[0]
    d.text(((S - tw) / 2 - bb[0], 24 - bb[1]), txt, font=f, fill=gold, stroke_width=3, stroke_fill=dark)
    # eagle
    cx, cy, s = S / 2, 300, 150
    # wings
    for side in (-1, 1):
        for i in range(7):
            ang = math.radians(18 + i * 10.0)
            L = s * (1.08 - 0.07 * i)
            sx = cx + side * s * 0.10; sy = cy + s * 0.06
            dx, dy = side * math.cos(ang), -math.sin(ang)
            px, py = -dy, dx
            w0 = s * 0.085; w1 = s * 0.03
            tx, ty = sx + dx * L, sy + dy * L
            poly = [(sx + px * w0, sy + py * w0), (tx + px * w1, ty + py * w1),
                    (tx - px * w1, ty - py * w1), (sx - px * w0, sy - py * w0)]
            d.polygon(poly, fill=gold, outline=dark)
    # tail fan
    for i in range(5):
        ang = math.radians(-90 + (i - 2) * 17)
        L = s * 0.62
        sx, sy = cx, cy + s * 0.34
        dx, dy = math.cos(ang), -math.sin(ang)
        px, py = -dy, dx
        tx, ty = sx + dx * L * 0.55, sy + dy * L
        w0 = s * 0.06; w1 = s * 0.028
        poly = [(sx + px * w0, sy + py * w0), (tx + px * w1, ty + py * w1),
                (tx - px * w1, ty - py * w1), (sx - px * w0, sy - py * w0)]
        d.polygon(poly, fill=gold, outline=dark)
    # body
    d.ellipse([cx - s * 0.20, cy - s * 0.30, cx + s * 0.20, cy + s * 0.52], fill=gold, outline=dark, width=3)
    # head
    d.ellipse([cx - s * 0.15, cy - s * 0.58, cx + s * 0.13, cy - s * 0.30], fill=gold, outline=dark, width=3)
    # beak
    d.polygon([(cx - s * 0.13, cy - s * 0.47), (cx - s * 0.30, cy - s * 0.42), (cx - s * 0.13, cy - s * 0.37)],
              fill=dark)
    # crown
    for k in (-1, 0, 1):
        d.polygon([(cx + k * s * 0.055 - s * 0.03, cy - s * 0.56),
                   (cx + k * s * 0.075, cy - s * 0.72),
                   (cx + k * s * 0.055 + s * 0.03, cy - s * 0.56)], fill=gold, outline=dark)
    im.save(os.path.join(OUT, "poczta_decal.png"))


# ---------------------------------------------------------------- parcel label
def make_label():
    W = H = 128
    im = Image.new("RGB", (W, H), (238, 236, 228))
    d = ImageDraw.Draw(im)
    d.rectangle([3, 3, W - 4, H - 4], outline=(120, 120, 120), width=2)
    f = ImageFont.truetype(FONT_BOLD, 20)
    d.text((10, 10), "POCZTA", font=f, fill=(40, 40, 40))
    d.line([(10, 44), (W - 10, 44)], fill=(90, 90, 90), width=2)
    for i in range(3):
        d.line([(10, 58 + i * 16), (W - 30 - i * 14, 58 + i * 16)], fill=(130, 130, 130), width=2)
    # barcode-ish
    x = 10
    while x < W - 12:
        w = random.choice([2, 2, 3, 4])
        if random.random() < 0.6:
            d.rectangle([x, 100, x + w, 118], fill=(30, 30, 30))
        x += w + 2
    im.save(os.path.join(OUT, "label.png"))


if __name__ == "__main__":
    make_paint(); make_cardboard(); make_plate(); make_decal(); make_label()
    print("TEX_OK", os.listdir(OUT))
