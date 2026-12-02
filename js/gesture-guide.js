import { FINGER_COMMANDS } from './finger-gestures.js';

const palm = 'M14 48 8 33a4 4 0 0 1 7-4l4 6V16a3 3 0 0 1 6 0v12-19a3 3 0 0 1 6 0v19-15a3 3 0 0 1 6 0v15-9a3 3 0 0 1 6 0v19c0 5-3 9-6 13v5H19v-6z';
const fist = 'M15 48 10 35a7 7 0 0 1 7-8v-5a4 4 0 0 1 7-3 4 4 0 0 1 7 0 4 4 0 0 1 7 2 4 4 0 0 1 6 4v13l-6 13v5H18v-5z M17 28l8-2a4 4 0 0 1 3 7l-5 3 M24 22v4 M31 22v6 M38 24v4';
const fingertips = [
  'V13a3.3 3.3 0 0 1 6.6 0v15',
  'V8a3.3 3.3 0 0 1 6.6 0v20',
  'V12a3.3 3.3 0 0 1 6.6 0v16',
  'V17a3.3 3.3 0 0 1 6.6 0v11'
];
const extended = count => 'M14 48 9 36a4 4 0 0 1 7-4l3 4v-8' +
  fingertips.map((path, index) => index < count ? path : 'a3.3 3.3 0 0 1 6.6 0').join('') +
  'v10l-7 12v5H19v-6z';
const pinch = 'M14 49 9 40a8 8 0 0 1 1-9l8-9 8-4a4 4 0 0 1 3 7l-7 6-1 4h9l2-22a3.3 3.3 0 0 1 6.6 0l-1 19 3-15a3.3 3.3 0 0 1 6.6 1l-2 17 3-8a3 3 0 0 1 6 2l-3 11-9 11v5H18v-5z M21 35q-3-4 1-8';

const gestures = [
  { name: 'Avanzar', left: palm, right: fist, signal: '⊙', instruction: 'Inclina la izquierda hacia la cámara.' },
  { name: 'Retroceder', left: palm, right: fist, signal: '⊗', instruction: 'Inclina la izquierda alejándola de la cámara.' },
  { name: 'Girar a la izquierda', left: palm, right: fist, signal: '←', rotation: -24, instruction: 'Ladea la izquierda hacia tu izquierda.' },
  { name: 'Girar a la derecha', left: palm, right: fist, signal: '→', rotation: 24, instruction: 'Ladea la izquierda hacia tu derecha.' },
  { name: 'Subir caja', left: palm, right: extended(1), signal: '↑', instruction: 'Izquierda neutral. Extiende el índice derecho.' },
  { name: 'Bajar caja', left: palm, right: extended(2), signal: '↓', instruction: 'Izquierda neutral. Extiende índice y medio derechos.' },
  { name: 'Alternar luces', left: palm, right: extended(3), signal: '✦', instruction: 'Izquierda neutral. Extiende índice, medio y anular derechos.' },
  { name: 'Alternar sonido', left: palm, right: pinch, signal: '♪', instruction: 'Izquierda neutral. Junta pulgar e índice derechos.' },
  { name: 'Detener', left: fist, right: fist, signal: '■', instruction: 'Cierra ambos puños. También puedes usar Detener o Esc.' }
];

function hand(path, label, rotation = 0, mirror = false) {
  return `<span class="guide-hand">
    <svg viewBox="0 0 64 68" aria-hidden="true">
      <g transform="translate(6 4) rotate(${rotation} 25 34)">
        <path d="${path}" ${mirror ? 'transform="translate(52 0) scale(-1 1)"' : ''}></path>
      </g>
    </svg>
    <span>${label}</span>
  </span>`;
}

export const gestureGuide = `
  <section id="tilt-guide" hidden>
  <p class="guide-intro">Calibra con la izquierda abierta y la derecha en puño. Mantén cada gesto brevemente y vuelve a neutral entre órdenes.</p>
  <ul class="gesture-guide">
    ${gestures.map(({ name, left, right, signal, rotation, instruction }) => `
      <li>
        <h3><span aria-hidden="true">${signal}</span>${name}</h3>
        <div class="guide-pair">${hand(left, 'Izquierda', rotation, true)}${hand(right, 'Derecha')}</div>
        <p>${instruction}</p>
      </li>`).join('')}
  </ul></section>
  <section id="finger-guide">
    <p class="guide-intro">Suma los dedos extendidos de ambas manos. Puedes repartirlos entre las dos manos y mostrar cualquier dedo, incluido el pulgar bien separado. Mantén el gesto un cuarto de segundo. Abre las dos manos para volver a neutral.</p>
    <ul class="gesture-guide">
      ${FINGER_COMMANDS.map(([, label], index) => {
        const count = index + 1;
        const left = Math.max(0, count - 4);
        const right = Math.min(4, count);
        return `<li><h3><span>${count}</span>${label}</h3><div class="guide-pair">${hand(left ? extended(left) : fist, 'Izquierda', 0, true)}${hand(extended(right), 'Derecha')}</div></li>`;
      }).join('')}
      <li><h3><span>0</span>Detener</h3><div class="guide-pair">${hand(fist, 'Izquierda', 0, true)}${hand(fist, 'Derecha')}</div></li>
    </ul>
  </section>`;
