import defaultConfig from '../data/symptoms.json' with { type: 'json' };

export const SymptomId = Object.freeze({
  SCREEN_TREMOR: 'SYM_SCREEN_TREMOR',
  TACHYCARDIA: 'SYM_TACHYCARDIA',
  MOTOR_RESTLESSNESS: 'SYM_MOTOR_RESTLESSNESS',
  INTRUSIVE_THOUGHTS: 'SYM_INTRUSIVE_THOUGHTS',
  TUNNEL_VISION: 'SYM_TUNNEL_VISION',
  HYPERVIGILANCE: 'SYM_HYPERVIGILANCE',
  DEREALIZATION: 'SYM_DEREALIZATION',
  SENSORY_OVERLOAD: 'SYM_SENSORY_OVERLOAD',
  SLIPPERY_INPUT: 'SYM_SLIPPERY_INPUT',
  DYSPNEA: 'SYM_DYSPNEA',
  FREEZE_RESPONSE: 'SYM_FREEZE_RESPONSE',
  DIZZINESS: 'SYM_DIZZINESS',
  SEDATION: 'SYM_SEDATION'
});

export const SymptomType = Object.freeze({
  SUBTHERAPEUTIC: 'subtherapeutic',
  SUPRATHERAPEUTIC: 'supratherapeutic'
});

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

/**
 * Gestor desacoplado de síntomas controlados por concentración plasmática (0-100).
 * Lógica pura (sin dependencias de Phaser ni DOM), testeable con Node.
 *
 * Eventos:
 * - 'activate' (id, state)
 * - 'deactivate' (id, state)
 * - 'update' (statesById, dtMs)
 */
export default class SymptomManager {
  /**
   * @param {object} [config] Configuración con formato de symptoms.json
   */
  constructor(config = defaultConfig) {
    this.therapeuticWindow = {
      min: config?.therapeuticWindow?.min ?? 45,
      max: config?.therapeuticWindow?.max ?? 85
    };
    this._listeners = {};
    this._states = new Map();
    this._stateList = [];
    this.concentration = (this.therapeuticWindow.min + this.therapeuticWindow.max) / 2;

    const list = Array.isArray(config?.symptoms) ? config.symptoms : [];
    for (let i = 0; i < list.length; i++) {
      const def = list[i];
      const state = {
        id: def.id,
        type: def.type,
        title: def.title || def.id,
        reason: def.reason || '',
        icon: def.icon || 'sym_alert',
        activateThreshold: def.activateThreshold,
        deactivateThreshold: def.deactivateThreshold,
        maxEffectAt: def.maxEffectAt,
        params: def.params || {},
        active: false,
        intensity: 0
      };
      this._states.set(def.id, state);
      this._stateList.push(state);
    }
  }

  on(event, fn) {
    (this._listeners[event] ||= []).push(fn);
    return this;
  }

  off(event, fn) {
    const list = this._listeners[event];
    if (list) this._listeners[event] = list.filter((f) => f !== fn);
    return this;
  }

  _emit(event, ...args) {
    const list = this._listeners[event];
    if (!list) return;
    for (let i = 0; i < list.length; i++) {
      list[i](...args);
    }
  }

  /**
   * Evalúa histéresis e intensidad para cada síntoma dada la concentración actual.
   * @param {number} plasmaConcentration Concentración normalizada [0, 100]
   * @param {number} [dtMs=0] Delta de tiempo en milisegundos
   */
  update(plasmaConcentration, dtMs = 0) {
    const c = clamp(Number.isFinite(plasmaConcentration) ? plasmaConcentration : 0, 0, 100);
    this.concentration = c;

    for (let i = 0; i < this._stateList.length; i++) {
      const s = this._stateList[i];
      const isSub = s.type === SymptomType.SUBTHERAPEUTIC;

      if (!s.active) {
        const shouldActivate = isSub
          ? c <= s.activateThreshold
          : c >= s.activateThreshold;
        if (shouldActivate) {
          s.active = true;
          s.intensity = this._computeIntensity(s, c);
          this._emit('activate', s.id, s);
        }
      } else {
        const shouldDeactivate = isSub
          ? c >= s.deactivateThreshold
          : c <= s.deactivateThreshold;
        if (shouldDeactivate) {
          s.active = false;
          s.intensity = 0;
          this._emit('deactivate', s.id, s);
        } else {
          s.intensity = this._computeIntensity(s, c);
        }
      }
    }

    this._emit('update', this._states, dtMs);
  }

  _computeIntensity(s, c) {
    if (s.type === SymptomType.SUBTHERAPEUTIC) {
      const denom = s.activateThreshold - s.maxEffectAt;
      if (denom <= 0) return 1;
      return clamp((s.activateThreshold - c) / denom, 0, 1);
    }
    const denom = s.maxEffectAt - s.activateThreshold;
    if (denom <= 0) return 1;
    return clamp((c - s.activateThreshold) / denom, 0, 1);
  }

  /** Desactiva inmediatamente todos los síntomas activos y dispara 'deactivate'. */
  reset() {
    for (let i = 0; i < this._stateList.length; i++) {
      const s = this._stateList[i];
      if (s.active) {
        s.active = false;
        s.intensity = 0;
        this._emit('deactivate', s.id, s);
      }
    }
  }

  isActive(id) {
    const s = this._states.get(id);
    return s ? s.active : false;
  }

  getIntensity(id) {
    const s = this._states.get(id);
    return s && s.active ? s.intensity : 0;
  }

  getSymptom(id) {
    return this._states.get(id) || null;
  }

  getActiveIds() {
    const ids = [];
    for (let i = 0; i < this._stateList.length; i++) {
      if (this._stateList[i].active) ids.push(this._stateList[i].id);
    }
    return ids;
  }
}
