import { GAME_WIDTH, GAME_HEIGHT } from '../config/balance.js';

const BTN = 88;
const MARGIN = 24;
const BUTTONS = {
  left: { x: MARGIN, y: GAME_HEIGHT - BTN - MARGIN, w: BTN, h: BTN, label: '◀' },
  right: { x: MARGIN * 2 + BTN, y: GAME_HEIGHT - BTN - MARGIN, w: BTN, h: BTN, label: '▶' },
  jump: { x: GAME_WIDTH - BTN - MARGIN, y: GAME_HEIGHT - BTN - MARGIN, w: BTN, h: BTN, label: '▲' }
};

/**
 * Unifica teclado (flechas / WASD / espacio / Shift) y botones táctiles virtuales.
 * Expone left, right, sprint, jumpHeld, jumpPressed (flanco de subida).
 * Soporta cola FIFO de retraso de controles (input lag) para SYM_SEDATION.
 */
export default class InputController {
  constructor(scene, { onHudObjectCreated = null } = {}) {
    this.scene = scene;
    this.keys = scene.input.keyboard.addKeys({
      left: 'LEFT', right: 'RIGHT', up: 'UP',
      a: 'A', d: 'D', w: 'W', space: 'SPACE',
      shift: 'SHIFT'
    });

    this.left = false;
    this.right = false;
    this.sprint = false;
    this.jumpHeld = false;
    this.jumpPressed = false;
    this._prevJump = false;

    // Estado para input lag (SYM_SEDATION)
    this.inputLagMs = 0;
    this.inputQueue = [];
    this._lastRaw = { left: false, right: false, jump: false, sprint: false };
    this._applied = { left: false, right: false, jump: false, sprint: false };

    this.touchEnabled = !!scene.sys.game.device.input.touch;
    if (this.touchEnabled) {
      scene.input.addPointer(2); // multitáctil: mover + saltar a la vez
      for (const b of Object.values(BUTTONS)) {
        const rect = scene.add.rectangle(b.x + b.w / 2, b.y + b.h / 2, b.w, b.h, 0xffffff, 0.15)
          .setStrokeStyle(2, 0xffffff, 0.4).setScrollFactor(0).setDepth(100);
        const txt = scene.add.text(b.x + b.w / 2, b.y + b.h / 2, b.label, { fontSize: '36px', color: '#ffffff' })
          .setOrigin(0.5).setScrollFactor(0).setDepth(101).setAlpha(0.6);
        if (onHudObjectCreated) {
          onHudObjectCreated(rect);
          onHudObjectCreated(txt);
        }
      }
    }
  }

  /**
   * Configura el retraso de controles en milisegundos.
   * Al volver a 0, vacía la cola y sincroniza inmediatamente con el estado real.
   */
  setInputLag(lagMs) {
    const next = Math.max(0, lagMs || 0);
    if (next === 0 && this.inputLagMs > 0) {
      this.inputQueue.length = 0;
      const raw = this._readRaw();
      this._lastRaw = { ...raw };
      this._applied = { ...raw };
    }
    this.inputLagMs = next;
  }

  _readRaw() {
    const k = this.keys;
    let left = k.left.isDown || k.a.isDown;
    let right = k.right.isDown || k.d.isDown;
    let jump = k.up.isDown || k.w.isDown || k.space.isDown;
    const sprint = k.shift.isDown;

    if (this.touchEnabled) {
      const pointers = this.scene.input.manager.pointers;
      for (let i = 0; i < pointers.length; i++) {
        const p = pointers[i];
        if (!p.isDown) continue;
        if (this._hit(BUTTONS.left, p)) left = true;
        if (this._hit(BUTTONS.right, p)) right = true;
        if (this._hit(BUTTONS.jump, p)) jump = true;
      }
    }

    return { left, right, jump, sprint };
  }

  update(now = performance.now()) {
    const raw = this._readRaw();

    if (this.inputLagMs > 0) {
      const changed =
        raw.left !== this._lastRaw.left ||
        raw.right !== this._lastRaw.right ||
        raw.jump !== this._lastRaw.jump ||
        raw.sprint !== this._lastRaw.sprint;

      if (changed) {
        this._lastRaw = { ...raw };
        this.inputQueue.push({
          executeAt: now + this.inputLagMs,
          state: { ...raw }
        });
      }

      while (this.inputQueue.length > 0 && this.inputQueue[0].executeAt <= now) {
        this._applied = this.inputQueue.shift().state;
      }
    } else {
      this._lastRaw = { ...raw };
      this._applied = raw;
    }

    this.left = this._applied.left;
    this.right = this._applied.right;
    this.sprint = this._applied.sprint;
    this.jumpHeld = this._applied.jump;
    this.jumpPressed = this._applied.jump && !this._prevJump;
    this._prevJump = this._applied.jump;
  }

  _hit(b, p) {
    return p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;
  }
}
