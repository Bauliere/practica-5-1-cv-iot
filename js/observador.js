import { vehicleId } from './config.js';

const topic = 'iot51-gestos';
const allowedCommands = new Set([
  'AVANZAR', 'RETROCEDER', 'GIRAR_IZQUIERDA', 'GIRAR_DERECHA', 'SUBIR_CAJA',
  'BAJAR_CAJA', 'ALTERNAR_LUCES', 'ALTERNAR_SONIDO', 'DETENER'
]);
// El mismo evento figura en la prueba de AWS del 1 de diciembre de 2026.
const recordedStop = Object.freeze({
  tipo: 'movimiento_individual',
  id_vehiculo: 1,
  id_comando: 9,
  comando: 'DETENER',
  codigo: 9,
  timestamp: '2026-12-01T10:44:38.374966+00:00'
});
const format = new Intl.DateTimeFormat('es-MX', {
  dateStyle: 'short', timeStyle: 'medium', timeZone: 'UTC'
});
const byId = id => document.getElementById(id);
const list = byId('observer-events');
const status = byId('observer-status');
const clear = byId('observer-clear');
const empty = byId('observer-empty');

function appendEvent(event, replay = false) {
  if (!event || event.tipo !== 'movimiento_individual' || !allowedCommands.has(event.comando) ||
      (event.id_vehiculo !== undefined && event.id_vehiculo !== vehicleId) ||
      typeof event.timestamp !== 'string' || !Number.isFinite(Date.parse(event.timestamp))) return;

  const item = document.createElement('li');
  const title = document.createElement('strong');
  const details = document.createElement('span');
  const time = document.createElement('time');
  const code = Number.isSafeInteger(event.codigo) && event.codigo >= 0 ? ' · Código ' + event.codigo : '';
  item.className = 'observer-entry';
  title.textContent = event.comando.replaceAll('_', ' ');
  details.textContent = replay ? 'Grabación WSS · AWS · HTTP 200 · ID 9' + code : 'Evento simulado · Canal local' + code;
  time.dateTime = event.timestamp;
  time.textContent = format.format(new Date(event.timestamp)) + ' UTC';
  item.append(title, details, time);
  list.prepend(item);
  while (list.children.length > 30) list.lastElementChild.remove();
  empty.hidden = true;
  clear.disabled = false;
}

byId('observer-replay').addEventListener('click', () => appendEvent(recordedStop, true));
clear.addEventListener('click', () => {
  list.replaceChildren();
  empty.hidden = false;
  clear.disabled = true;
});

let channel;
function startListening() {
  try {
    channel = new BroadcastChannel(topic);
    channel.addEventListener('message', ({ data }) => appendEvent(data));
    status.textContent = 'Escuchando el simulador de este navegador';
  } catch {
    status.textContent = 'Este navegador no admite el canal local.';
  }
}

startListening();
if (new URLSearchParams(location.search).get('evidencia') === '1') appendEvent(recordedStop, true);
window.addEventListener('pagehide', () => { channel?.close(); channel = undefined; });
window.addEventListener('pageshow', event => { if (event.persisted) startListening(); });
