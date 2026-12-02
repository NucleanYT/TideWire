// Shared model listing and switching, used by setup, the chat, the CLI and Telegram.
import * as config from './config.js';
import { listModels, listModelsDetailed } from './model.js';

// Models known to handle tool calling well, best first.
const GOOD = [/qwen3/, /qwen2\.5/, /llama3\.[123]/, /llama-3\.[123]/, /mistral/, /gpt-oss/, /command-r/, /firefunction/, /hermes/];
export const rank = (n) => {
  const i = GOOD.findIndex((r) => r.test(n));
  return i < 0 ? 99 : i;
};

export const isOpenRouter = (m) => m.provider === 'openai' && /openrouter\.ai/i.test(m.baseUrl || '');

/**
 * What the user can pick from, best first.
 * Returns { items: [{id, note}], all: [id], heading } — items is the short list to show, all is everything valid.
 */
export async function modelOptions(m, max = 20) {
  if (isOpenRouter(m)) {
    const all = await listModelsDetailed(m);
    const free = all.filter((x) => x.free);
    free.sort((a, b) => (b.tools === true) - (a.tools === true) || rank(a.id) - rank(b.id) || a.id.localeCompare(b.id));
    const withTools = free.filter((x) => x.tools).length;
    return {
      items: free.slice(0, max).map((x) => ({ id: x.id, note: x.tools ? 'can use tools' : 'chat only' })),
      all: free.map((x) => x.id),
      heading: `${free.length} free models, ${withTools} can use tools`,
    };
  }
  const ids = await listModels(m);
  const sorted = [...ids].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
  return {
    items: sorted.slice(0, max).map((id) => ({ id, note: rank(id) < 99 ? 'good with tools' : '' })),
    all: sorted,
    heading: m.provider === 'ollama' ? `${ids.length} models downloaded in Ollama` : `${ids.length} models`,
  };
}

/**
 * Turn what the user typed (a number from the list, a full name, or part of a name) into a model id.
 * Returns { id } or { matches: [...] } (ambiguous) or { none: true }.
 */
export function resolveModel(opts, input) {
  const s = String(input || '').trim();
  if (!s) return { none: true };
  if (/^\d+$/.test(s) && opts?.items?.length) {
    const it = opts.items[Number(s) - 1];
    return it ? { id: it.id } : { none: true };
  }
  if (!opts) return { id: s }; // couldn't list models: trust the user
  const low = s.toLowerCase();
  const exact = opts.all.find((id) => id.toLowerCase() === low || id.toLowerCase() === low + ':latest');
  if (exact) return { id: exact };
  const parts = low.split(/\s+/);
  const hits = opts.all.filter((id) => parts.every((p) => id.toLowerCase().includes(p)));
  if (hits.length === 1) return { id: hits[0] };
  if (hits.length > 1) return { matches: hits.slice(0, 8) };
  return { none: true };
}

/** Save the new model to config.json (re-reading it first so nothing else is overwritten) and update cfg in memory. */
export function applyModel(cfg, id) {
  const fresh = config.load();
  fresh.model.name = id;
  config.save(fresh);
  cfg.model.name = id;
}
