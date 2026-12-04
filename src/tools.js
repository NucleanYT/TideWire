import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { P, ensureDirs, resolveUserPath, BUILTIN_SKILLS } from './paths.js';
import * as log from './log.js';
import { short } from './ui.js';

const IS_WIN = process.platform === 'win32';
const cap = (s, n) => (s.length > n ? s.slice(0, n) + `\n…[cut, ${s.length - n} more characters]` : s);

export const makeToolDefs = (win) => [
  {
    name: 'run_shell',
    description: win
      ? 'Run a PowerShell command on the user\'s Windows PC and return its output. Use for anything the computer can do: files, git, processes, system info.'
      : 'Run a shell command (sh) on the user\'s Linux/macOS computer and return its output. Use for anything the computer can do: files, git, processes, system info.',
    parameters: {
      type: 'object',
      properties: {
        command: { type: 'string', description: 'The command to run' },
        cwd: { type: 'string', description: 'Working directory (optional, defaults to the workdir)' },
      },
      required: ['command'],
    },
  },
  {
    name: 'read_file',
    description: 'Read a text file and return its contents.',
    parameters: { type: 'object', properties: { path: { type: 'string' } }, required: ['path'] },
  },
  {
    name: 'write_file',
    description: 'Create or overwrite a text file with the given content. The previous version is backed up so the user can undo.',
    parameters: {
      type: 'object',
      properties: { path: { type: 'string' }, content: { type: 'string' } },
      required: ['path', 'content'],
    },
  },
  {
    name: 'list_dir',
    description: 'List the files and folders in a directory.',
    parameters: { type: 'object', properties: { path: { type: 'string' } }, required: [] },
  },
  {
    name: 'web_fetch',
    description: 'Download a web page (http/https) and return its text content.',
    parameters: { type: 'object', properties: { url: { type: 'string' } }, required: ['url'] },
  },
  {
    name: 'remember',
    description: 'Save a durable fact about the user or their preferences to long-term memory. Use when the user tells you something worth remembering.',
    parameters: { type: 'object', properties: { fact: { type: 'string' } }, required: ['fact'] },
  },
  {
    name: 'read_skill',
    description: 'Read the full instructions of an installed skill by name.',
    parameters: { type: 'object', properties: { name: { type: 'string' } }, required: ['name'] },
  },
];

export const TOOL_DEFS = makeToolDefs(IS_WIN);

export const toolSchemas = (defs = TOOL_DEFS) =>
  defs.map((t) => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.parameters } }));

export function summarize(name, a = {}) {
  switch (name) {
    case 'run_shell':
      return String(a.command ?? '') + (a.cwd ? `  (in ${a.cwd})` : '');
    case 'write_file':
      return `${a.path} (${Buffer.byteLength(String(a.content ?? ''))} bytes)`;
    case 'read_file':
    case 'list_dir':
      return String(a.path ?? '.');
    case 'web_fetch':
      return String(a.url ?? '');
    case 'remember':
      return String(a.fact ?? '');
    case 'read_skill':
      return String(a.name ?? '');
    default:
      return short(JSON.stringify(a), 100);
  }
}

function runShell(command, cwd, signal) {
  return new Promise((resolve) => {
    const [cmd, args] = IS_WIN
      ? ['powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', '[Console]::OutputEncoding=[Text.Encoding]::UTF8; $OutputEncoding=[Text.Encoding]::UTF8; ' + command]]
      : [fs.existsSync('/bin/bash') ? '/bin/bash' : '/bin/sh', ['-c', command]];
    let out = '';
    let killed = false;
    const child = spawn(cmd, args, { cwd, windowsHide: true, env: process.env });
    const timer = setTimeout(() => {
      killed = true;
      child.kill();
    }, 120000);
    const onAbort = () => {
      killed = true;
      child.kill();
    };
    signal?.addEventListener('abort', onAbort, { once: true });
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    child.on('error', (e) => {
      clearTimeout(timer);
      resolve(`failed to start: ${e.message}`);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      resolve(cap(out.trim() || '(no output)', 8000) + `\n[exit code ${code}${killed ? ', stopped' : ''}]`);
    });
  });
}

function htmlToText(html) {
  return html
    .replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>|<\/(p|div|li|h\d|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n\n')
    .trim();
}

function skillsIn(dir, builtin) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && fs.existsSync(path.join(dir, d.name, 'README.md')))
    .map((d) => {
      const lines = fs.readFileSync(path.join(dir, d.name, 'README.md'), 'utf8').split('\n').map((l) => l.replace(/^#+\s*/, '').trim()).filter(Boolean);
      // "Title: subtitle" + first sentence of the description
      const desc = lines[0] || '';
      return { name: d.name, desc, builtin, dir: path.join(dir, d.name) };
    });
}

/** Your own skills (~/.tidewire/skills) plus the ones that ship with Tidewire; yours win on a name clash. */
export function skillList() {
  const mine = skillsIn(P.skills, false);
  const names = new Set(mine.map((s) => s.name));
  return [...mine, ...skillsIn(BUILTIN_SKILLS, true).filter((s) => !names.has(s.name))];
}

/**
 * Execute one tool call.
 * ctx: { cfg, channel, approve(tool, summary) => Promise<boolean>, signal }
 * Returns { output, entry }.
 */
export async function execute(name, args, ctx) {
  const { cfg, channel } = ctx;
  const def = TOOL_DEFS.find((t) => t.name === name);
  const summary = summarize(name, args);
  const id = log.newId();
  if (!def) {
    const shell = process.platform === 'win32' ? 'PowerShell: Move-Item, Copy-Item, Rename-Item, New-Item, Start-Process' : 'mv, cp, mkdir, xdg-open/open';
    return { output: `There is no tool called "${name}". The only tools are: ${TOOL_DEFS.map((t) => t.name).join(', ')}. To move, copy, rename or open files, call run_shell with a command (${shell}).` };
  }

  const level = cfg.permissions?.[name] || 'ask';
  if (level === 'deny') {
    log.append({ id, tool: name, summary, status: 'denied', channel, reason: 'config' });
    return { output: `The user's config blocks ${name}. Tell them and suggest another way.` };
  }
  if (level === 'ask') {
    const ok = await ctx.approve(name, summary, args);
    if (!ok) {
      log.append({ id, tool: name, summary, status: 'denied', channel });
      return { output: 'The user said no to this action. Do not retry it; ask what they want instead.' };
    }
  }

  const wd = resolveUserPath(cfg.workdir || '~');
  try {
    let output;
    let undoable = false;
    switch (name) {
      case 'run_shell': {
        const cwd = resolveUserPath(args.cwd || '.', wd);
        output = await runShell(String(args.command || ''), cwd, ctx.signal);
        break;
      }
      case 'read_file': {
        const p = resolveUserPath(args.path, wd);
        output = cap(fs.readFileSync(p, 'utf8'), 20000);
        break;
      }
      case 'write_file': {
        const p = resolveUserPath(args.path, wd);
        ensureDirs();
        const existed = fs.existsSync(p);
        const prev = existed ? fs.readFileSync(p, 'utf8') : null;
        fs.writeFileSync(path.join(P.backups, id + '.json'), JSON.stringify({ path: p, existed, content: prev }));
        fs.mkdirSync(path.dirname(p), { recursive: true });
        fs.writeFileSync(p, String(args.content ?? ''));
        undoable = true;
        output = `Wrote ${p}${existed ? ' (previous version backed up)' : ''}.`;
        break;
      }
      case 'list_dir': {
        const p = resolveUserPath(args.path || '.', wd);
        const items = fs.readdirSync(p, { withFileTypes: true }).map((d) => (d.isDirectory() ? d.name + '/' : d.name));
        output = `${p}\n` + (items.length ? cap(items.join('\n'), 8000) : '(empty)');
        break;
      }
      case 'web_fetch': {
        const u = String(args.url || '');
        if (!/^https?:\/\//i.test(u)) throw new Error('only http(s) URLs are allowed');
        const r = await fetch(u, { signal: AbortSignal.timeout(15000), headers: { 'user-agent': 'tidewire/0.1' } });
        const type = r.headers.get('content-type') || '';
        let text = await r.text();
        if (/html/i.test(type)) text = htmlToText(text);
        output = `HTTP ${r.status}\n` + cap(text, 12000);
        break;
      }
      case 'remember': {
        ensureDirs();
        const fact = String(args.fact || '').replace(/\s+/g, ' ').trim();
        if (!fact) throw new Error('empty fact');
        fs.appendFileSync(P.memory, `- ${fact}\n`);
        output = 'Saved to memory.';
        break;
      }
      case 'read_skill': {
        const n = String(args.name || '').replace(/[\\/]/g, '').trim();
        const skill = skillList().find((s) => s.name === n);
        if (!skill) throw new Error(`no skill named "${n}". Installed: ${skillList().map((s) => s.name).join(', ')}`);
        output = cap(fs.readFileSync(path.join(skill.dir, 'README.md'), 'utf8'), 24000);
        break;
      }
    }
    log.append({ id, tool: name, summary, status: 'done', channel, undoable });
    return { output, entry: { id, undoable } };
  } catch (e) {
    log.append({ id, tool: name, summary, status: 'error', channel, error: e.message });
    return { output: `Error: ${e.message}` };
  }
}

export function undo(id) {
  const e = log.find(id);
  if (!e) throw new Error(`No action with id ${id}. See "tidewire logs".`);
  if (!e.undoable) throw new Error(`Action ${id} (${e.tool}) can't be undone automatically.`);
  const bf = path.join(P.backups, id + '.json');
  if (!fs.existsSync(bf)) throw new Error(`The backup for ${id} is gone (maybe already undone).`);
  const b = JSON.parse(fs.readFileSync(bf, 'utf8'));
  if (b.existed) fs.writeFileSync(b.path, b.content);
  else if (fs.existsSync(b.path)) fs.unlinkSync(b.path);
  fs.renameSync(bf, bf + '.undone');
  log.append({ id: log.newId(), kind: 'undo', tool: 'undo', summary: `${id}: ${b.existed ? 'restored' : 'removed'} ${b.path}`, status: 'undone' });
  return b;
}
