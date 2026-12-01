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
    this.open = new Map();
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
      if (now - this.started >= c.trailMs) this.reset();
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
    let clickHand = null;
    for (const side of ['Left', 'Right']) {
      const h = hands.find((h) => h.side === side);
      if (!h) {
        this.open.delete(side);
        continue;
      }
      if (!h.fist && h.pinch >= c.pinchOpen) this.open.set(side, true);
      if (h.pinch <= c.pinchClose && this.open.get(side)) {
        clickHand = h;
        this.open.set(side, false);
      }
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
    if (clickHand && !frame) {
      const a = clickHand.points[8],
        b = hands.find((h) => h !== clickHand)?.points[8];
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
