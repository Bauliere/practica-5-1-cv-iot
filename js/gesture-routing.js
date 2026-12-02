import { tuning } from './config.js';
import { bothFists, isNeutral, vehicleGesture } from './gesture-engine.js';
import { fingerGesture } from './finger-gestures.js';

const leftPinch = (hands, distance) =>
  hands.some((hand) => hand.side === 'Left' && hand.pinch < distance && !hand.fist);

export function holdingVisualGesture(hands) {
  return (
    (hands.length === 1 && hands[0].meimei) ||
    (hands.length === 2 && hands.every((hand) => hand.frame)) ||
    leftPinch(hands, tuning.pinchOpen)
  );
}

export function previewGestures(fx, hands, calibration, previous, now, effectsEnabled = true, fingers = null) {
  if (fingers ? fingers.command === 'DETENER' : bothFists(hands)) {
    fx.reset();
    return { command: 'DETENER', neutral: false, visual: false };
  }

  if (effectsEnabled) {
    // Meimei necesita una sola palma; Sandevistan usa únicamente la mano izquierda.
    const effectsHands = hands.length === 1 ? hands : hands.map((hand) => ({ ...hand, meimei: false }));
    fx.update(effectsHands, now);
    if (fx.mode !== 'idle' || fx.candidate || fx.trailSince !== null) {
      return { command: null, neutral: false, visual: true };
    }
  }
  if (fingers) return { ...fingers, visual: false };
  return {
    command: vehicleGesture(hands, calibration, previous),
    neutral: isNeutral(hands, calibration),
    visual: false
  };
}
