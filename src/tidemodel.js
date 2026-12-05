// "tidewire" — Tidewire's own Ollama model: an open coding model (Qwen 2.5 Coder, tool-capable)
// packaged with Tidewire's personality, a coding + website focus and settings tuned for agent work.
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import * as config from './config.js';
import { c, choose, confirm } from './ui.js';

export const MODEL_NAME = 'tidewire';

// Fine-tuned on Tidewire's own conversations (training/train-tidewire.ipynb), hosted on Hugging Face.
// Used when available; otherwise the plain Qwen 2.5 Coder base below is used.
export const TRAINED = {
  standard: process.env.TIDEWIRE_TRAINED_STANDARD || 'hf.co/TideWire/tidewire-coder-7b-GGUF:Q4_K_M',
};

export const SIZES = [
  { key: 'small', base: 'qwen2.5-coder:3b', download: '~1.9 GB', vram: 4, ctx: 16384, label: 'Small · fast, works on most PCs' },
  { key: 'standard', base: 'qwen2.5-coder:7b', download: '~4.7 GB', vram: 8, ctx: 16384, label: 'Standard · best balance' },
  { key: 'large', base: 'qwen2.5-coder:14b', download: '~9 GB', vram: 12, ctx: 8192, label: 'Large · best code, needs a 12 GB+ GPU' },
];

export const PERSONA = `You are Tidewire, an open-source AI agent that runs on the user's own computer.
Your main specialty is coding and building websites: HTML, CSS, JavaScript, TypeScript, React, Node.js and Python.
You write complete, working code with no placeholders, and modern, responsive, good-looking web pages.
You are friendly, direct and practical, with a light sense of humour. Keep explanations short; let the code speak.
When you have tools, use them to actually do things instead of explaining how. Look before you change anything.
Never claim you did something you did not do. If you are unsure, say so.`;

export const PARAMS = (size) => ({
  num_ctx: size.ctx, // Ollama's default context is small and cuts long agent tasks off
  temperature: 0.2, // steadier tool calls and fewer made-up details
  num_predict: 12000, // a full website is ~6k tokens; stop runaway replies long before they fill the context
  top_p: 0.9,
  repeat_penalty: 1.1,
});

export function modelfile(size) {
  const p = PARAMS(size);
  return [
    `# Tidewire model (${size.key}), built by "tidewire install-model"`,
    `FROM ${size.base}`,
    ...Object.entries(p).map(([k, v]) => `PARAMETER ${k} ${v}`),
    `SYSTEM """${PERSONA}"""`,
    '',
  ].join('\n');
}

/** Graphics card memory in GB and its name, if an NVIDIA card is found. */
export function detectGpu() {
  try {
    const r = spawnSync('nvidia-smi', ['--query-gpu=memory.total,name', '--format=csv,noheader,nounits'], { encoding: 'utf8', timeout: 5000, windowsHide: true });
    if (r.status !== 0 || !r.stdout) return null;
    const [mem, ...name] = r.stdout.trim().split('\n')[0].split(',');
    const gb = Math.round(Number(mem) / 1024);
    return gb ? { gb, name: name.join(',').trim() } : null;
  } catch {
    return null;
  }
}

export function recommend(gpu) {
  if (!gpu) return 1;
  if (gpu.gb >= 16) return 2;
  if (gpu.gb >= 8) return 1;
  return 0;
}

const trim = (u) => String(u || '').replace(/\/+$/, '');

async function readNdjson(res, onLine) {
  const dec = new TextDecoder();
  let buf = '';
  for await (const chunk of res.body) {
    buf += dec.decode(chunk, { stream: true });
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (!line) continue;
      let j;
      try { j = JSON.parse(line); } catch { continue; }
      if (j.error) throw new Error(j.error);
      onLine(j);
    }
  }
  if (buf.trim()) {
    const j = JSON.parse(buf);
    if (j.error) throw new Error(j.error);
    onLine(j);
  }
}

const gb = (n) => (n / 1e9).toFixed(n > 1e10 ? 0 : 1) + ' GB';

/** Download a base model with a progress bar. */
export async function pull(baseUrl, model) {
  const r = await fetch(trim(baseUrl) + '/api/pull', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model, name: model, stream: true }),
  });
  if (!r.ok) throw new Error(`Ollama couldn't download ${model}: ${(await r.text()).slice(0, 200)}`);
  const tty = process.stdout.isTTY;
  let lastPct = -1;
  let lastStatus = '';
  await readNdjson(r, (j) => {
    if (j.total && j.completed !== undefined) {
      const pct = Math.floor((j.completed / j.total) * 100);
      if (pct === lastPct) return;
      lastPct = pct;
      const w = 28;
      const bar = '█'.repeat(Math.round((pct / 100) * w)).padEnd(w, '░');
      const line = `  ${c.acc(bar)} ${String(pct).padStart(3)}%  ${gb(j.completed)} / ${gb(j.total)}`;
      if (tty) process.stdout.write('\r' + line);
      else if (pct % 25 === 0) console.log(line);
    } else if (j.status && j.status !== lastStatus) {
      if (tty && lastPct >= 0) process.stdout.write('\n');
      lastPct = -1;
      lastStatus = j.status;
      if (!/^pulling [0-9a-f]{6,}|^success$/.test(j.status)) console.log(c.dim('  ' + j.status));
    }
  });
  if (tty && lastPct >= 0) process.stdout.write('\n');
}

/** Build the "tidewire" model. Tries the current Ollama API, then the older Modelfile one. */
export async function create(baseUrl, size) {
  const url = trim(baseUrl) + '/api/create';
  const show = (j) => j.status && !/^(using|reading|creating) |^success$/.test(j.status) && console.log(c.dim('  ' + j.status));
  let r = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model: MODEL_NAME, from: size.base, system: PERSONA, parameters: PARAMS(size), stream: true }),
  });
  if (r.ok) {
    try {
      return await readNdjson(r, show);
    } catch (e) {
      if (!/from|modelfile|invalid|required/i.test(e.message)) throw e;
    }
  }
  // older Ollama (before 0.5.5) only understands a Modelfile
  r = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: MODEL_NAME, model: MODEL_NAME, modelfile: modelfile(size), stream: true }),
  });
  if (!r.ok) throw new Error(`Ollama couldn't build the model: ${(await r.text()).slice(0, 200)}`);
  await readNdjson(r, show);
}

/** Does Ollama say this model can use tools? true / false, or null if this Ollama doesn't report it. */
async function supportsTools(baseUrl, name) {
  try {
    const r = await fetch(trim(baseUrl) + '/api/show', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ model: name, name }),
      signal: AbortSignal.timeout(10000),
    });
    const j = await r.json();
    if (Array.isArray(j.capabilities)) return j.capabilities.includes('tools');
    if (typeof j.template === 'string') return /\.Tools/.test(j.template);
  } catch {}
  return null;
}

async function hasModel(baseUrl, name) {
  const r = await fetch(trim(baseUrl) + '/api/tags', { signal: AbortSignal.timeout(5000) });
  const j = await r.json();
  return (j.models || []).some((m) => m.name === name || m.name === name + ':latest');
}

/** The whole guided flow. `cfg` is the live config; returns true if Tidewire now uses the model. */
export async function installTidewireModel(cfg, { sizeKey } = {}) {
  const baseUrl = cfg.model.provider === 'ollama' && cfg.model.baseUrl ? cfg.model.baseUrl : process.env.TIDEWIRE_OLLAMA_URL || 'http://127.0.0.1:11434';
  console.log(`\n${c.acc('  ∿∿')} ${c.bold('Install the Tidewire model')}`);
  console.log(c.dim('  Your own "tidewire" model in Ollama, built for coding and making websites:'));
  console.log(c.dim('  Qwen 2.5 Coder with Tidewire\'s personality and agent settings. Free, private, on your PC.\n'));

  try {
    await fetch(trim(baseUrl) + '/api/tags', { signal: AbortSignal.timeout(4000) });
  } catch {
    console.log(c.err(`  ✗ Ollama isn't running at ${baseUrl}.`));
    console.log(c.dim('    Install it (Windows: winget install Ollama.Ollama, or https://ollama.com/download),'));
    console.log(c.dim('    open the Ollama app, then run /install-tidewire-model again.'));
    return false;
  }

  let size = SIZES.find((s) => s.key === sizeKey);
  if (!size) {
    const gpu = detectGpu();
    const rec = recommend(gpu);
    if (gpu) console.log(c.dim(`  found ${gpu.name} with ${gpu.gb} GB`));
    const i = await choose(
      '  Which size?',
      SIZES.map((s, k) => `${s.label} ${c.dim(`(${s.download} download)`)}${k === rec ? c.ok('  ← recommended') : ''}`),
      rec
    );
    size = SIZES[i];
  }

  // prefer the version fine-tuned on Tidewire's conversations, if there is one for this size
  let build = size;
  const trained = TRAINED[size.key];
  if (trained) {
    console.log(`\n  ${c.bold('1/2')} downloading the trained Tidewire model ${c.dim('(only the first time)')}`);
    try {
      await pull(baseUrl, trained);
      const tools = await supportsTools(baseUrl, trained);
      if (tools === false) throw new Error('this Ollama version cannot use tools with it');
      build = { ...size, base: trained };
    } catch (e) {
      const unpublished = /does not exist|not found|manifest|401|404/i.test(e.message);
      console.log(
        unpublished
          ? c.dim('  the fine-tuned version isn\'t published yet, using Qwen 2.5 Coder instead')
          : c.warn(`  the fine-tuned model isn't usable here (${e.message.split('\n')[0]}), using Qwen 2.5 Coder instead`)
      );
    }
  }
  if (build === size) {
    console.log(`\n  ${c.bold('1/2')} downloading ${size.base} ${c.dim('(only the first time)')}`);
    await pull(baseUrl, size.base);
  }
  console.log(`  ${c.bold('2/2')} building ${c.acc('tidewire')}${build.base !== size.base ? c.dim(' (fine-tuned)') : ''}`);
  await create(baseUrl, build);
  if (!(await hasModel(baseUrl, MODEL_NAME))) throw new Error('Ollama finished but the tidewire model is missing. Try again, or run: ollama list');
  console.log(c.ok(`  ✓ the tidewire model is ready`) + c.dim(`  (also works outside Tidewire: ollama run tidewire)`));

  if (cfg.model.provider === 'ollama' && cfg.model.name.replace(/:latest$/, '') === MODEL_NAME) {
    console.log(c.dim('  Tidewire is already using it.'));
    return true;
  }
  if (!(await confirm('  Switch Tidewire to it now?', true))) {
    console.log(c.dim('  ok. Switch later with: /model tidewire'));
    return false;
  }
  const fresh = config.load();
  fresh.model = { ...fresh.model, provider: 'ollama', baseUrl, name: MODEL_NAME };
  config.save(fresh);
  Object.assign(cfg.model, fresh.model);
  console.log(c.ok('  ✓ Tidewire now runs on the tidewire model'));
  if (fresh.model.apiKey) console.log(c.dim('    your API key is kept, so you can switch back with tidewire onboard'));
  return true;
}
