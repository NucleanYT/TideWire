import * as config from './config.js';
import { listModels, listModelsDetailed } from './model.js';
import { P, resolveUserPath } from './paths.js';
import { c, ask, choose, confirm } from './ui.js';
import fs from 'node:fs';

const PRESETS = [
  { label: 'Groq (fast, free tier)', baseUrl: 'https://api.groq.com/openai/v1', hint: 'https://console.groq.com/keys' },
  { label: 'OpenRouter (free models)', baseUrl: 'https://openrouter.ai/api/v1', hint: 'https://openrouter.ai/keys (free account, no card needed for free models)' },
  { label: 'OpenAI', baseUrl: 'https://api.openai.com/v1', hint: 'https://platform.openai.com/api-keys' },
  { label: 'Other OpenAI-compatible URL (LM Studio, vLLM…)', baseUrl: '', hint: '' },
];

// Models known to handle tool calling well, best first.
const GOOD = [/qwen3/, /qwen2\.5/, /llama3\.[123]/, /mistral/, /gpt-oss/, /command-r/, /firefunction/, /hermes/];
const rank = (n) => {
  const i = GOOD.findIndex((r) => r.test(n));
  return i < 0 ? 99 : i;
};

async function pickOpenRouterFree(m) {
  let all = [];
  try {
    all = await listModelsDetailed(m);
  } catch (e) {
    console.log(c.warn(`  couldn't list models: ${e.message}`));
    return (await ask('  model name (free ones end in :free)')) || '';
  }
  const free = all.filter((x) => x.free);
  if (!free.length) {
    console.log(c.warn('  OpenRouter returned no free models right now.'));
    return (await ask('  model name')) || '';
  }
  // tool-capable first (the agent needs tools to act), then the usual favourites
  free.sort((a, b) => (b.tools === true) - (a.tools === true) || rank(a.id) - rank(b.id) || a.id.localeCompare(b.id));
  const shown = free.slice(0, 20);
  const withTools = free.filter((x) => x.tools).length;
  console.log(c.dim(`  ${free.length} free models, ${withTools} of them can use tools (run commands, edit files).`));
  console.log(c.dim('  Free models have daily request limits on OpenRouter, and every tool step is one request.'));
  const labels = shown.map((x) => x.id + (x.tools ? c.dim('  · can use tools') : c.dim('  · chat only')));
  const i = await choose('  Which free model?', [...labels, c.dim('type a name myself')], 0);
  if (i === shown.length) return (await ask('  model name')) || shown[0].id;
  return shown[i].id;
}

async function pickModel(m) {
  if (m.provider === 'openai' && /openrouter\.ai/i.test(m.baseUrl)) return pickOpenRouterFree(m);
  let models = [];
  try {
    models = await listModels(m);
  } catch (e) {
    console.log(c.warn(`  couldn't list models: ${e.message}`));
  }
  if (m.provider === 'ollama' && !models.length) {
    console.log(c.dim('  No Ollama models found. In another terminal run:  ollama pull qwen2.5:7b'));
    return (await ask('  model name', 'qwen2.5:7b')) || 'qwen2.5:7b';
  }
  if (!models.length) return (await ask('  model name')) || '';
  const sorted = [...models].sort((a, b) => rank(a) - rank(b));
  const shown = sorted.slice(0, 15);
  const labels = shown.map((n) => (rank(n) < 99 ? n + c.dim('  · good with tools') : n));
  const i = await choose('  Which model?', [...labels, c.dim('type a name myself')], 0);
  if (i === shown.length) return (await ask('  model name')) || shown[0];
  return shown[i];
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
