import { $ } from './ui.js';

const historyPanel = `
  <dialog id="history" aria-labelledby="history-title">
    <header class="dialog-heading">
      <h2 id="history-title">Registro de la sesión</h2>
      <form method="dialog"><button aria-label="Cerrar registro">×</button></form>
    </header>
    <p id="log-entry" role="status"></p>
    <div class="log-pages">
      <button type="button" id="log-newer">Más reciente</button>
      <span id="log-position"></span>
      <button type="button" id="log-older">Más antiguo</button>
    </div>
  </dialog>
  <ol id="log" hidden></ol>`;

export const panels = `
  <dialog id="calibration" aria-labelledby="calibration-title">
    <header class="dialog-heading">
      <h2 id="calibration-title">Calibración</h2>
      <form method="dialog"><button aria-label="Cerrar calibración">×</button></form>
    </header>
    <div id="calibration-page">
      <p>Abre la izquierda en posición neutral y cierra la derecha.</p>
      <div class="calibration-actions">
        <button id="calibrate" disabled>Calibrar posición neutral</button>
        <label class="check"><input type="checkbox" id="swap"> Intercambiar manos</label>
      </div>
      <p id="calibration-status" role="status"></p>
      <button type="button" id="show-commands">Ver comandos</button>
    </div>
    <div id="commands-page" hidden>
      <ul class="command-guide">
        <li>Mantén el puño derecho cerrado e inclina la izquierda hacia los lados para girar, hacia la cámara para avanzar o hacia atrás para retroceder.</li>
        <li>Con la izquierda neutral, muestra 1, 2 o 3 dedos de la derecha para subir caja, bajar caja o alternar luces.</li>
        <li>Pinza derecha para el sonido. Dos puños o Esc para detener.</li>
      </ul>
      <button type="button" id="show-calibration">Volver a calibración</button>
    </div>
  </dialog>
${historyPanel}`;

export function bindPanels() {
  const calibration = $('calibration');
  function calibrationPage(showCommands) {
    $('calibration-page').hidden = showCommands;
    $('commands-page').hidden = !showCommands;
    $('calibration-title').textContent = showCommands ? 'Comandos' : 'Calibración';
  }
  function syncStatus() { $('calibration-status').textContent = $('feedback').textContent; }
  document.querySelector('[data-panel="calibration"]').onclick = () => {
    calibrationPage(false);
    syncStatus();
    calibration.showModal();
  };
  $('show-commands').onclick = () => {
    calibrationPage(true);
    $('show-calibration').focus();
  };
  $('show-calibration').onclick = () => {
    calibrationPage(false);
    $('show-commands').focus();
  };
  bindHistoryPanel();
  new MutationObserver(() => { if (calibration.open) syncStatus(); }).observe($('feedback'), { childList: true });
}


export const mainPanels = `
  <dialog id="commands" aria-labelledby="commands-title">
    <header class="dialog-heading">
      <h2 id="commands-title">Comandos</h2>
      <form method="dialog"><button aria-label="Cerrar comandos">×</button></form>
    </header>
    <dl class="gesture-reference">
      <div><dt>Avanzar / retroceder</dt><dd>Inclina la izquierda hacia la cámara o hacia atrás. Mantén el puño derecho.</dd></div>
      <div><dt>Girar</dt><dd>Inclina la izquierda hacia el lado del giro. Mantén el puño derecho.</dd></div>
      <div><dt>Subir / bajar caja</dt><dd>Izquierda neutral. Muestra solo el índice derecho para subir, o índice y medio para bajar.</dd></div>
      <div><dt>Luces / sonido</dt><dd>Izquierda neutral. Muestra índice, medio y anular derechos para luces. Haz una pinza derecha para sonido.</dd></div>
      <div><dt>Detener</dt><dd>Cierra ambos puños, pulsa Detener o usa Esc.</dd></div>
    </dl>
  </dialog>
  ${historyPanel}`;

export function bindMainPanels() {
  $('show-commands').onclick = () => $('commands').showModal();
  bindHistoryPanel();
}

function bindHistoryPanel() {
  const history = $('history'), log = $('log');
  let index = 0;
  function showEntry() {
    const count = log.children.length;
    index = Math.max(0, Math.min(index, count - 1));
    $('log-entry').textContent = log.children[index]?.textContent.replace(/^(\d{2}:\d{2}:\d{2})/, '$1 · ') || 'Todavía no hay actividad.';
    $('log-position').textContent = count ? (index + 1) + ' de ' + count : '';
    $('log-newer').disabled = index === 0;
    $('log-older').disabled = index + 1 >= count;
  }
  document.querySelector('[data-panel="history"]').onclick = () => {
    index = 0;
    showEntry();
    history.showModal();
  };
  $('log-newer').onclick = () => { index--; showEntry(); };
  $('log-older').onclick = () => { index++; showEntry(); };
  new MutationObserver(() => { if (history.open) showEntry(); }).observe(log, { childList: true });
}
