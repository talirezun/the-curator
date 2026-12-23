/**
 * work-world.mjs — v4.23.0: a knowledge folder with a save history, for test-work-history.js, e2e-work.mjs and the
 * measurement in the package's report. Invented names; the rhythm of the "normal" and the "thin" week is the one of
 * the owner's approved pictures (a save about every 15 minutes, nearly all by one agent on one computer).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export const HERE = 'studio-mac-aa11bb';
export const THERE = 'travel-macbook-cc22dd';
export const NAMELESS = 'lab-box-ee33ff';
export const HOUR = 60 * 60 * 1000;

const doc = (s) => `# Working state — ${s.scope}\n\n> ${s.headline}\n\n_Machine: ${s.machine} · Scope: ${s.scope} · Saved: ${s.at} · Harness: ${s.harness || ''}_\n\n## Where things stand\n${s.body || 'TEXT OF ' + s.headline}\n`;

/** One agent on one computer in one project: its journal (oldest first), its newest handoff and the one before it. */
export function writePair(domains, { domain, project, scope, machine, saves }) {
  const dir = path.join(domains, domain, 'state', ...(project === domain ? [] : [project]), scope, machine);
  mkdirSync(dir, { recursive: true });
  const list = saves.slice().sort((a, b) => a.at - b.at).map((s) => ({ scope, machine, harness: scope, bytes: 900, rejections: [], ...s, at: new Date(s.at).toISOString() }));
  writeFileSync(path.join(dir, 'journal.jsonl'), list.map(({ body, ...s }) => JSON.stringify(s)).join('\n') + '\n');
  const texts = list.filter((s) => s.kind !== 'spec');
  if (texts.length) writeFileSync(path.join(dir, 'current.md'), doc({ ...texts[texts.length - 1], scope, machine }));
  if (texts.length > 1) writeFileSync(path.join(dir, 'previous.md'), doc({ ...texts[texts.length - 2], scope, machine }));
  return dir;
}
export function writeDomain(domains, domain, projects = []) {
  mkdirSync(path.join(domains, domain, 'wiki'), { recursive: true });
  writeFileSync(path.join(domains, domain, 'CLAUDE.md'), `# ${domain}\n`);
  for (const p of projects) {
    mkdirSync(path.join(domains, domain, 'state', p), { recursive: true });
    writeFileSync(path.join(domains, domain, 'state', p, 'project.md'), `# ${p}\n`);
  }
}
/** A computer's name file, as Backup brings it. */
export function writeComputer(domains, id, name) {
  mkdirSync(path.join(domains, '.curator', 'computers'), { recursive: true });
  writeFileSync(path.join(domains, '.curator', 'computers', id + '.json'), JSON.stringify({ v: 1, name, nameSource: 'user', platform: 'darwin', siblings: [], updatedAt: '2026-12-01T10:00:00.000Z' }, null, 2) + '\n');
}

const HEADLINES = ['Captions for the last two machines are written', 'The wall panel reads the same list as the kiosk', 'Large type fits at three metres', 'Offline copy survives a restart',
  'Opening hours page has its text', 'Picture licences checked again', 'The plan for the opening week is ready', 'Second column carries over correctly', 'Frame counter fixed'];

/** The week of a picture, ending at `now`: 'normal' (four projects, busy) or 'thin' (three, quiet). */
export function writeWeek(domains, now, kind = 'normal') {
  const D = 'projects';
  // The rhythm of a day ends in the evening: before nine, the week is the one that ended yesterday.
  if (new Date(now).getHours() < 21) { const d = new Date(now); now = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1, 21).getTime(); }
  const at = (back, h, m = 0) => { const d = new Date(now); return new Date(d.getFullYear(), d.getMonth(), d.getDate() - back, h, m).getTime(); };
  const run = (back, from, to, every, off = 0) => { const out = []; for (let t = at(back, from, off); t < at(back, to); t += every * 60000) if (t <= now) out.push(t); return out; };
  const put = (project, scope, machine, times) => { if (times.length) writePair(domains, { domain: D, project, scope, machine, saves: times.map((t, i) => ({ at: t, headline: HEADLINES[(i + project.length) % HEADLINES.length] })) }); };
  writeComputer(domains, 'cc22dd', 'Travel MacBook');
  if (kind === 'normal') {
    writeDomain(domains, D, ['exhibit-site', 'engine-sim', 'star-atlas', 'lecture-series']);
    put('exhibit-site', 'claude-code', HERE, [...run(6, 7, 11, 25), ...run(5, 5, 8, 30), ...run(5, 10, 21, 25), ...run(4, 6, 12, 20), ...run(4, 20, 22, 40), ...run(3, 5, 21, 18), ...run(2, 5, 20, 22), ...run(1, 2, 19, 26), ...run(0, 8, 20, 40)]);
    put('exhibit-site', 'antigravity', HERE, run(4, 13, 18, 50, 5));
    put('engine-sim', 'claude-code', HERE, [...run(6, 16, 17, 30), ...run(2, 8, 10, 45)]);
    put('engine-sim', 'claude-code', THERE, [...run(3, 7, 8, 60), ...run(2, 11, 12, 60), ...run(1, 11, 12, 60)]);
    put('star-atlas', 'claude-code', HERE, [...run(6, 9, 13, 60), ...run(4, 9, 11, 30)]);
    put('lecture-series', 'claude-code', HERE, [at(1, 11, 5), at(1, 11, 50)]);
    put('lecture-series', 'opencode', THERE, [at(1, 11, 30)]);
  } else {
    writeDomain(domains, D, ['exhibit-site', 'engine-sim', 'star-atlas']);
    put('exhibit-site', 'claude-code', HERE, [...run(6, 6, 14, 30), ...run(6, 19, 22, 40), ...run(5, 6, 16, 45)]);
    put('engine-sim', 'claude-code', THERE, run(0, 8, 10, 40));
    put('engine-sim', 'claude-code', HERE, run(0, 11, 20, 45));
    put('star-atlas', 'claude-code', HERE, [...run(5, 9, 13, 30), ...run(2, 8, 10, 60)]);
  }
}
/** Years of it: `days` days back, about 24 saves a day over six projects, long lines as real ones are. */
export function writeYears(domains, now, days) {
  const D = 'projects';
  const names = ['exhibit-site', 'engine-sim', 'star-atlas', 'lecture-series', 'reading-room', 'ticket-desk'];
  writeDomain(domains, D, names);
  writeComputer(domains, 'cc22dd', 'Travel MacBook');
  let n = 0;
  names.forEach((project, p) => {
    for (const [scope, machine, every] of [['claude-code', HERE, 1], ['claude-code', THERE, 9], ['codex', HERE, 13]]) {
      const saves = [];
      for (let d = days; d >= 0; d--) {
        if (d % every || (d + p) % (p + 1)) continue;
        for (let i = 0; i < (every === 1 ? 10 : 3); i++) saves.push({ at: now - d * 24 * HOUR - i * 47 * 60000, headline: HEADLINES[(i + d) % HEADLINES.length] + ' ' + d, model: 'a-model', curator: '4.22.0', rejections: ['a note of the usual length about what was trimmed from this save, as the store writes it into the line '.repeat(4)] });
      }
      n += saves.length;
      writePair(domains, { domain: D, project, scope, machine, saves });
    }
  });
  return n;
}
