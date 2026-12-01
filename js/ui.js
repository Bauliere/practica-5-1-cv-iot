export const $ = (id) => document.getElementById(id);
export function set(id, value) {
  if ($(id).textContent !== value) $(id).textContent = value;
}
export function log(message) {
  const li = document.createElement('li'),
    time = document.createElement('time');
  time.textContent = new Date().toLocaleTimeString('es-MX', { hour12: false });
  li.append(time, document.createTextNode(message));
  $('log').prepend(li);
  while ($('log').children.length > 30) $('log').lastElementChild.remove();
}
