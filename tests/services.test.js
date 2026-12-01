import test from 'node:test';
import assert from 'node:assert/strict';
import { RemoteControl } from '../js/remote-control.js';
import { ApiClient } from '../js/api-client.js';
import { SocketClient } from '../js/ws-client.js';
const row = { id_comando: 47, id_vehiculo: 1, nombre: 'DETENER', codigo: 0, activo: true };
test('El POST utiliza ID del catálogo aunque el código WSS sea cero', async () => {
  const calls = [];
  const client = new ApiClient(async (url, opts) => {
    calls.push([url, opts]);
    return Response.json(
      url.endsWith('/comandos')
        ? [row]
        : { id_comando: 47, id_vehiculo: 1, origen: 'API', estado: { codigo: 0 } }
    );
  });
  client.token = 'sesion-de-prueba';
  client.channel = 'canal-de-prueba';
  await client.loadCatalog();
  assert.equal(await client.send('DETENER'), 200);
  assert.deepEqual(JSON.parse(calls[1][1].body), { id_comando: 47, origen: 'API' });
  assert.equal(calls[1][1].headers['X-IoT-Channel'], 'canal-de-prueba');
  await assert.rejects(client.send('ALTERNAR_LUCES'), /ausente/);
});
test('Catálogo ajeno, ID repetido y rechazo HTTP no acreditan aceptación', async () => {
  for (const rows of [[{ ...row, id_vehiculo: 2 }], [row, row], []]) {
    const client = new ApiClient(async () => Response.json(rows));
    await assert.rejects(client.loadCatalog());
  }
  const client = new ApiClient(async () =>
    Response.json({ detail: 'Unidad sin dispositivo' }, { status: 409 })
  );
  await assert.rejects(client.loadCatalog(), /409.*sin dispositivo/);
});
test('Desarmado y simulado no envían; corte WSS intenta STOP e ignora HTTP tardío', async () => {
  const calls = [],
    reports = [];
  let resolve;
  const remote = new RemoteControl(
    (name, signal) => {
      calls.push([name, signal]);
      return name === 'DETENER' ? Promise.resolve(200) : new Promise((done) => (resolve = done));
    },
    (k, v) => reports.push([k, v])
  );
  await remote.issue('AVANZAR');
  assert.equal(calls.length, 0);
  remote.arm();
  const pending = remote.issue('AVANZAR');
  remote.disarm('WSS cerrado');
  resolve(200);
  await pending;
  await remote.issue('AVANZAR');
  assert.equal(remote.armed, false);
  assert.equal(calls[0][1].aborted, true);
  assert.deepEqual(
    calls.map((c) => c[0]),
    ['AVANZAR', 'DETENER']
  );
  assert.deepEqual(
    reports.filter((r) => r[0] === 'http'),
    [['http', 'HTTP 200 · DETENER']]
  );
});
test('HTTP rechazado seguida de falla de STOP deja el control desarmado', async () => {
  const sent = [],
    reports = [];
  const remote = new RemoteControl(
    async (name) => {
      sent.push(name);
      throw Error('HTTP 409');
    },
    (k, v) => reports.push(v)
  );
  remote.arm();
  await remote.issue('AVANZAR');
  await Promise.resolve();
  assert.deepEqual(sent, ['AVANZAR', 'DETENER']);
  assert.equal(remote.armed, false);
  assert.ok(reports.includes('STOP remoto sin confirmar'));
});
test('WebSocket valida mensajes e informa desconexión sin reproducir órdenes', () => {
  let ws;
  const events = [],
    statuses = [],
    errors = [];
  class FakeWS extends EventTarget {
    constructor() {
      super();
      this.readyState = 1;
      ws = this;
    }
    close() {}
  }
  const socket = new SocketClient('wss://example.test/ws', {
    WebSocketImpl: FakeWS,
    onEvent: (e) => events.push(e),
    onStatus: (s) => statuses.push(s),
    onError: (e) => errors.push(e)
  });
  socket.start();
  ws.dispatchEvent(new Event('open'));
  ws.dispatchEvent(new MessageEvent('message', { data: '{}' }));
  ws.dispatchEvent(
    new MessageEvent('message', {
      data: JSON.stringify({
        tipo: 'movimiento_individual',
        id_vehiculo: 1,
        timestamp: new Date().toISOString()
      })
    })
  );
  ws.dispatchEvent(new Event('close'));
  socket.stop();
  assert.equal(events.length, 1);
  assert.equal(errors.length, 1);
  assert.ok(statuses.includes('reconnecting'));
  assert.equal(statuses.at(-1), 'disconnected');
});
