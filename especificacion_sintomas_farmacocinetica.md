# Especificación Técnica: Sistema de Síntomas Controlados por Concentración Plasmática

Este documento define los síntomas (subterapéuticos por ansiedad y supraterapéuticos por sobredosis) y sus requisitos de implementación para un videojuego web 2D (HTML5 Canvas / Phaser / PixiJS, CSS, Web Audio API y mapas de Tiled en JavaScript). Está estructurado como especificación directa para implementar un gestor desacoplado (`SymptomManager`) controlado por eventos de concentración plasmática.

---

## 1. Arquitectura del controlador (`SymptomManager`)

El motor farmacocinético debe exponer o emitir en cada actualización (`update(dt)`) el valor actual de `plasmaConcentration` en una escala normalizada de `0` a `100` (porcentaje de la barra HUD).

### Reglas generales de activación

- **Ventana terapéutica (zona estable):** `45` a `85`. Ningún síntoma debe estar activo en este rango.
- **Histéresis obligatoria:** Cada síntoma define un umbral de activación y uno de desactivación separados por `5` puntos porcentuales para evitar parpadeos (*flickering*) cuando la concentración oscila cerca del límite:
  - **Síntomas subterapéuticos (ansiedad):** se activan cuando `concentration <= activateThreshold` y se desactivan cuando `concentration >= deactivateThreshold`.
  - **Síntomas supraterapéuticos (sobredosis):** se activan cuando `concentration >= activateThreshold` y se desactivan cuando `concentration <= deactivateThreshold`.
- **Intensidad normalizada (`intensity` en `[0, 1]`):** Mientras un síntoma esté activo, calcular su intensidad proporcional a qué tan lejos está la concentración del umbral de activación:
  - Subterapéutico: `intensity = clamp((activateThreshold - concentration) / (activateThreshold - maxEffectAt), 0, 1)`
  - Supraterapéutico: `intensity = clamp((concentration - activateThreshold) / (maxEffectAt - activateThreshold), 0, 1)`
- **Limpieza garantizada (`onDeactivate`):** Al desactivarse cualquier síntoma, se deben restaurar inmediatamente filtros CSS, transformaciones del canvas, ganancias de audio y multiplicadores de velocidad/input.
- **Accesibilidad y legibilidad:** Ningún efecto visual (temblor, desenfoque, viñeta o máscara) debe impedir leer las cajas de diálogo ni la barra de concentración plasmática. Renderizar la UI crítica en una capa DOM/Canvas independiente del viewport afectado.

---

## 2. Tabla resumen de síntomas

| ID | Síntoma | Tipo | Activar | Desactivar | Intensidad máx. | Subsistemas |
| :--- | :--- | :--- | :---: | :---: | :---: | :--- |
| `SYM_SCREEN_TREMOR` | Temblor de cámara | Subterapéutico | ≤ 44 | ≥ 49 | 5 | Render / Cámara |
| `SYM_TACHYCARDIA` | Taquicardia (pulso) | Subterapéutico | ≤ 42 | ≥ 47 | 8 | Audio / Render |
| `SYM_MOTOR_RESTLESSNESS` | Inquietud motora | Subterapéutico | ≤ 40 | ≥ 45 | 15 | Física / Input |
| `SYM_INTRUSIVE_THOUGHTS` | Pensamientos intrusivos | Subterapéutico | ≤ 38 | ≥ 43 | 12 | UI / DOM Overlay |
| `SYM_TUNNEL_VISION` | Visión de túnel | Subterapéutico | ≤ 30 | ≥ 35 | 5 | Render / Canvas |
| `SYM_HYPERVIGILANCE` | Hipervigilancia social | Subterapéutico | ≤ 28 | ≥ 33 | 10 | Mundo / Tiled NPCs |
| `SYM_DEREALIZATION` | Desrealización / Neblina | Subterapéutico | ≤ 25 | ≥ 30 | 8 | CSS / Postproceso |
| `SYM_SENSORY_OVERLOAD` | Sobrecarga sensorial | Subterapéutico | ≤ 24 | ≥ 29 | 8 | Web Audio / Render |
| `SYM_SLIPPERY_INPUT` | Controles resbaladizos | Subterapéutico | ≤ 22 | ≥ 27 | 8 | Física / Input |
| `SYM_DYSPNEA` | Disnea / Fatiga al correr | Subterapéutico | ≤ 20 | ≥ 25 | 8 | Estamina / Audio |
| `SYM_FREEZE_RESPONSE` | Parálisis momentánea | Subterapéutico | ≤ 10 | ≥ 15 | 0 | Input / Tiled Zones |
| `SYM_DIZZINESS` | Mareo / Oscilación | Supraterapéutico | ≥ 86 | ≤ 81 | 98 | Render / Cámara |
| `SYM_SEDATION` | Sedación / Somnolencia | Supraterapéutico | ≥ 90 | ≤ 85 | 100 | Render / Input / Física |

---

## 3. Especificación de síntomas subterapéuticos (ansiedad)

### 3.1 Visuales y perceptivos

#### `SYM_TUNNEL_VISION` — Visión de túnel
- **Comportamiento esperado:** Reduce progresivamente el campo visual alrededor del jugador conforme cae la concentración. Soporta dos modos configurables: radial (círculo estrecho) o franja direccional ("solo ver una línea" hacia donde mira el jugador).
- **Implementación:**
  - En una capa de postproceso sobre el mapa (antes del HUD), dibujar un rectángulo negro que cubra todo el viewport usando un `CanvasRenderingContext2D.createRadialGradient()` centrado en la posición en pantalla del jugador `(playerScreenX, playerScreenY)`.
  - Interpolar el radio interior (`innerRadius`) desde `0.45 * viewportWidth` (`intensity = 0`) hasta `0.12 * viewportWidth` (`intensity = 1`), y la opacidad exterior desde `0.4` hasta `0.94`.
  - **Modo franja/línea (`mode: "corridor"`):** Usar una máscara compuesta (`globalCompositeOperation = "destination-out"` en un canvas auxiliar) recortando un corredor rectangular estrecho alineado con el vector de dirección del jugador `(facingX, facingY)`.

#### `SYM_SCREEN_TREMOR` — Temblor de cámara
- **Comportamiento esperado:** Vibración progresiva del mapa que transmite tensión física.
- **Implementación:**
  - Antes de dibujar el mundo en el bucle de render (`requestAnimationFrame`), aplicar `ctx.save()` y `ctx.translate(dx, dy)`.
  - Calcular `dx` y `dy` combinando senos de frecuencias distintas (para evitar jitter puramente aleatorio molesto) multiplicados por `amplitude = lerp(0.8, 5.0, intensity)` en píxeles.
  - Llamar a `ctx.restore()` antes de dibujar diálogos y la barra de concentración.

#### `SYM_DEREALIZATION` — Desrealización y neblina perceptiva
- **Comportamiento esperado:** El entorno pierde saturación y nitidez, dando sensación de desconexión.
- **Implementación:**
  - Actualizar variables CSS o la propiedad `style.filter` del elemento `<canvas>` del mundo:
    - `saturate`: interpolar de `100%` a `35%`.
    - `blur`: interpolar de `0px` a `1.4px`.
    - `contrast`: interpolar de `100%` a `118%`.
  - En `onDeactivate`, restablecer `canvas.style.filter = "none"`.

#### `SYM_HYPERVIGILANCE` — Hipervigilancia hacia NPCs
- **Comportamiento esperado:** Los peatones/compañeros dentro de un radio cercano voltean a mirar al protagonista y muestran un ícono de alerta (ojos o `!`) sobre sus cabezas.
- **Implementación:**
  - Leer las entidades de la capa de NPCs del mapa de Tiled.
  - En cada tick, calcular la distancia euclidiana `dist` entre el jugador y cada NPC.
  - Si `dist <= alertRadius` (ej. `120` a `180` px escalado por `intensity`), cambiar la orientación del sprite del NPC hacia el jugador (`atan2(player.y - npc.y, player.x - npc.x)`) y renderizar un sprite/ícono flotante encima de `npc.y - npc.height`.

---

### 3.2 Auditivos y cognitivos

#### `SYM_TACHYCARDIA` — Taquicardia y pulso visual
- **Comportamiento esperado:** Latido cardíaco que acelera al bajar la concentración, sincronizado con un pulso visual en los bordes de la pantalla.
- **Implementación:**
  - **Audio (Web Audio API):** Reproducir un bucle de latido cardíaco conectado a un `GainNode`. Escalar `source.playbackRate.value` de `1.0` a `1.65` y `gain.value` de `0.15` a `0.75` según `intensity`.
  - **Visual:** Calcular una onda de pulso `pulse = Math.pow(Math.max(0, Math.sin(t * bpmRate)), 4)` y dibujar una viñeta rojo oscuro en los bordes del canvas con opacidad `pulse * 0.35 * intensity`.

#### `SYM_SENSORY_OVERLOAD` — Sobrecarga sensorial urbana
- **Comportamiento esperado:** Los ruidos ambientales se vuelven más agudos y fuertes, y aparecen onomatopeyas flotantes cerca de fuentes sonoras del mapa.
- **Implementación:**
  - **Audio:** Enrutar la pista ambiental a través de un `BiquadFilterNode` (`type = "highshelf"`, `frequency = 2200 Hz`) y un `GainNode`. Aumentar `filter.gain` de `0 dB` a `+10 dB` y subir el volumen ambiental conforme crece `intensity`.
  - **Visual:** Usar objetos etiquetados en Tiled (ej. `type: "sound_source"`) o posiciones periféricas del viewport para instanciar partículas de texto breves (`"¡PIII!"`, `"murmullo..."`, `"pasos"`) con fade-in/fade-out de `1.2 s`.

#### `SYM_INTRUSIVE_THOUGHTS` — Pensamientos intrusivos
- **Comportamiento esperado:** Mensajes breves de preocupación aparecen en los bordes de la pantalla sin bloquear el centro del personaje ni el HUD.
- **Implementación:**
  - Cargar un arreglo de cadenas desde JSON (ej. `"¿Y si llego tarde?"`, `"Todos me están viendo"`, `"¿Cerré bien la puerta?"`).
  - Programar un temporizador con intervalo inversamente proporcional a `intensity` (de `5.5 s` en intensidad baja a `2.0 s` en intensidad alta).
  - Crear nodos `<div>` en un contenedor overlay (`pointer-events: none`) en zonas seguras periféricas con animación CSS de entrada y desvanecimiento (`2.5 s` de duración) y removerlos del DOM al finalizar `animationend`.

---

### 3.3 Motores y de control

#### `SYM_MOTOR_RESTLESSNESS` — Inquietud motora (desvío de trayectoria)
- **Comportamiento esperado:** Micro-desviaciones laterales al caminar que exigen ligeras correcciones del rumbo.
- **Implementación:**
  - Solo aplicar mientras el jugador está en movimiento (`speed > 0`).
  - Calcular un vector perpendicular a la dirección actual `(-dirY, dirX)` y sumar `drift = Math.sin(elapsedTime * 7.5) * maxDrift * intensity` (con `maxDrift` aprox. `0.25` de la velocidad base).

#### `SYM_SLIPPERY_INPUT` — Sudoración palmar / Controles resbaladizos
- **Comportamiento esperado:** Al soltar las flechas/WASD, el personaje mantiene una breve inercia antes de detenerse por completo.
- **Implementación:**
  - En el controlador de movimiento del jugador, reemplazar la parada instantánea (`vx = 0; vy = 0`) por amortiguamiento exponencial (`vx *= damping; vy *= damping`), interpolando `damping` entre `0.82` y `0.92` por fotograma (normalizado con `dt`).

#### `SYM_DYSPNEA` — Disnea y fatiga al correr
- **Comportamiento esperado:** Si existe acción de correr (`Shift`), la resistencia se consume mucho más rápido y al agotarse impone una pausa breve de recuperación.
- **Implementación:**
  - Aplicar un multiplicador de consumo de estamina `staminaDrainMultiplier = lerp(1.5, 2.8, intensity)`.
  - Al llegar a `stamina === 0`, activar un estado de recuperación de `1.2 s` (velocidad reducida al `50%` y reproducción de sonido breve de respiración agitada).

#### `SYM_FREEZE_RESPONSE` — Parálisis momentánea (nivel crítico)
- **Comportamiento esperado:** En zonas estresantes del mapa (cruces peatonales, paradas llenas), el personaje se congela brevemente.
- **Implementación:**
  - Leer polígonos o rectángulos de Tiled con propiedad `zoneType: "stress_trigger"`.
  - Al detectar solapamiento jugador-zona con el síntoma activo y `cooldown <= 0`, bloquear el input de movimiento durante `450` a `650 ms`, reproducir animación/indicador de bloqueo y asignar un `cooldown` de `6 s` para evitar bucles infinitos.

---

## 4. Especificación de síntomas supraterapéuticos (sobredosis)

Estos síntomas se activan cuando el jugador supera la Concentración Mínima Tóxica (CMT, `> 85`), reforzando el principio farmacocinético de que administrar dosis excesivas o demasiado seguidas produce efectos adversos en lugar de mejorar el rendimiento.

#### `SYM_DIZZINESS` — Mareo y oscilación visual
- **Comportamiento esperado:** La cámara se balancea suavemente de lado a lado con ligero desenfoque.
- **Implementación:**
  - En el render del mundo, trasladar el origen al centro del canvas, aplicar `ctx.rotate(Math.sin(elapsedTime * 1.8) * 0.04 * intensity)` y regresar el origen antes de dibujar el mapa.
  - Combinar con `filter: blur(${(0.9 * intensity).toFixed(2)}px)` en el canvas del mundo.
  - Restaurar transformación y filtro en `onDeactivate`.

#### `SYM_SEDATION` — Sedación, párpados pesados e *input lag*
- **Comportamiento esperado:** El personaje camina más lento, los controles responden con un retraso perceptible y dos franjas negras simulan párpados cerrándose periódicamente.
- **Implementación:**
  - **Velocidad reducida:** Multiplicar la velocidad base del jugador por `lerp(0.85, 0.55, intensity)`.
  - **Retraso de controles (*input lag*):** Encolar los cambios de estado del teclado con una marca de tiempo `executeAt = now + lerp(120, 300, intensity)` ms en una cola FIFO (`inputQueue`). En `update()`, aplicar los eventos cuyo `executeAt <= now`. Al desactivar el síntoma, vaciar la cola y sincronizar con el estado real del teclado.
  - **Párpados en Canvas:** Dibujar dos rectángulos negros desde el borde superior (`y = 0`) y el borde inferior (`y = height`) cuya altura oscila lentamente con una función sinusoidal (`blinkWave`) hasta cubrir un máximo del `28%` arriba y `28%` abajo en el pico de somnolencia.

---

## 5. Esquema JSON sugerido para configuración (`symptoms.json`)

El agente puede cargar esta configuración para inicializar el `SymptomManager` sin hardcodear umbrales en la lógica de render o física:

```json
{
  "therapeuticWindow": {
    "min": 45,
    "max": 85
  },
  "symptoms": [
    {
      "id": "SYM_SCREEN_TREMOR",
      "type": "subtherapeutic",
      "activateThreshold": 44,
      "deactivateThreshold": 49,
      "maxEffectAt": 5,
      "params": { "minAmplitudePx": 0.8, "maxAmplitudePx": 5.0 }
    },
    {
      "id": "SYM_TACHYCARDIA",
      "type": "subtherapeutic",
      "activateThreshold": 42,
      "deactivateThreshold": 47,
      "maxEffectAt": 8,
      "params": { "minPlaybackRate": 1.0, "maxPlaybackRate": 1.65, "maxVignetteAlpha": 0.35 }
    },
    {
      "id": "SYM_MOTOR_RESTLESSNESS",
      "type": "subtherapeutic",
      "activateThreshold": 40,
      "deactivateThreshold": 45,
      "maxEffectAt": 15,
      "params": { "maxDriftRatio": 0.25, "frequency": 7.5 }
    },
    {
      "id": "SYM_INTRUSIVE_THOUGHTS",
      "type": "subtherapeutic",
      "activateThreshold": 38,
      "deactivateThreshold": 43,
      "maxEffectAt": 12,
      "params": {
        "minIntervalMs": 2000,
        "maxIntervalMs": 5500,
        "messages": [
          "¿Y si llego tarde?",
          "Todos me están viendo...",
          "¿Traje mis apuntes?",
          "¿Cerré bien la puerta?"
        ]
      }
    },
    {
      "id": "SYM_TUNNEL_VISION",
      "type": "subtherapeutic",
      "activateThreshold": 30,
      "deactivateThreshold": 35,
      "maxEffectAt": 5,
      "params": { "mode": "radial", "minRadiusRatio": 0.12, "maxRadiusRatio": 0.45 }
    },
    {
      "id": "SYM_HYPERVIGILANCE",
      "type": "subtherapeutic",
      "activateThreshold": 28,
      "deactivateThreshold": 33,
      "maxEffectAt": 10,
      "params": { "minRadiusPx": 120, "maxRadiusPx": 180 }
    },
    {
      "id": "SYM_DEREALIZATION",
      "type": "subtherapeutic",
      "activateThreshold": 25,
      "deactivateThreshold": 30,
      "maxEffectAt": 8,
      "params": { "minSaturatePct": 35, "maxBlurPx": 1.4, "maxContrastPct": 118 }
    },
    {
      "id": "SYM_SENSORY_OVERLOAD",
      "type": "subtherapeutic",
      "activateThreshold": 24,
      "deactivateThreshold": 29,
      "maxEffectAt": 8,
      "params": { "highShelfFreqHz": 2200, "maxShelfGainDb": 10 }
    },
    {
      "id": "SYM_SLIPPERY_INPUT",
      "type": "subtherapeutic",
      "activateThreshold": 22,
      "deactivateThreshold": 27,
      "maxEffectAt": 8,
      "params": { "minDamping": 0.82, "maxDamping": 0.92 }
    },
    {
      "id": "SYM_DYSPNEA",
      "type": "subtherapeutic",
      "activateThreshold": 20,
      "deactivateThreshold": 25,
      "maxEffectAt": 8,
      "params": { "maxDrainMultiplier": 2.8, "recoveryDurationMs": 1200 }
    },
    {
      "id": "SYM_FREEZE_RESPONSE",
      "type": "subtherapeutic",
      "activateThreshold": 10,
      "deactivateThreshold": 15,
      "maxEffectAt": 0,
      "params": { "freezeDurationMs": 550, "cooldownMs": 6000, "tiledZoneType": "stress_trigger" }
    },
    {
      "id": "SYM_DIZZINESS",
      "type": "supratherapeutic",
      "activateThreshold": 86,
      "deactivateThreshold": 81,
      "maxEffectAt": 98,
      "params": { "maxRotationRad": 0.04, "frequency": 1.8, "maxBlurPx": 0.9 }
    },
    {
      "id": "SYM_SEDATION",
      "type": "supratherapeutic",
      "activateThreshold": 90,
      "deactivateThreshold": 85,
      "maxEffectAt": 100,
      "params": { "minSpeedMultiplier": 0.55, "maxInputLagMs": 300, "maxEyelidRatio": 0.28 }
    }
  ]
}
```
