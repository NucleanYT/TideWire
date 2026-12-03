// Unit tests for text tool calls (models that write a tool call as plain text). Run: node test/textcalls.js
import { extractTextToolCalls as x } from '../src/textcalls.js';

const NAMES = ['run_shell', 'read_file', 'write_file', 'list_dir', 'web_fetch', 'remember', 'read_skill'];
let failed = 0;
function check(name, ok, detail) {
  console.log((ok ? '  ✓ ' : '  ✗ ') + name);
  if (!ok) { failed++; console.log('    ' + JSON.stringify(detail).slice(0, 600)); }
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

let r = x('<tool_call>\n{"name": "list_dir", "arguments": {"path": "."}}\n</tool_call>', NAMES);
check('<tool_call> JSON', r.calls.length === 1 && r.calls[0].name === 'list_dir' && same(r.calls[0].args, { path: '.' }) && r.content === '', r);

r = x('Sure.\n<tool_call>{"name":"run_shell","arguments":"{\\"command\\":\\"ls\\"}"}</tool_call>\n<tool_call>{"name":"read_file","arguments":{"path":"a.txt"}}</tool_call>', NAMES);
check('two <tool_call>s, string arguments, text kept', r.calls.length === 2 && r.calls[0].args.command === 'ls' && r.calls[1].name === 'read_file' && r.content === 'Sure.', r);

const html = '<!DOCTYPE html>\n<svg><path d="M1 1"/></svg>\n<p>1 < 2</p>\n';
r = x(`<xml>\n  <name>write_file</name>\n  <arguments>\n    <path>crumbs/index.html</path>\n    <content><![CDATA[${html}]]></content>\n  </arguments>\n</xml>`, NAMES);
check('<xml><name> with CDATA content (the Colab model)', r.calls.length === 1 && r.calls[0].name === 'write_file' && r.calls[0].args.path === 'crumbs/index.html' && r.calls[0].args.content === html && r.content === '', r);

r = x('<name>write_file</name><arguments><path>s.svg</path><content>\n<svg><path d="M0 0"/></svg>\n</content></arguments>', NAMES);
check('<name> without CDATA keeps tags inside content', r.calls.length === 1 && r.calls[0].args.content === '<svg><path d="M0 0"/></svg>\n' && r.calls[0].args.path === 's.svg', r);

r = x('<name>run_shell</name><arguments>{"command": "echo hi"}</arguments>', NAMES);
check('<name> with JSON arguments', r.calls.length === 1 && r.calls[0].args.command === 'echo hi', r);

r = x('<function=write_file>\n<parameter=path>\na.txt\n</parameter>\n<parameter=content>\nhello\n</parameter>\n</function>', NAMES);
check('<function=…><parameter=…> (Qwen3-Coder)', r.calls.length === 1 && same(r.calls[0].args, { path: 'a.txt', content: 'hello' }), r);

r = x('```json\n{"name": "remember", "arguments": {"fact": "likes 3D"}}\n```', NAMES);
check('reply that is only a JSON call', r.calls.length === 1 && r.calls[0].name === 'remember' && r.calls[0].args.fact === 'likes 3D', r);

r = x('<xml><name>write_file</name><arguments><path>a.html</path><content><![CDATA[<html>', NAMES);
check('unfinished call is left as text', r.calls.length === 0 && r.content.includes('<xml>'), r);

r = x('<tool_call>{"name": "delete_everything", "arguments": {}}</tool_call>', NAMES);
check('unknown tool name is ignored', r.calls.length === 0, r);

r = x('Use JSON like {"name": "x"} in your config, and <name>Bob</name> is a tag.', NAMES);
check('ordinary text is not mistaken for a call', r.calls.length === 0 && r.content.startsWith('Use JSON'), r);

r = x('{"name": "Crumbs", "arguments": "none"}', NAMES);
check('JSON that is not a tool call stays text', r.calls.length === 0, r);

if (failed) { console.log(`\n${failed} failed`); process.exit(1); }
