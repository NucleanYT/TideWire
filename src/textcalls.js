// Some models (small ones, or fine-tunes) write a tool call as plain text instead of
// using the API's tool-call field, so Ollama/OpenRouter hand it back as an ordinary reply.
// This finds those text tool calls so Tidewire can still run them. Recognised forms:
//   <tool_call>{"name": "...", "arguments": {...}}</tool_call>            (Qwen, Hermes)
//   <xml><name>write_file</name><arguments><path>a</path><content><![CDATA[...]]></content></arguments></xml>
//   <function=write_file><parameter=path>a</parameter>...</function>     (Qwen3-Coder)
//   a JSON call anywhere: {"name": "...", "arguments": {...}}, bare, in ```json or in <tools>…</tools>
//   a tool name then JSON arguments: write_file C:\\site\\styles.css {"content": "...", "path": "..."}
// Only names of real tools are accepted, and an unfinished call is left alone.

function jsonCall(text, names) {
  let o;
  try {
    o = JSON.parse(text);
  } catch {
    return null;
  }
  if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
  const name = o.name || o.function?.name || o.tool;
  let args = o.arguments ?? o.parameters ?? o.function?.arguments ?? o.args ?? {};
  if (typeof args === 'string') {
    try {
      args = JSON.parse(args);
    } catch {
      return null;
    }
  }
  if (!args || typeof args !== 'object' || Array.isArray(args)) return null;
  // a tool Tidewire doesn't have (models invent move_file, open_browser…): still return it, so the
  // model gets told which tools exist instead of the call being shown as text and nothing happening
  if (!names.has(name) && !(typeof name === 'string' && /^[a-z][a-z0-9_]{2,40}$/.test(name) && ('arguments' in o || 'parameters' in o))) return null;
  return { name, args };
}

/** Index just past the } that closes the { at i (strings respected), or -1 if it never closes. */
function jsonEnd(text, i) {
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let j = i; j < text.length; j++) {
    const ch = text[j];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === '"') inStr = false;
    } else if (ch === '"') inStr = true;
    else if (ch === '{') depth++;
    else if (ch === '}' && --depth === 0) return j + 1;
  }
  return -1;
}

/** Reads <key>value</key> pairs (values may be CDATA) one after another. */
function xmlArgs(body) {
  const t = body.trim();
  if (t.startsWith('{')) {
    try {
      return JSON.parse(t);
    } catch {
      return null;
    }
  }
  const args = {};
  let pos = 0;
  while (pos < body.length) {
    const open = /<([A-Za-z_][\w-]*)\s*>/g;
    open.lastIndex = pos;
    const m = open.exec(body);
    if (!m) break;
    const key = m[1];
    let start = m.index + m[0].length;
    let value;
    let end;
    const rest = body.slice(start);
    const cdata = rest.match(/^\s*<!\[CDATA\[/);
    if (cdata) {
      const close = body.indexOf(']]>', start + cdata[0].length);
      if (close < 0) return null; // unfinished
      value = body.slice(start + cdata[0].length, close);
      end = body.indexOf(`</${key}>`, close + 3);
    } else {
      // file contents can hold tags of their own (an SVG <path>), so take the last closing tag for them
      end = key === 'content' ? body.lastIndexOf(`</${key}>`) : body.indexOf(`</${key}>`, start);
      if (end < start) return null;
      value = body.slice(start, end);
      if (key === 'content') value = value.replace(/^\n/, '');
    }
    if (end < 0) return null;
    args[key] = value;
    pos = end + key.length + 3;
  }
  return args;
}

/**
 * @param {string} content the model's reply text
 * @param {Iterable<string>} toolNames names of the tools the model may call
 * @returns {{content: string, calls: {id: string, name: string, args: object}[]}}
 */
export function extractTextToolCalls(content, toolNames) {
  const names = new Set(toolNames);
  const text = String(content || '');
  const calls = [];
  const spans = [];
  const add = (call, start, end) => {
    if (!call) return;
    calls.push({ id: 'text_call_' + (calls.length + 1), name: call.name, args: call.args });
    spans.push([start, end]);
  };

  for (const m of text.matchAll(/<tool_call>\s*([\s\S]*?)\s*<\/tool_call>/g)) add(jsonCall(m[1], names), m.index, m.index + m[0].length);

  // tool name, maybe a path, then JSON arguments: write_file C:\a\b.css {"content": "…", "path": "…"}
  // (often inside a ```shell block)
  for (const m of text.matchAll(/\b([a-z][a-z_]{2,30})\b([^\n{`]{0,300}?)\{\s*"/g)) {
    if (!names.has(m[1])) continue;
    const open = m.index + m[0].length - text.slice(m.index, m.index + m[0].length).match(/\{\s*"$/)[0].length;
    const stop = jsonEnd(text, open);
    if (stop < 0) continue;
    let args;
    try {
      args = JSON.parse(text.slice(open, stop));
    } catch {
      continue;
    }
    if (!args || typeof args !== 'object' || Array.isArray(args) || 'name' in args) continue;
    const between = m[2].trim().replace(/^["']|["']$/g, '');
    if (between && !args.path && /^(?:[A-Za-z]:\\|~|\/|\.{0,2}[\w-])/.test(between) && !/\s{2,}/.test(between)) args.path = between;
    let start = m.index;
    let end = stop;
    const before = text.slice(0, start).match(/```[\w-]*\s*$/);
    if (before) {
      const close = text.slice(end).match(/^\s*```/);
      if (close) {
        start -= before[0].length;
        end += close[0].length;
      }
    }
    add({ name: m[1], args }, start, end);
  }

  // a JSON call anywhere, bare or wrapped: <tools>{…}</tools>, <tool>…, ```json …```
  for (const m of text.matchAll(/\{\s*"(?:name|function|tool)"\s*:/g)) {
    const stop = jsonEnd(text, m.index);
    if (stop < 0) continue; // unfinished
    const call = jsonCall(text.slice(m.index, stop), names);
    if (!call) continue;
    let start = m.index;
    let end = stop;
    const before = text.slice(0, start).match(/(?:<([A-Za-z_][\w-]*)>|```(?:json)?)\s*$/);
    if (before) {
      const close = text.slice(end).match(before[1] ? new RegExp(`^\\s*</${before[1]}>`) : /^\s*```/);
      if (close) {
        start -= before[0].length;
        end += close[0].length;
      }
    }
    add(call, start, end);
  }

  for (const m of text.matchAll(/<name>\s*([\w-]+)\s*<\/name>\s*<arguments>([\s\S]*?)<\/arguments>/g)) {
    if (!names.has(m[1])) continue;
    const args = xmlArgs(m[2]);
    if (!args) continue;
    // include a wrapper like <xml>…</xml> or <tool>…</tool> around it
    let start = m.index;
    let end = m.index + m[0].length;
    const before = text.slice(0, start).match(/<([A-Za-z_][\w-]*)>\s*$/);
    if (before) {
      const close = text.slice(end).match(new RegExp(`^\\s*</${before[1]}>`));
      if (close) {
        start -= before[0].length;
        end += close[0].length;
      }
    }
    add({ name: m[1], args }, start, end);
  }

  for (const m of text.matchAll(/<function=([\w-]+)>([\s\S]*?)<\/function>/g)) {
    if (!names.has(m[1])) continue;
    const args = {};
    for (const p of m[2].matchAll(/<parameter=([\w-]+)>\n?([\s\S]*?)\n?<\/parameter>/g)) args[p[1]] = p[2];
    add({ name: m[1], args }, m.index, m.index + m[0].length);
  }

  if (!calls.length) return { content: text, calls };
  // drop overlapping matches, keep text order
  const order = spans.map((s, i) => i).sort((a, b) => spans[a][0] - spans[b][0]);
  const keep = [];
  let lastEnd = -1;
  for (const i of order) {
    if (spans[i][0] >= lastEnd) {
      keep.push(i);
      lastEnd = spans[i][1];
    }
  }
  let rest = '';
  let at = 0;
  for (const i of keep) {
    rest += text.slice(at, spans[i][0]);
    at = spans[i][1];
  }
  rest += text.slice(at);
  return {
    content: rest.replace(/\n{3,}/g, '\n\n').trim(),
    calls: keep.map((i, n) => ({ ...calls[i], id: 'text_call_' + (n + 1) })),
  };
}
