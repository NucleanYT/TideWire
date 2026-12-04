// Builds training/tidewire-coder.jsonl: conversations that teach the tidewire model to be a
// coding + website agent. Run: node training/make-dataset.mjs
// Each line: { "messages": [...], "tools": [...] } in the Hugging Face chat format that Qwen 2.5 uses.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { systemPrompt } from '../src/agent.js';
import { makeToolDefs, toolSchemas, skillList } from '../src/tools.js';
import { SITE_TYPES, PALETTES } from './sites.mjs';
import { QA, PERSONA, BUGFIX, MISC } from './conversations.mjs';
import { AGENTIC, IDENTITY_QA, SKILL_SITES } from './agentic.mjs';

const OUT = fileURLToPath(new URL('./tidewire-coder.jsonl', import.meta.url));

// deterministic random so the dataset is reproducible
let seed = 20261202;
const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const pick = (a) => a[Math.floor(rand() * a.length)];

const USERS = [
  { os: 'Windows', home: 'C:\\Users\\alex', host: 'DESKTOP-7Q2M', sep: '\\' },
  { os: 'Windows', home: 'C:\\Users\\maria', host: 'GAMING-PC', sep: '\\' },
  { os: 'Windows', home: 'C:\\Users\\nikos', host: 'PROART', sep: '\\' },
  { os: 'Linux', home: '/home/sam', host: 'archbox', sep: '/' },
  { os: 'Linux', home: '/home/lena', host: 'thinkpad', sep: '/' },
  { os: 'macOS', home: '/Users/jordan', host: 'MacBook-Air', sep: '/' },
];
const DATES = ['Mon Mar 02 2026', 'Fri Jun 12 2026', 'Wed Sep 23 2026', 'Sun Nov 08 2026', 'Tue Dec 01 2026'];

// the built-in skills, as the real system prompt lists them (only the ones shipped with Tidewire)
const SKILLS = skillList().filter((s) => s.builtin);
function env(u, withSkills = false) {
  return { osName: u.os, hostname: u.host, workdir: u.home, date: pick(DATES), memory: '', skills: withSkills ? SKILLS : [] };
}
const cfgFor = () => ({ assistantName: 'Tidewire', workdir: '~', model: { provider: 'ollama', name: 'tidewire' } });
const toolsFor = (u) => toolSchemas(makeToolDefs(u.os === 'Windows'));
const join = (u, ...parts) => [u.home, ...parts].join(u.sep);
const openCmd = (u, file) => (u.os === 'Windows' ? `Start-Process "${file}"` : u.os === 'macOS' ? `open "${file}"` : `xdg-open "${file}"`);

let callId = 0;
const call = (name, args) => ({ type: 'function', function: { name, arguments: args } });
const assistantCalls = (...calls) => ({ role: 'assistant', content: '', tool_calls: calls });
const toolResult = (name, content) => ({ role: 'tool', name, content });

// ------------------------------------------------------------------ website briefs
const BRIEFS = {
  landing: [
    { name: 'Nimbus', headline: 'Cloud backups that just work', tagline: 'Set it once and forget it. Nimbus quietly backs up your files every hour.', cta: 'Start free', features: [['Hourly backups', 'Every change saved, automatically.'], ['End-to-end encrypted', 'Only you can read your files.'], ['Restore anything', 'Roll back any file to any day.']], ask: ['make a landing page for my startup Nimbus, it does cloud backups', 'I need a website for Nimbus, a cloud backup app. Dark theme please'] },
    { name: 'Pixelforge', headline: 'Make pixel art in your browser', tagline: 'Layers, animation and export to PNG or GIF. Free forever.', cta: 'Open the editor', features: [['Layers', 'Stack and blend like a pro.'], ['Animation', 'Frame by frame, with onion skin.'], ['Export', 'PNG, GIF and sprite sheets.']], ask: ['build a landing page for a pixel art app called Pixelforge', 'make me a cool site for Pixelforge (a pixel art editor), with some 3D'] },
    { name: 'Orbit Bot', headline: 'The Discord bot your server deserves', tagline: 'Moderation, music and mini-games in one bot. Add it in ten seconds.', cta: 'Add to Discord', features: [['Auto-mod', 'Stops spam and raids before they start.'], ['Music', 'Queue songs with one command.'], ['Mini-games', 'Trivia, XP and leaderboards.']], ask: ['website for my discord bot Orbit Bot', 'can you make a landing page for Orbit Bot? its a discord bot with moderation, music and games'] },
    { name: 'Brewlab', headline: 'Coffee, roasted this week', tagline: 'Small-batch beans delivered to your door, fresh every Friday.', cta: 'Subscribe', features: [['Fresh roast', 'Roasted within 7 days of shipping.'], ['Pick your taste', 'Fruity, nutty or chocolatey.'], ['Pause anytime', 'No contracts, no fuss.']], ask: ['make a website for Brewlab, a coffee subscription', 'I want a landing page for my coffee brand Brewlab, light colours'] },
    { name: 'Lumen Notes', headline: 'Notes that think with you', tagline: 'Write in markdown, link ideas together and find anything instantly.', cta: 'Get Lumen', features: [['Markdown', 'Fast, clean writing.'], ['Backlinks', 'See how ideas connect.'], ['Offline', 'Works without internet.']], ask: ['landing page for a notes app named Lumen Notes', 'build a modern site for Lumen Notes with a split top bar'] },
    { name: 'Vortex Studio', headline: 'We build games people remember', tagline: 'An indie studio making fast, weird and colourful games.', cta: 'Join the playtest', features: [['Arena Rush', 'Our fast-paced arena brawler.'], ['Open playtests', 'Play before anyone else.'], ['Devlogs', 'See how our games are made.']], ask: ['make a website for my game studio Vortex Studio with a 3D effect', 'website for Vortex Studio, an indie game studio. make it look sick'] },
  ],
  portfolio: [
    { name: 'Maya Chen', person: 'Maya', headline: 'I design friendly apps and websites.', about: 'I am a product designer who loves clean layouts, bold colour and tiny details that make people smile.', projects: [['Rideshare app', 'Booking flow redesign, 30% faster.'], ['Plant shop', 'Brand and online store.'], ['Recipe site', 'Search that finds dinner in seconds.']], ask: ['make a portfolio website for me, my name is Maya Chen and I am a designer'] },
    { name: 'Leo Park', person: 'Leo', headline: 'Frontend developer who loves motion.', about: 'I build fast, accessible interfaces with JavaScript and a lot of attention to animation.', projects: [['Weather widget', 'Real-time forecasts with smooth transitions.'], ['Music visualiser', 'Canvas art that dances to sound.'], ['Dashboard kit', 'Charts and cards for admin panels.']], ask: ['portfolio site for Leo Park, frontend dev', 'I need a portfolio. Name: Leo Park. I do frontend and animations'] },
    { name: 'Sofia Ruiz', person: 'Sofia', headline: 'Photographer and visual storyteller.', about: 'I shoot people, places and the quiet moments in between, mostly on film.', projects: [['Lisbon at dawn', 'A city before it wakes up.'], ['Studio portraits', 'Musicians and their instruments.'], ['Coastline', 'A year of the same beach.']], ask: ['create a portfolio page for a photographer called Sofia Ruiz'] },
    { name: 'Nick Dev', person: 'Nick', headline: 'I make Roblox games and websites.', about: 'Scripter and builder. I make arena games, simulators and the websites that go with them.', projects: [['Arena game', 'Fast PvP with custom weapons.'], ['Tycoon', 'A factory tycoon with 40 upgrades.'], ['Game website', 'Landing page with a 3D logo.']], ask: ['make me a portfolio site, I make roblox games. call me Nick Dev', 'portfolio for my roblox dev stuff, name Nick Dev, dark mode'] },
  ],
  menuSite: [
    { name: 'Olive & Thyme', tagline: 'Mediterranean kitchen', address: '12 Harbour Street', hours: '12:00–23:00', items: [['starters', 'Hummus', '€6', 'Chickpeas, tahini, warm pita.'], ['starters', 'Halloumi', '€8', 'Grilled with honey and sesame.'], ['mains', 'Moussaka', '€14', 'Aubergine, lamb and béchamel.'], ['mains', 'Grilled octopus', '€18', 'With fava and capers.'], ['desserts', 'Baklava', '€5', 'Walnuts, honey, filo.']], ask: ['make a menu website for my restaurant Olive & Thyme', 'restaurant site with a menu I can filter, its called Olive & Thyme'] },
    { name: 'Bun Bros', tagline: 'Smash burgers since 2019', address: '88 Market Lane', hours: '11:00–01:00', items: [['burgers', 'Classic smash', '$9', 'Double patty, cheese, pickles.'], ['burgers', 'Spicy smash', '$10', 'Jalapeños and chilli mayo.'], ['sides', 'Fries', '$4', 'Crispy and salty.'], ['sides', 'Onion rings', '$5', 'Beer batter.'], ['drinks', 'Milkshake', '$6', 'Vanilla, chocolate or strawberry.']], ask: ['website for a burger place called Bun Bros with the menu', 'can you make a menu page for Bun Bros burgers'] },
    { name: 'Sakura Sushi', tagline: 'Fresh sushi, made to order', address: '5 Cherry Avenue', hours: '17:00–23:00', items: [['rolls', 'California roll', '£7', 'Crab, avocado, cucumber.'], ['rolls', 'Dragon roll', '£11', 'Eel, avocado, tobiko.'], ['nigiri', 'Salmon nigiri', '£5', 'Two pieces.'], ['nigiri', 'Tuna nigiri', '£6', 'Two pieces.'], ['drinks', 'Matcha', '£3', 'Hot or iced.']], ask: ['make a sushi restaurant website, name Sakura Sushi, with filters for the menu'] },
  ],
  todo: [
    { name: 'Today', placeholder: 'What do you need to do?', key: 'today-tasks', ask: ['make a todo app', 'build me a simple to do list website that saves my tasks'] },
    { name: 'Homework', placeholder: 'Add homework…', key: 'homework-tasks', ask: ['can you make a homework tracker web app where I can tick things off'] },
    { name: 'Shopping list', placeholder: 'Add an item…', key: 'shopping-items', ask: ['make a shopping list app in html'] },
    { name: 'Game ideas', placeholder: 'New game idea…', key: 'game-ideas', ask: ['I want a little web app to save my game ideas, like a todo list'] },
  ],
  calculator: [
    { name: 'Calculator', ask: ['make a calculator website', 'build a calculator in html css js that works with the keyboard too'] },
    { name: 'Calc', ask: ['can you code a calculator app for the browser'] },
  ],
  countdown: [
    { name: 'Countdown', headline: 'Summer holidays in', done: 'School’s out! 🎉', days: 40, ask: ['make a countdown website to the summer holidays'] },
    { name: 'Launch countdown', headline: 'Launch day in', done: 'We are live!', days: 14, ask: ['countdown page for my game launch, I want to pick the date'] },
    { name: 'Birthday', headline: 'My birthday in', done: 'Happy birthday!', days: 90, ask: ['make a birthday countdown site'] },
  ],
  quiz: [
    { name: 'Space quiz', questions: [{ q: 'Which planet is the largest?', options: ['Earth', 'Jupiter', 'Saturn', 'Neptune'], answer: 1 }, { q: 'What is closest to the Sun?', options: ['Venus', 'Mars', 'Mercury', 'Earth'], answer: 2 }, { q: 'How many moons does Mars have?', options: ['None', 'One', 'Two', 'Four'], answer: 2 }, { q: 'What is a light-year?', options: ['A unit of time', 'A unit of distance', 'A star type', 'A galaxy'], answer: 1 }], ask: ['make a space quiz website', 'build a quiz game about space with 4 questions'] },
    { name: 'JavaScript quiz', questions: [{ q: 'Which keyword declares a constant?', options: ['var', 'let', 'const', 'static'], answer: 2 }, { q: 'What does [] == false give?', options: ['true', 'false', 'error', 'undefined'], answer: 0 }, { q: 'Which method adds to the end of an array?', options: ['push', 'shift', 'pop', 'concat'], answer: 0 }, { q: 'typeof null is…', options: ['"null"', '"object"', '"undefined"', '"number"'], answer: 1 }], ask: ['make a javascript quiz to test my friends', 'quiz website about JS basics please'] },
    { name: 'Gaming quiz', questions: [{ q: 'Which company makes the PlayStation?', options: ['Nintendo', 'Sony', 'Microsoft', 'Sega'], answer: 1 }, { q: 'What language are Roblox scripts written in?', options: ['Python', 'C#', 'Lua', 'Java'], answer: 2 }, { q: 'In Minecraft, what do you need to make a Nether portal?', options: ['Obsidian', 'Diamond', 'Gold', 'Glass'], answer: 0 }], ask: ['make a gaming trivia quiz site'] },
  ],
  weather: [
    { name: 'Weather', city: 'Athens', ask: ['make a weather website that shows real weather', 'build a weather app with real data, default to Athens'] },
    { name: 'Skycast', city: 'London', ask: ['weather app in html js using a free api with no key, for London'] },
    { name: 'Forecast', city: 'Tokyo', ask: ['can you make a weather page for Tokyo with a 3 day forecast'] },
  ],
  password: [
    { name: 'Password generator', ask: ['make a password generator website', 'build a secure password generator with a copy button'] },
    { name: 'KeyGen', ask: ['I need a password maker in the browser with length slider'] },
  ],
  gallery: [
    { name: 'Gallery', tagline: 'Colour studies, 2026', hue: 200, captions: ['Glacier', 'Lagoon', 'Dusk', 'Aurora', 'Tide'], ask: ['make an image gallery website with a lightbox'] },
    { name: 'Sunset collection', tagline: 'Nine skies at golden hour', hue: 10, captions: ['Ember', 'Peach', 'Rose', 'Amber', 'Flame'], ask: ['gallery page with big preview when you click, sunset colours'] },
  ],
  pricing: [
    { name: 'Nimbus', plans: [['Free', '$0', ['5 GB storage', 'Daily backups']], ['Pro', '$9', ['500 GB storage', 'Hourly backups', 'Priority support']], ['Team', '$29', ['5 TB storage', 'Admin panel', 'SSO']]], ask: ['make a pricing page for Nimbus with monthly and yearly toggle'] },
    { name: 'Orbit Bot', plans: [['Basic', '$0', ['Moderation', '1 server']], ['Plus', '$4', ['Music', '5 servers', 'Custom prefix']], ['Ultra', '$12', ['Everything', 'Unlimited servers', 'Analytics']]], ask: ['pricing page for my discord bot Orbit Bot, 3 plans'] },
  ],
};

const slug = (s) => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const DONE_LINES = [
  (folder, what) => `Done! I built ${what}.\n\nIt's in ${folder}:\n- index.html\n- styles.css\n- script.js\n\nNo build step, just open index.html in your browser. Want me to open it for you?`,
  (folder, what) => `Your site is ready: ${what}.\n\nFiles are in ${folder} (index.html, styles.css, script.js). It works on phones too. Should I open it in your browser?`,
  (folder, what) => `Built it. You've got ${what}.\n\nFolder: ${folder}\nOpen index.html to see it, or say "open it" and I'll launch it for you.`,
];

const FONTS = [
  { family: 'Inter', css: "'Inter', system-ui, sans-serif", url: 'Inter:wght@400;600;800' },
  { family: 'Space Grotesk', css: "'Space Grotesk', system-ui, sans-serif", url: 'Space+Grotesk:wght@400;600;700' },
  { family: 'Outfit', css: "'Outfit', system-ui, sans-serif", url: 'Outfit:wght@400;600;800' },
  { family: 'DM Sans', css: "'DM Sans', system-ui, sans-serif", url: 'DM+Sans:wght@400;600;800' },
];
const EDITS = [
  { ask: 'make it light mode', want: (p) => !p.dark, say: 'switched it to a light theme' },
  { ask: 'can you make it dark mode instead', want: (p) => p.dark, say: 'switched it to a dark theme' },
  { ask: 'change the main colour to purple', want: (p) => p.name === 'grape', say: 'made the accent colour purple' },
  { ask: 'make the colours more blue', want: (p) => p.name === 'ocean', say: 'changed the colours to a blue ocean palette' },
  { ask: 'i want it green', want: (p) => p.name === 'forest' || p.name === 'lime', say: 'changed the colour scheme to green' },
  { ask: 'make it black and white, more minimal', want: (p) => p.name === 'mono', say: 'made it black and white' },
];

function siteConversations() {
  const out = [];
  for (const [type, briefs] of Object.entries(BRIEFS)) {
    for (const brief of briefs) {
      for (const ask of brief.ask) {
        const u = pick(USERS);
        const pal = /dark/i.test(ask) ? pick(PALETTES.filter((p) => p.dark)) : /light/i.test(ask) ? pick(PALETTES.filter((p) => !p.dark)) : pick(PALETTES);
        const font = pick(FONTS);
        const site = SITE_TYPES[type](brief, pal, font);
        const folderName = slug(brief.name) + (type === 'pricing' ? '-pricing' : type === 'menuSite' ? '-menu' : '');
        const folder = join(u, folderName);
        const files = [['index.html', site.html], ['styles.css', site.css], ['script.js', site.js]];
        const msgs = [
          { role: 'system', content: systemPrompt(cfgFor(), false, env(u)) },
          { role: 'user', content: ask },
          assistantCalls(...files.map(([n, c]) => call('write_file', { path: `${folderName}/${n}`, content: c }))),
          ...files.map(([n]) => toolResult('write_file', `Wrote ${folder}${u.sep}${n}.`)),
          assistantCalls(call('run_shell', { command: `node --check "${folder}${u.sep}script.js"` })),
          toolResult('run_shell', '(no output)\n[exit code 0]'),
        ];
        msgs.push({ role: 'assistant', content: pick(DONE_LINES)(folder, site.what) });
        const roll = rand();
        if (roll < 0.35) {
          // follow-up edit: read the stylesheet, rewrite it with a new palette
          const edit = pick(EDITS.filter((e) => !e.want(pal)));
          const next = pick(PALETTES.filter((p) => edit.want(p) && p !== pal));
          const css2 = SITE_TYPES[type](brief, next, font).css;
          const cssPath = `${folderName}/styles.css`;
          msgs.push({ role: 'user', content: edit.ask });
          msgs.push(assistantCalls(call('read_file', { path: cssPath })));
          msgs.push(toolResult('read_file', site.css));
          msgs.push(assistantCalls(call('write_file', { path: cssPath, content: css2 })));
          msgs.push(toolResult('write_file', `Wrote ${folder}${u.sep}styles.css (previous version backed up).`));
          msgs.push({ role: 'assistant', content: pick([
            `Done, I ${edit.say}. Only styles.css changed, so just refresh the page.`,
            `I ${edit.say} by updating the colour variables in styles.css. Refresh the page to see it. The old version is backed up if you want it back.`,
          ]) });
        } else if (roll < 0.65) {
          const index = `${folder}${u.sep}index.html`;
          msgs.push({ role: 'user', content: pick(['yes open it', 'open it', 'yes please', 'sure', 'yeah']) });
          msgs.push(assistantCalls(call('run_shell', { command: openCmd(u, index) })));
          msgs.push(toolResult('run_shell', '(no output)\n[exit code 0]'));
          msgs.push({ role: 'assistant', content: pick(['Opened it in your browser. Tell me what you want changed.', 'It should be open in your browser now. Want any changes?', 'Opened! Let me know if you want different colours, more sections or anything else.']) });
        }
        out.push({ messages: msgs, tools: toolsFor(u) });
      }
    }
  }
  return out;
}

function wrap(convs, withTools = true, withSkills = true) {
  return convs.map((c) => {
    const u = pick(USERS);
    const msgs = c(u);
    return { messages: [{ role: 'system', content: systemPrompt(cfgFor(), !withTools, env(u, withSkills)) }, ...msgs], tools: withTools ? toolsFor(u) : undefined };
  });
}

// ------------------------------------------------------------------ build
const ctx = { call, assistantCalls, toolResult, join, openCmd, pick };
const all = [
  ...siteConversations(),
  ...wrap(SKILL_SITES(ctx)),
  ...wrap(AGENTIC(ctx)),
  ...wrap(IDENTITY_QA(ctx)),
  ...wrap(IDENTITY_QA(ctx)),
  ...wrap(BUGFIX(ctx)),
  ...wrap(MISC(ctx)),
  ...wrap(PERSONA(ctx)),
  ...wrap(QA(ctx)),
];

// keep conversations short enough for training (MAX_SEQ in the notebook is 14336 tokens), and keep
// only every other long one so training stays around an hour on a free T4
const rawTokens = (x) => {
  let n = JSON.stringify(x.tools || []).length;
  for (const m of x.messages) {
    n += (m.content || '').length;
    for (const tc of m.tool_calls || []) n += JSON.stringify(tc.function).length;
  }
  return n / 3.2;
};
let longSeen = 0;
const before = all.length;
for (let i = 0; i < all.length; i++) {
  const t = rawTokens(all[i]);
  if (t > 13500 || (t > 11000 && longSeen++ % 2 === 1)) all.splice(i--, 1);
}
if (before > all.length) console.log(`left out ${before - all.length} of the longest conversations`);

// shuffle
for (let i = all.length - 1; i > 0; i--) {
  const j = Math.floor(rand() * (i + 1));
  [all[i], all[j]] = [all[j], all[i]];
}

fs.writeFileSync(OUT, all.map((x) => JSON.stringify(x.tools ? x : { messages: x.messages })).join('\n') + '\n');
const chars = all.reduce((n, x) => n + JSON.stringify(x).length, 0);
console.log(`${all.length} conversations, ~${Math.round(chars / 3.6 / 1000)}k tokens → ${OUT}`);
