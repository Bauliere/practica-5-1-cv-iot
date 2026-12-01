import { openCamera, closeCamera } from './camera.js';
import { createTracker, drawHands } from './hand-tracker.js';
import { describe, bothFists, isNeutral, neutralPose, vehicleGesture } from './gesture-engine.js';
import { EffectGestures } from './effect-gestures.js';
import { Effects } from './effect-renderer.js';
import { CommandController } from './command-controller.js';
import { RemoteControl } from './remote-control.js';
import { ApiClient } from './api-client.js';
import { SocketClient } from './ws-client.js';
import { tuning, vehicleId, wsUrl } from './config.js';
import { $, set, log } from './ui.js';

const notice = (msg) => {
  set('feedback', msg);
  log(msg);
};
const fx = new EffectGestures(),
  visuals = new Effects(notice),
  ctx = $('output').getContext('2d');
const names = {
  idle: 'En espera de gesto',
  frame: 'Lacsarel',
  trail: 'Sandevistan',
  palm: 'Meimei navideño'
};
const preview = {
  frame: ['marco.webp', 'Ventana entre los índices y pulgares'],
  trail: ['estela.webp', 'Estela arcoíris en el recuadro'],
  palm: ['meimei.jpg', 'Meimei con gorro y pata levantada']
};
let tracker,
  stream,
  frameId,
  generation = 0,
  starting = false,
  calibration = null,
  hands = [],
  lastFrame = -Infinity;
let requireNeutral = false,
  releaseEffect = false,
  netSession = 0,
  api = new ApiClient(),
  socket = null,
  healthy = false,
  device = null;
let lastRequest = null;
let invalidSince = null;
let fistsHeld = false;
const isDrive = () => $('mode').value === 'vehicle';
const remote = new RemoteControl(
  (name, signal) => api.send(name, signal),
  (kind, value) => {
    if (kind === 'settled') {
      if (remote.armed) set('controlState', 'Armado');
      buttons();
      return;
    }
    if (kind === 'state') {
      if (value.startsWith('Error HTTP') || value === 'STOP remoto sin confirmar') {
        healthy = false;
        set('api', 'Volver a verificar');
      }
      set('controlState', value);
      filter.reset();
      requireNeutral = true;
    }
    if (kind === 'request') {
      lastRequest = { name: value, time: Date.now() };
      if (remote.armed) set('controlState', 'Enviando');
      set('command', value);
      set('http', 'Solicitud en curso');
    }
    if (kind === 'http') set('http', value);
    log(value);
    buttons();
  }
);
const filter = new CommandController((command, reason) => {
  if (remote.armed && reason === 'loss') {
    remote.disarm('Pérdida o ambigüedad · desarmado');
  } else if (remote.armed) {
    void remote.issue(command);
  } else {
    set('command', command + ' · local');
    log('Simulación local · ' + command);
  }
});
function buttons() {
  $('camera').textContent = starting || stream ? 'Cerrar cámara' : 'Iniciar cámara';
  $('calibrate').disabled = !stream || !tracker || remote.armed;
  $('swap').disabled = remote.armed;
  $('arm').textContent = remote.armed ? 'Deshabilitar envío' : 'Habilitar envío';
  $('arm').disabled =
    !remote.armed &&
    (!isDrive() ||
      !stream ||
      !calibration ||
      !healthy ||
      !api.channel ||
      device !== false ||
      !!remote.flight);
}
function updateDrive(now) {
  const command = vehicleGesture(hands, calibration, filter.active);
  const neutral = isNeutral(hands, calibration);
  set(
    'gesture',
    command ||
      (neutral ? 'Neutral' : calibration ? 'Ambiguo o sin seguimiento' : 'Falta calibración')
  );
  if (remote.armed && !command && !neutral) {
    invalidSince ??= now;
    if (now - invalidSince >= tuning.lossMs) {
      halt('Pérdida o ambigüedad · desarmado');
      return;
    }
  } else invalidSince = null;

  if (bothFists(hands)) {
    if (remote.armed) halt('Dos puños · desarmado');
    else if (!fistsHeld && !remote.flight) filter.update('DETENER', now);
    fistsHeld = true;
    return;
  }
  fistsHeld = false;
  if (requireNeutral) {
    if (neutral) {
      requireNeutral = false;
      if (remote.armed) set('controlState', 'Armado');
    }
    return;
  }
  filter.update(command, now, neutral);
}
function clearEffects() {
  fx.reset();
  visuals.stop();
}
function halt(reason) {
  invalidSince = null;
  if (remote.armed) remote.disarm(reason);
  filter.reset();
  clearEffects();
  requireNeutral = true;
  releaseEffect = true;
  if (isDrive()) {
    set('command', 'DETENER' + (remote.flight ? '' : ' · local'));
    set('controlState', reason);
  }
  notice(reason);
  buttons();
}
function stopCamera(message = 'Cámara cerrada') {
  ++generation;
  starting = false;
  cancelAnimationFrame(frameId);
  halt(message);
  closeCamera(stream);
  stream = null;
  $('video').pause();
  $('video').srcObject = null;
  tracker?.close();
  tracker = null;
  hands = [];
  calibration = null;
  $('screen').style.aspectRatio = '';
  $('cover').hidden = false;
  $('output').hidden = true;
  $('lamp').classList.remove('on');
  set('camState', 'Cámara cerrada');
  set('hands', '0 manos');
  set('gesture', 'Sin seguimiento');
  buttons();
}
async function startCamera() {
  if (stream || starting) {
    stopCamera();
    return;
  }
  const id = ++generation;
  starting = true;
  releaseEffect = false;
  buttons();
  visuals.unlock();
  set('camState', 'Solicitando cámara');
  notice('Autoriza el uso de la cámara.');
  try {
    const input = await openCamera();
    if (id !== generation) {
      closeCamera(input);
      return;
    }
    stream = input;
    const video = $('video');
    video.srcObject = stream;
    stream.getVideoTracks()[0].addEventListener('ended', () => {
      if (id === generation) stopCamera('La cámara se desconectó.');
    });
    await video.play();
    if (id !== generation) return;
    set('camState', 'Cargando modelos locales');
    const model = await createTracker();
    if (id !== generation) {
      model.close();
      return;
    }
    tracker = model;
    starting = false;
    buttons();
    $('lamp').classList.add('on');
    set('camState', 'Cámara activa');
    $('cover').hidden = true;
    $('output').hidden = false;
    lastFrame = performance.now();
    notice(
      isDrive()
        ? 'Muestra ambas manos y calibra la posición neutral.'
        : 'Forma el gesto de uno de los tres efectos.'
    );
    let lastVideo = -1,
      lastDraw = -Infinity;
    function frame(now) {
      if (id !== generation) return;
      try {
        if (video.readyState >= 2 && video.currentTime !== lastVideo && now - lastDraw >= 40) {
          if (remote.armed && now - lastFrame > tuning.lossMs)
            halt('Seguimiento interrumpido · desarmado');
          lastVideo = video.currentTime;
          lastDraw = lastFrame = now;
          const w = Math.min(960, video.videoWidth),
            h = Math.round((w * video.videoHeight) / video.videoWidth);
          const canvas = $('output');
          if (canvas.width !== w || canvas.height !== h) {
            canvas.width = w;
            canvas.height = h;
          }
          $('screen').style.aspectRatio = w + '/' + h;
          hands = model.hands(video, now, $('swap').checked).map((hand) => describe(hand, w / h));
          set('hands', hands.length + (hands.length === 1 ? ' mano' : ' manos'));
          if (isDrive()) {
            ctx.drawImage(video, 0, 0, w, h);
            drawHands(ctx, hands);
            updateDrive(now);
          } else {
            const before = fx.mode;
            if (releaseEffect) {
              if (!hands.some((h) => h.frame || h.meimei || h.pinch <= tuning.pinchClose))
                releaseEffect = false;
            } else fx.update(hands, now);
            visuals.render(ctx, video, fx, model, now);
            if (fx.mode === 'frame' || fx.mode === 'idle') drawHands(ctx, hands);
            if (before !== fx.mode) notice(names[fx.mode]);
          }
        } else if (now - lastFrame > tuning.lossMs && remote.armed)
          halt('Video interrumpido · desarmado');
        frameId = requestAnimationFrame(frame);
      } catch (e) {
        stopCamera('Error de visión · ' + e.message);
      }
    }
    frameId = requestAnimationFrame(frame);
  } catch (e) {
    if (id === generation)
      stopCamera(
        e.name === 'NotAllowedError'
          ? 'Permiso de cámara denegado. Revisa los permisos del navegador.'
          : 'No se pudo iniciar la cámara · ' + e.message
      );
  }
}

function resetConnection() {
  ++netSession;
  socket?.stop();
  socket = null;
  healthy = false;
  device = null;
  lastRequest = null;
  api = new ApiClient();
  set('api', 'Sin verificar');
  set('wss', 'Cerrado');
  set('rds', 'Sin verificar');
  set('connect', 'Conectar servicios');
  buttons();
}
async function connect() {
  if (socket || $('connect').textContent === 'Cancelar conexión') {
    halt('Servicios desconectados · desarmado');
    resetConnection();
    return;
  }
  const token = $('token').value.trim();
  if (!/^[A-Za-z0-9._~-]{10,2048}$/.test(token)) {
    notice('Introduce un token temporal de sesión de CONTROL 4.3.');
    return;
  }
  $('token').value = '';
  resetConnection();
  const id = netSession,
    client = api;
  client.token = token;
  set('connect', 'Cancelar conexión');
  set('api', 'Consultando');
  set('rds', 'Consultando');
  const [health, catalog, rds] = await Promise.allSettled([
    client.request('/health'),
    client.loadCatalog(),
    client.request('/health/rds')
  ]);
  if (id !== netSession) return;
  healthy = health.value?.data?.status === 'ok' && catalog.status === 'fulfilled';
  set('api', healthy ? 'Disponible' : 'Sin validar');
  set(
    'rds',
    rds.value?.data?.database === 'RDS' && rds.value?.data?.status === 'ok'
      ? 'Verificada'
      : 'Sin verificar'
  );
  if (!healthy) {
    notice(
      'API o catálogo sin verificar · ' +
        (catalog.reason?.message || health.reason?.message || 'respuesta inválida')
    );
    set('connect', 'Conectar servicios');
    client.token = '';
    return;
  }
  set('connect', 'Desconectar');
  socket = new SocketClient(wsUrl, {
    protocols: ['iot.v1', 'auth.' + token],
    onStatus(state) {
      if (id !== netSession) return;
      set(
        'wss',
        {
          connected: 'Abierto',
          connecting: 'Conectando',
          reconnecting: 'Reconectando',
          disconnected: 'Cerrado'
        }[state]
      );
      if (state !== 'connected') {
        remote.disarm('WSS interrumpido · desarmado');
        client.channel = '';
        device = null;
      }
      buttons();
    },
    onError(message) {
      if (id === netSession) {
        remote.disarm('Error WSS · desarmado');
        notice(message);
      }
    },
    onPolicy() {
      if (id === netSession) notice('AWS rechazó la sesión, el origen o el acceso a esta unidad.');
    },
    onEvent(e) {
      if (id !== netSession || e.id_vehiculo !== vehicleId) return;
      if (e.tipo === 'canal_control' && typeof e.canal === 'string' && e.canal.length > 0) {
        client.channel = e.canal;
        device = e.dispositivo;
      } else if (e.tipo === 'dispositivo' && e.canal === client.channel) device = e.conectado;
      else if (e.tipo === 'movimiento_individual') {
        const row = client.catalog.get(e.id_comando);
        if (!row || row.codigo !== e.codigo || row.nombre !== e.comando) return;
        set(
          'event',
          e.comando + ' · ' + e.codigo + ' · ' + new Date(e.timestamp).toLocaleTimeString('es-MX')
        );
        const delta = Date.parse(e.timestamp) - (lastRequest?.time ?? 0);
        const compatible = lastRequest?.name === row.nombre && delta >= -1000 && delta <= 8000;
        log(
          'WSS unidad 1 · ' +
            e.comando +
            ' · ID ' +
            e.id_comando +
            (compatible ? ' · coincide por orden y hora' : '')
        );
        return;
      } else return;
      if (device !== false) {
        remote.disarm('Unidad conectada o sin verificar · desarmado');
        notice('Las pruebas de esta práctica requieren la unidad física desconectada.');
      }
      buttons();
    }
  });
  socket.start();
  buttons();
}
$('camera').onclick = startCamera;
$('mode').onchange = () => {
  halt('Cambio de modo · desarmado');
  resetConnection();
  calibration = null;
  const drive = isDrive();
  $('drive').hidden = $('telemetry').hidden = !drive;
  $('gallery').hidden = drive;
  set('controlState', 'Local · desarmado');
  notice(
    drive
      ? 'Abre la mano izquierda y calibra ambas manos.'
      : 'Forma un cuadro, haz una pinza o levanta la palma.'
  );
  buttons();
};
$('stop').onclick = () => halt('DETENER · desarmado');
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') halt('DETENER · desarmado');
});
$('calibrate').onclick = () => {
  const left = hands.find((h) => h.side === 'Left'),
    right = hands.find((h) => h.side === 'Right');
  if (
    !left ||
    !right?.fist ||
    !left.fingers.every(Boolean) ||
    performance.now() - lastFrame > tuning.lossMs
  ) {
    notice(
      'Para calibrar, muestra la izquierda abierta y la derecha cerrada. Revisa las etiquetas en pantalla.'
    );
    return;
  }
  calibration = neutralPose(hands);
  filter.reset();
  requireNeutral = true;
  notice('Posición neutral calibrada.');
  buttons();
};
$('swap').onchange = () => {
  calibration = null;
  filter.reset();
  notice('Lateralidad intercambiada. Vuelve a calibrar.');
  buttons();
};
$('arm').onclick = () => {
  if (remote.armed) {
    halt('Envío deshabilitado');
    return;
  }
  if ($('arm').disabled || !remote.arm()) return;
  filter.reset();
  requireNeutral = true;
  set('controlState', 'Armado · vuelve a neutral');
  notice('Envío habilitado para la unidad 1.');
  buttons();
};
$('connect').onclick = connect;
$('sound').onclick = () => {
  visuals.setMuted(!visuals.muted);
  if (!visuals.muted && visuals.audio[fx.mode])
    visuals.audio[fx.mode].play().catch(() => notice('El navegador bloqueó el audio.'));
  $('sound').setAttribute('aria-pressed', String(!visuals.muted));
  set('sound', visuals.muted ? 'Sonido apagado' : 'Sonido activo');
};
document.querySelectorAll('.effect').forEach(
  (button) =>
    (button.onclick = () => {
      const key = button.dataset.id;
      document
        .querySelectorAll('.effect')
        .forEach((b) => b.setAttribute('aria-pressed', String(b === button)));
      $('poster').src = './assets/' + preview[key][0];
      $('poster').alt = preview[key][1];
      $('poster').classList.toggle('portrait', key === 'palm');
      set('caption', 'Referencia · ' + names[key]);
      notice(button.querySelector('small').textContent);
    })
);
document.addEventListener('visibilitychange', () => {
  if (document.hidden && (stream || starting)) stopCamera('Pestaña oculta · cámara cerrada');
});
addEventListener('offline', () => {
  if (remote.armed) halt('Sin red · desarmado');
});
addEventListener('pagehide', () => {
  stopCamera();
  resetConnection();
});
buttons();
