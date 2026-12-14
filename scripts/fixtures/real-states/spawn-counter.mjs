// scripts/fixtures/real-states/spawn-counter.mjs — preloaded into the server
// (`node --import …/spawn-counter.mjs src/server.js`) by e2e-real-computer.mjs
// (release GATE, owner rule R2: never overload the computer).
//
// Appends one line per child process the server starts to the file named by
// CURATOR_GATE_SPAWN_LOG: {"t": ms, "file": "git", "sub": "rev-parse"} — the
// program's base name and its first argument that is not an option (for git,
// the subcommand). Content-free: no path, no argument values beyond that.
// Async children are seen at ChildProcess.prototype.spawn (which spawn,
// execFile and exec all reach); the three sync forms are wrapped on the
// module and pushed to ESM importers with syncBuiltinESMExports().
import cp from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import path from 'node:path';

const LOG = process.env.CURATOR_GATE_SPAWN_LOG;
if (LOG) {
  const note = (file, args) => {
    try {
      const base = path.basename(String(file || '')).replace(/\.exe$/i, '');
      const list = Array.isArray(args) ? args.map(String) : [];
      // git -C <dir> / --git-dir <d> / -c k=v: skip options and their values to the subcommand
      let sub = '';
      for (let i = 0; i < list.length; i++) {
        const a = list[i];
        if (/^(-C|-c|--git-dir|--work-tree)$/.test(a)) { i++; continue; }
        if (a.startsWith('-')) continue;
        sub = base === 'git' ? a : '';
        break;
      }
      // CURATOR_GATE_SPAWN_WHERE=1 (diagnosis only): the app's own frames that started it (file:line, no values).
      const where = process.env.CURATOR_GATE_SPAWN_WHERE === '1'
        ? String(new Error().stack || '').split('\n').map((l) => (/\/src\/[^:)]+:\d+/.exec(l) || [''])[0]).filter(Boolean).slice(0, 4).join(' < ') : undefined;
      appendFileSync(LOG, JSON.stringify({ t: Date.now(), file: base, sub, ...(where ? { where } : {}) }) + '\n');
    } catch { /* never break the app */ }
  };
  const proto = cp.ChildProcess.prototype;
  const origSpawn = proto.spawn;
  proto.spawn = function (options) {
    if (options) note(options.file, (options.args || []).slice(1));
    return origSpawn.apply(this, arguments);
  };
  for (const name of ['spawnSync', 'execFileSync']) {
    const orig = cp[name];
    cp[name] = function (file, args) { note(file, Array.isArray(args) ? args : []); return orig.apply(this, arguments); };
  }
  const origExecSync = cp.execSync;
  cp.execSync = function (command) { note(String(command).split(/\s+/)[0], String(command).split(/\s+/).slice(1)); return origExecSync.apply(this, arguments); };
  syncBuiltinESMExports();
}
