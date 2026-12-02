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

function terminalAgent(cfg) {
  let lineOpen = false;
  const agent = new Agent(cfg, {
    channel: 'terminal',
    onText: (t) => {
      process.stdout.write(t);
      lineOpen = !t.endsWith('\n');
    },
    onTool: (name, args) => {
      if (lineOpen) process.stdout.write('\n');
      lineOpen = false;
      const s = name === 'run_shell' ? args.command : name === 'write_file' ? args.path : args.path || args.url || args.fact || args.name || '';
      console.log(c.dim('  → ') + c.acc(name) + c.dim(' ' + short(s, 100)));
    },
    onToolResult: (name, out) => {
      const first = String(out).split('\n').filter(Boolean)[0] || '';
      console.log(c.dim('    ' + short(first, 100)));
    },
    onNotice: (msg) => console.log(c.warn('  ! ' + msg)),
    approve: async (tool, summary) => {
      if (lineOpen) process.stdout.write('\n');
      lineOpen = false;
      console.log(c.warn(`  ? ${tool} wants to run:`) + ' ' + c.bold(summary));
      return confirm(c.warn('    allow?'), false);
    },
  });
  agent.afterReply = () => {
    if (lineOpen) process.stdout.write('\n');
    lineOpen = false;
  };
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
    process.stdout.write(c.acc('∿ '));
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
