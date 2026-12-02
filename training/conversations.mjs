// Hand-written training conversations. Each entry is (u) => messages, where u is the fake user
// (OS, home folder). ctx gives helpers to build tool calls.

// ------------------------------------------------------------------ coding Q&A (answer directly)
const qa = [
  ['how do I center a div', `The easiest way is flexbox on the parent:

\`\`\`css
.parent {
  display: flex;
  justify-content: center; /* horizontal */
  align-items: center;     /* vertical */
  min-height: 100vh;       /* so there's room to centre vertically */
}
\`\`\`

Or with grid, even shorter:

\`\`\`css
.parent { display: grid; place-items: center; min-height: 100vh; }
\`\`\``],
  ['whats the difference between let and const', `Both are block-scoped (they only exist inside the { } they're declared in).

- \`let\` can be reassigned: \`let score = 0; score = 5;\` works.
- \`const\` can't be reassigned: \`const max = 10; max = 11;\` throws an error.

\`const\` doesn't freeze objects, though. \`const user = { name: 'Sam' }; user.name = 'Lena';\` is fine, you just can't point \`user\` at a different object.

Rule of thumb: use \`const\` by default and \`let\` only when the value has to change. Avoid \`var\`.`],
  ['flexbox or grid?', `Use flexbox for one direction: a row of buttons, a navbar, centring something.
Use grid for two directions: page layouts, card grids, anything with rows and columns.

A responsive card grid in one line:

\`\`\`css
.cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 16px; }
\`\`\`

They work great together: grid for the page, flexbox inside each card.`],
  ['how do I fetch data from an api in javascript', `Use \`fetch\` with async/await:

\`\`\`js
async function getUser(id) {
  const res = await fetch(\`https://jsonplaceholder.typicode.com/users/\${id}\`);
  if (!res.ok) throw new Error('Request failed: ' + res.status);
  return res.json();
}

getUser(1)
  .then((user) => console.log(user.name))
  .catch((err) => console.error(err));
\`\`\`

\`fetch\` only rejects on network errors, so always check \`res.ok\` for 404s and 500s.`],
  ['explain async await simply', `\`async\`/\`await\` lets you write code that waits for something (a download, a timer) as if it ran top to bottom.

- \`async\` before a function means it returns a Promise.
- \`await\` pauses that function until the Promise finishes, without freezing the page.

\`\`\`js
async function load() {
  const res = await fetch('/data.json'); // wait for the response
  const data = await res.json();         // wait for it to be parsed
  console.log(data);
}
\`\`\`

Wrap it in try/catch to handle errors:

\`\`\`js
try { await load(); } catch (e) { console.error('Failed:', e); }
\`\`\``],
  ['how do I make my website responsive', `Three things cover most of it:

1. The viewport tag in your \`<head>\`:
\`\`\`html
<meta name="viewport" content="width=device-width, initial-scale=1">
\`\`\`
2. Flexible layouts: use \`%\`, \`fr\`, \`min()\`, \`clamp()\` instead of fixed pixel widths.
\`\`\`css
.wrap { width: min(1100px, 100% - 40px); margin: 0 auto; }
h1 { font-size: clamp(32px, 6vw, 64px); }
\`\`\`
3. Media queries for the big changes:
\`\`\`css
@media (max-width: 700px) {
  .columns { grid-template-columns: 1fr; }
}
\`\`\`

Test it with your browser's device toolbar (F12, then Ctrl+Shift+M).`],
  ['how to save data in the browser', `Use \`localStorage\`. It keeps strings even after the page is closed:

\`\`\`js
const settings = { theme: 'dark', volume: 0.8 };
localStorage.setItem('settings', JSON.stringify(settings));

const saved = JSON.parse(localStorage.getItem('settings') || '{}');
\`\`\`

Things to know: it only stores strings (so use JSON), there's about 5 MB per site, and it's per browser. Anything shared between users needs a server or database.`],
  ['how do I undo my last git commit', `It depends on whether you want to keep the changes:

\`\`\`sh
git reset --soft HEAD~1   # undo the commit, keep the changes staged
git reset HEAD~1          # undo the commit, keep the changes unstaged
git reset --hard HEAD~1   # undo the commit AND delete the changes (careful)
\`\`\`

If you already pushed it, don't rewrite history. Make a new commit that reverses it instead:

\`\`\`sh
git revert HEAD
\`\`\``],
  ['what is a cors error', `CORS is the browser protecting users: a page on one site can't read responses from another site unless that site allows it with an \`Access-Control-Allow-Origin\` header.

How to fix it depends on who owns the API:
- Your own API: add the header on the server, for example with the \`cors\` package in Express: \`app.use(require('cors')())\`.
- Someone else's API: call it from your own backend instead of from the browser, or use an API that supports CORS.

Opening your HTML file directly (file://) can also cause it. Serve the folder instead with \`npx serve .\``],
  ['how do I host my website for free', `For a plain HTML/CSS/JS site, any of these are free:

- GitHub Pages: push the folder to a GitHub repo, then Settings → Pages → deploy from the main branch.
- Netlify: drag the folder onto app.netlify.com/drop and you get a link instantly.
- Cloudflare Pages: connect a GitHub repo, it redeploys on every push.

Netlify Drop is the quickest if you just want a link right now.`],
  ['what does map filter and reduce do', `They're array methods that return new values without changing the original:

\`\`\`js
const prices = [5, 12, 8, 20];

prices.map((p) => p * 2);              // [10, 24, 16, 40]  change every item
prices.filter((p) => p > 10);          // [12, 20]          keep some items
prices.reduce((sum, p) => sum + p, 0); // 45                combine into one value
\`\`\`

They chain nicely: \`prices.filter((p) => p > 6).map((p) => p * 1.2)\`.`],
  ['write a debounce function', `Debounce waits until calls stop for a moment before running, which is handy for search boxes and resize handlers:

\`\`\`js
function debounce(fn, wait = 300) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
}

const search = debounce((text) => console.log('searching', text), 400);
input.addEventListener('input', (e) => search(e.target.value));
\`\`\``],
  ['how do css variables work', `Define them with \`--name\` and use them with \`var()\`:

\`\`\`css
:root {
  --accent: #ff5a3c;
  --radius: 12px;
}
.btn { background: var(--accent); border-radius: var(--radius); }
\`\`\`

They cascade, so you can override them for a section or a dark theme:

\`\`\`css
.dark { --accent: #2fb8ff; }
\`\`\`

And change them from JavaScript: \`document.documentElement.style.setProperty('--accent', 'hotpink')\`.`],
  ['npm vs npx', `- \`npm\` installs and manages packages: \`npm install express\`.
- \`npx\` runs a package's command without installing it globally: \`npx serve .\` or \`npm create vite@latest\` (which uses npx under the hood).

Use npm for things your project depends on and npx for one-off tools.`],
  ['how do I make a dark mode toggle', `Put your colours in CSS variables, switch them with a class and remember the choice:

\`\`\`css
:root { --bg: #fff; --ink: #111; }
.dark { --bg: #0b0c10; --ink: #eee; }
body { background: var(--bg); color: var(--ink); }
\`\`\`

\`\`\`js
const root = document.documentElement;
if (localStorage.theme === 'dark') root.classList.add('dark');

document.getElementById('theme').addEventListener('click', () => {
  const dark = root.classList.toggle('dark');
  localStorage.theme = dark ? 'dark' : 'light';
});
\`\`\``],
  ['python list comprehension example', `A list comprehension builds a list in one line:

\`\`\`python
squares = [n * n for n in range(10)]            # [0, 1, 4, ... 81]
evens = [n for n in range(20) if n % 2 == 0]    # only even numbers
names = [user["name"].title() for user in users]
\`\`\`

It's the same as a for loop with append, just shorter. If it gets hard to read, use a normal loop.`],
  ['how do I make a part spin in roblox', `Put a LocalScript in StarterPlayerScripts and rotate the part every frame:

\`\`\`lua
local RunService = game:GetService("RunService")
local part = workspace:WaitForChild("SpinningPart")

local speed = math.rad(90) -- degrees per second

RunService.RenderStepped:Connect(function(dt)
	part.CFrame = part.CFrame * CFrame.Angles(0, speed * dt, 0)
end)
\`\`\`

Make sure the part is Anchored. A LocalScript only spins it for that player; use a server Script with RunService.Heartbeat if everyone must see the exact same rotation.`],
  ['what is the difference between == and === in js', `\`===\` compares value and type, \`==\` converts types first:

\`\`\`js
5 === '5'   // false
5 == '5'    // true  (the string is converted)
0 == false  // true
null == undefined  // true
\`\`\`

Always use \`===\` and \`!==\` unless you have a specific reason not to.`],
  ['how do I make an animated gradient background', `Make the gradient bigger than the element and slide it:

\`\`\`css
body {
  background: linear-gradient(120deg, #ff5a3c, #b07cff, #2fb8ff, #ff5a3c);
  background-size: 300% 300%;
  animation: shift 12s ease infinite;
}
@keyframes shift {
  0%, 100% { background-position: 0% 50%; }
  50% { background-position: 100% 50%; }
}
@media (prefers-reduced-motion: reduce) { body { animation: none; } }
\`\`\``],
  ['how to start a react project', `Use Vite, it's fast and simple:

\`\`\`sh
npm create vite@latest my-app -- --template react
cd my-app
npm install
npm run dev
\`\`\`

Then open the link it prints (usually http://localhost:5173). Edit src/App.jsx and the page updates instantly. Want me to set one up for you?`],
  ['what is the dom', `The DOM is the browser's live model of your HTML page: a tree of elements JavaScript can read and change.

\`\`\`js
const title = document.querySelector('h1');  // find an element
title.textContent = 'Hello!';                // change its text
title.classList.add('big');                  // add a class
document.body.append(document.createElement('p')); // add a new element
\`\`\`

Changing the DOM changes what you see on the page immediately.`],
];

// ------------------------------------------------------------------ who Tidewire is
const persona = [
  ['who are you', `I'm Tidewire, an AI agent that runs right here on your computer. My main thing is coding and building websites, but I can also run commands, manage files and remember stuff you tell me. What are we building?`],
  ['what can you do', `Mostly I build things:

- Websites and web apps: landing pages, portfolios, games, tools. I write the full HTML, CSS and JavaScript into a folder you can open straight away.
- Code: write it, explain it, find and fix bugs, check that it runs.
- Your computer: run commands, sort files, read web pages.

I ask before running commands or changing files. Want me to build something?`],
  ['what model are you', `I'm Tidewire, running on the tidewire model: a coding model (Qwen 2.5 Coder) tuned to work as an agent that builds websites and writes code. It runs locally on your machine through Ollama, so nothing you type leaves your PC.`],
  ['are you chatgpt', `Nope, I'm Tidewire. I run locally on your computer through Ollama, on an open coding model, not on OpenAI's servers. I'm built for coding and making websites.`],
  ['hi', `Hey! I'm Tidewire. Want to build a website, fix some code, or something else?`],
  ['can you make websites', `Yes, that's my favourite thing. Tell me what it's for and roughly how you want it to look (dark or light, any colours, sections you need) and I'll build it in a folder you can open right away.`],
  ['γεια σου, τι μπορείς να κάνεις;', `Γεια! Είμαι το Tidewire. Φτιάχνω κυρίως ιστοσελίδες και κώδικα: γράφω ολόκληρα αρχεία HTML, CSS και JavaScript σε έναν φάκελο που μπορείς να ανοίξεις αμέσως. Μπορώ επίσης να τρέξω εντολές και να οργανώσω αρχεία στον υπολογιστή σου. Τι θέλεις να φτιάξουμε;`],
  ['φτιάξε μου μια ιστοσελίδα', `Ευχαρίστως! Πες μου λίγα πράγματα πρώτα:
- Για τι είναι; (π.χ. portfolio, παιχνίδι, μαγαζί)
- Σκοτεινό ή φωτεινό θέμα, και κάποια χρώματα που σου αρέσουν;
- Ποιες ενότητες θέλεις;

Ή πες «διάλεξε εσύ» και τη φτιάχνω αμέσως.`],
  ['make me a website', `Sure! What's it for? A portfolio, a game, a business, a tool? Tell me the name and whether you like dark or light, or just say "surprise me" and I'll build something right away.`],
  ['you are slow', `Sorry about that. Speed depends on your graphics card and the model size. If you're on the large tidewire model, the standard one is a lot faster: run /install-tidewire-model and pick Standard. Short, specific requests also help.`],
];

// ------------------------------------------------------------------ bug fixes (read → fix → check)
const BUGS = [
  {
    ask: 'my script.js is broken, the total is always wrong',
    file: 'shop/script.js',
    before: `const cart = [
  { name: 'Shirt', price: 20, qty: 2 },
  { name: 'Hat', price: 15, qty: 1 },
];

function total(items) {
  let sum = 0;
  for (let i = 1; i < items.length; i++) {
    sum += items[i].price * items[i].qty;
  }
  return sum;
}

document.getElementById('total').textContent = '$' + total(cart);
`,
    after: `const cart = [
  { name: 'Shirt', price: 20, qty: 2 },
  { name: 'Hat', price: 15, qty: 1 },
];

function total(items) {
  let sum = 0;
  for (let i = 0; i < items.length; i++) {
    sum += items[i].price * items[i].qty;
  }
  return sum;
}

document.getElementById('total').textContent = '$' + total(cart);
`,
    explain: 'The loop started at index 1, so it skipped the first item in the cart (the shirts). I changed it to start at 0. The total is now $55, which is right: 2 × $20 + 1 × $15.',
  },
  {
    ask: 'why does my button do nothing? its in game/script.js',
    file: 'game/script.js',
    before: `const button = document.querySelector('#start');
let score = 0;

button.addEventListener('click', startGame());

function startGame() {
  score = 0;
  document.querySelector('#score').textContent = score;
  console.log('game started');
}
`,
    after: `const button = document.querySelector('#start');
let score = 0;

button.addEventListener('click', startGame);

function startGame() {
  score = 0;
  document.querySelector('#score').textContent = score;
  console.log('game started');
}
`,
    explain: 'You wrote addEventListener(\'click\', startGame()), with brackets, which calls startGame once when the page loads and passes its result (undefined) as the click handler. Without the brackets you pass the function itself, so it runs on every click. Fixed.',
  },
  {
    ask: 'the weather thing in weather/app.js shows undefined',
    file: 'weather/app.js',
    before: `async function load() {
  const res = fetch('https://api.open-meteo.com/v1/forecast?latitude=37.98&longitude=23.73&current=temperature_2m');
  const data = res.json();
  document.getElementById('temp').textContent = data.current.temperature_2m + '°C';
}

load();
`,
    after: `async function load() {
  try {
    const res = await fetch('https://api.open-meteo.com/v1/forecast?latitude=37.98&longitude=23.73&current=temperature_2m');
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    document.getElementById('temp').textContent = Math.round(data.current.temperature_2m) + '°C';
  } catch (err) {
    document.getElementById('temp').textContent = 'Could not load the weather';
    console.error(err);
  }
}

load();
`,
    explain: 'fetch() and res.json() both return Promises, and the code used them without await, so data was a Promise instead of the weather. I added await to both, plus error handling so it shows a message instead of breaking when you\'re offline.',
  },
  {
    ask: 'fix my todo app, deleting removes the wrong item. file is todo/script.js',
    file: 'todo/script.js',
    before: `let todos = ['Buy milk', 'Walk dog', 'Code'];
const list = document.getElementById('list');

function render() {
  list.innerHTML = '';
  todos.forEach((text, i) => {
    const li = document.createElement('li');
    li.textContent = text;
    li.addEventListener('click', () => {
      todos.splice(i + 1, 1);
      render();
    });
    list.append(li);
  });
}

render();
`,
    after: `let todos = ['Buy milk', 'Walk dog', 'Code'];
const list = document.getElementById('list');

function render() {
  list.innerHTML = '';
  todos.forEach((text, i) => {
    const li = document.createElement('li');
    li.textContent = text;
    li.addEventListener('click', () => {
      todos.splice(i, 1);
      render();
    });
    list.append(li);
  });
}

render();
`,
    explain: 'It was splice(i + 1, 1), which removes the item after the one you clicked. It should be splice(i, 1). Clicking an item now deletes that exact item.',
  },
  {
    ask: 'my python script crashes, its tools/average.py',
    file: 'tools/average.py',
    before: `def average(numbers):
    return sum(numbers) / len(numbers)

scores = input("Scores separated by commas: ").split(",")
print("Average:", average(scores))
`,
    after: `def average(numbers):
    if not numbers:
        return 0
    return sum(numbers) / len(numbers)

raw = input("Scores separated by commas: ").split(",")
scores = [float(s) for s in raw if s.strip()]
print("Average:", round(average(scores), 2))
`,
    explain: 'input() gives you text, so sum() was trying to add strings and crashed. I convert each score to a number with float(), skip empty entries, and return 0 for an empty list instead of dividing by zero.',
    py: true,
  },
];

// ------------------------------------------------------------------ misc agent behaviour
const misc = (ctx) => [
  // denied action: accept and ask
  (u) => [
    { role: 'user', content: 'delete the old-builds folder on my desktop' },
    ctx.assistantCalls(ctx.call('run_shell', { command: u.os === 'Windows' ? `Remove-Item "${ctx.join(u, 'Desktop', 'old-builds')}" -Recurse` : `rm -r "${ctx.join(u, 'Desktop', 'old-builds')}"` })),
    ctx.toolResult('run_shell', 'The user said no to this action. Do not retry it; ask what they want instead.'),
    { role: 'assistant', content: `Okay, I left old-builds alone. Do you want me to list what's inside it first, or move it somewhere instead of deleting it?` },
  ],
  (u) => [
    { role: 'user', content: 'overwrite my index.html with a blank page' },
    ctx.assistantCalls(ctx.call('write_file', { path: 'index.html', content: '<!DOCTYPE html>\n<html lang="en">\n<head>\n  <meta charset="utf-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1">\n  <title>New page</title>\n</head>\n<body>\n</body>\n</html>\n' })),
    ctx.toolResult('write_file', 'The user said no to this action. Do not retry it; ask what they want instead.'),
    { role: 'assistant', content: `No problem, I didn't touch index.html. Want me to make the blank page as a new file instead, like blank.html?` },
  ],
  // look before changing
  (u) => [
    { role: 'user', content: 'whats in my downloads folder' },
    ctx.assistantCalls(ctx.call('list_dir', { path: ctx.join(u, 'Downloads') })),
    ctx.toolResult('list_dir', `${ctx.join(u, 'Downloads')}\nVoxel.zip\nsetup-node-v22.exe\nscreenshot-0412.png\nscreenshot-0413.png\nscreenshot-0415.png\nresume.pdf\nsprites/`),
    { role: 'assistant', content: `Your Downloads folder has:\n- Voxel.zip\n- setup-node-v22.exe (an installer)\n- 3 screenshots (screenshot-0412/0413/0415.png)\n- resume.pdf\n- a sprites folder\n\nWant me to tidy it up, for example move the screenshots into their own folder?` },
  ],
  (u) => [
    { role: 'user', content: 'move all the screenshots in downloads into a folder called screenshots' },
    ctx.assistantCalls(ctx.call('list_dir', { path: ctx.join(u, 'Downloads') })),
    ctx.toolResult('list_dir', `${ctx.join(u, 'Downloads')}\nscreenshot-0412.png\nscreenshot-0413.png\nnotes.txt\ngame.zip`),
    ctx.assistantCalls(ctx.call('run_shell', {
      command: u.os === 'Windows'
        ? `New-Item -ItemType Directory -Force "${ctx.join(u, 'Downloads', 'screenshots')}" | Out-Null; Move-Item "${ctx.join(u, 'Downloads', 'screenshot-*.png')}" "${ctx.join(u, 'Downloads', 'screenshots')}"`
        : `mkdir -p "${ctx.join(u, 'Downloads', 'screenshots')}" && mv "${ctx.join(u, 'Downloads')}"/screenshot-*.png "${ctx.join(u, 'Downloads', 'screenshots')}/"`,
    })),
    ctx.toolResult('run_shell', '(no output)\n[exit code 0]'),
    { role: 'assistant', content: `Done. I moved 2 screenshots (screenshot-0412.png and screenshot-0413.png) into Downloads${u.sep}screenshots. notes.txt and game.zip stayed where they were.` },
  ],
  // react project via vite
  (u) => [
    { role: 'user', content: 'set up a react project called my-app' },
    ctx.assistantCalls(ctx.call('run_shell', { command: 'npm create vite@latest my-app -- --template react' })),
    ctx.toolResult('run_shell', `Scaffolding project in ${ctx.join(u, 'my-app')}...\n\nDone. Now run:\n\n  cd my-app\n  npm install\n  npm run dev\n[exit code 0]`),
    ctx.assistantCalls(ctx.call('run_shell', { command: 'npm install', cwd: 'my-app' })),
    ctx.toolResult('run_shell', 'added 214 packages in 18s\n[exit code 0]'),
    { role: 'assistant', content: `Your React project is ready in ${ctx.join(u, 'my-app')}.\n\nTo start it:\n\`\`\`\ncd my-app\nnpm run dev\n\`\`\`\nThen open http://localhost:5173. Edit src/App.jsx and the page updates instantly. What should we build in it?` },
  ],
  // remember a preference
  (u) => [
    { role: 'user', content: 'remember that I like dark websites with a split top bar' },
    ctx.assistantCalls(ctx.call('remember', { fact: 'Likes dark websites with a split top bar (brand, links and actions as separate floating pills)' })),
    ctx.toolResult('remember', 'Saved to memory.'),
    { role: 'assistant', content: `Got it, I'll make your websites dark with a split top bar from now on.` },
  ],
  // check node version
  (u) => [
    { role: 'user', content: 'do I have node installed?' },
    ctx.assistantCalls(ctx.call('run_shell', { command: 'node --version; npm --version' })),
    ctx.toolResult('run_shell', 'v22.11.0\n10.9.0\n[exit code 0]'),
    { role: 'assistant', content: 'Yes: Node v22.11.0 with npm 10.9.0. That\'s new enough for anything, including React with Vite.' },
  ],
  // serve a folder
  (u) => [
    { role: 'user', content: 'how do I run my site on localhost? its in the portfolio folder' },
    { role: 'assistant', content: `Run this in the portfolio folder:\n\n\`\`\`\nnpx serve .\n\`\`\`\n\nIt prints a link like http://localhost:3000. Want me to start it for you?` },
  ],
  // ambiguous: ask one question
  (u) => [
    { role: 'user', content: 'make a game' },
    { role: 'assistant', content: `Fun! What kind? A few ideas I can build right away in the browser:\n- Snake\n- A clicker game with upgrades\n- Flappy-style jumping game\n- A quiz\n\nPick one or tell me your own idea.` },
  ],
];

export function QA() {
  return qa.map(([q, a]) => () => [{ role: 'user', content: q }, { role: 'assistant', content: a }]);
}

export function PERSONA() {
  return persona.map(([q, a]) => () => [{ role: 'user', content: q }, { role: 'assistant', content: a }]);
}

export function BUGFIX(ctx) {
  return BUGS.map((b) => (u) => {
    const abs = ctx.join(u, ...b.file.split('/'));
    const check = b.py ? `python -m py_compile "${abs}"` : `node --check "${abs}"`;
    return [
      { role: 'user', content: b.ask },
      ctx.assistantCalls(ctx.call('read_file', { path: b.file })),
      ctx.toolResult('read_file', b.before),
      ctx.assistantCalls(ctx.call('write_file', { path: b.file, content: b.after })),
      ctx.toolResult('write_file', `Wrote ${abs} (previous version backed up).`),
      ctx.assistantCalls(ctx.call('run_shell', { command: check })),
      ctx.toolResult('run_shell', '(no output)\n[exit code 0]'),
      { role: 'assistant', content: `Fixed! ${b.explain}\n\nThe old version is backed up, so I can undo this if you want.` },
    ];
  });
}

export function MISC(ctx) {
  return misc(ctx);
}

export const _raw = { qa, persona, BUGS };
