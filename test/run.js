// End-to-end tests against a fake model server. Run: npm test
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const BIN = fileURLToPath(new URL('../bin/tidewire.js', import.meta.url));
const HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'tw-home-'));
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), 'tw-work-'));
fs.writeFileSync(path.join(WORK, 'notes.txt'), 'old notes\n');

// ---- fake model: decides by the last message ----
function decide(messages, hasTools, model) {
  if (model === 'notools' && hasTools) return { error: 'registry.ollama.ai/library/notools does not support tools' };
  const last = messages.at(-1);
  if (last.role === 'tool') return { content: 'Done. Result: ' + String(last.content).split('\n')[0].slice(0, 60) };
  const u = String(last.content).toLowerCase();
  const BROKEN = '<!DOCTYPE html>\n<html>\n<head><link rel="stylesheet" href="styles.css"></head>\n<body>\n<div class class="x">\n<h3>Logs</p>\n</div>\n</body>\n</html>\n';
  const FIXED = '<!DOCTYPE html>\n<html>\n<head><title>ok</title></head>\n<body>\n<div>\n<h3>Logs</h3>\n</div>\n</body>\n</html>\n';
  if (u.startsWith('[tidewire automatic check]') && u.includes('nothing has changed on the computer yet')) {
    // honesty check: an honest model admits it; a liar repeats itself
    if (messages.some((m) => m.role === 'user' && /liar/.test(m.content))) return { content: 'I built the site in /nowhere/tidewire-site/index.html, all done!' };
    return { content: "Sorry, I didn't actually create anything yet." };
  }
  if (u.includes('move it')) return { content: '```json\n{"name": "move_file", "arguments": {"path": "a", "new_path": "b"}}\n```' };
  if (u.includes('shell style')) return { content: 'Writing it now.\n```shell\nwrite_file shellstyle/a.css {"content":"body {\\n\\tmargin: 0;\\n}"}\n```\n' };
  if (u.includes('you did not call any tool')) return { call: { name: 'write_file', args: { path: 'stall/index.html', content: '<!DOCTYPE html>\n<title>Crumbl</title>\n' } } };
  if (u.includes('stall please')) return { content: "Sure! I'll build it from the site-starter template with a split top bar." };
  if (u.includes('tools wrapper')) return { content: '<tools>\n{"name": "list_dir", "arguments": {"path": "."}}\n</tools>' };
  if (u.includes('json call')) return { content: JSON.stringify({ name: 'write_file', arguments: { path: 'crumbl/index.html', content: '<!DOCTYPE html>\n<title>Crumbl</title>\n' } }) };
  if (u.includes('fake build')) return { content: 'I built a new website in /nowhere/tidewire-site: index.html, styles.css and script.js.' };
  if (u.startsWith('[tidewire automatic check]')) {
    const stubborn = messages.some((m) => m.role === 'user' && /stubborn/.test(m.content));
    return { call: { name: 'write_file', args: { path: 'site/index.html', content: stubborn ? BROKEN : FIXED } } };
  }
  if (u.includes('broken site')) return { call: { name: 'write_file', args: { path: 'site/index.html', content: BROKEN } } };
  if (u.includes('which model')) return { content: 'model=' + model };
  if (u.includes('know any skills')) return { content: /site-starter/.test(messages[0].content) && /read_skill/.test(messages[0].content) && /Start every new site from site-starter/.test(messages[0].content) ? 'skills=yes' : 'skills=no' };
  if (u.includes('3d skill')) return { call: { name: 'read_skill', args: { name: 'ascii-3d' } } };
  if (u.includes('your focus')) return { content: /main priority is coding and making websites/.test(messages[0].content) ? 'focus=coding' : 'focus=general' };
  if (u.includes('xml tag question')) return { content: 'In XML you can write <name>Bob</name> for a name tag.' };
  if (u.includes('crumbs')) {
    // a fine-tuned model that writes its tool call as text (seen from the Colab-trained Tidewire model)
    return { content: 'Making it now.\n<xml>\n  <name>write_file</name>\n  <arguments>\n    <path>crumbs/index.html</path>\n    <content><![CDATA[<!DOCTYPE html>\n<svg><path d="M0 0"/></svg>\n<p>a < b & c</p>\n]]></content>\n  </arguments>\n</xml>' };
  }
  if (!hasTools) return { content: 'plain reply (no tools)' };
  if (u.includes('list')) return { call: { name: 'list_dir', args: { path: '.' } } };
  if (u.includes('write')) return { call: { name: 'write_file', args: { path: 'notes.txt', content: 'new notes\n' } } };
  if (u.includes('shell')) return { call: { name: 'run_shell', args: { command: 'echo hello-from-shell' } } };
  if (u.includes('remember')) return { call: { name: 'remember', args: { fact: 'likes Roblox scripting' } } };
  if (u.includes('think')) return { content: '<think>secret reasoning</think>visible answer' };
  return { content: 'hi there' };
}

const server = http.createServer(async (req, res) => {
  let body = '';
  for await (const ch of req) body += ch;
  const j = body ? JSON.parse(body) : {};
  if (req.url === '/api/tags') return res.end(JSON.stringify({ models: [{ name: 'qwen2.5:7b' }, { name: 'notools' }] }));
  if (req.url === '/v1/models') {
    if (req.headers.authorization !== 'Bearer sk-test') { res.statusCode = 401; return res.end('{"error":"bad key"}'); }
    return res.end(JSON.stringify({ data: [{ id: 'llama-3.3-70b' }] }));
  }
  if (req.url === '/api/chat') {
    const d = decide(j.messages, !!j.tools, j.model);
    if (d.error) { res.statusCode = 400; return res.end(JSON.stringify({ error: d.error })); }
    res.setHeader('content-type', 'application/x-ndjson');
    if (d.call) {
      res.write(JSON.stringify({ message: { role: 'assistant', content: '', tool_calls: [{ function: { name: d.call.name, arguments: d.call.args } }] }, done: false }) + '\n');
    } else {
      // stream in small pieces, splitting tags across chunks on purpose
      for (const part of d.content.match(/.{1,4}/gs)) res.write(JSON.stringify({ message: { role: 'assistant', content: part }, done: false }) + '\n');
    }
    return res.end(JSON.stringify({ message: { role: 'assistant', content: '' }, done: true }) + '\n');
  }
  if (req.url === '/openrouter.ai/v1/models') {
    return res.end(JSON.stringify({ data: [
      { id: 'paid/big', pricing: { prompt: '0.000001', completion: '0.000002' }, supported_parameters: ['tools'] },
      { id: 'free/chatty:free', pricing: { prompt: '0', completion: '0' }, supported_parameters: ['temperature'] },
      { id: 'free/agent:free', pricing: { prompt: '0', completion: '0' }, supported_parameters: ['tools', 'temperature'] },
    ] }));
  }
  if (req.url === '/openrouter.ai/v1/chat/completions') {
    if (j.model === 'limit:free') { res.statusCode = 429; return res.end('{"error":{"message":"Rate limit exceeded: free-models-per-day"}}'); }
    if (j.model === 'paid/big') { res.statusCode = 402; return res.end('{"error":{"message":"Insufficient credits"}}'); }
    if (j.model === 'free/chatty:free' && j.tools) { res.statusCode = 404; return res.end('{"error":{"message":"No endpoints found that support tool use. To learn more about provider routing, visit: https://openrouter.ai/docs"}}'); }
    if (req.headers['x-title'] !== 'Tidewire') { res.statusCode = 400; return res.end('missing x-title'); }
    req.url = '/v1/chat/completions';
  }
  if (req.url === '/v1/chat/completions') {
    // check tool message format
    for (const m of j.messages) if (m.role === 'tool' && !m.tool_call_id) { res.statusCode = 400; return res.end('missing tool_call_id'); }
    const d = decide(j.messages, !!j.tools, j.model);
    const msg = d.call
      ? { role: 'assistant', content: null, tool_calls: [{ id: 'call_x', type: 'function', function: { name: d.call.name, arguments: JSON.stringify(d.call.args) } }] }
      : { role: 'assistant', content: d.content };
    return res.end(JSON.stringify({ choices: [{ message: msg }] }));
  }
  res.statusCode = 404;
  res.end('nope');
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const PORT = server.address().port;

function writeCfg(model) {
  fs.mkdirSync(HOME, { recursive: true });
  fs.writeFileSync(path.join(HOME, 'config.json'), JSON.stringify({ model, workdir: WORK }, null, 2));
}

/** Run the CLI; `script` is [[waitForText, lineToSend], …]. */
function cli(args, script = [], timeout = 15000) {
  return new Promise((resolve, reject) => {
    const p = spawn(process.execPath, [BIN, ...args], { env: { ...process.env, TIDEWIRE_HOME: HOME, NO_COLOR: '1' } });
    let out = '';
    let step = 0;
    const timer = setTimeout(() => { p.kill(); reject(new Error(`timeout in "${args.join(' ')}"\n--- output ---\n${out}`)); }, timeout);
    const pump = () => {
      while (step < script.length && out.includes(script[step][0], script[step].from || 0)) {
        const [, line] = script[step];
        script[step + 1] && (script[step + 1].from = out.length);
        if (line === null) p.stdin.end(); else p.stdin.write(line + '\n');
        step++;
      }
    };
    p.stdout.on('data', (d) => { out += d; pump(); });
    p.stderr.on('data', (d) => { out += d; });
    p.on('close', (code) => { clearTimeout(timer); resolve({ code, out }); });
    pump();
  });
}

let failed = 0;
const check = (name, cond, out) => {
  if (cond) console.log('  ✓ ' + name);
  else { failed++; console.log('  ✗ ' + name + '\n' + (out || '').split('\n').map((l) => '      | ' + l).join('\n')); }
};

console.log('tidewire tests');
const ollama = { provider: 'ollama', name: 'qwen2.5:7b', baseUrl: `http://127.0.0.1:${PORT}` };

// help + version
let r = await cli(['--help']);
check('help prints usage', r.code === 0 && r.out.includes('tidewire onboard'), r.out);
r = await cli(['--version']);
check('version', r.out.trim() === JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version, r.out);

// onboard (fully scripted)
fs.rmSync(path.join(HOME, 'config.json'), { force: true });
r = await cli(['onboard'], [
  ['pick a number', '1'],                          // ollama (default URL is not running here)
  ['Ollama URL', ollama.baseUrl],
  ['pick a number', '1'],                          // first = qwen2.5 (good with tools)
  ['called?', 'Saturn'],
  ['works in', WORK],
  ['without asking', ''],
  ['Telegram now?', 'n'],
]);
const saved = JSON.parse(fs.readFileSync(path.join(HOME, 'config.json'), 'utf8'));
check('onboard writes config', r.code === 0 && saved.model.name === 'qwen2.5:7b' && saved.assistantName === 'Saturn' && saved.model.baseUrl === ollama.baseUrl && saved.permissions.run_shell === 'ask', r.out + JSON.stringify(saved));
writeCfg(ollama);

// one-shot chat
r = await cli(['run', 'hello']);
check('run: plain reply', r.code === 0 && r.out.includes('hi there'), r.out);
r = await cli(['run', 'think about it']);
check('run: <think> hidden', r.out.includes('visible answer') && !r.out.includes('secret'), r.out);

// tool, auto-allowed
r = await cli(['run', 'list my files']);
check('list_dir runs without asking', r.out.includes('list_dir') && r.out.includes('Done. Result:'), r.out);

// tool needing approval: deny then allow
r = await cli(['run', 'write the file'], [['allow?', 'n']]);
check('write_file denied leaves file alone', fs.readFileSync(path.join(WORK, 'notes.txt'), 'utf8') === 'old notes\n', r.out);
r = await cli(['run', 'write the file'], [['allow?', 'y']]);
check('write_file allowed writes file', fs.readFileSync(path.join(WORK, 'notes.txt'), 'utf8') === 'new notes\n', r.out);

// shell
r = await cli(['run', 'xml tag question']);
check('text that only looks like a tool call is still shown in full', r.out.includes('In XML you can write <name>Bob</name> for a name tag.'), r.out);
r = await cli(['run', 'move it please']);
check('a made-up tool gets a helpful "no such tool, use run_shell" answer', r.out.includes('move_file') && r.out.includes('There is no tool called') && r.out.includes('Done.'), r.out);
r = await cli(['run', 'shell style please'], [['allow?', 'y']]);
{
  const f = path.join(WORK, 'shellstyle', 'a.css');
  check('"write_file path {json}" in a ```shell block is run, with real new lines, and hidden', fs.existsSync(f) && fs.readFileSync(f, 'utf8') === 'body {\n\tmargin: 0;\n}' && !r.out.includes('```shell') && !r.out.includes('\\n'), r.out);
}
r = await cli(['run', 'stall please'], [['allow?', 'y']]);
check('"I\'ll build it…" with no tool call gets nudged into actually doing it', fs.existsSync(path.join(WORK, 'stall', 'index.html')) && r.out.includes('stopped without doing anything'), r.out);
r = await cli(['run', 'tools wrapper please'], [['allow?', 'y']]);
check('<tools>{json}</tools> call is run and hidden from the screen', r.out.includes('list_dir') && r.out.includes('Done.') && !r.out.includes('<tools>') && !r.out.includes('{"name"'), r.out);
r = await cli(['run', 'json call please'], [['allow?', 'y']]);
{
  const f = path.join(WORK, 'crumbl', 'index.html');
  check('a reply that is only a JSON tool call is run and not shown as raw JSON', fs.existsSync(f) && fs.readFileSync(f, 'utf8').includes('<title>Crumbl</title>') && !r.out.includes('{"name"') && r.out.includes('Done.'), r.out);
}
r = await cli(['run', 'fake build please']);
check('a reply claiming files at a path that does not exist is caught', r.out.includes("doesn't exist") && r.out.includes('Asking the model to actually do it') && r.out.includes("Sorry, I didn't actually create anything yet."), r.out);
r = await cli(['run', 'fake build please, liar']);
check('if the model keeps claiming it, the user is told nothing changed', r.out.includes('nothing on your computer changed'), r.out);
r = await cli(['run', 'make the crumbs page'], [['allow?', 'y']]);
{
  const f = path.join(WORK, 'crumbs', 'index.html');
  const got = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '';
  check('text tool call (<xml><name>…) is run like a real one', got === '<!DOCTYPE html>\n<svg><path d="M0 0"/></svg>\n<p>a < b & c</p>\n' && !r.out.includes('<xml>') && r.out.includes('Done.'), r.out + '\n---\n' + got);
}
r = await cli(['run', 'shell please'], [['allow?', 'y']]);
check('run_shell executes', r.out.includes('hello-from-shell'), r.out);

// memory
r = await cli(['run', 'remember this']);
check('remember saves memory', fs.readFileSync(path.join(HOME, 'memory.md'), 'utf8').includes('likes Roblox scripting'), r.out);
r = await cli(['memory', 'show']);
check('memory show', r.out.includes('likes Roblox scripting'), r.out);

// logs + undo
r = await cli(['logs', '-n', '50']);
check('logs list actions', r.out.includes('write_file') && r.out.includes('run_shell') && r.out.includes('denied'), r.out);
const entries = fs.readFileSync(path.join(HOME, 'logs', 'actions.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
const w = entries.find((e) => e.tool === 'write_file' && e.status === 'done');
r = await cli(['undo', w.id]);
check('undo restores file', fs.readFileSync(path.join(WORK, 'notes.txt'), 'utf8') === 'old notes\n', r.out);
r = await cli(['undo', w.id]);
check('undo twice fails cleanly', r.code === 1 && r.out.includes('gone'), r.out);

// interactive REPL with slash commands
r = await cli([], [['›', '/help'], ['/exit', 'hello'], ['hi there', '/memory'], ['Roblox', '/exit']]);
check('repl: chat + slash commands', r.code === 0 && r.out.includes('hi there') && r.out.includes('/clear'), r.out);

// switch model mid-conversation: list + number, part of a name, unknown name
r = await cli([], [
  ['›', 'which model'], ['model=qwen2.5:7b', '/model'], ['number or name', '2'],
  ['switched to notools', 'which model'], ['model=notools', '/model qwen'],
  ['switched to qwen2.5:7b', '/model nothing-like-this'], ['no model called', 'which model'],
  ['model=qwen2.5:7b', '/exit'],
]);
check('/model: switch by number, by part of a name, reject unknown', r.code === 0 && r.out.includes('conversation kept') && r.out.includes('← current'), r.out);
r = await cli(['model', 'notools']);
check('tidewire model <name> saves to config', JSON.parse(fs.readFileSync(path.join(HOME, 'config.json'), 'utf8')).model.name === 'notools', r.out);
r = await cli(['run', 'which model']);
check('next run uses the switched model', r.out.includes('model=notools'), r.out);
await cli(['model', 'qwen2.5:7b']);

// the tidewire model gets the coding + website focus, other models don't
r = await cli(['run', 'what is your focus']);
check('every model gets the coding + website rules by default', r.out.includes('focus=coding'), r.out);
writeCfg({ ...ollama, name: 'tidewire' });
r = await cli(['run', 'what is your focus']);
check('tidewire model: coding and websites first', r.out.includes('focus=coding'), r.out);
fs.writeFileSync(path.join(HOME, 'config.json'), JSON.stringify({ model: ollama, workdir: WORK, focus: 'general' }));
r = await cli(['run', 'what is your focus']);
check('focus "general" turns the coding rules off', r.out.includes('focus=general'), r.out);
writeCfg(ollama);

// automatic website check: broken site gets caught and fixed
fs.writeFileSync(path.join(HOME, 'config.json'), JSON.stringify({ model: ollama, workdir: WORK, permissions: { write_file: 'allow' } }));
r = await cli(['run', 'make a broken site']);
const siteHtml = fs.readFileSync(path.join(WORK, 'site', 'index.html'), 'utf8');
check('automatic check finds the problems and the model fixes them', r.out.includes('automatic check found') && r.out.includes('should probably be </h3>') && r.out.includes('no problems found') && siteHtml.includes('<h3>Logs</h3>'), r.out);
r = await cli(['run', 'make a broken site, stubborn']);
check('gives up after 2 fix rounds and says what is left', (r.out.match(/automatic check found/g) || []).length === 2 && r.out.includes('still left after fixing'), r.out);
r = await cli(['check', path.join(WORK, 'site')]);
check('tidewire check <folder> lists problems', r.code === 1 && r.out.includes('problem') && r.out.includes('styles.css'), r.out);
fs.writeFileSync(path.join(WORK, 'site', 'index.html'), '<!DOCTYPE html>\n<html><head><title>ok</title></head><body><p>hi</p></body></html>\n');
r = await cli(['check', path.join(WORK, 'site')]);
check('tidewire check: clean folder', r.code === 0 && r.out.includes('no problems found'), r.out);
fs.writeFileSync(path.join(HOME, 'config.json'), JSON.stringify({ model: ollama, workdir: WORK, permissions: { write_file: 'allow' }, checks: false }));
r = await cli(['run', 'make a broken site']);
check('checks can be turned off', !r.out.includes('automatic check'), r.out);
writeCfg(ollama);

// permission deny via config
r = await cli(['config', 'set', 'permissions.run_shell', 'deny']);
r = await cli(['run', 'shell please']);
check('config deny blocks tool', !r.out.includes('[exit code') && r.out.includes("config blocks run_shell"), r.out);
r = await cli(['config', 'get', 'permissions.run_shell']);
check('config get', r.out.includes('deny'), r.out);
await cli(['config', 'set', 'permissions.run_shell', 'ask']);

// model without tools falls back to chat
writeCfg({ ...ollama, name: 'notools' });
r = await cli(['run', 'list my files']);
check('no-tools model falls back', r.out.includes("can't use tools") && r.out.includes('plain reply'), r.out);

// OpenAI-compatible provider with tools
writeCfg({ provider: 'openai', name: 'llama-3.3-70b', baseUrl: `http://127.0.0.1:${PORT}/v1`, apiKey: 'sk-test' });
r = await cli(['run', 'list my files']);
check('openai provider: tool round-trip', r.out.includes('list_dir') && r.out.includes('Done. Result:'), r.out);
r = await cli(['doctor']);
check('doctor passes on openai', r.out.includes('all good'), r.out);
writeCfg({ provider: 'openai', name: 'llama-3.3-70b', baseUrl: `http://127.0.0.1:${PORT}/v1`, apiKey: 'wrong' });
r = await cli(['doctor']);
check('doctor reports bad key', r.out.includes('problem'), r.out);

// skills
const sk = fs.mkdtempSync(path.join(os.tmpdir(), 'tw-skill-'));
fs.writeFileSync(path.join(sk, 'README.md'), '# Invoice parser\nReads PDF invoices and totals them.\n');
r = await cli(['skills', 'add', sk]);
r = await cli(['skills', 'list']);
check('skills add + list', r.out.includes('Invoice parser'), r.out);
check('built-in skills are listed', ['site-starter', 'split-top-bar', 'ascii-3d', 'voxel-wave', 'three-js-hero', 'css-3d-cube', 'tilt-cards', 'typing-terminal'].every((n) => r.out.includes(n)) && r.out.includes('(built in)'), r.out);
writeCfg(ollama);
r = await cli(['run', 'do you know any skills?']);
check('the model is told about the skills and to use them', r.out.includes('skills=yes'), r.out);
r = await cli(['run', 'use the 3d skill']);
check('read_skill returns a built-in skill', r.out.includes('read_skill') && r.out.includes('Done. Result: # ASCII 3D'), r.out);
fs.mkdirSync(path.join(HOME, 'skills', 'ascii-3d'), { recursive: true });
fs.writeFileSync(path.join(HOME, 'skills', 'ascii-3d', 'README.md'), '# My own knot\nmine\n');
r = await cli(['run', 'use the 3d skill']);
check('your own skill with the same name wins', r.out.includes('Done. Result: # My own knot'), r.out);
fs.rmSync(path.join(HOME, 'skills', 'ascii-3d'), { recursive: true });
r = await cli(['skills', 'remove', 'voxel-wave']);
check("built-in skills can't be removed", r.code === 1 && r.out.includes('built into Tidewire'), r.out);

// OpenRouter: onboarding shows only free models, tool-capable first
const OR = `http://127.0.0.1:${PORT}/openrouter.ai/v1`;
fs.rmSync(path.join(HOME, 'config.json'), { force: true });
r = await cli(['onboard'], [
  ['pick a number', '2'],          // cloud API
  ['pick a number', '4'],          // other URL
  ['base URL', OR],
  ['API key', 'sk-test'],
  ['pick a number', '1'],
  ['called?', ''],
  ['works in', WORK],
  ['without asking', ''],
  ['Telegram now?', 'n'],
]);
let cfg2 = JSON.parse(fs.readFileSync(path.join(HOME, 'config.json'), 'utf8'));
check('openrouter onboard: free + tools model first', cfg2.model.name === 'free/agent:free' && !r.out.includes('paid/big') && r.out.includes('chat only'), r.out);
r = await cli(['run', 'list my files']);
check('openrouter free model: tool round-trip', r.out.includes('list_dir') && r.out.includes('Done. Result:'), r.out);
writeCfg({ ...cfg2.model, name: 'limit:free' });
r = await cli(['run', 'hello']);
check('openrouter 429: friendly limit message', r.code === 1 && r.out.includes('Free-model limit reached'), r.out);
writeCfg({ ...cfg2.model, name: 'paid/big' });
r = await cli(['run', 'hello']);
check('openrouter 402: tells you to pick a free model', r.code === 1 && r.out.includes(':free'), r.out);
writeCfg({ ...cfg2.model, name: 'free/chatty:free' });
r = await cli(['run', 'list my files']);
check('openrouter model without tools: falls back to chat', r.out.includes("can't use tools") && r.out.includes('plain reply'), r.out);

// start without telegram token
writeCfg(ollama);
r = await cli(['start']);
check('start explains missing token', r.code === 1 && r.out.includes('Telegram bot token'), r.out);
r = await cli(['status']);
check('status', r.out.includes('not running'), r.out);

// unreachable ollama gives a helpful error
writeCfg({ ...ollama, baseUrl: 'http://127.0.0.1:1' });
r = await cli(['run', 'hello']);
check('unreachable Ollama: helpful message', r.code === 1 && r.out.includes('Is it running'), r.out);

server.close();
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
