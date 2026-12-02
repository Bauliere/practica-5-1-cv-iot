import { openCamera, closeCamera } from './camera.js';
import { createTracker, drawHands } from './hand-tracker.js';
import { describe, bothFists } from './gesture-engine.js';
import { NeutralCalibration } from './calibration.js';
import { EffectGestures } from './effect-gestures.js';
import { Effects } from './effect-renderer.js';
import { CommandController } from './command-controller.js';
import { RemoteControl } from './remote-control.js';
import { ApiClient } from './api-client.js';
import { SocketClient } from './ws-client.js';
import { tuning, vehicleId, wsUrl } from './config.js';
import { $, set, log } from './ui.js';
import { holdingVisualGesture, previewGestures } from './gesture-routing.js';
import { FINGER_COMMANDS, fingerGesture } from './finger-gestures.js';

import { bindMainPanels, mainPanels } from './panels.js';

document.querySelector('main').insertAdjacentHTML('beforeend', mainPanels);
bindMainPanels();

const notice = (msg) => {
  set('feedback', msg);
  log(msg);
};
const fx = new EffectGestures(),
  visuals = new Effects(notice),
  capture = new NeutralCalibration(),
  ctx = $('output').getContext('2d');
const localEvents = typeof BroadcastChannel === 'function' ? new BroadcastChannel('iot51-gestos') : null;
let effectsEnabled = false;
const countsFingers = () => $('gesture-mode').value === 'fingers';
const trailProgress = $('trail-progress');
trailProgress.max = tuning.trailHoldMs;

function publishLocal(command) {
  localEvents?.postMessage({
    tipo: 'movimiento_individual', id_vehiculo: vehicleId, comando: command,
    timestamp: new Date().toISOString()
  });
}

function renderEffectsToggle() {
  $('effects').setAttribute('aria-pressed', String(effectsEnabled));
  set('effects', effectsEnabled ? 'Efectos activados' : 'Efectos desactivados');
  $('sound').disabled = !effectsEnabled;
}
const names = {
  idle: 'En espera de gesto',
  frame: 'Lacsarel',
  trail: 'Sandevistan',
  palm: 'Meimei navideño'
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
  loginAbort = null,
  sessionTimer = null,
  healthy = false,
  device = null;
let lastRequest = null;
let invalidSince = null;
let fistsHeld = false;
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
    publishLocal(command);
  }
});
function buttons() {
  $('camera').textContent = starting || stream ? 'Cerrar cámara' : 'Iniciar cámara';
  $('calibrate').disabled = !stream || !tracker || remote.armed;
  set('calibrate', capture.active ? 'Cancelar' : calibration ? 'Recalibrar' : 'Calibrar');
  $('swap').disabled = remote.armed;
  $('gesture-mode').disabled = remote.armed || Boolean(remote.flight);
  $('arm').textContent = remote.armed ? 'Deshabilitar envío' : 'Habilitar envío';
  $('arm').title = api.channel ? '' : 'Puedes probar los gestos en local sin habilitar el envío.';
  $('arm').disabled =
    !remote.armed &&
    (!stream || capture.active ||
      (!countsFingers() && !calibration) ||
      !healthy ||
      !api.channel ||
      device !== false ||
      !!remote.flight);
}
function updateDrive(now, { command, neutral, count }) {
  const detail = command ? FINGER_COMMANDS[count - 1]?.[1] : neutral ? 'Neutral' : 'Gesto ambiguo';
  set(
    'gesture',
    count != null ? `${count} ${count === 1 ? 'dedo' : 'dedos'} · ${detail}` :
    countsFingers() ? 'Muestra las dos manos' : command ||
      (neutral ? 'Neutral' : calibration ? 'Ambiguo o sin seguimiento' : 'Falta calibración')
  );
  if (remote.armed && !command && !neutral) {
    invalidSince ??= now;
    if (now - invalidSince >= tuning.lossMs) {
      halt('Pérdida o ambigüedad · desarmado');
      return;
    }
  } else invalidSince = null;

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
  trailProgress.hidden = true;
}
function showCalibration(message, state) {
  set('calibration-status', message);
  $('calibration-status').dataset.state = state;
  if ($('calibration-result')) {
    set('calibration-result', calibration ? 'Calibrada' : capture.active ? 'En curso' : 'Sin calibrar');
  }
}
function updateCalibration(now, visibleHands) {
  const result = capture.update(visibleHands, now);
  if (result.pose) {
    calibration = result.pose;
    requireNeutral = true;
    showCalibration(result.message, 'ready');
    set('controlState', 'Local · calibrado');
    notice(result.message);
    buttons();
  } else {
    showCalibration(result.message, capture.active ? 'progress' : 'idle');
    if (!capture.active) buttons();
  }
}
function halt(reason) {
  invalidSince = null;
  if (capture.active) {
    capture.cancel();
    showCalibration('Calibración cancelada. Puedes volver a iniciarla.', 'idle');
  }
  if (remote.armed) remote.disarm(reason);
  else if ((filter.active && filter.active !== 'DETENER') ||
           (stream && (reason.startsWith('Dos puños') || reason.startsWith('DETENER')))) {
    publishLocal('DETENER');
  }
  filter.reset();
  clearEffects();
  requireNeutral = true;
  releaseEffect = true;
  set('command', 'DETENER' + (remote.flight ? '' : ' · local'));
  set('controlState', reason);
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
  showCalibration('Inicia la cámara para calibrar.', 'idle');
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
    requireNeutral = countsFingers();
    showCalibration('Pulsa Calibrar y luego coloca ambas manos en el visor.', 'idle');
    notice(countsFingers() ? 'Abre las dos manos y después muestra de 1 a 8 dedos.' :
      'Pulsa Calibrar y muestra la izquierda abierta y la derecha en puño.');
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
          const before = fx.mode;
          const fingers = countsFingers() ? fingerGesture(hands) : null;
          if (capture.active) {
            fistsHeld = false;
            updateCalibration(now, hands);
          } else if (fingers ? fingers.command === 'DETENER' : bothFists(hands)) {
            set('gesture', 'Dos puños');
            if (!fistsHeld) halt('Dos puños · desarmado');
            fistsHeld = true;
          } else {
            fistsHeld = false;
            if (releaseEffect && !holdingVisualGesture(hands)) releaseEffect = false;
            const result = previewGestures(fx, hands, calibration, filter.active, now,
              effectsEnabled && !releaseEffect, fingers);
            if (result?.visual) {
              if (remote.armed) remote.disarm('Efecto visual · envío desarmado');
              if (filter.active && !remote.flight) {
                set('command', 'DETENER · local');
                if (filter.active !== 'DETENER') publishLocal('DETENER');
              }
              filter.reset();
              requireNeutral = true;
              invalidSince = null;
              set('gesture', fx.trailSince === null ? 'Gesto visual' : 'Pinza izquierda · mantén 2 s');
            } else if (result) updateDrive(now, result);
            if (before !== fx.mode) notice(names[fx.mode]);
          }
          trailProgress.hidden = fx.trailSince === null;
          if (!trailProgress.hidden) trailProgress.value = now - fx.trailSince;
          visuals.render(ctx, video, fx, model, now);
          if (fx.mode === 'frame' || fx.mode === 'idle') drawHands(ctx, hands);
        } else if (now - lastFrame > tuning.lossMs) {
          if (remote.armed) halt('Video interrumpido · desarmado');
          else if (capture.active) updateCalibration(now, []);
        }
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
  loginAbort?.abort();
  loginAbort = null;
  clearTimeout(sessionTimer);
  socket?.stop();
  socket = null;
  healthy = false;
  device = null;
  lastRequest = null;
  api = new ApiClient();
  set('api', 'Sin verificar');
  set('wss', 'Cerrado');
  set('rds', 'Sin verificar');
  set('connect', 'Iniciar sesión y conectar');
  for (const field of ['aws-email', 'aws-password']) {
    $(`${field}-label`).hidden = false;
    $(field).disabled = false;
  }
  set('aws-feedback', '');
  buttons();
}
async function connect(event) {
  event.preventDefault();
  if (socket || loginAbort) {
    halt('Servicios desconectados · desarmado');
    resetConnection();
    return;
  }
  if (!$('aws-form').reportValidity()) return;
  const correo = $('aws-email').value.trim();
  const clave = $('aws-password').value;
  $('aws-password').value = '';
  resetConnection();
  const id = netSession,
    client = api;
  loginAbort = new AbortController();
  set('connect', 'Cancelar conexión');
  set('aws-feedback', 'Validando cuenta del comprador…');
  try {
    const expires = await client.login(correo, clave, loginAbort.signal);
    if (id !== netSession) return;
    sessionTimer = setTimeout(() => {
      halt('La sesión de AWS venció · desarmado');
      resetConnection();
      set('aws-feedback', 'La sesión venció. Inicia sesión de nuevo.');
    }, expires - Date.now());
  } catch (error) {
    if (id !== netSession) return;
    resetConnection();
    set('aws-feedback', 'No se pudo iniciar sesión · ' + error.message);
    return;
  }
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
    const message = 'API o catálogo sin verificar · ' +
      (catalog.reason?.message || health.reason?.message || 'respuesta inválida');
    resetConnection();
    set('aws-feedback', message);
    notice(message);
    return;
  }
  loginAbort = null;
  for (const field of ['aws-email', 'aws-password']) {
    $(field).disabled = true;
    $(`${field}-label`).hidden = true;
  }
  set('aws-feedback', 'Abriendo el WSS de la unidad 1…');
  set('connect', 'Desconectar');
  socket = new SocketClient(wsUrl, {
    protocols: ['iot.v1', 'auth.' + client.token],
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
      if (state === 'connected') set('aws-feedback', 'Sesión conectada a AWS.');
      buttons();
    },
    onError(message) {
      if (id === netSession) {
        remote.disarm('Error WSS · desarmado');
        notice(message);
      }
    },
    onPolicy() {
      if (id !== netSession) return;
      const message = 'AWS rechazó el acceso. Vuelve a iniciar sesión.';
      resetConnection();
      set('aws-feedback', message);
      notice(message);
    },
    onEvent(e) {
      if (id !== netSession || e.id_vehiculo !== vehicleId) return;
      if (e.tipo === 'canal_control' && typeof e.canal === 'string' && e.canal.length > 0) {
        client.channel = e.canal;
        device = e.dispositivo;
      } else if (e.tipo === 'dispositivo' && (!e.canal || e.canal === client.channel)) device = e.conectado;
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
$('stop').onclick = () => halt('DETENER · desarmado');
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') halt('DETENER · desarmado');
});
$('calibrate').onclick = () => {
  if (capture.active) {
    capture.cancel();
    showCalibration('Calibración cancelada. Puedes volver a iniciarla.', 'idle');
  } else {
    calibration = null;
    filter.reset();
    clearEffects();
    capture.start(performance.now());
    requireNeutral = true;
    set('controlState', 'Local · desarmado');
    set('gesture', 'Calibrando');
    showCalibration('Coloca la izquierda abierta y la derecha en puño.', 'progress');
  }
  buttons();
};
$('swap').onchange = () => {
  capture.cancel();
  calibration = null;
  filter.reset();
  showCalibration('Lados intercambiados. Vuelve a calibrar.', 'idle');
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
$('gesture-mode').onchange = () => {
  halt('Modo de gestos cambiado · desarmado');
  const fingers = countsFingers();
  $('finger-hint').hidden = $('finger-guide').hidden = !fingers;
  $('tilt-guide').hidden = $('calibration-heading').closest('section').hidden = fingers;
  notice(fingers ? 'Abre las dos manos y después muestra de 1 a 8 dedos.' :
    'Pulsa Calibrar y muestra la izquierda abierta y la derecha en puño.');
};
$('aws-form').onsubmit = connect;
$('effects').onclick = () => {
  effectsEnabled = !effectsEnabled;
  clearEffects();
  releaseEffect = effectsEnabled && holdingVisualGesture(hands);
  renderEffectsToggle();
  notice(effectsEnabled ? 'Efectos activados.' : 'Efectos desactivados. Puedes probar los gestos del carrito.');
};
renderEffectsToggle();
$('sound').onclick = () => {
  visuals.setMuted(!visuals.muted);
  if (!visuals.muted && visuals.audio[fx.mode])
    visuals.audio[fx.mode].play().catch(() => notice('El navegador bloqueó el audio.'));
  $('sound').setAttribute('aria-pressed', String(!visuals.muted));
  set('sound', visuals.muted ? 'Sonido apagado' : 'Sonido activo');
};
$('aws-open').onclick = () => $('aws-dialog').showModal();
$('aws-dialog').addEventListener('close', () => { $('aws-password').value = ''; });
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
