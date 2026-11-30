import { SymptomType } from '../systems/SymptomManager.js';
import { GAME_WIDTH } from '../config/balance.js';
import { FONT_FAMILY } from '../config/art.js';

const CARD_W = 470;
const CARD_H = 82;
const BASE_X = GAME_WIDTH / 2;
const BASE_Y = 66;
const DISPLAY_MS = 6000;
const REPEAT_COOLDOWN_MS = 18000;

/**
 * Cuadros emergentes (toasts) en el HUD cuando se activa un síntoma.
 * Muestra qué síntoma estás sintiendo y por qué, en una cola ordenada
 * para que nunca se encimen ni bloqueen la vista del jugador.
 */
export default class SymptomToast {
  constructor(scene, symptomManager, {
    reducedEffects = false,
    registerHud = null
  } = {}) {
    this.scene = scene;
    this.manager = symptomManager;
    this.reducedEffects = reducedEffects;
    this.registerHud = registerHud;

    this.queue = [];
    this.lastShownAt = new Map();
    this.elapsedMs = 0;
    this.activeRemainingMs = 0;
    this.paused = false;
    this.destroyed = false;
    this.activeTween = null;

    this._buildCard();

    this._onActivate = (id, state) => this.enqueue(state);
    this.manager.on('activate', this._onActivate);
  }

  _buildCard() {
    const container = this.scene.add.container(BASE_X, BASE_Y).setDepth(58).setAlpha(0).setVisible(false);
    if (this.registerHud) this.registerHud(container);

    this.bg = this.scene.add.graphics();
    this.icon = this.scene.add.image(-CARD_W / 2 + 34, 0, 'sym_alert').setScale(1.35);

    this.tagBg = this.scene.add.graphics();
    this.tagText = this.scene.add.text(CARD_W / 2 - 14, -22, '', {
      fontFamily: FONT_FAMILY,
      fontSize: '12px',
      color: '#ffffff'
    }).setOrigin(1, 0.5);

    this.titleText = this.scene.add.text(-CARD_W / 2 + 66, -21, '', {
      fontFamily: FONT_FAMILY,
      fontSize: '19px',
      color: '#ffe8a8',
      stroke: '#120a1c',
      strokeThickness: 3
    }).setOrigin(0, 0.5);

    this.reasonText = this.scene.add.text(-CARD_W / 2 + 66, 12, '', {
      fontFamily: FONT_FAMILY,
      fontSize: '14px',
      color: '#f2ecff',
      wordWrap: { width: CARD_W - 84 },
      lineSpacing: 2
    }).setOrigin(0, 0.5);

    container.add([this.bg, this.icon, this.tagBg, this.tagText, this.titleText, this.reasonText]);
    this.container = container;
  }

  setPaused(paused) {
    this.paused = paused;
  }

  enqueue(state) {
    if (this.destroyed || !state) return;
    const prev = this.lastShownAt.get(state.id);
    if (prev !== undefined && this.elapsedMs - prev < REPEAT_COOLDOWN_MS) return;

    // Evitar duplicados en la cola pendiente
    for (let i = 0; i < this.queue.length; i++) {
      if (this.queue[i].id === state.id) return;
    }

    this.queue.push(state);
    if (this.queue.length > 5) this.queue.shift();
  }

  update(dtMs) {
    if (this.destroyed || this.paused) return;
    this.elapsedMs += dtMs;

    if (this.activeRemainingMs > 0) {
      this.activeRemainingMs -= dtMs;
      if (this.activeRemainingMs <= 0) {
        this._hideCurrent();
      }
      return;
    }

    if (this.queue.length > 0) {
      const next = this.queue.shift();
      // Solo mostrar si el síntoma sigue activo al llegar su turno
      if (this.manager.isActive(next.id)) {
        this._show(next);
      }
    }
  }

  _show(state) {
    const isOverdose = state.type === SymptomType.SUPRATHERAPEUTIC;
    const fillColor = isOverdose ? 0x33101a : 0x1a1330;
    const borderColor = isOverdose ? 0xff5e78 : 0xc69cff;
    const tagColor = isOverdose ? 0x9e1b34 : 0x4c2d82;
    const tagLabel = isOverdose ? 'SOBREDOSIS' : 'DOSIS BAJA';

    this.bg.clear();
    this.bg.fillStyle(fillColor, 0.94);
    this.bg.fillRoundedRect(-CARD_W / 2, -CARD_H / 2, CARD_W, CARD_H, 10);
    this.bg.lineStyle(2, borderColor, 0.95);
    this.bg.strokeRoundedRect(-CARD_W / 2, -CARD_H / 2, CARD_W, CARD_H, 10);

    this.tagBg.clear();
    const tagW = 94;
    this.tagBg.fillStyle(tagColor, 0.95);
    this.tagBg.fillRoundedRect(CARD_W / 2 - tagW - 8, -32, tagW, 20, 5);

    this.tagText.setText(tagLabel);
    this.titleText.setText(state.title || state.id);
    this.titleText.setColor(isOverdose ? '#ffb3c0' : '#ffe8a8');
    this.reasonText.setText(state.reason || '');

    const iconKey = state.icon && this.scene.textures.exists(state.icon) ? state.icon : 'sym_alert';
    this.icon.setTexture(iconKey);

    this.lastShownAt.set(state.id, this.elapsedMs);
    this.activeRemainingMs = DISPLAY_MS;

    if (this.activeTween) {
      this.activeTween.stop();
      this.activeTween = null;
    }

    this.container.setVisible(true);
    if (this.reducedEffects) {
      this.container.setPosition(BASE_X, BASE_Y).setAlpha(1);
    } else {
      this.container.setPosition(BASE_X, BASE_Y - 14).setAlpha(0);
      this.activeTween = this.scene.tweens.add({
        targets: this.container,
        y: BASE_Y,
        alpha: 1,
        duration: 220,
        ease: 'Quad.easeOut'
      });
    }
  }

  _hideCurrent() {
    if (this.activeTween) {
      this.activeTween.stop();
      this.activeTween = null;
    }

    if (this.reducedEffects) {
      this.container.setAlpha(0).setVisible(false);
      return;
    }

    this.activeTween = this.scene.tweens.add({
      targets: this.container,
      y: BASE_Y - 10,
      alpha: 0,
      duration: 220,
      ease: 'Quad.easeIn',
      onComplete: () => {
        if (!this.destroyed && this.activeRemainingMs <= 0) {
          this.container.setVisible(false);
        }
      }
    });
  }

  clear() {
    this.queue.length = 0;
    this.activeRemainingMs = 0;
    if (this.activeTween) {
      this.activeTween.stop();
      this.activeTween = null;
    }
    if (this.container?.scene) {
      this.container.setAlpha(0).setVisible(false);
    }
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.manager.off('activate', this._onActivate);
    this.clear();
    if (this.container?.scene) this.container.destroy();
  }
}
