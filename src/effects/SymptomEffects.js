import Phaser from 'phaser';
import { SymptomId } from '../systems/SymptomManager.js';
import { GAME_WIDTH, GAME_HEIGHT } from '../config/balance.js';
import { FONT_FAMILY } from '../config/art.js';

function lerp(a, b, t) {
  return a + (b - a) * t;
}

const TUNNEL_TEX_KEY = '__symptom_tunnel_vision';
const PULSE_TEX_KEY = '__symptom_tachycardia_vignette';

const THOUGHT_STYLES = [
  { bg: 'thought_cloud', icon: 'sym_eye', color: '#f6ebff', stroke: '#1b0f2c' },
  { bg: 'thought_jagged', icon: 'sym_alert', color: '#ffe3ea', stroke: '#2c0a16' },
  { bg: 'thought_card', icon: 'sym_heart', color: '#dff5ff', stroke: '#0c1a30' }
];

// Ranuras a la derecha del personaje para que los pensamientos lo sigan de cerca sin taparlo
const THOUGHT_SLOTS = [
  { gapX: 16, oy: -54 },
  { gapX: 24, oy: -114 },
  { gapX: 18, oy: -168 },
  { gapX: 30, oy: -84 }
];

/**
 * Efectos visuales y de mundo en Phaser para los síntomas:
 * - SYM_SCREEN_TREMOR (temblor de cámara)
 * - SYM_DIZZINESS (oscilación/rotación de cámara)
 * - SYM_TUNNEL_VISION (radial o franja/corredor en CanvasTexture)
 * - SYM_TACHYCARDIA (viñeta de pulso rojo oscuro + corazón PNG palpitante)
 * - SYM_INTRUSIVE_THOUGHTS (globos PNG variados con texto grande que siguen al personaje)
 * - SYM_SEDATION (párpados en Canvas + Zzz PNG flotantes)
 * - SYM_HYPERVIGILANCE (NPCs miran al jugador + íconos PNG de ojo/alerta)
 * - SYM_SENSORY_OVERLOAD (onomatopeyas grandes + bocina PNG)
 * - SYM_DYSPNEA (indicador PNG + texto "¡SIN AIRE!" al agotarse)
 * - SYM_FREEZE_RESPONSE (parálisis momentánea con ícono PNG + texto grande)
 */
export default class SymptomEffects {
  constructor(scene, symptomManager, {
    npcs = [],
    soundSources = [],
    stressZones = [],
    reducedEffects = false,
    onWorldObjectCreated = null
  } = {}) {
    this.scene = scene;
    this.manager = symptomManager;
    this.npcs = npcs;
    this.soundSources = soundSources;
    this.stressZones = stressZones;
    this.reducedEffects = reducedEffects;
    this.onWorldObjectCreated = onWorldObjectCreated;

    this.elapsedSec = 0;
    this.tremorX = 0;
    this.tremorY = 0;
    this.overloadTimerMs = 0;
    this.thoughtTimerMs = 0;
    this.thoughtSlotCursor = 0;
    this.thoughtStyleCursor = 0;
    this.zzzTimerMs = 0;

    // Estado de SYM_FREEZE_RESPONSE
    this.freezeRemainingMs = 0;
    this.freezeCooldownMs = 0;

    this.activeOnomatopoeias = [];
    this.activeThoughts = [];
    this.activeZzz = [];
    this.destroyed = false;

    this._createTunnelLayer();
    this._createPulseLayer();
    this._createEyelidLayer();
    this._createHeartIndicator();
    this._createFreezeIndicator();
    this._createExhaustedIndicator();

    this._onDeactivate = (id) => this.handleDeactivate(id);
    this.manager.on('deactivate', this._onDeactivate);
  }

  _registerWorldObj(obj) {
    if (this.onWorldObjectCreated) this.onWorldObjectCreated(obj);
    return obj;
  }

  _createTunnelLayer() {
    if (this.scene.textures.exists(TUNNEL_TEX_KEY)) {
      this.scene.textures.remove(TUNNEL_TEX_KEY);
    }
    this.tunnelCanvasTex = this.scene.textures.createCanvas(TUNNEL_TEX_KEY, GAME_WIDTH, GAME_HEIGHT);
    this.tunnelImage = this._registerWorldObj(
      this.scene.add.image(GAME_WIDTH / 2, GAME_HEIGHT / 2, TUNNEL_TEX_KEY)
        .setScrollFactor(0)
        .setDepth(42)
        .setVisible(false)
    );
  }

  _createPulseLayer() {
    if (this.scene.textures.exists(PULSE_TEX_KEY)) {
      this.scene.textures.remove(PULSE_TEX_KEY);
    }
    const tex = this.scene.textures.createCanvas(PULSE_TEX_KEY, GAME_WIDTH, GAME_HEIGHT);
    const ctx = tex.getContext();
    const cx = GAME_WIDTH / 2;
    const cy = GAME_HEIGHT / 2;
    const outerR = Math.hypot(cx, cy);
    const grad = ctx.createRadialGradient(cx, cy, GAME_HEIGHT * 0.24, cx, cy, outerR);
    grad.addColorStop(0, 'rgba(150, 0, 22, 0)');
    grad.addColorStop(0.62, 'rgba(150, 0, 22, 0.45)');
    grad.addColorStop(1, 'rgba(115, 0, 18, 1)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
    tex.refresh();

    this.pulseImage = this._registerWorldObj(
      this.scene.add.image(GAME_WIDTH / 2, GAME_HEIGHT / 2, PULSE_TEX_KEY)
        .setScrollFactor(0)
        .setDepth(41)
        .setAlpha(0)
        .setVisible(false)
    );
  }

  _createEyelidLayer() {
    this.topEyelid = this._registerWorldObj(
      this.scene.add.rectangle(GAME_WIDTH / 2, 0, GAME_WIDTH, 1, 0x050508, 0.97)
        .setOrigin(0.5, 0)
        .setScrollFactor(0)
        .setDepth(43)
        .setVisible(false)
    );
    this.bottomEyelid = this._registerWorldObj(
      this.scene.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT, GAME_WIDTH, 1, 0x050508, 0.97)
        .setOrigin(0.5, 1)
        .setScrollFactor(0)
        .setDepth(43)
        .setVisible(false)
    );
  }

  _createHeartIndicator() {
    this.heartSprite = this._registerWorldObj(
      this.scene.add.image(0, 0, 'sym_heart')
        .setOrigin(0.5)
        .setDepth(34)
        .setVisible(false)
    );
  }

  _createFreezeIndicator() {
    const container = this._registerWorldObj(
      this.scene.add.container(0, 0).setDepth(39).setVisible(false)
    );
    const icon = this.scene.add.image(-76, -12, 'sym_freeze').setScale(1.2);
    const label = this.scene.add.text(12, -12, '¡BLOQUEADO!', {
      fontFamily: FONT_FAMILY,
      fontSize: '22px',
      color: '#ffe875',
      stroke: '#1a0c24',
      strokeThickness: 5
    }).setOrigin(0.5);
    container.add([icon, label]);
    this.freezeBadge = container;
  }

  _createExhaustedIndicator() {
    const container = this._registerWorldObj(
      this.scene.add.container(0, 0).setDepth(37).setVisible(false)
    );
    const icon = this.scene.add.image(-64, -10, 'sym_sweat').setScale(1.2);
    const label = this.scene.add.text(12, -10, '¡SIN AIRE!', {
      fontFamily: FONT_FAMILY,
      fontSize: '20px',
      color: '#9ee8ff',
      stroke: '#0d1a2e',
      strokeThickness: 5
    }).setOrigin(0.5);
    container.add([icon, label]);
    this.exhaustedBadge = container;
  }

  get isPlayerFrozen() {
    return this.freezeRemainingMs > 0;
  }

  handleDeactivate(id) {
    if (this.destroyed) return;
    switch (id) {
      case SymptomId.SCREEN_TREMOR:
        this.tremorX = 0;
        this.tremorY = 0;
        break;
      case SymptomId.DIZZINESS:
        if (this.scene.cameras?.main) {
          this.scene.cameras.main.setRotation(0);
        }
        break;
      case SymptomId.TUNNEL_VISION:
        this.tunnelImage.setVisible(false);
        break;
      case SymptomId.TACHYCARDIA:
        this.pulseImage.setAlpha(0).setVisible(false);
        this.heartSprite.setVisible(false);
        break;
      case SymptomId.INTRUSIVE_THOUGHTS:
        this.thoughtTimerMs = 0;
        this._clearThoughts();
        break;
      case SymptomId.SEDATION:
        this.topEyelid.setVisible(false);
        this.bottomEyelid.setVisible(false);
        this.zzzTimerMs = 0;
        this._clearZzz();
        break;
      case SymptomId.HYPERVIGILANCE:
        this._resetNpcs();
        break;
      case SymptomId.SENSORY_OVERLOAD:
        this.overloadTimerMs = 0;
        this._clearOnomatopoeias();
        break;
      case SymptomId.FREEZE_RESPONSE:
        this.freezeRemainingMs = 0;
        this.freezeBadge.setVisible(false);
        break;
      default:
        break;
    }
  }

  /**
   * Actualiza todos los efectos visuales y de mundo.
   * @param {import('../entities/Player.js').default} player
   * @param {number} dtMs
   */
  update(player, dtMs) {
    if (this.destroyed) return;
    this.elapsedSec += dtMs / 1000;

    this._updateTremor();
    this._updateDizziness();
    this._updatePulse(player);
    this._updateTunnelVision(player);
    this._updateEyelids(player, dtMs);
    this._updateIntrusiveThoughts(player, dtMs);
    this._updateHypervigilance(player);
    this._updateSensoryOverload(player, dtMs);
    this._updateFreezeResponse(player, dtMs);
    this._updateExhaustedBadge(player);
  }

  _updateTremor() {
    const state = this.manager.getSymptom(SymptomId.SCREEN_TREMOR);
    if (!state?.active) {
      this.tremorX = 0;
      this.tremorY = 0;
      return;
    }
    const p = state.params;
    const scale = this.reducedEffects ? 0.45 : 1;
    const amp = lerp(p.minAmplitudePx ?? 1.4, p.maxAmplitudePx ?? 7.5, state.intensity) * scale;
    const t = this.elapsedSec;
    this.tremorX = (Math.sin(t * 29.0) * 0.65 + Math.sin(t * 47.3) * 0.35) * amp;
    this.tremorY = (Math.cos(t * 33.7) * 0.65 + Math.sin(t * 53.1) * 0.35) * amp;
  }

  _updateDizziness() {
    const cam = this.scene.cameras?.main;
    if (!cam) return;
    const state = this.manager.getSymptom(SymptomId.DIZZINESS);
    if (!state?.active) {
      if (cam.rotation !== 0) cam.setRotation(0);
      return;
    }
    const p = state.params;
    const freq = p.frequency ?? 1.8;
    const maxRot = (p.maxRotationRad ?? 0.065) * (this.reducedEffects ? 0.45 : 1);
    cam.setRotation(Math.sin(this.elapsedSec * freq) * maxRot * state.intensity);
  }

  _updatePulse(player) {
    const state = this.manager.getSymptom(SymptomId.TACHYCARDIA);
    if (!state?.active) {
      if (this.pulseImage.visible) this.pulseImage.setAlpha(0).setVisible(false);
      if (this.heartSprite.visible) this.heartSprite.setVisible(false);
      return;
    }
    const p = state.params;
    // Frecuencia segura para fotosensibilidad (< 2 Hz)
    const bpmRate = lerp(6.6, 10.6, state.intensity);
    const wave = Math.max(0, Math.sin(this.elapsedSec * bpmRate));
    const pulse = Math.pow(wave, 4);
    const maxAlpha = (p.maxVignetteAlpha ?? 0.52) * (this.reducedEffects ? 0.55 : 1);
    const alpha = pulse * maxAlpha * (0.35 + 0.65 * state.intensity);
    this.pulseImage.setVisible(alpha > 0.005).setAlpha(alpha);

    // Corazón PNG palpitando al lado del personaje
    const heartScale = 0.85 + pulse * 0.55;
    this.heartSprite
      .setVisible(true)
      .setPosition(player.x - player.facing * 26, player.y - 52)
      .setScale(this.reducedEffects ? 0.95 : heartScale)
      .setAlpha(0.55 + pulse * 0.45);
  }

  _updateTunnelVision(player) {
    const state = this.manager.getSymptom(SymptomId.TUNNEL_VISION);
    if (!state?.active) {
      if (this.tunnelImage.visible) this.tunnelImage.setVisible(false);
      return;
    }

    const cam = this.scene.cameras.main;
    const px = Phaser.Math.Clamp(player.x - cam.scrollX, 0, GAME_WIDTH);
    const py = Phaser.Math.Clamp(player.y - cam.scrollY, 0, GAME_HEIGHT);

    const p = state.params;
    const intensity = this.reducedEffects ? state.intensity * 0.6 : state.intensity;
    const outerAlpha = lerp(p.minOuterAlpha ?? 0.52, p.maxOuterAlpha ?? 0.96, intensity);
    const ctx = this.tunnelCanvasTex.getContext();

    ctx.clearRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

    if (p.mode === 'corridor') {
      ctx.save();
      ctx.fillStyle = `rgba(0, 0, 0, ${outerAlpha.toFixed(3)})`;
      ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

      ctx.globalCompositeOperation = 'destination-out';
      const corridorH = lerp(GAME_HEIGHT * 0.52, GAME_HEIGHT * 0.16, intensity);
      const facingX = player.facing >= 0 ? 1 : -1;
      const startX = facingX > 0 ? px - 48 : 0;
      const width = facingX > 0 ? GAME_WIDTH - startX : px + 48;

      const grad = ctx.createLinearGradient(0, py - corridorH / 2, 0, py + corridorH / 2);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(0.2, 'rgba(0,0,0,1)');
      grad.addColorStop(0.8, 'rgba(0,0,0,1)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(Math.max(0, startX), py - corridorH / 2, Math.max(0, width), corridorH);
      ctx.restore();
    } else {
      const innerR = lerp(
        (p.maxRadiusRatio ?? 0.42) * GAME_WIDTH,
        (p.minRadiusRatio ?? 0.10) * GAME_WIDTH,
        intensity
      );
      const outerR = Math.max(innerR + 110, GAME_WIDTH * 0.62);
      const grad = ctx.createRadialGradient(px, py, innerR, px, py, outerR);
      grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
      grad.addColorStop(0.6, `rgba(0, 0, 0, ${(outerAlpha * 0.78).toFixed(3)})`);
      grad.addColorStop(1, `rgba(0, 0, 0, ${outerAlpha.toFixed(3)})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
    }

    this.tunnelCanvasTex.refresh();
    this.tunnelImage.setVisible(true);
  }

  _updateEyelids(player, dtMs) {
    const state = this.manager.getSymptom(SymptomId.SEDATION);
    if (!state?.active) {
      if (this.topEyelid.visible) {
        this.topEyelid.setVisible(false);
        this.bottomEyelid.setVisible(false);
      }
      return;
    }

    const p = state.params;
    const maxRatio = (p.maxEyelidRatio ?? 0.34) * (this.reducedEffects ? 0.6 : 1);
    const blinkWave = 0.38 + 0.62 * Math.pow(0.5 + 0.5 * Math.sin(this.elapsedSec * 1.35), 2);
    const height = Math.max(1, GAME_HEIGHT * maxRatio * (0.25 + 0.75 * state.intensity) * blinkWave);

    this.topEyelid.setVisible(true).setDisplaySize(GAME_WIDTH, height);
    this.bottomEyelid.setVisible(true).setDisplaySize(GAME_WIDTH, height);

    // Zzz PNG flotando desde la cabeza del personaje
    this.zzzTimerMs -= dtMs;
    if (this.zzzTimerMs <= 0) {
      this.zzzTimerMs = lerp(1400, 650, state.intensity);
      const zzz = this._registerWorldObj(
        this.scene.add.image(player.x + Phaser.Math.Between(-14, 18), player.y - 46, 'sym_zzz')
          .setScale(1.15)
          .setDepth(36)
          .setAlpha(0)
      );
      this.activeZzz.push(zzz);
      this.scene.tweens.add({
        targets: zzz,
        alpha: { from: 0, to: 0.95 },
        y: zzz.y - 44,
        x: zzz.x + Phaser.Math.Between(-12, 16),
        scale: 1.45,
        duration: 1300,
        ease: 'Sine.easeOut',
        onComplete: () => {
          const idx = this.activeZzz.indexOf(zzz);
          if (idx !== -1) this.activeZzz.splice(idx, 1);
          if (zzz.scene) zzz.destroy();
        }
      });
    }
  }

  _clearZzz() {
    for (let i = 0; i < this.activeZzz.length; i++) {
      const z = this.activeZzz[i];
      if (z && z.scene) z.destroy();
    }
    this.activeZzz.length = 0;
  }

  /**
   * SYM_INTRUSIVE_THOUGHTS: globos PNG variados con texto grande que siguen al personaje.
   */
  _updateIntrusiveThoughts(player, dtMs) {
    const cam = this.scene.cameras.main;

    // Actualizar posición de todos los pensamientos activos para que sigan al personaje
    for (let i = this.activeThoughts.length - 1; i >= 0; i--) {
      const t = this.activeThoughts[i];
      t.ageMs += dtMs;
      if (t.ageMs >= t.durationMs) {
        if (t.container.scene) t.container.destroy();
        this.activeThoughts.splice(i, 1);
        continue;
      }

      const progress = t.ageMs / t.durationMs;
      const bob = this.reducedEffects ? 0 : Math.sin(this.elapsedSec * 4.2 + t.phase) * 3.5;
      const targetX = Phaser.Math.Clamp(
        player.x + t.ox,
        cam.scrollX + t.halfW + 14,
        cam.scrollX + GAME_WIDTH - t.halfW - 14
      );
      const targetY = Phaser.Math.Clamp(
        player.y + t.oy + bob,
        56,
        GAME_HEIGHT - 88
      );

      // Seguimiento cercano al jugador
      const followLerp = Math.min(1, dtMs * 0.032);
      t.container.x = lerp(t.container.x, targetX, followLerp);
      t.container.y = lerp(t.container.y, targetY, followLerp);

      // Curva de opacidad y escala (entrada con énfasis, lectura estable, salida suave)
      if (progress < 0.14) {
        const k = progress / 0.14;
        t.container.setAlpha(k);
        t.container.setScale(this.reducedEffects ? 1 : lerp(0.78, 1.04, k));
      } else if (progress < 0.24) {
        const k = (progress - 0.14) / 0.1;
        t.container.setAlpha(1);
        t.container.setScale(this.reducedEffects ? 1 : lerp(1.04, 1.0, k));
      } else if (progress > 0.78) {
        const k = (1 - progress) / 0.22;
        t.container.setAlpha(Math.max(0, k));
      } else {
        t.container.setAlpha(1);
        t.container.setScale(1);
      }
    }

    const state = this.manager.getSymptom(SymptomId.INTRUSIVE_THOUGHTS);
    if (!state?.active) return;

    const p = state.params;
    const minMs = p.minIntervalMs ?? 1700;
    const maxMs = p.maxIntervalMs ?? 4500;
    const interval = lerp(maxMs, minMs, state.intensity);

    this.thoughtTimerMs -= dtMs;
    if (this.thoughtTimerMs <= 0) {
      this.thoughtTimerMs = interval;
      this._spawnFollowingThought(player, p.messages, p.durationMs ?? 2800);
    }
  }

  _spawnFollowingThought(player, messages, durationMs) {
    if (!Array.isArray(messages) || messages.length === 0) return;
    if (this.activeThoughts.length >= 3) return;

    const msg = messages[Math.floor(Math.random() * messages.length)];
    const style = THOUGHT_STYLES[this.thoughtStyleCursor % THOUGHT_STYLES.length];
    this.thoughtStyleCursor++;

    const slot = THOUGHT_SLOTS[this.thoughtSlotCursor % THOUGHT_SLOTS.length];
    this.thoughtSlotCursor++;

    const text = this.scene.add.text(14, -4, msg, {
      fontFamily: FONT_FAMILY,
      fontSize: '21px',
      color: style.color,
      stroke: style.stroke,
      strokeThickness: 4
    }).setOrigin(0.5);

    const bubbleW = Math.max(190, Math.ceil(text.width + 66));
    const bubbleH = 62;
    const bg = this.scene.add.image(0, 0, style.bg)
      .setDisplaySize(bubbleW, bubbleH);

    const icon = this.scene.add.image(-bubbleW / 2 + 24, -4, style.icon)
      .setScale(0.95);

    const halfW = bubbleW / 2;
    const ox = halfW + slot.gapX;
    const startX = player.x + ox;
    const startY = player.y + slot.oy;
    const container = this._registerWorldObj(
      this.scene.add.container(startX, startY, [bg, icon, text])
        .setDepth(38)
        .setAlpha(0)
    );

    this.activeThoughts.push({
      container,
      ox,
      oy: slot.oy,
      halfW,
      ageMs: 0,
      durationMs,
      phase: Math.random() * Math.PI * 2
    });
  }

  _clearThoughts() {
    for (let i = 0; i < this.activeThoughts.length; i++) {
      const t = this.activeThoughts[i];
      if (t.container?.scene) t.container.destroy();
    }
    this.activeThoughts.length = 0;
  }

  _updateHypervigilance(player) {
    const state = this.manager.getSymptom(SymptomId.HYPERVIGILANCE);
    if (!state?.active) return;

    const p = state.params;
    const alertRadius = lerp(p.minRadiusPx ?? 140, p.maxRadiusPx ?? 220, state.intensity);

    for (let i = 0; i < this.npcs.length; i++) {
      const npc = this.npcs[i];
      const dx = player.x - npc.sprite.x;
      const dy = player.y - npc.sprite.y;
      const dist = Math.hypot(dx, dy);
      const alerted = dist <= alertRadius;

      if (alerted) {
        const angle = Math.atan2(dy, dx);
        npc.sprite.setFlipX(Math.cos(angle) < 0);
        const pulseScale = this.reducedEffects ? 1.15 : 1.1 + Math.sin(this.elapsedSec * 7 + i) * 0.15;
        npc.alertIcon
          .setVisible(true)
          .setScale(pulseScale)
          .setPosition(
            npc.sprite.x,
            npc.sprite.y - npc.height - 10 + Math.sin(this.elapsedSec * 6 + i) * 3
          );
      } else if (npc.alertIcon.visible) {
        npc.alertIcon.setVisible(false);
        npc.sprite.setFlipX(npc.defaultFlipX);
      }
    }
  }

  _resetNpcs() {
    for (let i = 0; i < this.npcs.length; i++) {
      const npc = this.npcs[i];
      npc.alertIcon.setVisible(false);
      npc.sprite.setFlipX(npc.defaultFlipX);
    }
  }

  _updateSensoryOverload(player, dtMs) {
    const state = this.manager.getSymptom(SymptomId.SENSORY_OVERLOAD);
    if (!state?.active) return;

    this.overloadTimerMs -= dtMs;
    if (this.overloadTimerMs > 0) return;

    this.overloadTimerMs = lerp(1450, 580, state.intensity);
    const words = state.params.onomatopoeias || ['¡PIII!', 'murmullo...', 'pasos', '¡CLAXON!'];
    const word = words[Math.floor(Math.random() * words.length)];

    const cam = this.scene.cameras.main;
    let sx = null;
    let sy = null;
    const visibleSources = [];
    for (let i = 0; i < this.soundSources.length; i++) {
      const src = this.soundSources[i];
      if (src.x >= cam.scrollX + 40 && src.x <= cam.scrollX + GAME_WIDTH - 40) {
        visibleSources.push(src);
      }
    }

    if (visibleSources.length > 0) {
      const chosen = visibleSources[Math.floor(Math.random() * visibleSources.length)];
      sx = chosen.x + Phaser.Math.Between(-28, 28);
      sy = chosen.y + Phaser.Math.Between(-36, 8);
    } else {
      const side = Math.random() < 0.5 ? -1 : 1;
      sx = cam.scrollX + GAME_WIDTH / 2 + side * Phaser.Math.Between(140, 340);
      sy = Phaser.Math.Between(100, GAME_HEIGHT - 130);
    }

    const txt = this.scene.add.text(16, 0, word, {
      fontFamily: FONT_FAMILY,
      fontSize: `${Phaser.Math.Between(24, 32)}px`,
      color: '#ffd966',
      stroke: '#1c0c29',
      strokeThickness: 5
    }).setOrigin(0.5);

    const icon = this.scene.add.image(-txt.width / 2 - 6, 0, 'sym_sound_wave')
      .setScale(1.15);

    const container = this._registerWorldObj(
      this.scene.add.container(sx, sy, [icon, txt])
        .setDepth(35)
        .setAlpha(0)
        .setScale(0.75)
    );

    this.activeOnomatopoeias.push(container);
    this.scene.tweens.add({
      targets: container,
      alpha: { from: 0, to: 1 },
      scale: { from: 0.75, to: 1.05 },
      y: sy - 20,
      duration: 240,
      ease: 'Back.easeOut',
      onComplete: () => {
        if (this.destroyed || !container.scene) return;
        this.scene.tweens.add({
          targets: container,
          alpha: 0,
          y: sy - 42,
          delay: 580,
          duration: 380,
          ease: 'Quad.easeIn',
          onComplete: () => {
            const idx = this.activeOnomatopoeias.indexOf(container);
            if (idx !== -1) this.activeOnomatopoeias.splice(idx, 1);
            if (container.scene) container.destroy();
          }
        });
      }
    });
  }

  _clearOnomatopoeias() {
    for (let i = 0; i < this.activeOnomatopoeias.length; i++) {
      const item = this.activeOnomatopoeias[i];
      if (item && item.scene) item.destroy();
    }
    this.activeOnomatopoeias.length = 0;
  }

  _updateFreezeResponse(player, dtMs) {
    if (this.freezeCooldownMs > 0) {
      this.freezeCooldownMs = Math.max(0, this.freezeCooldownMs - dtMs);
    }

    if (this.freezeRemainingMs > 0) {
      this.freezeRemainingMs = Math.max(0, this.freezeRemainingMs - dtMs);
      this.freezeBadge
        .setVisible(true)
        .setPosition(player.x, player.y - 52);
      if (this.freezeRemainingMs <= 0) {
        this.freezeBadge.setVisible(false);
      }
      return;
    }

    const state = this.manager.getSymptom(SymptomId.FREEZE_RESPONSE);
    if (!state?.active || this.freezeCooldownMs > 0) return;

    for (let i = 0; i < this.stressZones.length; i++) {
      const z = this.stressZones[i];
      if (
        player.x >= z.x &&
        player.x <= z.x + z.w &&
        player.y >= z.y &&
        player.y <= z.y + z.h
      ) {
        const p = state.params;
        this.freezeRemainingMs = p.freezeDurationMs ?? 550;
        this.freezeCooldownMs = p.cooldownMs ?? 6000;
        this.freezeBadge
          .setVisible(true)
          .setPosition(player.x, player.y - 52);
        break;
      }
    }
  }

  _updateExhaustedBadge(player) {
    if (player.recoveryTimerMs > 0) {
      this.exhaustedBadge
        .setVisible(true)
        .setPosition(player.x, player.y - 52);
    } else if (this.exhaustedBadge.visible) {
      this.exhaustedBadge.setVisible(false);
    }
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.manager.off('deactivate', this._onDeactivate);
    if (this.scene.cameras?.main) {
      this.scene.cameras.main.setRotation(0);
    }
    this._resetNpcs();
    this._clearOnomatopoeias();
    this._clearThoughts();
    this._clearZzz();
    if (this.tunnelImage?.scene) this.tunnelImage.destroy();
    if (this.pulseImage?.scene) this.pulseImage.destroy();
    if (this.topEyelid?.scene) this.topEyelid.destroy();
    if (this.bottomEyelid?.scene) this.bottomEyelid.destroy();
    if (this.heartSprite?.scene) this.heartSprite.destroy();
    if (this.freezeBadge?.scene) this.freezeBadge.destroy();
    if (this.exhaustedBadge?.scene) this.exhaustedBadge.destroy();
    if (this.scene.textures?.exists(TUNNEL_TEX_KEY)) {
      this.scene.textures.remove(TUNNEL_TEX_KEY);
    }
    if (this.scene.textures?.exists(PULSE_TEX_KEY)) {
      this.scene.textures.remove(PULSE_TEX_KEY);
    }
  }
}
