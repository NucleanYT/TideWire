import fs from 'node:fs';
import { Agent } from './agent.js';
import { P } from './paths.js';
import { c, ask, confirm, getRl, closeRl, BANNER, short } from './ui.js';
import { modelOptions, resolveModel, applyModel } from './models.js';
import { installTidewireModel } from './tidemodel.js';

/**
 * Switch model interactively. `input` may be empty (show the list and ask), a list number,
 * a full name or part of a name. Returns true when the model changed.
 */
export async function switchModel(cfg, input) {
  let opts = null;
  try {
    opts = await modelOptions(cfg.model);
  } catch (e) {
    console.log(c.warn(`  couldn't list models (${e.message})`));
  }
  let pick = String(input || '').trim();
  if (!pick) {
    console.log(`  now using ${c.bold(cfg.model.name)} ${c.dim('via ' + cfg.model.provider)}`);
    if (!opts || !opts.items.length) {
      console.log(c.dim('  type /model <name> to switch'));
      return false;
    }
    console.log(c.dim('  ' + opts.heading + ':'));
    opts.items.forEach((it, i) =>
      console.log(`  ${c.acc(String(i + 1).padStart(2))}  ${it.id}${it.note ? c.dim('  · ' + it.note) : ''}${it.id === cfg.model.name ? c.ok('  ← current') : ''}`)
    );
    pick = (await ask(c.dim('  number or name, Enter to keep:'))) || '';
    if (!pick) return false;
  }
  const r = resolveModel(opts, pick);
  if (r.matches) {
    console.log(c.warn(`  "${pick}" matches several models, be more specific:`));
    for (const m of r.matches) console.log('    ' + m);
    return false;
  }
  if (r.none) {
    console.log(c.err(`  no model called "${pick}"`) + (cfg.model.provider === 'ollama' ? c.dim(`  (to download it: ollama pull ${pick})`) : c.dim('  (type /model to see the list)')));
    return false;
  }
  if (r.id === cfg.model.name) {
    console.log(c.dim(`  already using ${r.id}`));
    return false;
  }
  applyModel(cfg, r.id);
  console.log(c.ok(`  ✓ switched to ${r.id}`) + c.dim(opts ? '' : '  (couldn\'t check it exists, try saying hi)'));
  return true;
}

/** One status line that shows what the model is doing until its text starts arriving (TTY only). */
function statusLine(modelName) {
  const tty = process.stdout.isTTY;
  let info = null;
  let shown = false;
  let timer = null;
  let since = 0; // when this wait started; the status line keeps its own clock so it never jumps back
  const k = (n) => (n >= 1000 ? (n / 1000).toFixed(1) + 'k' : String(n));
  const text = (p) =>
    p.phase === 'tool'
      ? `  writing ${p.file ? p.file.split(/[\\/]/).pop() : p.name}… ${k(p.chars)} chars · ${p.seconds}s`
      : p.phase === 'thinking'
        ? `  thinking… ${p.seconds}s`
        : p.phase === 'text'
          ? `  ${modelName} is writing… ${p.chars ? k(p.chars) + ' chars' : (p.pieces || 0) + ' tokens'} · ${p.seconds}s` + (p.seconds >= 60 ? '  (Ctrl+C to stop)' : '')
        : `  waiting for ${modelName}… ${p.seconds}s` + (p.seconds >= 30 ? '  (Ctrl+C to stop)' : '');
  const render = () => {
    if (!tty || !info) return;
    info.seconds = Math.round((Date.now() - since) / 1000);
    process.stdout.write('\r\x1b[2K' + c.dim(text(info)));
    shown = true;
  };
  return {
    update(p) {
      if (!info) since = Date.now() - (p.seconds || 0) * 1000;
      info = { ...p };
      if (tty && !timer) timer = setInterval(render, 1000);
      render();
    },
    clear() {
      if (timer) clearInterval(timer);
      timer = null;
      info = null;
      if (shown) process.stdout.write('\r\x1b[2K');
      shown = false;
    },
  };
}

function terminalAgent(cfg) {
  let lineOpen = false;
  let atStart = true; // print the ∿ marker before each new piece of reply text
  const status = statusLine(cfg.model.name);
  const breakLine = () => {
    status.clear();
    if (lineOpen) process.stdout.write('\n');
    lineOpen = false;
    atStart = true;
  };
  const agent = new Agent(cfg, {
    channel: 'terminal',
    onProgress: (p) => status.update(p),
    onText: (t) => {
      status.clear();
      if (atStart) {
        t = t.replace(/^\s+/, '');
        if (!t) return;
        process.stdout.write(c.acc('∿ '));
        atStart = false;
      }
      process.stdout.write(t);
      lineOpen = !t.endsWith('\n');
    },
    onTool: (name, args) => {
      breakLine();
      const s = name === 'run_shell' ? args.command : name === 'write_file' ? args.path : args.path || args.url || args.fact || args.name || '';
      console.log(c.dim('  → ') + c.acc(name) + c.dim(' ' + short(s, 100)));
    },
    onToolResult: (name, out) => {
      const first = String(out).split('\n').filter(Boolean)[0] || '';
      console.log(c.dim('    ' + short(first, 100)));
    },
    onCheck: ({ issues, round, fixing }) => {
      breakLine();
      if (!issues.length) return console.log(c.ok(`  ✓ checked the website: no problems found`));
      const n = `${issues.length} problem${issues.length > 1 ? 's' : ''}`;
      console.log((fixing ? c.warn(`  🔎 automatic check found ${n}, asking the model to fix them (round ${round})`) : c.err(`  ! ${n} still left after fixing:`)));
      for (const i of issues.slice(0, 8)) console.log(c.dim('    · ' + short(i, 140)));
      if (issues.length > 8) console.log(c.dim(`    · …and ${issues.length - 8} more`));
    },
    onNotice: (msg) => {
      breakLine();
      console.log(c.warn('  ! ' + msg));
    },
    approve: async (tool, summary) => {
      breakLine();
      console.log(c.warn(`  ? ${tool} wants to run:`) + ' ' + c.bold(summary));
      return confirm(c.warn('    allow?'), false);
    },
  });
  agent.afterReply = () => breakLine();
  return agent;
}

const HELP = `${c.bold('Chat commands')}
  /help          this list
  /clear         forget this conversation (memory stays)
  /memory        show what ${'Tidewire'} remembers
  /model         switch model (list, number or name: /model qwen)
  /install-tidewire-model   download and build Tidewire's own model (Ollama)
  /exit          quit
${c.dim('Anything else is sent to the agent. It asks before running commands or writing files.')}`;

export async function oneShot(cfg, task) {
  const agent = terminalAgent(cfg);
  const reply = await agent.run(task);
  agent.afterReply();
  if (!process.stdout.isTTY && !reply) console.log('');
  closeRl();
}

export async function repl(cfg) {
  const agent = terminalAgent(cfg);
  console.log('\n' + BANNER(cfg.assistantName || 'Tidewire', `${cfg.model.name} via ${cfg.model.provider}`));
  const rl = getRl();
  let ctrl = null;
  rl.on('SIGINT', () => {
    if (ctrl) {
      ctrl.abort();
    } else {
      console.log(c.dim('\n  bye'));
      closeRl();
      process.exit(0);
    }
  });

  for (;;) {
    const input = await ask(c.acc('›'));
    if (input === null) break; // stdin closed
    const text = input.trim();
    if (!text) continue;
    if (text.startsWith('/')) {
      const cmd = text.slice(1).split(/\s+/)[0].toLowerCase();
      if (cmd === 'exit' || cmd === 'quit') break;
      else if (cmd === 'help') console.log(HELP);
      else if (cmd === 'clear') {
        agent.reset();
        console.log(c.dim('  conversation cleared'));
      } else if (cmd === 'memory') {
        const m = fs.existsSync(P.memory) ? fs.readFileSync(P.memory, 'utf8').trim() : '';
        console.log(m || c.dim('  nothing remembered yet'));
      } else if (cmd === 'install-tidewire-model' || cmd === 'install-model') {
        try {
          if (await installTidewireModel(cfg)) {
            agent.noTools = false;
            console.log(c.dim('  conversation kept, carry on'));
          }
        } catch (e) {
          console.log(c.err('  ✗ ' + e.message));
        }
      } else if (cmd === 'model' || cmd === 'models') {
        const arg = text.slice(1).trim().split(/\s+/).slice(1).join(' ');
        if (await switchModel(cfg, arg)) {
          agent.noTools = false; // the new model may handle tools
          console.log(c.dim('  conversation kept, carry on'));
        }
      }
      else console.log(c.dim('  unknown command, try /help'));
      continue;
    }
    ctrl = new AbortController();
    try {
      await agent.run(text, ctrl.signal);
    } catch (e) {
      if (e.name === 'AbortError') console.log(c.dim('\n  (stopped)'));
      else console.log('\n' + c.err('  ✗ ' + e.message));
    } finally {
      agent.afterReply();
      ctrl = null;
    }
  }
  closeRl();
}
