// Self-update against a fake GitHub: npm really installs a newer package into a throwaway prefix.
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const BIN = path.join(ROOT, 'bin', 'tidewire.js');
const HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'tw-up-'));
const PREFIX = fs.mkdtempSync(path.join(os.tmpdir(), 'tw-prefix-'));
const BUILD = fs.mkdtempSync(path.join(os.tmpdir(), 'tw-build-'));

// a "newer release": copy of this package with version 9.9.9
for (const f of ['package.json', 'README.md', 'LICENSE']) fs.copyFileSync(path.join(ROOT, f), path.join(BUILD, f));
fs.cpSync(path.join(ROOT, 'bin'), path.join(BUILD, 'bin'), { recursive: true });
fs.cpSync(path.join(ROOT, 'src'), path.join(BUILD, 'src'), { recursive: true });
const pkg = JSON.parse(fs.readFileSync(path.join(BUILD, 'package.json'), 'utf8')); pkg.version = '9.9.9';
fs.writeFileSync(path.join(BUILD, 'package.json'), JSON.stringify(pkg));
const tgz = path.join(BUILD, execSync('npm pack --silent', { cwd: BUILD }).toString().trim().split('\n').pop());

let latest = '9.9.9';
const srv = http.createServer((req, res) => {
  if (req.url.startsWith('/package.json')) return res.end(JSON.stringify({ version: latest }));
  if (req.url === '/pkg.tgz') return fs.createReadStream(tgz).pipe(res);
  if (req.url === '/api/tags') return res.end('{"models":[{"name":"m"}]}');
  if (req.url === '/api/chat') return res.end(JSON.stringify({ message: { role: 'assistant', content: 'hi' }, done: true }) + '\n');
  res.statusCode = 404; res.end();
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const U = `http://127.0.0.1:${srv.address().port}`;
fs.writeFileSync(path.join(HOME, 'config.json'), JSON.stringify({ model: { provider: 'ollama', name: 'm', baseUrl: U } }));
const ENV = { ...process.env, TIDEWIRE_HOME: HOME, NO_COLOR: '1', TIDEWIRE_UPDATE_URL: U + '/package.json', TIDEWIRE_TARBALL: U + '/pkg.tgz', npm_config_prefix: PREFIX, TIDEWIRE_TEST_TTY: '1' };

function cli(args, script = [], timeout = 60000) {
  return new Promise((resolve, reject) => {
    const p = spawn(process.execPath, [BIN, ...args], { env: ENV });
    let out = '', step = 0, from = 0;
    const t = setTimeout(() => { p.kill(); reject(new Error('timeout\n' + out)); }, timeout);
    const pump = () => { while (step < script.length && out.includes(script[step][0], from)) { from = out.length; p.stdin.write(script[step][1] + '\n'); step++; } };
    p.stdout.on('data', (d) => { out += d; pump(); }); p.stderr.on('data', (d) => (out += d));
    p.on('close', (code) => { clearTimeout(t); resolve({ code, out }); });
  });
}
const installed = () => { try { const d = fs.readdirSync(PREFIX, { recursive: true }).find((f) => f.endsWith(path.join('tidewire', 'package.json'))); return d ? JSON.parse(fs.readFileSync(path.join(PREFIX, d), 'utf8')).version : null; } catch { return null; } };
let failed = 0; const check = (n, c, out) => { console.log((c ? '  ✓ ' : '  ✗ ') + n); if (!c) { failed++; console.log(out); } };
console.log('update tests');
try {
  let r = await cli([], [['Update now?', 'n'], ['›', '/exit']]);
  check('chat start offers the new version; "no" carries on', r.out.includes('9.9.9 is out') && r.out.includes('ok, later') && installed() === null, r.out);
  fs.rmSync(path.join(HOME, 'update-check.json'), { force: true });
  r = await cli([], [['Update now?', 'y'], ['›', '/exit']]);
  check('"yes" installs the new version and restarts into the chat', installed() === '9.9.9' && r.out.includes('updated to 9.9.9, restarting') && r.out.includes('type /help') && r.code === 0, r.out);
  r = await cli([], [['›', '/exit']]);
  check('no second prompt right after (cached check)', !r.out.includes('Update now?'), r.out);
  latest = '0.0.1';
  r = await cli(['update']);
  check('tidewire update: says when already up to date', r.out.includes('already up to date'), r.out);
  latest = '9.9.9';
  fs.rmSync(PREFIX, { recursive: true, force: true }); fs.mkdirSync(PREFIX);
  r = await cli(['update']);
  check('tidewire update installs the latest', r.code === 0 && installed() === '9.9.9' && r.out.includes('updating'), r.out);
  fs.writeFileSync(path.join(HOME, 'config.json'), JSON.stringify({ model: { provider: 'ollama', name: 'm', baseUrl: U }, autoUpdate: 'off' }));
  fs.rmSync(path.join(HOME, 'update-check.json'), { force: true });
  r = await cli([], [['›', '/exit']]);
  check('autoUpdate off: no prompt', !r.out.includes('Update now?'), r.out);
} catch (e) { failed++; console.log(e.message); }
srv.close();
console.log(failed ? `${failed} failed` : 'all passed'); process.exit(failed ? 1 : 0);
