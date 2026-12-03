// /install-tidewire-model against a fake Ollama (new and old create APIs).
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const BIN = fileURLToPath(new URL('../bin/tidewire.js', import.meta.url));
const HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'tw-tm-'));
let models = ['qwen2.5:7b'], oldApi = false, pulled = [], created = [], trainedExists = false, trainedTools = true;
const TRAINED = 'hf.co/TideWire/tidewire-coder-7b-GGUF:Q4_K_M';
const srv = http.createServer(async (req, res) => {
  let b = ''; for await (const ch of req) b += ch; const j = b ? JSON.parse(b) : {};
  if (req.url === '/api/tags') return res.end(JSON.stringify({ models: models.map((name) => ({ name })) }));
  if (req.url === '/api/show') return res.end(JSON.stringify({ capabilities: j.model === TRAINED && !trainedTools ? ['completion'] : ['completion', 'tools'] }));
  if (req.url === '/api/pull') {
    pulled.push(j.model);
    if (j.model === TRAINED && !trainedExists) { res.statusCode = 500; return res.end('{"error":"pull model manifest: file does not exist"}'); }
    res.write(JSON.stringify({ status: 'pulling manifest' }) + '\n');
    for (const done of [0, 5e8, 1e9, 1.9e9]) res.write(JSON.stringify({ status: 'pulling abcdef123', total: 1.9e9, completed: done }) + '\n');
    res.write(JSON.stringify({ status: 'verifying sha256 digest' }) + '\n');
    if (!models.includes(j.model)) models.push(j.model);
    return res.end(JSON.stringify({ status: 'success' }) + '\n');
  }
  if (req.url === '/api/create') {
    if (oldApi && !j.modelfile) { res.statusCode = 400; return res.end('{"error":"modelfile required"}'); }
    created.push(j);
    models.push('tidewire:latest');
    return res.end(JSON.stringify({ status: 'success' }) + '\n');
  }
  if (req.url === '/api/chat') return res.end(JSON.stringify({ message: { role: 'assistant', content: 'model=' + j.model }, done: true }) + '\n');
  res.statusCode = 404; res.end();
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const U = `http://127.0.0.1:${srv.address().port}`;
const cfgFile = path.join(HOME, 'config.json');
function cli(args, script = [], env = {}) {
  return new Promise((resolve, reject) => {
    const p = spawn(process.execPath, [BIN, ...args], { env: { ...process.env, TIDEWIRE_HOME: HOME, NO_COLOR: '1', PATH: '/usr/bin:/bin', ...env } });
    let out = '', step = 0, from = 0;
    const t = setTimeout(() => { p.kill(); reject(new Error('timeout\n' + out)); }, 20000);
    const pump = () => { while (step < script.length && out.includes(script[step][0], from)) { from = out.length; p.stdin.write(script[step][1] + '\n'); step++; } };
    p.stdout.on('data', (d) => { out += d; pump(); }); p.stderr.on('data', (d) => (out += d));
    p.on('close', (code) => { clearTimeout(t); resolve({ code, out }); });
  });
}
let failed = 0; const check = (n, c, out) => { console.log((c ? '  ✓ ' : '  ✗ ') + n); if (!c) { failed++; console.log(out); } };
console.log('tidewire model tests');
try {
  // currently on OpenRouter; install from inside the chat
  fs.writeFileSync(cfgFile, JSON.stringify({ model: { provider: 'openai', name: 'x:free', baseUrl: U + '/v1', apiKey: 'sk-keep' } }));
  let r = await cli([], [['›', '/install-tidewire-model'], ['pick a number', '1'], ['Switch Tidewire', 'y'], ['carry on', 'hi'], ['model=', '/exit']], { TIDEWIRE_NO_UPDATE_CHECK: '1', TIDEWIRE_OLLAMA_URL: U });
  let cfg = JSON.parse(fs.readFileSync(cfgFile, 'utf8'));
  check('chat: /install-tidewire-model pulls the base model with progress', pulled.includes('qwen2.5-coder:3b') && r.out.includes('100%'), r.out);
  check('builds "tidewire" from the base with persona + settings', created[0]?.model === 'tidewire' && created[0]?.from === 'qwen2.5-coder:3b' && created[0]?.parameters?.num_ctx === 16384 && /You are Tidewire/.test(created[0]?.system) && /websites/.test(created[0]?.system), JSON.stringify(created[0]));
  check('switches to it, keeps the API key, chat continues on it', cfg.model.provider === 'ollama' && cfg.model.name === 'tidewire' && cfg.model.baseUrl === U && cfg.model.apiKey === 'sk-keep' && r.out.includes('model=tidewire'), r.out + JSON.stringify(cfg));
} catch (e) { failed++; console.log(e.message); }
try {
  // older Ollama: falls back to a Modelfile; CLI command with a size
  oldApi = true; created = []; models = ['qwen2.5:7b'];
  fs.writeFileSync(cfgFile, JSON.stringify({ model: { provider: 'ollama', name: 'qwen2.5:7b', baseUrl: U } }));
  const r = await cli(['install-model', 'large'], [['Switch Tidewire', 'y']]);
  const cfg = JSON.parse(fs.readFileSync(cfgFile, 'utf8'));
  check('older Ollama: builds from a Modelfile', /FROM qwen2\.5-coder:14b/.test(created[0]?.modelfile || '') && /PARAMETER num_ctx 8192/.test(created[0]?.modelfile) && cfg.model.name === 'tidewire', r.out + JSON.stringify(created));
} catch (e) { failed++; console.log(e.message); }
try {
  // standard size: trained model missing → falls back to the plain coder base
  oldApi = false; created = []; pulled = []; trainedExists = false;
  fs.writeFileSync(cfgFile, JSON.stringify({ model: { provider: 'ollama', name: 'm', baseUrl: U } }));
  let r = await cli(['install-model', 'standard'], [['Switch Tidewire', 'y']]);
  check('trained model not on Hugging Face yet: falls back to qwen2.5-coder:7b', pulled[0] === TRAINED && pulled[1] === 'qwen2.5-coder:7b' && created[0]?.from === 'qwen2.5-coder:7b' && r.out.includes("isn't published yet, using Qwen 2.5 Coder instead"), r.out);
  // trained model exists and can use tools → used
  created = []; pulled = []; trainedExists = true; trainedTools = true;
  r = await cli(['install-model', 'standard'], [['Switch Tidewire', 'y']]);
  check('trained model available: tidewire is built from it', pulled.length === 1 && created[0]?.from === TRAINED && r.out.includes('fine-tuned'), r.out);
  // trained model exists but Ollama can't use tools with it → fallback
  created = []; pulled = []; trainedTools = false;
  r = await cli(['install-model', 'standard'], [['Switch Tidewire', 'y']]);
  check('trained model without tool support: falls back', created[0]?.from === 'qwen2.5-coder:7b', r.out);
} catch (e) { failed++; console.log(e.message); }
try {
  fs.writeFileSync(cfgFile, JSON.stringify({ model: { provider: 'ollama', name: 'm', baseUrl: 'http://127.0.0.1:1' } }));
  const r = await cli(['install-model', 'small']);
  check('Ollama not running: explains how to get it', r.out.includes("Ollama isn't running") && r.out.includes('winget install Ollama.Ollama'), r.out);
} catch (e) { failed++; console.log(e.message); }
srv.close();
console.log(failed ? `${failed} failed` : 'all passed'); process.exit(failed ? 1 : 0);
