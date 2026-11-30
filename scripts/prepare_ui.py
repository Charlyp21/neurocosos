#!/usr/bin/env python3
"""Prepara los assets de la UI de inicio en public/assets/ui/.

- Optimiza el fondo y el logo ubicados en src/scenes/ a resolución 16:9 (960x540).
- Extrae los spritesheets pixel art de Tiny Wonder UI Free.zip.
"""
from pathlib import Path
import zipfile
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "public" / "assets" / "ui"
SCENES_DIR = ROOT / "src" / "scenes"
ASSETS_DIR = ROOT / "src" / "assets"

BG_SRC = SCENES_DIR / "Gemini_Generated_Image_sah6kqsah6kqsah6.jpg"
LOGO_SRC = SCENES_DIR / "b79ff409-ca4f-44e3-ac4c-4f068155abbf.png"
UI_ZIP = ASSETS_DIR / "Tiny Wonder UI Free.zip"


def prepare_background():
    im = Image.open(BG_SRC).convert("RGB")
    # 2752x1536 -> 960x540 (mantiene aspecto ~16:9 con recorte mínimo)
    target_w, target_h = 960, 540
    scale = max(target_w / im.width, target_h / im.height)
    new_w, new_h = round(im.width * scale), round(im.height * scale)
    resized = im.resize((new_w, new_h), Image.Resampling.LANCZOS)
    left = (new_w - target_w) // 2
    top = (new_h - target_h) // 2
    cropped = resized.crop((left, top, left + target_w, top + target_h))
    out = OUT_DIR / "menu_bg.jpg"
    cropped.save(out, "JPEG", quality=88, optimize=True)
    print(f"Wrote {out.relative_to(ROOT)} ({out.stat().st_size // 1024} KB)")


def prepare_logo():
    im = Image.open(LOGO_SRC).convert("RGBA")
    bbox = im.getbbox()
    if bbox:
        im = im.crop(bbox)
    target_w = 600
    target_h = round(im.height * (target_w / im.width))
    resized = im.resize((target_w, target_h), Image.Resampling.LANCZOS)
    out = OUT_DIR / "menu_logo.png"
    resized.save(out, "PNG", optimize=True)
    print(f"Wrote {out.relative_to(ROOT)} ({resized.size}, {out.stat().st_size // 1024} KB)")


def extract_tiny_wonder_ui():
    mapping = {
        "Tiny Wonder UI Free/buttons free.png": "ui_buttons.png",
        "Tiny Wonder UI Free/base free.png": "ui_panels.png",
        "Tiny Wonder UI Free/icons free.png": "ui_icons.png",
        "Tiny Wonder UI Free/bars free.png": "ui_bars.png",
    }
    with zipfile.ZipFile(UI_ZIP) as zf:
        for src_name, dst_name in mapping.items():
            out = OUT_DIR / dst_name
            out.write_bytes(zf.read(src_name))
            print(f"Wrote {out.relative_to(ROOT)} ({out.stat().st_size} B)")


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    prepare_background()
    prepare_logo()
    extract_tiny_wonder_ui()


if __name__ == "__main__":
    main()
