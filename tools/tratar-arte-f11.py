#!/usr/bin/env python3
"""Frente 11 — tratamento de coerência da arte do Frontiers VTT.

Identidade: floresta profunda + cobre quente + roxo do Ryn como joia.
Não gera pintura nova nem copia referência: só graduação de cor suave,
vinheta discreta, normalização dos tokens legados, ícone próprio e
recompressão, sempre nos mesmos nomes/caminhos de assets/.

Uso: python3 tools/tratar-arte-f11.py   (depois: npm run encode:assets)
Requer Pillow. Rodar de novo sobre arte já tratada escurece de novo:
trate sempre a partir dos originais.
"""
import colorsys
import math
import pathlib

from PIL import Image, ImageDraw, ImageEnhance, ImageFilter

ROOT = pathlib.Path(__file__).resolve().parent.parent
ASSETS = ROOT / "assets"

FOREST = (5, 15, 10)        # --f10-bg
FOREST2 = (13, 33, 24)      # --f10-panel-solid
COPPER = (237, 164, 94)     # --f10-copper
COPPER2 = (196, 123, 58)    # --f10-copper2
RYN = (166, 120, 255)       # --f10-ryn
RYN_DEEP = (91, 46, 166)    # --f10-ryn-deep
INK = (245, 238, 221)       # --f10-ink


def grade(im, *, bright=1.0, sat=1.0, warm=0.0, cool=0.0,
          shadow_tint=0.10, highlight_tint=0.05, gamma=1.0):
    """Graduação split-tone: sombras puxam p/ floresta, luzes p/ cobre.

    warm/cool deslocam o balanço R-B; sat controla saturação global.
    """
    im = im.convert("RGB")
    if gamma != 1.0:
        lut = [min(255, int(255 * (i / 255) ** gamma)) for i in range(256)]
        im = im.point(lut * 3)
    if bright != 1.0:
        im = ImageEnhance.Brightness(im).enhance(bright)
    if sat != 1.0:
        im = ImageEnhance.Color(im).enhance(sat)
    px = im.load()
    w, h = im.size
    for y in range(h):
        for x in range(w):
            r, g, b = px[x, y]
            lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255
            # sombras -> floresta profunda; luzes -> cobre quente
            sw = shadow_tint * (1 - lum) ** 2
            hw = highlight_tint * lum ** 2
            r = r * (1 - sw - hw) + FOREST[0] * sw + COPPER[0] * hw
            g = g * (1 - sw - hw) + FOREST[1] * sw + COPPER[1] * hw
            b = b * (1 - sw - hw) + FOREST[2] * sw + COPPER[2] * hw
            # balanço quente/frio (cool tira azul e devolve verde: teal->floresta)
            r += warm * 14 - cool * 4
            g += warm * 3 + cool * 7
            b += -warm * 14 - cool * 13
            px[x, y] = (max(0, min(255, int(r))), max(0, min(255, int(g))),
                        max(0, min(255, int(b))))
    return im


def vignette(im, strength=0.22, purple_corners=0.0):
    """Vinheta radial suave; purple_corners tinge os cantos de roxo Ryn."""
    w, h = im.size
    mask = Image.new("L", (w, h), 0)
    d = ImageDraw.Draw(mask)
    d.ellipse([-w * 0.28, -h * 0.34, w * 1.28, h * 1.34], fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(radius=max(w, h) / 9))
    dark = Image.new("RGB", (w, h), FOREST)
    out = Image.composite(im, Image.blend(im, dark, strength), mask)
    if purple_corners:
        glow = Image.new("RGB", (w, h), RYN_DEEP)
        inv = mask.point(lambda v: 255 - v)
        out = Image.composite(Image.blend(out, glow, purple_corners), out, inv)
    return out


def save_webp(im, path, quality=82):
    im.save(path, "WEBP", quality=quality, method=6)


# --- receitas por grupo (suaves: a pintura continua a mesma) -------------
RECIPES = {
    # herói: aprofunda bordas, aquece luzes, roxo joia só nos cantos
    "art/hero-frontiers.webp": dict(grade=dict(bright=0.97, sat=1.03, warm=0.35),
                                    vig=0.30, purple=0.16, q=84),
    # cenas: corrige os outliers frios/vermelhos p/ a mesma noite da floresta
    "art/cena-cidade.webp": dict(grade=dict(bright=0.96, sat=0.92, cool=0.9, warm=0.25), vig=0.24, q=82),
    "art/cena-mansao.webp": dict(grade=dict(bright=0.95, sat=0.82, cool=1.15, warm=0.15), vig=0.26, purple=0.10, q=82),
    "art/cena-ritual.webp": dict(grade=dict(bright=0.94, sat=0.78, warm=0.45), vig=0.26, purple=0.14, q=82),
    "art/cena-taverna.webp": dict(grade=dict(bright=0.97, sat=0.96, warm=0.2), vig=0.22, q=82),
}
# mapas jogáveis: legibilidade manda — só doma brilho/saturação dos claros
MAP_RECIPES = {
    "map-arena": dict(bright=0.90, sat=0.86, warm=0.3),
    "map-caverna": dict(bright=0.98, sat=0.90, cool=0.5),
    "map-deserto": dict(bright=0.92, sat=0.88, warm=0.25),
    "map-floresta": dict(bright=0.99, sat=0.97),
    "map-masmorra": dict(bright=1.0, sat=0.96, warm=0.2),
    "map-neve": dict(bright=0.90, sat=0.82, cool=0.35, warm=0.15),
    "map-pergaminho": dict(bright=0.90, sat=0.85, warm=0.55),
    "map-porto": dict(bright=1.0, sat=0.97, warm=0.15),  # q76 abaixo
    "map-taverna": dict(bright=0.97, sat=0.94, warm=0.15),
}
# retratos: mesma luz de taverna p/ todos; os claros descem um tom
PORTRAIT_EXTRA = {
    "retrato-bardo": dict(bright=0.94, sat=0.90),
    "retrato-cleriga": dict(bright=0.94, sat=0.92, warm=0.3),
    "retrato-necromante": dict(bright=1.02, sat=0.88, cool=0.3),
    "retrato-elfa": dict(bright=0.97, sat=0.95),
}
# fundos legados (sem referência no src atual, mas campanhas salvas podem
# apontar p/ eles): mesma noite, recompressão forte
LEGACY = {
    "floresta.jpg": dict(grade=dict(bright=0.82, sat=0.82, cool=0.4), vig=0.18, q=70),
    "masmorra.jpg": dict(grade=dict(bright=0.94, sat=0.92, warm=0.25), vig=0.16, q=70),
    "taverna.jpg": dict(grade=dict(bright=0.90, sat=0.86, warm=0.1), vig=0.16, q=70),
}


def treat(path, recipe, fmt, quality):
    im = Image.open(path)
    im = grade(im, **recipe.get("grade", {}))
    if recipe.get("vig"):
        im = vignette(im, recipe["vig"], recipe.get("purple", 0.0))
    if fmt == "WEBP":
        save_webp(im, path, quality)
    else:
        im.save(path, "JPEG", quality=quality, optimize=True, progressive=True)


def treat_token(path):
    """Token legado: quadrado 320, cantos pretos viram floresta + anel cobre."""
    im = Image.open(path).convert("RGB")
    if im.size != (320, 320):
        canvas = Image.new("RGB", (320, 320), FOREST)
        canvas.paste(im, ((320 - im.width) // 2, (320 - im.height) // 2))
        im = canvas
    im = grade(im, bright=0.98, sat=0.96, warm=0.2, shadow_tint=0.06)
    # fora do círculo: floresta profunda (nunca preto puro)
    mask = Image.new("L", (320, 320), 0)
    ImageDraw.Draw(mask).ellipse([3, 3, 317, 317], fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(1.2))
    bg = Image.new("RGB", (320, 320), FOREST)
    im = Image.composite(im, bg, mask)
    d = ImageDraw.Draw(im)
    d.ellipse([4, 4, 316, 316], outline=COPPER2, width=4)
    d.ellipse([9, 9, 311, 311], outline=(90, 60, 35), width=1)
    im.save(path, "JPEG", quality=74, optimize=True, progressive=True)


def make_icon(size):
    """Ícone próprio: portal de cobre na floresta + Ryn (gosma pixel art).

    Desenhado em 4x e reduzido. Conteúdo dentro da zona segura maskable
    (círculo central de 80%). Fundo cheio, sem transparência.
    """
    S = size * 4
    im = Image.new("RGB", (S, S), FOREST)
    d = ImageDraw.Draw(im)
    # brilho de floresta + halo roxo discreto atrás do portal
    for r, col in [(0.46, (10, 30, 20)), (0.38, (14, 40, 27)), (0.30, (18, 48, 32))]:
        d.ellipse([S * (0.5 - r), S * (0.52 - r), S * (0.5 + r), S * (0.52 + r)], fill=col)
    halo = Image.new("RGB", (S, S), FOREST)
    hd = ImageDraw.Draw(halo)
    hd.ellipse([S * 0.30, S * 0.14, S * 0.70, S * 0.54], fill=RYN_DEEP)
    halo = halo.filter(ImageFilter.GaussianBlur(S / 14))
    im = Image.blend(im, Image.composite(halo, im, halo.convert("L").point(lambda v: v // 3)), 0.55)
    d = ImageDraw.Draw(im)
    # portal/arco de cobre (referência ao herói, sem copiar a pintura)
    lw = int(S * 0.035)
    d.arc([S * 0.24, S * 0.16, S * 0.76, S * 0.80], start=180, end=360, fill=COPPER, width=lw)
    d.line([S * 0.24, S * 0.48, S * 0.24, S * 0.82], fill=COPPER, width=lw)
    d.line([S * 0.76, S * 0.48, S * 0.76, S * 0.82], fill=COPPER, width=lw)
    d.arc([S * 0.295, S * 0.215, S * 0.705, S * 0.80], start=180, end=360,
          fill=COPPER2, width=int(S * 0.012))
    # chão/linha de cobre
    d.line([S * 0.18, S * 0.82, S * 0.82, S * 0.82], fill=COPPER2, width=int(S * 0.016))
    # Ryn: gosma pixel art escura quase preta com roxo, dois olhos brancos.
    # Grade 16x14, blocos sólidos (pixel art de verdade, sem suavizar).
    rows = [
        "......XXXX......",
        "....XXXXXXXX....",
        "...XXPPXXXXXX...",
        "..XPXXXXXXXXXP..",
        "..XXXXXXXXXXXP..",
        ".XXXXXXXXXXXXXP.",
        ".XXXXXXXXXXXXXX.",
        ".XXOOXXXXXXOOXX.",
        ".XXOOXXXXXXOOXX.",
        ".XXXXXXXXXXXXXX.",
        ".XXXXXXXXXXXXXX.",
        "XXXXXXXXXXXXXXXX",
        "XXXXXXXXXXXXXXXX",
        ".XX..XX..XX..XX.",
    ]
    cell = S * 0.030
    gw, gh = 16 * cell, len(rows) * cell
    ox, oy = (S - gw) / 2, S * 0.82 - gh
    palette = {"X": (16, 10, 28), "P": (122, 74, 196), "O": (255, 255, 255)}
    for j, row in enumerate(rows):
        for i, ch in enumerate(row):
            if ch == ".":
                continue
            d.rectangle([ox + i * cell, oy + j * cell,
                         ox + (i + 1) * cell - 1, oy + (j + 1) * cell - 1],
                        fill=palette[ch])
    # contorno roxo joia na base da gosma
    d.line([ox, S * 0.82, ox + gw, S * 0.82], fill=RYN, width=int(S * 0.010))
    return im.resize((size, size), Image.LANCZOS)


def main():
    done = []
    for rel, recipe in RECIPES.items():
        p = ASSETS / rel
        treat(p, recipe, "WEBP", recipe["q"]); done.append(rel)
    for name, g in MAP_RECIPES.items():
        rel = f"art/{name}.webp"
        treat(ASSETS / rel, {"grade": g}, "WEBP", 76 if name == "map-porto" else 82); done.append(rel)
    for p in sorted((ASSETS / "art").glob("retrato-*.webp")):
        g = dict(bright=0.98, sat=0.97, warm=0.25)
        g.update(PORTRAIT_EXTRA.get(p.stem, {}))
        treat(p, {"grade": g, "vig": 0.20}, "WEBP", 82)
        done.append(f"art/{p.name}")
    for rel, recipe in LEGACY.items():
        treat(ASSETS / rel, recipe, "JPEG", recipe["q"]); done.append(rel)
    for p in sorted(ASSETS.glob("token-*.jpg")):
        treat_token(p); done.append(p.name)
    icon512 = make_icon(512)
    icon512.save(ASSETS / "icon-512.png", optimize=True)
    make_icon(192).save(ASSETS / "icon-192.png", optimize=True)
    make_icon(256).save(ASSETS / "icon.webp", "WEBP", quality=90, method=6)
    done += ["icon-512.png", "icon-192.png", "icon.webp"]
    print(f"Frente 11: {len(done)} artes tratadas.")
    for rel in done:
        print(" ", rel, (ASSETS / rel).stat().st_size)


if __name__ == "__main__":
    main()
