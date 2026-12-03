# ASCII 3D: a spinning 3D shape drawn with code characters
A knot, donut, sphere or cube rendered in real 3D out of characters like `.:-=+*#%@`, on a canvas. It turns toward the mouse, spins when dragged, and uses the page's colours. Great for hero sections of tech, coding and AI sites.

## When to use
When the user wants a 3D effect, a "code effect", ASCII art, something like donut.c, or a hero visual for a developer/tech/AI site.

## How to use it
1. Put this HTML where the 3D shape should appear (for example the right column of the hero). Set `data-shape` to `knot`, `donut`, `sphere` or `cube`:

```html
<div class="ascii3d" data-shape="knot" aria-hidden="true"><canvas></canvas></div>
```

2. Add this CSS to styles.css:

```css
/* ASCII 3D shape */
.ascii3d { position: relative; width: 100%; height: min(520px, 60vh); cursor: grab; touch-action: pan-y; }
.ascii3d:active { cursor: grabbing; }
.ascii3d canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
@media (max-width: 860px) { .ascii3d { height: 340px; } }
```

3. Add this JavaScript to script.js (it finds every `.ascii3d` on the page by itself):

```js
// ASCII 3D: real 3D shapes drawn with characters (works for every .ascii3d on the page)
(() => {
  const RAMP = '.,:-=+*o#%@';
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

  // each shape: a list of [x, y, z, normalX, normalY, normalZ] points on its surface
  const SHAPES = {
    knot() {
      const pts = [];
      const curve = (t) => [(2 + 0.85 * Math.cos(3 * t)) * Math.cos(2 * t), (2 + 0.85 * Math.cos(3 * t)) * Math.sin(2 * t), 0.85 * Math.sin(3 * t)];
      for (let i = 0; i < 600; i++) {
        const t = (i / 600) * Math.PI * 2;
        const c = curve(t), d = curve(t + 1e-3);
        const T = norm([d[0] - c[0], d[1] - c[1], d[2] - c[2]]);
        const N = norm(cross(T, c)), B = cross(T, N);
        for (let j = 0; j < 32; j++) {
          const u = (j / 32) * Math.PI * 2;
          const n = [0, 1, 2].map((k) => Math.cos(u) * N[k] + Math.sin(u) * B[k]);
          pts.push([c[0] + 0.45 * n[0], c[1] + 0.45 * n[1], c[2] + 0.45 * n[2], n[0], n[1], n[2]]);
        }
      }
      return pts;
    },
    donut() {
      const pts = [];
      for (let i = 0; i < 300; i++) {
        const u = (i / 300) * Math.PI * 2;
        for (let j = 0; j < 60; j++) {
          const v = (j / 60) * Math.PI * 2, r = 2.1 + 0.95 * Math.cos(v);
          pts.push([r * Math.cos(u), r * Math.sin(u), 0.95 * Math.sin(v), Math.cos(v) * Math.cos(u), Math.cos(v) * Math.sin(u), Math.sin(v)]);
        }
      }
      return pts;
    },
    sphere() {
      const pts = [];
      for (let i = 0; i < 220; i++) {
        const u = (i / 220) * Math.PI * 2;
        for (let j = 0; j < 110; j++) {
          const v = ((j + 0.5) / 110 - 0.5) * Math.PI;
          const n = [Math.cos(v) * Math.cos(u), Math.cos(v) * Math.sin(u), Math.sin(v)];
          pts.push([2.6 * n[0], 2.6 * n[1], 2.6 * n[2], ...n]);
        }
      }
      return pts;
    },
    cube() {
      const pts = [], h = 1.9;
      for (let f = 0; f < 6; f++) {
        const ax = f >> 1, s = f & 1 ? -1 : 1, b = (ax + 1) % 3, c = (ax + 2) % 3;
        for (let i = 0; i < 70; i++) {
          for (let j = 0; j < 70; j++) {
            const p = [0, 0, 0], n = [0, 0, 0];
            p[ax] = s * h; p[b] = (i / 69 * 2 - 1) * h; p[c] = (j / 69 * 2 - 1) * h; n[ax] = s;
            pts.push([...p, ...n]);
          }
        }
      }
      return pts;
    },
  };

  function start(box) {
    const canvas = box.querySelector('canvas');
    const ctx = canvas.getContext('2d');
    const points = (SHAPES[box.dataset.shape] || SHAPES.knot)();
    let W = 0, H = 0, cw = 7, ch = 13, cols = 0, rows = 0, ink = '#ecebe8', accent = '#ff5a3c';
    let ax = 0.6, ay = 0.2, az = 0, tiltX = 0, tiltY = 0, spinX = 0, spinY = 0, drag = null, visible = true, last = 0;

    function readColors() {
      const css = getComputedStyle(box);
      ink = css.getPropertyValue('--text').trim() || '#ecebe8';
      accent = css.getPropertyValue('--accent').trim() || '#ff5a3c';
    }
    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = canvas.clientWidth; H = canvas.clientHeight;
      if (!W || !H) return;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const size = W < 500 ? 10 : 12;
      ctx.font = `500 ${size}px ui-monospace, Consolas, monospace`;
      ctx.textBaseline = 'top';
      cw = ctx.measureText('M').width || size * 0.6; ch = Math.round(size * 1.2);
      cols = Math.floor(W / cw); rows = Math.floor(H / ch);
      readColors();
      draw();
    }
    function draw() {
      if (!cols || !rows) return;
      const zbuf = new Float32Array(cols * rows), lum = new Float32Array(cols * rows);
      const scale = Math.min(W, H) * 1.3, cx = W / 2, cy = H / 2;
      const ca = Math.cos(ax), sa = Math.sin(ax), cb = Math.cos(ay), sb = Math.sin(ay), cc = Math.cos(az), sc = Math.sin(az);
      for (const [x0, y0, z, nx0, ny0, nz] of points) {
        const x = x0 * cc - y0 * sc, y = x0 * sc + y0 * cc, nx = nx0 * cc - ny0 * sc, ny = nx0 * sc + ny0 * cc;
        const y1 = y * ca - z * sa, z1 = y * sa + z * ca, ny1 = ny * ca - nz * sa, nz1 = ny * sa + nz * ca;
        const x2 = x * cb + z1 * sb, z2 = -x * sb + z1 * cb, nx2 = nx * cb + nz1 * sb, nz2 = -nx * sb + nz1 * cb;
        const ooz = 1 / (z2 + 9);
        const col = Math.floor((cx + scale * x2 * ooz) / cw), row = Math.floor((cy - scale * y1 * ooz) / ch);
        if (col < 0 || col >= cols || row < 0 || row >= rows) continue;
        const i = row * cols + col;
        if (ooz > zbuf[i]) { zbuf[i] = ooz; lum[i] = nx2 * -0.45 + ny1 * 0.62 + nz2 * -0.64; }
      }
      ctx.clearRect(0, 0, W, H);
      for (let i = 0; i < zbuf.length; i++) {
        if (!zbuf[i]) continue;
        const v = Math.max(0, Math.min(0.999, (lum[i] + 0.35) / 1.35));
        ctx.fillStyle = v > 0.9 ? accent : ink;
        ctx.globalAlpha = v > 0.9 ? 1 : 0.2 + v * 0.75;
        ctx.fillText(RAMP[Math.floor(v * RAMP.length)], (i % cols) * cw, Math.floor(i / cols) * ch);
      }
      ctx.globalAlpha = 1;
    }
    function frame(t) {
      if (!visible) { last = 0; return; }
      const dt = last ? Math.min(0.05, (t - last) / 1000) : 0;
      last = t;
      az += dt * 0.4;
      if (!drag) { spinX *= 0.94; spinY *= 0.94; }
      ax = 0.6 + Math.sin(t / 3200) * 0.35 + tiltY + spinX;
      ay = Math.sin(t / 4300) * 0.3 + tiltX + spinY;
      draw();
      requestAnimationFrame(frame);
    }

    window.addEventListener('pointermove', (e) => {
      tiltX = (e.clientX / window.innerWidth - 0.5) * 0.6;
      tiltY = (e.clientY / window.innerHeight - 0.5) * 0.4;
      if (drag) {
        spinY += (e.clientX - drag.x) * 0.01; spinX += (e.clientY - drag.y) * 0.01;
        drag = { x: e.clientX, y: e.clientY };
        if (reduceMotion) { ax = 0.6 + spinX; ay = spinY; draw(); }
      }
    }, { passive: true });
    box.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; });
    window.addEventListener('pointerup', () => { drag = null; });
    new ResizeObserver(resize).observe(canvas);
    if (!reduceMotion) {
      new IntersectionObserver((entries) => {
        visible = entries[0].isIntersecting;
        if (visible) requestAnimationFrame(frame);
      }).observe(box);
    }
    document.fonts?.ready.then(resize);
  }

  document.querySelectorAll('.ascii3d').forEach(start);
})();
```

## Customize
- Shape: `data-shape="knot"`, `"donut"`, `"sphere"` or `"cube"`.
- Size: change the `height` of `.ascii3d` in the CSS. It fills the width of its parent.
- Colours: it uses the CSS variables `--text` (characters) and `--accent` (brightest highlights).
- Characters: change `RAMP` in the JavaScript, from dim to bright, for example `'01'` for binary.
