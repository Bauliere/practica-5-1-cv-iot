export function guia(ui) {
  return `
    <header class="top"><div class="inner"><span class="brand">${ui.wordmark}</span></div></header>
    <main class="inner">
      <div class="masthead"><p>Laboratorio de visión</p>${ui.title}</div>
      <div class="workspace">
        ${ui.monitor}
        ${ui.telemetry}
      </div>
    </main>
    ${ui.footer}`;
}
