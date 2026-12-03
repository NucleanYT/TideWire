# Tilt cards: cards that tilt in 3D under the mouse, and fade in on scroll
Cards lean toward the mouse in 3D with a soft light reflection, and anything with the class `reveal` slides in when it scrolls into view. Makes any feature grid, pricing table or project list feel alive.

## When to use
For feature cards, pricing plans, project galleries or team cards, whenever the user wants the page to feel "3D", "interactive" or "premium".

## How to use it
1. Use this HTML for the cards (add as many as you like). Add the class `reveal` to anything that should fade in on scroll:

```html
<div class="tilt-grid">
  <article class="tilt-card reveal">
    <span class="tilt-icon" aria-hidden="true">◆</span>
    <h3>Fast</h3>
    <p>Loads instantly and stays smooth, even on older phones.</p>
  </article>
  <article class="tilt-card reveal" style="--delay: 120ms">
    <span class="tilt-icon" aria-hidden="true">●</span>
    <h3>Private</h3>
    <p>Your data stays on your device. Nothing is tracked.</p>
  </article>
  <article class="tilt-card reveal" style="--delay: 240ms">
    <span class="tilt-icon" aria-hidden="true">▲</span>
    <h3>Free</h3>
    <p>No account, no subscription, no ads.</p>
  </article>
</div>
```

2. Add this CSS to styles.css:

```css
/* tilt cards + scroll reveal */
.tilt-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 18px; perspective: 1000px; }
.tilt-card {
  --rx: 0deg; --ry: 0deg; --gx: 50%; --gy: 50%;
  position: relative; overflow: hidden; padding: 26px; border-radius: 20px;
  background: var(--surface, #141418); border: 1px solid var(--line, rgba(255, 255, 255, 0.12));
  transform: rotateX(var(--rx)) rotateY(var(--ry)); transform-style: preserve-3d;
  transition: transform 0.25s ease-out, border-color 0.25s;
}
.tilt-card:hover { border-color: var(--accent, #ff5a3c); }
.tilt-card::after {
  content: ''; position: absolute; inset: 0; pointer-events: none; opacity: 0; transition: opacity 0.3s;
  background: radial-gradient(circle at var(--gx) var(--gy), rgba(255, 255, 255, 0.14), transparent 55%);
}
.tilt-card:hover::after { opacity: 1; }
.tilt-card h3 { margin: 14px 0 6px; font-size: 20px; transform: translateZ(30px); }
.tilt-card p { margin: 0; color: var(--mute, #9d9da5); transform: translateZ(20px); }
.tilt-icon { display: grid; place-items: center; width: 44px; height: 44px; border-radius: 14px; background: var(--accent, #ff5a3c); color: var(--on-accent, #111); transform: translateZ(40px); }

.reveal { opacity: 0; transform: translateY(24px); transition: opacity 0.7s ease, transform 0.7s ease; transition-delay: var(--delay, 0ms); }
.reveal.reveal-in { opacity: 1; transform: none; }
.tilt-card.reveal.reveal-in { transform: rotateX(var(--rx)) rotateY(var(--ry)); }

@media (prefers-reduced-motion: reduce) {
  .reveal { opacity: 1; transform: none; transition: none; }
  .tilt-card { transform: none; transition: none; }
}
```

3. Add this JavaScript to script.js:

```js
// tilt cards (3D lean toward the mouse) + reveal-on-scroll
(() => {
  const MAX_TILT = 10;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (!reduceMotion && matchMedia('(hover: hover)').matches) {
    document.querySelectorAll('.tilt-card').forEach((card) => {
      card.addEventListener('pointermove', (e) => {
        const r = card.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
        card.style.setProperty('--ry', `${(x - 0.5) * MAX_TILT * 2}deg`);
        card.style.setProperty('--rx', `${(0.5 - y) * MAX_TILT * 2}deg`);
        card.style.setProperty('--gx', `${x * 100}%`);
        card.style.setProperty('--gy', `${y * 100}%`);
      });
      card.addEventListener('pointerleave', () => {
        card.style.setProperty('--rx', '0deg');
        card.style.setProperty('--ry', '0deg');
      });
    });
  }

  const reveals = document.querySelectorAll('.reveal');
  if (reduceMotion || !('IntersectionObserver' in window)) {
    reveals.forEach((el) => el.classList.add('reveal-in'));
    return;
  }
  const io = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('reveal-in');
        io.unobserve(entry.target);
      }
    });
  }, { threshold: 0.15 });
  reveals.forEach((el) => io.observe(el));
})();
```

## Customize
- Tilt strength: change `MAX_TILT` (degrees) in the JavaScript.
- Turn off the reflection: delete the `.tilt-card::after` rule.
- Delay a reveal: add `style="--delay: 150ms"` to an element with `reveal`.
