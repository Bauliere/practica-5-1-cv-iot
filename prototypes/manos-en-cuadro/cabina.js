export function cabina(ui) {
  return `
    <header class="top"><div class="inner"><span class="brand">${ui.wordmark}</span><span class="system">Laboratorio de visión</span></div></header>
    <main class="inner">
      <div class="masthead">${ui.title}</div>
      <div class="workspace">
        ${ui.monitor}
        ${ui.telemetry}
      </div>
    </main>
    ${ui.footer}`;
}
