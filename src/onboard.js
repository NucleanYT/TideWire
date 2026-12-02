import * as config from './config.js';
import { listModels } from './model.js';
import { modelOptions, isOpenRouter } from './models.js';
import { P, resolveUserPath } from './paths.js';
import { c, ask, choose, confirm } from './ui.js';
import fs from 'node:fs';

const PRESETS = [
  { label: 'Groq (fast, free tier)', baseUrl: 'https://api.groq.com/openai/v1', hint: 'https://console.groq.com/keys' },
  { label: 'OpenRouter (free models)', baseUrl: 'https://openrouter.ai/api/v1', hint: 'https://openrouter.ai/keys (free account, no card needed for free models)' },
  { label: 'OpenAI', baseUrl: 'https://api.openai.com/v1', hint: 'https://platform.openai.com/api-keys' },
  { label: 'Other OpenAI-compatible URL (LM Studio, vLLM…)', baseUrl: '', hint: '' },
];

async function pickModel(m) {
  let opts = null;
  try {
    opts = await modelOptions(m);
  } catch (e) {
    console.log(c.warn(`  couldn't list models: ${e.message}`));
  }
  if (!opts || !opts.items.length) {
    if (m.provider === 'ollama') {
      console.log(c.dim('  No Ollama models found. In another terminal run:  ollama pull qwen2.5:7b'));
      return (await ask('  model name', 'qwen2.5:7b')) || 'qwen2.5:7b';
    }
    return (await ask(isOpenRouter(m) ? '  model name (free ones end in :free)' : '  model name')) || '';
  }
  console.log(c.dim('  ' + opts.heading + '.'));
  if (isOpenRouter(m)) console.log(c.dim('  Free models have daily request limits on OpenRouter, and every tool step is one request.'));
  console.log(c.dim('  You can switch any time later by typing /model in the chat.'));
  const labels = opts.items.map((x) => x.id + (x.note ? c.dim('  · ' + x.note) : ''));
  const i = await choose(isOpenRouter(m) ? '  Which free model?' : '  Which model?', [...labels, c.dim('type a name myself')], 0);
  if (i === opts.items.length) return (await ask('  model name')) || opts.items[0].id;
  return opts.items[i].id;
}

export async function onboard() {
  const cfg = config.load();
  console.log(`\n${c.acc('  ∿∿  ')}${c.bold('Tidewire setup')}\n${c.dim('  Answers are saved to ' + P.config + '. Press Enter to keep a default.')}\n`);

  // 1. model
  const prov = await choose('Where should the AI model run?', [
    'On this computer with Ollama ' + c.dim('(private, free, needs a decent GPU)'),
    'A cloud API with your own key ' + c.dim('(Groq, OpenRouter, OpenAI…)'),
  ], cfg.model.provider === 'openai' ? 1 : 0);

  if (prov === 0) {
    const def = cfg.model.provider === 'ollama' && cfg.model.baseUrl ? cfg.model.baseUrl : 'http://127.0.0.1:11434';
    cfg.model.provider = 'ollama';
    cfg.model.baseUrl = def;
    try {
      await listModels(cfg.model);
      console.log(c.ok('  ✓ found Ollama at ' + def));
    } catch {
      console.log(c.warn('  Ollama isn\'t answering at ' + def + '.'));
      console.log(c.dim('  Install it from https://ollama.com/download and open it, then come back.'));
      cfg.model.baseUrl = await ask('  Ollama URL', def);
    }
    cfg.model.apiKey = '';
  } else {
    cfg.model.provider = 'openai';
    const p = await choose('Which API?', PRESETS.map((x) => x.label), 0);
    const pre = PRESETS[p];
    cfg.model.baseUrl = pre.baseUrl || (await ask('  base URL (ends in /v1)', cfg.model.baseUrl.startsWith('http') && !cfg.model.baseUrl.includes('11434') ? cfg.model.baseUrl : ''));
    if (pre.hint) console.log(c.dim('  get a key at ' + pre.hint));
    const key = await ask('  API key' + (cfg.model.apiKey ? c.dim(' (Enter keeps the saved one)') : ''));
    if (key) cfg.model.apiKey = key;
  }
  cfg.model.name = await pickModel(cfg.model);
  console.log(c.ok('  ✓ model: ' + cfg.model.name) + '\n');

  // 2. name + folder
  cfg.assistantName = await ask('What should the assistant be called?', cfg.assistantName || 'Tidewire');
  for (;;) {
    const wd = await ask('Default folder it works in', cfg.workdir || '~');
    const abs = resolveUserPath(wd);
    if (fs.existsSync(abs)) {
      cfg.workdir = wd;
      break;
    }
    console.log(c.err('  that folder doesn\'t exist'));
  }

  // 3. permissions
  console.log('\nBy default it ' + c.bold('asks you first') + ' before running commands or writing files.');
  if (await confirm('Let it run shell commands without asking? ' + c.dim('(not recommended)'), false)) cfg.permissions.run_shell = 'allow';
  else cfg.permissions.run_shell = 'ask';

  // 4. telegram
  console.log('\nTidewire can also live in Telegram, so you can message it from your phone.');
  if (await confirm('Set up Telegram now?', !!cfg.telegram.token)) {
    console.log(c.dim('  1. In Telegram, message @BotFather and send /newbot'));
    console.log(c.dim('  2. Pick a name; BotFather replies with a token like 123456:ABC-DEF…'));
    const tok = await ask('  bot token' + (cfg.telegram.token ? c.dim(' (Enter keeps the saved one)') : ''));
    if (tok) {
      if (tok !== cfg.telegram.token) cfg.telegram.ownerId = null;
      cfg.telegram.token = tok.trim();
    }
  }

  config.save(cfg);
  console.log(`\n${c.ok('✓ ready.')} Saved to ${P.config}\n`);
  console.log(`  ${c.acc('tidewire')}               chat in this terminal`);
  if (cfg.telegram.token) console.log(`  ${c.acc('tidewire start')}         run it in the background for Telegram`);
  console.log(`  ${c.acc('tidewire logs -f')}       watch what it does`);
  console.log(`  ${c.acc('tidewire doctor')}        check everything works\n`);
  return cfg;
}
