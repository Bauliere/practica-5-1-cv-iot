import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EffectGestures } from '../js/effect-gestures.js';
import { previewGestures, holdingVisualGesture } from '../js/gesture-routing.js';

const calibration = { roll: 0, pitch: 0 };
const make = (side, options = {}) => ({
  side,
  pinch: 0.8,
  roll: 0,
  pitch: 0,
  fingers: [true, true, true, true],
  points: Array.from({ length: 21 }, () => ({ x: side === 'Left' ? 0.3 : 0.7, y: 0.5 })),
  ...options
});
const left = make('Left');
const right = make('Right');
const fist = (side) =>
  make(side, { fist: true, pinch: 0.2, fingers: [false, false, false, false] });

test('la pinza derecha conserva el sonido del carrito', () => {
  const fx = new EffectGestures();
  previewGestures(fx, [left, right], calibration, null, 0);
  const result = previewGestures(fx, [left, { ...right, pinch: 0.15 }], calibration, null, 50);
  assert.equal(result.command, 'ALTERNAR_SONIDO');
  assert.equal(fx.mode, 'idle');
});

test('la pinza izquierda reserva el efecto aunque la derecha también esté en pinza', () => {
  const fx = new EffectGestures();
  previewGestures(fx, [left, right], calibration, null, 0);
  const result = previewGestures(
    fx,
    [
      { ...left, pinch: 0.15 },
      { ...right, pinch: 0.15 }
    ],
    calibration,
    null,
    50
  );
  assert.equal(result.command, null);
  assert.equal(result.visual, true);
  assert.equal(fx.mode, 'idle');
  const held = [{ ...left, pinch: 0.15 }, { ...right, pinch: 0.15 }];
  for (let t = 150; t < 2050; t += 100) previewGestures(fx, held, calibration, null, t);
  assert.equal(fx.mode, 'idle');
  previewGestures(fx, held, calibration, null, 2050);
  assert.equal(fx.mode, 'trail');
  const stop = previewGestures(fx, [fist('Left'), fist('Right')], calibration, null, 2060);
  assert.equal(stop.command, 'DETENER');
  assert.equal(fx.mode, 'idle');
});

test('una sola palma activa Meimei y una mano neutral con puño no interfiere', () => {
  const fx = new EffectGestures();
  const palm = { ...left, meimei: true };
  const neutral = [palm, fist('Right')];
  assert.equal(holdingVisualGesture(neutral), false);
  assert.equal(previewGestures(fx, neutral, calibration, null, 0).neutral, true);
  assert.equal(previewGestures(fx, neutral, calibration, null, 500).visual, false);
  previewGestures(fx, [palm], calibration, null, 550);
  assert.equal(previewGestures(fx, [palm], calibration, null, 1000).command, null);
  assert.equal(fx.mode, 'palm');
});

test('el marco de dos manos consume el gesto mientras se forma', () => {
  const fx = new EffectGestures();
  const frame = [
    { ...left, frame: true },
    { ...right, frame: true }
  ];
  assert.equal(previewGestures(fx, frame, calibration, null, 0).visual, true);
  assert.equal(previewGestures(fx, frame, calibration, null, 225).command, null);
  assert.equal(fx.mode, 'frame');
});


test('soltar la pinza o perder fotogramas reinicia el tiempo de Sandevistan', () => {
  const fx = new EffectGestures();
  const held = [{ ...left, pinch: 0.2 }];
  for (let t = 0; t <= 1000; t += 100) previewGestures(fx, held, calibration, null, t);
  previewGestures(fx, [left], calibration, null, 1100);
  assert.equal(fx.trailSince, null);
  previewGestures(fx, held, calibration, null, 1200);
  previewGestures(fx, held, calibration, null, 3500);
  assert.equal(fx.trailSince, 3500);
  assert.equal(fx.mode, 'idle');
});

test('con los efectos desactivados los gestos visuales no invaden el control', () => {
  const fx = new EffectGestures();
  const frame = [{ ...left, frame: true }, { ...right, frame: true }];
  assert.equal(previewGestures(fx, frame, calibration, null, 0, false).visual, false);
  assert.equal(previewGestures(fx, frame, calibration, null, 500, false).visual, false);
  assert.equal(fx.mode, 'idle');
  assert.equal(previewGestures(fx, [fist('Left'), fist('Right')], calibration, null, 510, false).command, 'DETENER');
});
