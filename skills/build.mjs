// Builds each skill's README.md (what the model reads with read_skill) from meta.md + the snippet files,
// and a demo/ page per skill used by the tests. Run: node skills/build.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const read = (dir, f) => (fs.existsSync(path.join(dir, f)) ? fs.readFileSync(path.join(dir, f), 'utf8').trim() : '');
const block = (lang, code) => '```' + lang + '\n' + code + '\n```';

const starter = path.join(ROOT, 'site-starter');
const starterCss = read(starter, 'snippet.css');

export function buildAll() {
  const built = [];
  for (const name of fs.readdirSync(ROOT).sort()) {
    const dir = path.join(ROOT, name);
    if (!fs.statSync(dir).isDirectory() || !fs.existsSync(path.join(dir, 'meta.md'))) continue;
    const html = read(dir, 'snippet.html'), css = read(dir, 'snippet.css'), js = read(dir, 'snippet.js');
    const readme = read(dir, 'meta.md')
      .replace('{{html}}', block('html', html))
      .replace('{{css}}', block('css', css))
      .replace('{{js}}', js ? block('js', js) : '');
    fs.writeFileSync(path.join(dir, 'README.md'), readme + '\n');

    // demo page: the site starter + this skill, with the sections the top bar links to
    const demo = path.join(dir, 'demo');
    fs.mkdirSync(demo, { recursive: true });
    const usesThree = name === 'three-js-hero';
    const isStarter = name === 'site-starter';
    // the starter's demo fills in its example text, like a real site would
    const filled = html
      .replace('Build something people remember.', 'Site starter demo')
      .replace("A short, clear sentence about what this is and who it's for.", 'This page shows the site-starter skill on its own.')
      .replace('One line that sums up why these matter.', 'Three example cards.')
      .replace('Say what makes it fast, in one or two sentences.', 'Loads in under a second.')
      .replace("Say how it protects people's data.", 'Nothing leaves your computer.')
      .replace('Say what it costs and why.', 'Costs nothing to use.')
      .replace('© Your name', '© Tidewire');
    const body = isStarter
      ? filled
      : `<main class="wrap">
  <section class="hero" id="top">
    <div>
      <h1 class="hero-title">${name} demo</h1>
      <p class="hero-lede">This page shows the ${name} skill on top of the site starter.</p>
    </div>
    <div>
${name === 'split-top-bar' ? '' : html}
    </div>
  </section>
  <section class="section" id="features"><h2 class="section-title">Features</h2><p class="section-lede">Section for the top bar to link to.</p></section>
  <section class="section" id="pricing"><h2 class="section-title">Pricing</h2></section>
  <section class="section" id="faq"><h2 class="section-title">FAQ</h2></section>
</main>`;
    fs.writeFileSync(path.join(demo, 'index.html'), `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${name} demo</title>
  <link rel="stylesheet" href="styles.css">
</head>
<body>
${name === 'split-top-bar' ? html + '\n' : ''}${body}
${usesThree ? '<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>\n' : ''}${js ? '<script src="script.js"></script>\n' : ''}</body>
</html>
`);
    fs.writeFileSync(path.join(demo, 'styles.css'), isStarter ? css + '\n' : starterCss + '\n\n' + css + '\n');
    if (js) fs.writeFileSync(path.join(demo, 'script.js'), js + '\n');
    built.push({ name, chars: readme.length });
  }
  return built;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const b of buildAll()) console.log(`${b.name.padEnd(18)} README ${b.chars} chars`);
}
