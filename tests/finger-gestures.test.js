import test from 'node:test';
import assert from 'node:assert/strict';
import { fingerGesture } from '../js/finger-gestures.js';

const pose = (side, fingers, controlThumb = false) => ({
  side, fingers: [0, 1, 2, 3].map(i => i < fingers), controlThumb, fist: fingers === 0,
});

test('de 1 a 8 dedos, sea cual sea la mano, corresponden al catálogo de la unidad', () => {
  const commands = [
    'AVANZAR', 'RETROCEDER', 'GIRAR_IZQUIERDA', 'GIRAR_DERECHA',
    'SUBIR_CAJA', 'BAJAR_CAJA', 'ALTERNAR_LUCES', 'ALTERNAR_SONIDO',
  ];
  for (const [index, command] of commands.entries()) {
    const count = index + 1;
    for (const leftCount of [Math.min(4, count), Math.max(0, count - 4)]) {
      const hands = [pose('Left', leftCount), pose('Right', count - leftCount)];
      assert.deepEqual(fingerGesture(hands), { count, command, neutral: false });
    }
  }
});

test('pulgar, neutral, dos puños y pérdida de una mano tienen resultados distintos', () => {
  assert.equal(fingerGesture([pose('Left', 0, true), pose('Right', 0)]).command, 'AVANZAR');
  assert.deepEqual(fingerGesture([pose('Right', 4, true), pose('Left', 4)]), { count: 9, command: null, neutral: true });
  assert.deepEqual(fingerGesture([pose('Left', 4, true), pose('Right', 4, true)]), { count: 10, command: null, neutral: true });
  assert.equal(fingerGesture([pose('Left', 0), pose('Right', 0)]).command, 'DETENER');
  assert.deepEqual(fingerGesture([pose('Left', 4)]), { count: null, command: null, neutral: false });
});
