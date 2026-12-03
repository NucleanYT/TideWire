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
