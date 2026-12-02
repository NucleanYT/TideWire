// Fake Telegram + fake Ollama: pairing, reply, approval buttons, strangers ignored.
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const BIN = fileURLToPath(new URL('../bin/tidewire.js', import.meta.url));
const HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'tw-tg-'));
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), 'tw-tgw-'));

const sent = [];        // messages the bot sent
const queue = [];       // updates waiting to be delivered
let uid = 1;
const push = (u) => queue.push({ update_id: uid++, ...u });
const waiters = [];
const srv = http.createServer(async (req, res) => {
  let b = ''; for await (const c of req) b += c; const j = b ? JSON.parse(b) : {};
  const ok = (result) => res.end(JSON.stringify({ ok: true, result }));
  if (req.url.startsWith('/botTOKEN/')) {
    const m = req.url.split('/').pop();
    if (m === 'getMe') return ok({ username: 'tidewire_test_bot' });
    if (m === 'getUpdates') {
      const give = () => { const u = queue.filter((x) => x.update_id >= (j.offset || 0)); queue.length = 0; ok(u); };
      if (queue.length) return give();
      return setTimeout(give, 300);
    }
    if (m === 'sendMessage') { sent.push(j); waiters.forEach((w) => w()); return ok({ message_id: sent.length, chat: { id: j.chat_id }, text: j.text }); }
    return ok(true);
  }
  if (req.url === '/api/tags') return res.end(JSON.stringify({ models: [{ name: 'm' }, { name: 'qwen2.5:7b' }] }));
  if (req.url === '/api/chat') {
    const last = j.messages.at(-1);
    let msg;
    if (last.role === 'tool') msg = { role: 'assistant', content: 'shell said: ' + last.content.split('\n')[0] };
    else if (/shell/.test(last.content)) msg = { role: 'assistant', content: '', tool_calls: [{ function: { name: 'run_shell', arguments: { command: 'echo tg-ok' } } }] };
    else if (/which model/.test(last.content)) msg = { role: 'assistant', content: 'model=' + j.model };
    else msg = { role: 'assistant', content: 'hello from your PC' };
    return res.end(JSON.stringify({ message: msg, done: true }) + '\n');
  }
  res.statusCode = 404; res.end();
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const port = srv.address().port;
fs.writeFileSync(path.join(HOME, 'config.json'), JSON.stringify({ model: { provider: 'ollama', name: 'm', baseUrl: `http://127.0.0.1:${port}` }, workdir: WORK, telegram: { token: 'TOKEN' } }));
const p = spawn(process.execPath, [BIN, 'start', '--foreground'], { env: { ...process.env, TIDEWIRE_HOME: HOME, NO_COLOR: '1', TIDEWIRE_TELEGRAM_API: `http://127.0.0.1:${port}` } });
let out = ''; p.stdout.on('data', (d) => (out += d)); p.stderr.on('data', (d) => (out += d));
const until = async (fn, ms = 8000) => { const t = Date.now(); while (!fn()) { if (Date.now() - t > ms) throw new Error('timeout\n' + out + '\nSENT ' + JSON.stringify(sent, null, 1)); await new Promise((r) => setTimeout(r, 50)); } };
const me = { id: 42 }, stranger = { id: 7 };
const msg = (from, text) => push({ message: { message_id: uid, from, chat: { id: from.id }, text } });
let failed = 0; const check = (n, c) => { console.log((c ? '  ✓ ' : '  ✗ ') + n); if (!c) failed++; };
console.log('telegram tests');
try {
  await until(() => /send (\d{6})/.test(out));
  const code = out.match(/send (\d{6})/)[1];
  msg(stranger, 'hi');
  await until(() => sent.some((s) => s.chat_id === 7));
  check('unpaired: asks for code', /not paired/.test(sent.at(-1).text));
  msg(me, code);
  await until(() => sent.some((s) => /Paired/.test(s.text)));
  check('pairing with code works', JSON.parse(fs.readFileSync(path.join(HOME, 'config.json'), 'utf8')).telegram.ownerId === 42);
  const n = sent.length;
  msg(stranger, 'hello?');
  msg(me, 'hello');
  await until(() => sent.some((s) => s.text === 'hello from your PC'));
  check('owner gets a reply', true);
  check('stranger ignored after pairing', !sent.slice(n).some((s) => s.chat_id === 7));
  msg(me, 'run shell');
  await until(() => sent.some((s) => /Allow run_shell/.test(s.text)));
  const btn = sent.find((s) => /Allow run_shell/.test(s.text)).reply_markup.inline_keyboard[0][0].callback_data;
  push({ callback_query: { id: 'q', from: stranger, data: btn } }); // stranger can't approve
  await new Promise((r) => setTimeout(r, 800));
  check('stranger cannot approve', !sent.some((s) => /shell said: tg-ok/.test(s.text)));
  push({ callback_query: { id: 'q2', from: me, data: btn, message: { chat: { id: 42 }, message_id: 1, text: 'Allow run_shell?' } } });
  await until(() => sent.some((s) => /shell said: tg-ok/.test(s.text)));
  check('approve button runs the command', true);
  const log = fs.readFileSync(path.join(HOME, 'logs', 'actions.jsonl'), 'utf8');
  check('action logged with telegram channel', /"channel":"telegram"/.test(log));
  msg(me, '/model');
  await until(() => sent.some((s) => /Send \/model/.test(s.text)));
  check('/model lists models', /qwen2\.5:7b/.test(sent.at(-1).text));
  msg(me, '/model qwen');
  await until(() => sent.some((s) => /Switched to qwen2\.5:7b/.test(s.text)));
  msg(me, 'which model');
  await until(() => sent.some((s) => s.text === 'model=qwen2.5:7b'));
  check('/model switches and the next reply uses it', JSON.parse(fs.readFileSync(path.join(HOME, 'config.json'), 'utf8')).model.name === 'qwen2.5:7b');
} catch (e) { failed++; console.log(e.message); }
p.kill(); srv.close();
console.log(failed ? `${failed} failed` : 'all passed'); process.exit(failed ? 1 : 0);
