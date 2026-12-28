#!/usr/bin/env node
/**
 * test-compile-to-wiki-keeps-rules.js — Offline, isolated, no model.
 *
 * THE LOSS (v4.19.0). An agent saved a list of rules to an existing page with
 * compile_to_wiki, and genuinely new rules were left out as "mostly like what the page
 * already says". The test counts words found ANYWHERE on the page, and ignores `not`,
 * `only` and `over`: of the 24 new rules below, none survived, nor did their heading.
 *
 * WHAT THIS PINS, through the real tool handler: every new list item, and all text in
 * a section the page lacks, is added; only a word-for-word repeat is left out, and the
 * reply names it; a resend adds nothing; no line of the page is lost. And through the
 * real ingestFile and compileConversation: both keep the old rule, to the byte.
 *
 * §6: a page that is there and cannot be READ is never written over, on any of the three ways.
 *
 * All rules are invented.
 */
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import fsp from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import os from 'node:os';
import path from 'node:path';

let passed = 0, failed = 0;
function ok(cond, label, detail) {
  if (cond) { passed++; console.log(`  ✓ ${label}`); }
  else { failed++; console.log(`  ✗ ${label}${detail === undefined ? '' : ` — ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`}`); }
}
const section = (t) => console.log(`\n${t}`);

const ROOT = mkdtempSync(path.join(os.tmpdir(), 'curator-rules-'));
const DOMAINS = path.join(ROOT, 'domains');
mkdirSync(path.join(ROOT, 'ud'), { recursive: true });
mkdirSync(DOMAINS, { recursive: true });
process.env.CURATOR_TEST_USER_DATA_DIR = path.join(ROOT, 'ud');
process.env.CURATOR_TEST_DOMAINS_DIR = DOMAINS;
process.env.CURATOR_TEST_INSTANCE_DIR = path.join(ROOT, 'instances');

const PAGE = `---
type: concept
created: 2026-01-01
updated: 2026-01-01
tags: [type/concept]
---
# Workshop Rules

The workshop rules say how members share the kiln, the lathe and the saw, and who answers for each tool.

## Definition
Workshop rules are the agreements every member follows when a shared tool is booked, used, cleaned and returned.

## Booking
- Book the kiln in the calendar before loading any clay.
- A booking belongs to one member and cannot be passed to another member.
- Cancel a booking in the calendar as soon as the plan changes.
- The steward approves every lathe booking for a new member.
- Return the key to the steward when the booking ends.

## Safety
- Never leave the kiln alone while it is heating.
- Wear glasses when the saw or the lathe is running.
- Switch off the saw before cleaning the table.
- Report a damaged tool to the steward the same day.
- Keep the fire door closed while the kiln is heating.
- Do not lend the workshop key to a visitor.
- A visitor stays behind the yellow line when a tool is running.

## Cleaning
- Clean the lathe after every booking.
- Sweep clay from the floor before the next member arrives.
- Empty the dust bag of the saw when it is half full.
- Write the cleaning in the workshop log.

## Materials
- Store clay in closed boxes on the lower shelf.
- Label every box with the member name and the date.
- Wood left without a label is given away at the end of the month.
- Members pay for glaze and wood in the workshop log.

## Why It Matters
Shared tools last longer when every member cleans them, reports damage and respects the calendar.
`;
const NEW_RULES = [
  'Never load the kiln while another member is cleaning it.',
  'The steward keeps the only key to the saw.',
  'Do not clean the lathe while it is running.',
  'A new member never books the kiln alone.',
  'Return every tool to the lower shelf.',
  'A visitor never books a tool.',
  'Label wood before the next booking.',
  'Report a lost key to the steward the same day.',
  'Do not store wood on the lower shelf.',
  'Keep the fire door closed while the saw is running.',
  'Write every damaged tool in the workshop log.',
  'Cancel the booking of a member who leaves the kiln dirty.',
  'The steward cleans the kiln at the end of the month.',
  'Never pay for a visitor in the workshop log.',
  'Switch off the lathe before a visitor arrives.',
  'Clean the saw before the dust bag is full, never after.',
  'Wear glasses when loading the kiln.',
  'A member without a booking stays behind the yellow line.',
  'Do not report damage in the calendar.',
  'Members approve a new steward at the end of the year.',
  'Lend the workshop key to a visitor only with the steward present.',
  'Close boxes of glaze before the kiln is heating.',
  'Do not switch off the kiln while it is heating.',
  'The calendar shows who answers for the dust bag.',
];
const PAIRS = [
  ['Merge to the main branch after the review.', 'Do not merge to the main branch after the review.'],
  ['Staff can open the archive.', 'Only staff can open the archive.'],
  ['Retry when the queue is under the limit.', 'Retry when the queue is over the limit.'],
  ['Send the report with the invoice.', 'Send the report without the invoice.'],
  ['Run the checks before the merge.', 'Run the merge before the checks.'],
  ['Delete a local branch without asking.', 'Delete a remote branch without asking.'],
  ['Stop when x > 5 in the log.', 'Stop when x < 5 in the log.'],
];
const REL = 'concepts/workshop-rules.md';

let seq = 0;
function makeDomain(page = PAGE) {
  const name = `d${++seq}`;
  const dd = path.join(DOMAINS, name);
  for (const d of ['wiki/entities', 'wiki/concepts', 'wiki/summaries', 'raw', 'conversations']) mkdirSync(path.join(dd, d), { recursive: true });
  writeFileSync(path.join(dd, 'CLAUDE.md'), '# Test domain schema\n');
  writeFileSync(path.join(dd, 'wiki/index.md'), '# Index\n\n| Page | Type | Summary |\n|---|---|---|\n');
  writeFileSync(path.join(dd, 'wiki/log.md'), '# Log\n\n');
  writeFileSync(path.join(dd, 'wiki', REL), page);
  return { name, read: () => readFileSync(path.join(dd, 'wiki', REL), 'utf8') };
}
const has = (text, line) => text.split('\n').includes(line);
const lostFrom = (before, after) => before.split('\n').filter((l) => l.trim() && !/^updated:/.test(l) && !has(after, l));
// Each save writes a summary and links the page to it: the link is not the text sent.
const ownText = (t) => t.replace(/\n+## Related\n(?:- \[\[summaries\/.*\n?)+$/, '\n');
const quiet = async (fn) => {
  const e = console.error, w = console.warn;
  console.error = () => {}; console.warn = () => {};
  try { return await fn(); } finally { console.error = e; console.warn = w; }
};

try {
  const { __setDomainsDirOverride } = await import('../src/brain/config.js');
  __setDomainsDirOverride(DOMAINS);
  const { compileToWikiHandler } = await import('../mcp/tools/compile.js');
  const { createStorageAdapter } = await import('../mcp/storage/local.js');
  const { ingestFile } = await import('../src/brain/ingest.js');
  const { compileConversation } = await import('../src/brain/compile.js');
  const files = await import('../src/brain/files.js');
  const storage = createStorageAdapter({ domainsPath: DOMAINS });

  let calls = 0;
  const save = async (dom, content) => {
    const before = dom.read();
    const res = await quiet(() => compileToWikiHandler({
      domain: dom.name, title: `Save ${++calls}`, summary_content: `# Save ${calls}\n\n## Key Takeaways\n- k${calls}\n`,
      additional_pages: [{ path: REL, content }],
    }, storage));
    const after = dom.read();
    ok(res.ok === true && !lostFrom(before, after).length, `save ${calls}: saved, and no line of the page is lost`, res.ok ? lostFrom(before, after) : res);
    return { after, added: ownText(after).length - ownText(before).length, warnings: res.warnings || [] };
  };
  /** Sending the same again: 0 characters, and the reply says so. */
  const resend = async (dom, content, label) => {
    const again = await save(dom, content);
    ok(again.added === 0, `${label}: sent again, it adds 0 characters`, again.added);
    ok(again.warnings.some((w) => /word for word/.test(w)), `${label}: the reply says it was already there`, again.warnings);
  };

  section('§1  New rules in a new section');
  for (const [label, body, want] of [
    ['bullets', NEW_RULES.map((r) => `- ${r}`)],
    ['numbered', NEW_RULES.map((r, i) => `${i + 1}. ${r}`)],
    ['starred', NEW_RULES.map((r) => `* ${r}`)],
    ['numbered, each with a second line', NEW_RULES.flatMap((r, i) => [`${i + 1}. Rule ${i + 1}.`, `   ${r}`])],
    ['nested under one bullet', ['- Agreed by the members:', ...NEW_RULES.map((r) => `  - ${r}`)]],
    ['prose', NEW_RULES],
  ].map((x) => [...x, x[1]])) {
    const dom = makeDomain();
    const content = `# Workshop Rules\n\n## Rules Added This Year\n${body.join('\n')}\n`;
    const r = await save(dom, content);
    const kept = want.filter((l) => has(r.after, l)).length;
    ok(kept === want.length, `${label}: every line kept as sent`, `${kept} of ${want.length}`);
    ok(has(r.after, '## Rules Added This Year'), `${label}: the new heading is there`);
    ok(!r.warnings.length, `${label}: nothing to warn about`, r.warnings);
    await resend(dom, content, label);
  }

  section('§2  New rules in a section the page has');
  for (const [label, mark] of [['bullets', () => '-'], ['numbered', (i) => `${i + 1}.`]]) {
    const dom = makeDomain();
    const content = `# Workshop Rules\n\n## Safety\n${NEW_RULES.map((r, i) => `${mark(i)} ${r}`).join('\n')}\n`;
    const r = await save(dom, content);
    const body = r.after.split('## Safety')[1].split('\n## ')[0];
    ok(NEW_RULES.every((x, i) => has(body, `${mark(i)} ${x}`)), `${label}: 24 of 24, inside the section`);
    await resend(dom, content, label);
  }
  {
    const dom = makeDomain();
    const content = '# W\n\n## Safety\nShared tools last longer when every member cleans them:\n1. A visitor never books a tool.\n\n   Label wood before the next booking.\n';
    const r = await save(dom, content);
    ok(has(r.after, '1. A visitor never books a tool.') && has(r.after, '   Label wood before the next booking.'), 'a numbered item after prose, and its own further paragraph, are kept', r.after);
    ok(!has(r.after, 'Shared tools last longer when every member cleans them:') && r.warnings.some((w) => w.includes('Shared tools last longer')), 'reworded prose in a section the page has is still left out, and named', r.warnings);
    const again = await save(dom, content);
    ok(again.added === 0, 'sent again, it adds 0 characters', again.added);
    const same = { domain: dom.name, title: 'Same', summary_content: '# Same\n\n## Key Takeaways\n- s\n', additional_pages: [{ path: REL, content }] };
    await quiet(() => compileToWikiHandler(same, storage));
    const bytes = dom.read();
    const refused = await quiet(() => compileToWikiHandler(same, storage));
    ok(refused.ok === false && dom.read() === bytes, 'the identical call, title and all, is refused and the page keeps its bytes', refused);
  }

  section('§3  One word apart is another rule');
  for (const [old, rule] of PAIRS) {
    for (const head of ['New Rules', 'Old Rules']) {
      const dom = makeDomain(`# Workshop Rules\n\n## Old Rules\n- ${old}\n`);
      const r = await save(dom, `# W\n\n## ${head}\n- ${rule}\n`);
      ok(has(r.after, `- ${rule}`) && has(r.after, `- ${old}`), `"${rule}" kept beside "${old}" (${head})`);
    }
  }

  section('§4  Word for word is left out, and named');
  {
    const dom = makeDomain();
    const r = await save(dom, '# W\n\n## Reminders\n1. never leave the **kiln** alone while it is heating\n2. A visitor never books a tool.\n\n### Booking\nReturn the key to the steward when the booking ends.\n\nNew text under a sub-heading.\n');
    ok(!has(r.after, '1. never leave the **kiln** alone while it is heating') && has(r.after, '2. A visitor never books a tool.'), 'only the repeat goes, whatever its list marker, capitals or bold');
    ok(r.after.split('Return the key to the steward when the booking ends.').length === 2, 'a paragraph the page holds as a bullet is not repeated');
    ok(has(r.after, '### Booking') && has(r.after, 'New text under a sub-heading.'), 'a sub-heading with new text under it stays');
    const said = r.warnings.find((w) => /2 passages not added, because the page already has them word for word/.test(w)) || '';
    ok(said.includes('never leave the **kiln**') && said.includes('Return the key'), 'the reply names both', r.warnings);
  }
  {
    const dom = makeDomain();
    const before = dom.read();
    const r = await save(dom, before.replace(/^---[\s\S]*?---\n/, ''));
    ok(ownText(r.after) === before, 'the page\'s own text sent back leaves it byte for byte');
    ok(r.warnings.length === 1 && /word for word/.test(r.warnings[0]), 'and one warning says so', r.warnings);
  }
  {
    const dom = makeDomain();
    const r = await save(dom, '# W\n\n## Definition\nShared workshop rules are agreements that members follow when tools are booked and returned.\n');
    ok(r.added === 0 && r.warnings.some((w) => w.includes('looked mostly like') && w.includes('Shared workshop rules are agreements')), 'a reworded definition does not pile up, and is named', r.warnings);
  }

  section('§5  Adding a source and the app\'s own compile keep their rule, to the byte');
  // The expected bytes were read off the code before this change (v4190 at 47b373e4).
  const PROPOSED = `# Workshop Rules\n\n## Rules Added This Year\n${NEW_RULES.map((r) => `- ${r}`).join('\n')}\n- Meteorites puncture greenhouse roofs annually.\n\n## Safety\n- A visitor never books a tool.\n- Never leave the kiln alone while it is heating.\n\n## Booking Order\n1. Frost ruins pottery overnight.\n   Return every tool to the lower shelf.\n`;
  const EXPECTED = `${PAGE}\n## Rules Added This Year\n- Meteorites puncture greenhouse roofs annually.\n\n## Booking Order\n1. Frost ruins pottery overnight.\n`;
  const noStamp = (t) => t.replace(/^updated: .*$/m, 'updated: X');
  const usage = (opts) => { if (opts && typeof opts.onUsage === 'function') opts.onUsage({ inputTokens: 1, outputTokens: 1, provider: 'fake', model: 'fake-1' }); };
  const reply = (summary) => JSON.stringify({ title: 'T', pages: [{ path: summary, content: '# T\n\n## Key Takeaways\n- p\n' }, { path: REL, content: PROPOSED }] });
  const checkOld = (dom, warnings, label) => {
    ok(noStamp(ownText(dom.read())) === noStamp(EXPECTED), `${label}: the page is what the old rule writes, byte for byte`, dom.read().slice(PAGE.length));
    ok(warnings.some((w) => /26 passages not added, because they looked mostly like/.test(w)) && !warnings.some((w) => /word for word/.test(w)), `${label}: the old warning, and only it`, warnings);
  };
  {
    const dom = makeDomain();
    const src = path.join(ROOT, 'note.md');
    writeFileSync(src, 'A short note about the workshop and its members. '.repeat(10));
    const res = await quiet(() => ingestFile(dom.name, src, 'note.md', false, null, {
      llm: async (s, p, m, f, w, opts) => { usage(opts); return reply('summaries/note.md'); },
    }));
    checkOld(dom, res.warnings, 'ingest');
  }
  {
    const dom = makeDomain();
    const id = '00000000-0000-4000-8000-000000000001';
    await files.writeConversation(dom.name, { id, title: 'T', createdAt: new Date().toISOString(), messages: [{ role: 'user', content: 'tell me' }, { role: 'assistant', content: 'ok' }] });
    const res = await quiet(() => compileConversation(dom.name, id, () => {}, {
      generateText: async (s, p, m, f, w, opts) => { usage(opts); return reply('summaries/x.md'); },
    }));
    checkOld(dom, res.warnings || [], 'compile');
  }

  section('§6  A page that cannot be read is not written over');
  // The read error is simulated: chmod 000 stops neither root nor Windows, and a file kept in the cloud fails with other codes.
  const real = fsp.readFile;
  const unreadable = async (file, code, fn) => {
    const target = path.resolve(file);
    fsp.readFile = async (f, ...a) => { if (typeof f === 'string' && path.resolve(f) === target) throw Object.assign(new Error(`${code}: simulated, read`), { code }); return real(f, ...a); };
    syncBuiltinESMExports();
    try { return await quiet(fn); } finally { fsp.readFile = real; syncBuiltinESMExports(); }
  };
  const wikiOf = (dom) => path.join(DOMAINS, dom.name, 'wiki');
  const NEW = '# W\n\n## Definition\nNew words.\n';
  for (const code of ['EACCES', 'EPERM', 'EIO', 'ETIMEDOUT', 'EBUSY']) {
    const dom = makeDomain(), before = dom.read();
    const err = await unreadable(path.join(wikiOf(dom), REL), code, () => files.writePage(dom.name, REL, NEW).then(() => null, (e) => e));
    ok(dom.read() === before, `${code}: the page is as it was, byte for byte`);
    ok(err?.code === code && err.path === path.join(wikiOf(dom), REL) && err.message.includes(REL) && err.message.includes('Nothing was changed on this page.') && !err.message.includes(ROOT), `${code}: refused in a plain sentence that names the page and no folder`, String(err));
  }
  {
    const dom = makeDomain(), file = path.join(wikiOf(dom), REL);
    const gone = await unreadable(file, 'ENOENT', () => files.writePage(dom.name, REL, NEW));
    ok(gone?.status === 'created' && dom.read().includes('New words.'), 'gone meanwhile (ENOENT): a new page, as before', gone);
    const two = makeDomain();
    const rep = await unreadable(path.join(wikiOf(two), REL), 'EIO', () => files.writePage(two.name, REL, NEW, { replace: true }));
    ok(rep?.status === 'updated' && two.read().includes('New words.'), '`replace` (a Shared Brain\'s copy) goes on: the old text would go in any case', rep);
  }
  const OTHER = 'concepts/other-page.md', INDEX = 'index.md';
  const at = (dom, rel) => path.join(wikiOf(dom), rel);
  const text = (dom, rel) => { try { return readFileSync(at(dom, rel), 'utf8'); } catch { return ''; } };
  const three = (summary) => JSON.stringify({ title: 'T', pages: [{ path: summary, content: '# T\n\n## Key Takeaways\n- p\n' }, { path: REL, content: PROPOSED }, { path: OTHER, content: '# Other Page\n\nOther words.\n' }] });
  const named = (list, rel) => (list || []).some((w) => w.includes(rel) && w.includes('Nothing was changed on this page.'));
  const WAYS = {
    'adding a source': async (dom, answer) => {
      const src = path.join(ROOT, `unread-${dom.name}.md`); writeFileSync(src, `A short note about ${dom.name} and its members. `.repeat(10));
      return ingestFile(dom.name, src, path.basename(src), false, null, { llm: async (s, p, m, f, w, opts) => { usage(opts); return answer(`summaries/${path.basename(src)}`); } });
    },
    'saving a conversation': async (dom, answer) => {
      const id = '00000000-0000-4000-8000-000000000002';
      await files.writeConversation(dom.name, { id, title: 'T', createdAt: new Date().toISOString(), messages: [{ role: 'user', content: 'tell me' }, { role: 'assistant', content: 'ok' }] });
      return compileConversation(dom.name, id, () => {}, { generateText: async (s, p, m, f, w, opts) => { usage(opts); return answer('summaries/x.md'); } });
    },
    'compile_to_wiki': (dom) => compileToWikiHandler({ domain: dom.name, title: 'Unread', summary_content: '# Unread\n\n## Key Takeaways\n- p\n', additional_pages: [{ path: REL, content: PROPOSED }, { path: OTHER, content: '# Other Page\n\nOther words.\n' }] }, storage),
  };
  for (const [way, run] of Object.entries(WAYS)) {
    const dom = makeDomain(), before = dom.read();
    const r = await unreadable(at(dom, REL), 'EIO', () => run(dom, three).catch((e) => ({ threw: String(e) })));
    const written = (r.changes || []).map((c) => c.canonPath);
    ok(dom.read() === before && !r.threw && r.ok !== false, `${way}: the page nobody can read is as it was, and the run ends well`, r.threw || r.error);
    ok(text(dom, OTHER).includes('Other words.') && written.includes(OTHER) && written.some((p) => p.startsWith('summaries/')) && !written.includes(REL), `${way}: the other pages of the run are written`, written);
    ok(named(r.warnings, REL), `${way}: a warning names the page that was left out`, r.warnings);
  }
  for (const way of ['saving a conversation', 'compile_to_wiki']) {
    const dom = makeDomain(), before = text(dom, INDEX);
    const r = await unreadable(at(dom, INDEX), 'EIO', () => WAYS[way](dom, three).catch((e) => ({ threw: String(e) })));
    ok(r.ok === true && text(dom, INDEX) === before && text(dom, OTHER).includes('Other words.') && named(r.warnings, INDEX), `${way}: index.md cannot be read: it is as it was, the pages are written and the answer says so`, r.threw || r.warnings);
  }
  {
    const dom = makeDomain(); writeFileSync(at(dom, OTHER), '# Other Page\n\nHis words.\n');
    const all = new Set(), patched = async () => {
      const readNow = real; fsp.readFile = async (f, ...a) => { const p = String(f).split(path.sep).join('/'); if (/\/wiki\/summaries\/.*\.md$/.test(p)) { all.add(p); throw Object.assign(new Error('EIO: simulated, read'), { code: 'EIO' }); } return readNow(f, ...a); }; syncBuiltinESMExports();
      try { return await quiet(() => WAYS['saving a conversation'](dom, (s) => JSON.stringify({ title: 'T', pages: [{ path: s, content: '# T\n\n## Key Takeaways\n- p\n' }] }))); } finally { fsp.readFile = real; syncBuiltinESMExports(); }
    };
    const r = await patched().catch((e) => ({ threw: String(e) }));
    ok(all.size > 0 && r.ok === false && /none of its pages could be saved/.test(r.error || '') && r.spent, 'not one page of a conversation could be saved: said, with what it cost', r);
  }
} finally {
  rmSync(ROOT, { recursive: true, force: true });
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
