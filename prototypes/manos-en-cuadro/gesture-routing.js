import { tuning } from '../../js/config.js';
import { bothFists, isNeutral, vehicleGesture } from '../../js/gesture-engine.js';

const leftPinch = (hands, distance) =>
  hands.some((hand) => hand.side === 'Left' && hand.pinch < distance && !hand.fist);

export function holdingVisualGesture(hands) {
  return (
    (hands.length === 1 && hands[0].meimei) ||
    (hands.length === 2 && hands.every((hand) => hand.frame)) ||
    leftPinch(hands, tuning.pinchOpen)
  );
}

export function previewGestures(fx, hands, calibration, previous, now) {
  if (bothFists(hands)) {
    fx.reset();
    return { command: 'DETENER', neutral: false, visual: false };
  }

  // Right-hand pinches stay available to the sound command. Meimei needs a solo palm.
  const effectsHands = hands.map((hand) => ({
    ...hand,
    pinch: hand.side === 'Left' ? hand.pinch : undefined,
    meimei: hands.length === 1 && hand.meimei
  }));
  fx.update(effectsHands, now);
  const visual = fx.mode !== 'idle' || !!fx.candidate;
  if (visual || leftPinch(hands, tuning.pinchOpen))
    return { command: null, neutral: false, visual: true };
  return {
    command: vehicleGesture(hands, calibration, previous),
    neutral: isNeutral(hands, calibration),
    visual: false
  };
}
