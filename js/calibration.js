import { angleDifference, neutralPose, neutralPosture } from './gesture-engine.js';

const CAPTURE_MS = 400;
const TIMEOUT_MS = 15000;
const MAX_GAP_MS = 250;
const ANGLE_TOLERANCE = 10;
const MIN_FRAMES = 5;

/** Promedia varios fotogramas válidos para fijar una postura neutral estable. */
export class NeutralCalibration {
  start(now) {
    this.deadline = now + TIMEOUT_MS;
    this.samples = [];
  }

  cancel() {
    this.deadline = null;
    this.samples = [];
  }

  get active() { return this.deadline != null; }

  update(hands, now) {
    if (now >= this.deadline) {
      this.cancel();
      return { message: 'Se agotó el tiempo. Pulsa Calibrar para volver a intentar.' };
    }
    const reason = neutralPosture(hands);
    if (reason) {
      this.samples = [];
      return { message: reason };
    }
    const { roll, pitch } = neutralPose(hands);
    const anchor = this.samples[0];
    const last = this.samples.at(-1);
    if (anchor && (Math.abs(angleDifference(roll, anchor.roll)) > ANGLE_TOLERANCE ||
      Math.abs(pitch - anchor.pitch) > ANGLE_TOLERANCE || now - last.time > MAX_GAP_MS)) {
      this.samples = [];
    }
    this.samples.push({ roll, pitch, time: now });
    const first = this.samples[0];
    if (now - first.time < CAPTURE_MS || this.samples.length < MIN_FRAMES) {
      return { message: 'Postura detectada. Mantén las manos quietas.' };
    }
    const { length } = this.samples;
    const sum = this.samples.reduce((total, sample) => ({
      roll: total.roll + angleDifference(sample.roll, first.roll),
      pitch: total.pitch + sample.pitch
    }), { roll: 0, pitch: 0 });
    const pose = {
      roll: angleDifference(first.roll + sum.roll / length, 0),
      pitch: sum.pitch / length
    };
    this.cancel();
    return { pose, message: 'Posición neutral calibrada.' };
  }
}
