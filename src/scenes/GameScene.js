import Phaser from 'phaser';
import Pharmacokinetics from '../systems/Pharmacokinetics.js';
import ConditionSystem, { GameState, LoseReason } from '../systems/ConditionSystem.js';
import InputController from '../systems/InputController.js';
import SymptomManager, { SymptomId } from '../systems/SymptomManager.js';
import SymptomAudio from '../systems/SymptomAudio.js';
import SymptomOverlay from '../effects/SymptomOverlay.js';
import SymptomEffects from '../effects/SymptomEffects.js';
import SymptomToast from '../effects/SymptomToast.js';
import Player from '../entities/Player.js';
import createProceduralTextures from '../utils/proceduralTextures.js';
import { playSceneMusic, playSad8BitTheme } from '../utils/music.js';
import {
  PILL_DOSE, MAX_DELTA_MS, GAME_WIDTH, GAME_HEIGHT, CAMERA
} from '../config/balance.js';
import {
  PIXEL_SCALE, PARALLAX, TILESET_IMAGES, FONT_FAMILY
} from '../config/art.js';

// Medidor de concentración plasmática (horizontal, parte inferior centrada)
const GAUGE = {
  cx: GAME_WIDTH / 2,
  y: GAME_HEIGHT - 20,
  scaleX: 7, // 48 * 7 = 336 px
  scaleY: 3, // 16 * 3 = 48 px (barra visible de 21 px de alto)
  innerX: GAME_WIDTH / 2 - (46 * 7) / 2, // 1 px de borde a cada lado en el sprite de 48 px
  innerWidth: 46 * 7, // 322 px
  innerHeight: 5 * 3, // 15 px (filas 5..9 del sprite)
  maxValue: 100
};
const STAMINA_BAR = { x: 20, y: 48, width: 120, height: 8 };

// Capas del tilemap de Tiled en orden de profundidad (atrás -> adelante)
const MAP_LAYERS = [
  { name: 'Detalles detras edificios', depth: -10, solid: true, oneWay: true },
  { name: 'Edificios', depth: -8, solid: true, oneWay: true },
  { name: 'detalles delante edificios', depth: -6, solid: true, oneWay: true },
  { name: 'piso', depth: -4, solid: true, oneWay: true },
  { name: 'sombras', depth: -3, solid: false, oneWay: false },
  { name: 'Plataformas', depth: -2, solid: true, oneWay: true }
];

// Definición visual de los tutoriales emergentes (tut 1 y tut 2)
const TUTORIAL_CONFIGS = {
  tut1: {
    title: 'MUÉVETE',
    subtitle: 'USA LAS FLECHAS',
    keys: ['key_left', 'key_right']
  },
  tut2: {
    title: 'SALTA',
    subtitle: 'ARRIBA O ESPACIO',
    keys: ['key_up', 'key_space']
  }
};

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function normalizeObjName(obj) {
  return `${obj.name || obj.type || ''}`.trim().toLowerCase().replace(/\s+/g, '');
}

function getTiledProp(obj, propName) {
  if (!obj || !Array.isArray(obj.properties)) return undefined;
  for (let i = 0; i < obj.properties.length; i++) {
    if (obj.properties[i].name === propName) return obj.properties[i].value;
  }
  return undefined;
}

export default class GameScene extends Phaser.Scene {
  constructor() {
    super('GameScene');
  }

  create() {
    createProceduralTextures(this);
    this.reducedEffects = Boolean(this.registry.get('reducedEffects'));
    this.returningToMenu = false;
    this.paused = false;
    this.introOpen = false;
    this.introModal = null;

    this.pk = new Pharmacokinetics();
    this.conditions = new ConditionSystem(this.pk);
    this.conditions.onEnd((state, reason) => this.onGameEnd(state, reason));
    this.symptomManager = new SymptomManager();

    this.lastGaugeValue = -1;
    this.lastStaminaValue = -1;
    this.debugTimer = 0;
    this.tutorialTriggers = [];
    this.npcs = [];
    this.soundSources = [];
    this.stressZones = [];
    this.lookAheadOffset = 0;

    // Objeto reutilizable de modificadores motores (cero asignaciones por frame)
    this._playerModifiers = {
      frozen: false,
      speedMultiplier: 1,
      restlessnessIntensity: 0,
      restlessnessFreq: 7.5,
      restlessnessMaxDriftRatio: 0.25,
      slipperyDamping: 0,
      staminaDrainMultiplier: 1,
      recoveryDurationMs: 1200,
      recoverySpeedMultiplier: 0.5,
      onExhausted: () => this.symptomAudio?.playPanting()
    };

    this.createBackground();
    this.createTiledWorld();
    this.createCamera();
    this.createHud();
    this.createSymptomSystems();

    this.inputController = new InputController(this, {
      onHudObjectCreated: (obj) => this.cameras.main.ignore(obj)
    });
    this.input.keyboard.on('keydown-R', () => {
      if (!this.introOpen) this.scene.restart();
    });
    this.input.keyboard.on('keydown-ESC', () => {
      if (this.introOpen) return;
      if (this.conditions.state !== GameState.PLAYING) {
        this.goToMenu();
        return;
      }
      this.togglePause();
    });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.cleanupSymptoms());
    this.events.once(Phaser.Scenes.Events.DESTROY, () => this.cleanupSymptoms());

    this.drawGauge();
    this.drawStaminaBar();
    this.bgm = playSceneMusic(this, 'bgm_level1', 0.45);
    this.symptomAudio.setMusic(this.bgm, 0.45);
    this.showIntroModal();

    if (!this.reducedEffects) {
      this.cameras.main.fadeIn(220, 0, 0, 0);
    }
  }

  // --- Construcción ---------------------------------------------------------

  pixelTiles(x, y, w, h, texture) {
    const s = PIXEL_SCALE;
    return this.add.tileSprite(x, y, Math.ceil(w / s), Math.ceil(h / s), texture)
      .setOrigin(0)
      .setScale(s)
      .setVertexRoundMode('fullAuto');
  }

  createBackground() {
    this.cameras.main.setBackgroundColor('#6cc0f2');
    this.layers = PARALLAX.map((layer, i) => {
      const h = this.textures.get(layer.key).getSourceImage().height * PIXEL_SCALE;
      const sprite = this.pixelTiles(0, layer.bottom - h, GAME_WIDTH, h, layer.key)
        .setScrollFactor(0)
        .setDepth(-30 + i);
      return { sprite, factor: layer.factor };
    });
  }

  createTiledWorld() {
    const map = this.add.tilemap('epilepsia');
    this.map = map;

    const tilesets = [];
    for (const [texKey, info] of Object.entries(TILESET_IMAGES)) {
      const ts = map.addTilesetImage(info.tiledName, texKey);
      if (ts) tilesets.push(ts);
    }

    const scale = PIXEL_SCALE;
    const worldWidth = map.widthInPixels * scale;
    const worldHeight = map.heightInPixels * scale;
    // Alinear el borde inferior del tilemap con GAME_HEIGHT (544 -> offset -4)
    const offsetY = GAME_HEIGHT - worldHeight;

    this.worldWidth = worldWidth;
    this.physics.world.setBounds(0, 0, worldWidth, GAME_HEIGHT);
    // Los tiles escalados miden 32 px; TILE_BIAS por defecto (16) provoca tunneling al caer
    this.physics.world.TILE_BIAS = 40;

    const collidableLayers = [];
    for (const cfg of MAP_LAYERS) {
      const layer = map.createLayer(cfg.name, tilesets, 0, offsetY);
      if (!layer) continue;
      layer.setScale(scale).setDepth(cfg.depth);

      let hasCollider = false;
      if (cfg.solid) {
        layer.setCollisionByProperty({ collides: true });
        hasCollider = true;
      }
      if (cfg.oneWay) {
        layer.forEachTile((tile) => {
          if (tile && tile.properties && tile.properties.oneWay && !tile.properties.collides) {
            // recalculateFaces = false para no anular caras superiores adyacentes
            tile.setCollision(false, false, true, false, false);
            tile.faceTop = true;
            tile.faceBottom = false;
            tile.faceLeft = false;
            tile.faceRight = false;
          }
        });
        hasCollider = true;
      }
      if (hasCollider) collidableLayers.push(layer);
    }

    // Extraer objetos del mapa (tut 1, tut 2, meta, spawn, pastillas, npcs, sound_source, stress_trigger)
    const mapObjects = this.extractMapObjects(map, scale, offsetY, collidableLayers);
    this.soundSources = mapObjects.soundSources;
    this.stressZones = mapObjects.stressZones;

    // Jugador
    this.player = new Player(this, mapObjects.spawn.x, mapObjects.spawn.y);
    this.player.setDepth(5);
    // Limitar velocidad terminal para impedir tunneling incluso en frames de 50 ms
    this.player.body.setMaxVelocityY(620);
    for (const layer of collidableLayers) {
      this.physics.add.collider(this.player, layer);
    }

    // NPCs ambientales para SYM_HYPERVIGILANCE
    this.createAmbientNpcs(mapObjects.npcs);

    // Pastillas coleccionables (del mapa o distribuidas a lo largo del recorrido)
    const pills = this.physics.add.group({ allowGravity: false, immovable: true });
    for (const p of mapObjects.pills) {
      pills.create(p.x, p.y, 'pill').setDepth(4);
    }
    this.physics.add.overlap(this.player, pills, (_player, pill) => {
      if (this.conditions.state !== GameState.PLAYING) return;
      pill.destroy();
      this.pk.administerDose(PILL_DOSE);
    });

    // Tutoriales emergentes (tut 1: flechas moverse, tut 2: saltar)
    this.createTutorialPopup('tut1', mapObjects.tut1);
    this.createTutorialPopup('tut2', mapObjects.tut2);

    // Meta (al llegar se gana el juego)
    this.createGoal(mapObjects.meta);
  }

  createAmbientNpcs(npcDefs) {
    const npcTextures = ['npc_1', 'npc_2', 'npc_3'];
    const alertTextures = ['sym_eye', 'sym_alert'];
    for (let i = 0; i < npcDefs.length; i++) {
      const def = npcDefs[i];
      const defaultFlipX = i % 2 === 1;
      const sprite = this.add.image(def.x, def.y, npcTextures[i % npcTextures.length])
        .setScale(1.45)
        .setOrigin(0.5, 1)
        .setFlipX(defaultFlipX)
        .setDepth(3);

      const alertIcon = this.add.image(def.x, def.y - 62, alertTextures[i % alertTextures.length])
        .setOrigin(0.5, 1)
        .setScale(1.15)
        .setDepth(24)
        .setVisible(false);

      this.npcs.push({
        sprite,
        alertIcon,
        defaultFlipX,
        height: 56
      });
    }
  }

  /**
   * Lee los objetos desde las capas de objetos del mapa de Tiled (si existen)
   * y completa con ubicaciones coherentes por defecto para tut 1, tut 2, meta y zonas de síntomas.
   */
  extractMapObjects(map, scale, offsetY, collidableLayers = []) {
    const tilePx = map.tileWidth * scale; // 32 px
    const groundY = 14 * tilePx + offsetY;

    const result = {
      spawn: { x: 5 * tilePx, y: groundY - 48 },
      tut1: null,
      tut2: null,
      meta: null,
      pills: [],
      npcs: [],
      soundSources: [],
      stressZones: []
    };

    const objectLayers = map.objects || [];
    for (const layer of objectLayers) {
      const layerKey = (layer.name || '').trim().toLowerCase();
      for (const obj of layer.objects || []) {
        const key = normalizeObjName(obj);
        const zoneType = getTiledProp(obj, 'zoneType');
        const w = Math.max((obj.width || 0) * scale, tilePx * 3);
        const h = Math.max((obj.height || 0) * scale, tilePx * 4);
        const x = obj.x * scale;
        const y = obj.y * scale + offsetY;
        const rect = {
          x,
          y,
          w,
          h,
          cx: x + w / 2,
          cy: y + h / 2
        };

        if (key === 'tut1' || key === 'tutorial1') {
          result.tut1 = rect;
        } else if (key === 'tut2' || key === 'tutorial2') {
          result.tut2 = rect;
        } else if (key === 'meta' || key === 'goal' || key === 'fin' || key === 'escuela') {
          result.meta = rect;
        } else if (key === 'spawn' || key === 'inicio' || key === 'player') {
          result.spawn = { x: rect.cx, y: rect.y };
        } else if (key === 'pill' || key === 'pastilla') {
          result.pills.push({ x: rect.cx, y: rect.cy });
        } else if (layerKey === 'npcs' || layerKey === 'npc' || key === 'npc' || key === 'peaton') {
          result.npcs.push({ x: rect.cx, y: y + (obj.height || 0) * scale || groundY });
        } else if (obj.type === 'sound_source' || key === 'sound_source' || key === 'soundsource') {
          result.soundSources.push({ x: rect.cx, y: rect.cy });
        } else if (zoneType === 'stress_trigger' || obj.type === 'stress_trigger' || key === 'stress_trigger') {
          result.stressZones.push(rect);
        }
      }
    }

    // Respaldos si el archivo TMX aún no tiene la capa de objetos guardada
    if (!result.tut1) {
      const w = 7 * tilePx;
      const h = 6 * tilePx;
      const x = 2 * tilePx;
      const y = groundY - h;
      result.tut1 = { x, y, w, h, cx: x + w / 2, cy: y + h / 2 };
    }
    if (!result.tut2) {
      const w = 7 * tilePx;
      const h = 6 * tilePx;
      const x = 13 * tilePx;
      const y = groundY - h;
      result.tut2 = { x, y, w, h, cx: x + w / 2, cy: y + h / 2 };
    }
    if (!result.meta) {
      const w = 5 * tilePx;
      const h = 7 * tilePx;
      const x = 689 * tilePx;
      const y = groundY - h;
      result.meta = { x, y, w, h, cx: x + w / 2, cy: y + h / 2 };
    }

    // Si el mapa aún no define pastillas, distribuir con mayor densidad y dificultad progresiva
    if (result.pills.length === 0) {
      const isSolidAt = (col, row) => {
        if (col < 0 || col >= map.width || row < 0 || row >= map.height) return false;
        for (const layer of collidableLayers) {
          const tile = layer.getTileAt(col, row);
          if (tile && tile.properties && tile.properties.collides) return true;
        }
        return false;
      };

      const findGroundRow = (col) => {
        for (let row = map.height - 1; row >= 2; row--) {
          if (isSolidAt(col, row) && !isSolidAt(col, row - 1)) return row;
        }
        return col < 178 ? 13 : 14;
      };

      const findPlatformRow = (col) => {
        for (let row = 3; row < map.height - 3; row++) {
          for (const layer of collidableLayers) {
            const tile = layer.getTileAt(col, row);
            if (tile && tile.properties && tile.properties.oneWay && !isSolidAt(col, row - 1)) {
              return row;
            }
          }
        }
        return null;
      };

      const addPillAt = (col, targetRow) => {
        let row = Math.max(2, Math.min(map.height - 2, targetRow));
        // Evitar que la pastilla quede dentro de un bloque sólido
        while (row > 2 && isSolidAt(col, Math.floor(row))) {
          row -= 1;
        }
        result.pills.push({ x: (col + 0.5) * tilePx, y: row * tilePx + offsetY });
      };

      let idx = 0;
      let col = 20;
      const endCol = map.width - 15;
      while (col < endCol) {
        const groundRow = findGroundRow(col);
        // Patrón variado: a ras de suelo (obliga a saltar para esquivar) o a altura de salto
        const high = idx % 3 === 1;
        addPillAt(col, high ? groundRow - 2.6 : groundRow - 1);

        // Pastilla extra sobre plataformas elevadas cuando existen en el tramo
        const platRow = findPlatformRow(col);
        if (platRow !== null && idx % 2 === 0) {
          addPillAt(col, platRow - 1);
        }

        // Pares cercanos a distinta altura para dificultar el control de sobredosis
        const pairFreq = col >= 460 ? 2 : 3;
        if (idx % pairFreq === 2 && col + 3 < endCol) {
          const pairCol = col + 3;
          const pairGround = findGroundRow(pairCol);
          addPillAt(pairCol, high ? pairGround - 1 : pairGround - 2.6);
        }

        // Densidad progresiva a lo largo del nivel (más exigente hacia el final)
        const step = col < 240 ? 14 : col < 460 ? 11 : 9;
        col += step;
        idx++;
      }
    }

    // Respaldos para NPCs, fuentes sonoras y zonas estresantes si Tiled aún no los define
    if (result.npcs.length === 0) {
      for (let col = 40; col < map.width - 30; col += 65) {
        result.npcs.push({ x: col * tilePx, y: groundY });
      }
    }
    if (result.soundSources.length === 0) {
      for (let col = 35; col < map.width - 25; col += 50) {
        result.soundSources.push({ x: col * tilePx, y: groundY - 72 });
      }
    }
    if (result.stressZones.length === 0) {
      for (let col = 55; col < map.width - 30; col += 85) {
        const w = 8 * tilePx;
        const h = 6 * tilePx;
        const x = col * tilePx;
        const y = groundY - h;
        result.stressZones.push({ x, y, w, h, cx: x + w / 2, cy: y + h / 2 });
      }
    }

    return result;
  }

  createTutorialPopup(id, zone) {
    const cfg = TUTORIAL_CONFIGS[id];
    if (!cfg || !zone) return;

    const baseY = Math.max(96, zone.y - 12);
    const container = this.add.container(zone.cx, baseY).setDepth(20).setAlpha(0);

    const title = this.add.text(0, -28, cfg.title, {
      fontFamily: FONT_FAMILY,
      fontSize: '16px',
      color: '#ffe6a7'
    }).setOrigin(0.5);

    const subtitle = this.add.text(0, 30, cfg.subtitle, {
      fontFamily: FONT_FAMILY,
      fontSize: '12px',
      color: '#d8d2ea'
    }).setOrigin(0.5);

    // Calcular layout dinámico según el ancho real de cada frame de tecla
    const keyScale = 1.5;
    const keyGap = 12;
    const keySprites = [];
    const widths = cfg.keys.map((k) => this.textures.getFrame(k, 0).width * keyScale);
    const totalKeysW = widths.reduce((sum, w) => sum + w, 0) + keyGap * Math.max(0, widths.length - 1);

    let cursorX = -totalKeysW / 2;
    for (let i = 0; i < cfg.keys.length; i++) {
      const w = widths[i];
      const sprite = this.add.image(cursorX + w / 2, 2, cfg.keys[i], 0)
        .setScale(keyScale)
        .setVertexRoundMode('fullAuto');
      keySprites.push(sprite);
      cursorX += w + keyGap;
    }

    // Tarjeta emergente pixel art ajustada al contenido
    const cardW = Math.ceil(Math.max(176, totalKeysW + 40, title.width + 32, subtitle.width + 32));
    const cardH = 88;
    const bg = this.add.graphics();
    bg.fillStyle(0x161224, 0.88);
    bg.fillRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 8);
    bg.lineStyle(2, 0xf2d194, 0.9);
    bg.strokeRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 8);
    // Pequeño indicador triangular hacia abajo
    bg.fillStyle(0x161224, 0.88);
    bg.fillTriangle(-7, cardH / 2, 7, cardH / 2, 0, cardH / 2 + 8);

    container.add([bg, title, ...keySprites, subtitle]);

    // Animación sutil de pulsación (alterna frame 0 <-> 1, sin destellos)
    if (!this.reducedEffects) {
      let step = 0;
      this.time.addEvent({
        delay: 520,
        loop: true,
        callback: () => {
          const activeIdx = step % keySprites.length;
          for (let i = 0; i < keySprites.length; i++) {
            keySprites[i].setFrame(i === activeIdx ? 1 : 0);
          }
          step += 1;
        }
      });
    }

    this.tutorialTriggers.push({
      left: zone.x - 24,
      right: zone.x + zone.w + 24,
      top: zone.y - 64,
      bottom: zone.y + zone.h + 64,
      container,
      baseY,
      active: false,
      tween: null
    });
  }

  createGoal(meta) {
    // Zona física de victoria
    const goalZone = this.add.zone(meta.cx, meta.cy, meta.w, meta.h);
    this.physics.add.existing(goalZone, true);
    this.physics.add.overlap(this.player, goalZone, () => this.conditions.win());

    // Indicador visual flotante de META centrado en la zona de colisión
    const markerX = goalZone.body.center.x;
    const markerY = goalZone.body.center.y;
    const marker = this.add.container(markerX, markerY).setDepth(18);
    const badge = this.add.graphics();
    badge.fillStyle(0x143824, 0.9);
    badge.fillRoundedRect(-44, -16, 88, 32, 6);
    badge.lineStyle(2, 0x55ff99, 1);
    badge.strokeRoundedRect(-44, -16, 88, 32, 6);
    const label = this.add.text(0, 0, 'META', {
      fontFamily: FONT_FAMILY,
      fontSize: '18px',
      color: '#7dffb3'
    }).setOrigin(0.5);
    marker.add([badge, label]);

    if (!this.reducedEffects) {
      this.tweens.add({
        targets: marker,
        y: { from: markerY - 4, to: markerY + 4 },
        duration: 1100,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut'
      });
    }
  }

  createCamera() {
    const cam = this.cameras.main;
    cam.setBounds(0, 0, this.worldWidth, GAME_HEIGHT);
    cam.startFollow(this.player, true, CAMERA.lerp, CAMERA.lerp);
    cam.setDeadzone(CAMERA.deadzoneW, CAMERA.deadzoneH);
    cam.on(Phaser.Cameras.Scene2D.Events.FOLLOW_UPDATE, () => this.updateParallax());
    this.cam = cam;

    // Cámara dedicada para HUD (inmune a temblor, rotación, viñetas y párpados)
    this.hudCam = this.cameras.add(0, 0, GAME_WIDTH, GAME_HEIGHT);
    this.hudCam.ignore(this.children.list);
  }

  /** Objeto de HUD: fijo a la pantalla, renderizado solo por hudCam. */
  hud(obj) {
    obj.setScrollFactor(0).setDepth(50);
    if (this.cameras?.main) this.cameras.main.ignore(obj);
    return obj;
  }

  createHud() {
    const style = { fontFamily: FONT_FAMILY };
    this.hud(this.add.text(20, 16, 'Nivel 1 · Ansiedad', {
      ...style,
      fontSize: '20px',
      color: '#ffe8c2',
      stroke: '#1b132b',
      strokeThickness: 4
    }));

    // Botón de pausa (abre el menú de pausa dentro del nivel)
    const pauseBtn = this.hud(this.add.container(GAME_WIDTH - 58, 34));
    const btnBg = this.add.image(0, 0, 'ui_buttons', 0)
      .setScale(1.8, 1.05)
      .setInteractive({ useHandCursor: true });
    const btnLabel = this.add.text(0, -1, 'PAUSA', {
      ...style,
      fontSize: '14px',
      color: '#5b2c2a'
    }).setOrigin(0.5);
    pauseBtn.add([btnBg, btnLabel]);
    btnBg.on('pointerdown', () => {
      btnBg.setFrame(1);
      btnLabel.y = 1;
    });
    btnBg.on('pointerout', () => {
      btnBg.setFrame(0);
      btnLabel.y = -1;
    });
    btnBg.on('pointerup', () => {
      btnBg.setFrame(0);
      btnLabel.y = -1;
      if (!this.introOpen && this.conditions.state === GameState.PLAYING) {
        this.togglePause();
      }
    });

    this.createPlasmaGauge(style);
    this.createPauseModal(style);
    this.staminaBar = this.hud(this.add.graphics());
  }

  createPauseModal(style) {
    const cx = GAME_WIDTH / 2;
    const cy = GAME_HEIGHT / 2;
    const modal = this.hud(this.add.container(0, 0)).setDepth(64).setVisible(false);

    const backdrop = this.add.rectangle(cx, cy, GAME_WIDTH, GAME_HEIGHT, 0x090714, 0.72)
      .setInteractive();
    backdrop.on('pointerup', () => this.togglePause(false));

    // ui_panels frame 0: área crema interior = 26/48 x 24/48 -> 680x440 da ~368x220 px útiles
    const panel = this.add.image(cx, cy, 'ui_panels', 0)
      .setDisplaySize(680, 440)
      .setInteractive();

    const title = this.add.text(cx, cy - 78, 'PAUSA', {
      ...style,
      fontSize: '26px',
      color: '#5b2c2a'
    }).setOrigin(0.5);

    const makeBtn = (y, text, onClick) => {
      const btn = this.add.container(cx, y);
      const bg = this.add.image(0, 0, 'ui_buttons', 0)
        .setScale(3.8, 1.35)
        .setInteractive({ useHandCursor: true });
      const label = this.add.text(0, -2, text, {
        ...style,
        fontSize: '15px',
        color: '#5b2c2a'
      }).setOrigin(0.5);
      btn.add([bg, label]);

      let pressed = false;
      const reset = () => {
        pressed = false;
        bg.setFrame(0);
        bg.clearTint();
        label.y = -2;
      };
      bg.on('pointerover', () => bg.setTint(0xfff5e4));
      bg.on('pointerout', reset);
      bg.on('pointerdown', () => {
        pressed = true;
        bg.setFrame(1);
        label.y = 1;
      });
      bg.on('pointerup', () => {
        if (!pressed) return;
        reset();
        onClick();
      });
      return btn;
    };

    const resumeBtn = makeBtn(cy - 22, 'CONTINUAR', () => this.togglePause(false));
    const restartBtn = makeBtn(cy + 28, 'REINICIAR', () => {
      this.paused = false;
      this.scene.restart();
    });
    const menuBtn = makeBtn(cy + 78, 'MENÚ PRINCIPAL', () => {
      this.paused = false;
      this.goToMenu();
    });

    modal.add([backdrop, panel, title, resumeBtn, restartBtn, menuBtn]);
    this.pauseModal = modal;
  }

  togglePause(forceState) {
    const next = typeof forceState === 'boolean' ? forceState : !this.paused;
    if (next === this.paused) return;
    this.paused = next;

    if (this.pauseModal) this.pauseModal.setVisible(next);
    if (this.symptomToast) this.symptomToast.setPaused(next);

    if (next) {
      this.physics.pause();
      if (this.bgm && this.bgm.isPlaying) this.bgm.pause();
    } else {
      this.physics.resume();
      if (this.bgm && this.bgm.isPaused) this.bgm.resume();
    }
  }

  createPlasmaGauge(style) {
    // Panel translúcido de respaldo para que la barra destaque sobre el mapa
    const cardW = 368;
    const cardH = 48;
    const cardY = GAME_HEIGHT - 30;
    const card = this.hud(this.add.graphics()).setDepth(50);
    card.fillStyle(0x120e20, 0.82);
    card.fillRoundedRect(GAUGE.cx - cardW / 2, cardY - cardH / 2, cardW, cardH, 8);
    card.lineStyle(2, 0xf2d194, 0.75);
    card.strokeRoundedRect(GAUGE.cx - cardW / 2, cardY - cardH / 2, cardW, cardH, 8);

    // Etiqueta izquierda y valor numérico a la derecha
    this.hud(this.add.text(GAUGE.cx - cardW / 2 + 16, cardY - 19, 'CONCENTRACIÓN PLASMÁTICA', {
      ...style,
      fontSize: '11px',
      color: '#ffe8c2'
    })).setDepth(51);

    this.gaugeValueText = this.hud(this.add.text(GAUGE.cx + cardW / 2 - 16, cardY - 19, '', {
      ...style,
      fontSize: '11px',
      color: '#66ff99'
    })).setOrigin(1, 0).setDepth(51);

    // Marco pixel-art de la barra (ui_bars frame 0)
    this.gaugeFrame = this.hud(this.add.image(GAUGE.cx, GAUGE.y, 'ui_bars', 0))
      .setScale(GAUGE.scaleX, GAUGE.scaleY)
      .setDepth(51);

    // Bandas de ventana terapéutica y zona tóxica dentro del canal
    this.gaugeZones = this.hud(this.add.graphics()).setDepth(52);

    // Relleno texturizado pixel-art (ui_bars frame 3, recortado dinámicamente)
    this.gaugeFill = this.hud(this.add.image(GAUGE.cx, GAUGE.y, 'ui_bars', 3))
      .setScale(GAUGE.scaleX, GAUGE.scaleY)
      .setDepth(53);

    // Marcas de umbral y aguja indicadora por encima del relleno
    this.gauge = this.hud(this.add.graphics()).setDepth(54);
  }

  createSymptomSystems() {
    this.symptomAudio = new SymptomAudio(this.symptomManager);
    this.symptomOverlay = new SymptomOverlay(this.game.canvas, this.symptomManager, {
      reducedEffects: this.reducedEffects
    });
    this.symptomEffects = new SymptomEffects(this, this.symptomManager, {
      npcs: this.npcs,
      soundSources: this.soundSources,
      stressZones: this.stressZones,
      reducedEffects: this.reducedEffects,
      onWorldObjectCreated: (obj) => {
        if (this.hudCam) this.hudCam.ignore(obj);
      }
    });
    this.symptomToast = new SymptomToast(this, this.symptomManager, {
      reducedEffects: this.reducedEffects,
      registerHud: (obj) => this.hud(obj)
    });
    this.symptomToast.setPaused(true);

    // Sincronizar estado inicial de síntomas con la concentración inicial
    this.symptomManager.update(this.pk.concentration, 0);
  }

  cleanupSymptoms() {
    if (this._onIntroKey) {
      this.input.keyboard.off('keydown-ENTER', this._onIntroKey);
      this.input.keyboard.off('keydown-SPACE', this._onIntroKey);
      this._onIntroKey = null;
    }
    if (this.symptomManager) this.symptomManager.reset();
    if (this.inputController) this.inputController.setInputLag(0);
    if (this.symptomAudio) {
      this.symptomAudio.destroy();
      this.symptomAudio = null;
    }
    if (this.symptomOverlay) {
      this.symptomOverlay.destroy();
      this.symptomOverlay = null;
    }
    if (this.symptomEffects) {
      this.symptomEffects.destroy();
      this.symptomEffects = null;
    }
    if (this.symptomToast) {
      this.symptomToast.destroy();
      this.symptomToast = null;
    }
  }

  // --- Bucle ----------------------------------------------------------------

  update(time, delta) {
    if (this.introOpen || this.paused || this.conditions.state !== GameState.PLAYING) return;
    const dt = Math.min(delta, MAX_DELTA_MS);

    // 1. Input (con posible input lag de SYM_SEDATION)
    this.applyInputSymptomModifiers();
    this.inputController.update(time);

    // 2. Física del jugador (con modificadores motores)
    this.updatePlayerModifiers();
    this.player.tick(this.inputController, dt, this._playerModifiers);

    // 3. Farmacocinética
    this.pk.update(dt);

    // 4. Síntomas (evaluación de histéresis + efectos)
    this.symptomManager.update(this.pk.concentration, dt);
    this.symptomEffects.update(this.player, dt);
    this.symptomOverlay.update(dt);
    this.symptomToast.update(dt);
    this.symptomAudio.update(dt, {
      frozen: this.symptomEffects.isPlayerFrozen,
      exhausted: this.player.recoveryTimerMs > 0
    });

    // 5. Condiciones de victoria/derrota
    this.conditions.update();

    // 6. Cámara, tutoriales y HUD
    this.updateCamera();
    this.updateTutorials();
    this.updateGauge();
    this.updateStaminaBar();
  }

  applyInputSymptomModifiers() {
    const sedation = this.symptomManager.getSymptom(SymptomId.SEDATION);
    if (sedation?.active) {
      const p = sedation.params;
      const lagMs = lerp(p.minInputLagMs ?? 120, p.maxInputLagMs ?? 300, sedation.intensity);
      this.inputController.setInputLag(lagMs);
    } else if (this.inputController.inputLagMs > 0) {
      this.inputController.setInputLag(0);
    }
  }

  updatePlayerModifiers() {
    const m = this._playerModifiers;
    const sm = this.symptomManager;

    m.frozen = Boolean(this.symptomEffects?.isPlayerFrozen);

    const sedation = sm.getSymptom(SymptomId.SEDATION);
    if (sedation?.active) {
      const p = sedation.params;
      m.speedMultiplier = lerp(p.maxSpeedMultiplier ?? 0.85, p.minSpeedMultiplier ?? 0.55, sedation.intensity);
    } else {
      m.speedMultiplier = 1;
    }

    const restless = sm.getSymptom(SymptomId.MOTOR_RESTLESSNESS);
    if (restless?.active) {
      const p = restless.params;
      m.restlessnessIntensity = restless.intensity;
      m.restlessnessFreq = p.frequency ?? 7.5;
      m.restlessnessMaxDriftRatio = p.maxDriftRatio ?? 0.25;
    } else {
      m.restlessnessIntensity = 0;
    }

    const slippery = sm.getSymptom(SymptomId.SLIPPERY_INPUT);
    if (slippery?.active) {
      const p = slippery.params;
      m.slipperyDamping = lerp(p.minDamping ?? 0.82, p.maxDamping ?? 0.92, slippery.intensity);
    } else {
      m.slipperyDamping = 0;
    }

    const dyspnea = sm.getSymptom(SymptomId.DYSPNEA);
    if (dyspnea?.active) {
      const p = dyspnea.params;
      m.staminaDrainMultiplier = lerp(p.minDrainMultiplier ?? 1.5, p.maxDrainMultiplier ?? 2.8, dyspnea.intensity);
      m.recoveryDurationMs = p.recoveryDurationMs ?? 1200;
      m.recoverySpeedMultiplier = p.recoverySpeedMultiplier ?? 0.5;
    } else {
      m.staminaDrainMultiplier = 1;
      m.recoveryDurationMs = 1200;
      m.recoverySpeedMultiplier = 0.5;
    }
  }

  updateCamera() {
    const target = -this.player.facing * CAMERA.lookAhead;
    const diff = target - this.lookAheadOffset;
    this.lookAheadOffset = Math.abs(diff) < 0.5
      ? target
      : this.lookAheadOffset + diff * CAMERA.lookAheadLerp;

    const tx = this.symptomEffects ? this.symptomEffects.tremorX : 0;
    const ty = this.symptomEffects ? this.symptomEffects.tremorY : 0;
    this.cam.followOffset.x = this.lookAheadOffset + tx;
    this.cam.followOffset.y = ty;
  }

  updateParallax() {
    const sx = Math.round(this.cam.scrollX);
    for (let i = 0; i < this.layers.length; i++) {
      this.layers[i].sprite.tilePositionX = (sx * this.layers[i].factor) / PIXEL_SCALE;
    }
  }

  updateTutorials() {
    const px = this.player.x;
    const py = this.player.y;
    for (let i = 0; i < this.tutorialTriggers.length; i++) {
      const t = this.tutorialTriggers[i];
      const inside = px >= t.left && px <= t.right && py >= t.top && py <= t.bottom;
      if (inside === t.active) continue;
      t.active = inside;

      if (t.tween) {
        t.tween.stop();
        t.tween = null;
      }

      if (this.reducedEffects) {
        t.container.setAlpha(inside ? 1 : 0);
        t.container.y = t.baseY;
      } else {
        t.tween = this.tweens.add({
          targets: t.container,
          alpha: inside ? 1 : 0,
          y: inside ? t.baseY - 6 : t.baseY + 4,
          duration: 200,
          ease: 'Quad.easeOut'
        });
      }
    }
  }

  updateGauge() {
    const rounded = Math.round(this.pk.concentration * 10);
    if (rounded !== this.lastGaugeValue) {
      this.lastGaugeValue = rounded;
      this.drawGauge();
    }
  }

  updateStaminaBar() {
    const val = Math.round(this.player.stamina);
    const key = val * 2 + (this.player.recoveryTimerMs > 0 ? 1 : 0);
    if (key !== this.lastStaminaValue) {
      this.lastStaminaValue = key;
      this.drawStaminaBar();
    }
  }

  drawStaminaBar() {
    const g = this.staminaBar;
    g.clear();
    const ratio = this.player.stamina / this.player.maxStamina;
    const show = ratio < 0.99 || this.symptomManager.isActive(SymptomId.DYSPNEA);
    if (!show) return;

    g.fillStyle(0x181424, 0.8);
    g.fillRect(STAMINA_BAR.x, STAMINA_BAR.y, STAMINA_BAR.width, STAMINA_BAR.height);
    const fillColor = this.player.recoveryTimerMs > 0 ? 0xff6b6b : 0x56cfe1;
    g.fillStyle(fillColor, 1);
    g.fillRect(STAMINA_BAR.x + 1, STAMINA_BAR.y + 1, (STAMINA_BAR.width - 2) * ratio, STAMINA_BAR.height - 2);
    g.lineStyle(1, 0xffffff, 0.8);
    g.strokeRect(STAMINA_BAR.x, STAMINA_BAR.y, STAMINA_BAR.width, STAMINA_BAR.height);
  }

  // --- Ventana de contexto inicial ------------------------------------------

  /** Construye un panel pixel-art escalable con 9-slice (bordes nítidos y relleno con tiles). */
  createTiledPanel(cx, cy, width, height, scale = 2) {
    return this.add.nineslice(
      cx,
      cy,
      'ui_panel_tile',
      undefined,
      Math.ceil(width / scale),
      Math.ceil(height / scale),
      6,
      6,
      6,
      6
    ).setScale(scale);
  }

  showIntroModal() {
    this.introOpen = true;
    this.physics.pause();

    const cx = GAME_WIDTH / 2;
    const cy = GAME_HEIGHT / 2;
    const panelW = 700;
    const panelH = 440;
    const textLeft = cx - panelW / 2 + 44;
    const textWidth = panelW - 88;
    const container = this.hud(this.add.container(0, 0)).setDepth(65);

    const backdrop = this.add.rectangle(cx, cy, GAME_WIDTH, GAME_HEIGHT, 0x090714, 0.78)
      .setInteractive();
    const panel = this.createTiledPanel(cx, cy, panelW, panelH, 2);

    const title = this.add.text(cx, cy - 176, 'CAMINO A LA ESCUELA', {
      fontFamily: FONT_FAMILY,
      fontSize: '28px',
      color: '#5b2c2a'
    }).setOrigin(0.5);

    const subtitle = this.add.text(cx, cy - 144, 'Nivel 1 · Control de concentración plasmática', {
      fontFamily: FONT_FAMILY,
      fontSize: '14px',
      color: '#7a4538'
    }).setOrigin(0.5);

    const divider = this.add.rectangle(cx, cy - 122, textWidth, 2, 0x8c5642, 0.45);

    const whoTitle = this.add.text(textLeft, cy - 104, '¿QUIÉN ERES?', {
      fontFamily: FONT_FAMILY,
      fontSize: '16px',
      color: '#9c2222'
    }).setOrigin(0, 0);

    const whoBody = this.add.text(
      textLeft,
      cy - 80,
      'Eres un estudiante con una condición neurológica (ansiedad) saliendo de casa rumbo a la escuela. Tu medicamento se elimina poco a poco de tu organismo.',
      {
        fontFamily: FONT_FAMILY,
        fontSize: '14px',
        color: '#4a2520',
        wordWrap: { width: textWidth },
        lineSpacing: 4
      }
    ).setOrigin(0, 0);

    const goalTitle = this.add.text(textLeft, cy - 18, 'OBJETIVO DEL JUEGO', {
      fontFamily: FONT_FAMILY,
      fontSize: '16px',
      color: '#1c6b3b'
    }).setOrigin(0, 0);

    const goalBody = this.add.text(
      textLeft,
      cy + 6,
      'Llega a la META manteniendo la concentración plasmática del medicamento en la zona verde.\n• Recoge pastillas para evitar síntomas por dosis baja.\n• ¡No te excedas! Superar la zona roja provoca mareo, sedación o sobredosis.',
      {
        fontFamily: FONT_FAMILY,
        fontSize: '14px',
        color: '#4a2520',
        wordWrap: { width: textWidth },
        lineSpacing: 5
      }
    ).setOrigin(0, 0);

    const controlsHint = this.add.text(
      cx,
      cy + 114,
      'Flechas / WASD: mover · Espacio / Arriba: saltar · Shift: correr',
      {
        fontFamily: FONT_FAMILY,
        fontSize: '12px',
        color: '#6b3e30'
      }
    ).setOrigin(0.5);

    const startBtn = this.createOverlayButton(cx, cy + 162, 'COMENZAR', () => this.dismissIntroModal())
      .setDepth(67);

    container.add([
      backdrop, panel, title, subtitle, divider,
      whoTitle, whoBody, goalTitle, goalBody, controlsHint
    ]);

    this.introModal = { container, startBtn };
    this._onIntroKey = () => this.dismissIntroModal();
    this.input.keyboard.once('keydown-ENTER', this._onIntroKey);
    this.input.keyboard.once('keydown-SPACE', this._onIntroKey);
  }

  dismissIntroModal() {
    if (!this.introOpen) return;
    this.introOpen = false;

    if (this._onIntroKey) {
      this.input.keyboard.off('keydown-ENTER', this._onIntroKey);
      this.input.keyboard.off('keydown-SPACE', this._onIntroKey);
      this._onIntroKey = null;
    }

    if (this.introModal) {
      if (this.introModal.container?.scene) this.introModal.container.destroy();
      if (this.introModal.startBtn?.scene) this.introModal.startBtn.destroy();
      this.introModal = null;
    }

    this.physics.resume();
    if (this.symptomToast) this.symptomToast.setPaused(false);
  }

  // --- Navegación y fin de partida ------------------------------------------

  goToMenu() {
    if (this.returningToMenu) return;
    this.returningToMenu = true;
    this.symptomManager.reset();
    if (this.reducedEffects) {
      this.scene.start('MenuScene');
      return;
    }
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.scene.start('MenuScene');
    });
    this.cameras.main.fadeOut(180, 0, 0, 0);
  }

  createOverlayButton(x, y, labelText, onClick) {
    const container = this.hud(this.add.container(x, y)).setDepth(62);
    const bg = this.add.image(0, 0, 'ui_buttons', 0)
      .setScale(2.6, 1.4)
      .setInteractive({ useHandCursor: true });
    const label = this.add.text(0, -2, labelText, {
      fontFamily: FONT_FAMILY,
      fontSize: '15px',
      color: '#5b2c2a'
    }).setOrigin(0.5);
    container.add([bg, label]);

    let pressed = false;
    const reset = () => {
      pressed = false;
      bg.setFrame(0);
      bg.clearTint();
      label.y = -2;
    };
    bg.on('pointerover', () => bg.setTint(0xfff5e4));
    bg.on('pointerout', reset);
    bg.on('pointerdown', () => {
      pressed = true;
      bg.setFrame(1);
      label.y = 1;
    });
    bg.on('pointerup', () => {
      if (!pressed) return;
      reset();
      onClick();
    });
    return container;
  }

  onGameEnd(state, reason) {
    this.symptomManager.reset();
    if (this.symptomToast) this.symptomToast.clear();
    if (this.symptomAudio) this.symptomAudio.update(16);
    if (this.inputController) this.inputController.setInputLag(0);
    this.drawGauge();

    if (state === GameState.WON) {
      this.physics.pause();
      this.player.setVelocity(0, 0);
      this.showEndOverlay(state, reason);
      return;
    }

    // Derrota por nivel tóxico (sobredosis) o falta prolongada de dosis:
    // detener música del nivel, reproducir tema triste 8-bit y dejar al personaje
    // tirado ~5 segundos tras desmayarse antes de mostrar Game Over.
    if (this.bgm && this.bgm.isPlaying) {
      this.bgm.stop();
    }
    this.sadChiptune = playSad8BitTheme(this, 0.22);

    const showAfterFaint = () => {
      if (!this.scene.isActive() || this.returningToMenu) return;
      this.physics.pause();
      this.player.setVelocity(0, 0);
      this.showEndOverlay(state, reason);
    };

    if (!this.reducedEffects) {
      const faintTint = reason === LoseReason.OVERDOSE ? 0xd8b4fe : 0xbfd7ff;
      this.player.setTint(faintTint);
      if (this.cam) {
        this.cam.zoomTo(1.12, 700, 'Sine.easeOut');
      }
    }

    this.player.playFaint(() => {
      if (!this.scene.isActive() || this.returningToMenu) return;
      this.time.delayedCall(5000, showAfterFaint);
    });
  }

  showEndOverlay(state, reason) {
    const won = state === GameState.WON;
    let title = '¡GANASTE!';
    let detail = 'Llegaste a la meta manteniendo tu concentración bajo control.';
    if (!won) {
      title = 'GAME OVER';
      detail = reason === LoseReason.OVERDOSE
        ? 'Sobredosis: la concentración llegó al nivel máximo de toxicidad.'
        : 'Pasaste demasiado tiempo por debajo del umbral terapéutico.';
    }

    const cx = GAME_WIDTH / 2;
    const cy = GAME_HEIGHT / 2;
    // ui_panels frame 0 tiene margen transparente (área crema interior = 26/48 x 24/48).
    // Con 760x420 el área crema interior mide ~411x210 px centrada en (cx, cy).
    this.hud(this.add.rectangle(cx, cy, GAME_WIDTH, GAME_HEIGHT, 0x090714, 0.72)).setDepth(60);
    this.hud(this.add.image(cx, cy, 'ui_panels', 0).setDisplaySize(760, 420)).setDepth(61);

    this.hud(this.add.text(cx, cy - 66, title, {
      fontFamily: FONT_FAMILY,
      fontSize: '28px',
      color: won ? '#1c6b3b' : '#9c2222'
    }).setOrigin(0.5)).setDepth(62);

    this.hud(this.add.text(cx, cy - 12, detail, {
      fontFamily: FONT_FAMILY,
      fontSize: '15px',
      color: '#5b2c2a',
      align: 'center',
      lineSpacing: 6,
      wordWrap: { width: 340, useAdvancedWrap: true }
    }).setOrigin(0.5)).setDepth(62);

    this.createOverlayButton(cx - 86, cy + 56, 'REINTENTAR', () => this.scene.restart());
    this.createOverlayButton(cx + 86, cy + 56, 'MENÚ', () => this.goToMenu());
  }

  // --- Medidor horizontal ---------------------------------------------------

  valueToX(value) {
    const v = Phaser.Math.Clamp(value, 0, GAUGE.maxValue);
    return GAUGE.innerX + GAUGE.innerWidth * (v / GAUGE.maxValue);
  }

  drawGauge() {
    const pk = this.pk;
    const topY = GAUGE.y - GAUGE.innerHeight / 2 - 1;
    const h = GAUGE.innerHeight;

    // 1. Zonas terapéutica (verde) y tóxica (rojo) en el fondo del canal
    const zg = this.gaugeZones;
    zg.clear();
    const xMin = this.valueToX(pk.therapeuticMin);
    const xMax = this.valueToX(pk.therapeuticMax);
    const xTox = this.valueToX(pk.toxicLevel);
    const xEnd = GAUGE.innerX + GAUGE.innerWidth;

    zg.fillStyle(0x00cc66, 0.32);
    zg.fillRect(xMin, topY, xMax - xMin, h);
    zg.fillStyle(0xdd2233, 0.38);
    zg.fillRect(xTox, topY, xEnd - xTox, h);

    // 2. Relleno texturizado pixel-art (ui_bars frame 3) con recorte y tinte por zona
    const c = pk.concentration;
    const pct = Phaser.Math.Clamp(c / GAUGE.maxValue, 0, 1);
    const cropW = Math.round(1 + 46 * pct);
    let tint = 0x7aa2f7;
    let labelColor = '#8cb4ff';
    let zoneLabel = 'BAJA';
    if (c >= pk.toxicLevel) {
      tint = 0xff3b4e;
      labelColor = '#ff6b7a';
      zoneLabel = 'TÓXICA';
    } else if (c > pk.therapeuticMax) {
      tint = 0xffc845;
      labelColor = '#ffd670';
      zoneLabel = 'ALTA';
    } else if (c >= pk.therapeuticMin) {
      tint = 0x44ee88;
      labelColor = '#66ff99';
      zoneLabel = 'ÓPTIMA';
    }

    this.gaugeFill.setTint(tint);
    this.gaugeFill.setCrop(0, 0, pct > 0.002 ? cropW : 0, 16);

    // 3. Marcas de umbral y aguja indicadora
    const g = this.gauge;
    g.clear();
    g.fillStyle(0xffffff, 0.75);
    g.fillRect(Math.round(xMin) - 1, topY - 2, 2, h + 4);
    g.fillRect(Math.round(xMax) - 1, topY - 2, 2, h + 4);
    g.fillStyle(0xff6b7a, 0.9);
    g.fillRect(Math.round(xTox) - 1, topY - 2, 2, h + 4);

    const xC = Math.round(this.valueToX(c));
    g.fillStyle(0xffffff, 1);
    g.fillRect(xC - 1, topY - 3, 3, h + 6);

    if (this.gaugeValueText) {
      this.gaugeValueText.setText(`${Math.round(c)} · ${zoneLabel}`);
      this.gaugeValueText.setColor(labelColor);
    }
  }
}
