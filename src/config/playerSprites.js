// Spritesheet del jugador generado por scripts/extract_city_mega.py a partir de
// "City Mega Pack" (GrafxKid, dominio público). Frames de 32x32 en una fila,
// siempre en este orden (sin importar el personaje elegido en el script):
//   0 idle · 1 parpadeo · 2 paso A · 3 paso B · 4 salto/caída
export const PLAYER_SHEETS = {
  player: { key: 'player', url: 'assets/sprites/player.png', frame: 32 }
};

export const PLAYER_ANIMS = [
  // Parpadeo ocasional: el frame 0 se repite para alargar la pausa
  { key: 'idle', sheet: 'player', frames: [0, 0, 0, 0, 0, 0, 0, 0, 1], fps: 6, repeat: -1 },
  { key: 'run', sheet: 'player', frames: [2, 0, 3, 0], fps: 10, repeat: -1 },
  { key: 'jump', sheet: 'player', frames: [4], fps: 1, repeat: 0 },
  { key: 'fall', sheet: 'player', frames: [4], fps: 1, repeat: 0 }
];

// Textura/frame inicial del sprite
export const PLAYER_DEFAULT = { key: 'player', frame: 0 };

// Dentro del frame de 32x32 el personaje ocupa aprox. x 6-26, y 4-31
// (pies en y = 31). El cuerpo de colisión se ajusta al torso, sin la coleta.
export const PLAYER_BODY = { width: 12, height: 26, offsetX: 10, offsetY: 6 };
// Escala entera para mantener el pixel art nítido
export const PLAYER_SCALE = 2;
