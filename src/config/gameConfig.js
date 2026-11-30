import Phaser from 'phaser';
import PreloadScene from '../scenes/PreloadScene.js';
import MenuScene from '../scenes/MenuScene.js';
import InfoScene from '../scenes/InfoScene.js';
import GameScene from '../scenes/GameScene.js';
import { PLAYER, GAME_WIDTH, GAME_HEIGHT } from './balance.js';

export default {
  type: Phaser.AUTO,
  parent: 'app',
  width: GAME_WIDTH,
  height: GAME_HEIGHT,
  backgroundColor: '#050505',
  pixelArt: true,
  roundPixels: true,
  powerPreference: 'high-performance',
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH
  },
  physics: {
    default: 'arcade',
    arcade: {
      gravity: { y: PLAYER.gravity },
      debug: false
    }
  },
  scene: [PreloadScene, MenuScene, InfoScene, GameScene]
};
