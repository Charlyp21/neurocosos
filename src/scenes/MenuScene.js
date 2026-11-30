import Phaser from 'phaser';
import { GAME_WIDTH, GAME_HEIGHT } from '../config/balance.js';
import { FONT_FAMILY } from '../config/art.js';
import { playSceneMusic } from '../utils/music.js';

const STORAGE_KEY_REDUCED = 'neurocosos.reducedEffects';

// Textos centralizados para facilitar i18n futuro (PLAN.md §5)
const TEXTS = {
  subtitle: 'Nivel 1: Ansiedad',
  play: 'JUGAR',
  hint: 'ENTER / ESPACIO para jugar',
  settingsTitle: 'AJUSTES',
  reducedEffects: 'Efectos reducidos',
  reducedHint: 'Desactiva animaciones suaves del menú y reduce efectos visuales.',
  controlsTitle: 'CONTROLES',
  controlsBody: 'Flechas / WASD: mover y saltar\nR: reiniciar  ·  ESC: volver al menú',
  photosafeNote: 'Aviso: diseñado sin destellos rápidos (seguro fotosensible).',
  audioHint: '♪ Clic para activar música'
};

function loadReducedEffects() {
  try {
    return window.localStorage.getItem(STORAGE_KEY_REDUCED) === '1';
  } catch {
    return false;
  }
}

function saveReducedEffects(value) {
  try {
    window.localStorage.setItem(STORAGE_KEY_REDUCED, value ? '1' : '0');
  } catch {
    // Ignorar si storage no está disponible
  }
}

export default class MenuScene extends Phaser.Scene {
  constructor() {
    super('MenuScene');
  }

  create() {
    this.starting = false;
    this.settingsOpen = false;
    this.reducedEffects = loadReducedEffects();
    this.registry.set('reducedEffects', this.reducedEffects);

    this.createBackground();
    this.createLogo();
    this.createPlayButton();
    this.createInfoButton();
    this.createSettingsButton();
    this.createFooter();
    this.createSettingsModal();
    this.bindKeyboard();
    this.bgm = playSceneMusic(this, 'bgm_menu', 0.45);
    this.createAudioHint();

    this.cameras.main.fadeIn(260, 0, 0, 0);
  }

  createBackground() {
    this.add.image(GAME_WIDTH / 2, GAME_HEIGHT / 2, 'menu_bg')
      .setDisplaySize(GAME_WIDTH, GAME_HEIGHT)
      .setDepth(0);

    // Suave velo oscuro arriba y abajo para dar contraste a la UI sin tapar el mural
    const overlay = this.add.graphics().setDepth(1);
    overlay.fillStyle(0x0b0a16, 0.24);
    overlay.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
    overlay.fillStyle(0x090814, 0.52);
    overlay.fillRect(0, GAME_HEIGHT - 56, GAME_WIDTH, 56);
  }

  createLogo() {
    this.logoBaseY = 148;
    this.logo = this.add.image(GAME_WIDTH / 2, this.logoBaseY, 'menu_logo')
      .setScale(0.86)
      .setDepth(5);

    this.updateLogoMotion();

    // Etiqueta del nivel debajo del logo
    const badgeBg = this.add.graphics().setDepth(5);
    badgeBg.fillStyle(0x1b132b, 0.78);
    badgeBg.fillRoundedRect(GAME_WIDTH / 2 - 175, 232, 350, 30, 8);
    badgeBg.lineStyle(2, 0xd8a8ff, 0.65);
    badgeBg.strokeRoundedRect(GAME_WIDTH / 2 - 175, 232, 350, 30, 8);

    this.add.text(GAME_WIDTH / 2, 247, TEXTS.subtitle, {
      fontFamily: FONT_FAMILY,
      fontSize: '14px',
      fontStyle: 'bold',
      color: '#f3e4ff'
    }).setOrigin(0.5).setDepth(6);
  }

  updateLogoMotion() {
    if (this.logoTween) {
      this.logoTween.stop();
      this.logoTween = null;
    }
    this.logo.y = this.logoBaseY;
    if (!this.reducedEffects) {
      this.logoTween = this.tweens.add({
        targets: this.logo,
        y: this.logoBaseY - 6,
        duration: 2100,
        ease: 'Sine.easeInOut',
        yoyo: true,
        repeat: -1
      });
    }
  }

  createPlayButton() {
    const cx = GAME_WIDTH / 2 - 42;
    const cy = 344;
    const container = this.add.container(cx, cy).setDepth(10);

    // Sombra suave detrás del botón
    const shadow = this.add.rectangle(0, 6, 176, 68, 0x000000, 0.35);

    // Sprite del botón (Tiny Wonder UI Free: frame 0 = normal, frame 1 = presionado)
    const btnBg = this.add.image(0, 0, 'ui_buttons', 0)
      .setScale(4.2, 2.4)
      .setInteractive({ useHandCursor: true });

    // Triángulo pixel art de Play + texto "JUGAR"
    const labelGroup = this.add.container(0, -2);
    const playIcon = this.add.graphics();
    playIcon.fillStyle(0x5b2c2a, 1);
    playIcon.fillTriangle(-54, -10, -54, 10, -36, 0);

    const label = this.add.text(10, 0, TEXTS.play, {
      fontFamily: FONT_FAMILY,
      fontSize: '26px',
      fontStyle: 'bold',
      color: '#5b2c2a',
      shadow: { offsetX: 0, offsetY: 2, color: '#ffe5bd', blur: 0, fill: true }
    }).setOrigin(0.5);

    labelGroup.add([playIcon, label]);
    container.add([shadow, btnBg, labelGroup]);

    let pressed = false;
    const resetVisual = () => {
      pressed = false;
      btnBg.setFrame(0);
      btnBg.clearTint();
      labelGroup.y = -2;
      container.setScale(1);
    };

    btnBg.on('pointerover', () => {
      if (this.settingsOpen || this.starting) return;
      btnBg.setTint(0xfff5e4);
      if (!this.reducedEffects) container.setScale(1.04);
    });

    btnBg.on('pointerout', resetVisual);

    btnBg.on('pointerdown', () => {
      if (this.settingsOpen || this.starting) return;
      pressed = true;
      btnBg.setFrame(1);
      labelGroup.y = 3;
      container.setScale(0.99);
    });

    btnBg.on('pointerup', () => {
      if (!pressed || this.settingsOpen || this.starting) return;
      resetVisual();
      this.startGame();
    });

    this.playContainer = container;
  }

  createInfoButton() {
    const cx = GAME_WIDTH / 2 + 108;
    const cy = 344;
    const container = this.add.container(cx, cy).setDepth(10);

    // Sombra suave detrás del botón
    const shadow = this.add.rectangle(0, 6, 74, 68, 0x000000, 0.35);

    // Botón cuadrado (Tiny Wonder UI Free: frame 2 = normal, frame 3 = presionado)
    const btnBg = this.add.image(0, 0, 'ui_buttons', 2)
      .setScale(2.3, 2.3)
      .setInteractive({ useHandCursor: true });

    // Ícono pixel art de hoja / documento con esquina doblada y líneas de texto
    const pageIcon = this.add.graphics();
    // Sombra sutil de la hoja
    pageIcon.fillStyle(0x5b2c2a, 0.35);
    pageIcon.fillRect(-11, -13, 24, 30);
    // Cuerpo de la hoja (borde café oscuro + relleno crema)
    pageIcon.fillStyle(0x5b2c2a, 1);
    pageIcon.fillRect(-13, -16, 20, 30);
    pageIcon.fillRect(-13, -10, 26, 24);
    pageIcon.fillStyle(0xfff5dc, 1);
    pageIcon.fillRect(-10, -13, 14, 24);
    pageIcon.fillRect(-10, -8, 20, 19);
    // Esquina doblada arriba a la derecha
    pageIcon.fillStyle(0x5b2c2a, 1);
    pageIcon.fillRect(4, -14, 3, 3);
    pageIcon.fillRect(7, -11, 3, 3);
    pageIcon.fillStyle(0xe2c79a, 1);
    pageIcon.fillRect(4, -11, 4, 4);
    // Líneas de texto sobre la hoja
    pageIcon.fillStyle(0x6b352c, 1);
    pageIcon.fillRect(-7, -4, 14, 3);
    pageIcon.fillRect(-7, 1, 14, 3);
    pageIcon.fillRect(-7, 6, 10, 3);

    pageIcon.y = -2;
    container.add([shadow, btnBg, pageIcon]);

    let pressed = false;
    const resetVisual = () => {
      pressed = false;
      btnBg.setFrame(2);
      btnBg.clearTint();
      pageIcon.y = -2;
      container.setScale(1);
    };

    btnBg.on('pointerover', () => {
      if (this.settingsOpen || this.starting) return;
      btnBg.setTint(0xfff5e4);
      if (!this.reducedEffects) container.setScale(1.06);
    });

    btnBg.on('pointerout', resetVisual);

    btnBg.on('pointerdown', () => {
      if (this.settingsOpen || this.starting) return;
      pressed = true;
      btnBg.setFrame(3);
      pageIcon.y = 3;
      container.setScale(0.98);
    });

    btnBg.on('pointerup', () => {
      if (!pressed || this.settingsOpen || this.starting) return;
      resetVisual();
      this.openInfo();
    });
  }

  openInfo() {
    if (this.starting) return;
    this.starting = true;

    if (this.reducedEffects) {
      this.scene.start('InfoScene');
      return;
    }

    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.scene.start('InfoScene');
    });
    this.cameras.main.fadeOut(180, 0, 0, 0);
  }

  createSettingsButton() {
    const x = GAME_WIDTH - 46;
    const y = 38;
    const container = this.add.container(x, y).setDepth(10);

    const bg = this.add.image(0, 0, 'ui_buttons', 2)
      .setScale(1.4, 1.4)
      .setInteractive({ useHandCursor: true });

    const icon = this.add.image(0, -1, 'ui_icons', 5).setScale(1.75);
    container.add([bg, icon]);

    bg.on('pointerover', () => {
      if (this.starting) return;
      bg.setTint(0xfff0d8);
    });
    bg.on('pointerout', () => {
      bg.clearTint();
      bg.setFrame(2);
      icon.y = -1;
    });
    bg.on('pointerdown', () => {
      if (this.starting) return;
      bg.setFrame(3);
      icon.y = 2;
    });
    bg.on('pointerup', () => {
      if (this.starting) return;
      bg.setFrame(2);
      icon.y = -1;
      this.toggleSettings(!this.settingsOpen);
    });
  }

  createFooter() {
    this.add.text(GAME_WIDTH / 2, GAME_HEIGHT - 34, TEXTS.hint, {
      fontFamily: FONT_FAMILY,
      fontSize: '14px',
      fontStyle: 'bold',
      color: '#ffe8c2'
    }).setOrigin(0.5).setDepth(5);

    this.add.text(GAME_WIDTH / 2, GAME_HEIGHT - 14, TEXTS.photosafeNote, {
      fontFamily: FONT_FAMILY,
      fontSize: '11px',
      color: '#cccccc'
    }).setOrigin(0.5).setDepth(5);
  }

  createAudioHint() {
    if (!this.bgm || this.bgm.isPlaying) return;

    const pill = this.add.container(18, 18).setDepth(10).setVisible(false);
    const label = this.add.text(10, 6, TEXTS.audioHint, {
      fontFamily: FONT_FAMILY,
      fontSize: '12px',
      color: '#ffe8c2'
    }).setOrigin(0, 0);

    const w = Math.ceil(label.width) + 20;
    const h = Math.ceil(label.height) + 12;
    const bg = this.add.graphics();
    bg.fillStyle(0x1b132b, 0.78);
    bg.fillRoundedRect(0, 0, w, h, 6);
    bg.lineStyle(1, 0xd8a8ff, 0.55);
    bg.strokeRoundedRect(0, 0, w, h, 6);

    pill.add([bg, label]);
    pill.setSize(w, h);

    const hide = () => {
      if (pill.scene) pill.destroy();
    };
    this.bgm.once('play', hide);

    // Esperar brevemente por si el navegador permitió reanudar el audio en automático
    this.time.delayedCall(180, () => {
      if (!this.scene.isActive() || !pill.scene) return;
      if (this.bgm && this.bgm.isPlaying) {
        hide();
      } else {
        pill.setVisible(true);
      }
    });
  }

  createSettingsModal() {
    const cx = GAME_WIDTH / 2;
    const cy = GAME_HEIGHT / 2;
    const modal = this.add.container(0, 0).setDepth(40).setVisible(false);

    const backdrop = this.add.rectangle(cx, cy, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.62)
      .setInteractive();
    backdrop.on('pointerup', () => this.toggleSettings(false));

    // Panel pixel art 9-slice con bordes nítidos (ui_panel_tile)
    const panelW = 480;
    const panelH = 320;
    const panel = this.add.nineslice(
      cx,
      cy,
      'ui_panel_tile',
      undefined,
      panelW / 2,
      panelH / 2,
      6,
      6,
      6,
      6
    )
      .setScale(2)
      .setInteractive();

    const title = this.add.text(cx, cy - 116, TEXTS.settingsTitle, {
      fontFamily: FONT_FAMILY,
      fontSize: '22px',
      fontStyle: 'bold',
      color: '#5b2c2a'
    }).setOrigin(0.5);

    // Botón cerrar (X)
    const closeX = cx + 196;
    const closeY = cy - 116;
    const closeBg = this.add.image(closeX, closeY, 'ui_buttons', 2)
      .setScale(0.95, 0.95)
      .setInteractive({ useHandCursor: true });
    const closeIcon = this.add.image(closeX, closeY - 1, 'ui_icons', 0).setScale(1.2);
    closeBg.on('pointerdown', () => closeBg.setFrame(3));
    closeBg.on('pointerout', () => closeBg.setFrame(2));
    closeBg.on('pointerup', () => {
      closeBg.setFrame(2);
      this.toggleSettings(false);
    });

    // Toggle "Efectos reducidos"
    const leftX = cx - 196;
    const toggleY = cy - 48;
    const toggleLabel = this.add.text(leftX, toggleY, TEXTS.reducedEffects, {
      fontFamily: FONT_FAMILY,
      fontSize: '16px',
      fontStyle: 'bold',
      color: '#5b2c2a'
    }).setOrigin(0, 0.5);

    const checkBg = this.add.image(cx + 166, toggleY, 'ui_buttons', 0)
      .setScale(1.1, 1.1)
      .setInteractive({ useHandCursor: true });
    const checkIcon = this.add.image(cx + 166, toggleY - 1, 'ui_icons', 1)
      .setScale(1.4)
      .setVisible(this.reducedEffects);

    checkBg.on('pointerdown', () => checkBg.setFrame(1));
    checkBg.on('pointerout', () => checkBg.setFrame(0));
    checkBg.on('pointerup', () => {
      checkBg.setFrame(0);
      this.reducedEffects = !this.reducedEffects;
      this.registry.set('reducedEffects', this.reducedEffects);
      saveReducedEffects(this.reducedEffects);
      checkIcon.setVisible(this.reducedEffects);
      this.updateLogoMotion();
    });

    const reducedHint = this.add.text(leftX, toggleY + 26, TEXTS.reducedHint, {
      fontFamily: FONT_FAMILY,
      fontSize: '12px',
      color: '#6b3e30',
      wordWrap: { width: 392 }
    }).setOrigin(0, 0);

    // Sección controles
    const divider = this.add.rectangle(cx, cy + 26, 392, 2, 0x8c5642, 0.5);
    const controlsTitle = this.add.text(leftX, cy + 44, TEXTS.controlsTitle, {
      fontFamily: FONT_FAMILY,
      fontSize: '15px',
      fontStyle: 'bold',
      color: '#5b2c2a'
    }).setOrigin(0, 0);
    const controlsBody = this.add.text(leftX, cy + 70, TEXTS.controlsBody, {
      fontFamily: FONT_FAMILY,
      fontSize: '13px',
      color: '#5b2c2a',
      lineSpacing: 8
    }).setOrigin(0, 0);

    modal.add([
      backdrop, panel, title,
      closeBg, closeIcon,
      toggleLabel, checkBg, checkIcon, reducedHint,
      divider, controlsTitle, controlsBody
    ]);
    this.settingsModal = modal;
  }

  toggleSettings(open) {
    this.settingsOpen = open;
    this.settingsModal.setVisible(open);
  }

  bindKeyboard() {
    const startFromKey = () => {
      if (this.settingsOpen || this.starting) return;
      this.startGame();
    };
    this.input.keyboard.on('keydown-ENTER', startFromKey);
    this.input.keyboard.on('keydown-SPACE', startFromKey);
    this.input.keyboard.on('keydown-ESC', () => {
      if (this.settingsOpen) this.toggleSettings(false);
    });
  }

  startGame() {
    if (this.starting) return;
    this.starting = true;

    if (this.reducedEffects) {
      this.scene.start('GameScene');
      return;
    }

    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.scene.start('GameScene');
    });
    this.cameras.main.fadeOut(220, 0, 0, 0);
  }
}
