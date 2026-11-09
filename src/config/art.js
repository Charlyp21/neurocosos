// Texturas del mundo extraídas de "City Mega Pack" (GrafxKid, dominio público)
// con scripts/extract_city_mega.py. Viven en public/assets/ y se cargan por URL.

// Escala entera a la que se dibuja todo el pixel art (16 px nativos -> 32 px)
export const PIXEL_SCALE = 2;

export const WORLD_IMAGES = {
  bg_cielo: 'assets/backgrounds/bg_cielo.png', // 1600x320, opaco
  bg_lejos: 'assets/backgrounds/bg_lejos.png', // 1600x268
  bg_cerca: 'assets/backgrounds/bg_cerca.png', // 1600x111
  ground_grass: 'assets/tilesets/ground_grass.png', // 16x16
  ground_sidewalk: 'assets/tilesets/ground_sidewalk.png', // 64x16
  platform_left: 'assets/tilesets/platform_left.png', // 32x16
  platform_mid: 'assets/tilesets/platform_mid.png', // 16x16
  platform_right: 'assets/tilesets/platform_right.png' // 32x16
};

// Capas de parallax (de atrás hacia adelante). `bottom` = borde inferior de la
// capa en pantalla (px de juego); `factor` = cuánto se mueve respecto a la cámara.
export const PARALLAX = [
  { key: 'bg_cielo', factor: 0.1, bottom: 540 },
  { key: 'bg_lejos', factor: 0.3, bottom: 540 },
  { key: 'bg_cerca', factor: 0.6, bottom: 540 - 32 }
];

// Textura del suelo por zona (solo visual; la colisión es una sola pieza)
export const GROUND_BY_ZONE = {
  casa: 'ground_grass',
  default: 'ground_sidewalk'
};
