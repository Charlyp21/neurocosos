// Texturas del mundo generadas por scripts/prepare_muchopixel.py a partir de
// los packs de Mucho Pixels (BLUE Pack Series: City Street 1, City Street 2 y Hospital).
// Viven en public/assets/ y se cargan por URL.

// Escala entera a la que se dibuja todo el pixel art (16 px nativos -> 32 px)
export const PIXEL_SCALE = 2;

// Ancho nativo (px) de las piezas laterales de plataforma flotante
export const PLATFORM_CAP_WIDTH = 16;

export const WORLD_IMAGES = {
  // Fondos parallax (compuestos con los elementos de día de Mucho Pixels)
  bg_sky: 'assets/backgrounds/bg_sky.png', // 480x270, opaco
  bg_far: 'assets/backgrounds/bg_far.png', // 480x144
  bg_near: 'assets/backgrounds/bg_near.png', // 480x112

  // Suelos y plataformas para el nivel de prueba (mientras se crean los mapas en Tiled)
  ground_sidewalk: 'assets/tilesets/test_level/ground_sidewalk.png', // 48x16
  ground_asphalt: 'assets/tilesets/test_level/ground_asphalt.png', // 48x16
  ground_brick: 'assets/tilesets/test_level/ground_brick.png', // 48x16
  platform_left: 'assets/tilesets/test_level/platform_left.png', // 16x16
  platform_mid: 'assets/tilesets/test_level/platform_mid.png', // 16x16
  platform_right: 'assets/tilesets/test_level/platform_right.png', // 16x16

  // Decoración ambiental del nivel de prueba
  prop_tree: 'assets/tilesets/test_level/prop_tree.png',
  prop_bush: 'assets/tilesets/test_level/prop_bush.png',
  prop_pot_tree: 'assets/tilesets/test_level/prop_pot_tree.png',
  prop_lamp: 'assets/tilesets/test_level/prop_lamp.png',
  prop_bench: 'assets/tilesets/test_level/prop_bench.png',
  prop_stop: 'assets/tilesets/test_level/prop_stop.png',
  prop_hydrant: 'assets/tilesets/test_level/prop_hydrant.png',
  prop_hotdog: 'assets/tilesets/test_level/prop_hotdog.png',
  prop_bus_stop: 'assets/tilesets/test_level/prop_bus_stop.png',
  prop_car: 'assets/tilesets/test_level/prop_car.png',
  prop_ambulance: 'assets/tilesets/test_level/prop_ambulance.png',

  // Entrada de la meta provisional
  goal_door: 'assets/tilesets/test_level/goal_door.png'
};

// Fuente principal de pixel art (cargada via @font-face desde src/utils/BoldPixels.ttf)
export const FONT_FAMILY = 'BoldPixels, monospace';

// Mapas de Tiled (generados por scripts/prepare_map.py)
export const TILEMAPS = {
  epilepsia: 'assets/maps/epilepsia.json'
};

// Tilesets usados por el mapa de Tiled (clave Phaser -> { tiledName, url })
export const TILESET_IMAGES = {
  ts_cs1: { tiledName: 'cs-1', url: 'assets/maps/tilesets/cs_1.png' },
  ts_cs2: { tiledName: 'cs-2', url: 'assets/maps/tilesets/cs_2.png' },
  ts_props_mexas: { tiledName: 'mp_cs_props_mexas', url: 'assets/maps/tilesets/props_mexas.png' },
  ts_hospital: { tiledName: 'tilemap_all', url: 'assets/maps/tilesets/hospital.png' }
};

// Iconos de teclas (spritesheets de 2 frames: 0 = normal, 1 = presionada)
export const KEY_IMAGES = {
  key_left: { url: 'assets/ui/keys/key_left.png', frameWidth: 16, frameHeight: 16 },
  key_right: { url: 'assets/ui/keys/key_right.png', frameWidth: 16, frameHeight: 16 },
  key_up: { url: 'assets/ui/keys/key_up.png', frameWidth: 16, frameHeight: 16 },
  key_down: { url: 'assets/ui/keys/key_down.png', frameWidth: 16, frameHeight: 16 },
  key_space: { url: 'assets/ui/keys/key_space.png', frameWidth: 48, frameHeight: 16 },
  key_w: { url: 'assets/ui/keys/key_w.png', frameWidth: 16, frameHeight: 16 },
  key_a: { url: 'assets/ui/keys/key_a.png', frameWidth: 16, frameHeight: 16 },
  key_s: { url: 'assets/ui/keys/key_s.png', frameWidth: 16, frameHeight: 16 },
  key_d: { url: 'assets/ui/keys/key_d.png', frameWidth: 16, frameHeight: 16 },
  key_r: { url: 'assets/ui/keys/key_r.png', frameWidth: 16, frameHeight: 16 },
  key_esc: { url: 'assets/ui/keys/key_esc.png', frameWidth: 40, frameHeight: 16 },
  key_enter: { url: 'assets/ui/keys/key_enter.png', frameWidth: 48, frameHeight: 16 }
};

// Música de fondo (en public/assets/audio/music/)
export const MUSIC_TRACKS = {
  bgm_menu: 'assets/audio/music/coffee_at_the_plaza.mp3',
  bgm_level1: 'assets/audio/music/zocalo_run.mp3'
};

// Assets de la UI de inicio y controles (preparados por scripts/prepare_ui.py)
export const UI_IMAGES = {
  menu_bg: 'assets/ui/menu_bg.jpg',
  menu_logo: 'assets/ui/menu_logo.png',
  ui_panel_tile: 'assets/ui/ui_panel_tile.png'
};

// Assets PNG pixel-art variados para síntomas y NPCs (scripts/prepare_symptom_assets.py)
export const SYMPTOM_IMAGES = {
  thought_cloud: 'assets/ui/symptoms/thought_cloud.png',
  thought_jagged: 'assets/ui/symptoms/thought_jagged.png',
  thought_card: 'assets/ui/symptoms/thought_card.png',
  sym_eye: 'assets/ui/symptoms/sym_eye.png',
  sym_alert: 'assets/ui/symptoms/sym_alert.png',
  sym_heart: 'assets/ui/symptoms/sym_heart.png',
  sym_sound_wave: 'assets/ui/symptoms/sym_sound_wave.png',
  sym_freeze: 'assets/ui/symptoms/sym_freeze.png',
  sym_sweat: 'assets/ui/symptoms/sym_sweat.png',
  sym_zzz: 'assets/ui/symptoms/sym_zzz.png',
  npc_1: 'assets/sprites/npc_1.png',
  npc_2: 'assets/sprites/npc_2.png',
  npc_3: 'assets/sprites/npc_3.png'
};

export const UI_SHEETS = {
  ui_buttons: { url: 'assets/ui/ui_buttons.png', frameWidth: 48, frameHeight: 32 },
  ui_panels: { url: 'assets/ui/ui_panels.png', frameWidth: 48, frameHeight: 48 },
  ui_icons: { url: 'assets/ui/ui_icons.png', frameWidth: 16, frameHeight: 16 },
  ui_bars: { url: 'assets/ui/ui_bars.png', frameWidth: 48, frameHeight: 16 }
};

// Capas de parallax (de atrás hacia adelante). `bottom` = borde inferior de la
// capa en pantalla (px de juego); `factor` = cuánto se mueve respecto a la cámara.
export const PARALLAX = [
  { key: 'bg_sky', factor: 0.05, bottom: 540 },
  { key: 'bg_far', factor: 0.2, bottom: 540 - 32 },
  { key: 'bg_near', factor: 0.45, bottom: 540 - 32 }
];

// Textura del suelo por zona (solo visual; la colisión es una sola pieza)
export const GROUND_BY_ZONE = {
  casa: 'ground_brick',
  calle: 'ground_sidewalk',
  avenida: 'ground_asphalt',
  gente: 'ground_sidewalk',
  escuela: 'ground_brick',
  default: 'ground_sidewalk'
};

// Props decorativos que se distribuyen sobre el suelo en cada zona del nivel de prueba
export const PROPS_BY_ZONE = {
  casa: ['prop_tree', 'prop_bush', 'prop_bench', 'prop_pot_tree'],
  calle: ['prop_lamp', 'prop_bench', 'prop_hydrant', 'prop_stop', 'prop_tree'],
  avenida: ['prop_car', 'prop_lamp', 'prop_bus_stop', 'prop_stop'],
  gente: ['prop_hotdog', 'prop_bench', 'prop_pot_tree', 'prop_lamp', 'prop_bus_stop'],
  escuela: ['prop_tree', 'prop_bench', 'prop_pot_tree', 'prop_ambulance']
};
