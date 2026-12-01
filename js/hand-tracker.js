// Adaptado de los workers HandLandmarker e ImageSegmenter de Google AI Edge.
// Copyright 2026 The MediaPipe Authors. Apache-2.0. Véase LICENSE-mediapipe.txt.
import {
  HandLandmarker,
  ImageSegmenter,
  FilesetResolver,
  DrawingUtils
} from '../vendor/vision_bundle.mjs';
const path = (name) => new URL(name, import.meta.url).href;
export async function createTracker() {
  const vision = await FilesetResolver.forVisionTasks(path('../vendor/wasm'));
  const hand = await HandLandmarker.createFromOptions(vision, {
    baseOptions: { modelAssetPath: path('../models/hand_landmarker.task'), delegate: 'CPU' },
    runningMode: 'VIDEO',
    numHands: 2,
    minHandDetectionConfidence: 0.5,
    minHandPresenceConfidence: 0.5,
    minTrackingConfidence: 0.5
  });
  let segment;
  try {
    segment = await ImageSegmenter.createFromOptions(vision, {
      baseOptions: { modelAssetPath: path('../models/selfie_segmenter.tflite'), delegate: 'CPU' },
      runningMode: 'VIDEO',
      outputCategoryMask: false,
      outputConfidenceMasks: true
    });
  } catch (error) {
    hand.close();
    throw error;
  }
  return {
    hands(video, time, swap = false) {
      const result = hand.detectForVideo(video, time);
      return result.landmarks.map((points, i) => {
        const raw = result.handedness[i][0].categoryName;
        // Verificado con right_hands.jpg de MediaPipe. El espejo sólo afecta a la presentación.
        const side = swap ? (raw === 'Left' ? 'Right' : 'Left') : raw;
        return { points, world: result.worldLandmarks[i], side, raw };
      });
    },
    mask(video, time, consume) {
      segment.segmentForVideo(video, time, (result) => {
        const masks = result.confidenceMasks;
        const person = masks[masks.length - 1]; // selfie binario: probabilidad de persona
        consume(person.getAsFloat32Array(), person.width, person.height);
      });
    },
    close() {
      hand.close();
      segment.close();
    }
  };
}
export function drawHands(ctx, hands) {
  const draw = new DrawingUtils(ctx);
  for (const hand of hands) {
    draw.drawConnectors(hand.points, HandLandmarker.HAND_CONNECTIONS, {
      color: '#fd6e62',
      lineWidth: 1.5
    });
    draw.drawLandmarks(hand.points, {
      color: '#d3ff53',
      fillColor: '#d3ff53',
      radius: 2,
      lineWidth: 1
    });
    const p = hand.points[0],
      w = ctx.canvas.width,
      h = ctx.canvas.height;
    ctx.save();
    ctx.translate(Math.max(52, Math.min(w - 52, p.x * w)), Math.min(h - 7, p.y * h + 18));
    ctx.scale(-1, 1); // el canvas completo se presenta en espejo
    ctx.font = 'bold 14px system-ui';
    ctx.textAlign = 'center';
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#101312';
    ctx.fillStyle = '#fff';
    const label = hand.side === 'Left' ? 'Izquierda' : 'Derecha';
    ctx.strokeText(label, 0, 0);
    ctx.fillText(label, 0, 0);
    ctx.restore();
  }
}
