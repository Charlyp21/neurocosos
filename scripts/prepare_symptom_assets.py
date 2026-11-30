#!/usr/bin/env python3
"""Genera assets PNG pixel-art variados para los síntomas y NPCs en public/assets/.

Salida:
- public/assets/ui/symptoms/thought_cloud.png
- public/assets/ui/symptoms/thought_jagged.png
- public/assets/ui/symptoms/thought_card.png
- public/assets/ui/symptoms/sym_eye.png
- public/assets/ui/symptoms/sym_alert.png
- public/assets/ui/symptoms/sym_heart.png
- public/assets/ui/symptoms/sym_sound_wave.png
- public/assets/ui/symptoms/sym_freeze.png
- public/assets/ui/symptoms/sym_sweat.png
- public/assets/ui/symptoms/sym_zzz.png
- public/assets/sprites/npc_1.png, npc_2.png, npc_3.png
"""
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
OUT_SYM = ROOT / "public" / "assets" / "ui" / "symptoms"
OUT_SPR = ROOT / "public" / "assets" / "sprites"


def draw_pixel_art(grid, palette, scale=2):
    h = len(grid)
    w = len(grid[0])
    im = Image.new("RGBA", (w * scale, h * scale), (0, 0, 0, 0))
    px = im.load()
    for y, row in enumerate(grid):
        for x, ch in enumerate(row):
            col = palette.get(ch)
            if not col:
                continue
            for dy in range(scale):
                for dx in range(scale):
                    px[x * scale + dx, y * scale + dy] = col
    return im


def make_thought_cloud():
    """Globo de pensamiento estilo nube pixel art (140x48)."""
    w, h = 140, 48
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    fill = (24, 16, 44, 232)
    border = (210, 178, 255, 255)
    inner = (48, 32, 78, 210)

    # Nube principal con bordes redondeados pixelados
    d.rounded_rectangle([6, 4, w - 7, h - 13], radius=12, fill=fill, outline=border, width=2)
    d.rounded_rectangle([10, 8, w - 11, h - 17], radius=9, outline=inner, width=1)
    # Bolitas de pensamiento abajo
    d.ellipse([22, h - 12, 32, h - 4], fill=fill, outline=border, width=2)
    d.ellipse([14, h - 6, 20, h - 1], fill=fill, outline=border, width=1)
    return im


def make_thought_jagged():
    """Globo puntiagudo de estrés/ansiedad (140x48)."""
    w, h = 140, 48
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    fill = (44, 12, 26, 236)
    border = (255, 118, 148, 255)
    accent = (120, 26, 56, 220)

    pts = [
        (8, 8), (28, 3), (48, 7), (70, 2), (92, 7), (114, 3), (132, 8),
        (137, 20), (132, 33), (110, 38), (82, 35), (56, 39), (32, 35),
        (20, 45), (18, 35), (5, 31), (2, 19)
    ]
    d.polygon(pts, fill=fill, outline=border)
    d.line(pts + [pts[0]], fill=border, width=2)
    d.rectangle([12, 11, w - 13, 30], outline=accent, width=1)
    return im


def make_thought_card():
    """Tarjeta pixelada azul oscuro con borde brillante (140x48)."""
    w, h = 140, 48
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    fill = (14, 24, 46, 234)
    border = (126, 212, 255, 255)
    corner = (240, 248, 255, 255)

    d.rectangle([4, 4, w - 5, h - 12], fill=fill, outline=border, width=2)
    # Esquinas decorativas pixel art
    for cx, cy in [(4, 4), (w - 7, 4), (4, h - 15), (w - 7, h - 15)]:
        d.rectangle([cx, cy, cx + 2, cy + 2], fill=corner)
    # Cola triangular
    d.polygon([(w // 2 - 7, h - 12), (w // 2 + 7, h - 12), (w // 2, h - 2)], fill=fill, outline=border)
    d.line([(w // 2 - 5, h - 12), (w // 2 + 5, h - 12)], fill=fill, width=2)
    return im


def make_icons():
    icons = {}

    # 1. Ojo alerta (SYM_HYPERVIGILANCE)
    icons["sym_eye.png"] = draw_pixel_art([
        "................",
        "....oooooooo....",
        "..ooWWWWWWWWoo..",
        ".oWWWWWiiWWWWWo.",
        "oWWWWiPPPPiWWWWo",
        "oWWWiPPKKPPiWWWo",
        "oWWWiPPKWPPiWWWo",
        "oWWWWiPPPPiWWWWo",
        ".oWWWWWiiWWWWWo.",
        "..ooWWWWWWWWoo..",
        "....oooooooo....",
        "................",
    ], {
        "o": (22, 12, 30, 255),
        "W": (250, 246, 255, 255),
        "i": (255, 110, 140, 255),
        "P": (180, 20, 60, 255),
        "K": (18, 10, 24, 255),
    }, scale=2)

    # 2. Exclamación roja/amarilla (SYM_HYPERVIGILANCE / alerta)
    icons["sym_alert.png"] = draw_pixel_art([
        ".....oooooo.....",
        "...ooYYYYYYoo...",
        "..oYYRRRRRRYYo..",
        ".oYRRWWWWWWRRYo.",
        ".oYRWWooooWWRYo.",
        ".oYRWWooooWWRYo.",
        ".oYRRWooooWRRYo.",
        ".oYRRWWooWWRRYo.",
        ".oYRRRWWWWWRRYo.",
        "..oYRRWooWRRYo..",
        "..oYYRWooWRYYo..",
        "...ooYYYYYYoo...",
        ".....oooooo.....",
    ], {
        "o": (24, 10, 18, 255),
        "Y": (255, 218, 92, 255),
        "R": (228, 42, 72, 255),
        "W": (255, 250, 235, 255),
    }, scale=2)

    # 3. Corazón palpitante (SYM_TACHYCARDIA)
    icons["sym_heart.png"] = draw_pixel_art([
        "..ooo....ooo..",
        ".oRRRo..oRRRo.",
        "oRWWRRooRRRRRo",
        "oRWRRRRRRRRRRo",
        "oRRRRRRRRRRRRo",
        ".oRRRRRRRRRRo.",
        "..oRRRRRRRRo..",
        "...oRRRRRRo...",
        "....oRRRRo....",
        ".....oRRo.....",
        "......oo......",
    ], {
        "o": (32, 8, 16, 255),
        "R": (235, 36, 68, 255),
        "W": (255, 180, 196, 255),
    }, scale=2)

    # 4. Onda sonora / bocina (SYM_SENSORY_OVERLOAD)
    icons["sym_sound_wave.png"] = draw_pixel_art([
        "........o..oo...",
        "......oo.o..oo..",
        "....ooYo..o..o..",
        ".oooYYYo.o.o..o.",
        "oYYYYYYo.o.o..o.",
        "oYYYYYYo.o.o..o.",
        ".oooYYYo.o.o..o.",
        "....ooYo..o..o..",
        "......oo.o..oo..",
        "........o..oo...",
    ], {
        "o": (26, 16, 38, 255),
        "Y": (255, 208, 72, 255),
    }, scale=2)

    # 5. Bloqueo / parálisis (SYM_FREEZE_RESPONSE)
    icons["sym_freeze.png"] = draw_pixel_art([
        "......oo......",
        "....ooCCoo....",
        "...oCWWWWCo...",
        ".ooCWooooWCoo.",
        "oCCWooooooWCCo",
        "oCWWooYYooWWCo",
        "oCWWooYYooWWCo",
        "oCCWooooooWCCo",
        ".ooCWooooWCoo.",
        "...oCWWWWCo...",
        "....ooCCoo....",
        "......oo......",
    ], {
        "o": (18, 24, 44, 255),
        "C": (96, 210, 255, 255),
        "W": (225, 248, 255, 255),
        "Y": (255, 224, 96, 255),
    }, scale=2)

    # 6. Gota de sudor / fatiga (SYM_DYSPNEA / SYM_SLIPPERY_INPUT)
    icons["sym_sweat.png"] = draw_pixel_art([
        ".....oo.....",
        "....oBBo....",
        "...oBWWBo...",
        "..oBWWBBBo..",
        ".oBBWBBBBBo.",
        ".oBBBBBBBBo.",
        ".oBBBBBBBBo.",
        "..oBBBBBBo..",
        "...ooBBoo...",
        ".....oo.....",
    ], {
        "o": (16, 26, 52, 255),
        "B": (88, 198, 255, 255),
        "W": (235, 250, 255, 255),
    }, scale=2)

    # 7. Zzz somnolencia (SYM_SEDATION)
    icons["sym_zzz.png"] = draw_pixel_art([
        "ooooooo.........",
        ".....oo...ooooo.",
        "....oo.......oo.",
        "...oo.......oo..",
        "..oo.......oo...",
        ".oo.......ooooo.",
        "ooooooo.........",
        "......oooo......",
        "........oo......",
        ".......oo.......",
        "......oooo......",
    ], {
        "o": (198, 178, 255, 255),
    }, scale=2)

    return icons


def make_npc_sprites():
    """Genera 3 peatones pixel-art distintos (32x48) con colores y atuendos variados."""
    palettes = [
        # Peatón 1: chaqueta azul + gorra amarilla
        {
            "o": (22, 18, 30, 255),
            "h": (245, 200, 72, 255),
            "s": (242, 198, 162, 255),
            "t": (66, 128, 214, 255),
            "p": (42, 54, 86, 255),
            "b": (30, 24, 34, 255),
        },
        # Peatón 2: suéter rojo coral + cabello oscuro
        {
            "o": (24, 16, 28, 255),
            "h": (54, 34, 48, 255),
            "s": (224, 172, 136, 255),
            "t": (214, 78, 96, 255),
            "p": (48, 62, 74, 255),
            "b": (40, 26, 26, 255),
        },
        # Peatón 3: abrigo verde menta + cabello castaño
        {
            "o": (20, 22, 28, 255),
            "h": (118, 72, 46, 255),
            "s": (248, 212, 182, 255),
            "t": (72, 168, 126, 255),
            "p": (58, 52, 74, 255),
            "b": (34, 28, 28, 255),
        },
    ]

    grid = [
        "....oooooo....",
        "...ohhhhhho...",
        "..ohhhhhhhho..",
        "..ohssssssho..",
        "..ososoososo..",
        "..osssssssso..",
        "...osssssso...",
        "....oooooo....",
        "..oottttttoo..",
        ".oottttttttoo.",
        ".osttttttttso.",
        ".osttttttttso.",
        "..otttttttto..",
        "..ooppppppoo..",
        "..ooppooppoo..",
        "..ooppooppoo..",
        "..ooppooppoo..",
        "..oobboobboo..",
        "..oooooooooo..",
    ]

    sprites = {}
    for idx, pal in enumerate(palettes, start=1):
        sprites[f"npc_{idx}.png"] = draw_pixel_art(grid, pal, scale=2)
    return sprites


def main():
    OUT_SYM.mkdir(parents=True, exist_ok=True)
    OUT_SPR.mkdir(parents=True, exist_ok=True)

    bubbles = {
        "thought_cloud.png": make_thought_cloud(),
        "thought_jagged.png": make_thought_jagged(),
        "thought_card.png": make_thought_card(),
    }
    for name, im in bubbles.items():
        path = OUT_SYM / name
        im.save(path, "PNG", optimize=True)
        print(f"Wrote {path.relative_to(ROOT)} ({im.size})")

    for name, im in make_icons().items():
        path = OUT_SYM / name
        im.save(path, "PNG", optimize=True)
        print(f"Wrote {path.relative_to(ROOT)} ({im.size})")

    for name, im in make_npc_sprites().items():
        path = OUT_SPR / name
        im.save(path, "PNG", optimize=True)
        print(f"Wrote {path.relative_to(ROOT)} ({im.size})")

    # Recortar sin márgenes transparentes el panel base de Tiny Wonder UI para 9-slice
    panels_src = ROOT / "public" / "assets" / "ui" / "ui_panels.png"
    if panels_src.exists():
        f0 = Image.open(panels_src).convert("RGBA").crop((0, 0, 48, 48))
        bbox = f0.getbbox()
        if bbox:
            tile = f0.crop(bbox)
            out_tile = ROOT / "public" / "assets" / "ui" / "ui_panel_tile.png"
            tile.save(out_tile, "PNG", optimize=True)
            print(f"Wrote {out_tile.relative_to(ROOT)} ({tile.size})")


if __name__ == "__main__":
    main()
