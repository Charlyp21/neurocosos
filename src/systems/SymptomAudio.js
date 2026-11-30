import { SymptomId } from './SymptomManager.js';

function lerp(a, b, t) {
  return a + (b - a) * t;
}

/**
 * Motor de audio procedural basado en Web Audio API para síntomas:
 * - SYM_TACHYCARDIA: bucle de latido cardíaco con playbackRate y ganancia dinámicos
 * - SYM_SENSORY_OVERLOAD: ruido ambiental enrutado por BiquadFilterNode (highshelf 2200 Hz)
 * - SYM_DYSPNEA: sonido breve de respiración agitada al agotarse la estamina
 */
export default class SymptomAudio {
  constructor(symptomManager) {
    this.manager = symptomManager;
    this.ctx = null;
    this.destroyed = false;

    this.heartbeatBuffer = null;
    this.heartbeatSource = null;
    this.heartbeatGain = null;

    this.ambientBuffer = null;
    this.ambientSource = null;
    this.ambientFilter = null;
    this.ambientGain = null;

    this.noiseBuffer = null;

    // Música de nivel (Phaser Sound) modulada por los síntomas
    this.bgm = null;
    this.bgmBaseVolume = 0.45;
    this.elapsedSec = 0;
    this.currentMusicRate = 1;
    this.currentMusicVolume = 0.45;
    this.currentMusicDetune = 0;
    this.dropoutCooldownMs = 0;
    this.dropoutRemainingMs = 0;

    this._onUnlock = () => this._unlock();
    if (typeof window !== 'undefined') {
      window.addEventListener('pointerdown', this._onUnlock, { passive: true });
      window.addEventListener('keydown', this._onUnlock, { passive: true });
    }

    this._onActivate = (id, state) => this.handleActivate(id, state);
    this._onDeactivate = (id) => this.handleDeactivate(id);
    this.manager.on('activate', this._onActivate);
    this.manager.on('deactivate', this._onDeactivate);
  }

  _ensureContext() {
    if (this.destroyed || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    return this.ctx;
  }

  _unlock() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    // Si algún síntoma de audio ya estaba activo antes del primer clic/tecla, iniciarlo ahora
    const tachy = this.manager.getSymptom(SymptomId.TACHYCARDIA);
    if (tachy?.active && !this.heartbeatSource) {
      this._startHeartbeat(tachy);
    }
    const overload = this.manager.getSymptom(SymptomId.SENSORY_OVERLOAD);
    if (overload?.active && !this.ambientSource) {
      this._startAmbient(overload);
    }
  }

  _createHeartbeatBuffer(ctx) {
    if (this.heartbeatBuffer) return this.heartbeatBuffer;
    const sampleRate = ctx.sampleRate;
    const duration = 0.95; // ~63 BPM base; a 1.65x llega a ~104 BPM
    const length = Math.floor(sampleRate * duration);
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);

    // Dos pulsos "lub-dub" suaves de baja frecuencia
    const addBeat = (startSec, durSec, freqStart, freqEnd, amp) => {
      const start = Math.floor(startSec * sampleRate);
      const count = Math.floor(durSec * sampleRate);
      for (let i = 0; i < count && start + i < length; i++) {
        const t = i / sampleRate;
        const p = i / count;
        const env = Math.sin(Math.PI * p) * Math.exp(-p * 3.5);
        const freq = lerp(freqStart, freqEnd, p);
        data[start + i] += Math.sin(2 * Math.PI * freq * t) * env * amp;
      }
    };

    addBeat(0.06, 0.14, 78, 42, 0.9);
    addBeat(0.28, 0.11, 64, 36, 0.6);

    this.heartbeatBuffer = buffer;
    return buffer;
  }

  _createAmbientBuffer(ctx) {
    if (this.ambientBuffer) return this.ambientBuffer;
    const sampleRate = ctx.sampleRate;
    const duration = 3.0;
    const length = Math.floor(sampleRate * duration);
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);

    // Ruido urbano suave (filtro paso bajo simple + ligero siseo)
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.08 * white) / 1.08;
      // Crossfade suave en bordes para loop sin clic
      let fade = 1;
      const edge = Math.floor(sampleRate * 0.05);
      if (i < edge) fade = i / edge;
      else if (i > length - edge) fade = (length - i) / edge;
      data[i] = (last * 0.75 + white * 0.15) * fade;
    }

    this.ambientBuffer = buffer;
    return buffer;
  }

  _createNoiseBuffer(ctx) {
    if (this.noiseBuffer) return this.noiseBuffer;
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * 1.0);
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  _startHeartbeat(state) {
    const ctx = this._ensureContext();
    if (!ctx || ctx.state === 'closed') return;
    this._stopHeartbeat();

    const source = ctx.createBufferSource();
    source.buffer = this._createHeartbeatBuffer(ctx);
    source.loop = true;

    const gain = ctx.createGain();
    const p = state.params;
    source.playbackRate.value = lerp(p.minPlaybackRate ?? 1.0, p.maxPlaybackRate ?? 1.65, state.intensity);
    gain.gain.value = lerp(p.minGain ?? 0.15, p.maxGain ?? 0.75, state.intensity);

    source.connect(gain);
    gain.connect(ctx.destination);
    source.start();

    this.heartbeatSource = source;
    this.heartbeatGain = gain;
  }

  _stopHeartbeat() {
    if (this.heartbeatGain && this.ctx) {
      try {
        this.heartbeatGain.gain.setValueAtTime(0, this.ctx.currentTime);
      } catch { /* ignore */ }
    }
    if (this.heartbeatSource) {
      try {
        this.heartbeatSource.stop();
        this.heartbeatSource.disconnect();
      } catch { /* ignore */ }
      this.heartbeatSource = null;
    }
    if (this.heartbeatGain) {
      try {
        this.heartbeatGain.disconnect();
      } catch { /* ignore */ }
      this.heartbeatGain = null;
    }
  }

  _startAmbient(state) {
    const ctx = this._ensureContext();
    if (!ctx || ctx.state === 'closed') return;
    this._stopAmbient();

    const source = ctx.createBufferSource();
    source.buffer = this._createAmbientBuffer(ctx);
    source.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'highshelf';
    filter.frequency.value = state.params.highShelfFreqHz ?? 2200;
    filter.gain.value = lerp(0, state.params.maxShelfGainDb ?? 10, state.intensity);

    const gain = ctx.createGain();
    gain.gain.value = lerp(0.03, 0.14, state.intensity);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start();

    this.ambientSource = source;
    this.ambientFilter = filter;
    this.ambientGain = gain;
  }

  _stopAmbient() {
    if (this.ambientFilter && this.ctx) {
      try {
        this.ambientFilter.gain.setValueAtTime(0, this.ctx.currentTime);
      } catch { /* ignore */ }
    }
    if (this.ambientGain && this.ctx) {
      try {
        this.ambientGain.gain.setValueAtTime(0, this.ctx.currentTime);
      } catch { /* ignore */ }
    }
    if (this.ambientSource) {
      try {
        this.ambientSource.stop();
        this.ambientSource.disconnect();
      } catch { /* ignore */ }
      this.ambientSource = null;
    }
    if (this.ambientFilter) {
      try {
        this.ambientFilter.disconnect();
      } catch { /* ignore */ }
      this.ambientFilter = null;
    }
    if (this.ambientGain) {
      try {
        this.ambientGain.disconnect();
      } catch { /* ignore */ }
      this.ambientGain = null;
    }
  }

  handleActivate(id, state) {
    if (this.destroyed) return;
    if (id === SymptomId.TACHYCARDIA) {
      this._startHeartbeat(state);
    } else if (id === SymptomId.SENSORY_OVERLOAD) {
      this._startAmbient(state);
    }
  }

  handleDeactivate(id) {
    if (id === SymptomId.TACHYCARDIA) {
      this._stopHeartbeat();
    } else if (id === SymptomId.SENSORY_OVERLOAD) {
      this._stopAmbient();
    }
  }

  /** Vincula la música de fondo de Phaser para modular su velocidad, volumen e interrupciones. */
  setMusic(sound, baseVolume = 0.45) {
    this.bgm = sound || null;
    this.bgmBaseVolume = baseVolume;
    this.currentMusicRate = 1;
    this.currentMusicVolume = baseVolume;
    this.currentMusicDetune = 0;
    this.dropoutCooldownMs = 0;
    this.dropoutRemainingMs = 0;
  }

  _resetMusic() {
    if (!this.bgm || this.bgm.pendingRemove) return;
    try {
      if (typeof this.bgm.setRate === 'function') this.bgm.setRate(1);
      if (typeof this.bgm.setDetune === 'function') this.bgm.setDetune(0);
      if (typeof this.bgm.setVolume === 'function') this.bgm.setVolume(this.bgmBaseVolume);
    } catch { /* ignore if already destroyed */ }
    this.currentMusicRate = 1;
    this.currentMusicVolume = this.bgmBaseVolume;
    this.currentMusicDetune = 0;
    this.dropoutCooldownMs = 0;
    this.dropoutRemainingMs = 0;
  }

  /** Actualiza parámetros de audio y modula la música de nivel según los síntomas activos. */
  update(dtMs = 16, { frozen = false, exhausted = false } = {}) {
    if (this.destroyed) return;
    this.elapsedSec += dtMs / 1000;

    this._updateMusicModulation(dtMs, frozen, exhausted);

    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    const tachy = this.manager.getSymptom(SymptomId.TACHYCARDIA);
    if (tachy?.active && this.heartbeatSource && this.heartbeatGain) {
      const p = tachy.params;
      const rate = lerp(p.minPlaybackRate ?? 1.0, p.maxPlaybackRate ?? 1.65, tachy.intensity);
      const vol = lerp(p.minGain ?? 0.15, p.maxGain ?? 0.75, tachy.intensity);
      this.heartbeatSource.playbackRate.setTargetAtTime(rate, now, 0.08);
      this.heartbeatGain.gain.setTargetAtTime(vol, now, 0.08);
    }

    const overload = this.manager.getSymptom(SymptomId.SENSORY_OVERLOAD);
    if (overload?.active && this.ambientFilter && this.ambientGain) {
      const p = overload.params;
      const db = lerp(0, p.maxShelfGainDb ?? 10, overload.intensity);
      const vol = lerp(0.03, 0.14, overload.intensity);
      this.ambientFilter.gain.setTargetAtTime(db, now, 0.1);
      this.ambientGain.gain.setTargetAtTime(vol, now, 0.1);
    }
  }

  _updateMusicModulation(dtMs, frozen, exhausted) {
    const bgm = this.bgm;
    if (!bgm || bgm.pendingRemove) return;

    const sm = this.manager;
    const tachy = sm.getSymptom(SymptomId.TACHYCARDIA);
    const overload = sm.getSymptom(SymptomId.SENSORY_OVERLOAD);
    const tunnel = sm.getSymptom(SymptomId.TUNNEL_VISION);
    const dereal = sm.getSymptom(SymptomId.DEREALIZATION);
    const thoughts = sm.getSymptom(SymptomId.INTRUSIVE_THOUGHTS);
    const dizzy = sm.getSymptom(SymptomId.DIZZINESS);
    const sedation = sm.getSymptom(SymptomId.SEDATION);

    let targetRate = 1.0;
    let volumeMult = 1.0;
    let targetDetune = 0;

    // Síntomas de ansiedad que aceleran la música
    if (tachy?.active) {
      targetRate += lerp(0.08, 0.34, tachy.intensity);
      // Pulso sutil de volumen sincronizado con el ritmo acelerado
      const pulse = Math.pow(Math.max(0, Math.sin(this.elapsedSec * lerp(6.6, 10.6, tachy.intensity))), 4);
      volumeMult *= 1 - pulse * 0.18 * tachy.intensity;
    }
    if (overload?.active) {
      targetRate += lerp(0.06, 0.22, overload.intensity);
      targetDetune += lerp(25, 110, overload.intensity);
    }

    // Síntomas que apagan o bajan la música
    if (tunnel?.active) {
      volumeMult *= lerp(0.88, 0.52, tunnel.intensity);
    }
    if (dereal?.active) {
      volumeMult *= lerp(0.8, 0.34, dereal.intensity);
      targetDetune -= lerp(45, 150, dereal.intensity);
    }

    // Síntomas supraterapéuticos (sobredosis): música lenta, baja y desafinada
    if (dizzy?.active) {
      targetRate *= lerp(0.95, 0.84, dizzy.intensity);
      targetDetune += Math.sin(this.elapsedSec * 2.2) * 150 * dizzy.intensity;
    }
    if (sedation?.active) {
      targetRate *= lerp(0.84, 0.56, sedation.intensity);
      volumeMult *= lerp(0.75, 0.3, sedation.intensity);
      targetDetune -= lerp(60, 210, sedation.intensity);
    }

    // Interrupciones ("como interrumpida"): micro-cortes por ansiedad/desrealización/sobrecarga
    const stutterIntensity = Math.max(
      dereal?.active ? dereal.intensity : 0,
      overload?.active ? overload.intensity : 0,
      thoughts?.active ? thoughts.intensity * 0.7 : 0
    );

    let isCut = false;
    if (stutterIntensity > 0.05) {
      if (this.dropoutRemainingMs > 0) {
        this.dropoutRemainingMs -= dtMs;
        isCut = true;
      } else {
        this.dropoutCooldownMs -= dtMs;
        if (this.dropoutCooldownMs <= 0) {
          this.dropoutRemainingMs = lerp(85, 210, Math.random() * 0.6 + stutterIntensity * 0.4);
          this.dropoutCooldownMs = lerp(1900, 420, stutterIntensity) * (0.65 + Math.random() * 0.7);
          isCut = true;
        }
      }
    } else {
      this.dropoutRemainingMs = 0;
      this.dropoutCooldownMs = 0;
    }

    if (frozen) {
      // Parálisis: corte casi total inmediato
      volumeMult = 0.05;
      isCut = true;
    } else if (exhausted) {
      // Disnea sin aire: volumen bajo y entrecortado
      const gasp = 0.25 + 0.75 * Math.abs(Math.sin(this.elapsedSec * 8.5));
      volumeMult *= 0.38 * gasp;
    } else if (isCut) {
      // Micro-interrupción brusca de señal
      volumeMult *= 0.08;
    }

    targetRate = Math.min(Math.max(targetRate, 0.52), 1.52);
    const targetVolume = Math.max(0, Math.min(1, this.bgmBaseVolume * volumeMult));

    // Suavizado rápido para cortes/recuperaciones, gradual para velocidad y afinación
    const rateAlpha = Math.min(1, dtMs * 0.008);
    const volAlpha = isCut ? Math.min(1, dtMs * 0.045) : Math.min(1, dtMs * 0.015);
    const detuneAlpha = Math.min(1, dtMs * 0.01);

    this.currentMusicRate = lerp(this.currentMusicRate, targetRate, rateAlpha);
    this.currentMusicVolume = lerp(this.currentMusicVolume, targetVolume, volAlpha);
    this.currentMusicDetune = lerp(this.currentMusicDetune, targetDetune, detuneAlpha);

    try {
      if (typeof bgm.setRate === 'function') bgm.setRate(this.currentMusicRate);
      if (typeof bgm.setVolume === 'function') bgm.setVolume(this.currentMusicVolume);
      if (typeof bgm.setDetune === 'function') bgm.setDetune(Math.round(this.currentMusicDetune));
    } catch { /* ignore */ }
  }

  /** Reproduce un sonido breve de respiración agitada (SYM_DYSPNEA). */
  playPanting() {
    const ctx = this._ensureContext();
    if (!ctx || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    const source = ctx.createBufferSource();
    source.buffer = this._createNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 900;
    filter.Q.value = 2.2;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    // Dos exhalaciones rápidas
    gain.gain.linearRampToValueAtTime(0.18, now + 0.12);
    gain.gain.linearRampToValueAtTime(0.01, now + 0.38);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.56);
    gain.gain.linearRampToValueAtTime(0.001, now + 0.88);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    source.start(now);
    source.stop(now + 0.92);
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.manager.off('activate', this._onActivate);
    this.manager.off('deactivate', this._onDeactivate);
    if (typeof window !== 'undefined') {
      window.removeEventListener('pointerdown', this._onUnlock);
      window.removeEventListener('keydown', this._onUnlock);
    }
    this._stopHeartbeat();
    this._stopAmbient();
    this._resetMusic();
    this.bgm = null;
    if (this.ctx && this.ctx.state !== 'closed') {
      this.ctx.close().catch(() => {});
    }
    this.ctx = null;
  }
}
