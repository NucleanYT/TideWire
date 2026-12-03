// split top bar: phone menu, shadow on scroll, highlight the section in view
(() => {
  const bar = document.querySelector('.topbar');
  if (!bar) return;
  const links = bar.querySelector('.topbar-links');
  const menu = bar.querySelector('.topbar-menu');

  const setOpen = (open) => {
    links.classList.toggle('topbar-open', open);
    menu.setAttribute('aria-expanded', String(open));
  };
  menu.addEventListener('click', () => setOpen(!links.classList.contains('topbar-open')));
  links.addEventListener('click', (e) => { if (e.target.closest('a')) setOpen(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setOpen(false); });

  const onScroll = () => bar.classList.toggle('topbar-scrolled', window.scrollY > 10);
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  const sections = new Map();
  links.querySelectorAll('a[href^="#"]').forEach((a) => {
    const target = document.getElementById(a.getAttribute('href').slice(1));
    if (target) sections.set(target, a);
  });
  const spy = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      links.querySelectorAll('a').forEach((a) => a.classList.remove('topbar-active'));
      sections.get(entry.target)?.classList.add('topbar-active');
    }
  }, { rootMargin: '-45% 0px -50% 0px' });
  sections.forEach((_, section) => spy.observe(section));
})();
