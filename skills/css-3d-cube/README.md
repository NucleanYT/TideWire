# CSS 3D cube: a spinning cube made only with CSS
A lightweight 3D cube with glassy, gradient faces that spins slowly and can be dragged. No canvas or libraries. Each face can hold a word or icon.

## When to use
When the user wants a simple 3D object, a spinning cube or logo, or a 3D effect that's very light and works everywhere.

## How to use it
1. Put this HTML where the cube should appear. Change the six words to fit the site (or leave them empty):

```html
<div class="cube3d-scene" aria-hidden="true">
  <div class="cube3d">
    <span class="cube3d-face cube3d-front">Build</span>
    <span class="cube3d-face cube3d-back">Ship</span>
    <span class="cube3d-face cube3d-right">Code</span>
    <span class="cube3d-face cube3d-left">Play</span>
    <span class="cube3d-face cube3d-top">Learn</span>
    <span class="cube3d-face cube3d-bottom">Repeat</span>
  </div>
</div>
```

2. Add this CSS to styles.css:

```css
/* CSS 3D cube */
.cube3d-scene { --cube: 180px; height: calc(var(--cube) * 2); display: grid; place-items: center; perspective: 900px; cursor: grab; touch-action: pan-y; }
.cube3d { position: relative; width: var(--cube); height: var(--cube); transform-style: preserve-3d; animation: cube3d-spin 14s linear infinite; }
.cube3d.cube3d-dragging { animation: none; }
.cube3d-face {
  position: absolute; inset: 0; display: grid; place-items: center; border-radius: 22px;
  border: 1px solid var(--line, rgba(255, 255, 255, 0.14));
  background: linear-gradient(135deg, var(--accent, #ff5a3c), transparent 75%), var(--surface, #141418);
  color: var(--text, #ecebe8); font-weight: 700; font-size: calc(var(--cube) / 7); letter-spacing: -0.02em;
  backface-visibility: visible; opacity: 0.94;
}
.cube3d-front { transform: translateZ(calc(var(--cube) / 2)); }
.cube3d-back { transform: rotateY(180deg) translateZ(calc(var(--cube) / 2)); }
.cube3d-right { transform: rotateY(90deg) translateZ(calc(var(--cube) / 2)); }
.cube3d-left { transform: rotateY(-90deg) translateZ(calc(var(--cube) / 2)); }
.cube3d-top { transform: rotateX(90deg) translateZ(calc(var(--cube) / 2)); }
.cube3d-bottom { transform: rotateX(-90deg) translateZ(calc(var(--cube) / 2)); }
@keyframes cube3d-spin {
  from { transform: rotateX(-20deg) rotateY(0deg); }
  to { transform: rotateX(-20deg) rotateY(360deg); }
}
@media (prefers-reduced-motion: reduce) { .cube3d { animation: none; transform: rotateX(-20deg) rotateY(35deg); } }
```

3. Add this JavaScript to script.js (optional: lets people drag the cube):

```js
// CSS 3D cube: drag to turn it, it goes back to spinning when you let go
(() => {
  document.querySelectorAll('.cube3d-scene').forEach((scene) => {
    const cube = scene.querySelector('.cube3d');
    let drag = null, rx = -20, ry = 0;
    scene.addEventListener('pointerdown', (e) => {
      const m = getComputedStyle(cube).transform;
      drag = { x: e.clientX, y: e.clientY };
      cube.classList.add('cube3d-dragging');
      if (m && m !== 'none') cube.style.transform = `rotateX(${rx}deg) rotateY(${ry}deg)`;
    });
    window.addEventListener('pointermove', (e) => {
      if (!drag) return;
      ry += (e.clientX - drag.x) * 0.5;
      rx -= (e.clientY - drag.y) * 0.5;
      drag = { x: e.clientX, y: e.clientY };
      cube.style.transform = `rotateX(${rx}deg) rotateY(${ry}deg)`;
    });
    window.addEventListener('pointerup', () => {
      if (!drag) return;
      drag = null;
      setTimeout(() => {
        if (drag) return;
        cube.classList.remove('cube3d-dragging');
        cube.style.transform = '';
      }, 1500);
    });
  });
})();
```

## Customize
- Size: change `--cube` (default 180px).
- Speed: change `14s` in the `cube3d-spin` animation.
- Colours: faces use `--accent` and `--surface`.
