// Every built-in skill: README up to date, demo page passes the checker, JavaScript parses.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { checkSite } from '../src/check.js';

const SKILLS = fileURLToPath(new URL('../skills', import.meta.url));
const before = Object.fromEntries(fs.readdirSync(SKILLS).filter((n) => fs.existsSync(path.join(SKILLS, n, 'README.md'))).map((n) => [n, fs.readFileSync(path.join(SKILLS, n, 'README.md'), 'utf8')]));
const { buildAll } = await import('../skills/build.mjs');
const built = buildAll();
let failed = 0;
const check = (name, ok, detail = '') => { console.log((ok ? '  ✓ ' : '  ✗ ') + name); if (!ok) { failed++; if (detail) console.log('    ' + detail); } };
console.log('skill tests');
check(`${built.length} skills built`, built.length >= 8);
for (const { name, chars } of built) {
  const readme = fs.readFileSync(path.join(SKILLS, name, 'README.md'), 'utf8');
  const demo = path.join(SKILLS, name, 'demo');
  const issues = checkSite(demo);
  const js = path.join(demo, 'script.js');
  const syntax = fs.existsSync(js) ? spawnSync(process.execPath, ['--check', js]).status === 0 : true;
  const fresh = before[name] === readme;
  check(`${name}: README current, under 24k chars (${chars}), demo has no problems, JS parses`, fresh && chars < 24000 && !issues.length && syntax && !/\{\{(html|css|js)\}\}/.test(readme),
    [!fresh && 'README.md was stale: run node skills/build.mjs', ...issues, !syntax && 'script.js syntax error'].filter(Boolean).join(' | '));
}
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
