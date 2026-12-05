// Websites built the way Tidewire's system prompt asks: start from the site-starter skill and copy
// the code of the skills that fit (split top bar, 3D effects, tilt cards, typing terminal), changing
// only text, links and colours. Used to teach the model the read_skill → write_file workflow.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SK = fileURLToPath(new URL('../skills/', import.meta.url));
const read = (name, file) => {
  try {
    return fs.readFileSync(path.join(SK, name, file), 'utf8').trim();
  } catch {
    return '';
  }
};
export const skill = (name) => ({ name, html: read(name, 'snippet.html'), css: read(name, 'snippet.css'), js: read(name, 'snippet.js'), readme: read(name, 'README.md') });

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const ACCENTS = [
  { name: 'orange', accent: '#ff5a3c', on: '#111111' },
  { name: 'blue', accent: '#3d8bff', on: '#ffffff' },
  { name: 'purple', accent: '#9b6bff', on: '#ffffff' },
  { name: 'green', accent: '#2fd38a', on: '#0b1a12' },
  { name: 'pink', accent: '#ff4f9a', on: '#ffffff' },
  { name: 'yellow', accent: '#ffcc33', on: '#1a1400' },
  { name: 'teal', accent: '#22c3c3', on: '#041414' },
];
const LIGHT = { '--bg': '#fafaf9', '--surface': '#ffffff', '--text': '#111113', '--mute': '#5b5b62', '--line': 'rgba(0, 0, 0, 0.1)', '--glass': 'rgba(255, 255, 255, 0.7)' };

/** Starter CSS with the colours changed (only the :root variables, as the skill says). */
function starterCss(colour, light) {
  let css = skill('site-starter').css;
  css = css.replace(/--accent: [^;]+;/, `--accent: ${colour.accent};`).replace(/--on-accent: [^;]+;/, `--on-accent: ${colour.on};`);
  if (light) for (const [k, v] of Object.entries(LIGHT)) css = css.replace(new RegExp(`${k}: [^;]+;`), `${k}: ${v};`);
  return css;
}

/**
 * brief: { name, headline, tagline, cta, features: [[title, text] ×3], about, contact }
 * opts: { topbar, hero: 'ascii-3d'|'voxel-wave'|'three-js-hero'|'css-3d-cube'|null, shape, tilt, terminal: [[type, text]…]|null, colour, light }
 * Returns the three files and the skills it used, in the order they should be read.
 */
export function composeSite(brief, opts) {
  const used = ['site-starter'];
  if (opts.topbar) used.push('split-top-bar');
  if (opts.hero) used.push(opts.hero);
  if (opts.tilt) used.push('tilt-cards');
  if (opts.terminal) used.push('typing-terminal');

  const links = [['features', 'Features'], ...(opts.terminal ? [['how', 'How it works']] : []), ['about', 'About'], ['contact', 'Contact']];
  const topbar = opts.topbar
    ? `<header class="topbar">
  <a class="topbar-pill topbar-brand" href="#top"><span class="topbar-logo" aria-hidden="true">◆</span>${esc(brief.name)}</a>
  <nav class="topbar-pill topbar-links" id="topbar-links" aria-label="Main">
${links.map(([id, label]) => `    <a href="#${id}">${label}</a>`).join('\n')}
  </nav>
  <div class="topbar-pill topbar-actions">
    <a class="topbar-ghost" href="#about">About</a>
    <a class="topbar-cta" href="#contact">${esc(brief.cta)}</a>
    <button class="topbar-menu" type="button" aria-label="Open menu" aria-expanded="false" aria-controls="topbar-links">☰</button>
  </div>
</header>
`
    : '';

  let visual = '';
  if (opts.hero === 'ascii-3d') visual = `<div class="ascii3d" data-shape="${opts.shape || 'knot'}" aria-hidden="true"><canvas></canvas></div>`;
  else if (opts.hero) visual = skill(opts.hero).html;

  const cards = opts.tilt
    ? `<div class="tilt-grid">
${brief.features
  .map(([t, d], i) => `      <article class="tilt-card reveal"${i ? ` style="--delay: ${i * 120}ms"` : ''}>
        <span class="tilt-icon" aria-hidden="true">${['◆', '●', '▲'][i % 3]}</span>
        <h3>${esc(t)}</h3>
        <p>${esc(d)}</p>
      </article>`)
  .join('\n')}
    </div>`
    : `<div class="card-grid">
${brief.features.map(([t, d]) => `      <article class="card"><h3 class="card-title">${esc(t)}</h3><p class="card-text">${esc(d)}</p></article>`).join('\n')}
    </div>`;

  const terminal = opts.terminal
    ? `
  <section class="section" id="how">
    <h2 class="section-title">How it works</h2>
    <p class="section-lede">${esc(brief.howLede || 'Up and running in a minute.')}</p>
    <div class="term">
      <div class="term-bar"><span class="term-dot"></span><span class="term-dot"></span><span class="term-dot"></span><span class="term-title">terminal</span></div>
      <ol class="term-lines">
${opts.terminal.map(([type, text]) => `        <li data-type="${type}">${esc(text)}</li>`).join('\n')}
      </ol>
      <button class="term-replay" type="button">Replay</button>
    </div>
  </section>
`
    : '';

  const usesThree = opts.hero === 'three-js-hero';
  const js = used.map((n) => skill(n).js).filter(Boolean).join('\n\n');
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(brief.name)}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&family=Geist+Mono:wght@400;500&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="styles.css">
</head>
<body>
${topbar}<main class="wrap">
  <section class="hero" id="top"${visual ? '' : ' style="grid-template-columns: 1fr"'}>
    <div>
      <h1 class="hero-title">${esc(brief.headline)}</h1>
      <p class="hero-lede">${esc(brief.tagline)}</p>
      <div class="hero-actions">
        <a class="btn" href="#contact">${esc(brief.cta)}</a>
        <a class="btn btn-ghost" href="#features">Learn more</a>
      </div>
    </div>${visual ? `\n    <div>\n      ${visual.split('\n').join('\n      ')}\n    </div>` : ''}
  </section>

  <section class="section" id="features">
    <h2 class="section-title">${esc(brief.featuresTitle || 'Why ' + brief.name)}</h2>
    <p class="section-lede">${esc(brief.featuresLede || 'Three reasons people pick us.')}</p>
    ${cards}
  </section>
${terminal}
  <section class="section" id="about">
    <h2 class="section-title">About</h2>
    <p class="section-lede">${esc(brief.about)}</p>
  </section>

  <section class="section" id="contact">
    <h2 class="section-title">Contact</h2>
    <p class="section-lede">${esc(brief.contact)}</p>
    <div class="hero-actions"><a class="btn" href="mailto:${esc(brief.email)}">${esc(brief.email)}</a></div>
  </section>

  <footer class="footer">
    <span>© 2026 ${esc(brief.name)}</span>
    <a href="#top">Back to top</a>
  </footer>
</main>
${usesThree ? '<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>\n' : ''}${js ? '<script src="script.js"></script>\n' : ''}</body>
</html>
`;
  const css = [starterCss(opts.colour, opts.light), ...used.slice(1).map((n) => skill(n).css)].join('\n\n') + '\n';
  return { used, files: [['index.html', html], ['styles.css', css], ...(js ? [['script.js', js + '\n']] : [])] };
}

// ------------------------------------------------------------------ briefs (made-up businesses)
export const SKILL_BRIEFS = [
  { name: 'Crumbl Bakery', headline: 'Fresh bread, every morning.', tagline: 'A small neighbourhood bakery baking sourdough, croissants and cakes since 1998.', cta: 'Order now', features: [['Sourdough', 'Slow-fermented for 36 hours.'], ['Croissants', 'Real butter, 81 layers.'], ['Birthday cakes', 'Made to order in two days.']], about: 'Two friends, one oven and a lot of flour. We bake everything on site, starting at 4 a.m.', contact: 'Drop by 7:00–19:00, or email us your order.', email: 'hello@crumbl.example', kind: 'bakery' },
  { name: 'Ironside Gym', headline: 'Train hard. Feel better.', tagline: 'A 24/7 gym with coaches who actually know your name.', cta: 'Join today', features: [['Open 24/7', 'Train whenever it suits you.'], ['Real coaches', 'Free form check every month.'], ['No contracts', 'Cancel any time online.']], about: 'Ironside started in a garage in 2015 and now has 900 members.', contact: 'Come in for a free first session.', email: 'team@ironside.example', kind: 'gym' },
  { name: 'Fade Lab', headline: 'Sharp cuts, no waiting.', tagline: 'A barber shop with online booking, good music and great coffee.', cta: 'Book a cut', features: [['Book online', 'Pick a time in ten seconds.'], ['Skin fades', 'Our speciality.'], ['Beard trims', 'Hot towel included.']], about: 'Four barbers, one chair each, zero rush.', contact: 'Open Tuesday to Saturday, 10:00–20:00.', email: 'book@fadelab.example', kind: 'barber' },
  { name: 'Nova Arena', headline: 'The fastest arena game on Roblox.', tagline: 'Pick a weapon, drop in and fight for the top of the leaderboard.', cta: 'Play now', features: [['12 weapons', 'From swords to rail guns.'], ['Ranked mode', 'Climb from Bronze to Legend.'], ['Weekly events', 'New maps every Friday.']], about: 'Made by a two-person team who love fast games.', contact: 'Join our Discord for updates and playtests.', email: 'devs@novaarena.example', kind: 'game' },
  { name: 'Lumen Notes', headline: 'Notes that think with you.', tagline: 'Write in markdown, link ideas together and find anything instantly.', cta: 'Get Lumen', features: [['Markdown', 'Fast, clean writing.'], ['Backlinks', 'See how ideas connect.'], ['Offline', 'Works without internet.']], about: 'Lumen is built by a tiny team that writes a lot of notes.', contact: 'Questions? We answer every email.', email: 'hi@lumen.example', kind: 'app', terminal: [['cmd', 'npm install -g lumen-notes'], ['dim', 'added 1 package in 2s'], ['cmd', 'lumen new "ideas"'], ['ok', '✓ created ideas.md']] },
  { name: 'Orbit Bot', headline: 'The Discord bot your server deserves.', tagline: 'Moderation, music and mini-games in one bot. Add it in ten seconds.', cta: 'Add to Discord', features: [['Auto-mod', 'Stops spam and raids before they start.'], ['Music', 'Queue songs with one command.'], ['Mini-games', 'Trivia, XP and leaderboards.']], about: 'Orbit runs on over 4,000 servers and is free for small communities.', contact: 'Need help? Ask in our support server.', email: 'support@orbit.example', kind: 'bot', terminal: [['cmd', '/play lofi beats'], ['ok', '▶ Now playing: lofi beats'], ['cmd', '/trivia start'], ['dim', 'Question 1 of 10…']] },
  { name: 'Pixel Pantry', headline: 'Recipes in three clicks.', tagline: 'Tell us what is in your fridge and get a recipe you can cook tonight.', cta: 'Find a recipe', features: [['Use what you have', 'No extra shopping.'], ['Under 30 minutes', 'Weeknight friendly.'], ['Save favourites', 'Build your own cookbook.']], about: 'Pixel Pantry has 2,000 tested recipes and counting.', contact: 'Send us your favourite recipe.', email: 'cook@pixelpantry.example', kind: 'app' },
  { name: 'Tidal Studio', headline: 'Websites that feel alive.', tagline: 'A design studio building fast, animated websites for small brands.', cta: 'Start a project', features: [['Design', 'Bold, clean and on-brand.'], ['Motion', 'Animations that feel natural.'], ['Speed', 'Loads in under a second.']], about: 'We have built 60 sites for cafés, bands and startups.', contact: 'Tell us about your project.', email: 'studio@tidal.example', kind: 'studio' },
  { name: 'Greenleaf Plants', headline: 'Plants that are hard to kill.', tagline: 'Easy houseplants delivered in recycled pots, with care tips that make sense.', cta: 'Shop plants', features: [['Easy care', 'Picked for beginners.'], ['Free delivery', 'On orders over €30.'], ['Plant doctor', 'Send a photo, get advice.']], about: 'A family greenhouse growing plants since 1987.', contact: 'Visit the greenhouse on weekends.', email: 'grow@greenleaf.example', kind: 'shop' },
  { name: 'Byte Academy', headline: 'Learn to code by building games.', tagline: 'Short, fun lessons in JavaScript and Python for teenagers and beginners.', cta: 'Start learning', features: [['Build games', 'Every lesson ends with something playable.'], ['Bite-size', '15 minutes a day.'], ['Real mentors', 'Ask questions any time.']], about: 'Started by two teachers who were tired of boring coding courses.', contact: 'Parents and schools, get in touch.', email: 'learn@byteacademy.example', kind: 'school', terminal: [['cmd', 'python snake.py'], ['ok', 'Score: 12'], ['cmd', 'node pong.js'], ['ok', 'Player 1 wins!']] },
  { name: 'Skyline Drones', headline: 'See your city from above.', tagline: 'Aerial photos and videos for real estate, events and travel.', cta: 'Get a quote', features: [['4K video', 'Smooth, cinematic shots.'], ['Licensed pilots', 'Safe and insured.'], ['48h delivery', 'Edited and ready to post.']], about: 'We have flown over 300 shoots across the country.', contact: 'Tell us the place and the date.', email: 'fly@skyline.example', kind: 'service' },
  { name: 'Velvet Records', headline: 'Vinyl for people who listen.', tagline: 'A record shop with new releases, rare finds and a listening corner.', cta: 'Browse records', features: [['New every week', 'Fresh pressings every Friday.'], ['Rare finds', 'Collector items, graded honestly.'], ['Listening corner', 'Try before you buy.']], about: 'Run by music nerds since 2009.', contact: 'Open every day except Monday.', email: 'spin@velvet.example', kind: 'shop' },
  { name: 'Blockfall', headline: 'Survive the falling blocks.', tagline: 'A Roblox survival game where the map breaks apart under your feet every round.', cta: 'Play on Roblox', features: [['30-second rounds', 'Fast, chaotic and fun.'], ['Power-ups', 'Jump pads, shields and slow-mo.'], ['Daily rewards', 'Log in for free skins.']], about: 'Built by a small team of Roblox developers in 2026.', contact: 'Found a bug? Tell us in the group wall.', email: 'team@blockfall.example', kind: 'Roblox game' },
  { name: 'Northside Esports', headline: 'We play to win.', tagline: 'A rising esports team competing in Valorant and Rocket League.', cta: 'Join the team', features: [['Two rosters', 'Valorant and Rocket League.'], ['Weekly scrims', 'Practice with top teams.'], ['Fan Discord', 'Watch parties every match day.']], about: 'Founded by five friends in 2024, now 20 players strong.', contact: 'Sponsors and tryouts, email us.', email: 'gg@northside.example', kind: 'esports team' },
  { name: 'Mira Photo', headline: 'Photos you will want to frame.', tagline: 'Weddings, portraits and city shots by a photographer based in Athens.', cta: 'Book a shoot', features: [['Weddings', 'The whole day, start to finish.'], ['Portraits', 'Natural light, no stiff poses.'], ['Fast edits', 'Photos ready in a week.']], about: 'Mira has been shooting for ten years and loves golden hour.', contact: 'Tell me the date and the place.', email: 'mira@miraphoto.example', kind: 'photographer' },
  { name: 'Beatroot', headline: 'Beats made in a bedroom, heard everywhere.', tagline: 'A music producer making lo-fi and trap beats for creators.', cta: 'Listen now', features: [['Free for videos', 'Use the beats with credit.'], ['Custom beats', 'Made for your project.'], ['Stems', 'Every track split into parts.']], about: 'Beatroot started making beats on a laptop in 2021.', contact: 'Collabs and custom orders welcome.', email: 'beats@beatroot.example', kind: 'music producer' },
  { name: 'Quill AI', headline: 'Write faster, sound like you.', tagline: 'An AI writing helper that learns your style and fixes your drafts.', cta: 'Try Quill', features: [['Your voice', 'Learns how you write.'], ['Grammar fixes', 'Catches mistakes as you type.'], ['Private', 'Your drafts stay yours.']], about: 'A small startup of writers and engineers.', contact: 'Want early access? Email us.', email: 'hello@quill.example', kind: 'AI startup', terminal: [['cmd', 'quill fix essay.md'], ['ok', '✓ 14 fixes, 2 suggestions'], ['cmd', 'quill tone --casual'], ['ok', '✓ tone changed']] },
  { name: 'Shine Auto', headline: 'Your car, like new.', tagline: 'Hand car washing and detailing, inside and out.', cta: 'Book a wash', features: [['Hand wash', 'No scratching brushes.'], ['Interior clean', 'Seats, mats and dashboard.'], ['Ceramic coat', 'Shine that lasts months.']], about: 'Family-run since 2012, over 10,000 cars cleaned.', contact: 'Open every day 8:00–18:00.', email: 'book@shineauto.example', kind: 'car wash' },
  { name: 'Paper Lantern', headline: 'A bookshop with a café inside.', tagline: 'New and used books, good coffee and a quiet place to read.', cta: 'Visit us', features: [['Used books', 'From €2.'], ['Book club', 'Every first Thursday.'], ['Café', 'Coffee, tea and cake.']], about: 'Opened in an old print shop in 2016.', contact: 'Open daily 9:00–21:00.', email: 'read@paperlantern.example', kind: 'bookshop' },
  { name: 'Happy Paws', headline: 'Clean, happy dogs.', tagline: 'Gentle dog grooming with no rushing and lots of treats.', cta: 'Book grooming', features: [['Bath and dry', 'With dog-safe shampoo.'], ['Nail trims', 'Quick and calm.'], ['Pick-up service', 'We come to you.']], about: 'Groomers who really love dogs, since 2018.', contact: 'Call or email to book a slot.', email: 'woof@happypaws.example', kind: 'dog groomer' },
  { name: 'Mathlab Tutoring', headline: 'Maths finally makes sense.', tagline: 'One-to-one maths tutoring online for ages 12 to 18.', cta: 'Book a free lesson', features: [['1-to-1', 'Lessons just for you.'], ['Exam prep', 'Practice papers with feedback.'], ['Flexible times', 'Evenings and weekends.']], about: 'Run by two maths teachers with 15 years of experience.', contact: 'Your first lesson is free.', email: 'learn@mathlab.example', kind: 'tutoring' },
  { name: 'Rift Racers', headline: 'Drift through the multiverse.', tagline: 'An arcade racing game with portals, boosts and 40 tracks.', cta: 'Wishlist now', features: [['40 tracks', 'Each in a different world.'], ['Online races', 'Up to 12 players.'], ['Garage', 'Paint and tune your car.']], about: 'An indie team of four, releasing on PC next year.', contact: 'Press and creators, get a key by email.', email: 'press@riftracers.example', kind: 'video game' },
  { name: 'Codepath Club', headline: 'Learn web dev with friends.', tagline: 'A free club where beginners build real websites together every week.', cta: 'Join the club', features: [['Weekly builds', 'One small site every week.'], ['Code reviews', 'Friendly feedback.'], ['Show and tell', 'Share what you made.']], about: 'Started by students in 2025, now 300 members.', contact: 'Say hi on our Discord.', email: 'club@codepath.example', kind: 'coding club', terminal: [['cmd', 'git clone codepath/week-12'], ['dim', 'Cloning into week-12…'], ['cmd', 'npx serve week-12'], ['ok', 'Serving on http://localhost:3000']] },
  { name: 'Ember Café', headline: 'Slow coffee, warm food.', tagline: 'A small café roasting its own beans, with brunch all day.', cta: 'See the menu', features: [['House roast', 'Roasted every Monday.'], ['All-day brunch', 'Eggs, pancakes and toasties.'], ['Cosy corner', 'Free Wi-Fi and sockets.']], about: 'Two baristas who wanted the café they could never find.', contact: 'Open 8:00–17:00, closed Tuesdays.', email: 'hi@embercafe.example', kind: 'café' },
];

// what the user asks for → options
export const SKILL_ASKS = [
  { ask: (b) => `make a website for ${b.name} with a split top bar`, opts: { topbar: true } },
  { ask: (b) => `make me a website about a ${b.kind} called ${b.name}. make up facts`, opts: {} },
  { ask: (b) => `make a website for my ${b.kind}, it's called ${b.name}`, opts: {} },
  { ask: (b) => `website for ${b.name} (a ${b.kind}) with a split top bar and a 3D donut`, opts: { topbar: true, hero: 'ascii-3d', shape: 'donut' } },
  { ask: (b) => `website for ${b.name}, dark theme, with a spinning 3D knot`, opts: { hero: 'ascii-3d', shape: 'knot' } },
  { ask: (b) => `build a site for ${b.name} with some 3D and a good top bar`, opts: { topbar: true, hero: 'three-js-hero' } },
  { ask: (b) => `${b.name} landing page, I want a 3D voxel wave in the hero`, opts: { hero: 'voxel-wave' } },
  { ask: (b) => `make a site for ${b.name} with a 3D cube I can spin`, opts: { hero: 'css-3d-cube' } },
  { ask: (b) => `create a landing page for ${b.name} with tilting 3D cards`, opts: { tilt: true } },
  { ask: (b) => `website for ${b.name} with a split top bar, light mode`, opts: { topbar: true, light: true } },
  { ask: (b) => `make ${b.name} a cool website with a 3D sphere and cards that tilt`, opts: { hero: 'ascii-3d', shape: 'sphere', tilt: true } },
  { ask: (b) => `make a modern site for ${b.name}, glass top bar and 3D`, opts: { topbar: true, hero: 'voxel-wave' } },
  { ask: (b) => `site for ${b.name} with a terminal that types commands`, opts: { terminal: true }, needsTerminal: true },
  { ask: (b) => `${b.name} website: split top bar plus a typing terminal section`, opts: { topbar: true, terminal: true }, needsTerminal: true },
];
