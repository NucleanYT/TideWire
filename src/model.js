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

export async function chat(model, messages, tools, { onText, signal, onProgress } = {}) {
  return model.provider === 'ollama'
    ? ollamaChat(model, messages, tools, onText, signal, onProgress)
    : openaiChat(model, messages, tools, onText, signal, onProgress);
}

async function ollamaChat(m, messages, tools, onText, signal, onProgress) {
  const body = { model: m.name, messages: messages.map(toOllama), stream: true };
  if (tools?.length) body.tools = tools;
  // local models can take a while to load into the GPU, so be more patient than with APIs
  const guard = idleGuard(signal, 2.5);
  const started = Date.now();
  const progress = (p) => onProgress?.({ ...p, seconds: Math.round((Date.now() - started) / 1000) });
  try {
    let r;
    try {
      progress({ phase: 'waiting' });
      r = await fetch(trim(m.baseUrl) + '/api/chat', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
        signal: guard.signal,
      });
    } catch (e) {
      if (guard.wasIdle()) throw idleError(m, 2.5);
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
    let pieces = 0;
    const calls = [];
    const dec = new TextDecoder();
    let buf = '';
    try {
      for await (const chunk of r.body) {
        guard.kick();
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
          pieces++;
          if (msg.thinking) progress({ phase: 'thinking' });
          if (msg.content) {
            content += msg.content;
            emit(msg.content);
            progress({ phase: 'text', chars: content.length });
            if (content.length > MAX_REPLY_CHARS) throw new Error(`${m.name} kept writing without stopping (${Math.round(content.length / 1000)}k characters), so I stopped it. It's probably stuck repeating itself. Try again with a shorter request, or a stronger model with /model.`);
          } else if (!msg.thinking && !j.done) progress({ phase: 'text', chars: content.length, pieces });
          for (const tc of msg.tool_calls || []) {
            calls.push({ id: 'call_' + calls.length, name: tc.function?.name, args: parseArgs(tc.function?.arguments) });
          }
        }
      }
    } catch (e) {
      if (guard.wasIdle()) throw idleError(m, 2.5);
      throw e;
    }
    return { content: stripThink(content), toolCalls: calls.filter((c) => c.name) };
  } finally {
    guard.done();
  }
}

// A whole website is ~20k characters; far beyond that, a local model is almost always stuck in a loop.
const MAX_REPLY_CHARS = Number(process.env.TIDEWIRE_MAX_REPLY_CHARS) || 80000;

// Stop waiting if the model sends nothing at all for this long (it may be overloaded or stuck).
const IDLE_MS = Number(process.env.TIDEWIRE_IDLE_TIMEOUT_MS) || 120000;

/** An AbortSignal that fires on the user's signal or when `kick()` isn't called for IDLE_MS. */
function idleGuard(userSignal, factor = 1) {
  const ctl = new AbortController();
  let timer;
  let idle = false;
  const kick = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      idle = true;
      ctl.abort();
    }, IDLE_MS * factor);
  };
  const onUser = () => ctl.abort();
  if (userSignal?.aborted) ctl.abort();
  userSignal?.addEventListener('abort', onUser, { once: true });
  kick();
  return {
    signal: ctl.signal,
    kick,
    done: () => {
      clearTimeout(timer);
      userSignal?.removeEventListener('abort', onUser);
    },
    wasIdle: () => idle,
  };
}

const idleError = (m, factor = 1) =>
  new Error(
    `${m.name} sent nothing for ${Math.round((IDLE_MS * factor) / 1000)} seconds, so I stopped waiting. ` +
      (m.provider === 'ollama' ? 'Check that Ollama is running and the model fits your GPU, or try a smaller one with /model.' : 'Free models are often busy: try again, or pick a faster one with /model.')
  );

async function openaiChat(m, messages, tools, onText, signal, onProgress) {
  const body = { model: m.name, messages: messages.map(toOpenAI), stream: true };
  if (tools?.length) body.tools = tools;
  const guard = idleGuard(signal);
  const started = Date.now();
  try {
    let r;
    try {
      r = await fetch(trim(m.baseUrl) + '/chat/completions', {
        method: 'POST',
        headers: apiHeaders(m),
        body: JSON.stringify(body),
        signal: guard.signal,
      });
    } catch (e) {
      if (guard.wasIdle()) throw idleError(m);
      if (e.name === 'AbortError') throw e;
      throw new Error(`Can't reach ${m.baseUrl}: ${e.message}`);
    }
    if (!r.ok) {
      const t = await r.text();
      throw apiError(m, r.status, t);
    }

    // Some servers ignore stream:true and answer with plain JSON.
    if (!/event-stream/i.test(r.headers.get('content-type') || '')) {
      const j = await r.json();
      if (j.error) throw apiError(m, j.error.code || 500, JSON.stringify(j.error));
      const msg = j.choices?.[0]?.message || {};
      const content = stripThink(msg.content);
      if (content) onText?.(content);
      const calls = (msg.tool_calls || []).map((tc, i) => ({ id: tc.id || 'call_' + i, name: tc.function?.name, args: parseArgs(tc.function?.arguments) }));
      return { content, toolCalls: calls.filter((c) => c.name) };
    }

    const emit = makeThinkFilter(onText);
    let content = '';
    const calls = []; // by index: { id, name, args (string) }
    const dec = new TextDecoder();
    let buf = '';
    const progress = (p) => onProgress?.({ ...p, seconds: Math.round((Date.now() - started) / 1000) });
    progress({ phase: 'waiting' });
    try {
      for await (const chunk of r.body) {
        guard.kick();
        buf += dec.decode(chunk, { stream: true });
        let i;
        while ((i = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, i).trim();
          buf = buf.slice(i + 1);
          if (!line || line.startsWith(':')) {
            if (line) progress({ phase: 'waiting' }); // ": OPENROUTER PROCESSING" keep-alives
            continue;
          }
          if (!line.startsWith('data:')) continue;
          const data = line.slice(5).trim();
          if (data === '[DONE]') continue;
          let j;
          try {
            j = JSON.parse(data);
          } catch {
            continue;
          }
          if (j.error) throw apiError(m, j.error.code || 500, JSON.stringify(j.error));
          const d = j.choices?.[0]?.delta || {};
          if (d.reasoning || d.reasoning_content) progress({ phase: 'thinking' });
          if (d.content) {
            content += d.content;
            emit(d.content);
          }
          for (const tc of d.tool_calls || []) {
            const k = tc.index ?? calls.length;
            const slot = (calls[k] ||= { id: '', name: '', args: '' });
            if (tc.id) slot.id = tc.id;
            if (tc.function?.name) slot.name += tc.function.name;
            if (tc.function?.arguments) slot.args += tc.function.arguments;
            const a = slot.args;
            const file = /"path"\s*:\s*"([^"]+)"/.exec(a)?.[1];
            progress({ phase: 'tool', name: slot.name, file, chars: a.length });
          }
        }
      }
    } catch (e) {
      if (guard.wasIdle()) throw idleError(m);
      throw e;
    }
    const toolCalls = calls
      .filter((c) => c && c.name)
      .map((c, i) => ({ id: c.id || 'call_' + i, name: c.name, args: parseArgs(c.args) }));
    return { content: stripThink(content), toolCalls };
  } finally {
    guard.done();
  }
}

function apiError(m, status, t) {
  status = Number(status) || 500;
  if ((status === 400 || status === 404) && /tool/i.test(t) && /(support|not available|endpoints)/i.test(t)) return new NoToolsError(t);
  if (status === 401) return new Error('The API key was rejected (401). Update it with: tidewire config set model.apiKey <key>');
  if (status === 402) return new Error(`"${m.name}" isn't free and this account has no credits. Pick a free model (its name ends in :free) with /model`);
  if (status === 429) {
    const free = /:free$|\/free$/.test(m.name);
    return new Error(
      free
        ? 'Free-model limit reached (OpenRouter allows a limited number of free requests per minute and per day, and every tool step counts). Wait a minute, try tomorrow, or switch to Ollama or another free model with /model'
        : 'Rate limited by the API (429). Wait a moment and try again.'
    );
  }
  if (status === 404 && /no endpoints/i.test(t)) return new Error(`"${m.name}" isn't available right now. Pick another model with /model`);
  return new Error(`API ${status}: ${String(t).slice(0, 300)}`);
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
