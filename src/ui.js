import readline from 'node:readline';

const color = process.stdout.isTTY && !process.env.NO_COLOR;
const wrap = (code) => (s) => (color ? `\x1b[${code}m${s}\x1b[0m` : String(s));

export const c = {
  dim: wrap('2'),
  bold: wrap('1'),
  acc: wrap('38;5;203'),
  ok: wrap('32'),
  err: wrap('31'),
  warn: wrap('33'),
  cyan: wrap('36'),
};

export const BANNER = (name, model) =>
  `${c.acc('  ∿∿  ')}${c.bold(name)} ${c.dim('· ' + model)}\n${c.dim('  type /help for commands, Ctrl+C to stop a reply, /exit to quit')}\n`;

let rl = null;
const pending = new Set();

export function getRl() {
  if (!rl) {
    rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: !!process.stdin.isTTY });
    rl.on('close', () => {
      rl = null;
      for (const p of pending) p(null);
      pending.clear();
    });
  }
  return rl;
}

export function closeRl() {
  if (rl) rl.close();
}

/** Ask a question; resolves to the answer, the default, or null if input closed. */
export function ask(question, def = '') {
  return new Promise((resolve) => {
    const r = getRl();
    const done = (a) => {
      pending.delete(done);
      resolve(a === null ? (def || null) : (a.trim() || def));
    };
    pending.add(done);
    r.question(question + (def ? c.dim(` (${def})`) : '') + ' ', done);
  });
}

export async function confirm(question, def = false) {
  const a = await ask(question + c.dim(def ? ' [Y/n]' : ' [y/N]'));
  if (a === null || a === '') return def;
  return /^y/i.test(a);
}

export async function choose(question, items, defIdx = 0) {
  console.log(question);
  items.forEach((it, i) => console.log(`  ${c.acc(String(i + 1).padStart(2))}  ${it}`));
  for (;;) {
    const a = await ask('  pick a number', String(defIdx + 1));
    if (a === null) return defIdx;
    const n = Number(a);
    if (Number.isInteger(n) && n >= 1 && n <= items.length) return n - 1;
    console.log(c.err(`  enter 1–${items.length}`));
  }
}

export function short(s, n = 120) {
  const t = String(s ?? '').replace(/\s+/g, ' ').trim();
  return t.length > n ? t.slice(0, n - 1) + '…' : t;
}
