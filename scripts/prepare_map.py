#!/usr/bin/env python3
"""
Prepara el mapa de Tiled (TMX/TMJ/JSON) y los assets de UI necesarios para Phaser:
  1. Convierte mapas/epilepsia.tmx (o .json/.tmj si existe) a public/assets/maps/epilepsia.json
     preservando capas, flips, tilesets, colisiones de tiles y capas de objetos.
  2. Copia los 4 tilesets usados por el mapa a public/assets/maps/tilesets/.
  3. Copia la fuente src/utils/BoldPixels.ttf a public/assets/fonts/BoldPixels.ttf.
  4. Copia los iconos de teclado necesarios a public/assets/ui/keys/.

Uso:
  python3 scripts/prepare_map.py
"""

from __future__ import annotations

import json
import shutil
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MAPS_SRC = ROOT / 'mapas'
TMX_PATH = MAPS_SRC / 'epilepsia.tmx'

MAPS_OUT = ROOT / 'public' / 'assets' / 'maps'
TILESETS_OUT = MAPS_OUT / 'tilesets'
FONTS_OUT = ROOT / 'public' / 'assets' / 'fonts'
KEYS_OUT = ROOT / 'public' / 'assets' / 'ui' / 'keys'

FONT_SRC = ROOT / 'src' / 'utils' / 'BoldPixels.ttf'
KEYS_SRC = ROOT / 'src' / 'assets' / 'Keyboard icons' / 'KEYBOARD KEY (16X16)'

# Teclas usadas en tutoriales emergentes y UI
KEY_FILES = {
    'key_left.png': 'LEFT ARROW.png',
    'key_right.png': 'RIGHT ARROW.png',
    'key_up.png': 'UP ARROW.png',
    'key_down.png': 'DOWN ARROW.png',
    'key_space.png': 'SPACE.png',
    'key_w.png': 'W.png',
    'key_a.png': 'A.png',
    'key_s.png': 'S.png',
    'key_d.png': 'D.png',
    'key_r.png': 'R.png',
    'key_esc.png': 'ESC.png',
    'key_enter.png': 'ENTER.png',
}

# Nombre de archivo limpio por tileset del TMX
TILESET_FILE_MAP = {
    'cs-1': 'cs_1.png',
    'cs-2': 'cs_2.png',
    'mp_cs_props_mexas': 'props_mexas.png',
    'tilemap_all': 'hospital.png',
}


def parse_properties(elem: ET.Element | None) -> list[dict]:
    if elem is None:
        return []
    props = []
    for p in elem.findall('property'):
        ptype = p.attrib.get('type', 'string')
        raw = p.attrib.get('value', p.text or '')
        if ptype == 'bool':
            val = raw.lower() == 'true'
        elif ptype == 'int':
            val = int(raw)
        elif ptype == 'float':
            val = float(raw)
        else:
            val = raw
        props.append({'name': p.attrib['name'], 'type': ptype, 'value': val})
    return props


def classify_tile_collision(tile_elem: ET.Element) -> list[dict]:
    """Traduce las formas de colisión del editor de Tiled a propiedades para Phaser."""
    og = tile_elem.find('objectgroup')
    if og is None:
        return []
    objs = og.findall('object')
    if not objs:
        return []

    kinds = {(o.attrib.get('type') or o.attrib.get('name') or '').strip().lower() for o in objs}
    props: list[dict] = []

    if any('plataforma' in k or 'techo' in k or 'colisionador 2' in k for k in kinds):
        props.append({'name': 'oneWay', 'type': 'bool', 'value': True})
    if any(k == 'colisionador' or k == 'bloque' for k in kinds):
        props.append({'name': 'collides', 'type': 'bool', 'value': True})
    if not props:
        props.append({'name': 'collides', 'type': 'bool', 'value': True})
    return props


def convert_tmx_to_json(tmx_path: Path) -> tuple[dict, list[tuple[Path, str]]]:
    tree = ET.parse(tmx_path)
    root = tree.getroot()

    width = int(root.attrib['width'])
    height = int(root.attrib['height'])
    tilewidth = int(root.attrib['tilewidth'])
    tileheight = int(root.attrib['tileheight'])

    tilesets_json = []
    tileset_copies: list[tuple[Path, str]] = []

    for ts in root.findall('tileset'):
        name = ts.attrib['name']
        img = ts.find('image')
        if img is None:
            continue
        src_rel = img.attrib['source']
        src_abs = (tmx_path.parent / src_rel).resolve()
        out_name = TILESET_FILE_MAP.get(name, f'{name}.png')
        tileset_copies.append((src_abs, out_name))

        tiles_meta = []
        for tile in ts.findall('tile'):
            props = parse_properties(tile.find('properties'))
            props.extend(classify_tile_collision(tile))
            if props:
                tiles_meta.append({
                    'id': int(tile.attrib['id']),
                    'properties': props,
                })

        ts_entry = {
            'columns': int(ts.attrib['columns']),
            'firstgid': int(ts.attrib['firstgid']),
            'image': f'tilesets/{out_name}',
            'imageheight': int(img.attrib['height']),
            'imagewidth': int(img.attrib['width']),
            'margin': int(ts.attrib.get('margin', 0)),
            'name': name,
            'spacing': int(ts.attrib.get('spacing', 0)),
            'tilecount': int(ts.attrib['tilecount']),
            'tileheight': int(ts.attrib['tileheight']),
            'tilewidth': int(ts.attrib['tilewidth']),
        }
        if tiles_meta:
            ts_entry['tiles'] = tiles_meta
        tilesets_json.append(ts_entry)

    layers_json = []
    for child in root:
        if child.tag == 'layer':
            data_elem = child.find('data')
            raw_text = (data_elem.text or '').strip() if data_elem is not None else ''
            data = [
                int(tok)
                for line in raw_text.splitlines()
                for tok in line.strip().rstrip(',').split(',')
                if tok.strip()
            ]
            layer_entry = {
                'data': data,
                'height': int(child.attrib['height']),
                'id': int(child.attrib['id']),
                'name': child.attrib['name'],
                'opacity': float(child.attrib.get('opacity', 1)),
                'type': 'tilelayer',
                'visible': child.attrib.get('visible', '1') != '0',
                'width': int(child.attrib['width']),
                'x': 0,
                'y': 0,
            }
            layers_json.append(layer_entry)
        elif child.tag == 'objectgroup':
            objects = []
            for o in child.findall('object'):
                obj_entry = {
                    'height': float(o.attrib.get('height', 0)),
                    'id': int(o.attrib['id']),
                    'name': o.attrib.get('name', ''),
                    'point': o.find('point') is not None,
                    'rotation': float(o.attrib.get('rotation', 0)),
                    'type': o.attrib.get('type', ''),
                    'visible': o.attrib.get('visible', '1') != '0',
                    'width': float(o.attrib.get('width', 0)),
                    'x': float(o.attrib.get('x', 0)),
                    'y': float(o.attrib.get('y', 0)),
                }
                props = parse_properties(o.find('properties'))
                if props:
                    obj_entry['properties'] = props
                objects.append(obj_entry)
            layers_json.append({
                'draworder': child.attrib.get('draworder', 'topdown'),
                'id': int(child.attrib['id']),
                'name': child.attrib['name'],
                'objects': objects,
                'opacity': float(child.attrib.get('opacity', 1)),
                'type': 'objectgroup',
                'visible': child.attrib.get('visible', '1') != '0',
                'x': 0,
                'y': 0,
            })

    map_json = {
        'compressionlevel': -1,
        'height': height,
        'infinite': False,
        'layers': layers_json,
        'nextlayerid': int(root.attrib.get('nextlayerid', len(layers_json) + 1)),
        'nextobjectid': int(root.attrib.get('nextobjectid', 1)),
        'orientation': root.attrib.get('orientation', 'orthogonal'),
        'renderorder': root.attrib.get('renderorder', 'right-down'),
        'tiledversion': root.attrib.get('tiledversion', '1.10'),
        'tileheight': tileheight,
        'tilesets': tilesets_json,
        'tilewidth': tilewidth,
        'type': 'map',
        'version': '1.10',
        'width': width,
    }
    return map_json, tileset_copies


def main() -> None:
    MAPS_OUT.mkdir(parents=True, exist_ok=True)
    TILESETS_OUT.mkdir(parents=True, exist_ok=True)
    FONTS_OUT.mkdir(parents=True, exist_ok=True)
    KEYS_OUT.mkdir(parents=True, exist_ok=True)

    # 1. Convertir mapa TMX -> JSON de Tiled
    map_json, tileset_copies = convert_tmx_to_json(TMX_PATH)
    out_json = MAPS_OUT / 'epilepsia.json'
    out_json.write_text(json.dumps(map_json, separators=(',', ':')), encoding='utf-8')
    print(f'[OK] Mapa exportado: {out_json.relative_to(ROOT)} ({out_json.stat().st_size:,} bytes)')

    obj_layers = [l for l in map_json['layers'] if l['type'] == 'objectgroup']
    if obj_layers:
        total_objs = sum(len(l['objects']) for l in obj_layers)
        print(f'     Capas de objetos encontradas: {len(obj_layers)} ({total_objs} objetos)')
    else:
        print('     Aviso: epilepsia.tmx no contiene capas de objetos (se usarán posiciones por defecto).')

    # 2. Copiar tilesets
    for src, dst_name in tileset_copies:
        dst = TILESETS_OUT / dst_name
        shutil.copy2(src, dst)
        print(f'[OK] Tileset: {dst.relative_to(ROOT)}')

    # 3. Copiar fuente BoldPixels.ttf
    if FONT_SRC.exists():
        dst_font = FONTS_OUT / 'BoldPixels.ttf'
        shutil.copy2(FONT_SRC, dst_font)
        print(f'[OK] Fuente: {dst_font.relative_to(ROOT)}')

    # 4. Copiar iconos de teclado
    copied_keys = 0
    for dst_name, src_name in KEY_FILES.items():
        src = KEYS_SRC / src_name
        if not src.exists():
            print(f'[WARN] Tecla no encontrada: {src}')
            continue
        shutil.copy2(src, KEYS_OUT / dst_name)
        copied_keys += 1
    print(f'[OK] Iconos de teclado copiados: {copied_keys} -> {KEYS_OUT.relative_to(ROOT)}')


if __name__ == '__main__':
    main()
