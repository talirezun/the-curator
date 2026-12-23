#!/usr/bin/env node
/** test-short-list.js — OFFLINE (v4.24.0). Short lists: the newest few, equal ones as one line, "All n ›" with search. */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src/public/next');
const L = await import(pathToFileURL(path.join(ROOT, 'shared/short-list.js')).href);
const V = await import(pathToFileURL(path.join(ROOT, 'views/setup/level.js')).href);
const T = await import(pathToFileURL(path.join(ROOT, 'views/trash-list.js')).href);
let pass = 0; let fail = 0;
const ok = (c, n, d) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (d === undefined ? '' : ' :: ' + JSON.stringify(d).slice(0, 700))); } };
const words = (h) => h.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

const s = L.shortOf(['a', 'b', 'a', 'c', 'd', 'e', 'a'], { keyOf: (x) => x });
ok(s.rows.map((r) => r.item + r.n).join() === 'a3,b1,c1,d1' && s.total === 7 && s.more === true, 'four kinds, the newest first, equal ones counted', s);
ok(L.shortOf(['a', 'b']).more === false && L.shortOf(['a', 'a'], { keyOf: (x) => x }).more === true && L.shortOf(null).total === 0, 'nothing hidden: no door; a folded one is hidden, so there is one');
ok(L.found('Codex connected · today', 'today codex') && !L.found('Codex', 'cursor') && L.found('x', ''), 'search: every word, in any order');

const run = (i, title, more) => ({ runId: 'r' + i, at: new Date(Date.now() - i * 3600e3).toISOString(), kind: 'apply', items: [{ outcome: 'written', words: { simple: title } }], ...more });
const runs = [run(1, 'notes · agent instructions updated'), run(2, 'notes · agent instructions updated'), run(3, 'Codex connected'), ...Array.from({ length: 20 }, (_, i) => run(4 + i, 'project ' + i + ' · agent instructions updated'))];
const short = V.recentRowsHtml(runs);
ok((short.match(/<li /g) || []).length === 4 && /2 times · last/.test(words(short)) && /All 23/.test(words(short)) && (short.match(/data-su-act="undo-run"/g) || []).length === 3, '★ Setup, Recent changes: 4 lines, equal ones together, All 23; a line that stands for several has no Undo of its own', words(short));
const all = V.recentRowsHtml(runs, null, { all: true });
ok((all.match(/<li /g) || []).length === 23 && (all.match(/data-su-act="undo-run"/g) || []).length === 23 && /id="su-find-recent"/.test(all), '★ the whole list: every change with its own Undo, and a search field');
ok((V.recentRowsHtml(runs, null, { all: true, find: 'codex' }).match(/<li /g) || []).length === 1 && /No change has these words/.test(V.recentRowsHtml(runs, null, { all: true, find: 'zzz' })), 'search finds one; nothing found is said');
ok(!/All /.test(words(V.recentRowsHtml(runs.slice(2, 5)))), 'three changes: no door to a longer list');

const e = (i) => ({ kind: 'projects', id: 'p' + i, name: 'project-' + i, domain: 'work', deletedAt: new Date(Date.now() - i * 864e5).toISOString(), status: 'ready', bytes: 10, files: 1, contains: {} });
const data = { entries: Array.from({ length: 12 }, (_, i) => e(i)) };
const t = T.trashSectionHtml({ data });
ok((t.match(/<li /g) || []).length === 6 && /All 12/.test(words(t)), 'the trash: the 6 last deleted, then All 12');
ok((T.trashSectionHtml({ data, action: { kind: 'projects', id: 'p11', mode: 'delete', confirmText: '' } }).match(/<li /g) || []).length === 7, '★ an item whose question is open never leaves the screen');
ok((T.trashSectionHtml({ data, all: true, find: 'project-7' }).match(/<li /g) || []).length === 1 && (T.trashSectionHtml({ data: { entries: data.entries.slice(0, 8) } }).match(/<li /g) || []).length === 8, 'all of it with search; a list that is only a little longer is shown whole');

console.log('\n' + (fail ? '✗' : '✓') + ' test-short-list: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
