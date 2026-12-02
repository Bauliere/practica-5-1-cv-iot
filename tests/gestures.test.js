import test from 'node:test';
import assert from 'node:assert/strict';
import { describe, neutralPose, vehicleGesture } from '../js/gesture-engine.js';
import { EffectGestures } from '../js/effect-gestures.js';
import { CommandController } from '../js/command-controller.js';
import { NeutralCalibration } from '../js/calibration.js';

function hand(side = 'Right', pose = 'palm', aspect = 1) {
  const xy = [
    [0, 0],
    [0.3, -0.42],
    [0.38, -0.65],
    [0.41, -0.9],
    [0.4, -1.18]
  ];
  for (const [x, len] of [
    [0.3, 0.84],
    [0.09, 0.94],
    [-0.13, 0.84],
    [-0.34, 0.68]
  ]) {
    const start = xy.length;
    for (const t of [0, 0.44, 0.72, 1]) xy.push([x, -1 - t * len]);
    if (pose === 'fist' || (pose === 'L' && start !== 5)) {
      xy[start + 2] = [x - 0.03, -1.16];
      xy[start + 3] = [x - 0.06, -0.86];
    }
  }
  if (pose === 'L') {
    xy[2] = [0.5, -0.44];
    xy[3] = [0.74, -0.48];
    xy[4] = [0.99, -0.53];
  }
  if (pose === 'spread') {
    xy[20][0] -= 0.55;
    xy[4][0] += 0.6;
  }
  const points = xy.map(([x, y]) => ({
    x: (side === 'Left' ? 0.25 : 0.75) + ((side === 'Left' ? -1 : 1) * x * 0.17) / aspect,
    y: 0.7 + y * 0.17,
    z: 0
  }));
  return describe({ points, side }, aspect);
}
test('Palma levantada con cinco dedos juntos en ambas manos y tres formatos', () => {
  for (const aspect of [9 / 16, 1, 16 / 9])
    for (const side of ['Left', 'Right']) {
      assert.equal(hand(side, 'palm', aspect).meimei, true);
      assert.equal(hand(side, 'spread', aspect).meimei, false);
      assert.equal(hand(side, 'fist', aspect).meimei, false);
    }
});
test('Dos L estables fijan los cuatro vértices aunque el detector cambie el orden', () => {
  const fx = new EffectGestures(),
    a = hand('Left', 'L'),
    b = hand('Right', 'L');
  assert.equal(a.frame, true);
  assert.equal(b.frame, true);
  fx.update([a, b], 0);
  assert.equal(fx.update([b, a], 219).mode, 'idle');
  assert.equal(fx.update([b, a], 220).mode, 'frame');
  assert.deepEqual(fx.quad, [a.points[8], b.points[8], b.points[4], a.points[4]]);
  assert.equal(fx.update([], 550).mode, 'idle');
});
test('Pinza izquierda sostenida fija ventana, caduca a los nueve segundos y requiere soltarse', () => {
  const fx = new EffectGestures(),
    rightPinch = { ...hand('Right'), pinch: 0.2, meimei: false },
    leftPinch = { ...hand('Left'), pinch: 0.2, meimei: false };
  for (let time = 0; time <= 2000; time += 100) {
    assert.equal(fx.update([rightPinch], time).mode, 'idle');
  }
  for (let time = 2100; time < 4100; time += 100) {
    assert.equal(fx.update([leftPinch], time).mode, 'idle');
  }
  fx.update([leftPinch], 4100);
  assert.equal(fx.mode, 'trail');
  const roi = fx.roi;
  fx.update([], 5000);
  assert.equal(fx.roi, roi);
  for (let time = 13100; time <= 15100; time += 100) {
    assert.equal(fx.update([leftPinch], time).mode, 'idle');
  }
  fx.update([], 15200);
  assert.equal(fx.mode, 'idle');
  for (let time = 15300; time <= 17300; time += 100) fx.update([leftPinch], time);
  assert.equal(fx.mode, 'trail');
});
test('Meimei espera 360 ms y cede inmediatamente ante dos puños', () => {
  const fx = new EffectGestures(),
    a = hand();
  fx.update([a], 0);
  fx.update([a], 359);
  assert.equal(fx.mode, 'idle');
  fx.update([a], 360);
  assert.equal(fx.mode, 'palm');
  fx.update([hand('Left', 'fist'), hand('Right', 'fist')], 361);
  assert.equal(fx.mode, 'idle');
});
const left = hand('Left'),
  right = hand('Right', 'fist'),
  neutral = neutralPose([left, right]);

test('calibrar permite levantar las manos después de pulsar y confirma varias muestras estables', () => {
  const calibration = new NeutralCalibration();
  const open = { ...left, fingers: [true, true, true, false] };
  calibration.start(0);
  assert.match(calibration.update([], 10).message, /dos manos/);
  assert.match(calibration.update([open], 60).message, /mano derecha/);
  for (let time = 100; time < 500; time += 100) {
    assert.equal(calibration.update([open, right], time).pose, undefined);
  }
  const { pose } = calibration.update([open, right], 500);
  assert.ok(Math.abs(pose.roll - neutral.roll) < 1e-6);
  assert.equal(pose.pitch, neutral.pitch);
  assert.equal(calibration.active, false);
});

test('calibrar descarta muestras tras pérdida, un giro brusco o un hueco entre cuadros', () => {
  const calibration = new NeutralCalibration();
  calibration.start(0);
  for (const time of [0, 100, 200, 300]) calibration.update([left, right], time);
  assert.match(calibration.update([right], 350).message, /mano izquierda/);
  assert.equal(calibration.update([left, right], 450).pose, undefined);
  assert.equal(calibration.update([left, right], 800).pose, undefined);
  const tilted = { ...left, roll: left.roll + 20 };
  for (const time of [900, 1000, 1100, 1200]) {
    assert.equal(calibration.update([tilted, right], time).pose, undefined);
  }
  assert.ok(Math.abs(calibration.update([tilted, right], 1300).pose.roll - tilted.roll) < 1e-6);
  calibration.start(1400);
  assert.match(calibration.update([], 16400).message, /agotó el tiempo/);
  assert.equal(calibration.active, false);
});

test('calibrar promedia el giro circular al cruzar el límite de ±180°', () => {
  const calibration = new NeutralCalibration();
  calibration.start(0);
  for (const time of [0, 100, 200, 300]) {
    const roll = time % 200 === 0 ? 179 : -179;
    assert.equal(calibration.update([{ ...left, roll }, right], time).pose, undefined);
  }
  assert.ok(Math.abs(calibration.update([{ ...left, roll: 180 }, right], 400).pose.roll) > 179);
});
for (const [symbol, roll, pitch] of [
  ['AVANZAR', 0, 30],
  ['RETROCEDER', 0, -30],
  ['GIRAR_DERECHA', 30, 0],
  ['GIRAR_IZQUIERDA', -30, 0]
]) {
  test(symbol + ' usa la izquierda calibrada y requiere las dos manos', () => {
    assert.equal(
      vehicleGesture(
        [{ ...left, roll: neutral.roll + roll, pitch: neutral.pitch + pitch }, right],
        neutral
      ),
      symbol
    );
    assert.equal(vehicleGesture([left], neutral), null);
  });
}
for (const [symbol, shape, pinch] of [
  ['SUBIR_CAJA', '1000', 1],
  ['BAJAR_CAJA', '1100', 1],
  ['ALTERNAR_LUCES', '1110', 1],
  ['ALTERNAR_SONIDO', '0111', 0.15]
]) {
  test(symbol + ' sólo con izquierda neutral', () => {
    const mechanism = { ...right, fist: false, pinch, fingers: [...shape].map((v) => v === '1') };
    assert.equal(vehicleGesture([left, mechanism], neutral), symbol);
    assert.equal(vehicleGesture([{ ...left, roll: neutral.roll + 30 }, mechanism], neutral), null);
  });
}
test('histéresis, doble inclinación y STOP sin calibración', () => {
  const tilted = { ...left, roll: neutral.roll + 18 };
  assert.equal(vehicleGesture([tilted, right], neutral), null);
  assert.equal(vehicleGesture([tilted, right], neutral, 'GIRAR_DERECHA'), 'GIRAR_DERECHA');
  assert.equal(vehicleGesture([{ ...tilted, roll: 35, pitch: 35 }, right], neutral), null);
  assert.equal(vehicleGesture([hand('Left', 'fist'), right], null), 'DETENER');
});

test('los dedos de la izquierda se conservan al inclinar la palma en profundidad', () => {
  const wrist = left.points[0];
  const turn = Math.PI * 88 / 180;
  for (const sign of [1, -1]) {
    const world = left.points.map(({ x, y }) => ({
      x,
      y: wrist.y + (y - wrist.y) * Math.cos(turn),
      z: sign * (y - wrist.y) * Math.sin(turn)
    }));
    const points = world.map(({ x, y }) => ({ x, y, z: 0 }));
    const flat = describe({ side: 'Left', points });
    const tilted = describe({ side: 'Left', points, world });
    assert.ok(flat.fingers.filter(Boolean).length < 3);
    assert.deepEqual(tilted.fingers, left.fingers);
    assert.equal(vehicleGesture([tilted, right], neutral), sign === 1 ? 'AVANZAR' : 'RETROCEDER');
  }
});

test('los mecanismos requieren la zona neutral y la pinza de sonido tiene histéresis', () => {
  const sound = { ...right, fist: false, pinch: 0.24, fingers: [false, true, true, true] };
  assert.equal(vehicleGesture([left, sound], neutral), 'ALTERNAR_SONIDO');
  const partlyOpen = { ...sound, pinch: 0.4 };
  assert.equal(vehicleGesture([left, partlyOpen], neutral), null);
  assert.equal(vehicleGesture([left, partlyOpen], neutral, 'ALTERNAR_SONIDO'), 'ALTERNAR_SONIDO');
  assert.equal(vehicleGesture([left, { ...sound, pinch: 0.6 }], neutral, 'ALTERNAR_SONIDO'), null);
  const rise = { ...right, fist: false, pinch: 1, fingers: [true, false, false, false] };
  assert.equal(vehicleGesture([{ ...left, roll: neutral.roll + 18 }, rise], neutral), null);
  assert.equal(vehicleGesture([left, rise], neutral), 'SUBIR_CAJA');
});

test('Estabilidad, pérdida, cambio de dirección y STOP sin duplicados', () => {
  const sent = [],
    c = new CommandController((x) => sent.push(x));
  for (const [cmd, t] of [
    ['AVANZAR', 0],
    ['AVANZAR', 249],
    ['AVANZAR', 250],
    ['AVANZAR', 400],
    ['RETROCEDER', 420],
    ['RETROCEDER', 620],
    ['RETROCEDER', 670],
    [null, 700],
    [null, 899],
    [null, 900],
    ['DETENER', 901],
    ['DETENER', 902]
  ])
    c.update(cmd, t);
  assert.deepEqual(sent, ['AVANZAR', 'DETENER', 'RETROCEDER', 'DETENER']);
});
