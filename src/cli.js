import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as config from './config.js';
import * as log from './log.js';
import { P, ensureDirs, resolveUserPath } from './paths.js';
import { c, closeRl } from './ui.js';
import { onboard } from './onboard.js';
import { repl, oneShot, switchModel } from './repl.js';
import { listModels, chat } from './model.js';
import { undo, skillList } from './tools.js';
import { runBot, tg, newPairCode } from './telegram.js';
import { VERSION, latestVersion, newer, runUpdate, maybeUpdate } from './update.js';
import { installTidewireModel } from './tidemodel.js';
import { checkSite } from './check.js';

const BIN = fileURLToPath(new URL('../bin/tidewire.js', import.meta.url));
const PKG = JSON.parse(fs.readFileSync(fileURLToPath(new URL('../package.json', import.meta.url)), 'utf8'));

const HELP = `${c.acc('∿∿')} ${c.bold('tidewire')} ${c.dim(PKG.version)} — an AI agent that runs on your own computer

${c.bold('Usage')}
  tidewire                      chat in the terminal (runs setup the first time)
  tidewire run "<task>"         do one task and exit
  tidewire onboard              set up the model, name, folder and Telegram
  tidewire model [name]         switch model (also /model inside the chat)
  tidewire install-model [small|standard|large]
                                build Tidewire's own model in Ollama (/install-tidewire-model in the chat)
  tidewire start [--foreground] run in the background and answer on Telegram
  tidewire stop | status        stop it / is it running?
  tidewire logs [-f] [-n 20]    the action log (-f to follow live)
  tidewire undo <id>            revert a file write from the log
  tidewire memory [show|edit|clear]
  tidewire skills [list|add <folder>|remove <name>]
  tidewire config [show|path|get <key>|set <key> <value>]
  tidewire doctor               check that everything works
  tidewire check [folder]       check a website folder for broken HTML, CSS/HTML mismatches and JS errors
  tidewire update               get the latest version (it also offers updates when you open it)
  tidewire --version

${c.dim('Everything lives in ' + P.home)}`;

function needConfig() {
  if (!config.exists()) throw new Error('Not set up yet. Run: tidewire onboard');
  const cfg = config.load();
  if (!cfg.model.name) throw new Error('No model chosen. Run: tidewire onboard');
  return cfg;
}

function readPid() {
  try {
    const pid = Number(fs.readFileSync(P.pid, 'utf8').trim());
    if (!pid) return null;
    process.kill(pid, 0); // throws if not running
    return pid;
  } catch {
    return null;
  }
}

async function cmdStart(args) {
  const cfg = needConfig();
  if (!cfg.telegram.token) throw new Error('No Telegram bot token. Run "tidewire onboard" and set up Telegram, or: tidewire config set telegram.token <token>');
  const running = readPid();
  if (running) return console.log(c.ok(`✓ already running (pid ${running}).`) + c.dim(' Stop it with: tidewire stop'));

  if (args.includes('--foreground') || args.includes('-F')) {
    console.log(c.dim('running in the foreground, Ctrl+C to stop'));
    return runBot(cfg, (m) => console.log(c.dim(new Date().toTimeString().slice(0, 8)) + '  ' + m));
  }
  // check token before going to the background
  const me = await tg(cfg.telegram.token, 'getMe');
  if (!cfg.telegram.ownerId && !cfg.telegram.pairCode) {
    cfg.telegram.pairCode = newPairCode();
    config.save(cfg);
  }
  ensureDirs();
  const out = fs.openSync(P.daemonLog, 'a');
  const child = spawn(process.execPath, [BIN, '__daemon'], { detached: true, stdio: ['ignore', out, out], windowsHide: true });
  fs.writeFileSync(P.pid, String(child.pid));
  child.unref();
  console.log(c.ok(`✓ Tidewire is running in the background`) + c.dim(` (pid ${child.pid})`) + ` as @${me.username}`);
  if (!cfg.telegram.ownerId) {
    console.log(`\n  To pair your phone, send this code to ${c.bold('@' + me.username)} in Telegram:\n\n      ${c.acc(c.bold(cfg.telegram.pairCode))}\n`);
  }
  console.log(c.dim(`  It asks you in Telegram before running commands. Logs: ${P.daemonLog}`));
}

function cmdStop() {
  const pid = readPid();
  if (!pid) {
    try { fs.unlinkSync(P.pid); } catch {}
    return console.log(c.dim('not running'));
  }
  process.kill(pid);
  try { fs.unlinkSync(P.pid); } catch {}
  console.log(c.ok(`✓ stopped (pid ${pid})`));
}

async function cmdLogs(args) {
  const nIdx = args.indexOf('-n');
  const n = nIdx >= 0 ? Number(args[nIdx + 1]) || 20 : 20;
  const all = log.readAll();
  if (!all.length) console.log(c.dim('no actions yet'));
  for (const e of all.slice(-n)) console.log(log.format(e));
  if (args.includes('-f') || args.includes('--follow')) {
    console.log(c.dim('following… Ctrl+C to stop'));
    log.follow((e) => console.log(log.format(e)));
    await new Promise(() => {});
  }
}

function openEditor(file) {
  const ed = process.env.VISUAL || process.env.EDITOR || (process.platform === 'win32' ? 'notepad' : fs.existsSync('/usr/bin/nano') ? 'nano' : 'vi');
  return new Promise((res) => {
    // notepad/nano/vi are real executables; other Windows editors (code.cmd…) need a shell, so quote the path
    const plain = /^(notepad|nano|vi|vim|nvim)(\.exe)?$/i.test(ed);
    const p = plain ? spawn(ed, [file], { stdio: 'inherit' }) : spawn(ed, [`"${file}"`], { stdio: 'inherit', shell: true });
    p.on('exit', res);
    p.on('error', (e) => {
      console.log(c.err(`couldn't open ${ed}: ${e.message}`) + `\nThe file is at ${file}`);
      res();
    });
  });
}

async function cmdMemory(args) {
  ensureDirs();
  const sub = args[0] || 'show';
  if (!fs.existsSync(P.memory)) fs.writeFileSync(P.memory, '');
  if (sub === 'show') {
    const m = fs.readFileSync(P.memory, 'utf8').trim();
    console.log(m || c.dim('nothing remembered yet'));
    console.log(c.dim('\n' + P.memory));
  } else if (sub === 'edit') await openEditor(P.memory);
  else if (sub === 'clear') {
    fs.writeFileSync(P.memory, '');
    console.log(c.ok('✓ memory cleared'));
  } else throw new Error('usage: tidewire memory [show|edit|clear]');
}

function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const d of fs.readdirSync(src, { withFileTypes: true })) {
    if (d.name === '.git' || d.name === 'node_modules') continue;
    const a = path.join(src, d.name), b = path.join(dst, d.name);
    if (d.isDirectory()) copyDir(a, b);
    else fs.copyFileSync(a, b);
  }
}

function cmdSkills(args) {
  ensureDirs();
  const sub = args[0] || 'list';
  if (sub === 'list') {
    const s = skillList();
    if (!s.length) console.log(c.dim('no skills yet. A skill is a folder with a README.md of instructions: tidewire skills add <folder>'));
    for (const x of s) console.log(`${c.acc(x.name.padEnd(18))} ${x.builtin ? c.dim('(built in) ') : ''}${c.dim(x.desc)}`);
  } else if (sub === 'add') {
    if (!args[1]) throw new Error('usage: tidewire skills add <folder>');
    const src = resolveUserPath(args[1], process.cwd());
    if (!fs.existsSync(path.join(src, 'README.md'))) throw new Error(`${src} has no README.md — a skill needs one with its instructions`);
    const name = path.basename(src).toLowerCase().replace(/[^a-z0-9._-]+/g, '-');
    copyDir(src, path.join(P.skills, name));
    log.append({ id: log.newId(), tool: 'skills', summary: 'installed skill ' + name, status: 'done', channel: 'cli' });
    console.log(c.ok(`✓ installed skill "${name}"`));
  } else if (sub === 'remove') {
    const name = String(args[1] || '').replace(/[\\/]/g, '');
    const dir = path.join(P.skills, name);
    if (name && !fs.existsSync(dir) && skillList().some((s) => s.name === name && s.builtin)) throw new Error(`"${name}" is built into Tidewire and can't be removed (you can override it by adding your own skill with the same name)`);
    if (!name || !fs.existsSync(dir)) throw new Error(`no skill named "${name}"`);
    fs.rmSync(dir, { recursive: true, force: true });
    console.log(c.ok(`✓ removed skill "${name}"`));
  } else throw new Error('usage: tidewire skills [list|add <folder>|remove <name>]');
}

function cmdConfig(args) {
  const sub = args[0] || 'show';
  const cfg = config.load();
  if (sub === 'path') return console.log(P.config);
  if (sub === 'show') return console.log(JSON.stringify(config.redacted(cfg), null, 2));
  if (sub === 'get') return console.log(JSON.stringify(config.getKey(config.redacted(cfg), args[1] || ''), null, 2));
  if (sub === 'set') {
    if (!args[1] || args[2] === undefined) throw new Error('usage: tidewire config set <key> <value>   e.g. permissions.run_shell allow');
    config.setKey(cfg, args[1], args.slice(2).join(' '));
    config.save(cfg);
    return console.log(c.ok(`✓ ${args[1]} updated`));
  }
  throw new Error('usage: tidewire config [show|path|get <key>|set <key> <value>]');
}

async function cmdDoctor() {
  let bad = 0;
  const ok = (m) => console.log(c.ok('✓ ') + m);
  const no = (m, fix) => {
    bad++;
    console.log(c.err('✗ ') + m + (fix ? c.dim('\n    → ' + fix) : ''));
  };
  const major = Number(process.versions.node.split('.')[0]);
  major >= 20 ? ok(`Node ${process.versions.node}`) : no(`Node ${process.versions.node} is too old`, 'install Node 20 or newer from https://nodejs.org');
  if (!config.exists()) {
    no('not set up', 'run: tidewire onboard');
    return;
  }
  const cfg = config.load();
  ok(`config at ${P.config}`);
  try {
    const models = await listModels(cfg.model);
    ok(`${cfg.model.provider} reachable at ${cfg.model.baseUrl}`);
    if (models.includes(cfg.model.name) || models.some((m) => m === cfg.model.name + ':latest')) {
      ok(`model ${cfg.model.name} available`);
      if (/:free$/.test(cfg.model.name)) console.log(c.dim('  free model: limited requests per day, and every tool step counts as one'));
    }
    else no(`model ${cfg.model.name} not found`, cfg.model.provider === 'ollama' ? `ollama pull ${cfg.model.name}` : 'pick another with: tidewire onboard');
  } catch (e) {
    no(`can't reach ${cfg.model.provider} at ${cfg.model.baseUrl} (${e.message})`, cfg.model.provider === 'ollama' ? 'open the Ollama app or run "ollama serve"' : 'check the URL and API key');
  }
  if (!bad) {
    try {
      const t0 = Date.now();
      const r = await chat(cfg.model, [{ role: 'user', content: 'Reply with just the word: ready' }], null, { signal: AbortSignal.timeout(90000) });
      ok(`model replied in ${((Date.now() - t0) / 1000).toFixed(1)}s: "${String(r.content).trim().slice(0, 40)}"`);
    } catch (e) {
      no('model test failed: ' + e.message);
    }
  }
  const wd = resolveUserPath(cfg.workdir || '~');
  fs.existsSync(wd) ? ok(`workdir ${wd}`) : no(`workdir ${wd} doesn't exist`, 'tidewire config set workdir ~');
  console.log(c.dim(`  permissions: ${Object.entries(cfg.permissions).map(([k, v]) => `${k}=${v}`).join(', ')}`));
  if (cfg.telegram.token) {
    try {
      const me = await tg(cfg.telegram.token, 'getMe');
      ok(`Telegram bot @${me.username}` + (cfg.telegram.ownerId ? ' (paired)' : c.warn(' (not paired yet: tidewire start)')));
    } catch (e) {
      no('Telegram token rejected: ' + e.message, 'make a new token with @BotFather and run tidewire onboard');
    }
    const pid = readPid();
    pid ? ok(`background agent running (pid ${pid})`) : console.log(c.dim('  background agent not running (tidewire start)'));
  } else console.log(c.dim('  Telegram not set up (optional)'));
  console.log(bad ? c.err(`\n${bad} problem${bad > 1 ? 's' : ''} found`) : c.ok('\nall good'));
}

export async function main(argv) {
  const [cmd, ...args] = argv;
  switch (cmd) {
    case undefined:
    case 'chat': {
      let cfg;
      if (!config.exists() || !config.load().model.name) {
        cfg = await onboard();
      } else {
        cfg = config.load();
        if (await maybeUpdate(cfg.autoUpdate, argv)) return;
      }
      return repl(cfg);
    }
    case 'run':
      if (!args.length) throw new Error('usage: tidewire run "<task>"');
      return oneShot(needConfig(), args.join(' '));
    case 'install-model':
    case 'install-tidewire-model': {
      const cfg = config.load();
      await installTidewireModel(cfg, { sizeKey: args[0] });
      return closeRl();
    }
    case 'model':
    case 'models':
      await switchModel(needConfig(), args.join(' '));
      return closeRl();
    case 'onboard':
    case 'setup':
      await onboard();
      return closeRl();
    case 'start':
      return cmdStart(args);
    case 'stop':
      return cmdStop();
    case 'status': {
      const pid = readPid();
      return console.log(pid ? c.ok(`running (pid ${pid})`) : c.dim('not running'));
    }
    case 'logs':
    case 'log':
      return cmdLogs(args);
    case 'undo': {
      if (!args[0]) throw new Error('usage: tidewire undo <id>   (ids are in tidewire logs)');
      const b = undo(args[0]);
      return console.log(c.ok(`✓ ${b.existed ? 'restored' : 'removed'} ${b.path}`));
    }
    case 'memory':
      return cmdMemory(args);
    case 'skills':
    case 'skill':
      return cmdSkills(args);
    case 'config':
      return cmdConfig(args);
    case 'doctor':
      return cmdDoctor();
    case 'check': {
      const dir = resolveUserPath(args[0] || '.', process.cwd());
      const issues = checkSite(dir);
      if (!issues.length) return console.log(c.ok(`✓ no problems found in ${dir}`));
      console.log(c.err(`${issues.length} problem${issues.length > 1 ? 's' : ''} in ${dir}:`));
      for (const i of issues) console.log('  · ' + i);
      console.log(c.dim('\nTip: ask Tidewire "fix the problems in ' + (args[0] || 'this folder') + '" and it will check and fix them.'));
      process.exitCode = 1;
      return;
    }
    case 'update':
    case 'upgrade': {
      let latest = null;
      try {
        latest = await latestVersion();
      } catch (e) {
        console.log(c.warn(`couldn't check GitHub (${e.message}), updating anyway`));
      }
      if (latest && !newer(latest, VERSION) && !args.includes('--force')) {
        return console.log(c.ok(`✓ already up to date (${VERSION})`) + c.dim('  · reinstall anyway: tidewire update --force'));
      }
      if (latest) console.log(`updating ${VERSION} → ${c.bold(latest)}`);
      if (!(await runUpdate())) throw new Error('update failed (see above)');
      console.log(c.ok(`✓ updated${latest ? ' to ' + latest : ''}`));
      if (!config.exists() || config.load().autoUpdate !== 'always') console.log(c.dim('  tip: update without being asked next time:  tidewire config set autoUpdate always'));
      return;
    }
    case '__daemon': {
      const cfg = needConfig();
      process.on('exit', () => {
        try {
          if (fs.readFileSync(P.pid, 'utf8').trim() === String(process.pid)) fs.unlinkSync(P.pid);
        } catch {}
      });
      return runBot(cfg, (m) => console.log(new Date().toISOString() + '  ' + m));
    }
    case '-v':
    case '--version':
    case 'version':
      return console.log(VERSION);
    case '-h':
    case '--help':
    case 'help':
      return console.log(HELP);
    default:
      console.log(HELP);
      throw new Error(`unknown command "${cmd}"`);
  }
}
