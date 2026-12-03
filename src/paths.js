import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

/** Skills that ship with Tidewire (3D effects, top bars, …). */
export const BUILTIN_SKILLS = fileURLToPath(new URL('../skills', import.meta.url));

export const HOME = process.env.TIDEWIRE_HOME || path.join(os.homedir(), '.tidewire');

export const P = {
  home: HOME,
  config: path.join(HOME, 'config.json'),
  memory: path.join(HOME, 'memory.md'),
  logs: path.join(HOME, 'logs'),
  actions: path.join(HOME, 'logs', 'actions.jsonl'),
  daemonLog: path.join(HOME, 'logs', 'daemon.log'),
  backups: path.join(HOME, 'backups'),
  skills: path.join(HOME, 'skills'),
  pid: path.join(HOME, 'tidewire.pid'),
};

export function ensureDirs() {
  for (const d of [P.home, P.logs, P.backups, P.skills]) fs.mkdirSync(d, { recursive: true });
}

/** Expand ~ and resolve relative paths against a base directory. */
export function resolveUserPath(p, base) {
  if (!p) return base;
  let s = String(p).trim();
  if (s === '~') s = os.homedir();
  else if (s.startsWith('~/') || s.startsWith('~\\')) s = path.join(os.homedir(), s.slice(2));
  return path.resolve(base || os.homedir(), s);
}
