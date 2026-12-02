import { tuning } from './config.js';
const degrees = (x) => (x * 180) / Math.PI;
export const angleDifference = (angle, reference) => ((angle - reference + 540) % 360) - 180;
const depth = (a, b) => (a.z ?? 0) - (b.z ?? 0);
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, depth(a, b));
const angle = (a, b, c) => {
  const product = dist(a, b) * dist(b, c);
  if (!product) return 0;
  return degrees(
    Math.acos(
      Math.max(-1, Math.min(1, (
        (a.x - b.x) * (c.x - b.x) + (a.y - b.y) * (c.y - b.y) + depth(a, b) * depth(c, b)
      ) / product))
    )
  );
};
const extendedFingers = (points, ratio) => [8, 12, 16, 20].map(
  (i) => angle(points[i - 3], points[i - 2], points[i]) > 148 && ratio(0, i) > ratio(0, i - 2) + 0.14
);
const closedFist = (fingers, ratio) =>
  fingers.every((value) => !value) && ratio(0, 8) < 1.23 && ratio(0, 12) < 1.25;
const thumbOutsidePalm = (tip, index, pinky, palm) => {
  const radial = (tip.x - index.x) * (index.x - pinky.x) +
    (tip.y - index.y) * (index.y - pinky.y) + depth(tip, index) * depth(index, pinky);
  return radial > 0.12 * palm * dist(index, pinky);
};

export function describe(hand, aspect = 1) {
  const p = hand.points.map(({ x, y }) => ({ x: x * aspect, y }));
  const palm = Math.max(0.0001, dist(p[0], p[9]));
  const ratio = (a, b) => dist(p[a], p[b]) / palm;
  const imageFingers = extendedFingers(p, ratio);
  const thumb = angle(p[2], p[3], p[4]) > 136 && ratio(0, 4) > ratio(0, 3) + 0.06;
  const pinch = ratio(4, 8);
  const gap = Math.max(ratio(8, 12), ratio(12, 16), ratio(16, 20));
  const palmWidth = ratio(5, 17);
  // Orientación de la palma en la captura sin espejar; cambia de signo entre manos.
  const cross = (p[5].x - p[0].x) * (p[17].y - p[0].y) - (p[5].y - p[0].y) * (p[17].x - p[0].x);
  const front = hand.side === 'Right' ? cross < 0 : cross > 0;
  const meimei =
    imageFingers.every(Boolean) &&
    thumb &&
    gap < 0.44 &&
    Math.min(ratio(4, 5), ratio(4, 6), ratio(4, 7)) < 0.52 &&
    palmWidth > 0.48 &&
    front &&
    p[9].y < p[0].y - 0.4 * palm;
  const frame =
    imageFingers[0] &&
    thumb &&
    pinch > 0.72 &&
    angle(p[4], p[0], p[8]) > 22 &&
    !imageFingers[2] &&
    !imageFingers[3];
  // Los ángulos y las proporciones 3D conservan la postura al inclinarse hacia la cámara.
  const world = hand.world?.length === 21 &&
    hand.world.every(({ x, y, z }) => Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) &&
    dist(hand.world[0], hand.world[9]) > 0.0001 ? hand.world : null;
  const w = world || hand.points.map(({ x, y, z }) => ({ x: x * aspect, y, z: (z ?? 0) * aspect }));
  const worldPalm = world && dist(world[0], world[9]);
  const controlRatio = world ? (a, b) => dist(world[a], world[b]) / worldPalm : ratio;
  const fingers = world ? extendedFingers(world, controlRatio) : imageFingers;
  const controlThumb = angle(w[2], w[3], w[4]) > 142 &&
    controlRatio(0, 4) > controlRatio(0, 3) + 0.08 &&
    Math.min(controlRatio(5, 4), controlRatio(9, 4)) > 0.5 &&
    thumbOutsidePalm(w[4], w[5], w[17], worldPalm || palm);
  const horizontal = w[0].x - w[9].x;
  const height = w[0].y - w[9].y;
  const forward = w[0].z - w[9].z;
  return {
    ...hand,
    fingers,
    countFingers: fingers.map((extended, index) => extended || imageFingers[index]),
    thumb,
    controlThumb,
    meimei,
    frame,
    pinch,
    palm,
    fist: closedFist(fingers, controlRatio),
    // Medir cada componente contra el plano perpendicular evita falsos diagonales al inclinarse.
    roll: degrees(Math.atan2(horizontal, Math.hypot(height, forward))),
    pitch: degrees(Math.atan2(forward, Math.hypot(horizontal, height)))
  };
}
export const bothFists = (hands) => hands.length === 2 && hands.every((h) => h.fist);
const openForControl = (hand) => hand?.fingers.filter(Boolean).length >= 3;

export function neutralPosture(hands) {
  const left = hands.find((h) => h.side === 'Left');
  const right = hands.find((h) => h.side === 'Right');
  if (!left || !right) {
    if (!hands.length) return 'Muestra las dos manos dentro del visor.';
    if (hands.length === 2) return 'Separa las manos para distinguir izquierda y derecha.';
    return left ? 'Falta la mano derecha. Muestra el puño derecho.' : 'Falta la mano izquierda. Muestra la palma izquierda.';
  }
  if (!openForControl(left) || left.pinch < tuning.pinchOpen) return 'Abre la izquierda y separa el pulgar del índice.';
  if (!right.fist) return 'Cierra la derecha en puño y mantenla visible.';
  if (!Number.isFinite(left.roll) || !Number.isFinite(left.pitch)) return 'Gira la palma izquierda hacia la cámara.';
  return '';
}

export function neutralPose(hands) {
  if (neutralPosture(hands)) return null;
  const left = hands.find((h) => h.side === 'Left');
  return { roll: left.roll, pitch: left.pitch };
}
export function isNeutral(hands, neutral, config = tuning) {
  const left = hands.find((h) => h.side === 'Left'),
    right = hands.find((h) => h.side === 'Right');
  return !!(
    neutral &&
    openForControl(left) &&
    right?.fist &&
    left.pinch >= config.pinchOpen &&
    Math.abs(angleDifference(left.roll, neutral.roll)) < config.tiltRelease &&
    Math.abs(left.pitch - neutral.pitch) < config.tiltRelease
  );
}
export function vehicleGesture(hands, neutral, previous, config = tuning) {
  if (bothFists(hands)) return 'DETENER';
  const left = hands.find((h) => h.side === 'Left'),
    right = hands.find((h) => h.side === 'Right');
  if (!left || !right || !neutral) return null;
  const dx = angleDifference(left.roll, neutral.roll),
    dy = left.pitch - neutral.pitch;
  const horizontal = dx < 0 ? 'GIRAR_IZQUIERDA' : 'GIRAR_DERECHA';
  const vertical = dy > 0 ? 'AVANZAR' : 'RETROCEDER';
  const threshold = (cmd) => (previous === cmd ? config.tiltRelease : config.tiltStart);
  const x = Math.abs(dx) >= threshold(horizontal),
    y = Math.abs(dy) >= threshold(vertical);
  if (x && y) return null;
  const direction = x ? horizontal : y ? vertical : null;
  const shape = right.fingers.map(Number).join('');
  let extra = null;
  const pinchLimit = previous === 'ALTERNAR_SONIDO' ? config.pinchOpen : config.pinchClose;
  if (!right.fist && right.pinch < pinchLimit) extra = 'ALTERNAR_SONIDO';
  else extra = { 1000: 'SUBIR_CAJA', 1100: 'BAJAR_CAJA', 1110: 'ALTERNAR_LUCES' }[shape] || null;
  if (direction && extra) return null;
  if (direction && openForControl(left) && right.fist) return direction;
  const neutralTilt = Math.abs(dx) < config.tiltRelease && Math.abs(dy) < config.tiltRelease;
  return neutralTilt && openForControl(left) ? extra : null;
}
