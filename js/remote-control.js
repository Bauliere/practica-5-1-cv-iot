// Invalida respuestas tardías. No conserva ni reproduce movimientos pendientes.
export class RemoteControl {
  constructor(send, report) {
    this.send = send;
    this.report = report;
    this.armed = false;
    this.flight = null;
    this.epoch = 0;
  }
  arm() {
    if (this.flight) return false;
    this.armed = true;
    return true;
  }
  disarm(reason) {
    if (!this.armed) return;
    this.armed = false;
    this.report('state', reason);
    void this.issue('DETENER', true);
  }
  async issue(name, forced = false) {
    if (!this.armed && !forced) return;
    if (this.flight) {
      if (name !== 'DETENER') {
        this.disarm('Orden anterior pendiente · desarmado');
        return;
      }
      if (this.flight.name === 'DETENER') return;
      this.flight.abort.abort();
    }
    const epoch = ++this.epoch,
      abort = new AbortController();
    this.flight = { name, abort };
    this.report('request', name);
    try {
      const status = await this.send(name, abort.signal);
      if (epoch === this.epoch) this.report('http', 'HTTP ' + status + ' · ' + name);
    } catch (e) {
      if (epoch !== this.epoch) return;
      this.report('http', name + ' · ' + e.message);
      this.flight = null;
      if (name !== 'DETENER') this.disarm('Error HTTP · desarmado');
      else {
        this.armed = false;
        this.report('state', 'STOP remoto sin confirmar');
      }
    } finally {
      if (this.epoch === epoch) {
        this.flight = null;
        this.report('settled', '');
      }
    }
  }
}
