# three.js hero: a real WebGL 3D scene
A glowing 3D crystal (icosahedron) with a wireframe shell and a field of floating particles, lit in 3D, that follows the mouse. Uses the three.js library from a CDN. Falls back to a soft gradient if three.js can't load (offline).

## When to use
When the user wants "real 3D", WebGL, three.js, a glowing 3D object, particles or a premium-looking hero.

## How to use it
1. Put this HTML where the scene should appear:

{{html}}

2. Load three.js BEFORE your own script, at the end of `<body>`:

```html
<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>
<script src="script.js"></script>
```

3. Add this CSS to styles.css:

{{css}}

4. Add this JavaScript to script.js:

{{js}}

## Customize
- Colour: uses `--accent` for the crystal and particles.
- Shape: replace `new THREE.IcosahedronGeometry(1.4, 1)` with `new THREE.TorusKnotGeometry(1, 0.32, 160, 20)`, `new THREE.TorusGeometry(1.2, 0.45, 32, 100)` or `new THREE.OctahedronGeometry(1.5, 0)`.
- Particles: change `PARTICLES` (300–2000).
- Needs internet the first time to load three.js from the CDN.
