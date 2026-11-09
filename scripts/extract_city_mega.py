#!/usr/bin/env python3
"""
Extrae las texturas que usa el juego desde la hoja "City Mega Pack" de GrafxKid
(dominio público) y las guarda en public/assets/ con fondo transparente.

Uso (desde la raíz del proyecto, requiere Pillow: `pip install pillow`):

    python3 scripts/extract_city_mega.py                 # personaje por defecto (chica)
    python3 scripts/extract_city_mega.py --personaje policia
    python3 scripts/extract_city_mega.py --lista         # ver personajes disponibles

La hoja original es de 1952x2800 a escala 1:1 (pixel art nativo). Todas las
coordenadas de abajo están en píxeles de esa hoja. El juego dibuja todo a x2
(ver src/config/art.js).
"""
import argparse
import sys
from pathlib import Path

try:
    from PIL import Image
except ImportError:
    sys.exit("Falta Pillow: pip install pillow")

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src" / "assets" / "CITY_MEGA.png"
OUT = ROOT / "public" / "assets"

# Colores de fondo de la hoja que se vuelven transparentes
BG = (130, 117, 79)        # fondo general
CHECKER = (90, 81, 55)     # cuadros oscuros detrás de los personajes

CELL = 32  # los personajes están en una cuadrícula de 32x32 alineada a (0, 0)

# Personajes: fila/columna de la primera celda (en celdas de 32 px) y qué
# celda corresponde a cada pose. El sheet de salida SIEMPRE tiene el mismo
# orden, así el código del juego no cambia al cambiar de personaje:
#   0 idle · 1 parpadeo · 2 paso A · 3 paso B · 4 salto/caída
POSE_ORDER = ("idle", "blink", "walk_a", "walk_b", "jump")
CHARACTERS = {
    "chica":     {"col": 3, "row": 7, "poses": {"idle": 0, "blink": 1, "walk_a": 2, "walk_b": 3, "jump": 4},
                  "desc": "Chica pelirroja con playera verde (5 frames)"},
    "enfermera": {"col": 3, "row": 5, "poses": {"idle": 0, "blink": 1, "walk_a": 2, "walk_b": 3, "jump": 4},
                  "desc": "Misma chica con uniforme de enfermera"},
    "chico":     {"col": 3, "row": 2, "poses": {"idle": 0, "blink": 1, "walk_a": 2, "walk_b": 3, "jump": 2},
                  "desc": "Chico con gorra naranja (4 frames, sin pose de salto)"},
    "chico2":    {"col": 3, "row": 3, "poses": {"idle": 0, "blink": 1, "walk_a": 2, "walk_b": 3, "jump": 2},
                  "desc": "Chico de cabello oscuro y chaleco verde (4 frames)"},
    "policia":   {"col": 9, "row": 2, "poses": {"idle": 0, "blink": 1, "walk_a": 2, "walk_b": 3, "jump": 2},
                  "desc": "Policía (5 frames, el 5º es apuntando)"},
}

# Recortes de mundo: (x0, y0, x1, y1) en la hoja
CROPS = {
    # Fondos (tileables en horizontal, 1600 px de ancho)
    "backgrounds/bg_cielo.png": (64, 2400, 1664, 2720),   # cielo + ciudad lejana (opaco)
    "backgrounds/bg_lejos.png": (64, 2068, 1664, 2336),   # "City 86 buildings"
    "backgrounds/bg_cerca.png": (64, 1905, 1664, 2016),   # postes de luz "Powerlines 86"
    # Suelo (de la franja inferior del "Main buildings layer")
    "tilesets/ground_grass.png": (64, 1840, 80, 1856),       # 16x16, pasto + tierra
    "tilesets/ground_sidewalk.png": (448, 1840, 512, 1856),  # 64x16, banqueta + asfalto
    # Plataforma flotante de pasto ("City assets"), en 3 piezas
    "tilesets/platform_left.png": (1691, 256, 1723, 272),    # 32x16
    "tilesets/platform_mid.png": (1732, 256, 1748, 272),     # 16x16, se repite
    "tilesets/platform_right.png": (1796, 256, 1828, 272),   # 32x16
}
OPAQUE = {"backgrounds/bg_cielo.png"}


def key_out(img, colors):
    """Convierte a RGBA y vuelve transparentes los colores indicados."""
    img = img.convert("RGBA")
    px = img.load()
    for y in range(img.height):
        for x in range(img.width):
            if px[x, y][:3] in colors:
                px[x, y] = (0, 0, 0, 0)
    return img


def save(img, rel):
    path = OUT / rel
    path.parent.mkdir(parents=True, exist_ok=True)
    img.save(path, optimize=True)
    print(f"  {rel:34s} {img.width}x{img.height}")


def extract_player(sheet, name):
    ch = CHARACTERS[name]
    out = Image.new("RGBA", (CELL * len(POSE_ORDER), CELL), (0, 0, 0, 0))
    for i, pose in enumerate(POSE_ORDER):
        x = (ch["col"] + ch["poses"][pose]) * CELL
        y = ch["row"] * CELL
        frame = key_out(sheet.crop((x, y, x + CELL, y + CELL)), {BG, CHECKER})
        out.paste(frame, (i * CELL, 0))
    save(out, "sprites/player.png")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--personaje", default="chica", choices=sorted(CHARACTERS))
    ap.add_argument("--lista", action="store_true", help="muestra los personajes disponibles")
    args = ap.parse_args()

    if args.lista:
        for k, v in CHARACTERS.items():
            print(f"{k:10s} {v['desc']}")
        return

    if not SRC.exists():
        sys.exit(f"No encuentro la hoja: {SRC}")
    sheet = Image.open(SRC).convert("RGB")
    if sheet.size != (1952, 2800):
        print(f"Aviso: tamaño inesperado {sheet.size}; las coordenadas asumen 1952x2800")

    print(f"Extrayendo en {OUT.relative_to(ROOT)}/ (personaje: {args.personaje})")
    extract_player(sheet, args.personaje)
    for rel, box in CROPS.items():
        img = sheet.crop(box)
        img = img.convert("RGBA") if rel in OPAQUE else key_out(img, {BG})
        save(img, rel)


if __name__ == "__main__":
    main()
