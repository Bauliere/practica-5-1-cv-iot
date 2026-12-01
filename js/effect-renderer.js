import { tuning } from './config.js';
const makeLayer = () =>
  document.createElement('canvas').getContext('2d', { willReadFrequently: true });
const asset = (file) => new URL('../assets/' + file, import.meta.url).href;
function fit(ctx, w, h) {
  if (ctx.canvas.width !== w || ctx.canvas.height !== h) {
    ctx.canvas.width = w;
    ctx.canvas.height = h;
  }
}
function outlineCat(img) {
  const ctx = makeLayer(),
    w = 416,
    h = Math.round((w * img.naturalHeight) / img.naturalWidth);
  fit(ctx, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  const pixels = ctx.getImageData(0, 0, w, h),
    d = pixels.data;
  // Recorrer sólo el blanco conectado al borde conserva el pelo claro dentro del gorro.
  const visited = new Uint8Array(w * h),
    queue = new Int32Array(w * h);
  let read = 0,
    end = 0;
  function visit(i) {
    if (visited[i]) return;
    visited[i] = 1;
    const k = i * 4;
    if (Math.min(d[k], d[k + 1], d[k + 2]) < 246) return;
    d[k + 3] = 0;
    queue[end++] = i;
  }
  for (let x = 0; x < w; x++) {
    visit(x);
    visit((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    visit(y * w);
    visit(y * w + w - 1);
  }
  while (read < end) {
    const i = queue[read++],
      x = i % w;
    if (x) visit(i - 1);
    if (x < w - 1) visit(i + 1);
    if (i >= w) visit(i - w);
    if (i + w < w * h) visit(i + w);
  }
  ctx.putImageData(pixels, 0, 0);
  return ctx.canvas;
}
const palette = [
  [14, 6, 60],
  [62, 12, 155],
  [215, 16, 154],
  [255, 93, 37],
  [249, 236, 58],
  [74, 249, 116],
  [37, 221, 232],
  [85, 68, 253]
];
export class Effects {
  constructor(report) {
    this.report = report;
    this.audio = { frame: new Audio(asset('lacsarel.mp3')), palm: new Audio(asset('navidad.mp3')) };
    for (const clip of Object.values(this.audio)) {
      clip.preload = 'metadata';
      clip.volume = 0.68;
      clip.loop = true;
    }
    this.muted = false;
    this.mode = 'idle';
    this.frozen = makeLayer();
    this.trail = makeLayer();
    this.mask = makeLayer();
    this.subject = makeLayer();
    this.stamp = makeLayer();
    this.thermal = makeLayer();
    this.segmentInput = makeLayer();
    this.flakes = Array.from({ length: 90 }, () => ({
      x: Math.random(),
      y: Math.random(),
      s: Math.random(),
      phase: Math.random() * 6.28
    }));
    const img = new Image();
    img.onload = () => {
      this.cat = outlineCat(img);
    };
    img.onerror = () => report('La imagen de Meimei no pudo abrirse.');
    img.src = asset('meimei.jpg');
  }
  unlock() {
    // El toque de inicio habilita cada reproductor también en navegadores móviles.
    for (const clip of Object.values(this.audio)) {
      clip.muted = true;
      const attempt = clip.play();
      clip.pause();
      clip.currentTime = 0;
      attempt?.catch(() => {});
      clip.muted = this.muted;
    }
  }
  setMuted(muted) {
    this.muted = muted;
    Object.values(this.audio).forEach((a) => (a.muted = muted));
  }
  stop() {
    for (const a of Object.values(this.audio)) {
      a.pause();
      if (a.readyState) a.currentTime = 0;
    }
    this.mode = 'idle';
    this.trail.clearRect(0, 0, this.trail.canvas.width, this.trail.canvas.height);
  }
  render(ctx, video, fx, tracker, now) {
    const { width: w, height: h } = ctx.canvas;
    const entering = fx.mode !== this.mode;
    if (entering) {
      this.stop();
      this.mode = fx.mode;
      const a = this.audio[fx.mode];
      if (a)
        a.play().catch((e) => {
          if (e.name !== 'AbortError')
            this.report('Audio bloqueado. Activa el sonido con el botón Sonido.');
        });
    }
    ctx.drawImage(video, 0, 0, w, h);
    if (fx.mode === 'frame' && fx.quad) this.drawFrame(ctx, video, fx.quad);
    if (fx.mode === 'trail') {
      if (entering) {
        for (const layer of [this.frozen, this.trail, this.subject, this.stamp]) fit(layer, w, h);
        this.frozen.drawImage(video, 0, 0, w, h);
        this.lastStamp = -Infinity;
      }
      this.drawTrail(ctx, video, fx, tracker, now);
    }
    if (fx.mode === 'palm') this.drawWinter(ctx, fx, now);
  }
  drawFrame(ctx, video, quad) {
    const { width: w, height: h } = ctx.canvas,
      tw = Math.min(480, w),
      th = Math.round((tw * h) / w);
    const t = this.thermal;
    fit(t, tw, th);
    t.drawImage(video, 0, 0, tw, th);
    const im = t.getImageData(0, 0, tw, th),
      d = im.data;
    let last = 0;
    for (let i = 0; i < d.length; i += 4) {
      const value = d[i] * 0.28 + d[i + 1] * 0.56 + d[i + 2] * 0.16;
      const edge = Math.abs(last - value) > 24 && (i / 4) % tw !== 0;
      const color = palette[Math.floor((value * 1.45 + d[i] - d[i + 2] + 256) / 18) & 7];
      for (let k = 0; k < 3; k++) d[i + k] = edge ? 20 : color[k];
      last = value;
    }
    t.putImageData(im, 0, 0);
    ctx.save();
    ctx.beginPath();
    quad.forEach((p, i) => (i ? ctx.lineTo(p.x * w, p.y * h) : ctx.moveTo(p.x * w, p.y * h)));
    ctx.closePath();
    ctx.strokeStyle = '#b6ff5d';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.clip('evenodd');
    ctx.drawImage(t.canvas, 0, 0, w, h);
    ctx.restore();
  }
  drawTrail(ctx, video, fx, tracker, now) {
    const { width: w, height: h } = ctx.canvas;
    const sampleWidth = Math.min(448, w);
    fit(this.segmentInput, sampleWidth, Math.round((sampleWidth * h) / w));
    this.segmentInput.drawImage(
      video,
      0,
      0,
      this.segmentInput.canvas.width,
      this.segmentInput.canvas.height
    );
    tracker.mask(this.segmentInput.canvas, now, (values, mw, mh) => {
      fit(this.mask, mw, mh);
      const pixels = this.mask.createImageData(mw, mh);
      for (let i = 0; i < values.length; i++)
        pixels.data[i * 4 + 3] = Math.max(0, Math.min(1, (values[i] - 0.24) / 0.52)) * 255;
      this.mask.putImageData(pixels, 0, 0);
    });
    const s = this.subject;
    s.globalCompositeOperation = 'copy';
    s.drawImage(video, 0, 0, w, h);
    s.globalCompositeOperation = 'destination-in';
    s.drawImage(this.mask.canvas, 0, 0, w, h);
    s.globalCompositeOperation = 'source-over';
    if (now - this.lastStamp >= tuning.stampMs) {
      const t = this.stamp;
      t.globalCompositeOperation = 'copy';
      t.drawImage(s.canvas, 0, 0);
      t.globalCompositeOperation = 'source-in';
      t.fillStyle = 'hsl(' + (((now - fx.started) * 0.11 + 140) % 360) + ' 82% 66%)';
      t.fillRect(0, 0, w, h);
      this.trail.shadowColor = '#13221d';
      this.trail.shadowBlur = 3;
      this.trail.drawImage(t.canvas, 0, 0);
      this.lastStamp = now;
    }
    const r = fx.roi,
      box = [r.x * w, r.y * h, r.w * w, r.h * h];
    ctx.drawImage(this.frozen.canvas, 0, 0);
    ctx.save();
    ctx.beginPath();
    ctx.rect(...box);
    ctx.clip();
    ctx.fillStyle = '#00b85c';
    ctx.fillRect(...box);
    ctx.drawImage(this.trail.canvas, 0, 0);
    ctx.drawImage(s.canvas, 0, 0);
    ctx.restore();
    ctx.strokeStyle = '#62fb71';
    ctx.lineWidth = 2;
    ctx.strokeRect(...box);
  }
  drawWinter(ctx, fx, now) {
    const { width: w, height: h } = ctx.canvas,
      t = (now - fx.started) / 1000;
    if (this.cat) {
      const ch = Math.min(h * 0.76, w * 0.55),
        cw = (ch * this.cat.width) / this.cat.height;
      // La mano levantada señala el lado del encuadre donde aparecerá el gato.
      const x = fx.anchor < 0.5 ? w * 0.025 : w * 0.975 - cw;
      ctx.drawImage(this.cat, x, h - ch, cw, ch);
    }
    for (const f of this.flakes) {
      const x = ((f.x + Math.sin(t * 0.45 + f.phase) * 0.012 + 1) % 1) * w;
      const y = ((f.y + t * (0.025 + 0.048 * f.s)) % 1) * h,
        size = Math.max(2, Math.round(h * (0.004 + 0.007 * f.s)));
      ctx.fillStyle = 'rgba(235,250,255,' + (0.48 + 0.5 * f.s) + ')';
      ctx.fillRect(Math.round(x), Math.round(y), size, size);
      if (f.s > 0.8)
        ctx.fillRect(
          Math.round(x - size),
          Math.round(y + size * 0.3),
          size * 3,
          Math.max(1, size * 0.4)
        );
    }
  }
}
