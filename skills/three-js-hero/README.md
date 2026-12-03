# three.js hero: a real WebGL 3D scene
A glowing 3D crystal (icosahedron) with a wireframe shell and a field of floating particles, lit in 3D, that follows the mouse. Uses the three.js library from a CDN. Falls back to a soft gradient if three.js can't load (offline).

## When to use
When the user wants "real 3D", WebGL, three.js, a glowing 3D object, particles or a premium-looking hero.

## How to use it
1. Put this HTML where the scene should appear:

```html
<div class="three-hero" aria-hidden="true"><canvas></canvas></div>
```

2. Load three.js BEFORE your own script, at the end of `<body>`:

```html
<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>
<script src="script.js"></script>
```

3. Add this CSS to styles.css:

```css
/* three.js hero */
.three-hero { position: relative; width: 100%; height: min(520px, 60vh); }
.three-hero canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
/* shown when three.js can't load */
.three-hero.three-fallback {
  background: radial-gradient(circle at 50% 45%, var(--accent, #ff5a3c), transparent 55%);
  filter: blur(30px); opacity: 0.55;
}
@media (max-width: 860px) { .three-hero { height: 340px; } }
```

4. Add this JavaScript to script.js:

```js
// three.js hero: glowing crystal + particles that follow the mouse (needs three.js loaded first)
(() => {
  const PARTICLES = 900;
  const boxes = document.querySelectorAll('.three-hero');
  if (!boxes.length) return;
  if (!window.THREE) {
    boxes.forEach((b) => b.classList.add('three-fallback'));
    return;
  }
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  boxes.forEach((box) => {
    const canvas = box.querySelector('canvas');
    const accent = new THREE.Color(getComputedStyle(box).getPropertyValue('--accent').trim() || '#ff5a3c');
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
    camera.position.set(0, 0, 6);

    scene.add(new THREE.AmbientLight(0xffffff, 0.35));
    const key = new THREE.PointLight(0xffffff, 1.2, 50);
    key.position.set(4, 5, 6);
    scene.add(key);
    const glow = new THREE.PointLight(accent, 2, 20);
    glow.position.set(-3, -2, 3);
    scene.add(glow);

    const geometry = new THREE.IcosahedronGeometry(1.4, 1);
    const crystal = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: accent, roughness: 0.25, metalness: 0.4, flatShading: true }));
    const shell = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true, transparent: true, opacity: 0.12 }));
    shell.scale.setScalar(1.25);
    const group = new THREE.Group();
    group.add(crystal, shell);
    scene.add(group);

    const positions = new Float32Array(PARTICLES * 3);
    for (let i = 0; i < PARTICLES; i++) {
      const r = 2.4 + Math.random() * 3.5, th = Math.random() * Math.PI * 2, ph = Math.acos(2 * Math.random() - 1);
      positions.set([r * Math.sin(ph) * Math.cos(th), r * Math.sin(ph) * Math.sin(th), r * Math.cos(ph)], i * 3);
    }
    const dotsGeo = new THREE.BufferGeometry();
    dotsGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    const dots = new THREE.Points(dotsGeo, new THREE.PointsMaterial({ color: accent, size: 0.03, transparent: true, opacity: 0.8 }));
    scene.add(dots);

    let mx = 0, my = 0, visible = true;
    window.addEventListener('pointermove', (e) => {
      mx = (e.clientX / window.innerWidth - 0.5) * 2;
      my = (e.clientY / window.innerHeight - 0.5) * 2;
    }, { passive: true });

    function resize() {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
    }
    function frame(t) {
      if (!visible) return;
      const s = t / 1000;
      group.rotation.y = s * 0.35 + mx * 0.4;
      group.rotation.x = Math.sin(s * 0.5) * 0.25 + my * 0.3;
      dots.rotation.y = -s * 0.04;
      crystal.scale.setScalar(1 + Math.sin(s * 1.6) * 0.03);
      renderer.render(scene, camera);
      requestAnimationFrame(frame);
    }
    resize(); // draw the first frame straight away
    new ResizeObserver(resize).observe(canvas);
    if (!reduceMotion) {
      new IntersectionObserver((entries) => {
        visible = entries[0].isIntersecting;
        if (visible) requestAnimationFrame(frame);
      }).observe(box);
    }
  });
})();
```

## Customize
- Colour: uses `--accent` for the crystal and particles.
- Shape: replace `new THREE.IcosahedronGeometry(1.4, 1)` with `new THREE.TorusKnotGeometry(1, 0.32, 160, 20)`, `new THREE.TorusGeometry(1.2, 0.45, 32, 100)` or `new THREE.OctahedronGeometry(1.5, 0)`.
- Particles: change `PARTICLES` (300–2000).
- Needs internet the first time to load three.js from the CDN.
