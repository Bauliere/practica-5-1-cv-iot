import { tuning } from './config.js';
import { bothFists } from './gesture-engine.js';
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export class EffectGestures {
  constructor(config = tuning) {
    this.config = config;
    this.reset();
  }
  reset() {
    this.mode = 'idle';
    this.candidate = '';
    this.since = 0;
    this.seen = 0;
    this.trailSince = null;
    this.lastPinch = null;
    this.trailBlocked = false;
    this.roi = null;
    this.quad = null;
    this.anchor = 0.5;
    this.started = 0;
  }
  update(hands, now) {
    const c = this.config;
    if (bothFists(hands)) {
      this.reset();
      return this;
    }
    if (this.mode === 'trail') {
      if (now - this.started >= c.trailMs) {
        this.reset();
        this.trailBlocked = true;
      }
      return this;
    }
    const sorted = [...hands].sort((a, b) => a.points[0].x - b.points[0].x);
    const pair = sorted.length === 2 && sorted[0].side !== sorted[1].side;
    if (pair) {
      const [a, b] = sorted.map((h) => h.points);
      this.quad = [a[8], b[8], b[4], a[4]];
    }
    const frame = pair && sorted.every((h) => h.frame);
    const palm = hands.find((h) => h.meimei);
    const pinch = hands.find((h) => h.side === 'Left' && !h.fist);
    const pinchHeld = pinch && pinch.pinch <= (
      this.trailSince === null ? c.pinchClose : (c.pinchClose + c.pinchOpen) / 2
    );
    if (!pinch || pinch.pinch >= c.pinchOpen || pinch.fist) this.trailBlocked = false;
    if (this.mode !== 'idle' || frame || palm || !pinchHeld || this.trailBlocked) {
      this.trailSince = this.lastPinch = null;
    } else {
      if (this.lastPinch === null || now - this.lastPinch > c.trailHoldGapMs) this.trailSince = now;
      this.lastPinch = now;
    }
    if (this.mode === 'frame' && pair && sorted.some((h) => h.frame)) this.seen = now;
    if (this.mode === 'palm' && palm) {
      this.seen = now;
      this.anchor = palm.points[9].x;
    }
    if (this.mode !== 'idle') {
      if (now - this.seen > c.effectLossMs) this.reset();
      return this;
    }
    if (this.trailSince !== null && now - this.trailSince >= c.trailHoldMs) {
      const a = pinch.points[8],
        b = hands.find((h) => h !== pinch)?.points[8];
      const two = b && Math.abs(a.x - b.x) > 0.18 && Math.abs(a.y - b.y) > 0.15;
      this.roi = two
        ? {
            x: Math.min(a.x, b.x),
            y: Math.min(a.y, b.y),
            w: Math.abs(a.x - b.x),
            h: Math.abs(a.y - b.y)
          }
        : { x: clamp(a.x - 0.35, 0.02, 0.28), y: clamp(a.y - 0.34, 0.02, 0.3), w: 0.7, h: 0.68 };
      this.mode = 'trail';
      this.trailSince = this.lastPinch = null;
      this.started = now;
      return this;
    }
    const next = frame ? 'frame' : palm ? 'palm' : '';
    if (next !== this.candidate) {
      this.candidate = next;
      this.since = now;
    }
    if (next && now - this.since >= (frame ? c.frameHoldMs : c.palmHoldMs)) {
      this.mode = next;
      this.started = this.seen = now;
      if (palm) this.anchor = palm.points[9].x;
    }
    return this;
  }
}
