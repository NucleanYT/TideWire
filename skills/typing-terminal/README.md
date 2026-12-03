# Typing terminal: a terminal window that types itself out
A realistic terminal window that types commands character by character and prints their output when it scrolls into view, with a blinking cursor and a replay button. Perfect for developer tools, CLIs, install instructions and "how it works" sections.

## When to use
When the user wants a terminal, a command line demo, an animated install guide, a "code effect" or to show a tool being used.

## How to use it
1. Put this HTML where the terminal should appear. Each `<li>` is one line: `data-type="cmd"` lines are typed out, other lines just appear (`data-type="ok"` is green, `data-type="dim"` is grey):

```html
<div class="term">
  <div class="term-bar"><span class="term-dot"></span><span class="term-dot"></span><span class="term-dot"></span><span class="term-title">terminal</span></div>
  <ol class="term-lines">
    <li data-type="cmd">npm create vite@latest my-app</li>
    <li data-type="dim">Scaffolding project in ./my-app…</li>
    <li data-type="cmd">cd my-app &amp;&amp; npm install</li>
    <li data-type="dim">added 214 packages in 9s</li>
    <li data-type="cmd">npm run dev</li>
    <li data-type="ok">➜ Local: http://localhost:5173/</li>
  </ol>
  <button class="term-replay" type="button">Replay</button>
</div>
```

2. Add this CSS to styles.css:

```css
/* typing terminal */
.term { position: relative; max-width: 760px; border-radius: 16px; overflow: hidden; background: #0e0e11; color: #e9e8e4; border: 1px solid var(--line, rgba(255, 255, 255, 0.12)); box-shadow: 0 40px 80px -40px rgba(0, 0, 0, 0.8); }
.term-bar { display: flex; align-items: center; gap: 7px; padding: 12px 16px; border-bottom: 1px solid rgba(255, 255, 255, 0.08); }
.term-dot { width: 11px; height: 11px; border-radius: 50%; background: rgba(255, 255, 255, 0.16); }
.term-dot:first-child { background: var(--accent, #ff5a3c); }
.term-title { margin-left: 8px; color: #8d8d96; font: 13px var(--mono, ui-monospace, monospace); }
.term-lines { list-style: none; margin: 0; padding: 18px 20px 56px; min-height: 260px; font: 14px/1.75 var(--mono, ui-monospace, Consolas, monospace); overflow-wrap: anywhere; }
.term-lines li { white-space: pre-wrap; }
.term-lines li[data-type="cmd"]::before { content: '$ '; color: var(--accent, #ff5a3c); }
.term-lines li[data-type="dim"] { color: #8d8d96; }
.term-lines li[data-type="ok"] { color: #7ee2a8; }
.term-lines li.term-hidden { display: none; }
.term-cursor { display: inline-block; width: 0.6em; height: 1.1em; vertical-align: -0.2em; background: var(--accent, #ff5a3c); animation: term-blink 1s steps(1) infinite; }
@keyframes term-blink { 50% { opacity: 0; } }
.term-replay { position: absolute; right: 12px; bottom: 12px; min-height: 36px; padding: 0 14px; border-radius: 10px; border: 1px solid rgba(255, 255, 255, 0.14); background: transparent; color: #8d8d96; font: 500 13px var(--font, system-ui, sans-serif); cursor: pointer; }
.term-replay:hover { color: #fff; }
```

3. Add this JavaScript to script.js:

```js
// typing terminal: types the lines out when the terminal scrolls into view
(() => {
  const TYPE_MS = 28;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  document.querySelectorAll('.term').forEach((term) => {
    const lines = [...term.querySelectorAll('.term-lines li')];
    const texts = lines.map((li) => li.textContent);
    let run = 0;

    async function play() {
      const me = ++run;
      lines.forEach((li, i) => { li.textContent = texts[i]; li.classList.add('term-hidden'); });
      for (const [i, li] of lines.entries()) {
        if (me !== run) return;
        li.classList.remove('term-hidden');
        if (reduceMotion || li.dataset.type !== 'cmd') {
          li.textContent = texts[i];
          await wait(reduceMotion ? 0 : 350);
          continue;
        }
        const cursor = document.createElement('span');
        cursor.className = 'term-cursor';
        for (let k = 1; k <= texts[i].length; k++) {
          if (me !== run) return;
          li.textContent = texts[i].slice(0, k);
          li.append(cursor);
          await wait(TYPE_MS);
        }
        await wait(250);
        cursor.remove();
      }
    }

    term.querySelector('.term-replay')?.addEventListener('click', play);
    const io = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting) { play(); io.disconnect(); }
    }, { threshold: 0.4 });
    io.observe(term);
  });
})();
```

## Customize
- Change the lines inside `<ol class="term-lines">` to whatever commands fit the site. Use `&lt;` and `&gt;` for < and > inside lines.
- Typing speed: change `TYPE_MS` in the JavaScript.
- Title: change the text in `.term-title`.
