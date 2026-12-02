import { apiBase, vehicleId } from './config.js';
import { Catalog } from './catalog.js';
export class ApiClient {
  constructor(fetchImpl = globalThis.fetch) {
    this.fetch = fetchImpl.bind(globalThis);
    this.token = '';
    this.channel = '';
    this.catalog = null;
  }
  async request(path, options = {}) {
    const headers = { Accept: 'application/json' };
    if (this.token) headers.Authorization = 'Bearer ' + this.token;
    if (options.body) {
      headers['Content-Type'] = 'application/json';
      if (this.channel) headers['X-IoT-Channel'] = this.channel;
    }
    const timeout = AbortSignal.timeout(8000);
    const signal = options.signal ? AbortSignal.any([timeout, options.signal]) : timeout;
    const response = await this.fetch(apiBase + path, {
      ...options,
      headers,
      signal,
      cache: 'no-store',
      credentials: 'omit',
      redirect: 'error'
    });
    let data;
    try {
      data = await response.json();
    } catch {
      throw Error('HTTP ' + response.status + ' · JSON inválido');
    }
    if (!response.ok)
      throw Error(
        'HTTP ' +
          response.status +
          (typeof data?.detail === 'string' ? ' · ' + data.detail.slice(0, 180) : '')
      );
    return { status: response.status, data };
  }
  async login(correo, clave, signal) {
    const { data } = await this.request('/plataforma/sesion', {
      method: 'POST', signal, body: JSON.stringify({ correo, clave })
    });
    const expires = Date.parse(data?.vence);
    if (!/^c_[A-Za-z0-9_-]{20,2000}$/.test(data?.token ?? '') || !(expires > Date.now())) {
      throw Error('AWS no devolvió una sesión válida.');
    }
    this.token = data.token;
    return expires;
  }
  async loadCatalog() {
    const result = await this.request('/vehiculos/' + vehicleId + '/comandos');
    if (!Array.isArray(result.data) || result.data.some((row) => row?.id_vehiculo !== vehicleId))
      throw Error('Catálogo ajeno a esta unidad.');
    this.catalog = new Catalog(result.data);
    if (!this.catalog.direction('stop')) throw Error('Falta DETENER en el catálogo activo.');
  }
  async send(name, signal) {
    const command = this.catalog?.all().find((c) => c.nombre === name);
    if (!command) throw Error('Comando ausente del catálogo activo: ' + name);
    const { status, data } = await this.request('/vehiculos/' + vehicleId + '/movimientos', {
      method: 'POST',
      signal,
      keepalive: name === 'DETENER',
      body: JSON.stringify({ id_comando: command.id_comando, origen: 'API' })
    });
    if (
      data?.id_vehiculo !== vehicleId ||
      data.id_comando !== command.id_comando ||
      data.origen !== 'API' ||
      data.estado?.codigo !== command.codigo
    )
      throw Error('HTTP ' + status + ' · respuesta incompatible con la orden');
    return status;
  }
}
