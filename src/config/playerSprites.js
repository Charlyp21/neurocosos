// Spritesheet del jugador generado por scripts/prepare_muchopixel.py a partir de
// Mucho Pixels "Character Animation Asset Pack v1.0".
// Frames de 64x64 en una sola fila con orden fijo:
//   0..7   idle (8)
//   8..15  run (8)
//   16..17 jump (2)
//   18..19 fall (2)
//   20..21 land (2)
//   22..23 damage (2)
//   24..31 death (8)
export const PLAYER_SHEETS = {
  player: { key: 'player', url: 'assets/sprites/player.png', frame: 64 }
};

export const PLAYER_ANIMS = [
  { key: 'idle', sheet: 'player', frames: [0, 1, 2, 3, 4, 5, 6, 7], fps: 8, repeat: -1 },
  { key: 'run', sheet: 'player', frames: [8, 9, 10, 11, 12, 13, 14, 15], fps: 12, repeat: -1 },
  { key: 'jump', sheet: 'player', frames: [16, 17], fps: 8, repeat: 0 },
  { key: 'fall', sheet: 'player', frames: [18, 19], fps: 8, repeat: -1 },
  { key: 'land', sheet: 'player', frames: [20, 21], fps: 10, repeat: 0 },
  { key: 'damage', sheet: 'player', frames: [22, 23], fps: 8, repeat: 0 },
  { key: 'death', sheet: 'player', frames: [24, 25, 26, 27, 28, 29, 30, 31], fps: 8, repeat: 0 }
];

// Textura/frame inicial del sprite
export const PLAYER_DEFAULT = { key: 'player', frame: 0 };

// Dentro del frame de 64x64 el personaje ocupa aprox. x 25-41, y 17-48
// (pies exactos en y = 48). El cuerpo de colisión se centra en el torso.
export const PLAYER_BODY = { width: 12, height: 28, offsetX: 26, offsetY: 20 };

// Escala entera para mantener el pixel art nítido (tiles 16px -> 32px)
export const PLAYER_SCALE = 2;
