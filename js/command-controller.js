import { tuning } from './config.js';
// Un candidato nulo incluye postura neutral, pérdida y conflicto. No hay cola de movimientos.
export class CommandController {
  constructor(emit, config = tuning) {
    this.emit = emit;
    this.config = config;
    this.reset();
  }
  reset() {
    this.active = null;
    this.candidate = undefined;
    this.since = 0;
    this.unmatched = null;
  }
  stop(force = false, reason = 'priority') {
    const send = force || (this.active !== null && this.active !== 'DETENER');
    this.reset();
    this.active = 'DETENER';
    if (send) this.emit('DETENER', reason);
  }
  update(command, now, neutral = false) {
    if (command === 'DETENER') {
      if (this.active !== 'DETENER') this.stop(true);
      return;
    }
    if (command !== this.candidate) {
      this.candidate = command;
      this.since = now;
    }
    if (this.active && this.active !== 'DETENER' && command !== this.active) {
      this.unmatched ??= now;
      if (now - this.unmatched >= this.config.lossMs) {
        const since = this.since;
        this.stop(false, command || neutral ? 'transition' : 'loss');
        this.candidate = command;
        this.since = since;
        return;
      }
    } else this.unmatched = null;
    if (command && command !== this.active && now - this.since >= this.config.stableMs) {
      this.active = command;
      this.unmatched = null;
      this.emit(command);
    }
  }
}
