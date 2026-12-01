import { openCamera, closeCamera } from '../../js/camera.js';
import { createTracker, drawHands } from '../../js/hand-tracker.js';
import { describe, bothFists, neutralPose } from '../../js/gesture-engine.js';
import { EffectGestures } from '../../js/effect-gestures.js';
import { Effects } from '../../js/effect-renderer.js';
import { CommandController } from '../../js/command-controller.js';
import { tuning } from '../../js/config.js';
import { $, log, set } from '../../js/ui.js';
import { holdingVisualGesture, previewGestures } from './gesture-routing.js';

const names = { frame: 'Lacsarel', trail: 'Sandevistan', palm: 'Meimei navideño' };

export function bindSession() {
  const notice = (message) => {
    set('feedback', message);
    log(message);
  };
  const fx = new EffectGestures();
  const visuals = new Effects(notice);
  const video = $('video');
  const canvas = $('output');
  const ctx = canvas.getContext('2d');
  const controls = new CommandController((command) => {
    set('command', command);
    log('Simulación local · ' + command);
  });
  let stream,
    tracker,
    frameId,
    generation = 0,
    starting = false;
  let hands = [],
    calibration = null,
    lastFrame = -Infinity,
    blocked = false,
    held = false;

  function stop(message) {
    fx.reset();
    visuals.stop();
    controls.stop();
    set('command', 'DETENER');
    set('visual', 'Sin efecto');
    blocked = !!calibration;
    held = true;
    notice(message);
  }

  function endCamera(message = 'Cámara cerrada') {
    generation++;
    starting = false;
    cancelAnimationFrame(frameId);
    closeCamera(stream);
    tracker?.close();
    video.pause();
    video.srcObject = null;
    tracker = stream = null;
    calibration = null;
    hands = [];
    stop(message);
    $('cover').hidden = false;
    canvas.hidden = true;
    $('lamp').classList.remove('on');
    $('calibrate').disabled = true;
    set('camera', 'Iniciar cámara');
    set('camState', 'Cámara cerrada');
    set('hands', '0 manos');
    set('gesture', 'Sin seguimiento');
  }

  function processFrame(now) {
    const w = Math.min(960, video.videoWidth),
      h = Math.round((w * video.videoHeight) / video.videoWidth);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    hands = tracker.hands(video, now, $('swap').checked).map((hand) => describe(hand, w / h));
    set('hands', hands.length + (hands.length === 1 ? ' mano' : ' manos'));

    const before = fx.mode;
    if (bothFists(hands)) {
      if (!held) stop('Dos puños · DETENER');
      set('gesture', 'Dos puños');
    } else {
      if (!holdingVisualGesture(hands)) held = false;
      const gesture = previewGestures(fx, held ? [] : hands, calibration, controls.active, now);
      if (gesture.visual) {
        controls.stop();
        blocked = !!calibration;
      } else if (blocked) {
        if (gesture.neutral) blocked = false;
      } else {
        controls.update(gesture.command, now, gesture.neutral);
      }
      set(
        'gesture',
        gesture.visual
          ? 'Gesto visual'
          : gesture.command ||
              (gesture.neutral ? 'Neutral' : calibration ? 'En espera' : 'Sin calibrar')
      );
    }
    const effect = names[fx.mode];
    set('visual', effect || 'Sin efecto');
    if (fx.mode !== before && effect) notice(effect);
    else if (before !== 'idle' && fx.mode === 'idle' && !held) notice('Efecto terminado.');
    visuals.render(ctx, video, fx, tracker, now);
    if (fx.mode === 'idle' || fx.mode === 'frame') drawHands(ctx, hands);
  }

  async function toggleCamera() {
    if (stream || starting) {
      endCamera();
      return;
    }
    const id = ++generation;
    starting = true;
    held = false;
    visuals.unlock();
    set('camera', 'Cerrar cámara');
    set('camState', 'Solicitando cámara');
    try {
      const input = await openCamera();
      if (id !== generation) {
        closeCamera(input);
        return;
      }
      stream = input;
      video.srcObject = stream;
      stream.getVideoTracks()[0].addEventListener('ended', () => {
        if (id === generation) endCamera('La cámara se desconectó.');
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
      $('cover').hidden = true;
      canvas.hidden = false;
      $('lamp').classList.add('on');
      $('calibrate').disabled = false;
      set('camState', 'Cámara activa');
      notice('Prueba un efecto o calibra las manos para simular el carrito.');
      let lastVideo = -1;
      lastFrame = performance.now();
      function frame(now) {
        if (id !== generation) return;
        try {
          if (video.readyState >= 2 && video.currentTime !== lastVideo && now - lastFrame >= 40) {
            lastVideo = video.currentTime;
            lastFrame = now;
            processFrame(now);
          } else if (
            now - lastFrame > tuning.lossMs &&
            controls.active &&
            controls.active !== 'DETENER'
          ) {
            stop('Seguimiento interrumpido · DETENER');
          }
          frameId = requestAnimationFrame(frame);
        } catch (error) {
          endCamera('Error de visión · ' + error.message);
        }
      }
      frameId = requestAnimationFrame(frame);
    } catch (error) {
      if (id === generation)
        endCamera(
          error.name === 'NotAllowedError'
            ? 'Permiso de cámara denegado. Revisa los permisos del navegador.'
            : 'No se pudo iniciar la cámara · ' + error.message
        );
    }
  }

  $('camera').onclick = toggleCamera;
  $('stop').onclick = () => stop('DETENER · simulación local');
  $('calibrate').onclick = () => {
    const left = hands.find((hand) => hand.side === 'Left'),
      right = hands.find((hand) => hand.side === 'Right');
    if (
      !left?.fingers.every(Boolean) ||
      !right?.fist ||
      performance.now() - lastFrame > tuning.lossMs
    ) {
      notice('Muestra la izquierda abierta en posición neutral y la derecha cerrada.');
      return;
    }
    calibration = neutralPose(hands);
    controls.stop();
    blocked = true;
    notice('Posición neutral calibrada.');
  };
  $('swap').onchange = () => {
    calibration = null;
    stop('Lateralidad cambiada. Vuelve a calibrar.');
  };
  $('sound').onclick = () => {
    visuals.setMuted(!visuals.muted);
    if (!visuals.muted && visuals.audio[fx.mode])
      visuals.audio[fx.mode].play().catch(() => notice('El navegador bloqueó el audio.'));
    $('sound').setAttribute('aria-pressed', String(!visuals.muted));
    set('sound', visuals.muted ? 'Sonido apagado' : 'Sonido activo');
  };
  addEventListener('keydown', (event) => {
    if (event.key === 'Escape') stop('DETENER · simulación local');
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && (stream || starting)) endCamera('Pestaña oculta · cámara cerrada');
  });
  addEventListener('pagehide', () => {
    if (stream || starting) endCamera();
  });
}
