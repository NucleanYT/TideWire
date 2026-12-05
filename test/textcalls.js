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
check('made-up tool is passed on (so the model is told it does not exist)', r.calls.length === 1 && r.calls[0].name === 'delete_everything', r);

r = x('Sure:\n```json\n{"name": "move_file", "arguments": {"path":"C:\\\\Users\\\\me\\\\Crumbl", "new_path":"C:\\\\Users\\\\me\\\\Downloads"}}\n```\nThis will move it.', NAMES);
check('made-up move_file in a ```json block (seen from the trained model)', r.calls.length === 1 && r.calls[0].name === 'move_file' && r.calls[0].args.new_path === 'C:\\Users\\me\\Downloads' && !r.content.includes('```'), r);

r = x('Use JSON like {"name": "x"} in your config, and <name>Bob</name> is a tag.', NAMES);
check('ordinary text is not mistaken for a call', r.calls.length === 0 && r.content.startsWith('Use JSON'), r);

r = x('{"name": "Crumbs", "arguments": "none"}', NAMES);
check('JSON that is not a tool call stays text', r.calls.length === 0, r);

// the system prompt names the real model, so small models stop claiming to be GPT-4
const { systemPrompt } = await import('../src/agent.js');
const base = { assistantName: 'Tidewire', workdir: '~' };
let sp = systemPrompt({ ...base, model: { provider: 'ollama', name: 'tidewire:latest' } }, false, { memory: '', skills: [] });
check('system prompt names the tidewire model (Ollama, Qwen 2.5 Coder)', sp.includes('"tidewire"') && sp.includes('Qwen 2.5 Coder') && sp.includes('through Ollama') && sp.includes('Never claim to be a different model'), sp.slice(0, 400));
sp = systemPrompt({ ...base, model: { provider: 'openai', name: 'qwen/qwen3-coder:free', baseUrl: 'https://openrouter.ai/api/v1' } }, false, { memory: '', skills: [] });
check('system prompt names an OpenRouter model', sp.includes('"qwen/qwen3-coder:free"') && sp.includes('through OpenRouter') && !sp.includes("Tidewire's own model"), sp.slice(0, 400));

// honesty check helpers
const { falseClaim, mentionedPaths } = await import('../src/agent.js');
const lie = 'I built a new website for Tidewire in C:\\Users\\Ιωάννης\\tidewire-site:\n- index.html\nI opened it with run_shell: Start-Process "C:\\Users\\Ιωάννης\\tidewire-site\\index.html"';
check('finds the Windows paths in the real made-up reply', same(mentionedPaths(lie), ['C:\\Users\\Ιωάννης\\tidewire-site', 'C:\\Users\\Ιωάννης\\tidewire-site\\index.html']), mentionedPaths(lie));
check('made-up build at a missing path is flagged', /doesn't exist/.test(falseClaim(lie, { wrote: 0 }, () => false)), falseClaim(lie, { wrote: 0 }, () => false));
check('not flagged when the path really exists', falseClaim(lie, { wrote: 0 }, () => true) === '', '');
check('not flagged when files were written this request', falseClaim(lie, { wrote: 1 }, () => false) === '', '');
check('not flagged for answers without a path ("I created index.html earlier")', falseClaim('I created index.html and styles.css earlier.', { wrote: 0 }, () => false) === '', '');
check('URLs and /commands are not paths', same(mentionedPaths('see https://openrouter.ai/api/v1 or type /model tidewire'), []), mentionedPaths('see https://openrouter.ai/api/v1 or type /model tidewire'));

r = x('<tools>\n{"name": "read_skill", "arguments": {"name": "site-starter"}}\n</tools>', NAMES);
check('<tools>{…}</tools> wrapper (seen from the trained model)', r.calls.length === 1 && r.calls[0].name === 'read_skill' && r.calls[0].args.name === 'site-starter' && r.content === '', r);

r = x('Let me grab the starter.\n{"name": "read_skill", "arguments": {"name": "split-top-bar"}} and then build.', NAMES);
check('JSON call in the middle of text', r.calls.length === 1 && r.calls[0].args.name === 'split-top-bar' && r.content.startsWith('Let me grab') && r.content.includes('and then build'), r);

r = x('{"name": "write_file", "arguments": {"path": "a.html", "content": "<p>{\\"x\\": \\"}\\"}</p>"}}', NAMES);
check('braces and quotes inside strings do not break the JSON scan', r.calls.length === 1 && r.calls[0].args.content === '<p>{"x": "}"}</p>', r);

r = x('{"name": "write_file", "arguments": {"path": "a.html", "content": "<html', NAMES);
check('unfinished JSON call is left alone', r.calls.length === 0, r);

r = x('### Step 3\n```shell\nwrite_file C:\\Users\\me\\voxel-executor\\styles.css {"content":"* { box-sizing: border-box; }\\nbody {\\n\\tmargin: 0;\\n}", "path":"C:\\\\Users\\\\me\\\\voxel-executor\\\\styles.css"}\n```\n\n### Step 4\n```shell\nwrite_file C:\\Users\\me\\voxel-executor\\script.js {"content":"console.log(1);\\n"}\n```\nDone.', NAMES);
check('"write_file <path> {json}" in ```shell blocks (seen from the trained model)', r.calls.length === 2 && r.calls[0].args.path === 'C:\\Users\\me\\voxel-executor\\styles.css' && r.calls[0].args.content === '* { box-sizing: border-box; }\nbody {\n\tmargin: 0;\n}' && r.calls[1].args.path === 'C:\\Users\\me\\voxel-executor\\script.js' && !r.content.includes('write_file') && r.content.includes('Done.'), r);

r = x('You could call write_file with a path and content to save it.', NAMES);
check('mentioning a tool name in a sentence is not a call', r.calls.length === 0, r);

const { stalled } = await import('../src/agent.js');
check('stalling: "Sure! I\'ll build it…" with nothing done', stalled("Sure! I'll build it from the site-starter template with a split top bar, 3D cards and a typing terminal."), '');
check('not stalling: an offer ("want me to…?")', !stalled("Done! Want me to open it?") && !stalled("I'll make it blue if you want."), '');
check('not stalling: a normal answer', !stalled('A for loop repeats code a set number of times.'), '');

const { checkHtml } = await import('../src/check.js');
const leftover = checkHtml('<!DOCTYPE html>\n<html><head><title>x</title></head><body>\n<div><!-- put a 3D skill here, e.g. ascii-3d --></div>\n<footer>© Your name</footer>\n</body></html>\n').issues;
check('checker flags "put X here" comments and starter example text', leftover.some((i) => /put something here/.test(i)) && leftover.some((i) => /never replaced/.test(i)), leftover);

if (failed) { console.log(`\n${failed} failed`); process.exit(1); }
