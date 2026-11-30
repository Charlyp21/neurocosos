#!/usr/bin/env python3
"""
Prepara y organiza todos los assets de Mucho Pixels (BLUE Pack Series) desde
src/assets/muchopixel/ hacia public/assets/:

1. Copia todos los tilesets de city_street_1, city_street_2 y hospital a
   public/assets/tilesets/<pack>/ eliminando el banner azul inferior y
   asegurando dimensiones múltiplo de 16x16 (listos para abrir en Tiled).
2. Genera el spritesheet del jugador en public/assets/sprites/player.png
   a partir de mp_character_animation_asset_pack_v1.0.
3. Compone las 3 capas de parallax diurno en public/assets/backgrounds/
   usando los elementos de fondo de Mucho Pixels.
4. Extrae piezas individuales (suelos, plataformas, props y meta) en
   public/assets/tilesets/test_level/ para el nivel de prueba mientras se
   diseñan los mapas finales en Tiled.

Uso (desde la raíz del proyecto, requiere Pillow):
    python3 scripts/prepare_muchopixel.py
    python3 scripts/prepare_muchopixel.py --genero Male --personaje 2 --ropa 1
    python3 scripts/prepare_muchopixel.py --lista
"""
import argparse
import math
import sys
from pathlib import Path

try:
    from PIL import Image, ImageDraw
except ImportError:
    sys.exit("Falta Pillow: pip install pillow")

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src" / "assets" / "muchopixel"
OUT = ROOT / "public" / "assets"

CHAR_ROOT = SRC / "mp_character_animation_asset_pack_v1.0" / "Exported PNGs"
CS1 = SRC / "mp_city_street_tileset_pack"
CS2 = SRC / "city_street_2_tileset_pack_v01"
HOSP = SRC / "mp_hospital_tileset_pack_v1.0"

# Orden fijo de animaciones en player.png (frames de 64x64 en una sola fila)
ANIM_ORDER = [
    ("idle", 8),
    ("run", 8),
    ("jump", 2),
    ("fall", 2),
    ("land", 2),
    ("damage", 2),
    ("death", 8),
]
FRAME_SIZE = 64

# Mapeo de packs -> carpeta destino en public/assets/tilesets/
TILESET_PACKS = {
    "city_street_1": (CS1, "mp_cs_"),
    "city_street_2": (CS2, ""),
    "hospital": (HOSP, ""),
}


def save_png(img, rel_path):
    path = OUT / rel_path
    path.parent.mkdir(parents=True, exist_ok=True)
    img.save(path, optimize=True)
    print(f"  {str(rel_path):48s} {img.width}x{img.height}")


def strip_banner_and_align(img):
    """
    Quita el banner azul inferior de Mucho Pixels (conservando el origen 0,0)
    y ajusta el lienzo a múltiplos exactos de 16x16 para Tiled.
    """
    im = img.convert("RGBA")
    w, h = im.size
    px = im.load()

    # Detectar altura del banner azul en la esquina inferior izquierda
    banner_h = 0
    bl = px[0, h - 1]
    if bl[2] > 180 and bl[0] < 30 and bl[3] == 255:
        for y in range(h - 1, -1, -1):
            c = px[0, y]
            if c[2] > 180 and c[0] < 30 and c[3] == 255:
                banner_h += 1
            else:
                break

    clean_h = h - banner_h
    cropped = im.crop((0, 0, w, clean_h))

    # Redondear hacia arriba al siguiente múltiplo de 16 (para no cortar tiles)
    # pero si el sobrante superior a un múltiplo de 16 está completamente vacío,
    # recortar a ese múltiplo para que no sobren filas vacías.
    bbox = cropped.getbbox()
    max_x = bbox[2] if bbox else w
    max_y = bbox[3] if bbox else clean_h
    new_w = max(16, math.ceil(max(w, max_x) / 16) * 16)
    new_h = max(16, math.ceil(max_y / 16) * 16)

    out = Image.new("RGBA", (new_w, new_h), (0, 0, 0, 0))
    out.paste(cropped.crop((0, 0, min(w, new_w), min(clean_h, new_h))), (0, 0))
    return out


def prepare_tilesets():
    print("\n[1/4] Preparando tilesets limpios (16x16) para Tiled...")
    for pack_name, (src_dir, prefix) in TILESET_PACKS.items():
        if not src_dir.exists():
            print(f"  Aviso: no existe {src_dir}")
            continue
        for png in sorted(src_dir.glob("*.png")):
            out_name = png.name
            if prefix and out_name.startswith(prefix):
                out_name = out_name[len(prefix):]
            clean = strip_banner_and_align(Image.open(png))
            save_png(clean, Path("tilesets") / pack_name / out_name)


def build_player_sheet(gender, character, clothes):
    print(f"\n[2/4] Generando spritesheet del jugador ({gender} / Character {character} / Clothes {clothes})...")
    ch_dir = CHAR_ROOT / gender / f"Character {character}" / f"Clothes {clothes}"
    if not ch_dir.exists():
        sys.exit(f"No encuentro la carpeta de personaje: {ch_dir}")

    g_code = "F" if gender == "Female" else "M"
    prefix = f"Character{character}{g_code}_{clothes}"
    total_frames = sum(count for _, count in ANIM_ORDER)
    sheet = Image.new("RGBA", (FRAME_SIZE * total_frames, FRAME_SIZE), (0, 0, 0, 0))

    idx = 0
    for anim, count in ANIM_ORDER:
        last_frame = None
        for i in range(count):
            frame_path = ch_dir / f"{prefix}_{anim}_{i}.png"
            if frame_path.exists():
                last_frame = Image.open(frame_path).convert("RGBA")
            elif last_frame is None:
                sys.exit(f"Falta el frame inicial: {frame_path}")
            sheet.paste(last_frame, (idx * FRAME_SIZE, 0))
            idx += 1

    save_png(sheet, Path("sprites") / "player.png")


def build_parallax_backgrounds():
    print("\n[3/4] Componiendo capas de parallax diurno desde Mucho Pixels...")
    bg1 = Image.open(CS1 / "mp_cs_background.png").convert("RGBA")
    bg2 = Image.open(CS2 / "background.png").convert("RGBA")

    # Elementos de día (fila central azul de los sheets de background)
    cloud_day = bg1.crop((112, 61, 200, 80))       # 88x19 nube azul claro
    sun = bg1.crop((208, 16, 240, 48))             # 32x32 sol amarillo
    # Siluetas de edificios día (azul medio/claro)
    b1_tall = bg1.crop((48, 60, 64, 80))           # 16x20 edificio azul medio
    b1_flat = bg1.crop((80, 64, 96, 80))           # 16x16 edificio azul claro
    b2_roof = bg2.crop((16, 62, 64, 80))           # 48x18 edificios con techo triangular
    # Limpiar los 2 pequeños puntos decorativos que sobran en la parte superior derecha de b2_roof
    b2_roof_clean = b2_roof.copy()
    ImageDraw.Draw(b2_roof_clean).rectangle([32, 0, 47, 2], fill=(0, 0, 0, 0))

    # Color base de relleno para extender edificios hacia abajo
    c_mid = b1_tall.getpixel((8, 18))              # azul medio
    c_light = b1_flat.getpixel((8, 14))            # azul claro

    # --- Capa 1: bg_sky.png (480x270, opaco, cielo degradado + nubes + sol) ---
    W, H = 480, 270
    sky = Image.new("RGBA", (W, H))
    draw = ImageDraw.Draw(sky)
    # Degradado suave pixel-art en bandas horizontales (paleta azul día)
    bands = [
        (0, 65, (108, 192, 242, 255)),
        (65, 130, (132, 208, 248, 255)),
        (130, 195, (162, 222, 252, 255)),
        (195, 270, (194, 236, 255, 255)),
    ]
    for y0, y1, col in bands:
        draw.rectangle([0, y0, W - 1, y1 - 1], fill=col)

    # Sol discreto arriba a la derecha
    sky.alpha_composite(sun, (380, 22))
    # Nubes distribuidas de forma que sean tileables en horizontal
    for cx, cy in [(20, 42), (165, 26), (290, 56), (410, 38)]:
        sky.alpha_composite(cloud_day, (cx, cy))
        if cx + cloud_day.width > W:
            sky.alpha_composite(cloud_day, (cx - W, cy))
    save_png(sky, Path("backgrounds") / "bg_sky.png")

    # --- Capa 2: bg_far.png (480x144, skyline lejano azul claro) ---
    FH = 144
    far = Image.new("RGBA", (W, FH), (0, 0, 0, 0))
    fdraw = ImageDraw.Draw(far)
    # Edificios lejanos claros (x, ancho, alto)
    far_specs = [
        (0, 48, 76), (52, 32, 102), (88, 64, 68), (156, 40, 114),
        (200, 56, 84), (260, 44, 96), (308, 60, 72), (372, 36, 108),
        (412, 68, 80),
    ]
    for bx, bw, bh in far_specs:
        top = FH - bh
        fdraw.rectangle([bx, top, bx + bw - 1, FH - 1], fill=c_light)
        # Detalle de azotea
        fdraw.rectangle([bx + 6, top - 6, bx + bw - 7, top - 1], fill=c_light)
    # Añadir nubes bajas suaves detrás
    save_png(far, Path("backgrounds") / "bg_far.png")

    # --- Capa 3: bg_near.png (480x112, skyline intermedio azul medio) ---
    NH = 112
    near = Image.new("RGBA", (W, NH), (0, 0, 0, 0))
    ndraw = ImageDraw.Draw(near)
    near_specs = [
        (8, 52, 66, "flat"),
        (68, 48, 54, "roof"),
        (124, 40, 82, "tall"),
        (172, 64, 58, "flat"),
        (244, 48, 72, "roof"),
        (300, 44, 88, "tall"),
        (352, 56, 62, "flat"),
        (416, 56, 74, "flat"),
    ]
    for bx, bw, bh, kind in near_specs:
        top = NH - bh
        win_start_y = top + 14
        if kind == "roof":
            near.alpha_composite(b2_roof_clean, (bx, top))
            ndraw.rectangle([bx, top + b2_roof_clean.height, bx + b2_roof_clean.width - 1, NH - 1], fill=c_mid)
            win_start_y = top + b2_roof_clean.height + 6
        elif kind == "tall":
            near.alpha_composite(b1_tall, (bx + 4, top))
            ndraw.rectangle([bx, top + 6, bx + bw - 1, NH - 1], fill=c_mid)
        else:
            ndraw.rectangle([bx, top, bx + bw - 1, NH - 1], fill=c_mid)
            ndraw.rectangle([bx + 8, top - 4, bx + bw - 9, top - 1], fill=c_mid)
        # Ventanitas sutiles más claras para dar escala urbana
        win_col = (140, 212, 245, 255)
        for wy in range(win_start_y, NH - 12, 12):
            for wx in range(bx + 6, bx + bw - 10, 10):
                ndraw.rectangle([wx, wy, wx + 4, wy + 5], fill=win_col)
    save_png(near, Path("backgrounds") / "bg_near.png")


def extract_test_level_pieces():
    print("\n[4/4] Extrayendo piezas para el nivel de prueba (tilesets/test_level/)...")
    cs1_bld = Image.open(CS1 / "mp_cs_buildings.png").convert("RGBA")
    cs1_props = Image.open(CS1 / "mp_cs_props.png").convert("RGBA")
    cs1_veg = Image.open(CS1 / "mp_cs_vegetation.png").convert("RGBA")
    cs2_bld = Image.open(CS2 / "buildings.png").convert("RGBA")
    cs2_dec = Image.open(CS2 / "street_decoration.png").convert("RGBA")
    hosp_ext = Image.open(HOSP / "exteriors.png").convert("RGBA")

    # Suelos (múltiplo de 16x16, 16px de alto nativo -> 32px en juego)
    # 1. Banqueta/acera gris de concreto (city_street_2 buildings cornisa/piso)
    ground_sidewalk = cs2_bld.crop((112, 80, 160, 96))          # 48x16 concreto claro con borde
    # 2. Asfalto oscuro con borde de banqueta (city_street_1 terreno oscuro)
    ground_asphalt = cs1_bld.crop((208, 128, 256, 144))         # 48x16 asfalto texturizado
    # 3. Suelo residencial / ladrillo gris (city_street_1 bloque gris)
    ground_brick = cs1_bld.crop((16, 176, 64, 192))             # 48x16 concreto/piedra con borde superior

    # Plataforma flotante en 3 piezas (16x16 c/u) usando el puente/pasarela metálica de cs1_bld
    # En cs1_bld (352..480, 304..336) está el puente con barandal; en (144..224, 176..192) hay escalón;
    # y en (352..448, 320..336) está la viga del puente. Usamos la cornisa/plataforma gris con borde:
    # Fila superior del muro de cs2_bld: (96, 80, 112, 96) izq, (112, 80, 128, 96) mid, (208, 80, 224, 96) der
    plat_left = cs2_bld.crop((91, 80, 107, 96))                 # 16x16 extremo izq con reborde
    plat_mid = cs2_bld.crop((112, 80, 128, 96))                 # 16x16 centro repetible
    plat_right = cs2_bld.crop((213, 80, 229, 96))               # 16x16 extremo der con reborde

    pieces = {
        "ground_sidewalk.png": ground_sidewalk,
        "ground_asphalt.png": ground_asphalt,
        "ground_brick.png": ground_brick,
        "platform_left.png": plat_left,
        "platform_mid.png": plat_mid,
        "platform_right.png": plat_right,
        # Props decorativos para ambientar las zonas del nivel de prueba
        "prop_tree.png": cs1_veg.crop((16, 16, 160, 176)),           # 144x160 árbol grande
        "prop_bush.png": cs2_dec.crop((83, 16, 141, 32)),            # 58x16 arbusto
        "prop_pot_tree.png": cs2_dec.crop((22, 19, 42, 48)),         # 20x29 arbolito en maceta
        "prop_lamp.png": cs1_props.crop((50, 22, 126, 96)),          # 76x74 poste de luz doble
        "prop_bench.png": cs1_props.crop((225, 40, 272, 64)),        # 47x24 banca
        "prop_stop.png": cs1_props.crop((208, 16, 224, 64)),         # 16x48 señal STOP
        "prop_hydrant.png": cs1_props.crop((178, 76, 190, 96)),      # 12x20 hidrante
        "prop_hotdog.png": cs1_props.crop((20, 112, 103, 176)),      # 83x64 carrito hot dogs
        "prop_bus_stop.png": cs1_props.crop((16, 184, 112, 240)),    # 96x56 parada de bus
        "prop_car.png": cs1_props.crop((16, 252, 142, 288)),         # 126x36 carro naranja
        "prop_ambulance.png": hosp_ext.crop((16, 324, 176, 384)),    # 160x60 ambulancia
        # Entrada/puerta doble para la meta (escuela/edificio)
        "goal_door.png": cs2_bld.crop((16, 176, 128, 240)),          # 112x64 fachada con puerta doble
    }
    for name, im in pieces.items():
        save_png(im, Path("tilesets") / "test_level" / name)


def list_characters():
    print("Personajes disponibles en mp_character_animation_asset_pack_v1.0:")
    for gender in ("Female", "Male"):
        gdir = CHAR_ROOT / gender
        if not gdir.exists():
            continue
        for ch in sorted(gdir.iterdir()):
            if not ch.is_dir():
                continue
            clothes = [c.name for c in sorted(ch.iterdir()) if c.is_dir() and c.name != "No Clothes"]
            print(f"  --genero {gender:6s} --personaje {ch.name.split()[-1]}  ({', '.join(clothes)})")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--genero", default="Male", choices=["Female", "Male"])
    ap.add_argument("--personaje", default="1", choices=["1", "2", "3"])
    ap.add_argument("--ropa", default="1", choices=["1", "2", "3"])
    ap.add_argument("--lista", action="store_true", help="muestra los personajes disponibles")
    args = ap.parse_args()

    if args.lista:
        list_characters()
        return

    prepare_tilesets()
    build_player_sheet(args.genero, args.personaje, args.ropa)
    build_parallax_backgrounds()
    extract_test_level_pieces()
    print("\nListo. Assets de Mucho Pixels organizados en public/assets/.")


if __name__ == "__main__":
    main()
