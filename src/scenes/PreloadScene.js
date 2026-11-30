import Phaser from 'phaser';
import { GAME_WIDTH, GAME_HEIGHT } from '../config/balance.js';
import { PLAYER_SHEETS, PLAYER_ANIMS } from '../config/playerSprites.js';
import {
  WORLD_IMAGES,
  UI_IMAGES,
  SYMPTOM_IMAGES,
  UI_SHEETS,
  TILEMAPS,
  TILESET_IMAGES,
  KEY_IMAGES,
  MUSIC_TRACKS,
  FONT_FAMILY
} from '../config/art.js';

export default class PreloadScene extends Phaser.Scene {
  constructor() {
    super('PreloadScene');
  }

  preload() {
    // Barra de carga simple
    const w = 300;
    const x = (GAME_WIDTH - w) / 2;
    const y = GAME_HEIGHT / 2;
    const bg = this.add.rectangle(x, y, w, 12, 0x333333).setOrigin(0, 0.5);
    const bar = this.add.rectangle(x, y, 0, 12, 0x00ffcc).setOrigin(0, 0.5);
    this.add.text(GAME_WIDTH / 2, y - 30, 'Cargando...', {
      fontFamily: FONT_FAMILY,
      fontSize: '18px',
      color: '#ffffff'
    }).setOrigin(0.5);
    this.load.on('progress', (p) => { bar.width = w * p; });
    this.load.once('complete', () => { bg.destroy(); bar.destroy(); });

    for (const s of Object.values(PLAYER_SHEETS)) {
      this.load.spritesheet(s.key, s.url, { frameWidth: s.frame, frameHeight: s.frame });
    }
    for (const [key, url] of Object.entries(WORLD_IMAGES)) {
      this.load.image(key, url);
    }
    for (const [key, url] of Object.entries(UI_IMAGES)) {
      this.load.image(key, url);
    }
    for (const [key, url] of Object.entries(SYMPTOM_IMAGES)) {
      this.load.image(key, url);
    }
    for (const [key, s] of Object.entries(UI_SHEETS)) {
      this.load.spritesheet(key, s.url, { frameWidth: s.frameWidth, frameHeight: s.frameHeight });
    }
    for (const [key, s] of Object.entries(KEY_IMAGES)) {
      this.load.spritesheet(key, s.url, { frameWidth: s.frameWidth, frameHeight: s.frameHeight });
    }
    for (const [key, ts] of Object.entries(TILESET_IMAGES)) {
      this.load.image(key, ts.url);
    }
    for (const [key, url] of Object.entries(TILEMAPS)) {
      this.load.tilemapTiledJSON(key, url);
    }
    for (const [key, url] of Object.entries(MUSIC_TRACKS)) {
      this.load.audio(key, url);
    }
  }

  async create() {
    for (const a of PLAYER_ANIMS) {
      this.anims.create({
        key: a.key,
        frames: this.anims.generateFrameNumbers(a.sheet, { frames: a.frames }),
        frameRate: a.fps,
        repeat: a.repeat
      });
    }

    // Esperar a que BoldPixels esté lista antes de dibujar los textos del menú
    if (document.fonts && document.fonts.load) {
      try {
        await Promise.race([
          document.fonts.load('16px BoldPixels'),
          new Promise((resolve) => setTimeout(resolve, 1000))
        ]);
      } catch {
        // Fallback silencioso a monospace
      }
    }

    this.scene.start('MenuScene');
  }
}
