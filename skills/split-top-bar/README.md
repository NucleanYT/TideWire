# Split top bar: brand, links and actions as three floating glass pills
A modern fixed navigation bar made of three separate frosted-glass pills, with a menu button on phones, a shadow when you scroll and the current section highlighted.

## When to use
Any website that needs a top bar or navigation, especially when the user asks for a "split top bar", "pill nav", "glass navbar" or a modern header.

## How to use it
1. Put this HTML right after `<body>`. Change the brand name, and make every link point at the `id` of a section that exists on the page:

```html
<header class="topbar">
  <a class="topbar-pill topbar-brand" href="#top"><span class="topbar-logo" aria-hidden="true">◆</span>Brand</a>
  <nav class="topbar-pill topbar-links" id="topbar-links" aria-label="Main">
    <a href="#features">Features</a>
    <a href="#pricing">Pricing</a>
    <a href="#faq">FAQ</a>
  </nav>
  <div class="topbar-pill topbar-actions">
    <a class="topbar-ghost" href="#faq">Help</a>
    <a class="topbar-cta" href="#pricing">Get started</a>
    <button class="topbar-menu" type="button" aria-label="Open menu" aria-expanded="false" aria-controls="topbar-links">☰</button>
  </div>
</header>
```

2. Add this CSS to styles.css (it uses the site-starter colour variables, with fallbacks):

```css
/* split top bar: three floating frosted-glass pills */
.topbar {
  position: fixed; inset: 14px 16px auto; z-index: 50;
  display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 10px;
  pointer-events: none;
}
.topbar-pill {
  pointer-events: auto; display: flex; align-items: center; gap: 2px; height: 52px; padding: 0 6px;
  border-radius: 999px; border: 1px solid var(--line, rgba(255, 255, 255, 0.12));
  background: var(--glass, rgba(24, 24, 28, 0.6));
  backdrop-filter: blur(16px) saturate(1.4); -webkit-backdrop-filter: blur(16px) saturate(1.4);
  box-shadow: 0 8px 24px -16px rgba(0, 0, 0, 0.4); transition: box-shadow 0.3s;
}
.topbar-scrolled .topbar-pill { box-shadow: 0 14px 34px -12px rgba(0, 0, 0, 0.55); }
.topbar-brand { justify-self: start; gap: 10px; padding: 0 18px 0 8px; font-weight: 700; font-size: 17px; text-decoration: none; color: var(--text, #ecebe8); }
.topbar-logo { display: grid; place-items: center; width: 36px; height: 36px; border-radius: 50%; background: var(--accent, #ff5a3c); color: var(--on-accent, #111); font-size: 15px; }
.topbar-links a {
  display: flex; align-items: center; height: 40px; padding: 0 14px; border-radius: 999px;
  color: var(--mute, #9d9da5); text-decoration: none; font-size: 15px; transition: color 0.2s, background 0.2s;
}
.topbar-links a:hover, .topbar-links a.topbar-active { color: var(--text, #ecebe8); background: var(--line, rgba(255, 255, 255, 0.1)); }
.topbar-actions { justify-self: end; gap: 4px; }
.topbar-ghost, .topbar-cta {
  display: inline-flex; align-items: center; height: 40px; padding: 0 16px; border-radius: 999px;
  text-decoration: none; font-weight: 600; font-size: 15px; white-space: nowrap;
}
.topbar-ghost { color: var(--text, #ecebe8); }
.topbar-ghost:hover { background: var(--line, rgba(255, 255, 255, 0.1)); }
.topbar-cta { background: var(--accent, #ff5a3c); color: var(--on-accent, #111); }
.topbar-cta:hover { filter: brightness(1.08); }
.topbar-menu { display: none; width: 40px; height: 40px; border: 0; border-radius: 50%; background: transparent; color: var(--text, #ecebe8); font-size: 18px; cursor: pointer; }

@media (max-width: 820px) {
  .topbar { grid-template-columns: 1fr auto; }
  .topbar-links { display: none; }
  .topbar-ghost { display: none; }
  .topbar-menu { display: block; }
  .topbar-links.topbar-open {
    display: flex; flex-direction: column; align-items: stretch; height: auto; padding: 8px;
    position: fixed; top: 76px; right: 16px; min-width: 220px; border-radius: 22px;
  }
  .topbar-links.topbar-open a { height: 46px; padding: 0 16px; }
}
```

3. Add this JavaScript to script.js:

```js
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
```

## Customize
- More or fewer links: add or remove `<a>` tags in `.topbar-links`. Each `href="#name"` needs a section with `id="name"`.
- The page content needs space at the top so the bar doesn't cover it: the first section should have `padding-top` of at least 100px (site-starter's `.hero` already does).
- To change when it switches to the phone menu, change `820px` in the CSS.
