// Website templates for the training data. Every site is complete and works when opened:
// index.html + styles.css + script.js, no build step. Variations come from the brief.

export const PALETTES = [
  { name: 'midnight', bg: '#0b0c10', surface: '#15171e', ink: '#eceef3', mute: '#9aa0ad', acc: '#ff5a3c', dark: true },
  { name: 'ocean', bg: '#071521', surface: '#0f2233', ink: '#e6f1f8', mute: '#8fa9bb', acc: '#2fb8ff', dark: true },
  { name: 'forest', bg: '#f6f7f2', surface: '#ffffff', ink: '#17241b', mute: '#5d6b61', acc: '#2f8f4e', dark: false },
  { name: 'sunset', bg: '#fff8f1', surface: '#ffffff', ink: '#2a1a12', mute: '#7a6255', acc: '#e8590c', dark: false },
  { name: 'grape', bg: '#100b1a', surface: '#1b1428', ink: '#f1ecfa', mute: '#a79cbc', acc: '#b07cff', dark: true },
  { name: 'mono', bg: '#ffffff', surface: '#f4f4f5', ink: '#111113', mute: '#6b6b72', acc: '#111113', dark: false },
  { name: 'lime', bg: '#0d0f0a', surface: '#171a12', ink: '#eef3e4', mute: '#9da68f', acc: '#a3e635', dark: true },
];

const FONTS = [
  { family: 'Inter', css: "'Inter', system-ui, sans-serif", url: 'Inter:wght@400;600;800' },
  { family: 'Space Grotesk', css: "'Space Grotesk', system-ui, sans-serif", url: 'Space+Grotesk:wght@400;600;700' },
  { family: 'Outfit', css: "'Outfit', system-ui, sans-serif", url: 'Outfit:wght@400;600;800' },
  { family: 'DM Sans', css: "'DM Sans', system-ui, sans-serif", url: 'DM+Sans:wght@400;600;800' },
];

const fontLink = (f) => `<link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=${f.url}&display=swap" rel="stylesheet">`;

const head = (title, f) => `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title}</title>
  ${fontLink(f)}
  <link rel="stylesheet" href="styles.css">
</head>`;

const baseCss = (p, f) => `:root {
  --bg: ${p.bg};
  --surface: ${p.surface};
  --ink: ${p.ink};
  --mute: ${p.mute};
  --acc: ${p.acc};
  --line: ${p.dark ? 'rgba(255,255,255,.1)' : 'rgba(0,0,0,.1)'};
  --radius: 16px;
}
* { box-sizing: border-box; }
body {
  margin: 0;
  font: 16px/1.6 ${f.css};
  background: var(--bg);
  color: var(--ink);
}
a { color: inherit; }
button { font: inherit; cursor: pointer; }
.wrap { width: min(1100px, 100% - 40px); margin: 0 auto; }
.btn {
  display: inline-block;
  padding: 12px 22px;
  border: 0;
  border-radius: 999px;
  background: var(--acc);
  color: ${p.acc === '#111113' || !p.dark ? '#fff' : '#111'};
  font-weight: 600;
  text-decoration: none;
  transition: transform .15s, filter .2s;
}
.btn:hover { transform: translateY(-2px); filter: brightness(1.08); }
.btn.ghost { background: transparent; color: var(--ink); border: 1px solid var(--line); }
:focus-visible { outline: 2px solid var(--acc); outline-offset: 3px; }`;

const splitTopbar = (brand, links, cta = '#contact') => `  <header class="top">
    <a class="pill brand" href="#">${brand}</a>
    <nav class="pill links">
${links.map((l) => `      <a href="#${l.toLowerCase().replace(/\s+/g, '-')}">${l}</a>`).join('\n')}
    </nav>
    <div class="pill actions"><a class="btn" href="${cta}">Get started</a></div>
    <button class="menu" aria-label="Open menu" aria-expanded="false">☰</button>
  </header>`;

const splitTopbarCss = (p) => `
/* split top bar: brand, links and actions as three floating glass pills */
.top {
  position: fixed; inset: 14px 20px auto; z-index: 10;
  display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 10px;
}
.pill {
  display: flex; align-items: center; gap: 4px; height: 50px; padding: 0 8px;
  border-radius: 999px; border: 1px solid var(--line);
  background: ${p.dark ? 'rgba(20,20,26,.55)' : 'rgba(255,255,255,.6)'};
  backdrop-filter: blur(16px) saturate(1.4); -webkit-backdrop-filter: blur(16px) saturate(1.4);
}
.brand { justify-self: start; padding: 0 18px; font-weight: 800; text-decoration: none; }
.links a { padding: 8px 14px; border-radius: 999px; text-decoration: none; color: var(--mute); }
.links a:hover { color: var(--ink); background: var(--line); }
.actions { justify-self: end; padding: 0 5px; }
.actions .btn { padding: 9px 18px; }
.menu { display: none; justify-self: end; width: 46px; height: 46px; border-radius: 50%; border: 1px solid var(--line); background: var(--surface); color: var(--ink); }
@media (max-width: 760px) {
  .top { grid-template-columns: 1fr auto; }
  .links, .actions { display: none; }
  .menu { display: block; }
  .top.open .links { display: flex; flex-direction: column; position: absolute; top: 60px; right: 0; height: auto; padding: 8px; border-radius: 20px; }
}`;

const menuJs = `// mobile menu
const top = document.querySelector('.top');
const menu = document.querySelector('.menu');
menu.addEventListener('click', () => {
  const open = top.classList.toggle('open');
  menu.setAttribute('aria-expanded', String(open));
});
document.querySelectorAll('.links a').forEach((a) => a.addEventListener('click', () => top.classList.remove('open')));`;

// ---------------------------------------------------------------- site types

function landing(b, p, f) {
  const html = `${head(b.name, f)}
<body>
${splitTopbar(b.name, ['Features', 'Contact'])}

  <main>
    <section class="hero wrap">
      <div class="copy">
        <h1>${b.headline}</h1>
        <p>${b.tagline}</p>
        <div class="cta"><a class="btn" href="#contact">${b.cta}</a> <a class="btn ghost" href="#features">See features</a></div>
      </div>
      <div class="scene" aria-hidden="true">
        <div class="cube">
          <span class="f1"></span><span class="f2"></span><span class="f3"></span>
          <span class="f4"></span><span class="f5"></span><span class="f6"></span>
        </div>
      </div>
    </section>

    <section id="features" class="wrap grid">
${b.features.map(([t, d]) => `      <article class="card"><h3>${t}</h3><p>${d}</p></article>`).join('\n')}
    </section>

    <section id="contact" class="wrap contact">
      <h2>Ready when you are</h2>
      <form id="signup">
        <input type="email" name="email" placeholder="you@example.com" required aria-label="Email">
        <button class="btn" type="submit">${b.cta}</button>
      </form>
      <p id="thanks" hidden>Thanks! We'll be in touch.</p>
    </section>
  </main>

  <footer class="wrap">© <span id="year"></span> ${b.name}</footer>
  <script src="script.js"></script>
</body>
</html>
`;
  const css = `${baseCss(p, f)}
${splitTopbarCss(p)}
.hero { min-height: 100vh; display: grid; grid-template-columns: 1.1fr .9fr; align-items: center; gap: 40px; padding-top: 90px; }
.copy { max-width: 560px; }
.hero h1 { font-size: clamp(40px, 6vw, 72px); line-height: 1.02; margin: 0 0 18px; letter-spacing: -.03em; }
.hero p { color: var(--mute); font-size: 19px; max-width: 46ch; }
.cta { display: flex; gap: 12px; flex-wrap: wrap; margin-top: 26px; }

/* 3D cube */
.scene { height: 340px; perspective: 900px; display: grid; place-items: center; }
.cube { width: 180px; height: 180px; position: relative; transform-style: preserve-3d; animation: spin 14s linear infinite; }
.cube span {
  position: absolute; inset: 0; border-radius: 22px; border: 1px solid var(--line);
  background: linear-gradient(135deg, var(--acc), transparent 70%), var(--surface); opacity: .92;
}
.f1 { transform: translateZ(90px); }
.f2 { transform: rotateY(180deg) translateZ(90px); }
.f3 { transform: rotateY(90deg) translateZ(90px); }
.f4 { transform: rotateY(-90deg) translateZ(90px); }
.f5 { transform: rotateX(90deg) translateZ(90px); }
.f6 { transform: rotateX(-90deg) translateZ(90px); }
@keyframes spin { to { transform: rotateX(360deg) rotateY(720deg); } }
@media (prefers-reduced-motion: reduce) { .cube { animation: none; transform: rotateX(-20deg) rotateY(35deg); } }

.grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 18px; padding: 40px 0 80px; }
.card { background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius); padding: 24px; transition: transform .2s; }
.card:hover { transform: translateY(-4px); }
.card h3 { margin: 0 0 8px; }
.card p { margin: 0; color: var(--mute); }

.contact { text-align: center; padding: 60px 0 100px; }
.contact h2 { font-size: clamp(28px, 4vw, 44px); margin: 0 0 20px; }
form { display: flex; gap: 10px; justify-content: center; flex-wrap: wrap; }
input { padding: 12px 18px; min-width: 260px; border-radius: 999px; border: 1px solid var(--line); background: var(--surface); color: var(--ink); font: inherit; }
footer { padding: 30px 0; color: var(--mute); border-top: 1px solid var(--line); }
@media (max-width: 760px) { .hero { grid-template-columns: 1fr; text-align: center; } .hero p { margin-inline: auto; } .cta { justify-content: center; } .scene { height: 260px; } }
`;
  const js = `${menuJs}

// signup form
const form = document.getElementById('signup');
form.addEventListener('submit', (e) => {
  e.preventDefault();
  form.hidden = true;
  document.getElementById('thanks').hidden = false;
});

document.getElementById('year').textContent = new Date().getFullYear();
`;
  return { html, css, js, what: 'a landing page with a split top bar, a spinning 3D cube in the hero, a features grid and a signup form' };
}

function portfolio(b, p, f) {
  const html = `${head(b.name + ' — Portfolio', f)}
<body>
${splitTopbar(b.name, ['Work', 'About', 'Contact'])}

  <main class="wrap">
    <section class="intro">
      <p class="hi">Hi, I'm ${b.person}.</p>
      <h1>${b.headline}</h1>
    </section>

    <section id="work" class="projects">
${b.projects.map(([t, d], i) => `      <article class="project" style="--h:${i * 47 + 10}">
        <div class="thumb"></div>
        <h3>${t}</h3>
        <p>${d}</p>
      </article>`).join('\n')}
    </section>

    <section id="about" class="about">
      <h2>About</h2>
      <p>${b.about}</p>
    </section>

    <section id="contact" class="contact">
      <h2>Say hello</h2>
      <form id="contact-form" novalidate>
        <input name="name" placeholder="Your name" aria-label="Your name">
        <input name="email" type="email" placeholder="Email" aria-label="Email">
        <textarea name="message" rows="4" placeholder="Message" aria-label="Message"></textarea>
        <p class="error" id="error" role="alert"></p>
        <button class="btn" type="submit">Send</button>
      </form>
    </section>
  </main>
  <script src="script.js"></script>
</body>
</html>
`;
  const css = `${baseCss(p, f)}
${splitTopbarCss(p)}
.intro { padding: 150px 0 50px; }
.hi { color: var(--acc); font-weight: 600; margin: 0; }
.intro h1 { font-size: clamp(36px, 6vw, 68px); line-height: 1.05; margin: 8px 0 0; max-width: 16ch; letter-spacing: -.03em; }
.projects { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 22px; padding: 30px 0 70px; }
.project h3 { margin: 14px 0 4px; }
.project p { margin: 0; color: var(--mute); }
.thumb {
  aspect-ratio: 4 / 3; border-radius: var(--radius); border: 1px solid var(--line);
  background: linear-gradient(135deg, hsl(var(--h) 80% 60%), hsl(calc(var(--h) + 60) 80% 40%));
  transition: transform .3s;
}
.project:hover .thumb { transform: scale(1.03) rotate(-1deg); }
.about, .contact { padding: 40px 0; max-width: 640px; }
.about p { color: var(--mute); font-size: 18px; }
form { display: grid; gap: 12px; }
input, textarea { padding: 12px 16px; border-radius: 12px; border: 1px solid var(--line); background: var(--surface); color: var(--ink); font: inherit; }
.error { color: #ff6b6b; min-height: 1.4em; margin: 0; }
.contact { padding-bottom: 100px; }
`;
  const js = `${menuJs}

// contact form with simple validation
const form = document.getElementById('contact-form');
const error = document.getElementById('error');
form.addEventListener('submit', (e) => {
  e.preventDefault();
  const data = new FormData(form);
  const name = data.get('name').trim();
  const email = data.get('email').trim();
  const message = data.get('message').trim();
  if (!name || !message) return (error.textContent = 'Please fill in your name and a message.');
  if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)) return (error.textContent = 'That email doesn\\'t look right.');
  error.textContent = '';
  form.innerHTML = '<p>Thanks, ' + name.replace(/[<>&]/g, '') + '! I\\'ll get back to you soon.</p>';
});
`;
  return { html, css, js, what: 'a portfolio with a split top bar, a project grid with hover effects, an about section and a contact form with validation' };
}

function menuSite(b, p, f) {
  const items = b.items.map(([cat, name, price, desc]) => `      <article class="item" data-cat="${cat}">
        <div><h3>${name}</h3><p>${desc}</p></div>
        <span class="price">${price}</span>
      </article>`).join('\n');
  const cats = [...new Set(b.items.map((i) => i[0]))];
  const html = `${head(b.name + ' — Menu', f)}
<body>
  <header class="hero">
    <div class="wrap">
      <h1>${b.name}</h1>
      <p>${b.tagline}</p>
    </div>
  </header>

  <main class="wrap">
    <div class="filters" role="group" aria-label="Filter the menu">
      <button class="chip active" data-filter="all">All</button>
${cats.map((c) => `      <button class="chip" data-filter="${c}">${c[0].toUpperCase() + c.slice(1)}</button>`).join('\n')}
    </div>
    <section class="menu-list">
${items}
    </section>
  </main>

  <footer class="wrap">${b.address} · Open ${b.hours}</footer>
  <script src="script.js"></script>
</body>
</html>
`;
  const css = `${baseCss(p, f)}
.hero { padding: 90px 0 60px; background: linear-gradient(160deg, var(--acc), transparent 70%), var(--surface); }
.hero h1 { font-size: clamp(40px, 7vw, 76px); margin: 0; letter-spacing: -.02em; }
.hero p { color: var(--mute); margin: 6px 0 0; font-size: 19px; }
.filters { display: flex; gap: 8px; flex-wrap: wrap; margin: 30px 0 20px; }
.chip { padding: 9px 16px; border-radius: 999px; border: 1px solid var(--line); background: var(--surface); color: var(--ink); }
.chip.active { background: var(--acc); border-color: var(--acc); color: ${p.dark ? '#111' : '#fff'}; }
.menu-list { display: grid; gap: 12px; padding-bottom: 60px; }
.item { display: flex; justify-content: space-between; gap: 20px; padding: 18px 20px; border-radius: var(--radius); background: var(--surface); border: 1px solid var(--line); }
.item h3 { margin: 0; font-size: 18px; }
.item p { margin: 4px 0 0; color: var(--mute); }
.price { font-weight: 700; white-space: nowrap; }
.item.hidden { display: none; }
footer { padding: 30px 0 50px; color: var(--mute); }
`;
  const js = `// filter the menu by category
const chips = document.querySelectorAll('.chip');
const items = document.querySelectorAll('.item');

chips.forEach((chip) => {
  chip.addEventListener('click', () => {
    chips.forEach((c) => c.classList.toggle('active', c === chip));
    const filter = chip.dataset.filter;
    items.forEach((item) => item.classList.toggle('hidden', filter !== 'all' && item.dataset.cat !== filter));
  });
});
`;
  return { html, css, js, what: 'a menu site with category filter buttons, prices and opening hours' };
}

function todo(b, p, f) {
  const html = `${head(b.name, f)}
<body>
  <main class="app">
    <h1>${b.name}</h1>
    <form id="add">
      <input id="text" placeholder="${b.placeholder}" aria-label="New task" autocomplete="off" required>
      <button class="btn" type="submit">Add</button>
    </form>
    <div class="bar">
      <span id="count">0 left</span>
      <button id="clear" class="link">Clear done</button>
    </div>
    <ul id="list"></ul>
  </main>
  <script src="script.js"></script>
</body>
</html>
`;
  const css = `${baseCss(p, f)}
body { min-height: 100vh; display: grid; place-items: start center; padding: 70px 16px; }
.app { width: min(520px, 100%); background: var(--surface); border: 1px solid var(--line); border-radius: 22px; padding: 28px; }
h1 { margin: 0 0 18px; }
form { display: flex; gap: 8px; }
input { flex: 1; padding: 12px 16px; border-radius: 999px; border: 1px solid var(--line); background: var(--bg); color: var(--ink); font: inherit; }
.bar { display: flex; justify-content: space-between; color: var(--mute); margin: 16px 4px 8px; font-size: 14px; }
.link { background: none; border: 0; color: var(--mute); text-decoration: underline; }
ul { list-style: none; margin: 0; padding: 0; }
li { display: flex; align-items: center; gap: 12px; padding: 12px 6px; border-bottom: 1px solid var(--line); }
li span { flex: 1; overflow-wrap: anywhere; }
li.done span { text-decoration: line-through; color: var(--mute); }
li button { background: none; border: 0; color: var(--mute); font-size: 18px; }
li button:hover { color: #ff6b6b; }
input[type="checkbox"] { width: 20px; height: 20px; accent-color: var(--acc); flex: none; }
`;
  const js = `// tasks are saved in localStorage so they survive a refresh
const KEY = '${b.key}';
let tasks = JSON.parse(localStorage.getItem(KEY) || '[]');

const list = document.getElementById('list');
const count = document.getElementById('count');
const input = document.getElementById('text');

function save() {
  localStorage.setItem(KEY, JSON.stringify(tasks));
}

function render() {
  list.innerHTML = '';
  for (const task of tasks) {
    const li = document.createElement('li');
    li.classList.toggle('done', task.done);
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.checked = task.done;
    box.addEventListener('change', () => { task.done = box.checked; save(); render(); });
    const text = document.createElement('span');
    text.textContent = task.text;
    const del = document.createElement('button');
    del.textContent = '×';
    del.setAttribute('aria-label', 'Delete ' + task.text);
    del.addEventListener('click', () => { tasks = tasks.filter((t) => t !== task); save(); render(); });
    li.append(box, text, del);
    list.append(li);
  }
  const left = tasks.filter((t) => !t.done).length;
  count.textContent = left + ' left';
}

document.getElementById('add').addEventListener('submit', (e) => {
  e.preventDefault();
  const text = input.value.trim();
  if (!text) return;
  tasks.push({ text, done: false });
  input.value = '';
  save();
  render();
});

document.getElementById('clear').addEventListener('click', () => {
  tasks = tasks.filter((t) => !t.done);
  save();
  render();
});

render();
`;
  return { html, css, js, what: 'a to-do app where you can add, tick off and delete tasks, saved in the browser so they survive a refresh' };
}

function calculator(b, p, f) {
  const keys = ['C', '(', ')', '/', '7', '8', '9', '*', '4', '5', '6', '-', '1', '2', '3', '+', '0', '.', '⌫', '='];
  const html = `${head(b.name, f)}
<body>
  <main class="calc">
    <output id="screen" aria-live="polite">0</output>
    <div class="keys">
${keys.map((k) => `      <button data-key="${k}"${'/*-+='.includes(k) ? ' class="op"' : ''}>${k === '*' ? '×' : k === '/' ? '÷' : k}</button>`).join('\n')}
    </div>
  </main>
  <script src="script.js"></script>
</body>
</html>
`;
  const css = `${baseCss(p, f)}
body { min-height: 100vh; display: grid; place-items: center; padding: 16px; }
.calc { width: min(340px, 100%); background: var(--surface); border: 1px solid var(--line); border-radius: 26px; padding: 20px; box-shadow: 0 30px 60px -30px rgba(0,0,0,.5); }
#screen { display: block; text-align: right; font-size: 40px; font-weight: 600; padding: 18px 10px; overflow-x: auto; white-space: nowrap; }
.keys { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; }
.keys button { height: 62px; border-radius: 18px; border: 1px solid var(--line); background: var(--bg); color: var(--ink); font-size: 22px; transition: transform .1s; }
.keys button:active { transform: scale(.95); }
.keys .op { background: var(--acc); border-color: var(--acc); color: ${p.dark ? '#111' : '#fff'}; }
`;
  const js = `// calculator: builds an expression and evaluates it safely (only numbers and + - * / ( ) . allowed)
const screen = document.getElementById('screen');
let expr = '';

function show() {
  screen.textContent = expr.replace(/\\*/g, '×').replace(/\\//g, '÷') || '0';
}

function calculate() {
  if (!/^[0-9+\\-*/.() ]+$/.test(expr)) return;
  try {
    const result = Function('"use strict"; return (' + expr + ')')();
    expr = Number.isFinite(result) ? String(Math.round(result * 1e10) / 1e10) : '';
  } catch {
    expr = '';
  }
  show();
}

function press(key) {
  if (key === 'C') expr = '';
  else if (key === '⌫' || key === 'Backspace') expr = expr.slice(0, -1);
  else if (key === '=' || key === 'Enter') return calculate();
  else if (/^[0-9+\\-*/.()]$/.test(key)) expr += key;
  show();
}

document.querySelectorAll('[data-key]').forEach((b) => b.addEventListener('click', () => press(b.dataset.key)));
document.addEventListener('keydown', (e) => press(e.key));
`;
  return { html, css, js, what: 'a calculator that works with clicks and the keyboard, with brackets and a backspace key' };
}

function countdown(b, p, f) {
  const html = `${head(b.name, f)}
<body>
  <main class="wrap">
    <h1>${b.headline}</h1>
    <div class="clock" id="clock">
      <div><span id="d">0</span><small>days</small></div>
      <div><span id="h">0</span><small>hours</small></div>
      <div><span id="m">0</span><small>minutes</small></div>
      <div><span id="s">0</span><small>seconds</small></div>
    </div>
    <label class="pick">Count down to <input type="datetime-local" id="target"></label>
    <p id="done" hidden>${b.done}</p>
  </main>
  <script src="script.js"></script>
</body>
</html>
`;
  const css = `${baseCss(p, f)}
body { min-height: 100vh; display: grid; place-items: center; text-align: center; background: radial-gradient(circle at 50% 20%, color-mix(in srgb, var(--acc) 30%, transparent), transparent 60%), var(--bg); }
h1 { font-size: clamp(30px, 5vw, 54px); margin: 0 0 30px; }
.clock { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; }
.clock div { background: var(--surface); border: 1px solid var(--line); border-radius: 20px; padding: 22px 8px; }
.clock span { display: block; font-size: clamp(34px, 7vw, 68px); font-weight: 800; font-variant-numeric: tabular-nums; }
.clock small { color: var(--mute); }
.pick { display: inline-flex; gap: 10px; align-items: center; margin-top: 30px; color: var(--mute); flex-wrap: wrap; justify-content: center; }
input { padding: 10px 14px; border-radius: 12px; border: 1px solid var(--line); background: var(--surface); color: var(--ink); font: inherit; }
#done { font-size: 24px; color: var(--acc); font-weight: 700; }
`;
  const js = `// countdown: the target date is remembered in localStorage
const input = document.getElementById('target');
const parts = { d: document.getElementById('d'), h: document.getElementById('h'), m: document.getElementById('m'), s: document.getElementById('s') };
const done = document.getElementById('done');

const saved = localStorage.getItem('countdown-target');
const fallback = new Date(Date.now() + ${b.days} * 864e5);
input.value = saved || new Date(fallback.getTime() - fallback.getTimezoneOffset() * 6e4).toISOString().slice(0, 16);

input.addEventListener('change', () => {
  localStorage.setItem('countdown-target', input.value);
  tick();
});

function tick() {
  const left = Math.max(0, new Date(input.value).getTime() - Date.now());
  parts.d.textContent = Math.floor(left / 864e5);
  parts.h.textContent = String(Math.floor(left / 36e5) % 24).padStart(2, '0');
  parts.m.textContent = String(Math.floor(left / 6e4) % 60).padStart(2, '0');
  parts.s.textContent = String(Math.floor(left / 1e3) % 60).padStart(2, '0');
  done.hidden = left > 0;
}

tick();
setInterval(tick, 1000);
`;
  return { html, css, js, what: 'a live countdown with days, hours, minutes and seconds, where you can pick the date and it is remembered' };
}

function quiz(b, p, f) {
  const html = `${head(b.name, f)}
<body>
  <main class="quiz">
    <p class="progress" id="progress"></p>
    <h1 id="question"></h1>
    <div class="answers" id="answers"></div>
    <div class="end" id="end" hidden>
      <h1 id="score"></h1>
      <button class="btn" id="again">Play again</button>
    </div>
  </main>
  <script src="script.js"></script>
</body>
</html>
`;
  const css = `${baseCss(p, f)}
body { min-height: 100vh; display: grid; place-items: center; padding: 16px; }
.quiz { width: min(600px, 100%); background: var(--surface); border: 1px solid var(--line); border-radius: 24px; padding: 32px; }
.progress { color: var(--acc); font-weight: 600; margin: 0; }
h1 { font-size: clamp(24px, 4vw, 34px); margin: 8px 0 22px; }
.answers { display: grid; gap: 10px; }
.answers button { text-align: left; padding: 14px 18px; border-radius: 14px; border: 1px solid var(--line); background: var(--bg); color: var(--ink); transition: transform .1s; }
.answers button:hover { transform: translateX(4px); }
.answers .right { background: #2f8f4e; border-color: #2f8f4e; color: #fff; }
.answers .wrong { background: #c0392b; border-color: #c0392b; color: #fff; }
.end { text-align: center; }
`;
  const js = `// quiz: questions in an array, score at the end
const questions = ${JSON.stringify(b.questions, null, 2)};

let index = 0;
let score = 0;
const q = document.getElementById('question');
const answers = document.getElementById('answers');
const progress = document.getElementById('progress');
const end = document.getElementById('end');

function show() {
  const item = questions[index];
  progress.textContent = 'Question ' + (index + 1) + ' of ' + questions.length;
  q.textContent = item.q;
  answers.innerHTML = '';
  item.options.forEach((text, i) => {
    const b = document.createElement('button');
    b.textContent = text;
    b.addEventListener('click', () => pick(i, b));
    answers.append(b);
  });
}

function pick(i, button) {
  const right = questions[index].answer;
  answers.querySelectorAll('button').forEach((b, k) => {
    b.disabled = true;
    if (k === right) b.classList.add('right');
  });
  if (i === right) score++;
  else button.classList.add('wrong');
  setTimeout(() => {
    index++;
    if (index < questions.length) show();
    else finish();
  }, 900);
}

function finish() {
  [q, answers, progress].forEach((el) => (el.hidden = true));
  end.hidden = false;
  document.getElementById('score').textContent = 'You got ' + score + ' / ' + questions.length;
}

document.getElementById('again').addEventListener('click', () => {
  index = 0;
  score = 0;
  [q, answers, progress].forEach((el) => (el.hidden = false));
  end.hidden = true;
  show();
});

show();
`;
  return { html, css, js, what: `a ${b.questions.length}-question quiz that marks each answer green or red and shows your score at the end` };
}

function weather(b, p, f) {
  const html = `${head(b.name, f)}
<body>
  <main class="card">
    <h1>${b.name}</h1>
    <form id="search">
      <input id="city" value="${b.city}" aria-label="City" required>
      <button class="btn" type="submit">Search</button>
    </form>
    <div id="result" aria-live="polite">Loading…</div>
  </main>
  <script src="script.js"></script>
</body>
</html>
`;
  const css = `${baseCss(p, f)}
body { min-height: 100vh; display: grid; place-items: center; padding: 16px; background: linear-gradient(160deg, color-mix(in srgb, var(--acc) 35%, var(--bg)), var(--bg)); }
.card { width: min(440px, 100%); background: var(--surface); border: 1px solid var(--line); border-radius: 26px; padding: 28px; }
h1 { margin: 0 0 16px; font-size: 26px; }
form { display: flex; gap: 8px; }
input { flex: 1; padding: 11px 16px; border-radius: 999px; border: 1px solid var(--line); background: var(--bg); color: var(--ink); font: inherit; }
#result { margin-top: 24px; }
.temp { font-size: 64px; font-weight: 800; line-height: 1; }
.place { color: var(--mute); }
.days { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-top: 20px; }
.days div { background: var(--bg); border-radius: 14px; padding: 10px; text-align: center; font-size: 14px; }
`;
  const js = `// real weather from Open-Meteo (free, no API key needed)
const result = document.getElementById('result');

async function load(city) {
  result.textContent = 'Loading…';
  try {
    const geo = await fetch('https://geocoding-api.open-meteo.com/v1/search?count=1&name=' + encodeURIComponent(city)).then((r) => r.json());
    if (!geo.results?.length) return (result.textContent = 'City not found.');
    const { latitude, longitude, name, country } = geo.results[0];
    const url = 'https://api.open-meteo.com/v1/forecast?latitude=' + latitude + '&longitude=' + longitude +
      '&current=temperature_2m,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=3';
    const w = await fetch(url).then((r) => r.json());
    const days = w.daily.time.map((t, i) =>
      '<div>' + new Date(t).toLocaleDateString(undefined, { weekday: 'short' }) + '<br>' +
      Math.round(w.daily.temperature_2m_max[i]) + '° / ' + Math.round(w.daily.temperature_2m_min[i]) + '°</div>').join('');
    result.innerHTML =
      '<div class="temp">' + Math.round(w.current.temperature_2m) + '°C</div>' +
      '<div class="place"></div>' +
      '<p>Wind ' + Math.round(w.current.wind_speed_10m) + ' km/h</p>' +
      '<div class="days">' + days + '</div>';
    result.querySelector('.place').textContent = name + ', ' + country;
  } catch {
    result.textContent = 'Could not load the weather. Check your connection.';
  }
}

document.getElementById('search').addEventListener('submit', (e) => {
  e.preventDefault();
  load(document.getElementById('city').value.trim());
});

load('${b.city}');
`;
  return { html, css, js, what: `a weather app that shows real current weather and a 3-day forecast for any city (starts with ${b.city}), using the free Open-Meteo API with no key` };
}

function password(b, p, f) {
  const html = `${head(b.name, f)}
<body>
  <main class="card">
    <h1>${b.name}</h1>
    <div class="out"><output id="pw"></output><button class="btn" id="copy">Copy</button></div>
    <label>Length <span id="len-label">16</span><input type="range" id="len" min="8" max="64" value="16"></label>
    <label><input type="checkbox" id="upper" checked> Uppercase</label>
    <label><input type="checkbox" id="digits" checked> Numbers</label>
    <label><input type="checkbox" id="symbols" checked> Symbols</label>
    <button class="btn ghost" id="new">Generate</button>
  </main>
  <script src="script.js"></script>
</body>
</html>
`;
  const css = `${baseCss(p, f)}
body { min-height: 100vh; display: grid; place-items: center; padding: 16px; }
.card { width: min(460px, 100%); background: var(--surface); border: 1px solid var(--line); border-radius: 24px; padding: 28px; display: grid; gap: 14px; }
h1 { margin: 0; }
.out { display: flex; gap: 8px; align-items: center; background: var(--bg); border-radius: 14px; padding: 8px 8px 8px 16px; }
#pw { flex: 1; font-family: ui-monospace, monospace; font-size: 18px; overflow-wrap: anywhere; }
label { display: flex; align-items: center; gap: 10px; color: var(--mute); }
input[type="range"] { flex: 1; accent-color: var(--acc); }
input[type="checkbox"] { width: 18px; height: 18px; accent-color: var(--acc); }
`;
  const js = `// password generator using crypto.getRandomValues (secure randomness)
const sets = {
  lower: 'abcdefghijkmnopqrstuvwxyz',
  upper: 'ABCDEFGHJKLMNPQRSTUVWXYZ',
  digits: '23456789',
  symbols: '!@#$%^&*-_=+?',
};
const $ = (id) => document.getElementById(id);

function generate() {
  let chars = sets.lower;
  for (const k of ['upper', 'digits', 'symbols']) if ($(k).checked) chars += sets[k];
  const length = Number($('len').value);
  const random = new Uint32Array(length);
  crypto.getRandomValues(random);
  $('pw').textContent = Array.from(random, (n) => chars[n % chars.length]).join('');
}

$('len').addEventListener('input', () => { $('len-label').textContent = $('len').value; generate(); });
['upper', 'digits', 'symbols'].forEach((k) => $(k).addEventListener('change', generate));
$('new').addEventListener('click', generate);
$('copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText($('pw').textContent);
    $('copy').textContent = 'Copied!';
  } catch {
    $('copy').textContent = 'Select it';
  }
  setTimeout(() => ($('copy').textContent = 'Copy'), 1200);
});

generate();
`;
  return { html, css, js, what: 'a password generator with a length slider, options for uppercase, numbers and symbols, and a copy button' };
}

function gallery(b, p, f) {
  const n = 9;
  const html = `${head(b.name, f)}
<body>
  <main class="wrap">
    <h1>${b.name}</h1>
    <p class="sub">${b.tagline}</p>
    <div class="grid" id="grid">
${Array.from({ length: n }, (_, i) => `      <button class="tile" style="--h:${(b.hue + i * 37) % 360}" aria-label="Open image ${i + 1}"><span>${b.captions[i % b.captions.length]}</span></button>`).join('\n')}
    </div>
  </main>
  <div class="lightbox" id="lightbox" hidden>
    <button class="close" id="close" aria-label="Close">×</button>
    <div class="big" id="big"></div>
    <p id="caption"></p>
  </div>
  <script src="script.js"></script>
</body>
</html>
`;
  const css = `${baseCss(p, f)}
h1 { font-size: clamp(36px, 6vw, 60px); margin: 60px 0 4px; }
.sub { color: var(--mute); margin: 0 0 30px; }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 14px; padding-bottom: 60px; }
.tile {
  aspect-ratio: 1; border: 0; border-radius: var(--radius); position: relative; overflow: hidden;
  background: radial-gradient(circle at 30% 30%, hsl(var(--h) 90% 70%), hsl(calc(var(--h) + 40) 70% 35%));
  transition: transform .25s;
}
.tile:hover { transform: scale(1.03); }
.tile span { position: absolute; left: 12px; bottom: 10px; color: #fff; font-weight: 600; text-shadow: 0 1px 6px rgba(0,0,0,.5); }
.lightbox { position: fixed; inset: 0; background: rgba(0,0,0,.85); display: grid; place-items: center; align-content: center; gap: 12px; padding: 20px; }
.lightbox[hidden] { display: none; }
.big { width: min(80vmin, 700px); aspect-ratio: 1; border-radius: 20px; }
.lightbox p { color: #fff; margin: 0; }
.close { position: absolute; top: 18px; right: 22px; font-size: 36px; background: none; border: 0; color: #fff; }
`;
  const js = `// lightbox: click a tile to see it big, Esc or arrows to navigate
const tiles = [...document.querySelectorAll('.tile')];
const box = document.getElementById('lightbox');
const big = document.getElementById('big');
const caption = document.getElementById('caption');
let current = 0;

function open(i) {
  current = (i + tiles.length) % tiles.length;
  big.style.background = getComputedStyle(tiles[current]).backgroundImage;
  caption.textContent = tiles[current].textContent;
  box.hidden = false;
}

tiles.forEach((t, i) => t.addEventListener('click', () => open(i)));
document.getElementById('close').addEventListener('click', () => (box.hidden = true));
box.addEventListener('click', (e) => { if (e.target === box) box.hidden = true; });
document.addEventListener('keydown', (e) => {
  if (box.hidden) return;
  if (e.key === 'Escape') box.hidden = true;
  if (e.key === 'ArrowRight') open(current + 1);
  if (e.key === 'ArrowLeft') open(current - 1);
});
`;
  return { html, css, js, what: 'a gallery grid with a lightbox you can open, close with Esc and browse with the arrow keys' };
}

function pricing(b, p, f) {
  const html = `${head(b.name + ' — Pricing', f)}
<body>
${splitTopbar(b.name, ['Plans'], '#plans')}

  <main class="wrap">
    <section class="intro">
      <h1>Simple pricing</h1>
      <div class="toggle" role="group" aria-label="Billing period">
        <button class="on" data-period="monthly">Monthly</button>
        <button data-period="yearly">Yearly <small>-20%</small></button>
      </div>
    </section>
    <section class="plans" id="plans">
${b.plans.map(([name, price, perks], i) => `      <article class="plan${i === 1 ? ' featured' : ''}">
        <h3>${name}</h3>
        <p class="price"><span data-monthly="${price}">${price}</span><small>/mo</small></p>
        <ul>${perks.map((x) => `<li>${x}</li>`).join('')}</ul>
        <a class="btn${i === 1 ? '' : ' ghost'}" href="#">Choose ${name}</a>
      </article>`).join('\n')}
    </section>
  </main>
  <script src="script.js"></script>
</body>
</html>
`;
  const css = `${baseCss(p, f)}
${splitTopbarCss(p)}
.intro { text-align: center; padding: 140px 0 30px; }
.intro h1 { font-size: clamp(36px, 6vw, 60px); margin: 0 0 20px; }
.toggle { display: inline-flex; padding: 4px; border-radius: 999px; background: var(--surface); border: 1px solid var(--line); }
.toggle button { padding: 8px 18px; border-radius: 999px; border: 0; background: none; color: var(--mute); }
.toggle .on { background: var(--acc); color: ${p.dark ? '#111' : '#fff'}; }
.plans { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 18px; padding: 30px 0 90px; align-items: start; }
.plan { background: var(--surface); border: 1px solid var(--line); border-radius: 22px; padding: 26px; }
.plan.featured { border-color: var(--acc); transform: scale(1.03); }
.price { font-size: 44px; font-weight: 800; margin: 6px 0; }
.price small { font-size: 16px; color: var(--mute); font-weight: 400; }
ul { padding-left: 18px; color: var(--mute); min-height: 110px; }
`;
  const js = `${menuJs}

// monthly / yearly prices (yearly = 20% off)
const buttons = document.querySelectorAll('.toggle button');
const prices = document.querySelectorAll('[data-monthly]');

buttons.forEach((b) => b.addEventListener('click', () => {
  buttons.forEach((x) => x.classList.toggle('on', x === b));
  const yearly = b.dataset.period === 'yearly';
  prices.forEach((p) => {
    const monthly = Number(p.dataset.monthly.replace(/[^0-9.]/g, ''));
    const value = yearly ? Math.round(monthly * 0.8) : monthly;
    p.textContent = p.dataset.monthly.replace(/[0-9.]+/, value);
  });
}));
`;
  return { html, css, js, what: 'a pricing page with a split top bar, three plans and a monthly/yearly switch that updates the prices' };
}

export const SITE_TYPES = { landing, portfolio, menuSite, todo, calculator, countdown, quiz, weather, password, gallery, pricing };
