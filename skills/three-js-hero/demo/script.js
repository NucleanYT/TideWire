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
