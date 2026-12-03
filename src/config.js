import fs from 'node:fs';
import os from 'node:os';
import { P, ensureDirs } from './paths.js';

export const DEFAULTS = {
  assistantName: 'Tidewire',
  autoUpdate: 'ask', // "ask" when a new version is out, "always" update without asking, or "off"
  focus: 'coding', // "coding" (coding + website rules) or "general"
  checks: true, // automatically check websites the AI writes and make it fix problems
  model: {
    provider: 'ollama', // "ollama" or "openai" (any OpenAI-compatible API: Groq, OpenRouter, OpenAI…)
    name: '',
    baseUrl: 'http://127.0.0.1:11434',
    apiKey: '',
  },
  workdir: os.homedir(),
  permissions: {
    run_shell: 'ask',
    write_file: 'ask',
    read_file: 'allow',
    list_dir: 'allow',
    web_fetch: 'allow',
    remember: 'allow',
    read_skill: 'allow',
  },
  telegram: {
    token: '',
    ownerId: null,
    pairCode: '',
  },
};

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);

function merge(base, over) {
  const out = { ...base };
  for (const [k, v] of Object.entries(over || {})) {
    out[k] = isObj(v) && isObj(base[k]) ? merge(base[k], v) : v;
  }
  return out;
}

export function exists() {
  return fs.existsSync(P.config);
}

export function load() {
  if (!exists()) return merge(DEFAULTS, {});
  let raw;
  try {
    raw = JSON.parse(fs.readFileSync(P.config, 'utf8'));
  } catch (e) {
    throw new Error(`Could not read ${P.config}: ${e.message}. Fix the JSON or run "tidewire onboard" again.`);
  }
  return merge(DEFAULTS, raw);
}

export function save(cfg) {
  ensureDirs();
  fs.writeFileSync(P.config, JSON.stringify(cfg, null, 2) + '\n', { mode: 0o600 });
}

export function getKey(cfg, key) {
  return key.split('.').reduce((o, k) => (o == null ? undefined : o[k]), cfg);
}

export function setKey(cfg, key, value) {
  const parts = key.split('.');
  let o = cfg;
  for (const k of parts.slice(0, -1)) {
    if (!isObj(o[k])) o[k] = {};
    o = o[k];
  }
  let v = value;
  if (value === 'true') v = true;
  else if (value === 'false') v = false;
  else if (value === 'null') v = null;
  else if (/^-?\d+(\.\d+)?$/.test(value) && !key.endsWith('token') && !key.endsWith('apiKey')) v = Number(value);
  o[parts.at(-1)] = v;
  return cfg;
}

/** Config with secrets masked, for printing. */
export function redacted(cfg) {
  const c = JSON.parse(JSON.stringify(cfg));
  const mask = (s) => (s ? s.slice(0, 4) + '…' + s.slice(-2) : '');
  if (c.model?.apiKey) c.model.apiKey = mask(c.model.apiKey);
  if (c.telegram?.token) c.telegram.token = mask(c.telegram.token);
  return c;
}
