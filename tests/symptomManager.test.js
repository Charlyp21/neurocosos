import { test } from 'node:test';
import assert from 'node:assert/strict';
import SymptomManager, { SymptomId } from '../src/systems/SymptomManager.js';

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

test('carga los 13 síntomas de la especificación', () => {
  const sm = new SymptomManager();
  for (const id of Object.values(SymptomId)) {
    assert.ok(sm.getSymptom(id), `Falta el síntoma ${id}`);
  }
  assert.equal(Object.values(SymptomId).length, 13);
});

test('ningún síntoma se activa dentro de la ventana terapéutica (45 a 85)', () => {
  const sm = new SymptomManager();
  for (let c = 45; c <= 85; c += 5) {
    sm.update(c, 16);
    assert.deepEqual(sm.getActiveIds(), [], `Síntomas activos inesperados en C=${c}`);
  }
});

test('histéresis subterapéutica evita flickering cerca del umbral', () => {
  const sm = new SymptomManager();
  const events = [];
  sm.on('activate', (id) => events.push(['on', id]));
  sm.on('deactivate', (id) => events.push(['off', id]));

  // Entra en SYM_SCREEN_TREMOR (<= 44)
  sm.update(44, 16);
  assert.equal(sm.isActive(SymptomId.SCREEN_TREMOR), true);
  assert.deepEqual(events, [['on', SymptomId.SCREEN_TREMOR]]);

  // Oscila entre 45 y 48: debe permanecer activo por histéresis (< 49)
  sm.update(46, 16);
  sm.update(48.9, 16);
  assert.equal(sm.isActive(SymptomId.SCREEN_TREMOR), true);
  assert.equal(events.length, 1);

  // Alcanza >= 49: se desactiva limpiamente
  sm.update(49, 16);
  assert.equal(sm.isActive(SymptomId.SCREEN_TREMOR), false);
  assert.equal(sm.getIntensity(SymptomId.SCREEN_TREMOR), 0);
  assert.deepEqual(events, [
    ['on', SymptomId.SCREEN_TREMOR],
    ['off', SymptomId.SCREEN_TREMOR]
  ]);
});

test('histéresis supraterapéutica funciona para SYM_DIZZINESS y SYM_SEDATION', () => {
  const sm = new SymptomManager();

  sm.update(86, 16);
  assert.equal(sm.isActive(SymptomId.DIZZINESS), true);
  assert.equal(sm.isActive(SymptomId.SEDATION), false);

  sm.update(90, 16);
  assert.equal(sm.isActive(SymptomId.DIZZINESS), true);
  assert.equal(sm.isActive(SymptomId.SEDATION), true);

  // Baja a 86: SEDATION sigue activo (desactiva en <= 85)
  sm.update(86, 16);
  assert.equal(sm.isActive(SymptomId.SEDATION), true);

  // Baja a 85: SEDATION se desactiva, DIZZINESS sigue activo (desactiva en <= 81)
  sm.update(85, 16);
  assert.equal(sm.isActive(SymptomId.SEDATION), false);
  assert.equal(sm.isActive(SymptomId.DIZZINESS), true);

  // Baja a 81: DIZZINESS se desactiva
  sm.update(81, 16);
  assert.equal(sm.isActive(SymptomId.DIZZINESS), false);
});

test('intensidad normalizada [0, 1] coincide con las fórmulas de la especificación', () => {
  const sm = new SymptomManager();

  // SYM_TUNNEL_VISION: activate=30, maxEffectAt=5 -> denom=25
  sm.update(30, 16);
  near(sm.getIntensity(SymptomId.TUNNEL_VISION), 0);
  sm.update(17.5, 16);
  near(sm.getIntensity(SymptomId.TUNNEL_VISION), 0.5);
  sm.update(2, 16);
  near(sm.getIntensity(SymptomId.TUNNEL_VISION), 1);

  // SYM_DIZZINESS: activate=86, maxEffectAt=98 -> denom=12
  sm.update(92, 16);
  near(sm.getIntensity(SymptomId.DIZZINESS), 0.5);
  sm.update(100, 16);
  near(sm.getIntensity(SymptomId.DIZZINESS), 1);
});

test('reset() desactiva todos los síntomas activos y emite deactivate', () => {
  const sm = new SymptomManager();
  const deactivated = [];
  sm.on('deactivate', (id) => deactivated.push(id));

  sm.update(5, 16); // activa los 11 subterapéuticos
  assert.equal(sm.getActiveIds().length, 11);

  sm.reset();
  assert.equal(sm.getActiveIds().length, 0);
  assert.equal(deactivated.length, 11);
});
