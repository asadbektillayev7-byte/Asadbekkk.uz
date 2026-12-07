/* Asadbek's real cutout, drawn two ways:
   - PortraitParticles: a regular mosaic of tiles on a 2D canvas.
   - PortraitOrbs: a lattice of small dotted orbs on WebGL.
   Both can be grayscale or keep the photograph's colour.
   Both size themselves from the canvas box and follow it whenever it changes.
   In-app browsers (Telegram, Instagram) often settle the page height after
   the first paint without a resize event, so the box is watched directly. */
(() => {
  'use strict';
  const TAU = Math.PI * 2;
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const smooth = v => { v = clamp(v); return v * v * (3 - 2 * v); };
  const hash = n => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
  const luminance = (r, g, b) => r * .2126 + g * .7152 + b * .0722;
  // The supplied cutout's alpha channel is its complete silhouette.
  // No polygon, inferred outline, or background removal is applied.

  // The hair's own warm grey-brown, at unit luminance (measured inside the cutout).
  const HAIR = [1.09, .985, .89];
  const hueOf = (r, g, b) => {
    const max = Math.max(r, g, b), spread = max - Math.min(r, g, b);
    if (spread < 1) return -1;
    const h = max === r ? (g - b) / spread : max === g ? (b - r) / spread + 2 : (r - g) / spread + 4;
    return (h * 60 + 360) % 360;
  };

  // Map a source pixel to `target` luminance (0-255). Grayscale keeps the
  // site's cool neutral; colour keeps the photograph's hue at the same light.
  function grade(r, g, b, target, color, tint = [.94, .97, 1], alpha = 255) {
    const light = luminance(r, g, b);
    if (!color || light < 1) return [target * tint[0], target * tint[1], target * tint[2]];
    // The cutout's edge still carries its old yellow-green background, a few
    // pixels deep. Nothing in this portrait is yellow or green (skin and hair
    // sit below 36°, shirt and coat above 190°), so those pixels take the
    // hair's own colour at the same light. Luminance never changes here.
    const hue = hueOf(r, g, b);
    const stray = hue < 0 ? 0 : smooth((hue - 36) / 10) * (1 - smooth((hue - 165) / 20));
    if (stray) {
      r += (light * HAIR[0] - r) * stray;
      g += (light * HAIR[1] - g) * stray;
      b += (light * HAIR[2] - b) * stray;
    }
    const k = target / light;
    // Full colour in skin and cloth; shadows and the soft fringe go neutral.
    const sat = 1.1 * smooth((target - 10) / 55) * Math.pow(alpha / 255, 2);
    let red = target + (r * k - target) * sat;
    let gre = target + (g * k - target) * sat;
    let blue = target + (b * k - target) * sat;
    const top = Math.max(red, gre, blue);
    if (top > 255) { const s = 255 / top; red *= s; gre *= s; blue *= s; }
    return [Math.max(0, red), Math.max(0, gre), Math.max(0, blue)];
  }

  // The shared framing: where the cutout sits in a canvas of this size.
  function frame(w, h, mobile, aspect, focus) {
    // Phones and upright tablets (much taller than wide) use the compact framing.
    const compact = mobile || h > w * 1.1;
    // Frontal portraits fill the phone frame; the wide pose keeps both hands.
    const widthRatio = compact ? (aspect > 1.4 ? .92 : 1.22) : .76;
    const ph = Math.min(
      h * (compact ? .65 : .84),
      w * widthRatio / aspect,
      compact ? Infinity : h * .28 / Math.max(.01, focus?.[1] ?? .33)
    );
    const portraitLift = h * (compact ? .035 : .05);
    const baseY = (compact
      ? h * .98 - ph
      : Math.min(h * .98 - ph, h * .42 - (focus?.[1] ?? .33) * ph)) - portraitLift;
    // Grow the cutout around its face so the cut-off bottom edge lands on the
    // hero's bottom edge (where the next section starts) instead of floating
    // above it. A few px of overshoot hides the pointer parallax.
    const fy = focus?.[1] ?? .33;
    const faceY = baseY + fy * ph;
    const edge = h + 8;
    const grown = Math.max(ph, (edge - faceY) / Math.max(.01, 1 - fy));
    const fit = Math.min(grown, w * 1.6 / aspect);
    const y0 = fit === grown ? faceY - fy * fit : edge - fit;
    const pw = fit * aspect;
    const x0 = (w - pw) * .5;
    return { ph: fit, pw, x0, y0 };
  }

  function measure(canvas) {
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(1, rect.width || canvas.clientWidth || window.innerWidth);
    const height = Math.max(1, rect.height || canvas.clientHeight || window.innerHeight);
    // Phones get their full pixel density (small canvas); large screens cap at 2x.
    const dpr = Math.min(width < 768 ? 3 : 2, window.devicePixelRatio || 1);
    return { width, height, dpr };
  }

  // Call `onChange` whenever the canvas box may have changed size.
  function watchSize(canvas, onChange) {
    let frameId = null;
    const schedule = () => {
      if (frameId === null) frameId = requestAnimationFrame(() => { frameId = null; onChange(); });
    };
    const offs = [];
    if ('ResizeObserver' in window) {
      const observer = new ResizeObserver(schedule);
      observer.observe(canvas);
      offs.push(() => observer.disconnect());
    }
    [[window, 'resize'], [window, 'orientationchange'], [window, 'pageshow'], [window.visualViewport, 'resize']]
      .forEach(([target, type]) => {
        if (!target) return;
        target.addEventListener(type, schedule, { passive: true });
        offs.push(() => target.removeEventListener(type, schedule));
      });
    // Some web views settle the viewport after load without firing any event.
    const started = performance.now();
    const poll = setInterval(() => {
      schedule();
      if (performance.now() - started > 6000) clearInterval(poll);
    }, 250);
    offs.push(() => clearInterval(poll));
    return () => {
      if (frameId !== null) cancelAnimationFrame(frameId);
      offs.forEach(off => off());
    };
  }

  function loadImage(cache, source) {
    if (!source || !source.src) return Promise.reject(new Error('Missing portrait photograph.'));
    if (cache.has(source.src)) return cache.get(source.src);
    const promise = new Promise((resolve, reject) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Unable to load portrait photograph.'));
      img.src = source.src;
    });
    cache.set(source.src, promise);
    promise.catch(() => cache.delete(source.src));
    return promise;
  }

  class PortraitParticles {
    constructor({ canvas, photos = [], initialIndex = 1, reducedMotion = false, color = false } = {}) {
      if (!canvas || !canvas.getContext) throw new Error('PortraitParticles requires a canvas.');
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: false });
      this.photos = photos;
      this.index = clamp(initialIndex, 0, Math.max(0, photos.length - 1));
      this.reducedMotion = !!reducedMotion;
      this.color = !!color;
      this.progress = this.reducedMotion ? 1 : 0;
      this.formation = 'tumble';
      this.pointer = { x: 0, y: 0 };
      this.pointerSmoothed = { x: 0, y: 0 };
      this.paused = false;
      this.ready = false;
      this.destroyed = false;
      this.particles = [];
      this.detail = null;
      this.gridWidth = 1;
      this.photoFocus = [.5, .33];
      this.images = new Map();
      this.img = null;
      this.source = null;
      this.fills = new Map();
      this.requestToken = 0;
      this.frame = null;
      this.transition = null;
      this.startedAt = performance.now();
      this.lastFrame = 0;
      this.width = 0;
      this.height = 0;
      this.dpr = 0;
      this.palette = Array.from({ length: 48 }, (_, i) => {
        const light = Math.round(i / 47 * 246);
        return `rgb(${Math.round(light * .90)},${Math.round(light * .95)},${light})`;
      });
      this.stars = Array.from({ length: 220 }, (_, i) => ({ x: hash(i + 700), y: hash(i + 900), size: .20 + hash(i + 500) * .35, alpha: .025 + hash(i + 650) * .10, phase: hash(i + 320) * TAU }));
      this._tick = this._tick.bind(this);
      this.resize();
      this._unwatch = watchSize(canvas, () => this.resize());
    }

    async init() {
      if (this.destroyed || !this.photos.length || !this.ctx) return false;
      try {
        const source = this.photos[this.index];
        const img = await loadImage(this.images, source);
        if (this.destroyed) return false;
        // The page may have settled while the photograph downloaded.
        this.resize();
        this._apply(this._sample(img, source, this.index), img, source);
        this.ready = true;
        this._render(performance.now());
        this._requestFrame();
        return true;
      } catch (error) {
        this.error = error;
        this._render(performance.now());
        return false;
      }
    }

    setProgress(value) {
      this.progress = this.reducedMotion ? 1 : clamp(Number(value) || 0);
      if (this.ready) {
        if (this.reducedMotion || this.paused) this._render(performance.now());
        this._requestFrame();
      }
    }

    async setPhoto(index, { animate = true } = {}) {
      index = Math.round(Number(index));
      if (!Number.isFinite(index) || index < 0 || index >= this.photos.length || this.destroyed) return false;
      const token = ++this.requestToken;
      try {
        const source = this.photos[index];
        const img = await loadImage(this.images, source);
        if (this.destroyed || token !== this.requestToken) return false;
        if (index === this.index && this.ready) return true;
        this.index = index;
        const result = this._sample(img, source, index);
        if (animate && !this.reducedMotion && this.ready && !this.paused) {
          this.transition = { started: performance.now(), duration: 1320, next: result, img, source, switched: false };
        } else {
          this._apply(result, img, source);
          this.transition = null;
        }
        this.ready = true;
        this._render(performance.now());
        this._requestFrame();
        return true;
      } catch (error) {
        this.error = error;
        return false;
      }
    }

    setFormation(value) {
      this.formation = ['tumble', 'rise', 'scatter'].includes(value) ? value : 'tumble';
      if (this.ready) this._requestFrame();
    }

    setPointer(x, y) {
      this.pointer.x = clamp(Number(x) || 0, -1, 1);
      this.pointer.y = clamp(Number(y) || 0, -1, 1);
      if (!this.reducedMotion) this._requestFrame();
    }

    setPaused(value) {
      this.paused = !!value;
      if (this.paused) {
        if (this.frame !== null) cancelAnimationFrame(this.frame);
        this.frame = null;
      } else this._requestFrame();
    }

    resize() {
      if (this.destroyed) return false;
      const { width, height, dpr } = measure(this.canvas);
      const pixelWidth = Math.round(width * dpr), pixelHeight = Math.round(height * dpr);
      if (Math.abs(width - this.width) < .5 && Math.abs(height - this.height) < .5 && dpr === this.dpr
        && this.canvas.width === pixelWidth && this.canvas.height === pixelHeight) return false;
      this.width = width;
      this.height = height;
      this.dpr = dpr;
      this.mobile = this.width < 768;
      this.canvas.width = pixelWidth;
      this.canvas.height = pixelHeight;
      if (this.ctx) {
        this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        this.backgroundGradient = this.ctx.createRadialGradient(
          this.width * .5, this.height * .43, 0,
          this.width * .5, this.height * .43, Math.max(this.width * .52, this.height * .64)
        );
        this.backgroundGradient.addColorStop(0, '#121414');
        this.backgroundGradient.addColorStop(.55, '#080a0a');
        this.backgroundGradient.addColorStop(1, '#020303');
      }
      this._refit();
      if (this.ready) this._render(performance.now());
      return true;
    }

    destroy() {
      this.destroyed = true;
      ++this.requestToken;
      this._unwatch?.();
      if (this.frame !== null) cancelAnimationFrame(this.frame);
      this.frame = null;
      this.images.clear();
      this.particles.length = 0;
      this.detail = null;
    }

    _apply(result, img, source) {
      this.particles = result.particles;
      this.photoAspect = result.aspect;
      this.detail = result.detail;
      this.gridWidth = result.gridWidth;
      this.photoFocus = result.focus;
      this.img = img;
      this.source = source;
    }

    _gridWidth(aspect, focus) {
      const { pw } = this._geometry(aspect, focus);
      // Phones use slightly larger tiles: at 2px they blur into a texture.
      return Math.round(clamp(pw / (this.mobile ? 3.4 : 3.35), 72, 230));
    }

    // The tile lattice was sampled for one size. When the box settles to a
    // different size, sample again so tiles stay square and evenly spaced.
    _refit() {
      if (!this.img || !this.source || this.transition) return;
      const want = this._gridWidth(this.photoAspect, this.photoFocus);
      if (Math.abs(want - this.gridWidth) / this.gridWidth < .05) return;
      this._apply(this._sample(this.img, this.source, this.index), this.img, this.source);
    }

    _sample(img, source, index) {
      const sample = document.createElement('canvas');
      const aspect = img.naturalWidth / img.naturalHeight;
      sample.height = Math.min(512, img.naturalHeight);
      sample.width = Math.round(sample.height * aspect);
      const context = sample.getContext('2d', { willReadFrequently: true });
      context.drawImage(img, 0, 0, sample.width, sample.height);
      const imageData = context.getImageData(0, 0, sample.width, sample.height);
      const pixels = imageData.data;
      for (let pixel = 0; pixel < pixels.length; pixel += 4) {
        if (!pixels[pixel + 3]) continue;
        const r = pixels[pixel], g = pixels[pixel + 1], b = pixels[pixel + 2];
        const raw = luminance(r, g, b) / 255;
        const light = Math.pow(clamp((raw - .025) / .975), 1.04) * 238;
        const [red, green, blue] = grade(r, g, b, light, this.color, undefined, pixels[pixel + 3]);
        pixels[pixel] = Math.round(red);
        pixels[pixel + 1] = Math.round(green);
        pixels[pixel + 2] = Math.round(blue);
      }
      context.putImageData(imageData, 0, 0);

      // A uniform lattice makes tiny, distinct tiles with deliberate dark gaps.
      // Area sampling averages each tile's real source pixels, keeping the eyes
      // and mouth tonal instead of selecting random bright pixels from them.
      const focus = source.focus || [.5, .33];
      const grid = document.createElement('canvas');
      grid.width = this._gridWidth(aspect, focus);
      grid.height = Math.max(1, Math.round(grid.width / aspect));
      const gridContext = grid.getContext('2d', { willReadFrequently: true });
      gridContext.imageSmoothingQuality = 'high';
      gridContext.drawImage(img, 0, 0, grid.width, grid.height);
      const cells = gridContext.getImageData(0, 0, grid.width, grid.height).data;
      const particles = [];
      for (let y = 0; y < grid.height; y++) for (let x = 0; x < grid.width; x++) {
        const pixel = (y * grid.width + x) * 4;
        const alpha = cells[pixel + 3] / 255;
        if (alpha < .02) continue;
        const raw = luminance(cells[pixel], cells[pixel + 1], cells[pixel + 2]) / 255;
        const luma = Math.pow(clamp((raw - .022) / .95), .96);
        if (luma < .012) continue;
        let key, fill;
        if (this.color) {
          const [red, green, blue] = grade(cells[pixel], cells[pixel + 1], cells[pixel + 2], Math.pow(luma, .85) * 246, true, [.90, .95, 1], cells[pixel + 3]);
          // 5 bits a channel: smooth enough for tiles, few enough to batch.
          const qr = Math.round(red / 255 * 31), qg = Math.round(green / 255 * 31), qb = Math.round(blue / 255 * 31);
          key = (qr << 10) | (qg << 5) | qb;
          fill = this.fills.get(key);
          if (!fill) {
            fill = `rgb(${Math.round(qr / 31 * 255)},${Math.round(qg / 31 * 255)},${Math.round(qb / 31 * 255)})`;
            this.fills.set(key, fill);
          }
        } else {
          key = clamp(Math.round(Math.pow(luma, .85) * 47), 0, 47);
          fill = this.palette[key];
        }
        const seed = x * 157 + y * 311 + index * 173;
        const azimuth = hash(seed + 10) * TAU;
        const z = hash(seed + 20) * 2 - 1;
        const radial = Math.sqrt(1 - z * z);
        const shell = .65 + hash(seed + 30) * .35;
        particles.push({
          u: (x + .5) / grid.width, v: (y + .5) / grid.height, alpha, luma, seed, key, fill,
          sx: Math.cos(azimuth) * radial * shell,
          sy: Math.sin(azimuth) * radial * shell,
          sz: z * shell,
          size: .50 + Math.sqrt(luma) * .43,
          delay: hash(seed + 50) * .16
        });
      }
      particles.sort((a, b) => a.key - b.key);
      return { particles, aspect, detail: sample, gridWidth: grid.width, focus };
    }

    _geometry(aspect, focus = this.photoFocus) {
      return frame(this.width, this.height, this.mobile, aspect, focus);
    }

    _requestFrame() {
      if (this.destroyed || this.paused || !this.ready || this.reducedMotion || this.frame !== null) return;
      this.frame = requestAnimationFrame(this._tick);
    }

    _tick(now) {
      this.frame = null;
      if (this.paused || this.destroyed) return;
      // A steady 30fps keeps dense points gentle on laptop and mobile GPUs.
      if (now - this.lastFrame > 30) {
        this.lastFrame = now;
        this._render(now);
      }
      const pointerSettled = Math.abs(this.pointer.x - this.pointerSmoothed.x) < .003 && Math.abs(this.pointer.y - this.pointerSmoothed.y) < .003;
      // The assembled face rests instead of continuously spending CPU. A new
      // pointer, photo, opening-progress or resize event renders it again.
      if (this.progress >= .999 && !this.transition && pointerSettled && this.lastFrame === now) return;
      this._requestFrame();
    }

    _render(now) {
      const ctx = this.ctx;
      if (!ctx) return;
      const w = this.width, h = this.height;
      ctx.globalAlpha = 1;
      ctx.fillStyle = this.backgroundGradient || '#020303';
      ctx.fillRect(0, 0, w, h);
      const time = this.reducedMotion ? 0 : (now - this.startedAt) * .001;
      for (const star of this.stars) {
        ctx.globalAlpha = star.alpha * (.76 + Math.sin(time * .45 + star.phase) * .24);
        ctx.fillStyle = '#adb9bb';
        ctx.fillRect(star.x * w, star.y * h, star.size, star.size);
      }
      if (!this.ready) { ctx.globalAlpha = 1; return; }
      let progress = this.reducedMotion ? 1 : this.progress;
      if (this.transition) {
        const t = clamp((now - this.transition.started) / this.transition.duration);
        if (t < .38) progress = 1 - smooth(t / .38);
        else {
          if (!this.transition.switched) {
            this._apply(this.transition.next, this.transition.img, this.transition.source);
            this.transition.switched = true;
          }
          progress = smooth((t - .38) / .62);
        }
        if (t >= 1) this.transition = null;
      }
      this.pointerSmoothed.x += (this.pointer.x - this.pointerSmoothed.x) * .055;
      this.pointerSmoothed.y += (this.pointer.y - this.pointerSmoothed.y) * .055;
      const px = this.reducedMotion ? 0 : this.pointerSmoothed.x;
      const py = this.reducedMotion ? 0 : this.pointerSmoothed.y;
      // Contain the full cutout so even the widest pose keeps both hands.
      const aspect = this.photoAspect || 1;
      const { ph, pw, x0, y0 } = this._geometry(aspect);
      const radius = Math.min(w * .35, h * .36);
      const angle = time * .10;
      const cos = Math.cos(angle), sin = Math.sin(angle);
      // A faint source layer protects delicate facial shadows without filling
      // the mosaic's gaps or turning the effect back into a solid photograph.
      const detailMix = smooth((progress - .42) / .58);
      if (this.detail && detailMix > 0) {
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.globalAlpha = detailMix * .20;
        ctx.drawImage(this.detail, x0 + px * 7, y0 + py * 5, pw, ph);
      }
      let lastFill = null;
      const drawCount = this.particles.length;
      const pitch = pw / this.gridWidth;
      for (let i = 0; i < drawCount; i++) {
        const point = this.particles[i];
        const delay = this.formation === 'rise' ? (1 - point.v) * .18 : point.delay;
        const t = this.reducedMotion ? 1 : smooth(clamp((progress - delay * (1 - progress)) / (1 - delay)));
        const scatter = 1 - t;
        const rx = point.sx * cos + point.sz * sin;
        const rz = point.sz * cos - point.sx * sin;
        const perspective = 1 + rz * .16;
        let cloudX = w * .5 + rx * radius * perspective;
        let cloudY = h * .47 + point.sy * radius * perspective;
        if (this.formation === 'rise') {
          cloudX = x0 + point.u * pw + point.sx * radius * .45;
          cloudY = h * (1.05 + Math.abs(point.sy) * .20);
        } else if (this.formation === 'scatter') {
          const spiralAngle = Math.atan2(point.sy, point.sx) + scatter * 2.7;
          const spiralRadius = radius * (1.4 + Math.abs(point.sz));
          cloudX = w * .5 + Math.cos(spiralAngle) * spiralRadius;
          cloudY = h * .45 + Math.sin(spiralAngle) * spiralRadius;
        }
        const portraitX = x0 + point.u * pw + px * 7;
        const portraitY = y0 + point.v * ph + py * 5;
        const float = this.reducedMotion ? 0 : Math.sin(time * .7 + point.seed) * .10 * scatter;
        const x = cloudX * scatter + portraitX * t + float;
        const y = cloudY * scatter + portraitY * t;
        const tileSize = pitch * point.size;
        const size = (.75 + point.luma * .45) * scatter + tileSize * t;
        if (point.fill !== lastFill) { lastFill = point.fill; ctx.fillStyle = lastFill; }
        ctx.globalAlpha = point.alpha * (.54 + t * .40);
        ctx.fillRect(x - size * .5, y - size * .5, size, size);
      }
      ctx.globalAlpha = 1;
    }
  }

  /* ---------- Orbs ----------
     Each orb is a small sphere of dots, like a loading orb. The orbs sit in a
     honeycomb over the cutout; every dot shows the photograph beneath it, so
     the face stays sharp while each orb slowly turns. A light follows the
     pointer, a lighthouse beam sweeps the face now and then, a few orbs carry
     two bright points, and a tap sends a ripple through the lattice. */
  const ORB_VERTEX = `
attribute vec4 a_dot;
attribute vec4 i_orb;
attribute vec4 i_fly;
attribute vec4 i_col;
uniform vec2 u_view;
uniform float u_dpr;
uniform vec4 u_geom;
uniform vec2 u_cloud;
uniform float u_cloudR;
uniform float u_radius;
uniform float u_dot;
uniform float u_time;
uniform float u_spin;
uniform float u_progress;
uniform float u_form;
uniform vec2 u_tilt;
uniform vec4 u_touch;
uniform vec3 u_sweep;
uniform vec2 u_focus;
uniform sampler2D u_photo;
varying vec3 v_rgb;
varying float v_a;

vec3 rotY(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(c * p.x + s * p.z, p.y, c * p.z - s * p.x); }
vec3 rotX(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z); }
float ease(float x) { x = clamp(x, 0.0, 1.0); return x * x * (3.0 - 2.0 * x); }

void main() {
  float seed = i_orb.w;
  float delay = (u_form > 0.5 && u_form < 1.5) ? (1.0 - i_orb.y) * 0.18 : i_fly.w;
  float t = u_progress >= 0.999 ? 1.0 : ease((u_progress - delay * (1.0 - u_progress)) / (1.0 - delay));
  float scatter = 1.0 - t;
  vec2 home = u_geom.xy + i_orb.xy * u_geom.zw;

  vec2 cloud;
  if (u_form < 0.5) {
    float a = u_time * 0.10;
    float rx = i_fly.x * cos(a) + i_fly.z * sin(a);
    float rz = i_fly.z * cos(a) - i_fly.x * sin(a);
    cloud = u_cloud + vec2(rx, i_fly.y) * u_cloudR * (1.0 + rz * 0.16);
  } else if (u_form < 1.5) {
    cloud = vec2(home.x + i_fly.x * u_cloudR * 0.45, u_view.y * (1.05 + abs(i_fly.y) * 0.2));
  } else {
    float ang = atan(i_fly.y, i_fly.x) + scatter * 2.7;
    cloud = u_cloud + vec2(cos(ang), sin(ang)) * u_cloudR * (1.4 + abs(i_fly.z));
  }
  vec2 center = mix(cloud, home, t);

  float ring = 0.0;
  if (u_touch.w > 0.0) {
    float front = u_touch.z * 520.0 - distance(home, u_touch.xy);
    ring = exp(-front * front / 2400.0) * u_touch.w;
  }
  float beam = 0.0;
  if (u_sweep.y > 0.0) {
    vec2 rel = home - u_focus;
    float diff = abs(mod(atan(rel.y, rel.x) - u_sweep.x + 3.14159265, 6.2831853) - 3.14159265);
    beam = exp(-diff * diff / (u_sweep.z * u_sweep.z)) * u_sweep.y * t;
  }

  float speed = 0.16 + 0.26 * fract(seed * 7.13);
  vec3 p = rotY(a_dot.xyz, u_spin * speed + seed * 6.2831 + ring * 1.6 + beam * 0.9);
  p = rotX(p, 0.38 + u_tilt.y * 0.35);
  p = rotY(p, u_tilt.x * 0.4);

  float radius = u_radius * i_orb.z * mix(0.16, 1.0, t) * (1.0 + ring * 0.28);
  vec2 pos = center + radius * vec2(p.x, -p.y);

  vec3 col = i_col.rgb;
#ifdef PHOTO_DOTS
  vec3 photo = texture2DLod(u_photo, (pos - u_geom.xy) / u_geom.zw, 0.0).rgb;
  col = mix(col, photo, ease((t - 0.55) / 0.45));
#endif
  float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));

  vec3 light = normalize(vec3(-0.42 + u_tilt.x * 0.55, 0.52 - u_tilt.y * 0.5, 0.74));
  float shade = 0.8 + 0.3 * max(dot(p, light), 0.0);
  float glint = pow(max(dot(p, normalize(light + vec3(0.0, 0.0, 1.0))), 0.0), 30.0) * (0.08 + 0.4 * luma);

  float twin = 0.0;
  if (fract(seed * 57.31) < 0.11) {
    float w = fract(u_time * 0.045 + seed * 3.17);
    float on = smoothstep(0.0, 0.05, w) * (1.0 - smoothstep(0.13, 0.2, w)) * t;
    if (on > 0.0) {
      float ph = u_time * 2.3 + seed * 9.0;
      vec3 e1 = normalize(vec3(cos(ph), 0.5 * sin(ph), 0.8));
      vec3 e2 = vec3(-e1.x, -e1.y, e1.z);
      twin = on * (exp(-dot(p - e1, p - e1) * 34.0) + exp(-dot(p - e2, p - e2) * 34.0));
    }
  }

  float lift = 1.0 + beam * 0.5 + ring * 0.55;
  v_rgb = col * shade * lift + glint + twin * 0.85;
  v_a = smoothstep(-0.22, 0.3, p.z) * mix(0.62, 1.0, t);
  float halftone = 0.5 + 0.7 * sqrt(clamp(luma, 0.0, 1.0));
  float size = u_dot * (0.62 + 0.38 * p.z) * halftone * mix(1.2, 1.0, t) * (1.0 + twin * 0.6 + beam * 0.24 + ring * 0.2);
  gl_PointSize = max(1.0, size * u_dpr);
  vec2 clip = pos / u_view * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
}`;

  const ORB_FRAGMENT = `
precision mediump float;
varying vec3 v_rgb;
varying float v_a;
void main() {
  vec2 d = gl_PointCoord - 0.5;
  float a = v_a * (1.0 - smoothstep(0.45, 1.0, dot(d, d) * 4.0));
  if (a < 0.004) discard;
  gl_FragColor = vec4(min(v_rgb, vec3(1.0)) * a, a);
}`;

  const UNDERLAY_VERTEX = `
attribute vec2 a_corner;
uniform vec2 u_view;
uniform vec4 u_geom;
varying vec2 v_uv;
void main() {
  v_uv = a_corner;
  vec2 clip = (u_geom.xy + a_corner * u_geom.zw) / u_view * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
}`;

  const UNDERLAY_FRAGMENT = `
precision mediump float;
uniform sampler2D u_photo;
uniform float u_mix;
varying vec2 v_uv;
void main() {
  vec4 c = texture2D(u_photo, v_uv);
  float a = c.a * u_mix;
  gl_FragColor = vec4(c.rgb * a, a);
}`;

  function sphere(count) {
    const data = new Float32Array(count * 4);
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < count; i++) {
      const y = 1 - (i + .5) / count * 2;
      const r = Math.sqrt(1 - y * y);
      const a = i * golden;
      data[i * 4] = Math.cos(a) * r;
      data[i * 4 + 1] = y;
      data[i * 4 + 2] = Math.sin(a) * r;
      data[i * 4 + 3] = hash(i * 3.7 + 11);
    }
    return data;
  }

  class PortraitOrbs {
    constructor({ canvas, photos = [], initialIndex = 0, reducedMotion = false, color = false, allowSoftware = false } = {}) {
      if (!canvas || !canvas.getContext) throw new Error('PortraitOrbs requires a canvas.');
      const attempt = caveat => {
        const options = { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false, powerPreference: 'low-power', failIfMajorPerformanceCaveat: caveat };
        try { return canvas.getContext('webgl', options) || canvas.getContext('experimental-webgl', options); } catch { return null; }
      };
      // Software WebGL is too slow for thousands of dots; the mosaic takes over.
      const gl = attempt(true) || (allowSoftware ? attempt(false) : null);
      if (!gl) throw new Error('WebGL is unavailable.');
      const instancing = gl.getExtension('ANGLE_instanced_arrays');
      if (!instancing) throw new Error('Instanced drawing is unavailable.');
      this.canvas = canvas;
      this.gl = gl;
      this.instancing = instancing;
      this.photoDots = gl.getParameter(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS) > 0;
      this.photos = photos;
      this.index = Math.round(clamp(initialIndex, 0, Math.max(0, photos.length - 1)));
      this.reducedMotion = !!reducedMotion;
      this.color = !!color;
      this.progress = this.reducedMotion ? 1 : 0;
      this.formation = 'tumble';
      this.pointer = { x: 0, y: 0 };
      this.pointerSmoothed = { x: 0, y: 0 };
      this.hasPointer = false;
      this.paused = false;
      this.ready = false;
      this.destroyed = false;
      this.lost = false;
      this.images = new Map();
      this.img = null;
      this.source = null;
      this.lattice = null;
      this.frame = null;
      this.lastFrame = 0;
      this.lastSizeCheck = 0;
      this.startedAt = performance.now();
      this.assembledAt = null;
      this.touch = { x: 0, y: 0, at: -1e9 };
      this.quality = 1;
      this.gaps = [];
      this.width = 0;
      this.height = 0;
      this.dpr = 0;
      this._tick = this._tick.bind(this);
      this._onLost = event => { event.preventDefault(); this.lost = true; this._cancelFrame(); };
      this._onRestored = () => {
        this.lost = false;
        this._setupGL();
        if (this.lattice) this._upload();
        this._render(performance.now());
        this._requestFrame();
      };
      canvas.addEventListener('webglcontextlost', this._onLost);
      canvas.addEventListener('webglcontextrestored', this._onRestored);
      this._setupGL();
      this.resize();
      this._unwatch = watchSize(canvas, () => this.resize());
    }

    async init() {
      if (this.destroyed || !this.photos.length) return false;
      try {
        const source = this.photos[this.index];
        const img = await loadImage(this.images, source);
        if (this.destroyed) return false;
        this.resize();
        this.img = img;
        this.source = source;
        this._build();
        this.ready = true;
        this._render(performance.now());
        this._requestFrame();
        return true;
      } catch (error) {
        this.error = error;
        return false;
      }
    }

    setProgress(value) {
      this.progress = this.reducedMotion ? 1 : clamp(Number(value) || 0);
      if (this.progress >= .999 && this.assembledAt === null) this.assembledAt = performance.now();
      if (this.progress < .999) this.assembledAt = null;
      if (this.ready) {
        if (this.reducedMotion || this.paused) this._render(performance.now());
        this._requestFrame();
      }
    }

    async setPhoto(index) {
      index = Math.round(Number(index));
      if (!Number.isFinite(index) || index < 0 || index >= this.photos.length || this.destroyed) return false;
      try {
        const source = this.photos[index];
        const img = await loadImage(this.images, source);
        if (this.destroyed) return false;
        this.index = index;
        this.img = img;
        this.source = source;
        this._build();
        this.ready = true;
        this._render(performance.now());
        this._requestFrame();
        return true;
      } catch (error) {
        this.error = error;
        return false;
      }
    }

    setFormation(value) {
      this.formation = ['tumble', 'rise', 'scatter'].includes(value) ? value : 'tumble';
      if (this.ready) this._requestFrame();
    }

    setPointer(x, y) {
      this.hasPointer = true;
      this.pointer.x = clamp(Number(x) || 0, -1, 1);
      this.pointer.y = clamp(Number(y) || 0, -1, 1);
      if (!this.reducedMotion) this._requestFrame();
    }

    // A tap or click sends a ripple out from (x, y), in canvas px.
    pulse(x, y) {
      if (this.reducedMotion || !this.ready) return;
      this.touch = { x: Number(x) || 0, y: Number(y) || 0, at: performance.now() };
      this._requestFrame();
    }

    setPaused(value) {
      this.paused = !!value;
      if (this.paused) this._cancelFrame();
      else this._requestFrame();
    }

    resize() {
      if (this.destroyed) return false;
      const { width, height, dpr } = measure(this.canvas);
      const pixelWidth = Math.round(width * dpr), pixelHeight = Math.round(height * dpr);
      if (Math.abs(width - this.width) < .5 && Math.abs(height - this.height) < .5 && dpr === this.dpr
        && this.canvas.width === pixelWidth && this.canvas.height === pixelHeight) return false;
      this.width = width;
      this.height = height;
      this.dpr = dpr;
      this.mobile = width < 768;
      this.canvas.width = pixelWidth;
      this.canvas.height = pixelHeight;
      if (this.img && this.lattice) {
        const want = this._latticeShape();
        if (want.across !== this.lattice.across || Math.abs(want.dots - this.lattice.dots) / this.lattice.dots > .2) this._build();
      }
      if (this.ready) this._render(performance.now());
      return true;
    }

    destroy() {
      this.destroyed = true;
      this._unwatch?.();
      this._cancelFrame();
      this.canvas.removeEventListener('webglcontextlost', this._onLost);
      this.canvas.removeEventListener('webglcontextrestored', this._onRestored);
      const gl = this.gl;
      if (gl && !gl.isContextLost()) {
        this.layerBuffers.forEach(set => Object.values(set).forEach(buffer => gl.deleteBuffer(buffer)));
        gl.deleteBuffer(this.cornerBuffer);
        gl.deleteTexture(this.texture);
        gl.deleteProgram(this.program);
        gl.deleteProgram(this.underlay);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
      }
      this.images.clear();
      this.lattice = null;
    }

    _setupGL() {
      const gl = this.gl;
      // Extensions belong to one context: after a restore they must be fetched again.
      this.instancing = gl.getExtension('ANGLE_instanced_arrays') || this.instancing;
      const compile = (type, text) => {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, text);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(shader) || 'Shader failed.');
        return shader;
      };
      const link = (vertexText, fragmentText, first) => {
        const vertex = compile(gl.VERTEX_SHADER, vertexText);
        const fragment = compile(gl.FRAGMENT_SHADER, fragmentText);
        const program = gl.createProgram();
        gl.attachShader(program, vertex);
        gl.attachShader(program, fragment);
        // Keep the per-vertex (non-instanced) attribute at location 0.
        gl.bindAttribLocation(program, 0, first);
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(program) || 'Program failed.');
        gl.deleteShader(vertex);
        gl.deleteShader(fragment);
        return program;
      };
      this.program = link((this.photoDots ? '#define PHOTO_DOTS\n' : '') + ORB_VERTEX, ORB_FRAGMENT, 'a_dot');
      this.underlay = link(UNDERLAY_VERTEX, UNDERLAY_FRAGMENT, 'a_corner');
      this.attrib = {};
      ['a_dot', 'i_orb', 'i_fly', 'i_col'].forEach(name => { this.attrib[name] = gl.getAttribLocation(this.program, name); });
      this.uniform = {};
      ['u_view', 'u_dpr', 'u_geom', 'u_cloud', 'u_cloudR', 'u_radius', 'u_dot', 'u_time', 'u_spin', 'u_progress', 'u_form', 'u_tilt', 'u_touch', 'u_sweep', 'u_focus', 'u_photo']
        .forEach(name => { this.uniform[name] = gl.getUniformLocation(this.program, name); });
      this.underlayUniform = {};
      ['u_view', 'u_geom', 'u_photo', 'u_mix'].forEach(name => { this.underlayUniform[name] = gl.getUniformLocation(this.underlay, name); });
      this.layerBuffers = [0, 1].map(() => ({ dot: gl.createBuffer(), orb: gl.createBuffer(), color: gl.createBuffer() }));
      this.cornerBuffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.cornerBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1]), gl.STATIC_DRAW);
      this.texture = gl.createTexture();
      gl.disable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    }

    _latticeShape() {
      const aspect = this.img.naturalWidth / this.img.naturalHeight;
      const focus = this.source.focus || [.5, .33];
      const geo = frame(this.width, this.height, this.mobile, aspect, focus);
      // The same honeycomb on every screen: phones and desktops see the same face.
      const across = this.mobile ? 40 : 44;
      const radius = geo.pw / across * .5;
      // Neighbouring dots about 2px apart. A slow device gets fewer, larger dots.
      const spacing = (this.mobile ? 2.0 : 2.2) / Math.sqrt(this.quality);
      const dots = Math.round(clamp(4 * Math.PI * radius * radius / (spacing * spacing), 48, 300));
      return { aspect, focus, across, dots };
    }

    _build() {
      const { aspect, focus, across, dots } = this._latticeShape();
      const img = this.img;
      const width = img.naturalWidth, height = img.naturalHeight;
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d', { willReadFrequently: true });
      context.drawImage(img, 0, 0);
      const imageData = context.getImageData(0, 0, width, height);
      const pixels = imageData.data;
      const alpha = new Uint8Array(width * height);
      const light = new Float32Array(width * height);
      for (let i = 0, p = 0; p < pixels.length; i++, p += 4) {
        alpha[i] = pixels[p + 3];
        if (!pixels[p + 3]) continue;
        const r = pixels[p], g = pixels[p + 1], b = pixels[p + 2];
        const raw = luminance(r, g, b) / 255;
        // A small floor keeps black hair visible as dim orbs instead of a hole.
        const target = 15 + Math.pow(clamp((raw - .022) / .95), .9) * 229;
        const [red, green, blue] = grade(r, g, b, target, this.color, [.9, .95, 1], pixels[p + 3]);
        pixels[p] = red; pixels[p + 1] = green; pixels[p + 2] = blue;
        light[i] = luminance(red, green, blue) / 255;
      }
      context.putImageData(imageData, 0, 0);

      // Orbs at the silhouette show whole: bleed colours outwards so dots just
      // past the outline still find the colour of the nearest hair, skin or coat.
      // The bleed grows from the solid cutout only: the soft edge is mostly
      // old background, and copying it outwards drew a pale rim round the hair.
      const core = context.createImageData(width, height);
      for (let p = 0; p < pixels.length; p += 4) {
        if (pixels[p + 3] < 200) continue;
        core.data[p] = pixels[p]; core.data[p + 1] = pixels[p + 1]; core.data[p + 2] = pixels[p + 2]; core.data[p + 3] = 255;
      }
      context.putImageData(core, 0, 0);
      const bleed = document.createElement('canvas');
      bleed.width = width;
      bleed.height = height;
      const paint = bleed.getContext('2d', { willReadFrequently: true });
      paint.drawImage(canvas, 0, 0);
      paint.globalCompositeOperation = 'destination-over';
      const directions = [[1, 0], [-1, 0], [0, 1], [0, -1], [.7, .7], [-.7, .7], [.7, -.7], [-.7, -.7]];
      for (let step = 1; step <= 16; step++) directions.forEach(([dx, dy]) => paint.drawImage(canvas, dx * step, dy * step));
      const bled = paint.getImageData(0, 0, width, height).data;
      // Bled colour for the dots, the cutout's real alpha for the faint underlay.
      const textureData = new Uint8Array(bled.length);
      for (let i = 0, p = 0; p < bled.length; i++, p += 4) {
        textureData[p] = bled[p]; textureData[p + 1] = bled[p + 1]; textureData[p + 2] = bled[p + 2]; textureData[p + 3] = alpha[i];
      }

      // Colour, coverage and contrast of the cutout inside one orb's disc.
      const disc = (u, v, radiusU, n) => {
        let cover = 0, weight = 0, red = 0, green = 0, blue = 0, sum = 0, sum2 = 0, samples = 0;
        for (let sy = -n; sy <= n; sy++) for (let sx = -n; sx <= n; sx++) {
          if (sx * sx + sy * sy > n * n + n) continue;
          const x = Math.round((u + sx / (n + .4) * radiusU) * width);
          const y = Math.round((v + sy / (n + .4) * radiusU * aspect) * height);
          samples++;
          if (x < 0 || y < 0 || x >= width || y >= height) continue;
          const i = y * width + x, a = alpha[i] / 255;
          if (!a) continue;
          const p = i * 4;
          cover += a;
          weight += a;
          red += bled[p] * a; green += bled[p + 1] * a; blue += bled[p + 2] * a;
          sum += light[i] * a; sum2 += light[i] * light[i] * a;
        }
        if (!weight) return { cover: 0 };
        const mean = sum / weight;
        return { cover: cover / samples, red: red / weight, green: green / weight, blue: blue / weight, contrast: Math.sqrt(Math.max(0, sum2 / weight - mean * mean)) };
      };
      // A honeycomb in portrait space (u across, v down).
      const honeycomb = count => {
        const rowStep = Math.sqrt(3) / 2 / count * aspect;
        const cells = [];
        for (let row = 0; (row + .5) * rowStep < 1 + rowStep; row++) {
          const shift = row % 2 ? .5 : 0;
          for (let col = -1; col <= count; col++) cells.push({ row, col, u: (col + .5 + shift) / count, v: (row + .5) * rowStep });
        }
        return { rowStep, cells };
      };
      const make = (cell, stats, salt) => {
        const seed = hash(cell.row * 131 + cell.col * 17 + salt + this.index * 7);
        const azimuth = hash(seed * 91 + 1) * TAU;
        const z = hash(seed * 91 + 2) * 2 - 1;
        const shell = .65 + hash(seed * 91 + 3) * .35;
        const flat = Math.sqrt(1 - z * z);
        return {
          u: cell.u, v: cell.v, seed, red: stats.red, green: stats.green, blue: stats.blue,
          size: .9 + hash(seed * 91 + 5) * .06,
          sx: Math.cos(azimuth) * flat * shell, sy: Math.sin(azimuth) * flat * shell, sz: z * shell,
          delay: hash(seed * 91 + 4) * .16
        };
      };

      // Big orbs where the face is calm; four small orbs where it has detail
      // (eyes, glasses, brows, mouth, collar) and along the outline.
      const big = honeycomb(across);
      const bigRadius = .5 / across;
      const detailed = new Set();
      const bigOrbs = [];
      big.cells.forEach(cell => {
        const stats = disc(cell.u, cell.v, bigRadius, 3);
        if (stats.cover < .2) return;
        if (stats.contrast > .085 || stats.cover < .82) detailed.add(cell.row * 4096 + cell.col + 1);
        else bigOrbs.push(make(cell, stats, 0));
      });
      const nearestBig = (u, v) => {
        const r0 = Math.round(v / big.rowStep - .5);
        let best = -1, bestDistance = Infinity;
        for (let row = Math.max(0, r0 - 1); row <= r0 + 1; row++) {
          const shift = row % 2 ? .5 : 0;
          const c0 = Math.round(u * across - .5 - shift);
          for (let col = c0 - 1; col <= c0 + 1; col++) {
            const du = u - (col + .5 + shift) / across;
            const dv = (v - (row + .5) * big.rowStep) / aspect;
            const distance = du * du + dv * dv;
            if (distance < bestDistance) { bestDistance = distance; best = row * 4096 + col + 1; }
          }
        }
        return best;
      };
      const small = honeycomb(across * 2);
      const smallOrbs = [];
      small.cells.forEach(cell => {
        if (!detailed.has(nearestBig(cell.u, cell.v))) return;
        const stats = disc(cell.u, cell.v, bigRadius / 2, 2);
        if (stats.cover >= .42) smallOrbs.push(make(cell, stats, 977));
      });

      const pack = (orbs, dotCount) => {
        const orbData = new Float32Array(orbs.length * 8);
        const colorData = new Uint8Array(orbs.length * 4);
        orbs.forEach((orb, i) => {
          orbData.set([orb.u, orb.v, orb.size, orb.seed * 10, orb.sx, orb.sy, orb.sz, orb.delay], i * 8);
          colorData.set([orb.red, orb.green, orb.blue, luminance(orb.red, orb.green, orb.blue)], i * 4);
        });
        return { count: orbs.length, dots: dotCount, scale: 1, template: sphere(dotCount), orbData, colorData };
      };
      const layers = [pack(bigOrbs, dots), pack(smallOrbs, Math.max(20, Math.round(dots / 4)))];
      layers[1].scale = .5;
      this.lattice = { across, dots, aspect, focus, width, height, textureData, layers };
      this._upload();
    }

    _upload() {
      const gl = this.gl, lattice = this.lattice;
      if (!gl || gl.isContextLost() || !lattice) return;
      lattice.layers.forEach((layer, index) => {
        const buffers = this.layerBuffers[index];
        gl.bindBuffer(gl.ARRAY_BUFFER, buffers.dot);
        gl.bufferData(gl.ARRAY_BUFFER, layer.template, gl.STATIC_DRAW);
        gl.bindBuffer(gl.ARRAY_BUFFER, buffers.orb);
        gl.bufferData(gl.ARRAY_BUFFER, layer.orbData, gl.STATIC_DRAW);
        gl.bindBuffer(gl.ARRAY_BUFFER, buffers.color);
        gl.bufferData(gl.ARRAY_BUFFER, layer.colorData, gl.STATIC_DRAW);
      });
      gl.bindTexture(gl.TEXTURE_2D, this.texture);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, lattice.width, lattice.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, lattice.textureData);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }

    _requestFrame() {
      if (this.destroyed || this.lost || this.paused || !this.ready || this.reducedMotion || this.frame !== null) return;
      this.frame = requestAnimationFrame(this._tick);
    }

    _cancelFrame() {
      if (this.frame !== null) cancelAnimationFrame(this.frame);
      this.frame = null;
    }

    _tick(now) {
      this.frame = null;
      if (this.paused || this.destroyed || this.lost) return;
      // The orbs keep turning; 30fps is smooth for slow motion and kind to batteries.
      if (now - this.lastFrame > 30) {
        this._govern(now, now - this.lastFrame);
        this.lastFrame = now;
        // A backstop for browsers without ResizeObserver.
        if (now - this.lastSizeCheck > 500) {
          this.lastSizeCheck = now;
          if (Math.abs(this.canvas.clientWidth - Math.round(this.width)) > 1 || Math.abs(this.canvas.clientHeight - Math.round(this.height)) > 1) this.resize();
        }
        this._render(now);
      }
      this._requestFrame();
    }

    // If a phone cannot hold ~20fps once the face is still, thin the dots
    // (twice at most) rather than stutter.
    _govern(now, gap) {
      if (this.quality < .5 || this.assembledAt === null || now - this.assembledAt < 1500 || gap > 1000) return;
      this.gaps.push(gap);
      if (this.gaps.length < 60) return;
      const median = this.gaps.sort((a, b) => a - b)[30];
      this.gaps = [];
      if (median > 50) {
        this.quality *= .65;
        this._build();
      }
    }

    _render(now) {
      const gl = this.gl;
      if (!gl || this.lost || gl.isContextLost()) return;
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      const lattice = this.lattice;
      if (!this.ready || !lattice) return;
      const w = this.width, h = this.height;
      const still = this.reducedMotion;
      const time = still ? 0 : (now - this.startedAt) * .001;
      this.pointerSmoothed.x += (this.pointer.x - this.pointerSmoothed.x) * .06;
      this.pointerSmoothed.y += (this.pointer.y - this.pointerSmoothed.y) * .06;
      const px = still ? 0 : this.pointerSmoothed.x;
      const py = still ? 0 : this.pointerSmoothed.y;
      // Without a mouse the light drifts on its own, like an orb at rest.
      const tiltX = still ? 0 : this.hasPointer ? px : Math.sin(time * .23) * .35;
      const tiltY = still ? 0 : this.hasPointer ? py : Math.cos(time * .19) * .22;
      const geo = frame(w, h, this.mobile, lattice.aspect, lattice.focus);
      const x0 = geo.x0 + px * 7, y0 = geo.y0 + py * 5;
      const progress = still ? 1 : this.progress;
      const form = this.formation === 'rise' ? 1 : this.formation === 'scatter' ? 2 : 0;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.texture);
      const inst = this.instancing, a = this.attrib;

      // A faint photograph under the orbs keeps the glasses and eyes legible.
      const underlayMix = smooth((progress - .42) / .58) * .15;
      if (underlayMix > 0) {
        const uu = this.underlayUniform;
        gl.useProgram(this.underlay);
        gl.uniform2f(uu.u_view, w, h);
        gl.uniform4f(uu.u_geom, x0, y0, geo.pw, geo.ph);
        gl.uniform1i(uu.u_photo, 0);
        gl.uniform1f(uu.u_mix, underlayMix);
        [a.i_orb, a.i_fly, a.i_col].forEach(location => { if (location >= 0) gl.disableVertexAttribArray(location); });
        gl.bindBuffer(gl.ARRAY_BUFFER, this.cornerBuffer);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);
        inst.vertexAttribDivisorANGLE(0, 0);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      }

      // Lighthouse: one sweep right after the face assembles, then every 11s.
      let sweepAngle = 0, sweepStrength = 0;
      if (!still && this.assembledAt !== null) {
        const since = (now - this.assembledAt) * .001 - .25;
        const cycle = since < 0 ? -1 : since % 11;
        if (cycle >= 0 && cycle < 2.8) {
          const k = cycle / 2.8;
          sweepAngle = -Math.PI / 2 + k * TAU;
          sweepStrength = Math.sin(Math.PI * k);
        }
      }
      const touchAge = (now - this.touch.at) * .001;
      const touchStrength = still ? 0 : clamp(1 - touchAge / 1.6);
      const radius = geo.pw / lattice.across * .5;
      const u = this.uniform;
      gl.useProgram(this.program);
      gl.uniform2f(u.u_view, w, h);
      gl.uniform1f(u.u_dpr, this.dpr);
      gl.uniform4f(u.u_geom, x0, y0, geo.pw, geo.ph);
      gl.uniform2f(u.u_cloud, w * .5, h * .47);
      gl.uniform1f(u.u_cloudR, Math.min(w * .35, h * .36));
      gl.uniform1f(u.u_time, time);
      gl.uniform1f(u.u_spin, time);
      gl.uniform1f(u.u_progress, progress);
      gl.uniform1f(u.u_form, form);
      gl.uniform2f(u.u_tilt, tiltX, tiltY);
      gl.uniform4f(u.u_touch, this.touch.x, this.touch.y, touchAge, touchStrength);
      gl.uniform3f(u.u_sweep, sweepAngle, sweepStrength, .42);
      gl.uniform2f(u.u_focus, x0 + lattice.focus[0] * geo.pw, y0 + lattice.focus[1] * geo.ph);
      gl.uniform1i(u.u_photo, 0);
      lattice.layers.forEach((layer, index) => {
        if (!layer.count) return;
        const buffers = this.layerBuffers[index];
        const layerRadius = radius * layer.scale;
        gl.uniform1f(u.u_radius, layerRadius);
        gl.uniform1f(u.u_dot, Math.sqrt(4 * Math.PI * layerRadius * layerRadius / layer.dots) * .8);
        gl.bindBuffer(gl.ARRAY_BUFFER, buffers.dot);
        gl.enableVertexAttribArray(a.a_dot);
        gl.vertexAttribPointer(a.a_dot, 4, gl.FLOAT, false, 16, 0);
        inst.vertexAttribDivisorANGLE(a.a_dot, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, buffers.orb);
        gl.enableVertexAttribArray(a.i_orb);
        gl.vertexAttribPointer(a.i_orb, 4, gl.FLOAT, false, 32, 0);
        inst.vertexAttribDivisorANGLE(a.i_orb, 1);
        gl.enableVertexAttribArray(a.i_fly);
        gl.vertexAttribPointer(a.i_fly, 4, gl.FLOAT, false, 32, 16);
        inst.vertexAttribDivisorANGLE(a.i_fly, 1);
        gl.bindBuffer(gl.ARRAY_BUFFER, buffers.color);
        gl.enableVertexAttribArray(a.i_col);
        gl.vertexAttribPointer(a.i_col, 4, gl.UNSIGNED_BYTE, true, 4, 0);
        inst.vertexAttribDivisorANGLE(a.i_col, 1);
        inst.drawArraysInstancedANGLE(gl.POINTS, 0, layer.dots, layer.count);
      });
    }
  }

  window.PortraitParticles = PortraitParticles;
  window.PortraitOrbs = PortraitOrbs;
})();
