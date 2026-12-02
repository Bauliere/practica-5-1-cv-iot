// Cámara virtual basada en fotografías de HaGRID. Inferencia, Canvas y audio reales.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const fixtureUrl =
  'https://raw.githubusercontent.com/hukenovs/hagrid/1f2ff7b2a6e648ad50328e565428bb1130cced01/images/gestures.png';
const response = await fetch(fixtureUrl);
if (!response.ok) throw Error('No se pudo obtener la lámina de HaGRID: ' + response.status);
const sheet = Buffer.from(await response.arrayBuffer()).toString('base64');
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
const destination = 'test-results';
try {
  await mkdir(destination, { recursive: true });
  await mkdir(destination + '/evidencias-5-1', { recursive: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 840 } });
  const errors = [],
    posts = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('request', (r) => {
    if (r.method() === 'POST') posts.push(r.url());
  });
  await page.addInitScript((data) => {
    const canvas = document.createElement('canvas');
    canvas.width = 600;
    canvas.height = 450;
    const ctx = canvas.getContext('2d'),
      img = new Image();
    img.src = 'data:image/png;base64,' + data;
    const boxes = {
      frame: [251, 483, 364, 593],
      L: [131, 483, 243, 594],
      palm: [70, 336, 182, 447],
      back: [190, 336, 302, 447],
      spread: [313, 187, 424, 299],
      one: [191, 187, 304, 299],
      pinch: [70, 187, 182, 299],
      fist: [313, 40, 424, 150]
    };
    window.scene = 'blank';
    window.clips = [];
    const NativeAudio = window.Audio;
    window.Audio = class extends NativeAudio {
      constructor(...args) {
        super(...args);
        window.clips.push(this);
      }
    };
    function photo(key, x, y, w, h) {
      const [x1, y1, x2, y2] = boxes[key],
        s = img.naturalWidth / 1100;
      ctx.drawImage(img, x1 * s, y1 * s, (x2 - x1) * s, (y2 - y1) * s, x, y, w, h);
    }
    function draw() {
      ctx.fillStyle = '#716e69';
      ctx.fillRect(0, 0, 600, 450);
      if (!img.naturalWidth) return;
      if (['neutral', 'sound', 'pinch', 'fists', 'count-neutral', 'count-command'].includes(window.scene)) {
        // La foto de palma es izquierda y la de pinza es derecha.
        if (window.scene === 'pinch') {
        ctx.save();
        ctx.translate(278, 0);
        ctx.scale(-1, 1);
        photo('pinch', 0, 68, 270, 300);
        ctx.restore();
        } else {
          const left = { fists: 'fist', 'count-neutral': 'spread', 'count-command': 'one' }[window.scene] ?? 'palm';
          photo(left, 8, 68, 270, 300);
        }
        if (window.scene === 'sound') photo('pinch', 322, 68, 270, 300);
        else {
          ctx.save();
          ctx.translate(600, 0);
          ctx.scale(-1, 1);
          photo(window.scene === 'count-neutral' ? 'spread' : 'fist', 4, 68, 270, 300);
          ctx.restore();
        }
      } else if (window.scene === 'moving')
        photo('frame', 65 + Math.sin(performance.now() / 390) * 120, 15, 380, 420);
      else if (boxes[window.scene]) photo(window.scene, 94, 15, 412, 420);
    }
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
      value: async () => {
        await img.decode();
        draw();
        window.timer = setInterval(draw, 45);
        return (window.virtualCamera = canvas.captureStream(22));
      }
    });
  }, sheet);
  await page.goto('http://127.0.0.1:5500/');
  await page.screenshot({ path: destination + '/cabina-escritorio.png', fullPage: true });
  const scene = async (name) => {
    await page.evaluate((key) => {
      window.scene = key;
    }, name);
  };
  const waitText = (id, str) =>
    page.waitForFunction(
      ([id, str]) => document.getElementById(id).textContent === str,
      [id, str],
      { timeout: 12000 }
    );
  const message = () => page.locator('#feedback').innerText();
  const blank = async () => {
    await scene('blank');
    await page.waitForTimeout(850);
  };
  const audio = () =>
    page.evaluate(() =>
      window.clips.map((a) => ({
        file: a.src.split('/').pop(),
        playing: !a.paused,
        time: a.currentTime
      }))
    );
  const shot = (name) =>
    page.locator('.monitor').screenshot({ path: destination + '/' + name + '.png' });
  await page.locator('#camera').click();
  await waitText('camState', 'Cámara activa');
  await scene('count-neutral');
  await page.waitForFunction(() => /dedos · Neutral/.test(document.getElementById('gesture').textContent));
  await scene('count-command');
  await waitText('command', 'AVANZAR · local');
  await scene('fists');
  await waitText('controlState', 'Dos puños · desarmado');
  assert.deepEqual(posts, []);
  await blank();
  await page.locator('#effects').click();
  await scene('frame');
  await waitText('feedback', 'Lacsarel');
  await page.waitForTimeout(380);
  assert.ok((await audio()).some((a) => a.file === 'lacsarel.mp3' && a.playing && a.time > 0));
  await shot('lacsarel');
  await blank();
  assert.ok((await audio()).every((a) => !a.playing));
  for (const key of ['back', 'spread']) {
    await scene(key);
    await page.waitForTimeout(750);
    assert.notEqual(await message(), 'Meimei navideño');
    await blank();
  }
  await scene('palm');
  await waitText('feedback', 'Meimei navideño');
  await page.waitForTimeout(380);
  assert.ok((await audio()).some((a) => a.file === 'navidad.mp3' && a.playing && a.time > 0));
  await shot('meimei');
  await blank();
  await scene('neutral');
  await page.waitForTimeout(850);
  await scene('pinch');
  await page.locator('#trail-progress').waitFor();
  await page.waitForTimeout(1000);
  assert.notEqual(await message(), 'Sandevistan');
  await scene('neutral');
  await page.locator('#trail-progress').waitFor({ state: 'hidden' });
  await scene('pinch');
  await page.locator('#trail-progress').waitFor();
  const pinchStarted = Date.now();
  await waitText('feedback', 'Sandevistan');
  assert.ok(Date.now() - pinchStarted >= 1850);
  await scene('moving');
  await page.waitForTimeout(1400);
  await shot('sandevistan');
  await page.locator('#effects').click();
  assert.equal(await page.locator('#effects').getAttribute('aria-pressed'), 'false');
  assert.match(await message(), /Efectos desactivados/);
  await scene('frame');
  await page.waitForTimeout(500);
  assert.notEqual(await message(), 'Lacsarel');
  assert.equal(await page.locator('#trail-progress').isVisible(), false);
  await page.keyboard.press('Escape');
  assert.match(await message(), /DETENER/);
  assert.ok((await audio()).every((a) => !a.playing));
  assert.deepEqual(posts, []);
  await page.locator('#show-commands').click();
  assert.equal(await page.locator('#commands').isVisible(), true);
  await page.locator('#commands form button').click();
  await page.locator('#gesture-mode').selectOption('tilt');
  await scene('blank');
  await waitText('hands', '0 manos');
  await page.locator('#calibrate').click();
  await waitText('calibration-status', 'Muestra las dos manos dentro del visor.');
  assert.equal(await page.locator('#arm').isDisabled(), true);
  await scene('neutral');
  await waitText('calibration-status', 'Posición neutral calibrada.');
  await waitText('calibration-result', 'Calibrada');
  await waitText('gesture', 'Neutral');
  await page.screenshot({ path: destination + '/evidencias-5-1/30-calibracion-verificada-camara-virtual.png' });
  await page.locator('[data-panel="history"]').click();
  assert.match(await page.locator('#log-entry').innerText(), /Posición neutral calibrada/);
  await page.locator('#log-older').click();
  assert.match(await page.locator('#log-position').innerText(), /^2 de /);
  await page.getByRole('button', { name: 'Cerrar registro' }).click();
  assert.equal(await page.locator('#arm').isDisabled(), true);
  assert.deepEqual(posts, []);
  // Ninguna llamada de esta parte llega a AWS. Los eventos y las respuestas vienen de Playwright.
  let channel;
  const sent = [];
  const catalog = ['DETENER', 'ALTERNAR_SONIDO'].map((nombre, i) => ({
    nombre,
    activo: true,
    id_vehiculo: 1,
    id_comando: 41 + i,
    codigo: i
  }));
  await page.route('https://vehiculo-iot.34-225-114-88.sslip.io/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    let json;
    if (path === '/health') json = { status: 'ok' };
    else if (path === '/health/rds') json = { status: 'ok', database: 'RDS' };
    else if (path === '/plataforma/sesion') json = {
      token: 'c_prueba_ficticia_sesion_comprador', vence: new Date(Date.now() + 300000).toISOString(),
    };
    else if (path.endsWith('/comandos')) json = catalog;
    else if (path.endsWith('/movimientos')) {
      const { id_comando } = route.request().postDataJSON(),
        row = catalog.find((x) => x.id_comando === id_comando);
      sent.push(row.nombre);
      json = { id_vehiculo: 1, id_comando, origen: 'API', estado: { codigo: row.codigo } };
      if (row.nombre !== 'DETENER')
        channel.send(
          JSON.stringify({
            ...row,
            comando: row.nombre,
            tipo: 'movimiento_individual',
            timestamp: new Date().toISOString()
          })
        );
    } else throw Error('Ruta inesperada ' + path);
    await route.fulfill({ json });
  });
  await page.routeWebSocket('wss://vehiculo-iot.34-225-114-88.sslip.io/**', (ws) => {
    channel = ws;
    ws.send(
      JSON.stringify({
        id_vehiculo: 1,
        tipo: 'canal_control',
        dispositivo: false,
        canal: 'prueba-local',
        timestamp: new Date().toISOString()
      })
    );
  });
  await page.locator('#aws-open').click();
  await page.locator('#aws-email').fill('prueba@example.test');
  await page.locator('#aws-password').fill('clave-ficticia-de-la-prueba');
  await page.locator('#connect').click();
  await page.getByRole('button', { name: 'Cerrar conexión AWS' }).click();
  await page.waitForFunction(() => !document.querySelector('#arm').disabled);
  await page.locator('#arm').click();
  await waitText('controlState', 'Armado');
  await scene('fists');
  await waitText('controlState', 'Dos puños · desarmado');
  await waitText('http', 'HTTP 200 · DETENER');
  await scene('neutral');
  await waitText('gesture', 'Neutral');
  await page.locator('#arm').click();
  await waitText('controlState', 'Armado');
  await scene('blank');
  await waitText('controlState', 'Pérdida o ambigüedad · desarmado');
  await waitText('http', 'HTTP 200 · DETENER');
  await page.screenshot({ path: destination + '/evidencias-5-1/31-detencion-simulada-perdida-seguimiento.png' });
  await scene('neutral');
  await waitText('gesture', 'Neutral');
  assert.deepEqual(sent, ['DETENER', 'DETENER']);
  await page.locator('#arm').click();
  await waitText('controlState', 'Armado');
  await scene('sound');
  await waitText('http', 'HTTP 200 · ALTERNAR_SONIDO');
  assert.match(await page.locator('#event').innerText(), /ALTERNAR_SONIDO/);
  await page.screenshot({ path: destination + '/evidencias-5-1/32-orden-simulada-http-wss.png' });
  channel.close({ code: 1008, reason: 'Fin de la prueba' });
  await waitText('http', 'HTTP 200 · DETENER');
  await page.waitForTimeout(500);
  assert.deepEqual(sent, ['DETENER', 'DETENER', 'ALTERNAR_SONIDO', 'DETENER']);
  assert.equal(await page.locator('#arm').isDisabled(), true);
  await page.locator('#camera').click();
  assert.equal(await page.evaluate(() => window.virtualCamera.getTracks()[0].readyState), 'ended');
  assert.deepEqual(errors, []);
  for (const width of [820, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 840 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    if (width === 390) await page.screenshot({ path: destination + '/cabina-movil.png', fullPage: true });
  }
  console.log(
    'Aprobado: conteo de dedos con cámara virtual, efectos y audio, STOP, calibración, cierre de tracks, cero POST en local, cuatro anchos. REST/WSS simulados: inicio de sesión, orden, HTTP, evento, corte y STOP sin reenvío.'
  );
} finally {
  await browser.close();
}
