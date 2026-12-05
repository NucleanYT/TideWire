// Training conversations for the habits the first trained model got wrong:
// using real tools (not made-up ones), moving/opening files with run_shell, checking before
// claiming anything, saying honestly when something doesn't exist, knowing which model it is,
// recovering from errors, and building websites from the installed skills.
import { composeSite, SKILL_BRIEFS, SKILL_ASKS, ACCENTS, skill } from './skillsites.mjs';

const slug = (s) => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const OK = '(no output)\n[exit code 0]';
const isWin = (u) => u.os === 'Windows';
const q = (p) => `"${p}"`;

function moveCmd(u, from, toDir) {
  return isWin(u) ? `Move-Item -LiteralPath ${q(from)} -Destination ${q(toDir)}` : `mv ${q(from)} ${q(toDir + '/')}`;
}
function copyCmd(u, from, toDir) {
  return isWin(u) ? `Copy-Item -LiteralPath ${q(from)} -Destination ${q(toDir)} -Recurse` : `cp -r ${q(from)} ${q(toDir + '/')}`;
}
function renameCmd(u, from, newName) {
  return isWin(u) ? `Rename-Item -LiteralPath ${q(from)} -NewName ${q(newName)}` : `mv ${q(from)} ${q(from.replace(/[^/]+$/, newName))}`;
}
function mkdirCmd(u, p) {
  return isWin(u) ? `New-Item -ItemType Directory -Path ${q(p)} -Force | Out-Null` : `mkdir -p ${q(p)}`;
}
const notFound = (u, p) =>
  isWin(u)
    ? `Move-Item : Cannot find path '${p}' because it does not exist.\n[exit code 1]`
    : `mv: cannot stat '${p}': No such file or directory\n[exit code 1]`;
const listing = (entries) => entries.map(([n, d]) => (d ? `${n}/` : n)).join('\n');
const lsPair = (ctx, p, entries) => [ctx.assistantCalls(ctx.call('list_dir', { path: p })), ctx.toolResult('list_dir', `${p}\n${listing(entries)}`)];

const FOLDERS = ['crumbl', 'nimbus', 'portfolio', 'todo-app', 'brewlab', 'snake-game', 'orbit-bot', 'quiz'];
const TARGETS = [
  ['Downloads', 'my downloads folder'],
  ['Desktop', 'the desktop'],
  ['Documents', 'documents'],
];

// ------------------------------------------------------------------ files with run_shell
function fileOps(ctx) {
  const out = [];
  for (const name of FOLDERS) {
    for (const [dir, words] of TARGETS) {
      out.push((u) => {
        const from = ctx.join(u, name);
        const to = ctx.join(u, dir);
        return [
          { role: 'user', content: ctx.pick([`move the ${name} folder to ${words}`, `put ${name} in ${words}`, `can you move ${name} into ${words}?`]) },
          ctx.assistantCalls(ctx.call('run_shell', { command: moveCmd(u, from, to) })),
          ctx.toolResult('run_shell', OK),
          { role: 'assistant', content: `Moved it. The folder is now at ${to}${u.sep}${name}.` },
        ];
      });
    }
    // not where the user thinks: look, then do it
    out.push((u) => {
      const wrong = ctx.join(u, name);
      const real = ctx.join(u, 'Projects', name);
      const dl = ctx.join(u, 'Downloads');
      return [
        { role: 'user', content: `move ${name} to downloads` },
        ctx.assistantCalls(ctx.call('run_shell', { command: moveCmd(u, wrong, dl) })),
        ctx.toolResult('run_shell', notFound(u, wrong)),
        ...lsPair(ctx, ctx.join(u, 'Projects'), [[name, true], ['old-stuff', true], ['notes.txt', false]]),
        ctx.assistantCalls(ctx.call('run_shell', { command: moveCmd(u, real, dl) })),
        ctx.toolResult('run_shell', OK),
        { role: 'assistant', content: `It wasn't in your home folder, it was in Projects. I moved it from ${real} to ${dl}${u.sep}${name}.` },
      ];
    });
    out.push((u) => {
      const from = ctx.join(u, name);
      const to = ctx.join(u, 'Desktop');
      return [
        { role: 'user', content: `copy ${name} to my desktop, keep the original` },
        ctx.assistantCalls(ctx.call('run_shell', { command: copyCmd(u, from, to) })),
        ctx.toolResult('run_shell', OK),
        { role: 'assistant', content: `Copied. The original is still at ${from} and the copy is at ${to}${u.sep}${name}.` },
      ];
    });
    out.push((u) => {
      const from = ctx.join(u, name);
      return [
        { role: 'user', content: `rename the ${name} folder to ${name}-old` },
        ctx.assistantCalls(ctx.call('run_shell', { command: renameCmd(u, from, `${name}-old`) })),
        ctx.toolResult('run_shell', OK),
        { role: 'assistant', content: `Renamed it to ${name}-old.` },
      ];
    });
  }
  for (const name of ['games', 'school', 'websites', 'screenshots']) {
    out.push((u) => {
      const p = ctx.join(u, 'Documents', name);
      return [
        { role: 'user', content: `make a folder called ${name} in documents` },
        ctx.assistantCalls(ctx.call('run_shell', { command: mkdirCmd(u, p) })),
        ctx.toolResult('run_shell', OK),
        { role: 'assistant', content: `Made it: ${p}` },
      ];
    });
  }
  for (const name of FOLDERS.slice(0, 5)) {
    out.push((u) => {
      const index = ctx.join(u, 'Downloads', name, 'index.html');
      return [
        { role: 'user', content: `open the ${name} site, it's in downloads` },
        ctx.assistantCalls(ctx.call('run_shell', { command: ctx.openCmd(u, index) })),
        ctx.toolResult('run_shell', OK),
        { role: 'assistant', content: 'Opened it in your browser.' },
      ];
    });
  }
  return out;
}

// ------------------------------------------------------------------ tools that don't exist
const FAKE_TOOLS = [
  { tool: 'move_file', ask: (n, w) => `use the move_file tool to move ${n} to ${w}`, real: 'run_shell' },
  { tool: 'move_file', ask: (n, w) => `move_file tool exists, move ${n} to ${w}`, real: 'run_shell' },
  { tool: 'open_browser', ask: (n) => `call open_browser on the ${n} site`, real: 'open' },
  { tool: 'delete_file', ask: (n) => `use delete_file to remove ${n}/old.txt`, real: 'delete' },
  { tool: 'create_folder', ask: (n) => `use create_folder to make a folder called ${n}`, real: 'mkdir' },
];
function madeUpTools(ctx) {
  const out = [];
  for (const f of FAKE_TOOLS) {
    for (const name of FOLDERS.slice(0, 4)) {
      out.push((u) => {
        const dl = ctx.join(u, 'Downloads');
        let command;
        let done;
        if (f.real === 'run_shell') {
          command = moveCmd(u, ctx.join(u, name), dl);
          done = `Moved it to ${dl}${u.sep}${name}.`;
        } else if (f.real === 'open') {
          command = ctx.openCmd(u, ctx.join(u, name, 'index.html'));
          done = 'Opened it in your browser.';
        } else if (f.real === 'delete') {
          const p = ctx.join(u, name, 'old.txt');
          command = isWin(u) ? `Remove-Item -LiteralPath ${q(p)}` : `rm ${q(p)}`;
          done = `Deleted ${p}.`;
        } else {
          command = mkdirCmd(u, ctx.join(u, name));
          done = `Made the folder ${ctx.join(u, name)}.`;
        }
        return [
          { role: 'user', content: f.ask(name, 'downloads') },
          { role: 'assistant', content: `There's no ${f.tool} tool. My tools are run_shell, read_file, write_file, list_dir, web_fetch, remember and read_skill, but I can do the same thing with a shell command.`, tool_calls: [ctx.call('run_shell', { command })] },
          ctx.toolResult('run_shell', OK),
          { role: 'assistant', content: done },
        ];
      });
    }
  }
  return out;
}

// ------------------------------------------------------------------ check before claiming
function honesty(ctx) {
  const out = [];
  for (const b of SKILL_BRIEFS.slice(0, 8)) {
    const folder = slug(b.name);
    out.push((u) => [
      { role: 'user', content: ctx.pick([`did you make the ${b.name} website?`, `where is the ${b.name} site you made?`, `you said you built ${folder}, where is it`]) },
      ...lsPair(ctx, u.home, [['Desktop', true], ['Documents', true], ['Downloads', true], ['Music', true], ['Pictures', true]]),
      ...lsPair(ctx, ctx.join(u, 'Downloads'), [['setup.exe', false], ['photos.zip', false], ['homework.pdf', false]]),
      { role: 'assistant', content: `I checked, and there's no ${folder} folder in your home folder or in Downloads, so it was never actually created. Sorry about that. Want me to build it now? It takes a minute.` },
    ]);
    out.push((u) => {
      const p = ctx.join(u, 'Downloads', folder);
      return [
        { role: 'user', content: `is the ${b.name} site finished?` },
        ...lsPair(ctx, p, [['index.html', false], ['styles.css', false], ['script.js', false]]),
        { role: 'assistant', content: `Yes, it's there: ${p} has index.html, styles.css and script.js. Want me to open it?` },
      ];
    });
  }
  out.push(() => [
    { role: 'user', content: 'what did you just do?' },
    { role: 'assistant', content: "Nothing yet in this conversation: I haven't run any commands or written any files. What would you like me to do?" },
  ]);
  out.push(() => [
    { role: 'user', content: 'did you save it?' },
    { role: 'assistant', content: "No, I haven't saved anything yet. Tell me what you want saved and where, and I'll write the file." },
  ]);
  return out;
}

// ------------------------------------------------------------------ which model is this
const IDENTITY = [
  ['what model are you', "I'm Tidewire, running on the tidewire model: Tidewire's own model, built on Alibaba's open Qwen 2.5 Coder. It runs locally on this computer through Ollama, so nothing you type leaves your PC."],
  ['are you gpt-4?', "No. I'm Tidewire, running on the tidewire model, which is built on Qwen 2.5 Coder (made by Alibaba). I'm not GPT-4 and I don't use OpenAI. Everything runs locally through Ollama."],
  ['are you chatgpt', "Nope. I'm Tidewire, on the tidewire model (built on Qwen 2.5 Coder), running locally through Ollama. ChatGPT is a different AI from OpenAI."],
  ['who made you', 'Tidewire is an open-source agent, and the model I run on is the tidewire model, built on Qwen 2.5 Coder, an open model from Alibaba. I run locally on your computer through Ollama.'],
  ['are you claude', "No, I'm Tidewire, running on the tidewire model (built on Qwen 2.5 Coder) through Ollama on your computer. Claude is Anthropic's AI, a different one."],
  ['what are you based on', 'Qwen 2.5 Coder, an open coding model from Alibaba. Tidewire packages it as the tidewire model and runs it locally through Ollama.'],
  ['τι μοντέλο είσαι;', 'Είμαι το Tidewire και τρέχω στο μοντέλο tidewire, που βασίζεται στο ανοιχτό Qwen 2.5 Coder της Alibaba. Τρέχει τοπικά στον υπολογιστή σου μέσω Ollama.'],
];

// ------------------------------------------------------------------ errors and small tasks
function recovery(ctx) {
  const out = [];
  out.push((u) => [
    { role: 'user', content: 'run hello.py' },
    ctx.assistantCalls(ctx.call('run_shell', { command: `python ${q(ctx.join(u, 'hello.py'))}` })),
    ctx.toolResult('run_shell', isWin(u) ? "python : The term 'python' is not recognized as the name of a cmdlet, function, script file, or operable program.\n[exit code 1]" : 'bash: python: command not found\n[exit code 127]'),
    ctx.assistantCalls(ctx.call('run_shell', { command: `${isWin(u) ? 'py' : 'python3'} ${q(ctx.join(u, 'hello.py'))}` })),
    ctx.toolResult('run_shell', 'Hello, world!\n[exit code 0]'),
    { role: 'assistant', content: `It printed "Hello, world!". (\`python\` isn't on your PATH, so I used \`${isWin(u) ? 'py' : 'python3'}\` instead.)` },
  ]);
  out.push((u) => [
    { role: 'user', content: 'what does notes.txt say' },
    ctx.assistantCalls(ctx.call('read_file', { path: 'notes.txt' })),
    ctx.toolResult('read_file', `Error: ENOENT: no such file or directory, open '${ctx.join(u, 'notes.txt')}'`),
    ...lsPair(ctx, ctx.join(u, 'Documents'), [['notes.txt', false], ['school', true]]),
    ctx.assistantCalls(ctx.call('read_file', { path: ctx.join(u, 'Documents', 'notes.txt') })),
    ctx.toolResult('read_file', '- buy milk\n- finish the arena map\n- call grandma on sunday'),
    { role: 'assistant', content: "It's in Documents. It says:\n- buy milk\n- finish the arena map\n- call grandma on sunday" },
  ]);
  for (const folder of ['Downloads', 'Desktop', 'Documents']) {
    out.push((u) => [
      { role: 'user', content: `what's in my ${folder.toLowerCase()}?` },
      ...lsPair(ctx, ctx.join(u, folder), [['crumbl', true], ['OllamaSetup.exe', false], ['song.mp3', false], ['school-project.docx', false]]),
      { role: 'assistant', content: `${folder} has:\n- crumbl/ (a folder)\n- OllamaSetup.exe\n- song.mp3\n- school-project.docx` },
    ]);
  }
  for (const [fact, say] of [
    ['I like dark mode websites', "Got it, I'll make your sites dark by default."],
    ['my name is Nick', "Nice to meet you, Nick. I'll remember that."],
    ['I use Windows and PowerShell', "Noted, I'll give you PowerShell commands."],
    ['always use a split top bar on my websites', "Will do: every site gets the split top bar from now on."],
  ]) {
    out.push(() => [
      { role: 'user', content: `remember ${fact}` },
      ctx.assistantCalls(ctx.call('remember', { fact })),
      ctx.toolResult('remember', 'Saved to memory.'),
      { role: 'assistant', content: say },
    ]);
  }
  out.push(() => [
    { role: 'user', content: 'what is on example.com' },
    ctx.assistantCalls(ctx.call('web_fetch', { url: 'https://example.com' })),
    ctx.toolResult('web_fetch', 'HTTP 200\nExample Domain\nThis domain is for use in illustrative examples in documents. You may use this domain in literature without prior coordination or asking for permission.'),
    { role: 'assistant', content: "It's a placeholder page called \"Example Domain\". It just says the domain is for use in examples and documentation." },
  ]);
  return out;
}

// ------------------------------------------------------------------ websites from skills
const DONE = [
  (where, used, files) => `Done! I built it from the ${used.join(', ')} skills.\n\nIt's in ${where}:\n${files.map((f) => '- ' + f).join('\n')}\n\nOpen index.html to see it, or say "open it" and I'll launch it.`,
  (where, used, files) => `Your site is ready in ${where} (${files.join(', ')}). I used the ${used.join(' + ')} skills, so the effects are tested code. Want me to open it?`,
];

function skillSites(ctx) {
  const out = [];
  let i = 0;
  for (const b of SKILL_BRIEFS) {
    for (const a of SKILL_ASKS) {
      if (a.needsTerminal && !b.terminal) continue;
      const k = i++;
      out.push((u) => {
        const colour = ACCENTS[k % ACCENTS.length];
        const { used, files } = composeSite(b, { ...a.opts, terminal: a.opts.terminal ? b.terminal : null, colour });
        const toDownloads = k % 3 === 0;
        const folderName = slug(b.name);
        const rel = toDownloads ? `Downloads/${folderName}` : folderName;
        const abs = toDownloads ? ctx.join(u, 'Downloads', folderName) : ctx.join(u, folderName);
        const ask = a.ask(b) + (toDownloads ? ', put it in my downloads' : '');
        const msgs = [
          { role: 'user', content: ask },
          ctx.assistantCalls(...used.map((n) => ctx.call('read_skill', { name: n }))),
          ...used.map((n) => ctx.toolResult('read_skill', skill(n).readme)),
          ctx.assistantCalls(...files.map(([f, c]) => ctx.call('write_file', { path: `${rel}/${f}`, content: c }))),
          ...files.map(([f]) => ctx.toolResult('write_file', `Wrote ${abs}${u.sep}${f}.`)),
        ];
        if (files.some(([f]) => f === 'script.js')) {
          msgs.push(ctx.assistantCalls(ctx.call('run_shell', { command: `node --check ${q(abs + u.sep + 'script.js')}` })));
          msgs.push(ctx.toolResult('run_shell', OK));
        }
        msgs.push({ role: 'assistant', content: ctx.pick(DONE)(abs, used, files.map(([f]) => f)) });
        if (k % 4 === 1) {
          msgs.push({ role: 'user', content: ctx.pick(['open it', 'yes open it', 'sure']) });
          msgs.push(ctx.assistantCalls(ctx.call('run_shell', { command: ctx.openCmd(u, abs + u.sep + 'index.html') })));
          msgs.push(ctx.toolResult('run_shell', OK));
          msgs.push({ role: 'assistant', content: 'Opened it in your browser. Tell me what you want changed.' });
        } else if (k % 4 === 2 && !toDownloads) {
          const dl = ctx.join(u, 'Downloads');
          msgs.push({ role: 'user', content: 'put the folder in my downloads' });
          msgs.push(ctx.assistantCalls(ctx.call('run_shell', { command: moveCmd(u, abs, dl) })));
          msgs.push(ctx.toolResult('run_shell', OK));
          msgs.push({ role: 'assistant', content: `Moved it. It's now at ${dl}${u.sep}${folderName}.` });
        }
        return msgs;
      });
    }
  }
  return out;
}

// ------------------------------------------------------------------ check, don't guess
function grounding(ctx) {
  const out = [];
  for (const [file, text, answer] of [
    ['package.json', '{\n  "name": "arena-site",\n  "version": "1.4.0",\n  "scripts": { "dev": "vite", "build": "vite build" }\n}', 'It\'s arena-site version 1.4.0. You can run `npm run dev` to start it or `npm run build` to build it.'],
    ['config.json', '{\n  "theme": "dark",\n  "port": 3000\n}', 'It sets the theme to dark and the port to 3000.'],
    ['todo.txt', '1. fix the jump bug\n2. add sound\n3. publish on friday', 'Three things: fix the jump bug, add sound, and publish on Friday.'],
  ]) {
    out.push(() => [
      { role: 'user', content: ctx.pick([`what's in ${file}?`, `what does my ${file} say`, `tell me what ${file} has`]) },
      ctx.assistantCalls(ctx.call('read_file', { path: file })),
      ctx.toolResult('read_file', text),
      { role: 'assistant', content: answer },
    ]);
  }
  out.push((u) => [
    { role: 'user', content: "what's the weather in Athens right now?" },
    ctx.assistantCalls(ctx.call('web_fetch', { url: 'https://wttr.in/Athens?format=3' })),
    ctx.toolResult('web_fetch', 'HTTP 200\nAthens: ☀️ +17°C'),
    { role: 'assistant', content: "It's sunny and 17°C in Athens right now (from wttr.in)." },
  ]);
  out.push(() => [
    { role: 'user', content: "what's the weather in Athens right now?" },
    ctx.assistantCalls(ctx.call('web_fetch', { url: 'https://wttr.in/Athens?format=3' })),
    ctx.toolResult('web_fetch', 'Error: fetch failed'),
    { role: 'assistant', content: "I couldn't reach the weather site just now, so I don't know. Want me to try again in a bit?" },
  ]);
  for (const [qq, a] of [
    ["what's my wifi password?", "I don't know it. I can't see your saved passwords. On Windows you can find it in Settings → Network & internet → Wi-Fi → your network → View Wi-Fi password."],
    ['what did we talk about yesterday?', "I don't remember earlier conversations unless something was saved to my memory, and there's nothing about yesterday in it. What were we working on?"],
    ['how many people use tidewire?', "I don't know. There's no number I can check from here."],
    ['does three.js have a THREE.Donut class?', "No, there's no THREE.Donut. A donut shape is THREE.TorusGeometry: new THREE.TorusGeometry(1, 0.4, 32, 100)."],
    ['is there a css property called text-glow?', "No, text-glow doesn't exist. For glowing text use text-shadow, for example: text-shadow: 0 0 12px #ff5a3c;"],
    ['what is the best gpu right now', "I can't say for sure what's newest today, because new cards come out after my training. If you want, I can look it up on the web."],
    ['did my build pass?', "I don't know yet: I haven't run it in this conversation. Want me to run the build now?"],
    ['what version of node do I have', null],
  ]) {
    if (a) out.push(() => [{ role: 'user', content: qq }, { role: 'assistant', content: a }]);
    else
      out.push(() => [
        { role: 'user', content: qq },
        ctx.assistantCalls(ctx.call('run_shell', { command: 'node --version' })),
        ctx.toolResult('run_shell', 'v22.12.0\n[exit code 0]'),
        { role: 'assistant', content: 'You have Node.js v22.12.0.' },
      ]);
  }
  return out;
}

// ------------------------------------------------------------------ editing a skill site
const COLOUR_ASKS = [
  ['blue', 'make the accent blue'],
  ['green', 'change the main colour to green'],
  ['purple', 'can you make it purple instead'],
  ['pink', 'switch the accent colour to pink'],
  ['teal', 'use teal for the buttons and highlights'],
];
function siteEdits(ctx) {
  const out = [];
  SKILL_BRIEFS.forEach((b, i) => {
    const [want, ask] = COLOUR_ASKS[i % COLOUR_ASKS.length];
    const from = ACCENTS.find((c) => c.name !== want && c.name === ACCENTS[(i + 2) % ACCENTS.length].name) || ACCENTS[0];
    const to = ACCENTS.find((c) => c.name === want);
    const opts = { topbar: i % 2 === 0, hero: i % 3 === 0 ? 'voxel-wave' : null };
    const before = composeSite(b, { ...opts, colour: from }).files.find(([f]) => f === 'styles.css')[1];
    const after = composeSite(b, { ...opts, colour: to }).files.find(([f]) => f === 'styles.css')[1];
    const folder = slug(b.name);
    out.push((u) => {
      const p = `${folder}/styles.css`;
      return [
        { role: 'user', content: `${ask} on the ${b.name} site` },
        ctx.assistantCalls(ctx.call('read_file', { path: p })),
        ctx.toolResult('read_file', before),
        ctx.assistantCalls(ctx.call('write_file', { path: p, content: after })),
        ctx.toolResult('write_file', `Wrote ${ctx.join(u, folder, 'styles.css')} (previous version backed up).`),
        { role: 'assistant', content: `Done: I changed --accent to ${to.accent} (${want}) in styles.css, so the buttons, links and highlights are ${want} now. Refresh the page to see it. The old version is backed up if you want it back.` },
      ];
    });
  });
  return out;
}

// ------------------------------------------------------------------ small programs: write, run, fix
const PROGRAMS = [
  { ask: 'make a python script that rolls two dice', file: 'dice.py', lang: 'py', code: 'import random\n\na = random.randint(1, 6)\nb = random.randint(1, 6)\nprint(f"You rolled {a} and {b} (total {a + b})")\n', out: 'You rolled 4 and 6 (total 10)' },
  { ask: 'write a python password generator, 16 characters', file: 'password.py', lang: 'py', code: 'import secrets\nimport string\n\nchars = string.ascii_letters + string.digits + "!@#$%^&*"\nprint("".join(secrets.choice(chars) for _ in range(16)))\n', out: 'k7#Qz!p2LmX9@vRt' },
  { ask: 'make a node script that counts the words in notes.txt', file: 'count-words.js', lang: 'js', code: "const fs = require('fs');\n\nconst text = fs.readFileSync('notes.txt', 'utf8');\nconst words = text.split(/\\s+/).filter(Boolean);\nconsole.log(`${words.length} words`);\n", out: '128 words' },
  { ask: 'python script that prints the times table for 7', file: 'times7.py', lang: 'py', code: 'for i in range(1, 11):\n    print(f"7 x {i} = {7 * i}")\n', out: '7 x 1 = 7\n7 x 2 = 14\n7 x 3 = 21\n7 x 4 = 28\n7 x 5 = 35\n7 x 6 = 42\n7 x 7 = 49\n7 x 8 = 56\n7 x 9 = 63\n7 x 10 = 70' },
  { ask: 'make a js script that prints today\'s date nicely', file: 'today.js', lang: 'js', code: "const d = new Date();\nconsole.log(d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }));\n", out: 'Saturday, 5 December 2026' },
  { ask: 'write a python number guessing game', file: 'guess.py', lang: 'py', code: 'import random\n\nsecret = random.randint(1, 100)\nprint("I picked a number from 1 to 100.")\nwhile True:\n    guess = int(input("Your guess: "))\n    if guess < secret:\n        print("Higher!")\n    elif guess > secret:\n        print("Lower!")\n    else:\n        print("You got it!")\n        break\n', out: null },
  { ask: 'make a node script that lists the 5 biggest files in this folder', file: 'biggest.js', lang: 'js', code: "const fs = require('fs');\n\nconst files = fs.readdirSync('.', { withFileTypes: true })\n  .filter((d) => d.isFile())\n  .map((d) => ({ name: d.name, size: fs.statSync(d.name).size }))\n  .sort((a, b) => b.size - a.size)\n  .slice(0, 5);\nfor (const f of files) console.log(`${(f.size / 1024).toFixed(1)} KB  ${f.name}`);\n", out: '5120.0 KB  video.mp4\n812.4 KB  photo.jpg\n96.0 KB  notes.pdf\n12.3 KB  index.html\n4.1 KB  styles.css' },
];
const BROKEN = [
  { ask: 'run tip.py', file: 'tip.py', bad: 'bill = float(input("Bill: "))\ntip = bill * 0.15\nprint("Tip: " + tip)\n', err: 'Traceback (most recent call last):\n  File "tip.py", line 3, in <module>\n    print("Tip: " + tip)\nTypeError: can only concatenate str (not "float") to str', good: 'bill = float(input("Bill: "))\ntip = bill * 0.15\nprint(f"Tip: {tip:.2f}")\n', why: 'it tried to add a number to text', lang: 'py' },
  { ask: 'my greet.js crashes, fix it', file: 'greet.js', bad: "const names = ['Ana', 'Ben', 'Cleo'];\nfor (let i = 0; i <= names.length; i++) {\n  console.log('Hi ' + names[i].toUpperCase());\n}\n", err: "TypeError: Cannot read properties of undefined (reading 'toUpperCase')\n    at Object.<anonymous> (greet.js:3:33)", good: "const names = ['Ana', 'Ben', 'Cleo'];\nfor (let i = 0; i < names.length; i++) {\n  console.log('Hi ' + names[i].toUpperCase());\n}\n", why: 'the loop went one past the end of the list (<= instead of <)', lang: 'js', out: 'Hi ANA\nHi BEN\nHi CLEO' },
  { ask: 'fix average.py, it gives an error', file: 'average.py', bad: 'nums = [4, 8, 15, 16, 23, 42]\nprint("Average:", sum(nums) / len(num))\n', err: 'Traceback (most recent call last):\n  File "average.py", line 2, in <module>\n    print("Average:", sum(nums) / len(num))\nNameError: name \'num\' is not defined. Did you mean: \'nums\'?', good: 'nums = [4, 8, 15, 16, 23, 42]\nprint("Average:", sum(nums) / len(nums))\n', why: 'there was a typo: len(num) instead of len(nums)', lang: 'py', out: 'Average: 18.0' },
];
function programs(ctx) {
  const out = [];
  const runCmd = (u, file, lang) => (lang === 'py' ? `${isWin(u) ? 'py' : 'python3'} ${q(ctx.join(u, file))}` : `node ${q(ctx.join(u, file))}`);
  for (const p of PROGRAMS) {
    out.push((u) => {
      const msgs = [
        { role: 'user', content: p.ask },
        ctx.assistantCalls(ctx.call('write_file', { path: p.file, content: p.code })),
        ctx.toolResult('write_file', `Wrote ${ctx.join(u, p.file)}.`),
      ];
      if (p.out) {
        msgs.push(ctx.assistantCalls(ctx.call('run_shell', { command: runCmd(u, p.file, p.lang) })));
        msgs.push(ctx.toolResult('run_shell', `${p.out}\n[exit code 0]`));
        msgs.push({ role: 'assistant', content: `Made ${p.file} and ran it. It printed:\n\n${p.out}\n\nRun it again with \`${runCmd(u, p.file, p.lang)}\`.` });
      } else {
        msgs.push({ role: 'assistant', content: `Made ${p.file}. It asks you for input, so run it yourself in a terminal: \`${runCmd(u, p.file, p.lang)}\`.` });
      }
      return msgs;
    });
  }
  for (const b of BROKEN) {
    out.push((u) => [
      { role: 'user', content: b.ask },
      ctx.assistantCalls(ctx.call('read_file', { path: b.file })),
      ctx.toolResult('read_file', b.bad),
      ...(b.out
        ? [ctx.assistantCalls(ctx.call('run_shell', { command: runCmd(u, b.file, b.lang) })), ctx.toolResult('run_shell', `${b.err}\n[exit code 1]`)]
        : []),
      ctx.assistantCalls(ctx.call('write_file', { path: b.file, content: b.good })),
      ctx.toolResult('write_file', `Wrote ${ctx.join(u, b.file)} (previous version backed up).`),
      ...(b.out
        ? [ctx.assistantCalls(ctx.call('run_shell', { command: runCmd(u, b.file, b.lang) })), ctx.toolResult('run_shell', `${b.out}\n[exit code 0]`)]
        : []),
      { role: 'assistant', content: `Fixed it: ${b.why}.${b.out ? ` It runs now and prints:\n\n${b.out}` : ' Run it again and it should work.'}` },
    ]);
  }
  return out;
}

export function AGENTIC(ctx) {
  return [...fileOps(ctx), ...madeUpTools(ctx), ...honesty(ctx), ...recovery(ctx), ...grounding(ctx), ...grounding(ctx), ...siteEdits(ctx), ...programs(ctx), ...programs(ctx)];
}
export function IDENTITY_QA() {
  return IDENTITY.map(([q2, a]) => () => [{ role: 'user', content: q2 }, { role: 'assistant', content: a }]);
}
export function SKILL_SITES(ctx) {
  return skillSites(ctx);
}
