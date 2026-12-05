# Site starter: a clean, modern base for any website
Colour variables, fonts, layout, buttons, sections, cards and a footer. Start every new website from this so it looks good and the other skills fit in.

## When to use
At the start of any new website or landing page, before adding anything else. All the other skills (split-top-bar, ascii-3d, voxel-wave, tilt-cards…) use the same colour variables, so they match automatically.

## How to use it
1. Put this in the `<head>` of index.html (fonts + your stylesheet):

```html
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&family=Geist+Mono:wght@400;500&display=swap" rel="stylesheet">
<link rel="stylesheet" href="styles.css">
```

2. Start styles.css with ALL of this CSS:

```css
:root {
  --bg: #0b0b0d;
  --surface: #141418;
  --text: #ecebe8;
  --mute: #9d9da5;
  --line: rgba(236, 235, 232, 0.12);
  --glass: rgba(24, 24, 28, 0.6);
  --accent: #ff5a3c;
  --on-accent: #111111;
  --radius: 18px;
  --font: 'Geist', system-ui, sans-serif;
  --mono: 'Geist Mono', ui-monospace, Consolas, monospace;
}
* { box-sizing: border-box; min-width: 0; }
html { scroll-behavior: smooth; scroll-padding-top: 84px; }
body { margin: 0; font: 16px/1.6 var(--font); color: var(--text); background: var(--bg); overflow-x: clip; }
a { color: inherit; }
img { max-width: 100%; display: block; }
h1, h2, h3 { margin: 0; line-height: 1.1; letter-spacing: -0.02em; text-wrap: balance; }
p { margin: 0; }
code { font-family: var(--mono); font-size: 0.92em; }
:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; border-radius: 8px; }

.wrap { width: min(1180px, 100% - 32px); margin: 0 auto; }
.section { padding: clamp(56px, 8vw, 110px) 0; }
.section-title { font-size: clamp(30px, 4.4vw, 48px); }
.section-lede { color: var(--mute); font-size: 18px; max-width: 60ch; margin-top: 12px; }

.hero { min-height: min(860px, 100svh); display: grid; grid-template-columns: minmax(0, 1.05fr) minmax(0, 0.95fr); align-items: center; gap: 32px; padding: 110px 0 60px; }
.hero-title { font-size: clamp(40px, 6.4vw, 76px); letter-spacing: -0.04em; }
.hero-lede { color: var(--mute); font-size: clamp(16px, 1.6vw, 19px); max-width: 52ch; margin-top: 20px; }
.hero-actions { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 28px; }
.hero > :only-child { grid-column: 1 / -1; }
@media (max-width: 860px) { .hero { grid-template-columns: 1fr; min-height: 0; } }

.btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: 46px; padding: 0 22px;
  border-radius: 999px; border: 1px solid transparent; background: var(--accent); color: var(--on-accent);
  font: 600 15px var(--font); text-decoration: none; cursor: pointer; transition: transform 0.15s, box-shadow 0.2s, background 0.2s;
}
.btn:hover { transform: translateY(-2px); box-shadow: 0 10px 30px -10px var(--accent); }
.btn-ghost { background: transparent; color: var(--text); border-color: var(--line); }
.btn-ghost:hover { background: var(--line); box-shadow: none; }

.card-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 16px; margin-top: 32px; }
.card { background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius); padding: 24px; transition: transform 0.2s, border-color 0.2s; }
.card:hover { transform: translateY(-4px); border-color: var(--accent); }
.card-title { font-size: 19px; margin-bottom: 8px; }
.card-text { color: var(--mute); font-size: 15px; }

.footer { border-top: 1px solid var(--line); padding: 28px 0 44px; color: var(--mute); font-size: 14px; display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; }

@media (prefers-reduced-motion: reduce) {
  html { scroll-behavior: auto; }
  *, *::before, *::after { animation: none !important; transition: none !important; }
}
```

3. Build the page with these classes. Example body:

```html
<main class="wrap">
  <section class="hero" id="top">
    <div>
      <h1 class="hero-title">Build something people remember.</h1>
      <p class="hero-lede">A short, clear sentence about what this is and who it's for.</p>
      <div class="hero-actions">
        <a class="btn" href="#features">Get started</a>
        <a class="btn btn-ghost" href="#features">Learn more</a>
      </div>
    </div>
  </section>

  <section class="section" id="features">
    <h2 class="section-title">Features</h2>
    <p class="section-lede">One line that sums up why these matter.</p>
    <div class="card-grid">
      <article class="card"><h3 class="card-title">Fast</h3><p class="card-text">Say what makes it fast, in one or two sentences.</p></article>
      <article class="card"><h3 class="card-title">Private</h3><p class="card-text">Say how it protects people's data.</p></article>
      <article class="card"><h3 class="card-title">Free</h3><p class="card-text">Say what it costs and why.</p></article>
    </div>
  </section>

  <footer class="footer">
    <span>© Your name</span>
    <a href="#top">Back to top</a>
  </footer>
</main>
```

## Customize
- Colours: change only the variables at the top of :root (`--bg`, `--surface`, `--text`, `--mute`, `--accent`). For a light site use `--bg: #fafaf9; --surface: #ffffff; --text: #111113; --mute: #5b5b62; --line: rgba(0,0,0,.1);`.
- Use `.section` for every section and give it an `id` so the top bar can link to it.
- Use `.card-grid` + `.card` for any list of features, plans or projects.
- Replace every example text ("Build something people remember", "Say what…", "© Your name") with real content about the site.
- Only if the user wants a 3D effect: put that skill's HTML in a second `<div>` inside `.hero`, after the text `<div>`. Without one, the hero is a single column.
