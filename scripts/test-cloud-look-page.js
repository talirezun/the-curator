#!/usr/bin/env node
/**
 * test-cloud-look-page.js: what Look shows (views/home/look-page.js), and the title and time of a save in GET /api/cloud-saves (order F2).
 * The rare states and every text of an agent; the presses: e2e-cloud-look.mjs. Offline, invented data.
 */
import { mkdtempSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { S, weddingWorld } from './test-helpers/cloud-home-world.mjs';
const { removeOnExit } = createRequire(import.meta.url)('./test-helpers/own-temp.cjs');
let passed = 0, failed = 0; const log = console.log; console.error = console.warn = () => {};
const ok = (c, name, detail) => { if (c) { passed++; log(`  ✓ ${name}`); } else { failed++; log(`  ✗ ${name}${detail === undefined ? '' : `\n      ${String(JSON.stringify(detail)).slice(0, 600)}`}`); } };
const done = () => { log(`\nPassed: ${passed}   Failed: ${failed}`); process.exit(failed ? 1 : 0); };
for (const e of ['uncaughtException', 'unhandledRejection']) process.on(e, (err) => { ok(false, 'the suite ran to its end', String(err && err.stack).slice(0, 500)); done(); });
let P = null; try { P = await import('../src/public/next/views/home/look-page.js'); } catch (err) { ok(false, 'views/home/look-page.js can be loaded', err.message.split('\n')[0]); done(); }
const NOW = Date.now(), save = (o = {}) => ({ server: 'curator-abc123', n: 1, at: new Date(NOW - 60e3).toISOString(), made: new Date(NOW).toISOString(), title: 'Roses', app: 'Claude', brain: 'deadbeef', domain: 'wedding', state: 'made', why: null, files: ['wedding/wiki/concepts/rose.md'], leftOut: 0, undone: false, undo: null, undoNo: 'A newer save came into this brain.', back: false, backNo: null, ...o });
const st = (o = {}) => ({ said: new Map(), texts: new Map(), open: new Set(), busy: false, now: NOW, md: (t) => `<p>${String(t).replace(/</g, '&lt;')}</p>`, nameOf: (d) => ({ wedding: 'Wedding season' })[d] || d || '', ...o });
const html = (d, o) => P.lookHtml({ ok: true, saves: [], more: 0, plans: [], damaged: [], trouble: null, ...d }, st(o)), text = (h) => h.replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'").replace(/\s+/g, ' ');

log('\n§1 the rare states');
ok(/Nothing new from Claude (&amp;|&) ChatGPT\./.test(html({})), 'nothing: said');
ok(/Whether you took it back cannot be read now/.test(html({ saves: [save({ undone: null })] })) && !/Undone\. You took it back/.test(html({ saves: [save({ undone: null })] })), '`undone: null` is “cannot be read”, neither yes nor no');
ok(/Undo is off/.test(html({ saves: [save()] })) && /A newer save came into this brain/.test(html({ saves: [save()] })) && /Your brain, Wedding season/.test(html({ saves: [save()] })) && !/data-lk="undo"/.test(html({ saves: [save()] })), 'Undo is off: why, and what still can be done');
ok(/data-lk="undo"/.test(html({ saves: [save({ undo: { domain: 'wedding', id: 'x' }, undoNo: null })] })), 'Undo is there: a button');
ok((html({ saves: [save(), save({ n: 2, title: 'Older' })] }).match(/Undo is off/g) || []).length === 1, 'the reason stands once, at the newest save of a brain, not at each');
ok(/data-lk="back"/.test(html({ saves: [save({ state: 'left', why: 'page-gone', back: true, leftOut: 1 })] })) && /Its text can be copied/.test(html({ saves: [save({ state: 'left', why: 'undone', undone: true, backNo: 'You took it back yourself. Its text can be copied.' })] })), 'Bring it back, or why not');
ok(/One save stops every Back up now/.test(html({ trouble: { why: 'unsent-damaged', server: 'curator-abc123', n: 4 } })) && /data-lk="aside"/.test(html({ trouble: { why: 'unsent-damaged', server: 'curator-abc123', n: 4 } })), 'a damaged record: Put it aside');
ok(/&lt;b&gt;copy/.test(html({ trouble: { why: 'unsent-damaged', server: 's', n: null, name: '<b>copy 2' } })), 'a folder that is no record: its name, escaped');
ok(!/data-lk="aside"/.test(html({ trouble: { why: 'failed', server: null, n: null } })), 'nobody knows which one: no button that cannot work');
ok(/eeee\.jsonl/.test(html({ damaged: ['eeee.jsonl'] })), 'a file that cannot be read is named');
ok(/53 older saves are not shown/.test(html({ saves: [save()], more: 53 })), 'more than are shown: said');
ok(/A brain that is not here/.test(html({ saves: [save({ domain: null, state: 'waits', why: 'brain-gone' })] })), 'its brain is gone');
const two = html({ saves: [save({ domain: null, twice: true })] }); ok(/<b>A brain that is here twice<\/b>/.test(two) && !/not here/.test(two), 'its brain is here twice: said so', text(two));
const besides = html({ saves: [save({ beside: ['rose.md.kept-ab12-20261227T100000000Z', 'a<b>.md.kept-ab12-1'] }), save({ n: 2 })] });
ok((besides.match(/You changed this page while a backup was cut off\. Your text is kept beside it, as /g) || []).length === 2 && text(besides).includes('Your text is kept beside it, as rose.md.kept-ab12-20261227T100000000Z.') && besides.includes('a&lt;b&gt;.md.kept'), 'his text laid beside a page: said on the line of that save, with the file’s name, escaped', text(besides));
ok(/not kept: you keep only the latest handoff/.test(html({ saves: [save({ state: 'by-setting', why: 'latest-only', files: [] })] })), 'only the latest: said');
const proj = html({ saves: [save({ brain: 'home:wedding', files: ['wedding/state/web-shop/handoffs/2026-12-26_claude_cloud-abc123-web.md'] }), save({ n: 2, brain: 'home:wedding', files: ['wedding/state/handoffs/2026-12-26_claude_cloud-abc123-web.md'] })] });
const back = html({ saves: [save({ state: 'left', why: 'page-gone', backNo: 'Its pages are there.', files: [] })] });
const gone = html({ saves: [save({ brain: 'home:wedding', title: null, state: 'left', why: 'project-gone', files: [] })] });
const readPlan = html({ saves: [save({ title: null, state: 'left', why: 'plan', files: [], leftOut: 1 })] });
const failedSave = html({ saves: [save({ title: null, state: 'left', why: 'closed', files: [], leftOut: 1 })] });
const refusedSave = html({ saves: [save({ title: null, state: 'left', why: 'refused', files: [], leftOut: 1 })] });
ok(/<b>web-shop<\/b>/.test(proj) && /<b>Wedding season<\/b>/.test(proj) && !/<b>handoffs<\/b>/.test(proj) && /Its pages are there\./.test(back) && !/you deleted it/.test(back) && /<b>An idea<\/b>/.test(gone) && /its project is gone/.test(gone) && !/Nothing could be made of this text/.test(gone), 'project card, brought-back row, and project-gone note', { proj: text(proj), back: text(back), gone: text(gone) });
ok(/<b>A plan<\/b>/.test(readPlan) && !/Nothing could be made of this text/.test(readPlan) && !/Show its whole text/.test(readPlan) && /nothing was made of it/.test(failedSave) && !/Nothing could be made of this text/.test(failedSave) && /Nothing could be made of this text/.test(refusedSave), 'a read plan is not shown as failed; closed left save says nothing was made of it; refused says Nothing could be made of this text', { readPlan: text(readPlan), failedSave: text(failedSave), refusedSave: text(refusedSave) });
for (const why of ['name-unusable', 'names-taken', 'name-too-long', 'refused']) ok(/Nothing could be made of this text/.test(html({ saves: [save({ state: 'left', why, files: [] })] })), `left (${why}) says Nothing could be made of this text`);
for (const why of ['closed', 'damaged', 'too-big', 'not-ticked']) ok(/nothing was made of it/.test(html({ saves: [save({ state: 'left', why, files: [] })] })) && !/Nothing could be made of this text/.test(html({ saves: [save({ state: 'left', why, files: [] })] })), `left (${why}) says nothing was made of it`);
const gonePages = html({ saves: [save({ domain: null, state: 'made', files: ['gone/wiki/concepts/rose.md'], undo: null, undoNo: 'A newer save came into this brain.' })] });
const goneSum = html({ saves: [save({ domain: null, state: 'made', files: ['gone/wiki/summaries/rose-sum.md'], undo: null, undoNo: 'A newer save came into this brain.' })] });
ok(/1 page: Rose/.test(text(gonePages)) && !/data-lk="page"/.test(gonePages) && !/Undo is off/.test(gonePages) && /Its summary/.test(text(goneSum)) && !/data-lk="page"/.test(goneSum), 'brain not here (domain null): plain page/summary text, no links and no Undo is off lines', { gonePages: text(gonePages), goneSum: text(goneSum) });
const noteRow = html({ saves: [save({ files: ['wedding/state/handoffs/2026-12-26_claude_cloud-abc123-web.md'] })] });
const pagesNoBtn = html({ saves: [save()] });
const withUndo = html({ saves: [save({ undo: { domain: 'wedding', id: 'x' }, undoNo: null })] });
ok(/<div class="lk-top"><b>Roses<\/b><time class="lk-at">[^<]+<\/time><\/div><p class="lk-line">Claude · handoff<\/p>/.test(noteRow) && !/<p class="lk-line">handoff<\/p>/.test(noteRow)
  && /<div class="lk-top"><b>Roses<\/b><time class="lk-at">[^<]+<\/time><\/div><p class="lk-line">Claude<\/p>/.test(pagesNoBtn)
  && !/class="lk-top"|class="lk-at"/.test(withUndo) && /<b>Roses<\/b><p class="lk-line">Claude · [^<]+<\/p>/.test(withUndo) && /data-lk="undo"/.test(withUndo),
  'no-button row puts time right of title and "note" on the app line; Undo row stays as before', { noteRow, pagesNoBtn, withUndo });

log('\n§2 words of agents');
const bad = '<img src=x onerror=alert(1)>', all = html({ saves: [save({ title: bad, app: bad, files: [`wedding/wiki/concepts/${bad}.md`], leftOut: 1 })], plans: [{ domain: 'wedding', sha: 'a', text: `# P\n\n${bad}\n`, app: bad, briefSha: null, brief: bad }] }, { texts: new Map([['curator-abc123 1', { ok: true, whole: null, lines: [{ field: 'body', line: 1, text: bad }] }]]) });
ok(!/<img/.test(all) && (all.match(/&lt;img/g) || []).length >= 5, 'title, app, page, left-out line, plan and brief: never a tag');
ok(/Yours, as it is now/.test(all) && text(all).indexOf('The plan of Wedding season') < text(all).indexOf('Yours, as it is now'), 'he has a brief of his own: both, one under the other');
ok(P.planWords('- T-001 | Prices | claude | needs:\n- T-003 | Letter | claude | needs: T-001\na | b') === '- T-001 · Prices · claude\n- T-003 · Letter · claude · needs: T-001\na | b', 'a line of the plan as a person reads it; any other line as it is');

const names = ['how-it-works', 'learn-more', 'about-this', 'what-is-this', 'how-this-works', '---'].map((n) => { try { return html({ saves: [save({ files: [`wedding/wiki/concepts/${n}.md`] })] }).includes(`data-path="concepts/${n}.md">${n === '---' ? 'concepts/---.md' : n[0].toUpperCase() + n.slice(1).replace(/-/g, ' ')}<`); } catch (err) { return err.message; } });
ok(names.every((x) => x === true), 'A PAGE NAMED "HOW IT WORKS", or only hyphens: a link like any other', names);
let blank = ''; try { blank = html({ saves: [save()], plans: [{ domain: 'wedding', sha: 'a', text: 'x', app: 'Claude', briefSha: null, brief: null }] }, { nameOf: () => '  ' }); } catch (err) { blank = err.message; }
ok(/The plan of wedding</.test(blank) && /<b>wedding<\/b>/.test(blank) && /Your brain, wedding,/.test(blank), 'a brain whose name is blanks: its folder', blank.slice(0, 200));
let one = ''; try { one = html({ saves: [save({ leftOut: 1, title: 'Broken <b>' }), save({ n: 2, title: 'Whole' })] }, { texts: new Map([['curator-abc123 1', { ok: true }]]) }); } catch (err) { one = err.message; }
ok(/<b>Broken &lt;b&gt;<\/b><p class="lk-line">This cannot be read now/.test(one) && /<b>Whole<\/b>/.test(one) && /concepts\/rose\.md/.test(one), 'ONE THAT CANNOT BE DRAWN costs its own row, never the page', one.slice(0, 300));

log('\n§2b after a press');
const undone = (title, tone) => text(html({ saves: [save({ undone: true, backNo: 'You took it back yourself.' })] }, { said: new Map([['curator-abc123 1', { tone, title }]]) }));
ok(['Nobody can say what became of this press.', 'Nothing was undone.', 'This change was already undone.'].every((t) => /Undone\. You took it back yourself/.test(undone(t, 'attention'))) && !/You took it back/.test(undone('Undone.', 'info')), 'NO ANSWER, OR REFUSED, AND YET UNDONE: the row says so; beside "Undone." it is not said twice', undone('Nobody can say what became of this press.', 'attention'));
const shut = { ok: true, whole: null, lines: [{ field: 'x', line: 1, text: 'LEFT OPEN' }] }, opened = (o) => html({ saves: [save(o)] }, { texts: new Map([['curator-abc123 1', shut]]) });
ok(/LEFT OPEN/.test(opened({ leftOut: 1 })) && !/LEFT OPEN/.test(opened({ leftOut: 0 })) && !/LEFT OPEN/.test(opened({ leftOut: 1, why: 'plan' })), 'no press to hide it any more: then no text stays open');

log('\n§3 the answer of the server');
const w = await weddingWorld(removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'curator-cloud-lookp-'))));
await w.add(S.pages('Rdeče skodelice za božič | drugi del', [['cups', 'Cups']], { ago: 1000 })); await w.add(S.note('A second note of Claude', { ago: 500 })); await w.press();
const L = await import('../src/brain/cloud-look.js'), by = async (n) => (await L.lookList()).saves.find((s) => s.n === n);
ok((await by(7)).title === 'Rdeče skodelice za božič | drugi del', 'the title as it was sent, with č and ž', (await by(7)).title);
ok((await by(5)).title === 'Table flowers have a price; the letter to the growers comes next' && (await by(4)).title === 'Five town halls asked for their rules' && (await by(8)).title === 'A second note of Claude', 'two notes: each with its own headline', [(await by(5)).title, (await by(4)).title]);
ok(Date.parse((await by(5)).made) > Date.parse((await by(5)).at), '`made`: when it became a page here');
w.write('wedding-season/wiki/log.md', ''); ok((await by(6)).title === 'Table flowers and what they cost', 'the log is gone: the name of its file', (await by(6)).title);
done();
