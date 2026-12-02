// Self-update: check GitHub for a newer version and reinstall from it.
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { P, ensureDirs } from './paths.js';
import { c, confirm, closeRl } from './ui.js';

const LATEST_URL = process.env.TIDEWIRE_UPDATE_URL || 'https://raw.githubusercontent.com/NucleanYT/tidewire/main/package.json';
const TARBALL = process.env.TIDEWIRE_TARBALL || 'https://codeload.github.com/NucleanYT/tidewire/tar.gz/refs/heads/main';
const BIN = fileURLToPath(new URL('../bin/tidewire.js', import.meta.url));
const CHECK_FILE = path.join(P.home, 'update-check.json');
const CHECK_EVERY = 6 * 60 * 60 * 1000; // at most every 6 hours
const IS_WIN = process.platform === 'win32';

export const VERSION = JSON.parse(fs.readFileSync(fileURLToPath(new URL('../package.json', import.meta.url)), 'utf8')).version;

/** true if version a is newer than b ("0.1.10" > "0.1.9") */
export function newer(a, b) {
  const pa = String(a).split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b).split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0);
  }
  return false;
}

export async function latestVersion(timeoutMs = 4000) {
  // cache-busting query so GitHub's raw cache doesn't hide a fresh release for minutes
  const r = await fetch(LATEST_URL + (LATEST_URL.includes('?') ? '&' : '?') + 't=' + Date.now(), { signal: AbortSignal.timeout(timeoutMs) });
  if (!r.ok) throw new Error(`GitHub answered ${r.status}`);
  const j = await r.json();
  if (!j.version) throw new Error('no version in package.json');
  return j.version;
}

function readCheck() {
  try {
    return JSON.parse(fs.readFileSync(CHECK_FILE, 'utf8'));
  } catch {
    return {};
  }
}

/** Quick, cached check used when the chat starts. Returns the newer version or null. Never throws. */
export async function quickCheck() {
  if (process.env.TIDEWIRE_JUST_UPDATED || process.env.TIDEWIRE_NO_UPDATE_CHECK) return null;
  const st = readCheck();
  let latest = st.latest;
  if (!st.checked || Date.now() - st.checked > CHECK_EVERY) {
    try {
      latest = await latestVersion(2500);
      ensureDirs();
      fs.writeFileSync(CHECK_FILE, JSON.stringify({ checked: Date.now(), latest }));
    } catch {
      return null; // offline or slow: never block the chat
    }
  }
  return latest && newer(latest, VERSION) ? latest : null;
}

function sh(cmd) {
  // npm on Windows is npm.cmd, which needs a shell; plain "npm" via cmd.exe also avoids the blocked npm.ps1
  return spawnSync(cmd, { shell: true, encoding: 'utf8', windowsHide: true });
}

function daemonPid() {
  try {
    const pid = Number(fs.readFileSync(P.pid, 'utf8').trim());
    process.kill(pid, 0);
    return pid;
  } catch {
    return null;
  }
}

/** Reinstall from GitHub. Returns true on success. */
export async function runUpdate({ quiet = false } = {}) {
  const daemon = daemonPid();
  if (daemon) {
    try { process.kill(daemon); } catch {}
    try { fs.unlinkSync(P.pid); } catch {}
    if (!quiet) console.log(c.dim('  stopped the background agent for the update'));
  }
  console.log(c.dim('  downloading the latest Tidewire from GitHub…'));
  const ok = await new Promise((resolve) => {
    const p = spawn(`npm install -g "${TARBALL}" --no-fund --no-audit --loglevel=error`, {
      shell: true,
      stdio: ['ignore', 'inherit', 'pipe'],
      windowsHide: true,
    });
    let err = '';
    p.stderr.on('data', (d) => (err += d));
    p.on('error', (e) => {
      console.log(c.err('  ✗ could not run npm: ' + e.message));
      resolve(false);
    });
    p.on('close', (code) => {
      if (code === 0) return resolve(true);
      if (/EACCES|permission denied/i.test(err) && !IS_WIN) {
        console.log(c.err('  ✗ npm needs admin rights for global installs on this system. Run:'));
        console.log(`    sudo npm install -g ${TARBALL}`);
      } else if (/EPERM|EBUSY/i.test(err) && IS_WIN) {
        console.log(c.err('  ✗ Windows had a Tidewire file open. Close other Tidewire windows and run: tidewire update'));
      } else {
        console.log(c.err('  ✗ update failed:\n') + err.trim().split('\n').slice(-6).map((l) => '    ' + l).join('\n'));
      }
      resolve(false);
    });
  });
  if (!ok) return false;

  if (IS_WIN) {
    // npm re-creates tidewire.ps1; if PowerShell blocks scripts, remove it so "tidewire" keeps using tidewire.cmd
    const pol = sh('powershell -NoProfile -Command Get-ExecutionPolicy').stdout?.trim();
    if (/^(Restricted|AllSigned|Undefined)$/i.test(pol || '')) {
      const prefix = sh('npm prefix -g').stdout?.trim().split(/\r?\n/)[0];
      if (prefix) {
        try { fs.unlinkSync(path.join(prefix, 'tidewire.ps1')); } catch {}
      }
    }
  }
  try {
    fs.writeFileSync(CHECK_FILE, JSON.stringify({ checked: Date.now(), latest: null }));
  } catch {}

  if (daemon) {
    spawnSync(process.execPath, [BIN, 'start'], { stdio: 'inherit', windowsHide: true });
  }
  return true;
}

/** Re-run Tidewire (the freshly installed copy) with the same arguments, then exit with its code. */
export function restart(args) {
  // hand the keyboard over to the new process
  closeRl();
  process.stdin.pause();
  const child = spawn(process.execPath, [BIN, ...args], {
    stdio: 'inherit',
    env: { ...process.env, TIDEWIRE_JUST_UPDATED: '1' },
  });
  child.on('exit', (code) => process.exit(code ?? 0));
  return new Promise(() => {}); // keep this process alive until the child exits
}

/**
 * Called before the chat starts. mode: 'ask' (default), 'always' or 'off'.
 * Returns true when the caller should stop because a restarted process took over.
 */
export async function maybeUpdate(mode, args) {
  if (mode === 'off' || (!process.stdin.isTTY && !process.env.TIDEWIRE_TEST_TTY)) return false;
  const latest = await quickCheck();
  if (!latest) return false;
  let go = mode === 'always';
  if (!go) {
    console.log(`\n${c.acc('  ∿∿')} Tidewire ${c.bold(latest)} is out ${c.dim('(you have ' + VERSION + ')')}`);
    go = await confirm('  Update now?', true);
  }
  if (!go) {
    console.log(c.dim('  ok, later. Update any time with: tidewire update'));
    return false;
  }
  if (!(await runUpdate())) return false;
  console.log(c.ok(`  ✓ updated to ${latest}, restarting…\n`));
  await restart(args);
  return true;
}
