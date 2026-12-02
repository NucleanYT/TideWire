import fs from 'node:fs';
import crypto from 'node:crypto';
import { P, ensureDirs } from './paths.js';
import { c, short } from './ui.js';

export function newId() {
  return crypto.randomBytes(3).toString('hex');
}

export function append(entry) {
  ensureDirs();
  const e = { time: new Date().toISOString(), ...entry };
  fs.appendFileSync(P.actions, JSON.stringify(e) + '\n');
  return e;
}

export function readAll() {
  if (!fs.existsSync(P.actions)) return [];
  return fs
    .readFileSync(P.actions, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((l) => {
      try {
        return JSON.parse(l);
      } catch {
        return null;
      }
    })
    .filter(Boolean);
}

export function find(id) {
  return readAll().find((e) => e.id === id);
}

export function format(e) {
  const t = new Date(e.time);
  const stamp = isNaN(t) ? '' : t.toTimeString().slice(0, 8);
  const st = e.status === 'done' ? c.ok('✓') : e.status === 'denied' ? c.warn('⨯ denied') : e.status === 'undone' ? c.cyan('↺') : c.err('! ' + (e.status || ''));
  const undo = e.undoable ? c.dim(' (undo: tidewire undo ' + e.id + ')') : '';
  return `${c.dim(stamp)}  ${c.dim(e.id || '------')}  ${st} ${c.acc((e.tool || e.kind || '').padEnd(10))} ${short(e.summary, 90)}${e.channel ? c.dim(' · ' + e.channel) : ''}${undo}`;
}

export function follow(onEntry) {
  ensureDirs();
  if (!fs.existsSync(P.actions)) fs.writeFileSync(P.actions, '');
  let pos = fs.statSync(P.actions).size;
  let buf = '';
  const timer = setInterval(() => {
    let size;
    try {
      size = fs.statSync(P.actions).size;
    } catch {
      return;
    }
    if (size < pos) pos = 0;
    if (size === pos) return;
    const fd = fs.openSync(P.actions, 'r');
    const b = Buffer.alloc(size - pos);
    fs.readSync(fd, b, 0, b.length, pos);
    fs.closeSync(fd);
    pos = size;
    buf += b.toString('utf8');
    const lines = buf.split('\n');
    buf = lines.pop();
    for (const l of lines) {
      if (!l.trim()) continue;
      try {
        onEntry(JSON.parse(l));
      } catch {}
    }
  }, 500);
  return () => clearInterval(timer);
}
