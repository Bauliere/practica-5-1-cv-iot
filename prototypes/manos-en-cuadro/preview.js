import { visor } from './visor.js';
import { cabina } from './cabina.js';
import { guia } from './guia.js';
import { bindSession } from './unified-session.js';
import { bindPanels, panels } from './panels.js';

const params = new URLSearchParams(location.search);
const layouts = { visor, cabina, guia };
const variant = Object.hasOwn(layouts, params.get('variant')) ? params.get('variant') : 'visor';

const assets = 'assets/';
const title = '<h1>Manos en cuadro<span>.</span></h1>';
const wordmark = '<span class="brand-mark"><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"><path d="M4 10V5h5m6 0h5v5m0 4v5h-5m-6 0H4v-5"/><path d="M9 14V9h5m1 1v5h-5"/></svg></span><span>Soluciones IoT <small>Práctica 5.1</small></span>';
const footer = '<footer><span>Amador Ramírez Jesús Gabriel</span><span>Profesor Víctor Manuel Pinedo Fernández</span></footer>';
const monitor = `
  <section id="visor" class="monitor" aria-label="Visor de cámara">
    <div class="bar">
      <span><i class="lamp" id="lamp"></i><b id="camState">Cámara cerrada</b></span>
      <span id="hands">0 manos</span>
    </div>
    <div class="screen" id="screen">
      <video id="video" playsinline muted hidden></video>
      <canvas id="output" width="960" height="540" hidden aria-label="Cámara en espejo con efectos y seguimiento de manos"></canvas>
      <div id="cover">
        <img id="poster" src="${assets}marco.webp" alt="Fotograma de referencia del marco de falso color entre las manos">
        <span id="caption">Referencia · Lacsarel</span>
      </div>
    </div>
    <div class="transport">
      <button id="camera" class="primary">Iniciar cámara</button>
      <button id="sound" aria-pressed="true">Sonido activo</button>
      <button id="stop" class="stop">■ Detener</button>
    </div>
    <p id="feedback" role="status">Inicia la cámara para probar un gesto.</p>
  </section>`;

const telemetry = `
  <section id="telemetry" aria-labelledby="telemetry-title">
    <div class="section-heading"><h2 id="telemetry-title">Carrito <small>Unidad 1</small></h2><span class="system">Simulación local</span></div>
    <dl class="metrics">
      <div><dt>Gesto detectado</dt><dd id="gesture">Sin seguimiento</dd></div>
      <div><dt>Orden simulada</dt><dd id="command">Ninguna</dd></div>
      <div><dt>Efecto activo</dt><dd id="visual">Sin efecto</dd></div>
    </dl>
    <div class="session-actions">
      <button type="button" data-panel="calibration">${variant === 'guia' ? 'Guía y calibración' : 'Calibración'}</button>
      <button type="button" data-panel="history">Registro</button>
    </div>
  </section>`;

document.body.dataset.variant = variant;
document.body.innerHTML = '<a class="skip" href="#visor">Saltar al visor</a>' +
  layouts[variant]({ title, wordmark, footer, monitor, telemetry }) + panels;
document.querySelectorAll('a[href="#visor"]').forEach(link => {
  link.href = new URL('#visor', location.href);
});

bindSession();
bindPanels();
