// Streaming (SSE) from OpenAI-compatible APIs, live progress, and the "model went silent" timeout.
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const BIN = fileURLToPath(new URL('../bin/tidewire.js', import.meta.url));
const HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'tw-st-'));
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), 'tw-stw-'));
const sse = (res, events, delay = 30) => {
  res.setHeader('content-type', 'text/event-stream');
  let i = 0;
  const next = () => {
    if (i >= events.length) return res.end('data: [DONE]\n\n');
    const e = events[i++];
    res.write(typeof e === 'string' ? e : 'data: ' + JSON.stringify(e) + '\n\n');
    setTimeout(next, delay);
  };
  next();
};
const delta = (d) => ({ choices: [{ delta: d }] });
const srv = http.createServer(async (req, res) => {
  let b = ''; for await (const c of req) b += c; const j = b ? JSON.parse(b) : {};
  const last = j.messages?.at(-1);
  const u = String(last?.content || '').toLowerCase();
  if (req.url === '/v1/chat/completions') {
    if (!j.stream) { res.statusCode = 400; return res.end('expected stream'); }
    if (last.role === 'tool') return sse(res, [delta({ content: 'Wrote it: ' }), delta({ content: String(last.content).split('\n')[0] })]);
    if (u.includes('silent')) { res.setHeader('content-type', 'text/event-stream'); res.write(': OPENROUTER PROCESSING\n\n'); return; } // then nothing
    if (u.includes('midfail')) return sse(res, [delta({ content: 'Sta' }), { error: { code: 429, message: 'Rate limit exceeded: free-models-per-day' } }]);
    if (u.includes('page')) return sse(res, [
      delta({ role: 'assistant', content: null, tool_calls: [{ index: 0, id: 'call_a', type: 'function', function: { name: 'write_file', arguments: '' } }] }),
      delta({ tool_calls: [{ index: 0, function: { arguments: '{"path": "site/index.html", ' } }] }),
      delta({ tool_calls: [{ index: 0, function: { arguments: '"content": "<h1>Hi</h1>' } }] }),
      delta({ tool_calls: [{ index: 0, function: { arguments: '\\n"}' } }] }),
    ], 300);
    return sse(res, [': OPENROUTER PROCESSING\n\n', delta({ reasoning: 'hmm' }), delta({ reasoning: ' let me think' }), delta({ content: 'Hello' }), delta({ content: ' from the' }), delta({ content: ' stream!' })], 250);
  }
  if (req.url === '/api/chat') { res.setHeader('content-type', 'application/x-ndjson'); return; } // Ollama that never answers
  res.statusCode = 404; res.end();
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const U = `http://127.0.0.1:${srv.address().port}`;
const cfg = (model) => fs.writeFileSync(path.join(HOME, 'config.json'), JSON.stringify({ model, workdir: WORK, permissions: { write_file: 'allow' } }));
function cli(args, env = {}) {
  return new Promise((resolve) => {
    const p = spawn(process.execPath, [BIN, ...args], { env: { ...process.env, TIDEWIRE_HOME: HOME, NO_COLOR: '1', TIDEWIRE_NO_UPDATE_CHECK: '1', ...env } });
    let out = ''; p.stdout.on('data', (d) => (out += d)); p.stderr.on('data', (d) => (out += d));
    p.on('close', (code) => resolve({ code, out }));
  });
}
let failed = 0; const check = (n, c, out) => { console.log((c ? '  ✓ ' : '  ✗ ') + n); if (!c) { failed++; console.log(out); } };
console.log('streaming tests');
const OR = { provider: 'openai', name: 'openrouter/free', baseUrl: U + '/v1', apiKey: 'k' };
cfg(OR);
let r = await cli(['run', 'hello']);
check('streams text in pieces (reasoning + keep-alives ignored)', r.code === 0 && r.out.includes('Hello from the stream!') && !r.out.includes('hmm'), r.out);
r = await cli(['run', 'make a page']);
check('tool call assembled from pieces and run', fs.existsSync(path.join(WORK, 'site', 'index.html')) && fs.readFileSync(path.join(WORK, 'site', 'index.html'), 'utf8') === '<h1>Hi</h1>\n' && r.out.includes('Wrote it:'), r.out);
r = await cli(['run', 'midfail please']);
check('error inside the stream: friendly message', r.code === 1 && r.out.includes('Free-model limit reached'), r.out);
let t0 = Date.now();
r = await cli(['run', 'stay silent'], { TIDEWIRE_IDLE_TIMEOUT_MS: '1500' });
check('silent model: gives up with a clear message', r.code === 1 && r.out.includes('sent nothing for 2 seconds') && r.out.includes('/model') && Date.now() - t0 < 10000, r.out);
cfg({ provider: 'ollama', name: 'slowpoke', baseUrl: U });
t0 = Date.now();
r = await cli(['run', 'hi'], { TIDEWIRE_IDLE_TIMEOUT_MS: '1000' });
check('silent Ollama: waits longer (2.5x), then explains', r.code === 1 && r.out.includes('sent nothing for 3 seconds') && r.out.includes('Ollama is running') && Date.now() - t0 >= 2400, r.out);

// live status line on a real terminal (uses `script` to fake a TTY)
cfg(OR);
const hasScript = spawnSync('script', ['--version']).status === 0;
const tty = (prompt) => new Promise((resolve) => {
  const cmd = `TIDEWIRE_HOME=${HOME} TIDEWIRE_NO_UPDATE_CHECK=1 ${process.execPath} ${BIN} run "${prompt}"`;
  const p = spawn('script', ['-qec', cmd, '/dev/null'], { stdio: ['ignore', 'pipe', 'pipe'] });
  let out = ''; p.stdout.on('data', (d) => (out += d));
  const t = setTimeout(() => p.kill(), 20000);
  p.on('close', () => { clearTimeout(t); resolve(out); });
});
if (hasScript) {
  let out = await tty('make a page');
  check('terminal shows "writing index.html… N chars" while the file is generated', /writing index\.html… \d+ chars/.test(out), out.slice(0, 2000));
  out = await tty('hello');
  check('terminal shows "thinking…" then the reply with the ∿ marker', /thinking… \d+s/.test(out) && /∿ .*Hello from the stream!/.test(out), out.slice(0, 2000));
} else console.log('  (skipped TTY checks: no `script` command)');
srv.close();
console.log(failed ? `${failed} failed` : 'all passed'); process.exit(failed ? 1 : 0);
