import Phaser from 'phaser';
import { PLAYER } from '../config/balance.js';
import { PLAYER_BODY, PLAYER_SCALE, PLAYER_DEFAULT } from '../config/playerSprites.js';

export const PlayerState = Object.freeze({
  IDLE: 'IDLE',
  RUN: 'RUN',
  JUMP: 'JUMP', // ascendiendo
  FALL: 'FALL', // descendiendo
  FAINT: 'FAINT' // desmayo (derrota)
});

const ANIM_BY_STATE = {
  [PlayerState.IDLE]: 'idle',
  [PlayerState.RUN]: 'run',
  [PlayerState.JUMP]: 'jump',
  [PlayerState.FALL]: 'fall'
};

const MAX_STAMINA = 100;
const SPRINT_MULTIPLIER = 1.35;
const BASE_STAMINA_DRAIN = 28; // unidades / s
const BASE_STAMINA_REGEN = 22; // unidades / s

export default class Player extends Phaser.Physics.Arcade.Sprite {
  constructor(scene, x, y) {
    super(scene, x, y, PLAYER_DEFAULT.key, PLAYER_DEFAULT.frame);
    scene.add.existing(this);
    scene.physics.add.existing(this);

    this.setScale(PLAYER_SCALE);
    this.setVertexRoundMode('fullAuto');
    this.body.setSize(PLAYER_BODY.width, PLAYER_BODY.height);
    this.body.setOffset(PLAYER_BODY.offsetX, PLAYER_BODY.offsetY);
    this.setCollideWorldBounds(true);
    this.moveState = PlayerState.IDLE;
    this.facing = 1;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.jumpCut = false;

    // Estamina y recuperación (para correr con Shift y SYM_DYSPNEA)
    this.stamina = MAX_STAMINA;
    this.maxStamina = MAX_STAMINA;
    this.recoveryTimerMs = 0;
    this.elapsedSec = 0;

    this.anims.play('idle');
  }

  /**
   * @param {import('../systems/InputController.js').default} input
   * @param {number} dt milisegundos del frame (ya limitados)
   * @param {object} [modifiers] Modificadores de síntomas motores
   */
  tick(input, dt, modifiers = null) {
    if (this.moveState === PlayerState.FAINT) return;
    const body = this.body;
    const grounded = body.blocked.down;
    const dtSec = dt / 1000;
    this.elapsedSec += dtSec;

    // Coyote time y salto en buffer
    if (grounded) {
      this.coyoteTimer = PLAYER.coyoteMs;
      this.jumpCut = false;
    } else {
      this.coyoteTimer -= dt;
    }

    // Parálisis momentánea (SYM_FREEZE_RESPONSE)
    if (modifiers?.frozen) {
      this.setVelocityX(0);
      this.jumpBufferTimer = 0;
      if (this.moveState !== PlayerState.IDLE && grounded) {
        this.moveState = PlayerState.IDLE;
        this.anims.play(ANIM_BY_STATE[PlayerState.IDLE], true);
      }
      return;
    }

    this.jumpBufferTimer = input.jumpPressed ? PLAYER.jumpBufferMs : this.jumpBufferTimer - dt;

    // Movimiento horizontal + sprint + estamina (SYM_DYSPNEA)
    const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);

    if (this.recoveryTimerMs > 0) {
      this.recoveryTimerMs = Math.max(0, this.recoveryTimerMs - dt);
    }

    const wantsSprint = Boolean(input.sprint) && dir !== 0 && this.recoveryTimerMs <= 0 && this.stamina > 0;
    let speedMult = modifiers?.speedMultiplier ?? 1;

    if (wantsSprint) {
      const drainMult = modifiers?.staminaDrainMultiplier ?? 1;
      this.stamina = Math.max(0, this.stamina - BASE_STAMINA_DRAIN * drainMult * dtSec);
      speedMult *= SPRINT_MULTIPLIER;

      if (this.stamina <= 0) {
        this.recoveryTimerMs = modifiers?.recoveryDurationMs ?? 1200;
        if (modifiers?.onExhausted) modifiers.onExhausted();
      }
    } else {
      this.stamina = Math.min(this.maxStamina, this.stamina + BASE_STAMINA_REGEN * dtSec);
    }

    if (this.recoveryTimerMs > 0) {
      speedMult *= modifiers?.recoverySpeedMultiplier ?? 0.5;
    }

    if (dir !== 0) {
      let vx = dir * PLAYER.speed * speedMult;

      // Inquietud motora (SYM_MOTOR_RESTLESSNESS): micro-desviación al moverse
      if (modifiers?.restlessnessIntensity > 0) {
        const freq = modifiers.restlessnessFreq ?? 7.5;
        const maxDrift = (modifiers.restlessnessMaxDriftRatio ?? 0.25) * PLAYER.speed;
        const drift = Math.sin(this.elapsedSec * freq) * maxDrift * modifiers.restlessnessIntensity;
        vx += drift;
      }

      this.setVelocityX(vx);
      this.facing = dir;
      this.setFlipX(dir < 0);
    } else if (modifiers?.slipperyDamping > 0) {
      // Controles resbaladizos (SYM_SLIPPERY_INPUT): amortiguamiento exponencial normalizado con dt
      const factor = Math.pow(modifiers.slipperyDamping, dt / 16.6667);
      const nextVx = body.velocity.x * factor;
      this.setVelocityX(Math.abs(nextVx) < 4 ? 0 : nextVx);
    } else {
      this.setVelocityX(0);
    }

    // Salto
    if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
      this.setVelocityY(PLAYER.jumpVelocity);
      this.jumpBufferTimer = 0;
      this.coyoteTimer = 0;
      this.jumpCut = false;
    }

    // Altura variable: soltar el botón corta el ascenso
    if (!input.jumpHeld && body.velocity.y < 0 && !this.jumpCut) {
      this.setVelocityY(body.velocity.y * PLAYER.jumpCutFactor);
      this.jumpCut = true;
    }

    // Máquina de estados
    let next;
    if (!grounded) next = body.velocity.y < 0 ? PlayerState.JUMP : PlayerState.FALL;
    else next = Math.abs(body.velocity.x) > 8 ? PlayerState.RUN : PlayerState.IDLE;

    if (next !== this.moveState) {
      this.moveState = next;
      this.anims.play(ANIM_BY_STATE[next], true);
    }
  }

  /**
   * Reproduce la animación de desmayo (frames de caída/colapso del spritesheet)
   * y notifica al terminar.
   * @param {() => void} [onComplete]
   */
  playFaint(onComplete) {
    this.moveState = PlayerState.FAINT;
    this.setVelocityX(0);
    if (this.body && this.body.velocity.y < 0) {
      this.setVelocityY(0);
    }

    let finished = false;
    const done = () => {
      if (finished) return;
      finished = true;
      if (onComplete) onComplete();
    };

    if (this.scene?.anims?.exists('death')) {
      this.once('animationcomplete-death', done);
      this.anims.play('death', true);
    } else {
      done();
    }
  }
}
