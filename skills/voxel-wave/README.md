# Voxel wave: an animated 3D wave of blocks
A grid of 3D blocks (like Minecraft or voxel art) that rise and fall in a wave, drawn on a canvas in isometric 3D. The wave follows the mouse. Great for game, Roblox, creative and tech sites.

## When to use
When the user wants a 3D background or hero visual, a "voxel" or "blocks" effect, a wave animation, or something game-like.

## How to use it
1. Put this HTML where the wave should appear (hero column, or as a full-width section):

```html
<div class="voxel-wave" data-size="14" aria-hidden="true"><canvas></canvas></div>
```

2. Add this CSS to styles.css:

```css
/* voxel wave */
.voxel-wave { position: relative; width: 100%; height: min(500px, 60vh); }
.voxel-wave canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
@media (max-width: 860px) { .voxel-wave { height: 320px; } }
```

3. Add this JavaScript to script.js:

```js
// voxel wave: isometric 3D blocks rising and falling in a wave (works for every .voxel-wave on the page)
(() => {
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  function toRgb(color) {
    const probe = document.createElement('span');
    probe.style.color = color;
    document.body.append(probe);
    const m = getComputedStyle(probe).color.match(/\d+(\.\d+)?/g) || [255, 90, 60];
    probe.remove();
    return m.slice(0, 3).map(Number);
  }
  const shade = ([r, g, b], f) => `rgb(${Math.round(r * f)}, ${Math.round(g * f)}, ${Math.round(b * f)})`;

  function start(box) {
    const canvas = box.querySelector('canvas');
    const ctx = canvas.getContext('2d');
    const N = Math.max(8, Math.min(24, Number(box.dataset.size) || 14));
    let W = 0, H = 0, rgb = [255, 90, 60], focusX = N / 2, focusY = N / 2, targetX = N / 2, targetY = N / 2, visible = true;

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = canvas.clientWidth; H = canvas.clientHeight;
      if (!W || !H) return;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      rgb = toRgb(getComputedStyle(box).getPropertyValue('--accent').trim() || '#ff5a3c');
      draw(0);
    }

    function draw(t) {
      if (!W) return;
      const tile = Math.min(W / (N * 1.1), (H * 1.6) / (N * 1.1));
      const tw = tile, th = tile / 2, maxH = tile * 2.2;
      const ox = W / 2, oy = (H - N * th - maxH * 0.3) / 2 + maxH * 0.55;
      focusX += (targetX - focusX) * 0.05; focusY += (targetY - focusY) * 0.05;
      ctx.clearRect(0, 0, W, H);
      // back to front so nearer blocks cover farther ones
      for (let s = 0; s < N * 2 - 1; s++) {
        for (let i = Math.max(0, s - N + 1); i <= Math.min(s, N - 1); i++) {
          const j = s - i;
          const d = Math.hypot(i - focusX, j - focusY);
          const wave = (Math.sin(d * 0.75 - t * 2.2) + 1) / 2;
          const h = tile * 0.35 + wave * maxH;
          const x = ox + (i - j) * tw / 2, y = oy + (i + j) * th / 2;
          const light = 0.55 + wave * 0.45;
          // top
          ctx.beginPath();
          ctx.moveTo(x, y - h); ctx.lineTo(x + tw / 2, y + th / 2 - h); ctx.lineTo(x, y + th - h); ctx.lineTo(x - tw / 2, y + th / 2 - h);
          ctx.closePath(); ctx.fillStyle = shade(rgb, light); ctx.fill();
          // left side
          ctx.beginPath();
          ctx.moveTo(x - tw / 2, y + th / 2 - h); ctx.lineTo(x, y + th - h); ctx.lineTo(x, y + th); ctx.lineTo(x - tw / 2, y + th / 2);
          ctx.closePath(); ctx.fillStyle = shade(rgb, light * 0.55); ctx.fill();
          // right side
          ctx.beginPath();
          ctx.moveTo(x, y + th - h); ctx.lineTo(x + tw / 2, y + th / 2 - h); ctx.lineTo(x + tw / 2, y + th / 2); ctx.lineTo(x, y + th);
          ctx.closePath(); ctx.fillStyle = shade(rgb, light * 0.35); ctx.fill();
        }
      }
    }

    function frame(time) {
      if (!visible) return;
      draw(time / 1000);
      requestAnimationFrame(frame);
    }

    box.addEventListener('pointermove', (e) => {
      const r = box.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
      targetX = px * N; targetY = (1 - px) * N * 0.3 + py * N * 0.7;
    });
    box.addEventListener('pointerleave', () => { targetX = N / 2; targetY = N / 2; });
    new ResizeObserver(resize).observe(canvas);
    if (!reduceMotion) {
      new IntersectionObserver((entries) => {
        visible = entries[0].isIntersecting;
        if (visible) requestAnimationFrame(frame);
      }).observe(box);
    }
  }

  document.querySelectorAll('.voxel-wave').forEach(start);
})();
```

## Customize
- Grid size: `data-size="14"` on the element (8 to 24; bigger is slower).
- Colours: the block tops use `--accent`, the sides are darker shades of it.
- Height: change `height` of `.voxel-wave` in the CSS.
