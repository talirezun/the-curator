#!/usr/bin/env node
/**
 * test-cloud-backup-words.js: what Backup says about the saves of Claude and ChatGPT, and its way back into Look (order F3).
 *
 *   §1  the words after a press, in every state the server knows
 *   §2  the same from REAL presses: a bare repository, the built server (cloud-records-world.mjs)
 *   §3  the link in the row "Claude & ChatGPT"
 *   §4  a renamed brain: Look says why there is no Undo
 *
 * The browser half: e2e-cloud-backup.mjs. Offline, invented data.
 */
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const { removeOnExit } = createRequire(import.meta.url)('./test-helpers/own-temp.cjs');
let passed = 0, failed = 0; const log = console.log; console.error = console.warn = () => {};
const ok = (c, name, detail) => { if (c) { passed++; log(`  ✓ ${name}`); } else { failed++; log(`  ✗ ${name}${detail === undefined ? '' : `\n      ${String(JSON.stringify(detail)).slice(0, 700)}`}`); } };
const done = () => { log(`\nPassed: ${passed}   Failed: ${failed}`); process.exit(failed ? 1 : 0); };
for (const e of ['uncaughtException', 'unhandledRejection']) process.on(e, (err) => { ok(false, 'the suite ran to its end', String(err && err.stack).slice(0, 500)); done(); });
const L = await import('../src/public/next/views/sync/live.js'), SM = await import('../src/public/next/views/sync/model.js'), SP = await import('../src/public/next/views/sync/page.js');
const NOW = Date.now(), at = new Date(NOW).toISOString();
const facts = (o = {}) => ({ ...SM.backupFacts({ status: { configured: true, lastSync: at, changesCount: 0, uncommittedCount: 0, unpushedCommits: 0, repoUrl: 'https://github.com/you/x.git' }, remote: null,
  overview: { ok: true, configured: true, headline: { wikiBackedUp: true, originals: { count: 3, bytes: 9 } }, thisComputer: { name: 'Mac', lastBackupAt: at, pending: 0 }, remote: { domains: 3, incoming: 0 }, needs: [], others: [{ key: 'install:a', name: 'Laptop', lastBackupAt: at, lastBackupKnown: true, waitingForIt: 0 }], phone: { asOf: at, state: 'same', domains: 3, line: null } }, originals: null, computers: null }), ...o });
const NONE = { took: 0, unmade: 0, more: false, held: null, made: [], left: [], waits: [], dropped: 0, stopped: null };
const pic = (cloud, m = {}) => L.livePicture({ f: facts(m.f), now: NOW, gap: '', extras: '', outcome: { kind: 'sync', ok: true, at, result: { pullResult: { filesChanged: 0, ...(cloud ? { cloud: { ...NONE, ...cloud } } : {}) }, pushResult: { pushed: true, filesChanged: 13 } } }, ...m, ...(m.f ? { f: facts(m.f) } : {}) });
const line = (cloud, m) => { const l = pic(cloud, m).lines[0]; return [l.state, l.words, l.more].join(' | '); };
if (!/look-?|Look at what came in/i.test(SP.pictureHtml(pic(null)))) { ok(false, 'Backup’s row “Claude & ChatGPT” has its way into Look'); done(); }

log('\n§1 the words');
const was = 'done | Your knowledge is backed up | Sent 13, just now.', WAIT = 'Backed up, but more saves are waiting';
ok(line(null) === was && line({}) === was, 'nothing from the phone: as today, letter for letter', line(null));
ok(line({ took: 3 }) === 'done | Your knowledge is backed up | 3 saves from Claude & ChatGPT came home. Sent 13, just now.' && /\| 1 save from Claude & ChatGPT came home\./.test(line({ took: 1 })), 'three came home; one', line({ took: 3 }));
ok(line({ took: 0, made: [{ n: 1 }, { n: 2 }] }) === was, 'made a second time after a merge: nothing came home', line({ took: 0, made: [{ n: 1 }] }));
ok(line({ took: 1200, more: true }).startsWith(`ask | ${WAIT} | 1,200 saves from Claude & ChatGPT came home. More wait: press Back up now again.`) && /Sent 13, just now\.$/.test(line({ took: 120, more: true })), 'too many for one press: what came, what to do, and what was sent is still said', line({ took: 120, more: true }));
ok(!/with a gap/.test(line({ took: 120, more: true })), 'the owner’s words, not “with a gap”');
const held = line({ more: true, held: { by: '<b>x', since: at, count: 7, last: 9 } });
ok(held.startsWith(`ask | ${WAIT} | `) && /Another computer fetched some\. Open it there and press Back up now\./.test(held) && !/press Back up now again|<b>|came home/.test(held), 'another computer has them: there, not here; no word of the server', held);
const cut = line({ took: 2, stopped: 'settings-unreadable', where: '.curator/cloud/abcdef01.json' });
ok(cut.startsWith(`ask | ${WAIT} | 2 saves`) && /\.curator\/cloud\/abcdef01\.json cannot be read\. Repair or remove it, then press Back up now again\./.test(cut), 'one damaged settings file: it is named', cut);
for (const [why, where] of [['handoff-unreadable', 'shop/state/current.md'], ['project-unreadable', 'shop/web'], ['brain-unreadable', 'shop'], ['ledger-unreadable', '.curator/cloud-saves/aa.jsonl']]) { const t = line({ stopped: why, where }); ok(t.includes(where) && /Repair it/.test(t) && !/remove/i.test(t), `NEVER “remove” for ${why}: its texts may stand nowhere else`, t); }
ok(/One save stops the others/.test(line({ stopped: 'unsent-damaged' })) && /Look at what came in/.test(line({ stopped: 'unsent-damaged' })) && line({ stopped: 'unsent-damaged' }).startsWith(`ask | ${WAIT}`), 'a damaged record: Look says which one', line({ stopped: 'unsent-damaged' }));
for (const why of ['no-answer', 'locked', 'bad-answer', 'failed', '<img src=x>']) { const t = line({ stopped: why }); ok(t.startsWith('done | Your knowledge is backed up | ') && /could not be read/.test(t) && !/are waiting|\b0\b|<img/.test(t), `${why}: not known, never “0”, never “waiting”`, t); }
{
  const t = line({ took: 3, unmade: 3, more: true });
  ok(t.startsWith(`ask | ${WAIT} | 3 saves from Claude & ChatGPT wait. More wait: press Back up now again.`) && !/came home/.test(t), 'time limit reached with none made: says they wait and more wait, never “came home”', t);
}
{
  const t = line({ took: 3, unmade: 3, stopped: 'failed' });
  ok(t.startsWith(`ask | ${WAIT} | 3 saves from Claude & ChatGPT wait.`) && !/came home|could not be read/.test(t), 'fetched 3, made 0, stopped: says they wait, never “could not be read”', t);
}
{
  const t = line({ took: 3, made: [{ n: 1 }], unmade: 2, stopped: 'failed' });
  ok(t.startsWith(`ask | ${WAIT} | 1 save from Claude & ChatGPT came home. More wait: press Back up now again.`) && !/could not be read/.test(t), 'fetched 3, made 1, stopped: 1 came home and more wait, never “could not be read”', t);
}
{
  const noPush = (cloud) => L.doneLine({ kind: 'sync', ok: true, at, result: { pullResult: { filesChanged: 0, ...(cloud ? { cloud: { ...NONE, ...cloud } } : {}) }, pushResult: { pushed: false, filesChanged: 0 } } }, { now: NOW });
  const c1 = noPush({ took: 3 }), c2 = noPush({ took: 3, unmade: 3 }), c0 = noPush(null);
  ok(!/Nothing new to send/.test(c1.more) && /3 saves from Claude & ChatGPT came home\./.test(c1.more)
    && !/Nothing new to send/.test(c2.more) && /3 saves from Claude & ChatGPT wait\./.test(c2.more)
    && /Nothing new to send\./.test(c0.more),
    'nothing to send: omitted when saves came home or wait, kept when none did', { c1, c2, c0 });
}
const gap = line({ took: 3, more: true }, { gap: 'big.pdf was not sent.' });
ok(/^ask \| Backed up, with a gap \| /.test(gap) && /3 saves/.test(gap) && /More wait/.test(gap) && /big\.pdf was not sent\./.test(gap), 'a file was not sent as well: both are said', gap);
const phoneJob = { id: 1, kind: 'phone', state: 'doing', steps: [{ id: 'phone', state: 'doing', n: 0, of: 3 }] };
ok(/3 saves from Claude & ChatGPT came home\./.test(line({ took: 3 }, { phoneJob })) && /preparing the copy your phone reads/.test(line({ took: 3 }, { phoneJob })), 'WHILE THE PHONE’S COPY IS MADE, for minutes, it stays', line({ took: 3 }, { phoneJob }));
ok(/3 saves from Claude & ChatGPT came home\./.test(line({ took: 3 }, { f: { pending: 2 } })) && /2 changes here are not backed up/.test(line({ took: 3 }, { f: { pending: 2 } })), 'he wrote something meanwhile: it stays beside that', line({ took: 3 }, { f: { pending: 2 } }));
{ const l = pic(null, { outcome: { kind: 'pull', ok: true, at, result: { filesChanged: 2, cloud: { ...NONE, stopped: 'locked' } } }, phoneJob }).lines[0]; ok(l.words === 'Brought in 2 changes' && !/more wait/.test(l.more), 'Get only asks nobody, and says nothing of it', l); }
{ const p = pic(null, { outcome: null, acting: 'sync', frame: L.viewSteps([{ id: 'join', state: 'doing', startedAt: at }]) }); ok(p.lines.length === 1 && p.lines[0].words === 'Joining them with yours…', 'while it runs: the words of today', p.lines); }
{ const l = pic(null, { outcome: { kind: 'sync', ok: true, at, result: { pullResult: { cloud: 'x' }, pushResult: {} } } }).lines[0]; ok(l.words === 'Your knowledge is backed up', 'an answer of another shape breaks nothing', l); }
{
  const rest = (waiting) => L.livePicture({ f: facts({ phone: { asOf: at, state: 'same', domains: 3, line: null, ...(waiting === undefined ? {} : { waiting }) } }), now: NOW }).lines[0];
  const w7 = rest(7), w1 = rest(1), w0 = rest(0);
  ok(w7.state === 'still' && w7.words === '7 saves from Claude & ChatGPT wait' && /automatic backup does not fetch them/.test(w7.more)
    && w1.state === 'still' && w1.words === '1 save from Claude & ChatGPT waits'
    && w0.state === 'done' && w0.words === 'Your knowledge is backed up',
    'at rest with kept waiting saves > 0: Backup says so with Home’s words, not “Your knowledge is backed up”', { w7, w1, w0 });
}

log('\n§2 real presses');
const X = await import('./test-helpers/cloud-records-world.mjs');
if (!X.hasSql()) log('  - skipped: this Node has no node:sqlite (22.13 or newer)');
else {
  const w = await X.makeWorld(removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'curator-f3-')))); await w.on(); const { one } = w;
  const press = async () => { const r = await one.press(); return { cloud: r.value && r.value.cloud, said: line(r.value && r.value.cloud) }; };
  await w.save('claude', 'start_project', { project: 'Acme', brief: '# Acme\n\nKilns.' }); await w.save('claude', 'compile_to_wiki', { domain: 'acme', title: 'Login', summary_content: 'Sign in.', additional_pages: [{ path: 'concepts/login.md', content: '# Login\n\n14 euro.' }] });
  let p = await press(); ok(/\| 2 saves from Claude & ChatGPT came home\./.test(p.said) && p.said.startsWith('done'), 'two came home', p);
  p = await press(); ok(p.said === was, 'the next press: nothing new, nothing said', p);
  one.write('.curator/cloud/abcdef01.json', '{"cut'); await w.save('claude', 'compile_to_wiki', { domain: 'acme', title: 'Prices', summary_content: 'Prices of May.' });
  p = await press(); ok(p.said.startsWith(`ask | ${WAIT}`) && p.said.includes('.curator/cloud/abcdef01.json cannot be read'), 'a damaged settings file: the real answer names it', p);
  w.offline = true; p = await press(); ok(p.said.startsWith('ask') || /could not be read/.test(p.said), 'and with the server silent: something is said', p); w.offline = false; await w.close();
}

log('\n§3 the link');
const html = SP.pictureHtml(pic({ took: 3 }));
ok((html.match(/Look at what came in/g) || []).length === 1 && /data-out="phone"[\s\S]*data-syn-act="look"/.test(html) && !/data-out="install:a"[\s\S]*data-syn-act="look"[\s\S]*data-out="phone"/.test(html), 'once, in the row of Claude & ChatGPT, not at a computer');
ok(!/Look at what came in/.test(SP.pictureHtml(pic(null, { f: { phone: null } }))), 'not set up: no row, no link');
ok(/&lt;img/.test(SP.pictureHtml(pic({ stopped: 'handoff-unreadable', where: '<img src=x>.md' }))) && !/<img/.test(SP.pictureHtml(pic({ stopped: 'handoff-unreadable', where: '<img src=x>.md' }))), 'a file’s name is text');

log('\n§4 a renamed brain');
{
  const { weddingWorld } = await import('./test-helpers/cloud-home-world.mjs'); const w = await weddingWorld(removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'curator-f3-look-'))));
  const { lookList } = await import('../src/brain/cloud-look.js'), F = await import('../src/brain/files.js'), newest = async () => (await lookList()).saves.find((s) => s.n === 6);
  ok(!!(await newest()).undo, 'before: Undo is there');
  await F.renameDomain('wedding-season', 'summer-weddings', 'Summer weddings'); const s = await newest();
  ok(s.domain === 'summer-weddings' && s.undo && s.undo.domain === 'summer-weddings' && s.undoNo === null, 'after: Undo follows the renamed brain', s);
  const { phoneCopyState } = await import('../src/brain/cloud-publish.js'), { getDomainsDir } = await import('../src/brain/config.js');
  const { keepSavesCount, COUNT_KEPT_MS } = await import('../src/brain/cloud-config.js');
  keepSavesCount(w.SERVER, { waiting: 7 }, Date.now() - 365 * 864e5);
  ok((await phoneCopyState()).waiting === undefined, 'phoneCopyState: a press after the count (a newer ledger line) takes the number away, as in the menu bar and on Home');
  rmSync(path.join(getDomainsDir(), '.curator', 'cloud-saves'), { recursive: true, force: true });
  keepSavesCount(w.SERVER, { waiting: 7 }, Date.now());
  const fresh = await phoneCopyState();
  keepSavesCount(w.SERVER, { waiting: 7 }, Date.now() - COUNT_KEPT_MS - 1000);
  const old = await phoneCopyState();
  keepSavesCount(w.SERVER, { waiting: 7 }, Date.now());
  keepSavesCount(null);
  const cleared = await phoneCopyState();
  keepSavesCount(w.SERVER, { waiting: 7, heldBy: 'beef01' }, Date.now());
  const heldOther = await phoneCopyState();
  keepSavesCount(null);
  ok(fresh && fresh.waiting === 7 && old && old.waiting === 7 && cleared && cleared.waiting === undefined && heldOther && heldOther.waiting === undefined,
    'phoneCopyState (T-F15 1c: the last known count, as the menu bar): fresh and expired kept counts give waiting 7; cleared and heldBy give none', { fresh, old, cleared, heldOther });
}
done();
