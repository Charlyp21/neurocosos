import { SymptomId } from '../systems/SymptomManager.js';

function lerp(a, b, t) {
  return a + (b - a) * t;
}

/**
 * Controlador CSS desacoplado sobre el <canvas> del mundo para:
 * - SYM_DEREALIZATION: desaturación, contraste y desenfoque perceptivo
 * - SYM_DIZZINESS: desenfoque por mareo
 *
 * Restaura siempre `canvas.style.filter = 'none'` al desactivarse.
 */
export default class SymptomOverlay {
  constructor(canvas, symptomManager, { reducedEffects = false } = {}) {
    this.canvas = canvas;
    this.manager = symptomManager;
    this.reducedEffects = reducedEffects;
    this.destroyed = false;
    this.lastFilter = 'none';

    this._onDeactivate = (id) => this.handleDeactivate(id);
    this.manager.on('deactivate', this._onDeactivate);
  }

  handleDeactivate(id) {
    if (id === SymptomId.DEREALIZATION || id === SymptomId.DIZZINESS) {
      this.updateCanvasFilter();
    }
  }

  update() {
    if (this.destroyed) return;
    this.updateCanvasFilter();
  }

  updateCanvasFilter() {
    if (!this.canvas) return;

    const dereal = this.manager.getSymptom(SymptomId.DEREALIZATION);
    const dizzy = this.manager.getSymptom(SymptomId.DIZZINESS);

    const derealActive = Boolean(dereal?.active);
    const dizzyActive = Boolean(dizzy?.active);

    if (!derealActive && !dizzyActive) {
      if (this.lastFilter !== 'none') {
        this.canvas.style.filter = 'none';
        this.lastFilter = 'none';
      }
      return;
    }

    const parts = [];
    let blurPx = 0;

    if (derealActive) {
      const p = dereal.params;
      const t = this.reducedEffects ? dereal.intensity * 0.55 : dereal.intensity;
      const saturate = lerp(100, p.minSaturatePct ?? 22, t);
      const contrast = lerp(100, p.maxContrastPct ?? 125, t);
      blurPx = Math.max(blurPx, lerp(0, p.maxBlurPx ?? 2.0, t));
      parts.push(`saturate(${saturate.toFixed(1)}%)`);
      parts.push(`contrast(${contrast.toFixed(1)}%)`);
    }

    if (dizzyActive) {
      const p = dizzy.params;
      const t = this.reducedEffects ? dizzy.intensity * 0.5 : dizzy.intensity;
      blurPx = Math.max(blurPx, lerp(0, p.maxBlurPx ?? 1.4, t));
    }

    if (blurPx > 0.02) {
      parts.push(`blur(${blurPx.toFixed(2)}px)`);
    }

    const filter = parts.length > 0 ? parts.join(' ') : 'none';
    if (filter !== this.lastFilter) {
      this.canvas.style.filter = filter;
      this.lastFilter = filter;
    }
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.manager.off('deactivate', this._onDeactivate);
    if (this.canvas) {
      this.canvas.style.filter = 'none';
      this.lastFilter = 'none';
    }
  }
}
