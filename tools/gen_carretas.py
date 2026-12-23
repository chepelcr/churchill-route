#!/usr/bin/env python3
"""LA LÁMINA DE LAS CARRETAS TÍPICAS del carrusel de la feria: `public/sprites/carretas.webp`.

    python3 -I tools/gen_carretas.py <carpeta con las cinco imágenes de referencia>

Cuatro carretas, una fila cada una de 2048 x 512: la rueda (512 x 512), el costado (1024 x 400, los paneles de abajo y la
baranda volada), la franja del timón (1024 x 112) y la compuerta (512 x 432). Qué rectángulo es cada cosa lo dice
`materials.json → carousels.rides.cart.sheet`; lo pinta `c2d/holidaySeats.js → carreta`.

Las ruedas de las láminas se sacan por su SIMETRÍA: el mismo gajo repetido se promedia, y con eso el dibujo gana la
resolución que la imagen no trae. La de la foto se vuelve a dibujar por anillos (a 474 px no se dejaba sacar).
"""
import sys
from math import cos, pi, sin
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

SRC = Path(sys.argv[1])
OUT = Path(__file__).resolve().parent.parent / "public" / "sprites" / "carretas.webp"
PHOTO, WIDE, FLOWER, BLUE, RED = ("b8574549-image.jpg", "82858904-image.jpg", "387175b0-image.png", "5eb6383c-image.jpg", "c27380ac-image.jpg")
load = lambda f: Image.open(SRC / f).convert("RGB")


def sample(I, x, y):
    x, y = np.clip(x, 0, I.shape[1] - 1.001), np.clip(y, 0, I.shape[0] - 1.001)
    i, j = x.astype(int), y.astype(int)
    u, v = (x - i)[..., None], (y - j)[..., None]
    return (I[j, i] * (1 - u) + I[j, i + 1] * u) * (1 - v) + (I[j + 1, i] * (1 - u) + I[j + 1, i + 1] * u) * v


def crisp(rgb, k=0.9):
    im = Image.fromarray(np.clip(rgb, 0, 255).astype("uint8"))
    from PIL import ImageFilter
    return im.filter(ImageFilter.UnsharpMask(2.2, int(150 * k), 2))


def wheel(img, cx, cy, r, folds, mirror, n=512):
    I = np.asarray(img).astype(float)
    g = ((np.arange(n) + 0.5) / n * 2 - 1) * r
    X, Y = np.meshgrid(g, g)

    def stack(cx, cy, step=1):
        out = []
        for k in range(folds):
            c, s = cos(2 * pi * k / folds), sin(2 * pi * k / folds)
            for m in ((1, -1) if mirror else (1,)):
                x, y = X[::step, ::step] * m, Y[::step, ::step]
                out.append(sample(I, cx + x * c - y * s, cy + x * s + y * c))
        return np.array(out)
    # el centro, al décimo de píxel: donde los gajos mejor se calzan entre sí
    for d in (1, 0.4, 0.15):
        cx, cy = min(((cx + a * d, cy + b * d) for a in range(-2, 3) for b in range(-2, 3)), key=lambda q: stack(*q, 6).std(0).mean())
    print("rueda", round(cx, 2), round(cy, 2), "dispersión", round(stack(cx, cy, 4).std(0).mean(), 1))
    return crisp(np.median(stack(cx, cy), 0))


def drawn_wheel(n=512, k=4):
    """La rueda de la foto: aro coral, dientes de colores, la guirnalda naranja, doce medallones y la flor del centro."""
    N = n * k
    im = Image.new("RGB", (N, N), "#e8563c")
    d = ImageDraw.Draw(im)
    P = lambda r, a: (N / 2 + r * N / 2 * cos(a), N / 2 + r * N / 2 * sin(a))
    disc = lambda r, ink, a=None, at=0: (lambda c: d.ellipse([c[0] - r * N / 2, c[1] - r * N / 2, c[0] + r * N / 2, c[1] + r * N / 2], fill=ink))(P(at, a or 0))
    petal = lambda r0, r1, a, w, ink: d.polygon([P(r0 + (r1 - r0) * t, a + s * w * sin(pi * t ** 0.8)) for s, ts in ((1, range(0, 11)), (-1, range(10, -1, -1))) for t in (q / 10 for q in ts)], fill=ink)
    C = {"w": "#fdf8ec", "o": "#ee7a22", "g": "#2f9b57", "b": "#1f62b8", "s": "#38b1dd", "p": "#e76a9c", "y": "#f7c22f", "r": "#d63a2c"}
    T = 2 * pi
    disc(0.905, C["w"])
    for i in range(48):
        a, e = i / 48 * T, T / 96
        d.polygon([P(0.95, a), P(0.76, a - e), P(0.76, a + e)], fill=C["sogb"[i % 4]])
        d.polygon([P(0.95, a), P(0.76, a), P(0.76, a + e)], fill=["#1f62b8", "#d63a2c", "#1d6f3d", "#143f86"][i % 4])
        d.polygon([P(0.69, a + e), P(0.79, a), P(0.79, a + 2 * e)], fill=C["w"])
        d.polygon([P(0.715, a + e), P(0.79, a + e * 0.35), P(0.79, a + e * 1.65)], fill=C["pysr"[i % 4]])
        disc(0.011, C["b"], a, 0.725)
    disc(0.69, C["w"]); disc(0.675, C["o"])
    for i in range(24):
        a = i / 24 * T
        petal(0.6, 0.672, a, 0.075, C["y"]); disc(0.014, C["r"], a + T / 48, 0.645)
    disc(0.6, C["w"])
    for i in range(24):
        a = (i + 0.5) / 24 * T
        for s in (-1, 1):
            petal(0.5, 0.59, a + s * 0.045, 0.03, C["g"])
        petal(0.51, 0.592, a, 0.028, C["pb"[i % 2]])
    for i in range(12):
        a = i / 12 * T
        disc(0.103, C["g" if i % 2 else "s"], a, 0.425); disc(0.087, C["w"], a, 0.425)
        x, y = P(0.425, a)
        for q in range(6):
            b = q / 6 * T + a
            c = (x + 0.05 * N / 2 * cos(b), y + 0.05 * N / 2 * sin(b)); z = 0.027 * N / 2
            d.ellipse([c[0] - z, c[1] - z, c[0] + z, c[1] + z], fill=C["opsb"[(i + q % 2 * 2) % 4]])
        disc(0.024, C["y"], a, 0.425)
        petal(0.21, 0.36, a + T / 24, 0.1, C["b" if i % 2 else "p"]); petal(0.23, 0.33, a + T / 24, 0.055, C["s" if i % 2 else "w"])
        petal(0.21, 0.315, a, 0.09, C["g"])
    disc(0.215, C["b"]); disc(0.2, C["w"])
    for i in range(16):
        petal(0.1, 0.198, i / 16 * T, 0.13, C["oy"[i % 2]])
    disc(0.125, C["r"]); disc(0.1, C["o"]); disc(0.05, C["g"])
    return im.resize((n, n), Image.LANCZOS)


def cut(img, box, bgs, scale, lo=26, hi=64):
    """Un motivo sin su fondo: sólo se va el fondo que TOCA el borde o es del todo suyo, no el naranja de adentro."""
    im = img.crop(box) if box else img
    im = im.resize((round(im.width * scale), round(im.height * scale)), Image.LANCZOS)
    a = np.asarray(im).astype(float)
    dist = np.min([np.sqrt(((a - np.array(b)) ** 2).sum(-1)) for b in bgs], 0)
    alpha = np.clip((dist - lo) / (hi - lo), 0, 1)
    # el borde se despega de su fondo para que no quede un halo
    bg = np.array(bgs)[np.argmin([((a - np.array(b)) ** 2).sum(-1) for b in bgs], 0)]
    rgb = np.where(alpha[..., None] > 0.02, (a - bg * (1 - alpha[..., None])) / np.maximum(alpha[..., None], 0.02), a)
    out = Image.fromarray(np.dstack([np.clip(rgb, 0, 255), alpha * 255]).astype("uint8"), "RGBA")
    return out.crop(out.getchannel("A").point(lambda v: 255 * (v > 90)).getbbox())


def tint(im, swap):
    """Otra carreta con el mismo dibujo: cada tinta cercana a una de `swap` pasa a la suya."""
    a = np.asarray(im.convert("RGBA")).astype(float); rgb = a[..., :3]
    keys = np.array([k for k, _ in swap], float); to = np.array([t for _, t in swap], float)
    w = 1 / (((rgb[..., None, :] - keys) ** 2).sum(-1) + 60) ** 2
    w /= w.sum(-1, keepdims=True)
    a[..., :3] = np.clip(rgb + (w[..., None] * (to - keys)).sum(-2), 0, 255)
    return Image.fromarray(a.astype("uint8"), "RGBA")


flip = lambda im: im.transpose(Image.FLIP_LEFT_RIGHT)


def fit(im, w, h):
    k = min(w / im.width, h / im.height)
    return im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)


def put(base, im, cx, cy, w, h):
    im = fit(im, w, h); base.alpha_composite(im, (round(cx - im.width / 2), round(cy - im.height / 2)))


def pair(im, gap=-6):
    out = Image.new("RGBA", (im.width * 2 + gap, im.height)); out.alpha_composite(flip(im), (0, 0)); out.alpha_composite(im, (im.width + gap, 0)); return out


def frame(d, box, ink, trim, dot):
    x0, y0, x1, y1 = box
    d.rounded_rectangle(box, 14, fill=ink, outline=trim, width=7)
    d.rounded_rectangle((x0 + 11, y0 + 11, x1 - 11, y1 - 11), 9, outline=dot, width=2)


def cart(K):
    """Las cuatro piezas de una carreta en su fila."""
    row = Image.new("RGBA", (2048, 512), K["box"])
    row.paste(K["wheel"].convert("RGBA"), (0, 0))
    side = Image.new("RGBA", (1024, 400), K["box"]); d = ImageDraw.Draw(side)
    # la baranda volada: dos paños a lo largo; abajo, tres paneles entre postes, como en la de la foto
    for i in range(2):
        frame(d, (6 + 512 * i, 5, 506 + 512 * i, 137), K["band"], K["trim"], K["dot"]); put(side, K["strip"], 256 + 512 * i, 71, 462, 104)
    for i in range(3):
        x0 = 6 + i * 341
        frame(d, (x0 + 22, 148, x0 + 308, 392), K["panels"][i % 2], K["trim"], K["dot"]); put(side, K["motifs"][i % len(K["motifs"])], x0 + 165, 270, 262, 214)
    for x in (13, 341, 682, 1010):
        d.rectangle((x - 12, 146, x + 12, 394), fill=K["post"], outline=K["trim"], width=3)
        for y in range(166, 390, 26):
            d.ellipse((x - 6, y - 6, x + 6, y + 6), fill=K["dots"][y // 26 % len(K["dots"])])
    row.alpha_composite(side, (512, 0))
    band = Image.new("RGBA", (1024, 112), K["box"]); d = ImageDraw.Draw(band)
    d.rectangle((0, 0, 1024, 8), fill=K["trim"]); d.rectangle((0, 104, 1024, 112), fill=K["trim"])
    for i in range(3):
        put(band, K["strip"], 170 + 341 * i, 56, 330, 84)
    row.alpha_composite(band, (512, 400))
    door = Image.new("RGBA", (512, 432), K["box"]); d = ImageDraw.Draw(door)
    frame(d, (8, 8, 504, 424), K["panels"][0], K["trim"], K["dot"])
    K["door"](door)
    row.alpha_composite(door, (1536, 0))
    return row


BL, OR, CR = (70, 109, 178), (234, 108, 58), (246, 237, 227)
wide = cut(load(WIDE), None, [(0, 0, 0)], 0.4, 40, 110)
flower = cut(load(FLOWER), None, [(0, 0, 0)], 1.6, 40, 110)


def scrolls(f, x0, y0, bgs, boxes, edge=None):
    """Las volutas de una lámina. `edge`: donde el fondo naranja se vuelve crema, que se separa con su propia vara."""
    im = load(f)
    if edge:
        a = np.asarray(im).astype(float); right = a[:, edge - 3:]
        k = np.clip((np.sqrt(((right - np.array(CR)) ** 2).sum(-1)) - 9) / 22, 0, 1)[..., None]
        on = np.clip(((right - np.array(OR)) * (np.array(CR) - np.array(OR))).sum(-1) / ((np.array(CR) - np.array(OR)) ** 2).sum(), 0, 1)[..., None]
        off = np.sqrt(((right - (np.array(OR) + on * (np.array(CR) - np.array(OR)))) ** 2).sum(-1))[..., None]
        seam = np.zeros_like(k); seam[:, :8] = 1
        right = np.where((seam > 0) & (off < 26), np.array(OR), right * k + np.array(OR) * (1 - k))
        a[:, edge - 3:] = right; im = Image.fromarray(a.astype("uint8"))
    out = {}
    for name, b in boxes.items():
        q = im
        if name == "corner":   # la esquina abraza a la voluta chica: se tapa
            q = im.copy(); s = boxes["small"]; q.paste(bgs[0], (x0, y0 + s[1] - 4, x0 + s[2] + 4, y0 + b[3] + 1))
        out[name] = cut(q, (b[0] + x0, b[1] + y0, b[2] + x0, b[3] + y0), bgs, 3)
    return out


blue = scrolls(BLUE, 360, 75, [BL], {"corner": (10, 6, 214, 169), "small": (14, 57, 94, 156), "big": (19, 172, 215, 268), "strip": (9, 273, 215, 311)})
red = scrolls(RED, 330, 50, [OR], {"corner": (7, 4, 191, 148), "small": (11, 49, 84, 138), "big": (16, 152, 192, 239), "strip": (6, 242, 193, 276)}, edge=501)
SWAP = [((234, 108, 58), (247, 196, 47)), ((226, 74, 42), (22, 112, 62)), ((60, 175, 122), (250, 226, 120)), ((28, 122, 72), (232, 150, 34)), ((214, 24, 140), (214, 24, 140)), ((240, 120, 185), (240, 120, 185)),
        ((44, 78, 165), (30, 92, 190)), ((255, 255, 255), (255, 255, 255)), ((248, 206, 40), (226, 74, 42))]
redw = wheel(load(RED), 163.3, 207.2, 138, 8, True)
green = {k: tint(v, SWAP) for k, v in red.items()}


def door_flowers(b):
    put(b, wide, 256, 112, 440, 180); put(b, flower, 256, 306, 400, 206)


def door_scrolls(M):
    def draw(b):
        put(b, pair(M["corner"], -10), 256, 152, 456, 256); put(b, pair(M["small"], 10), 256, 196, 190, 118); put(b, pair(M["big"], -20), 256, 350, 456, 118)
    return draw


CARTS = [
    dict(box="#d8361f", band="#1f9fc4", panels=["#c22a1a", "#187f9f"], post="#1a93b8", trim="#f2b632", dot="#fff3d2", dots=["#f7c22f", "#fff3d2", "#e8563c"],
         wheel=drawn_wheel(), strip=pair(wide, 24), motifs=[flower, wide, flower], door=door_flowers),
    dict(box="#58b7ea", band="#3b86cd", panels=["#3b86cd", "#62b4e6"], post="#e35aa6", trim="#f7cf4a", dot="#d7f1ff", dots=["#ffffff", "#f7cf4a", "#1c4f9c"],
         wheel=wheel(load(BLUE), 195.3, 235.6, 152, 4, False), strip=blue["strip"], motifs=[pair(blue["small"]), blue["big"], pair(blue["small"])], door=door_scrolls(blue)),
    dict(box="#ea5a24", band="#ea6c3a", panels=["#ea6c3a", "#f08a35"], post="#1f7d4c", trim="#ffd45a", dot="#fff3d2", dots=["#ffffff", "#ffd45a", "#d6188c"],
         wheel=redw, strip=red["strip"], motifs=[pair(red["small"]), red["big"], pair(red["small"])], door=door_scrolls(red)),
    dict(box="#1c7a43", band="#125c33", panels=["#125c33", "#1f8a4d"], post="#e8622a", trim="#ffd45a", dot="#e9f7d8", dots=["#ffffff", "#ffd45a", "#d6188c"],
         wheel=tint(redw, SWAP), strip=green["strip"], motifs=[green["big"], flower, green["big"]], door=door_scrolls(green)),
]
sheet = Image.new("RGB", (2048, 2048))
for i, K in enumerate(CARTS):
    sheet.paste(cart(K).convert("RGB"), (0, 512 * i))
OUT.parent.mkdir(exist_ok=True); sheet.save(OUT, quality=80, method=6)
print(OUT, OUT.stat().st_size // 1024, "KB")
if len(sys.argv) > 2:
    sheet.save(sys.argv[2])
