// Talks to the model: Ollama's native API, or any OpenAI-compatible API (Groq, OpenRouter, OpenAI, LM Studio…).

export class NoToolsError extends Error {}

const trim = (u) => String(u || '').replace(/\/+$/, '');

function parseArgs(a) {
  if (a && typeof a === 'object') return a;
  if (typeof a === 'string' && a.trim()) {
    try {
      return JSON.parse(a);
    } catch {
      return {};
    }
  }
  return {};
}

// Messages are kept in a neutral shape:
//   { role: 'system'|'user'|'assistant', content, toolCalls?: [{id, name, args}] }
//   { role: 'tool', id, name, content }
function toOllama(m) {
  if (m.role === 'tool') return { role: 'tool', content: m.content, tool_name: m.name };
  const o = { role: m.role, content: m.content || '' };
  if (m.toolCalls?.length) o.tool_calls = m.toolCalls.map((t) => ({ function: { name: t.name, arguments: t.args } }));
  return o;
}

function toOpenAI(m) {
  if (m.role === 'tool') return { role: 'tool', tool_call_id: m.id, content: m.content };
  const o = { role: m.role, content: m.content || (m.toolCalls?.length ? null : '') };
  if (m.toolCalls?.length)
    o.tool_calls = m.toolCalls.map((t) => ({ id: t.id, type: 'function', function: { name: t.name, arguments: JSON.stringify(t.args || {}) } }));
  return o;
}

// Some models (qwen3, deepseek-r1) wrap reasoning in <think>…</think>; hide it from the reply.
function makeThinkFilter(onText) {
  let inThink = false;
  let buf = '';
  return (chunk) => {
    buf += chunk;
    let out = '';
    for (;;) {
      if (inThink) {
        const e = buf.indexOf('</think>');
        if (e < 0) { buf = buf.slice(-8); return out && onText?.(out); }
        buf = buf.slice(e + 8);
        inThink = false;
      } else {
        const s = buf.indexOf('<think>');
        if (s < 0) {
          // keep a possible partial "<think" at the end
          const keep = buf.lastIndexOf('<');
          const safe = keep >= 0 && buf.length - keep < 7 ? keep : buf.length;
          out += buf.slice(0, safe);
          buf = buf.slice(safe);
          return out && onText?.(out);
        }
        out += buf.slice(0, s);
        buf = buf.slice(s + 7);
        inThink = true;
      }
    }
  };
}
const stripThink = (s) => String(s || '').replace(/<think>[\s\S]*?<\/think>/g, '').replace(/^[\s\S]*?<\/think>/, '').trim();

export async function chat(model, messages, tools, { onText, signal } = {}) {
  return model.provider === 'ollama'
    ? ollamaChat(model, messages, tools, onText, signal)
    : openaiChat(model, messages, tools, onText, signal);
}

async function ollamaChat(m, messages, tools, onText, signal) {
  const body = { model: m.name, messages: messages.map(toOllama), stream: true };
  if (tools?.length) body.tools = tools;
  let r;
  try {
    r = await fetch(trim(m.baseUrl) + '/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal,
    });
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    throw new Error(`Can't reach Ollama at ${m.baseUrl}. Is it running? (start the Ollama app, or run "ollama serve")`);
  }
  if (!r.ok) {
    const t = await r.text();
    if (/does not support tools/i.test(t)) throw new NoToolsError(t);
    if (r.status === 404 && /not found/i.test(t)) throw new Error(`Model "${m.name}" isn't downloaded. Run: ollama pull ${m.name}`);
    throw new Error(`Ollama ${r.status}: ${t.slice(0, 300)}`);
  }
  const emit = makeThinkFilter(onText);
  let content = '';
  const calls = [];
  const dec = new TextDecoder();
  let buf = '';
  for await (const chunk of r.body) {
    buf += dec.decode(chunk, { stream: true });
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (!line) continue;
      let j;
      try {
        j = JSON.parse(line);
      } catch {
        continue;
      }
      if (j.error) {
        if (/does not support tools/i.test(j.error)) throw new NoToolsError(j.error);
        throw new Error('Ollama: ' + j.error);
      }
      const msg = j.message || {};
      if (msg.content) {
        content += msg.content;
        emit(msg.content);
      }
      for (const tc of msg.tool_calls || []) {
        calls.push({ id: 'call_' + calls.length, name: tc.function?.name, args: parseArgs(tc.function?.arguments) });
      }
    }
  }
  return { content: stripThink(content), toolCalls: calls.filter((c) => c.name) };
}

async function openaiChat(m, messages, tools, onText, signal) {
  const body = { model: m.name, messages: messages.map(toOpenAI) };
  if (tools?.length) body.tools = tools;
  let r;
  try {
    r = await fetch(trim(m.baseUrl) + '/chat/completions', {
      method: 'POST',
      headers: apiHeaders(m),
      body: JSON.stringify(body),
      signal,
    });
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    throw new Error(`Can't reach ${m.baseUrl}: ${e.message}`);
  }
  if (!r.ok) {
    const t = await r.text();
    if ((r.status === 400 || r.status === 404) && /tool/i.test(t) && /(support|not available|endpoints)/i.test(t)) throw new NoToolsError(t);
    if (r.status === 401) throw new Error('The API key was rejected (401). Update it with: tidewire config set model.apiKey <key>');
    if (r.status === 402) throw new Error(`"${m.name}" isn't free and this account has no credits. Pick a free model (its name ends in :free) with: tidewire onboard`);
    if (r.status === 429) {
      const free = /:free$/.test(m.name);
      throw new Error(
        free
          ? 'Free-model limit reached (OpenRouter allows a limited number of free requests per minute and per day, and every tool step counts). Wait a minute, try tomorrow, or switch to Ollama or another free model with: tidewire onboard'
          : 'Rate limited by the API (429). Wait a moment and try again.'
      );
    }
    if (r.status === 404 && /no endpoints/i.test(t)) throw new Error(`"${m.name}" isn't available right now. Pick another model with: tidewire onboard`);
    throw new Error(`API ${r.status}: ${t.slice(0, 300)}`);
  }
  const j = await r.json();
  const msg = j.choices?.[0]?.message || {};
  const content = stripThink(msg.content);
  if (content) onText?.(content);
  const calls = (msg.tool_calls || []).map((tc, i) => ({
    id: tc.id || 'call_' + i,
    name: tc.function?.name,
    args: parseArgs(tc.function?.arguments),
  }));
  return { content, toolCalls: calls.filter((c) => c.name) };
}

function apiHeaders(m) {
  const h = { 'content-type': 'application/json', authorization: 'Bearer ' + m.apiKey };
  if (/openrouter\.ai/i.test(m.baseUrl)) {
    h['HTTP-Referer'] = 'https://github.com/NucleanYT/tidewire';
    h['X-Title'] = 'Tidewire';
  }
  return h;
}

/** Models with details where the API gives them: { id, free, tools } (free/tools are null when unknown). */
export async function listModelsDetailed(m) {
  if (m.provider === 'ollama') return (await listModels(m)).map((id) => ({ id, free: true, tools: null }));
  const r = await fetch(trim(m.baseUrl) + '/models', { headers: apiHeaders(m), signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`API ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const j = await r.json();
  return (j.data || []).map((x) => {
    const p = x.pricing;
    const free = /:free$/.test(x.id) || (p ? Number(p.prompt) === 0 && Number(p.completion) === 0 : null);
    const tools = Array.isArray(x.supported_parameters) ? x.supported_parameters.includes('tools') : null;
    return { id: x.id, free: p || /:free$/.test(x.id) ? free : null, tools };
  });
}

export async function listModels(m) {
  if (m.provider === 'ollama') {
    const r = await fetch(trim(m.baseUrl) + '/api/tags', { signal: AbortSignal.timeout(5000) });
    if (!r.ok) throw new Error(`Ollama ${r.status}`);
    const j = await r.json();
    return (j.models || []).map((x) => x.name);
  }
  const r = await fetch(trim(m.baseUrl) + '/models', { headers: apiHeaders(m), signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`API ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const j = await r.json();
  return (j.data || []).map((x) => x.id).sort();
}
