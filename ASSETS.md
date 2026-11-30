# Neurocosos – Lista de assets

Marcar `[x]` cuando el archivo ya esté en su carpeta. Todo va dentro de `public/assets/` (Vite lo sirve tal cual; el código lo carga como `assets/...`).

## Convenciones generales

- **Formato:** PNG con transparencia (sprites/tiles), `.ogg` (audio; opcional `.mp3` de respaldo para Safari).
- **Pixel art:** sin suavizado ni escalado fraccionario (`pixelArt: true`, `roundPixels: true`). Arte nativo en **16×16 px**, dibujado a escala **×2** (`PIXEL_SCALE = 2` en `src/config/art.js`) → 32×32 px en pantalla (en 960×540 se ven 30×17 tiles).
- **Nombres:** `minusculas_con_guiones_bajos`, sin espacios ni acentos.
- **Hojas de sprites (spritesheet):** frames del mismo tamaño en una cuadrícula, sin espacio entre frames.
- **Licencias:** por cada recurso externo, anotar autor, URL y licencia en `CREDITS.md`.
- **Presupuesto:** Nivel 1 completo < 5 MB.

## Estructura de carpetas

```
public/assets/
  sprites/
    player.png             # Spritesheet 64x64 (32 frames: idle, run, jump, fall, land, damage, death)
  tilesets/
    city_street_1/         # Tilesets limpios (16x16, sin banner) listos para Tiled
    city_street_2/         # Tilesets limpios (16x16, sin banner) listos para Tiled
    hospital/              # Tilesets limpios (16x16, sin banner) listos para Tiled
    test_level/            # Piezas individuales para el nivel de prueba actual
  backgrounds/
    bg_sky.png             # Cielo diurno + sol + nubes (480x270, ×2 = 960x540)
    bg_far.png             # Edificios lejanos (480x144)
    bg_near.png            # Edificios intermedios (480x112)
  maps/                    # .json exportados de Tiled (ej. nivel1.json)
  ui/                      # Iconos y elementos de HUD
  audio/
    music/
    sfx/
```

---

## Fase 2 – Jugador y mundo (Mucho Pixels – BLUE Pack Series)

> **Script de preparación:** `python3 scripts/prepare_muchopixel.py`
> - Limpia y alinea a cuadrícula **16×16** todos los tilesets de `src/assets/muchopixel/` (quitando el banner azul inferior) y los deja en `public/assets/tilesets/`.
> - Genera `public/assets/sprites/player.png` (se puede cambiar personaje/ropa con `--genero Female|Male --personaje 1|2|3 --ropa 1|2|3`; `--lista` muestra opciones).
> - Compone el parallax diurno en `public/assets/backgrounds/` y extrae las piezas de `tilesets/test_level/`.

### Sprites (`sprites/`)

| ✔ | Archivo | Tamaño frame | Frames | Notas |
|---|---|---|---|---|
| [x] | `player.png` | 64×64 (Mucho Pixels) | `idle` (8), `run` (8), `jump` (2), `fall` (2), `land` (2), `damage` (2), `death` (8) | Una sola fila de 32 frames (2048×64). Configurado en `src/config/playerSprites.js`. |
| [ ] | `pill.png` | 16×16 | 1–4 (brillo/flotar) | Pastilla coleccionable (aún procedural en `proceduralTextures.js`). |
| [x] | `tilesets/test_level/goal_door.png` | 112×64 | 1 | Fachada con puerta doble (meta provisional del nivel de prueba). |

### Tilesets listos para Tiled (`tilesets/`)

| ✔ | Carpeta | Tamaño tile | Contenido |
|---|---|---|---|
| [x] | `tilesets/city_street_1/` | 16×16 | `tilemap_all.png`, `buildings.png`, `doors_windows.png`, `props.png`, `vegetation.png`, `background.png`, `shadows.png` |
| [x] | `tilesets/city_street_2/` | 16×16 | `tilemap_all.png`, `buildings.png`, `shops.png`, `street_decoration.png`, `subway.png`, `subway_entrance.png`, `beach.png`, `background.png` |
| [x] | `tilesets/hospital/` | 16×16 | `tilemap_all.png`, `exteriors.png`, `background_walls.png`, `waiting_area_lobby.png`, `doctors_office.png`, `patient_room.png`, `radiology.png`, `bathroom_lockers.png`, `background.png`, `shadows.png` |

### Fondos (`backgrounds/`)

Parallax diurno (tileables en horizontal, dibujados a ×2):

| ✔ | Archivo | Tamaño nativo | Notas |
|---|---|---|---|
| [x] | `bg_sky.png` | 480×270 | Cielo + sol + nubes, factor 0.05. |
| [x] | `bg_far.png` | 480×144 | Siluetas de edificios lejanos, factor 0.20. |
| [x] | `bg_near.png` | 480×112 | Edificios intermedios con ventanas, factor 0.45. |

### Guía rápida para crear mapas en Tiled (`maps/nivel1.json`)

1. **Nuevo mapa:** Orientación *Ortogonal*, tamaño de tile **16×16 px**, altura recomendada **17 tiles** (17 × 16 × 2 = 544 px ≈ 540 px de pantalla) y el ancho que necesites (ej. 375 tiles = 12000 px en juego).
2. **Añadir tilesets:** Usar directamente los PNG limpios de `public/assets/tilesets/city_street_1/`, `city_street_2/` y `hospital/` (puedes usar `tilemap_all.png` de cada pack o las hojas por categoría) con **Tile width = 16, Tile height = 16**, **Incrustar en el mapa (Embed in map)** activado para que Phaser cargue un solo `.json`.
3. **Capas recomendadas (en este orden de abajo hacia arriba):**
   - `fondo` (Tile Layer): edificios, ventanas, árboles, decoración sin colisión.
   - `colision` (Tile Layer): suelo y plataformas sólidas (marcar propiedad booleana `collides = true` en los tiles sólidos, o todo tile colocado en esta capa será sólido).
   - `frente` (Tile Layer, opcional): detalles que pasan por delante del jugador (barandales, ramas, sombras).
   - `objetos` (Object Layer):
     - Puntos con `type`: `spawn`, `pill`, `pill_doble`, `goal`, `checkpoint`, `hazard_car`.
     - Rectángulos con `type`: `zone` y propiedad `id` (`casa`, `calle`, `avenida`, `gente`, `escuela`).
4. **Exportar:** Guardar como JSON en `public/assets/maps/nivel1.json` (formato de capas *CSV* o *Base64 sin comprimir*).

---

## Fase 3 – Pastillas y obstáculos (más adelante)

| ✔ | Archivo | Carpeta | Tamaño frame | Notas |
|---|---|---|---|---|
| [ ] | `pill_doble.png` | sprites | 16×16 | Dosis doble (otro color). |
| [x] | `prop_car.png` / `prop_ambulance.png` | tilesets/test_level | 126×36 / 160×60 | Ya extraídos de Mucho Pixels (listos para convertir en obstáculos móviles). |
| [ ] | `particula_pastilla.png` | sprites | 8×8 | Destello al recoger. |

## Fase 5 – UI (más adelante)

| ✔ | Archivo | Carpeta | Notas |
|---|---|---|---|
| [ ] | `barra_marco.png` | ui | Marco de la barra de concentración (opcional; hoy se dibuja por código). |
| [ ] | `iconos_estado.png` | ui | 16×16 ×N: pastilla, advertencia, calavera, cerebro. |
| [ ] | `botones_tactiles.png` | ui | Izquierda, derecha, salto (64×64 c/u). |
| [ ] | Fuente pixel (`.ttf`/`.woff2`) | ui | Con soporte de acentos y ñ (ej. "Press Start 2P", "Silkscreen", licencia OFL). |

## Fase 6 – Audio (más adelante)

### Música (`audio/music/`)
- [ ] `musica_nivel1.ogg` – loop, ambiente tranquilo/urbano.
- [ ] `musica_menu.ogg` – opcional.

### SFX (`audio/sfx/`) – cortos, < 100 KB c/u
- [ ] `pastilla.ogg`
- [ ] `salto.ogg`
- [ ] `aterrizaje.ogg` (opcional)
- [ ] `aura.ogg` (advertencia previa a crisis)
- [ ] `crisis.ogg`
- [ ] `golpe.ogg` (choque con obstáculo)
- [ ] `derrota.ogg`
- [ ] `victoria.ogg`
