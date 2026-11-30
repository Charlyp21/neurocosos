import Phaser from 'phaser';

/**
 * Reproduce música de fondo en bucle para la escena actual.
 * Intenta desbloquear el AudioContext automáticamente si el navegador lo permite;
 * si la política de autoplay lo bloquea, la inicia en el primer gesto del usuario
 * y limpia recursos automáticamente al salir o reiniciar la escena.
 */
export function playSceneMusic(scene, key, volume = 0.45) {
  if (!scene.sound || !scene.cache.audio.exists(key)) return null;

  const music = scene.sound.add(key, { loop: true, volume });
  const ctx = scene.sound.context || null;
  let destroyed = false;

  const gestureEvents = ['pointerdown', 'keydown', 'touchstart'];

  const removeUnlockListeners = () => {
    scene.sound.off(Phaser.Sound.Events.UNLOCKED, tryStart);
    if (ctx && ctx.removeEventListener) {
      ctx.removeEventListener('statechange', onStateChange);
    }
    if (typeof window !== 'undefined') {
      for (const evt of gestureEvents) {
        window.removeEventListener(evt, onGesture, true);
      }
    }
  };

  const tryStart = () => {
    if (destroyed || !scene.scene.isActive()) return false;
    if (music.isPlaying) {
      removeUnlockListeners();
      return true;
    }

    if (!ctx || ctx.state === 'running') {
      if (scene.sound.locked) scene.sound.locked = false;
      music.play();
      removeUnlockListeners();
      return true;
    }

    // Intentar reanudar el contexto (funciona en automático si el navegador permite autoplay
    // o cuando se llama dentro de un gesto del usuario).
    if (typeof ctx.resume === 'function') {
      ctx.resume().then(() => {
        if (!destroyed && ctx.state === 'running') tryStart();
      }).catch(() => {});
    }
    return false;
  };

  const onStateChange = () => {
    if (ctx && ctx.state === 'running') tryStart();
  };

  const onGesture = () => {
    tryStart();
  };

  if (!tryStart()) {
    scene.sound.on(Phaser.Sound.Events.UNLOCKED, tryStart);
    if (ctx && ctx.addEventListener) {
      ctx.addEventListener('statechange', onStateChange);
    }
    if (typeof window !== 'undefined') {
      for (const evt of gestureEvents) {
        window.addEventListener(evt, onGesture, { capture: true, passive: true });
      }
    }
  }

  const cleanup = () => {
    if (destroyed) return;
    destroyed = true;
    removeUnlockListeners();
    if (music.isPlaying) music.stop();
    music.destroy();
  };

  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);
  scene.events.once(Phaser.Scenes.Events.DESTROY, cleanup);

  return music;
}

// Frecuencias en Hz (escala de La menor) para la melodía triste 8-bit
const NOTE_FREQ = {
  E2: 82.41, F2: 87.31, G2: 98.00, A2: 110.00, B2: 123.47,
  C3: 130.81, D3: 146.83, E3: 164.81, F3: 174.61, G3: 196.00, Gs3: 207.65, A3: 220.00,
  E4: 329.63, F4: 349.23, G4: 392.00, Gs4: 415.30, A4: 440.00, B4: 493.88,
  C5: 523.25, D5: 587.33, E5: 659.25
};

// [nota, duración en tiempos de corchea] — melodía melancólica en La menor
const SAD_LEAD = [
  ['E5', 3], ['D5', 1], ['C5', 2], ['B4', 4], ['G4', 2],
  ['C5', 2], ['B4', 2], ['A4', 4], ['Gs4', 3], ['E4', 1],
  ['A4', 2], ['C5', 2], ['E5', 2], ['D5', 4], ['C5', 2],
  ['B4', 2], ['A4', 2], ['G4', 2], ['E4', 2], ['A4', 6], [null, 2]
];

const SAD_BASS = [
  ['A2', 6], ['G2', 6],
  ['F2', 6], ['E2', 6],
  ['A2', 6], ['D3', 6],
  ['F2', 4], ['E2', 4], ['A2', 6], [null, 2]
];

/**
 * Reproduce una canción triste estilo 8-bit (onda cuadrada + bajo triangular)
 * usando Web Audio API. Se detiene y limpia automáticamente al salir/reiniciar la escena.
 */
export function playSad8BitTheme(scene, volume = 0.22) {
  if (typeof window === 'undefined') return null;

  let ctx = scene?.sound?.context || null;
  let ownsContext = false;
  if (!ctx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      ctx = new AudioCtx();
      ownsContext = true;
    } catch {
      return null;
    }
  }
  if (ctx.state === 'closed') return null;
  if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
    ctx.resume().catch(() => {});
  }

  let stopped = false;
  let loopTimer = null;
  const activeNodes = new Set();

  // Bus maestro con filtro suave para que la onda cuadrada suene cálida (estilo NES)
  const master = ctx.createGain();
  master.gain.setValueAtTime(volume, ctx.currentTime);
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(2400, ctx.currentTime);
  filter.connect(master);
  master.connect(ctx.destination);

  const stepSec = 0.28; // corchea lenta (~107 BPM en 6/8 melancólico)

  const scheduleVoice = (notes, type, peakGain, startTime) => {
    let t = startTime;
    for (const [note, steps] of notes) {
      const dur = steps * stepSec;
      const freq = note ? NOTE_FREQ[note] : 0;
      if (freq > 0) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, t);

        // Envolvente 8-bit suave (sin clics)
        const noteLen = Math.max(0.06, dur * 0.92);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(peakGain, t + 0.025);
        gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, peakGain * 0.45), t + noteLen * 0.7);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + noteLen);

        osc.connect(gain);
        gain.connect(filter);

        activeNodes.add(osc);
        osc.onended = () => {
          activeNodes.delete(osc);
          try { osc.disconnect(); } catch {}
          try { gain.disconnect(); } catch {}
        };

        osc.start(t);
        osc.stop(t + noteLen + 0.02);
      }
      t += dur;
    }
    return t - startTime;
  };

  const playLoop = () => {
    if (stopped || ctx.state === 'closed') return;
    const now = ctx.currentTime + 0.04;
    const totalDur = scheduleVoice(SAD_LEAD, 'square', 0.42, now);
    scheduleVoice(SAD_BASS, 'triangle', 0.55, now);

    loopTimer = window.setTimeout(() => {
      if (!stopped) playLoop();
    }, Math.round(totalDur * 1000));
  };

  playLoop();

  const stop = () => {
    if (stopped) return;
    stopped = true;
    if (loopTimer !== null) {
      window.clearTimeout(loopTimer);
      loopTimer = null;
    }
    try {
      master.gain.setValueAtTime(0.0001, ctx.currentTime);
    } catch {}
    for (const osc of activeNodes) {
      try { osc.stop(); } catch {}
      try { osc.disconnect(); } catch {}
    }
    activeNodes.clear();
    try { filter.disconnect(); } catch {}
    try { master.disconnect(); } catch {}
    if (ownsContext && ctx.state !== 'closed') {
      ctx.close().catch(() => {});
    }
  };

  if (scene?.events) {
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, stop);
    scene.events.once(Phaser.Scenes.Events.DESTROY, stop);
  }

  return { stop };
}
