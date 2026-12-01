const stage = document.getElementById('stage');
const picker = document.querySelector('.proto-picker');
const highlight = picker.querySelector('.proto-picker-highlight');
const items = [...picker.querySelectorAll('.proto-picker-item:not(.proto-picker-replay)')];
const replay = picker.querySelector('.proto-picker-replay');
const variants = ['visor', 'cabina', 'guia'];
let current = 0;

function moveHighlight() {
  const el = items[current];
  highlight.style.width = el.offsetWidth + 'px';
  highlight.style.transform = 'translateX(' + el.offsetLeft + 'px)';
}

function mount(i) {
  const existing = stage.querySelector('iframe');
  if (existing) {
    // Let the real camera controller release tracks and end its session before remounting.
    const doc = existing.contentDocument;
    const camera = doc?.getElementById('camera');
    if (camera?.textContent === 'Cerrar cámara') camera.click();
  }

  const frame = document.createElement('iframe');
  frame.title = 'Manos en cuadro · ' + items[i].textContent;
  frame.allow = 'camera; autoplay';
  frame.src = './preview.html?' + new URLSearchParams({variant: variants[i]});
  frame.addEventListener('load', () => {
    frame.contentDocument.addEventListener('keydown', onKey);
  });
  stage.replaceChildren(frame);
}

function setActive(i) {
  if (i < 0 || i >= variants.length) return;
  if (current === i && stage.firstElementChild) return;
  current = i;
  document.body.dataset.variant = variants[i];
  items.forEach((el, j) => {
    el.toggleAttribute('data-active', j === i);
    if (j === i) el.setAttribute('aria-current', 'true');
    else el.removeAttribute('aria-current');
  });
  moveHighlight();
  mount(i);
  const url = new URL(location);
  url.searchParams.set('v', i + 1);
  url.searchParams.delete('modo');
  history.replaceState(null, '', url);
}

function onKey(e) {
  if (e.target.closest?.('dialog[open]')) return;
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable) return;
  if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return;
  const num = parseInt(e.key, 10);
  if (num >= 1 && num <= variants.length) setActive(num - 1);
  else if (e.key === 'ArrowRight') setActive((current + 1) % variants.length);
  else if (e.key === 'ArrowLeft') setActive((current - 1 + variants.length) % variants.length);
  else if (e.key === 'r' || e.key === 'R') mount(current);
}

items.forEach((el, i) => el.addEventListener('click', () => setActive(i)));
replay?.addEventListener('click', () => mount(current));
window.addEventListener('resize', moveHighlight);
document.addEventListener('keydown', onKey);

const requested = parseInt(new URLSearchParams(location.search).get('v'), 10);
setActive(requested >= 1 && requested <= variants.length ? requested - 1 : 0);
requestAnimationFrame(() => requestAnimationFrame(() => picker.setAttribute('data-ready', '')));
