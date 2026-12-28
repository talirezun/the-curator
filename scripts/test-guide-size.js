#!/usr/bin/env node
/**
 * scripts/test-guide-size.js — OFFLINE
 *
 * The limit was 450,000 bytes until 2026-12-26, because GitHub was said to stop
 * rendering a Markdown file at about 512 KB. Measured that day, signed out:
 *   - a browser shows a bigger page whole, and its #anchors work: the guide of
 *     v4.21.1 (580,125 bytes), even CHANGELOG-ARCHIVE.md (1.8 MB). GitHub's own
 *     words: it renders files "generally less than 2 MB";
 *   - but the page GitHub sends holds the file's text only up to 512,000 bytes
 *     (500 KiB): at 509,999 it is there, at 512,652 it is not. Whoever reads the
 *     page without running its scripts (many AI assistants) gets no text then.
 * So the limit stays under that line: 500,000. v4.22.0 moved the history and the
 * long reference parts of the user guide to their own pages, and most of the
 * app's help links land in it. This suite keeps it that way:
 *
 *   §1  no page a person is sent to is over 500,000 bytes;
 *   §2  every help link, README link and llm-docs link names a heading (or an
 *       <a id>) that exists, under GitHub's anchor rule;
 *   §3  the anchors installed apps already link to still exist in
 *       user-guide.md (an old app cannot be re-pointed);
 *   §4  the checkers can say no.
 *
 * A page a person is sent to: a file behind a key in docs-links.js, the desktop
 * menu's Help, or a docs/ page linked from README.md, docs/README.md, llm-docs/
 * or a user-guide page.
 */
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { DOCS_LINKS } from '../src/public/next/shared/docs-links.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const LIMIT = 500_000;

// A developer reference, already over the line before this suite existed and not
// reached by any help link. The list only shrinks: split the file, remove it.
const DEVELOPER_PAGES_OVER = ['docs/api-reference.md'];

let pass = 0;
let fail = 0;
function ok(cond, msg) {
  if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); }
}
function section(t) { console.log('\n' + t); }

const rel = (p) => relative(ROOT, p).split('\\').join('/');
const read = (p) => readFileSync(join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');

/** GitHub's rule (github-slugger), as scripts/test-explainers.js records it. */
function slug(text) {
  return text.trim().replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').toLowerCase()
    .replace(/[^\p{L}\p{M}\p{Nd}\p{Pc} -]/gu, '').replace(/ /g, '-');
}

/** Every anchor a markdown text offers: headings (with -1, -2) and <a id>. */
function anchorsOfText(md) {
  const out = new Set();
  const seen = new Map();
  let fence = false;
  for (const line of md.split('\n')) {
    if (/^\s{0,3}(```|~~~)/.test(line)) { fence = !fence; continue; }
    if (fence) continue;
    const h = line.match(/^#{1,6}\s+(.*?)\s*$/);
    if (h) {
      const base = slug(h[1]);
      let n = seen.get(base) || 0;
      seen.set(base, n + 1);
      let a = n === 0 ? base : `${base}-${n}`;
      while (n > 0 && out.has(a)) { n++; a = `${base}-${n}`; }
      out.add(a);
    }
    for (const m of line.matchAll(/<a\s+id=["']([^"']+)["']/g)) out.add(m[1]);
  }
  return out;
}
const cache = new Map();
function anchorsOf(p) {
  if (!cache.has(p)) cache.set(p, anchorsOfText(read(p)));
  return cache.get(p);
}

/** Every link to a file in this repository that `from` holds: { file, anchor }. */
function linksIn(from, text = read(from)) {
  const out = [];
  const body = text.replace(/^(```|~~~)[\s\S]*?^\1/gm, '').replace(/`[^`\n]*`/g, '');
  for (const m of body.matchAll(/https:\/\/github\.com\/talirezun\/the-curator\/blob\/main\/([^\s|)<>"'`]+)/g)) {
    const [file, anchor] = m[1].replace(/[.,;:]+$/, '').split('#');
    out.push({ file, anchor: anchor || null });
  }
  for (const m of body.matchAll(/\]\(([^)\s]+)\)/g)) {
    if (/^[a-z]+:/i.test(m[1])) continue;
    const [path, anchor] = m[1].split('#');
    const file = path ? rel(resolve(ROOT, dirname(from), path)) : from;
    out.push({ file, anchor: anchor || null });
  }
  return out;
}

const guidePages = readdirSync(join(ROOT, 'docs'))
  .filter((f) => /^user-guide.*\.md$/.test(f)).map((f) => `docs/${f}`);
const llm = readdirSync(join(ROOT, 'llm-docs'))
  .filter((f) => f.endsWith('.md')).map((f) => `llm-docs/${f}`);

const helpLinks = Object.entries(DOCS_LINKS)
  .map(([key, v]) => ({ from: `help link ${key}`, file: `docs/${v.file}`, anchor: v.anchor }));
const pageLinks = ['README.md', 'docs/README.md', ...llm, ...guidePages]
  .flatMap((from) => linksIn(from).map((l) => ({ from, ...l })));

section('§1  NO PAGE A PERSON IS SENT TO IS TOO BIG FOR GITHUB TO RENDER');

const menu = read('desktop/lib/menu.js').match(/blob\/main\/(docs\/[a-z-]+\.md)/);
ok(!!menu, 'CONTROL: the desktop menu\'s Help address was found');
const sent = new Set([...helpLinks, ...pageLinks].map((l) => l.file)
  .concat(menu ? [menu[1]] : [], guidePages)
  .filter((f) => f.startsWith('docs/') && f.endsWith('.md') && existsSync(join(ROOT, f))));
ok(sent.size >= 15 && sent.has('docs/user-guide.md') && sent.has('docs/user-guide-reference.md'),
  `CONTROL: ${sent.size} pages found, the user guide and its reference page among them`);
const big = [];
for (const f of [...sent].sort()) {
  const bytes = Buffer.byteLength(read(f));
  if (f.startsWith('docs/user-guide')) ok(bytes <= LIMIT, `${f} is ${bytes} bytes (limit ${LIMIT})`);
  else if (bytes > LIMIT && !DEVELOPER_PAGES_OVER.includes(f)) big.push(`${f} (${bytes})`);
}
ok(big.length === 0, `no other page is over the limit${big.length ? ' — ' + big.join(', ') : ''}`);
for (const f of DEVELOPER_PAGES_OVER) {
  ok(Buffer.byteLength(read(f)) > LIMIT && !helpLinks.some((l) => l.file === f),
    `${f}: still over the limit (else remove it from the list), and no help link lands on it`);
}

section('§2  EVERY LINK LANDS');

const broken = (links) => links.filter((l) => {
  if (!existsSync(join(ROOT, l.file))) return true;
  if (!l.anchor || !l.file.endsWith('.md') || statSync(join(ROOT, l.file)).isDirectory()) return false;
  return !anchorsOf(l.file).has(l.anchor);
});
const say = (b) => (b.length ? ' — ' + b.slice(0, 8).map((l) => `${l.from} → ${l.file}#${l.anchor}`).join('; ') : '');
{
  const b = broken(helpLinks);
  ok(helpLinks.length >= 50 && b.length === 0, `${helpLinks.length} help links land${say(b)}`);
}
for (const from of ['README.md', 'docs/README.md', ...llm, ...guidePages]) {
  const mine = pageLinks.filter((l) => l.from === from);
  const b = broken(mine);
  ok(b.length === 0, `${from}: ${mine.length} links land${say(b)}`);
}

section('§3  WHAT INSTALLED APPS ALREADY LINK TO IS STILL IN user-guide.md');

// The user-guide anchors v4.21.1's help links used. Never remove one: keep a
// heading or an <a id> there that leads to where the text went.
const INSTALLED = [
  '1-what-is-this-app',
  '10-manage-your-domains',
  '13-three-ways-to-talk-to-your-knowledge-ask--obsidian--mcp',
  '15-backup-across-computers',
  '15b-shared-brain',
  '17-wiki-health',
  '4-get-your-api-key-gemini-claude-or-openrouter',
  '5-first-run--the-setup-panel',
  '5b-connect-an-agent-harness-what-it-needs-and-what-you-do',
  '6b-the-menu-bar-icon-mac-app',
  '8-add-a-source',
  '9-ask-your-brain',
  'all-models-pro',
  'appearance',
  'connect-an-ai-app-your-brain',
  'default-domain-for-writes',
  'foundations--the-files-that-travel-with-a-project',
  'github-access',
  'going-back-to-an-earlier-version',
  'how-much-the-map-draws-on-this-computer',
  'knowledge-folder--where-your-domains-live',
  'pin-a-project-and-the-answer-reads-its-context-too',
  'project-context--the-brief-handoffs-and-save-history',
  'project-context--what-the-screen-shows',
  'projects-inside-a-domain',
  'providers--your-keys',
  'setup',
  'spending-limits-pro',
  'start-a-project',
  'start-of-a-session-and-the-context-window',
  'step-2-a-github-token-that-can-only-read',
  'step-3-your-free-cloudflare-account',
  'system-check',
  'test-a-model-on-your-own-wiki',
  'the-composer--length-and-model-selectors',
  'the-pages-tab--wiki--foundations--all',
  'the-picture-at-a-glance',
  'the-three-kinds-of-context-it-carries',
  'the-three-layers-and-the-one-rule-that-separates-them',
  'the-two-primitives-security-model-read-this-before-you-start',
  'trash',
  'two-installs-one-knowledge-folder',
  'version-and-updates',
  'what-a-model-row-tells-you',
  'what-travels-between-your-computers-and-how',
  'your-ai-model',
];
const now = anchorsOf('docs/user-guide.md');
const gone = INSTALLED.filter((a) => !now.has(a));
ok(gone.length === 0, `all ${INSTALLED.length} are there${gone.length ? ' — missing: ' + gone.join(', ') : ''}`);

section('§4  THE CHECKERS CAN SAY NO');

ok(broken([{ file: 'docs/user-guide.md', anchor: 'no-such-heading-here' }]).length === 1, 'a dead anchor is rejected');
ok(broken([{ file: 'docs/no-such-page.md', anchor: null }]).length === 1, 'a missing file is rejected');
ok(linksIn('docs/user-guide.md', '[a](user-guide-phone.md#x) [b](#y)').map((l) => `${l.file}#${l.anchor}`).join(' ') ===
   'docs/user-guide-phone.md#x docs/user-guide.md#y', 'a relative link and an in-page link are both read');
const planted = anchorsOfText('## 15c. A (B & C)\n## Same\n## Same\n```\n## fenced\n```\n<a id="z"></a>');
ok(['15c-a-b--c', 'same', 'same-1', 'z'].every((a) => planted.has(a)) && !planted.has('fenced'),
  'GitHub\'s rule: punctuation dropped, a repeat gets -1, a fenced heading is not one, <a id> counts');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
