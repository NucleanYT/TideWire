import crypto from 'node:crypto';
import { Agent } from './agent.js';
import * as config from './config.js';
import * as log from './log.js';
import { modelOptions, resolveModel, applyModel } from './models.js';

const API = (token) => `${process.env.TIDEWIRE_TELEGRAM_API || 'https://api.telegram.org'}/bot${token}/`;

export async function tg(token, method, body, signal) {
  const r = await fetch(API(token) + method, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body || {}),
    signal,
  });
  const j = await r.json().catch(() => ({ ok: false, description: 'bad response' }));
  if (!j.ok) throw new Error(`Telegram ${method}: ${j.description || r.status}`);
  return j.result;
}

function chunks(text, n = 3900) {
  const out = [];
  let s = String(text || '').trim() || '(no reply)';
  while (s.length > n) {
    let cut = s.lastIndexOf('\n', n);
    if (cut < n / 2) cut = n;
    out.push(s.slice(0, cut));
    s = s.slice(cut);
  }
  out.push(s);
  return out;
}

export function newPairCode() {
  return String(crypto.randomInt(100000, 999999));
}

/** Runs the Telegram bot until the process exits. */
export async function runBot(cfg, say = console.log) {
  const token = cfg.telegram.token;
  const me = await tg(token, 'getMe');
  say(`connected to Telegram as @${me.username}`);
  if (!cfg.telegram.ownerId) {
    if (!cfg.telegram.pairCode) {
      cfg.telegram.pairCode = newPairCode();
      config.save(cfg);
    }
    say(`not paired yet: send ${cfg.telegram.pairCode} to @${me.username} from your Telegram account`);
  }

  const agents = new Map(); // chatId -> Agent
  const queues = new Map(); // chatId -> Promise chain
  const approvals = new Map(); // nonce -> resolve

  const send = (chat_id, text, extra) => tg(token, 'sendMessage', { chat_id, text, ...extra }).catch((e) => say('send failed: ' + e.message));

  function agentFor(chatId) {
    if (!agents.has(chatId)) {
      agents.set(
        chatId,
        new Agent(cfg, {
          channel: 'telegram',
          onNotice: (m) => send(chatId, '⚠️ ' + m),
          onCheck: ({ issues, fixing }) =>
            send(chatId, !issues.length ? '✓ Checked the website: no problems found.' : fixing ? `🔎 Found ${issues.length} problem${issues.length > 1 ? 's' : ''} in the website, fixing them…` : `⚠️ ${issues.length} problem${issues.length > 1 ? 's' : ''} still left:\n` + issues.slice(0, 8).map((i) => '· ' + i).join('\n')),
          approve: (tool, summary) =>
            new Promise((resolve) => {
              const nonce = crypto.randomBytes(6).toString('hex');
              const timer = setTimeout(() => {
                approvals.delete(nonce);
                resolve(false);
              }, 5 * 60 * 1000);
              approvals.set(nonce, (ok) => {
                clearTimeout(timer);
                resolve(ok);
              });
              send(chatId, `Allow ${tool}?\n\n${summary}`, {
                reply_markup: { inline_keyboard: [[{ text: '✅ Allow', callback_data: 'y:' + nonce }, { text: '✋ Deny', callback_data: 'n:' + nonce }]] },
              });
            }),
        })
      );
    }
    return agents.get(chatId);
  }

  async function handleText(msg) {
    const chatId = msg.chat.id;
    const text = (msg.text || '').trim().replace(/^(\/\w+)@\w+/, '$1');
    if (text === '/start' || text === '/help') {
      return send(chatId, `Hi! I'm ${cfg.assistantName}, running on your computer. Just message me what you need.\n\n/clear  forget this chat\n/model  switch model\n/logs  last 10 actions\n/whoami  your Telegram id`);
    }
    if (text === '/clear') {
      agentFor(chatId).reset();
      return send(chatId, 'Conversation cleared.');
    }
    if (text === '/whoami') return send(chatId, String(msg.from.id));
    if (text === '/model' || text.startsWith('/model ')) {
      const arg = text.slice(6).trim();
      let opts = null;
      try {
        opts = await modelOptions(cfg.model, 15);
      } catch (e) {
        if (!arg) return send(chatId, `Using ${cfg.model.name}. Couldn't list models (${e.message}). Send /model <name> to switch.`);
      }
      if (!arg) {
        const list = (opts?.items || []).map((it, i) => `${i + 1}. ${it.id}${it.note ? ' · ' + it.note : ''}${it.id === cfg.model.name ? '  ← current' : ''}`);
        return send(chatId, `Using ${cfg.model.name}\n\n${opts?.heading || ''}:\n${list.join('\n')}\n\nSend /model <number or name> to switch.`);
      }
      const r = resolveModel(opts, arg);
      if (r.matches) return send(chatId, `"${arg}" matches several:\n${r.matches.join('\n')}`);
      if (r.none) return send(chatId, `No model called "${arg}". Send /model to see the list.`);
      applyModel(cfg, r.id);
      for (const a of agents.values()) a.noTools = false;
      say(`model switched to ${r.id}`);
      return send(chatId, `✓ Switched to ${r.id}. Conversation kept.`);
    }
    if (text === '/logs') {
      const last = log.readAll().slice(-10);
      return send(chatId, last.length ? last.map((e) => `${e.id} ${e.status} ${e.tool} — ${e.summary}`.slice(0, 200)).join('\n') : 'No actions yet.');
    }
    tg(token, 'sendChatAction', { chat_id: chatId, action: 'typing' }).catch(() => {});
    const typing = setInterval(() => tg(token, 'sendChatAction', { chat_id: chatId, action: 'typing' }).catch(() => {}), 4500);
    try {
      const reply = await agentFor(chatId).run(text);
      for (const part of chunks(reply)) await send(chatId, part);
    } catch (e) {
      await send(chatId, '✗ ' + e.message);
    } finally {
      clearInterval(typing);
    }
  }

  let offset = 0;
  for (;;) {
    let updates;
    try {
      updates = await tg(token, 'getUpdates', { offset, timeout: 30, allowed_updates: ['message', 'callback_query'] }, AbortSignal.timeout(40000));
    } catch (e) {
      say('poll error: ' + e.message);
      await new Promise((r) => setTimeout(r, 5000));
      continue;
    }
    for (const u of updates) {
      offset = u.update_id + 1;
      try {
        if (u.callback_query) {
          const q = u.callback_query;
          if (cfg.telegram.ownerId && q.from.id !== cfg.telegram.ownerId) continue;
          const [ans, nonce] = String(q.data || '').split(':');
          const res = approvals.get(nonce);
          approvals.delete(nonce);
          tg(token, 'answerCallbackQuery', { callback_query_id: q.id, text: res ? (ans === 'y' ? 'Allowed' : 'Denied') : 'Expired' }).catch(() => {});
          if (q.message)
            tg(token, 'editMessageText', {
              chat_id: q.message.chat.id,
              message_id: q.message.message_id,
              text: (q.message.text || '') + (res ? (ans === 'y' ? '\n\n✅ allowed' : '\n\n✋ denied') : '\n\n(expired)'),
            }).catch(() => {});
          if (res) res(ans === 'y');
          continue;
        }
        const msg = u.message;
        if (!msg || !msg.text || !msg.from) continue;
        if (!cfg.telegram.ownerId) {
          if (msg.text.trim() === cfg.telegram.pairCode) {
            cfg.telegram.ownerId = msg.from.id;
            cfg.telegram.pairCode = '';
            config.save(cfg);
            say(`paired with Telegram user ${msg.from.id}`);
            await send(msg.chat.id, `Paired ✅ I only answer you now. Try: "what's in my Downloads folder?"`);
          } else {
            await send(msg.chat.id, 'This Tidewire is not paired yet. Send the 6-digit code shown on the computer.');
          }
          continue;
        }
        if (msg.from.id !== cfg.telegram.ownerId) continue; // private bot: ignore everyone else
        const id = msg.chat.id;
        const prev = queues.get(id) || Promise.resolve();
        const next = prev.then(() => handleText(msg)).catch((e) => say('error: ' + e.message));
        queues.set(id, next);
      } catch (e) {
        say('update error: ' + e.message);
      }
    }
  }
}
