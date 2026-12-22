#!/usr/bin/env node
/**
 * test-next-foundations-editor.js — OFFLINE suite. No network, no API key, no
 * LLM, and it writes nothing anywhere.
 *
 * Guards v3.61.0's start-a-project flow on the VIEW side: the ownership
 * chooser shared by the "New project" form and the Agent-memory Foundations
 * block (src/public/next/shared/foundations-init.js), and the foundation
 * EDITOR that made tier 0 writable by its owner for the first time
 * (src/public/next/views/memory.js).
 *
 * ── WHY THIS IS A SUITE OF ITS OWN ───────────────────────────────────────
 * scripts/test-next-memory-view.js already runs over a thousand assertions
 * and owns the block's READ surface — the facts, the word, the table, the
 * reader. What lands here is the WRITE surface: the four routes the view can
 * now reach, the wall it refuses at, the grammar it validates a name against,
 * and the file a person picks off their own disk.
 *
 * ── EVERYTHING DRIVES REAL CODE ──────────────────────────────────────────
 * shared/foundations-init.js takes NO imports (the shared/text.js contract), so
 * it is IMPORTED rather than lifted. views/memory.js registers a view and
 * reaches for a DOM at import time, so its functions are lifted by
 * brace-matching and executed against injected collaborators — the technique
 * test-next-memory-view.js and test-next-domain-projects.js both use, and for
 * the reason this repo keeps re-learning: a test that proves a line of source
 * exists proves nothing about what it does.
 *
 * ── ENFORCED ─────────────────────────────────────────────────────────────
 *  · THE FOUR STORE MIRRORS ARE THE STORE'S. The slug grammar, the seven role
 *    names, the 512 KB per-document wall and the 200 KB project budget are
 *    compared against src/brain/working-state.js, not against literals typed
 *    here. A view refusing at a DIFFERENT figure from the server either blocks
 *    a save the server would accept or offers one it refuses with a 400 the
 *    owner cannot act on.
 *  · THE EDITOR LOADS RAW BYTES, AND THE ROUND TRIP IS BYTE-EXACT. The read
 *    path defangs protocol-shaped text; the write path is verbatim. Load the
 *    defanged read into an editor and the first save writes it back — the
 *    document is corrupted by the act of opening it. Pinned by sha256 over a
 *    document full of exactly the text the sanitiser touches.
 *  · THE WALL IS A WALL AND THE BUDGET IS A DISCLOSURE. Over 512 KB Save is
 *    disabled with both numbers shown; over the 200 KB project budget the save
 *    is OFFERED and the overrun is stated, because the store accepts it and a
 *    UI must not refuse what the store accepts.
 *  · A SHRINK IS CONFIRMED, WITH BOTH SIZES NAMED. The route passes
 *    `replace: true` (the store's own guard is advice a person in a browser
 *    cannot take), so the honesty is here.
 *  · A LATE REPLY IS DROPPED and A FAILURE KEEPS THE DRAFT — the draft is the
 *    only copy.
 *  · NOTHING IS UPLOADED when a file is chosen from disk: the wall is checked
 *    on `file.size` BEFORE the read, the text lands in the FIELD, and the save
 *    is the ordinary PUT.
 *  · THE READER SAYS WHY it cannot be edited there, per ownership, and the
 *    default is the pre-v3.61.0 sentence byte-for-byte.
 *
 * ── NOT ENFORCED (named, not implied away) ───────────────────────────────
 *  · There is no DOM engine here (this repo ships zero devDeps). §7 and §10
 *    build a DOM MODEL and dispatch at the shipped listeners; layout, the two
 *    themes, and what Chromium does with a focused node removed mid-edit are
 *    the orchestrator's Browser-pane pass.
 *  · `FileReader` is a browser global with no honest Node stand-in, so
 *    `readPickedFile` takes a reader seam (the shape `compileConversation`'s
 *    `opts.generateText` is). What is proven is what the shipped code does
 *    with the bytes, not that Chromium decodes UTF-8.
 *  · The ROUTES are not exercised: they are another work package's file. Every
 *    URL, method and body asserted here is the wire shape both packages built
 *    to, and scripts/test-next-memory-projects.js owns the server half.
 *  · THE ROLE TABLE'S EQUALITY WITH THE STORE'S is asserted only when the
 *    store's own scan is present on disk — see §2's own note. It is the one
 *    pin in this file that can be INERT, and it says so out loud rather than
 *    passing quietly.
 */

import { readFileSync } from 'node:fs';
// v3.99.2: lifted Context-page functions call the real plain-language error helpers.
import './test-helpers/context-error-globals.js';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const NEXT = join(ROOT, 'src/public/next');
const viewSrc = readFileSync(join(NEXT, 'views/memory.js'), 'utf8');

// ── THE SESSION BUDGET, OFF LIVE SOURCE (v3.62.0) ─────────────────────────
// `foundationsFacts` falls back to it when the server sends no
// `readFirstBudgetBytes`, so every rig that lifts the facts has to inject it —
// an undefined identifier inside a lifted function is a CRASH rather than a
// failing assertion. NOT `FOUNDATIONS_BUDGET_BYTES`: that is what a project
// may STORE (200 KB), this is what an agent RECEIVES in a session (120 KB).
const READ_FIRST_BUDGET_SRC = (() => {
  const m = /^const READ_FIRST_BUDGET_BYTES = ([^;]+);$/m.exec(viewSrc);
  if (!m) throw new Error('READ_FIRST_BUDGET_BYTES not found in memory.js — the rigs below would crash');
  // eslint-disable-next-line no-new-func
  return new Function('return (' + m[1] + ');')();
})();
const initSrc = readFileSync(join(NEXT, 'shared/foundations-init.js'), 'utf8');
const appSrc = readFileSync(join(NEXT, 'app.js'), 'utf8');
const storeSrc = readFileSync(join(ROOT, 'src/brain/working-state.js'), 'utf8');

let passed = 0;
let failed = 0;
function ok(label, cond, detail) {
  if (cond) { passed++; console.log('  ✓ ' + label); }
  else { failed++; console.log('  ✗ ' + label + (detail ? ' — ' + detail : '')); }
}
function eq(label, actual, expected) {
  ok(label, Object.is(actual, expected),
    'got ' + JSON.stringify(actual) + ', expected ' + JSON.stringify(expected));
}
function section(t) {
  console.log('\n═════════════════════════════════════════════════════════');
  console.log(t);
  console.log('═════════════════════════════════════════════════════════');
}
const sha = (s) => createHash('sha256').update(s, 'utf8').digest('hex');

// ── Extraction ───────────────────────────────────────────────────────────
// Brace-matched and THROWS on a missing name or a desynced match, rather than
// handing the sandbox something that fails later as a bare SyntaxError.
function extractFunction(source, name) {
  const marker = new RegExp('(?:^|\\n)(?:export\\s+)?(?:async\\s+)?function ' + name + '\\s*\\(');
  const m = marker.exec(source);
  if (!m) throw new Error('extractFunction: "' + name + '" not found');
  const start = m.index + (m[0].startsWith('\n') ? 1 : 0);
  let p = source.indexOf('(', start);
  let pd = 0;
  for (; p < source.length; p++) {
    if (source[p] === '(') pd++;
    else if (source[p] === ')') { pd--; if (pd === 0) { p++; break; } }
  }
  let i = source.indexOf('{', p);
  let d = 0;
  for (; i < source.length; i++) {
    if (source[i] === '{') d++;
    else if (source[i] === '}') { d--; if (d === 0) { i++; break; } }
  }
  const out = source.slice(start, i);
  if (out.includes('\n') && !/\n\}$/.test(out)) throw new Error('extractFunction: "' + name + '" desynced');
  // `export` is stripped: a lifted function is executed inside `new Function`,
  // where an export declaration is a SyntaxError — and whether a function
  // happens to be exported from the module is not a property this suite has
  // any business depending on.
  return out.replace(/^export\s+/, '');
}

// ── THE IMPORT ALLOW-LIST, CHECKED BEFORE THE IMPORT ────────────────────
//
// It has to run FIRST. The contract is that this module imports nothing that
// reaches a DOM at import time — and an import that breaks it THROWS while the
// module is being evaluated, which kills this file before any assertion runs.
// A crash is a signal, but it is not a NAMED one: the same exit looks like a
// syntax error, a missing file or a bad path. Checked here, against the source
// text, a violation is one red line saying which import did it.
//
// `shared/age.js` is the allow-list, and the reason is in the module's own
// header: it touches no `document`, and it is the app's single age ladder —
// `formatAge`'s body is deliberately byte-identical in three places, so a
// fourth hand-kept copy here would have needed a fourth pin.
{
  const lines = initSrc.match(/^import\s[^\n]*/gm) || [];
  // v3.87.0: `./platform.js` also joins — no imports; it reads navigator only inside a
  // function and only when `document` exists, so it runs in plain Node.
  // v3.65.2: `./monitor.js` joins the allow-list. It has NO imports and
  // touches no DOM (asserted just below, off its own source), and the add
  // panel needs its depth cell and monitor line rather than a hand-built copy.
  // v3.99.2: `./net.js` joins — the plain-language error helpers. It imports
  // only ./user-errors.js and ./text.js, and neither imports anything
  // (asserted just below, off their own source), so it runs in plain Node.
  // Kit v1 (2026-11-27): `./format.js` joins — the one figure formatter. It
  // imports only ./age.js and ./format-usd.js (neither imports anything) and
  // touches no DOM, so it runs in plain Node.
  // v4.20.0: `./github-step.js` joins — the one door for a missing GitHub token.
  // It draws strings from the kit only (button, status, notice) and touches no DOM.
  const bad = lines.filter((line) => !/from '\.\/(age|monitor|platform|net|format|github-step)\.js'/.test(line));
  if (bad.length) {
    console.log('  ✗ shared/foundations-init.js imports something outside the DOM-free kit — '
      + JSON.stringify(bad));
    console.log('\n' + '─'.repeat(60));
    console.log('Passed: 0   Failed: 1');
    process.exit(1);
  }
}

// The REAL shared module. Nothing DOM-bound on its import graph, so it runs in Node.
{
  // THE SECOND ALLOWED IMPORT MUST STAY DOM-FREE, or the allow-list above is
  // a door rather than a wall: shared/monitor.js may import nothing at all.
  const monSrc = readFileSync(join(NEXT, 'shared/monitor.js'), 'utf8');
  if ((monSrc.match(/^import\s/gm) || []).length) {
    console.log('  ✗ shared/monitor.js grew an import, so foundations-init.js may no longer take it');
    process.exit(1);
  }
  // net.js may import only user-errors.js and text.js, and those two nothing.
  const netImports = (readFileSync(join(NEXT, 'shared/net.js'), 'utf8').match(/^import\s[^\n]*/gm) || [])
    .filter((line) => !/from '\.\/(user-errors|text)\.js'/.test(line));
  const leafImports = ['user-errors', 'text']
    .filter((n) => (readFileSync(join(NEXT, 'shared/' + n + '.js'), 'utf8').match(/^import\s/gm) || []).length);
  if (netImports.length || leafImports.length) {
    console.log('  ✗ shared/net.js (or what it imports) grew an import, so foundations-init.js may no longer take it — '
      + JSON.stringify(netImports.concat(leafImports)));
    process.exit(1);
  }
}
const FI = await import('../src/public/next/shared/foundations-init.js');
const FA = await import('../src/public/next/shared/foundations-add.js');
// v3.69.0 — per-document sources, one namespace the view imports as `FSRC`.
const FSRC = await import('../src/public/next/shared/foundations-sources.js');
const XP = await import('../src/public/next/shared/explainer.js');

const escapeHtml = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ═════════════════════════════════════════════════════════════════════════
section('§1 — THE FOUR STORE MIRRORS ARE THE STORE\'S');
// ═════════════════════════════════════════════════════════════════════════
//
// Precedent: views/memory.js's `BRIEF_MAX_BYTES` has been compared against the
// store's exported `MAX_BRIEF_BYTES` since v3.48.0, for the reason that makes
// this section worth having at all — a view enforcing a DIFFERENT number from
// the server either blocks a save the server would accept, or offers one it
// refuses with a 400 the owner cannot act on.
{
  const num = (name) => {
    const m = new RegExp('export const ' + name + ' = ([^;]+);').exec(storeSrc);
    if (!m) throw new Error(name + ' not found in working-state.js — this pin would be a paraphrase');
    // eslint-disable-next-line no-new-func
    return new Function('return (' + m[1] + ');')();
  };
  eq('the per-document WALL is the store\'s MAX_FOUNDATION_BYTES',
    FI.MAX_FOUNDATION_BYTES, num('MAX_FOUNDATION_BYTES'));
  eq('the project BUDGET is the store\'s FOUNDATIONS_BUDGET_BYTES',
    FI.FOUNDATIONS_BUDGET_BYTES, num('FOUNDATIONS_BUDGET_BYTES'));
  ok('the wall is genuinely 512 KB and the budget 200 KB, so a silent swap of the two '
    + 'would red here as well as above',
  FI.MAX_FOUNDATION_BYTES === 512 * 1024 && FI.FOUNDATIONS_BUDGET_BYTES === 200 * 1024,
  FI.MAX_FOUNDATION_BYTES + ' / ' + FI.FOUNDATIONS_BUDGET_BYTES);

  // THE SLUG GRAMMAR, compared as SOURCE TEXT. `RegExp.prototype.source` is
  // the only honest comparison: two patterns that differ by a single quantifier
  // accept different names, and there is no way to enumerate the difference.
  const storeRe = /const FOUNDATION_SLUG_RE = (\/[^\n]*\/);/.exec(storeSrc);
  ok('the store declares FOUNDATION_SLUG_RE (the pin is not vacuous)', !!storeRe, String(storeRe));
  // eslint-disable-next-line no-new-func
  const storePattern = storeRe ? new Function('return (' + storeRe[1] + ');')() : null;
  eq('the view\'s mirrored slug grammar is the store\'s, character for character',
    FI.FOUNDATION_SLUG_RE.source, storePattern && storePattern.source);
  eq('...and carries the same flags', FI.FOUNDATION_SLUG_RE.flags, storePattern && storePattern.flags);

  // THE SEVEN ROLES, in the store's ORDER — the manifest's reading order is
  // derived from it, so a reordered copy would put a document in a different
  // place in the reading plan than the table the owner picked it in.
  const rolesM = /export const FOUNDATION_ROLES = Object\.freeze\((\[[\s\S]*?\])\);/.exec(storeSrc);
  ok('the store declares FOUNDATION_ROLES', !!rolesM);
  // eslint-disable-next-line no-new-func
  const storeRoles = rolesM ? new Function('return (' + rolesM[1] + ');')() : null;
  eq('the view\'s mirrored role list is the store\'s, in the store\'s order',
    JSON.stringify([...FI.FOUNDATION_ROLES]), JSON.stringify(storeRoles));

  // The four skeleton slugs. The skeleton TEXT lives in the store and no view
  // carries a copy (the release's D1); what the view needs without a round
  // trip is which slugs the seeding writes, so an import landing on one can be
  // reported as REPLACING a skeleton rather than leaving the owner to work out
  // which of the two won.
  eq('the four skeleton slugs are the four the release seeds',
    JSON.stringify([...FI.SKELETON_SLUGS]),
    JSON.stringify(['architecture.md', 'decisions.md', 'conventions.md', 'roadmap.md']));
  ok('every one of them is a name the store\'s own grammar accepts',
    FI.SKELETON_SLUGS.every((s) => FI.FOUNDATION_SLUG_RE.test(s)));
  ok('the view carries NO copy of any skeleton BODY — that lives in the store',
    !/Skeleton — not yet written/.test(viewSrc) && !/Skeleton — not yet written/.test(initSrc));

  // ── THE IMPORT ALLOW-LIST (v3.61.1) ──────────────────────────────────
  //
  // This was `no imports AT ALL` until v3.61.1, and the letter of it was
  // never the point: the contract is that nothing this module imports may
  // reach a DOM at import time, which is what lets a plain Node suite import
  // it and what stops it dragging `app.js` in. `shared/age.js` satisfies that
  // by its own header ("Nothing here touches `document`") and is the app's
  // SINGLE age ladder — `formatAge`'s body is deliberately byte-identical in
  // three places precisely because copying it is the failure mode, so a
  // fourth copy here would have needed a fourth pin.
  //
  // Asserted as an ALLOW-LIST rather than as an absence, so the property that
  // matters is the one measured: every import line, if there is one, names
  // `./age.js`. An import of a view, the shell or the listbox reddens this.
  ok('shared/foundations-init.js imports ONLY from the DOM-free kit (./age.js, ./monitor.js, ./platform.js, ./net.js, ./format.js, ./github-step.js)',
    initSrc.match(/^import\s[^\n]*/gm) === null
      || initSrc.match(/^import\s[^\n]*/gm).every((line) => /from '\.\/(age|monitor|platform|net|format|github-step)\.js'/.test(line)),
    JSON.stringify(initSrc.match(/^import\s[^\n]*/gm)));
  // Its local escapeHtml is byte-compared against the shell's, so the two
  // cannot drift into escaping different characters.
  {
    const local = /function escapeHtml\(s\) \{[\s\S]*?\n\}/.exec(initSrc);
    ok('it carries a local escapeHtml (the no-imports consequence)', !!local);
    ok('...escaping exactly the five characters the shell\'s does',
      local && /&amp;/.test(local[0]) && /&lt;/.test(local[0]) && /&gt;/.test(local[0])
      && /&quot;/.test(local[0]) && /&#39;/.test(local[0]), local ? local[0] : 'none');
  }
}

// ═════════════════════════════════════════════════════════════════════════
section('§2 — A FILENAME IN: the slug, the role and the title');
// ═════════════════════════════════════════════════════════════════════════
{
  eq('a plain name is its own slug', FI.slugForFilename('architecture.md'), 'architecture.md');
  eq('the directories go — a slug is FLAT', FI.slugForFilename('docs/notes/Arch.md'), 'arch.md');
  eq('...including a Windows path', FI.slugForFilename('C:\\docs\\Arch.md'), 'arch.md');
  eq('case folds down, because the grammar is lowercase',
    FI.slugForFilename('ARCHITECTURE.MD'), 'architecture.md');
  eq('underscores and spaces become hyphens',
    FI.slugForFilename('My_Architecture Notes.md'), 'my-architecture-notes.md');
  eq('a .txt becomes a .md, because the store stores markdown',
    FI.slugForFilename('conventions.txt'), 'conventions.md');
  eq('runs of junk collapse rather than stacking hyphens',
    FI.slugForFilename('a---b   c__d.md'), 'a-b-c-d.md');
  eq('a name with no extension still lands on .md', FI.slugForFilename('README'), 'readme.md');
  // NULL RATHER THAN A BEST EFFORT. A slug the store will refuse is a 400 the
  // owner cannot act on, so the field is pre-filled only when the derivation
  // lands inside the grammar and is left for them to type otherwise.
  eq('a dotfile has no usable name — the grammar needs a leading alphanumeric, and '
    + '`md.md` is a name the owner never chose', FI.slugForFilename('.md'), null);
  eq('...and neither has a name that is only punctuation', FI.slugForFilename('---.md'), null);
  eq('...nor an empty one', FI.slugForFilename(''), null);
  ok('every slug it DOES return is one the store\'s own grammar accepts',
    ['architecture.md', 'docs/a b.txt', 'ADR_0003.md', 'x'.repeat(200) + '.md']
      .map((n) => FI.slugForFilename(n))
      .every((s) => s === null || FI.FOUNDATION_SLUG_RE.test(s)));
  eq('...including one long enough to need the 63-character cut',
    FI.slugForFilename('x'.repeat(200) + '.md'), 'x'.repeat(63) + '.md');

  // ── THE ROLE TABLE ────────────────────────────────────────────────────
  const ROLE_CASES = [
    ['architecture.md', 'architecture'], ['ARCHITECTURE-v2.md', 'architecture'],
    ['decisions.md', 'decisions'], ['adr-0003-use-sqlite.md', 'decisions'],
    ['ADR.md', 'decisions'], ['conventions.md', 'conventions'],
    ['CONTRIBUTING.md', 'conventions'], ['styleguide.md', 'conventions'],
    ['roadmap.md', 'roadmap'], ['plan-2026.md', 'roadmap'],
    ['api.md', 'api'], ['api-reference.md', 'api'],
    ['README.md', 'guide'], ['user-guide.md', 'guide'], ['handbook.md', 'guide'],
    ['notes.md', 'other'], ['', 'other'],
  ];
  for (const [name, role] of ROLE_CASES) {
    eq('role of ' + (name || '<empty>') + ' is ' + role, FI.roleForBasename(name), role);
  }
  // ORDER IS PART OF THE TABLE, and these two are the cases that prove it:
  // `contributing.md` would match `guide` if `conventions` were not tested
  // first, and an ADR filename has no word in common with "decisions".
  eq('CONTRIBUTING matches conventions BEFORE it can reach guide',
    FI.roleForBasename('CONTRIBUTING-guide.md'), 'conventions');
  ok('every role it returns is one of the store\'s seven',
    ROLE_CASES.every(([n]) => FI.FOUNDATION_ROLES.includes(FI.roleForBasename(n))));

  // ── THE ONE THING THIS FILE CANNOT YET PIN, STATED RATHER THAN FAKED ──
  //
  // The store's repo scan derives the SAME role from the SAME basenames, and
  // the table above is a mirror of it: the IMPORT path never reaches that scan
  // (a file picked off disk is read in the browser and PUT as text, so the
  // server never sees its original name), so two tables answer one question.
  // That is exactly the drift §1 exists to catch — and it cannot be caught
  // until `scanRepoForFoundations` is on disk, which is another work package's
  // file.
  //
  // It is reported as a LINE, not as an assertion. A green assertion over an
  // absent subject is the shape this repo has recorded twice as worse than no
  // assertion at all, and a red one would report another package's schedule as
  // this package's defect. When the scan lands, the assertion below it goes
  // live; until then this is the honest record.
  {
    const hasScan = /function scanRepoForFoundations\s*\(/.test(storeSrc);
    if (hasScan) {
      const roleWords = ['architecture', 'decision', 'adr', 'convention', 'contributing',
        'style', 'roadmap', 'plan', 'api', 'readme', 'guide', 'handbook'];
      const missing = roleWords.filter((w) => !new RegExp(w, 'i').test(storeSrc));
      ok('the store\'s own role heuristic names every basename word this read-only copy does',
        missing.length === 0, 'the store never mentions: ' + JSON.stringify(missing));
    } else {
      console.log('  → NOT VERIFIED (no assertion): src/brain/working-state.js carries no '
        + '`scanRepoForFoundations` in this checkout, so the view↔store role-table equality '
        + 'is unpinned. The table above is pinned EXACTLY; what is missing is the comparison '
        + 'against the store\'s copy of it.');
    }
  }

  // ── THE TITLE ─────────────────────────────────────────────────────────
  eq('the title is the document\'s own first `# ` heading',
    FI.titleFromText('# How it fits\n\nbody', 'a.md'), 'How it fits');
  eq('...whitespace around it trimmed',
    FI.titleFromText('#    Spaced   \n', 'a.md'), 'Spaced');
  eq('...taken even when prose comes first',
    FI.titleFromText('intro line\n\n# Real Title\n', 'a.md'), 'Real Title');
  eq('a `## ` heading is NOT a title — a document whose first heading is "## Overview" '
    + 'has not named itself', FI.titleFromText('## Overview\n\nbody', 'my-doc.md'), 'my-doc');
  eq('with no heading the basename is the fallback, which is worse than the document\'s own '
    + 'title and better than nothing', FI.titleFromText('no heading', 'docs/my-doc.md'), 'my-doc');
  eq('...and an empty everything still answers something',
    FI.titleFromText('', ''), 'Untitled');
  ok('a title is capped so a 40 KB first line cannot become a heading',
    FI.titleFromText('# ' + 'x'.repeat(500), 'a.md').length === 120);
}

// ═════════════════════════════════════════════════════════════════════════
section('§3 — THE CHOICE, AS A REQUEST BODY');
// ═════════════════════════════════════════════════════════════════════════
{
  // ── THE DEFAULT IS THE ARM THAT WRITES NOTHING, WHERE THERE IS ONE
  //    (v3.61.0, maintainer's call on Q1) ─────────────────────────────────
  // The fail-safe direction decides it. On the CREATE FORM the documents
  // choice is one field of a bigger form, and the arm that writes four
  // documents is not the safe answer on a form somebody has not read —
  // `later` is: nothing is written, and the Foundations block asks the same
  // question again in the place the answer is missing. Where there is NO third
  // answer (the Memory block, which IS the later) the default stays `curator`,
  // because it is the only arm that works with no preconditions: mirroring
  // needs a folder on THIS computer at a path the owner can type, and a
  // first-time user has neither to hand.
  const later = FI.freshChooser({ allowLater: true });
  eq('on the create form, where postponing is an answer, the default POSTPONES',
    later.ownership, 'later');
  eq('...and postponing sends no `foundations` key at all', FI.chooserBody(later), null);
  const c = FI.freshChooser({});
  eq('where there is no third answer, the default is the arm that needs nothing '
    + 'set up first', c.ownership, 'curator');
  eq('...and that host offers no "decide later" to reach', c.allowLater, false);
  eq('...with the four skeletons ticked', c.seed, true);
  eq('the curator arm sends the ownership and nothing else',
    JSON.stringify(FI.chooserBody(c)), '{"ownership":"curator"}');
  // `true` is the server's own default and re-stating a default is one more
  // thing to disagree about; `false` is a departure and must cross.
  c.seed = false;
  eq('unticking the seeding is the ONE thing that travels',
    JSON.stringify(FI.chooserBody(c)), '{"ownership":"curator","seed":false}');
  c.seed = true;
  ok('the curator arm never sends a repoRoot, which the route refuses on it',
    (c.repoRoot = '/tmp/x', !('repoRoot' in FI.chooserBody(c))), JSON.stringify(FI.chooserBody(c)));

  // ── "DECIDE LATER" SENDS NOTHING AT ALL ───────────────────────────────
  // NULL rather than `{ownership: 'later'}`: the route's body is an allow-list,
  // a project with no manifest is the state the Agent-memory chooser exists to
  // resolve, and "later" would be a fourth ownership the store has never heard
  // of.
  c.ownership = 'later';
  eq('"decide later" is NULL, so the key is absent from the body entirely',
    FI.chooserBody(c), null);
  eq('an unknown ownership is null too, never passed through',
    FI.chooserBody({ ownership: 'whatever' }), null);
  eq('...and so is nothing at all', FI.chooserBody(null), null);

  // ── THE MIRROR ARM ────────────────────────────────────────────────────
  const m = FI.freshChooser({});
  m.ownership = 'repo';
  eq('the read-only copy arm with no root sends just the ownership — the store resolves the root '
    + 'from the manifest where there is one', JSON.stringify(FI.chooserBody(m)), '{"ownership":"repo"}');
  m.repoRoot = '   /Users/x/code/p   ';
  eq('a typed root is TRIMMED', FI.chooserBody(m).repoRoot, '/Users/x/code/p');
  ok('...and `files` is omitted while nothing is ticked, because an empty array asks the '
    + 'server to mirror nothing, which reads on the wire as a mistake',
  !('files' in FI.chooserBody(m)), JSON.stringify(FI.chooserBody(m)));

  m.candidates = [
    { path: 'docs/a.md', bytes: 10, suggestedRole: 'architecture' },
    { path: 'docs/b.md', bytes: 10, suggestedRole: 'guide' },
    { path: 'docs/big.md', bytes: 900000, suggestedRole: 'other', tooLarge: true },
  ];
  m.picks = { 'docs/a.md': true, 'docs/big.md': true };
  m.roles = { 'docs/a.md': 'conventions' };
  eq('the ticked files cross with the role the OWNER chose over the one the scan suggested, '
    + 'and a file over the per-document cap is refused here rather than on the wire',
  JSON.stringify(FI.pickedFiles(m)), JSON.stringify([{ path: 'docs/a.md', role: 'conventions' }]));

  // ── D21: A FILE THE SCAN MISSED, TYPED ────────────────────────────────
  m.extras = [{ path: './notes/adr-1.md', role: 'decisions' }, { path: '/abs/x.md' }];
  const files = FI.pickedFiles(m);
  const at = (i, k) => (files[i] ? files[i][k] : '<no such entry>');
  eq('a typed path joins files[], normalised', at(1, 'path'), 'notes/adr-1.md');
  eq('...with the role the owner picked', at(1, 'role'), 'decisions');
  eq('an absolute path loses its leading slash — the store resolves INSIDE the root, so an '
    + 'absolute path is the one shape that is certainly wrong', at(2, 'path'), 'abs/x.md');
  eq('...and with no role chosen it takes the basename heuristic', at(2, 'role'), 'other');
  // A typed path that duplicates a ticked candidate is dropped rather than
  // sent twice: the server would mirror it once and report it once, and the
  // count line would then disagree with the outcome.
  m.extras.push({ path: 'docs/a.md', role: 'guide' });
  eq('a typed path that duplicates a ticked candidate is sent ONCE',
    FI.pickedFiles(m).filter((x) => x.path === 'docs/a.md').length, 1);
  eq('normaliseRelPath tidies without validating — the store\'s sourceDigest is the authority',
    FI.normaliseRelPath('  ./a/../b.md  '), 'a/../b.md');

  // ── THE OUTCOME WORDS COME FROM THE SERVER'S ANSWER ───────────────────
  eq('four seeded skeletons', FI.chooserOutcomeWords({ seeded: ['a', 'b', 'c', 'd'] }),
    ' · 4 skeletons seeded');
  eq('...singular when one', FI.chooserOutcomeWords({ seeded: ['a'] }), ' · 1 skeleton seeded');
  eq('mirrored documents are added + refreshed',
    FI.chooserOutcomeWords({ refresh: { added: ['a'], refreshed: ['b'] } }),
    ' · 2 documents mirrored');
  eq('a refusal is counted, never hidden inside the success',
    FI.chooserOutcomeWords({ refresh: { added: ['a'], refused: [{ path: 'x' }] } }),
    ' · 1 document mirrored · 1 refused');
  eq('imported files are their own clause',
    FI.chooserOutcomeWords({ imported: ['a.md', 'b.md'] }), ' · 2 documents imported');
  eq('a skeleton an import replaced is NAMED, so the owner knows which of the two won',
    FI.chooserOutcomeWords({ imported: ['architecture.md'], replacedSkeletons: ['architecture.md'] }),
    ' · 1 document imported · 1 skeleton replaced by an imported file (architecture.md)');
  eq('a server that reports nothing about tier 0 produces NO clause at all, so a caller can '
    + 'append it unconditionally', FI.chooserOutcomeWords({ ok: true }), '');
  eq('...unless the CHOICE was to postpone, which is the one clause the request owns',
    FI.chooserOutcomeWords({ ok: true }, { ownership: 'later' }), ' · documents: decide later');
  eq('a request that asked for four and got three reports THREE',
    FI.chooserOutcomeWords({ seeded: ['a', 'b', 'c'] }, { ownership: 'curator', seed: true }),
    ' · 3 skeletons seeded');
}

// ═════════════════════════════════════════════════════════════════════════
section('§4 — A FILE FROM DISK: the wall before the read (D18)');
// ═════════════════════════════════════════════════════════════════════════
{
  // A fake File: `name` and `size` are all the shipped code reads
  // synchronously, and the reader seam supplies the bytes.
  const file = (name, text, size) => ({ name, size: size == null ? text.length : size, _text: text });
  const reader = async (f) => f._text;

  {
    const got = await FI.readPickedFile(file('Architecture.md', '# Arch\n\nbody'), reader);
    eq('the text arrives BYTE-IDENTICAL, which is the whole point of reading it here',
      got.text, '# Arch\n\nbody');
    eq('...and its sha256 matches the source exactly', sha(got.text), sha('# Arch\n\nbody'));
    eq('the slug comes from the basename', got.slug, 'architecture.md');
    eq('the title comes from the document\'s own heading', got.title, 'Arch');
    eq('the role comes from the basename heuristic', got.role, 'architecture');
    eq('and there is no error', got.error, null);
  }
  {
    // NON-ASCII SURVIVES. A document full of em-dashes and arrows is ordinary,
    // and a reader that mangled them would be corrupting a canonical document.
    const text = '# Décisions — ✓ → ✗\n\nnaïve façade “quotes”\n';
    const got = await FI.readPickedFile(file('décisions.md', text), reader);
    eq('non-ASCII text round-trips byte for byte', sha(got.text), sha(text));
    eq('...and a non-ASCII filename still yields a legal slug', got.slug, 'd-cisions.md');
  }
  {
    // ── THE WALL IS CHECKED BEFORE THE READ, NOT AFTER IT ───────────────
    // `file.size` is synchronous and the store refuses anything over the
    // per-document cap, so a 40 MB file is refused with both numbers and is
    // NEVER read. A reader that is called at all here is the defect.
    let read = 0;
    const counting = async (f) => { read++; return f._text; };
    const got = await FI.readPickedFile(file('giant.md', 'x', FI.MAX_FOUNDATION_BYTES + 1), counting);
    eq('a file over the per-document cap is NEVER READ', read, 0);
    // BOTH NUMBERS, AND IN BYTES: the KB figures alone are useless at the
    // boundary — "is 512 KB, over the 512 KB cap" states a refusal and then
    // contradicts it.
    ok('...and is refused with BOTH exact byte counts, not two identical KB figures',
      String(got.error).includes((FI.MAX_FOUNDATION_BYTES + 1).toLocaleString('en-US'))
      && String(got.error).includes(FI.MAX_FOUNDATION_BYTES.toLocaleString('en-US')), String(got.error));
    eq('...carrying no text at all', got.text, '');
    ok('CONTROL: a file one byte UNDER the cap is read',
      (await FI.readPickedFile(file('ok.md', 'y', FI.MAX_FOUNDATION_BYTES), counting)).error === null
      && read === 1);
  }
  {
    // `.hidden.md` rather than `.hidden`: the KIND check runs first now
    // (v3.61.0, contract §10) and a bare `.hidden` is refused for not being
    // markdown, which is a true refusal but not the one this assertion is
    // about. A dotfile's stem is still the thing under test — the store's
    // grammar needs a leading alphanumeric, so `.hidden.md` would become the
    // slug `hidden.md`, a name the owner never chose.
    const got = await FI.readPickedFile(file('.hidden.md', 'x'), reader);
    ok('a file whose name yields no legal slug is refused with a reason, not renamed for the '
      + 'owner', /no usable file name/.test(got.error), got.error);
  }

  // ── A PDF IS REFUSED, AND IS NEVER READ (v3.61.0, contract §10) ─────────
  //
  // The store mirrors `.md` and `.txt` only, and a foundation is text an agent
  // reads VERBATIM — so extracting a PDF would be a transformation, which is
  // the one thing this tier exists not to do. The refusal is checked BEFORE
  // the size (kind is the more specific fact: a 40 MB PDF is not "too large",
  // it is the wrong kind) and before any read, and it is checked at all rather
  // than left to the `accept` attribute because every file dialog on every
  // platform offers an "All files" escape from it.
  {
    let read = 0;
    const counting = async () => { read++; return 'x'; };
    const got = await FI.readPickedFile(file('notes.pdf', 'x', 4096), counting);
    eq('a PDF is never read', read, 0);
    eq('...and carries no text', got.text, '');
    // A COMPLETE SENTENCE, not a fragment: the hosts render `error` inside a
    // row as "<name> <error>." and `refusal` unfolded where the picker is, and
    // a file refused on kind never becomes a row at all.
    eq('...and the refusal is the maintainer\u2019s exact sentence, naming both '
      + 'ways forward rather than only the rule',
    got.refusal,
    'Foundations are kept word for word; a PDF needs converting. Add it to the wiki, '
      + 'or export it as Markdown first.');
    ok('...and a row fragment as well, for a host that lists it',
      /is a PDF/.test(got.error), got.error);
    // A 40 MB PDF is refused for its KIND, not its size — the specific fact.
    const huge = await FI.readPickedFile(file('big.pdf', 'x', FI.MAX_FOUNDATION_BYTES + 1), counting);
    ok('an oversized PDF is refused for being a PDF, not for being large',
      /a PDF needs converting/.test(huge.refusal || ''), huge.refusal);
    eq('...and is still never read', read, 0);
  }
  {
    let read = 0;
    const counting = async () => { read++; return 'x'; };
    const got = await FI.readPickedFile(file('notes.docx', 'x', 4096), counting);
    eq('any other non-text kind is refused too, unread', read, 0);
    ok('...with the file named in the sentence', /notes\.docx is neither/.test(got.refusal || ''),
      got.refusal);
    // A 4 KB FILENAME MUST NOT BECOME THE WHOLE PANEL.
    const long = await FI.readPickedFile(file('x'.repeat(4000) + '.docx', 'y', 10), counting);
    ok('...and a pathological filename is bounded rather than printed whole',
      String(long.refusal).length < 300, String(long.refusal).length);
  }
  {
    // CONTROL: the four kinds the store accepts are read.
    for (const name of ['a.md', 'a.txt', 'a.markdown', 'a.mdown']) {
      const got = await FI.readPickedFile(file(name, 'body'), reader);
      eq(name + ' is read, not refused on kind', got.refusal, null);
    }
    // AND `refusal` IS AN EXPLICIT null ON EVERY OTHER ARM, so a consumer
    // tests the FIELD rather than its absence.
    eq('a size refusal carries refusal: null, so the host lists it as a row',
      (await FI.readPickedFile(file('big.md', 'x', FI.MAX_FOUNDATION_BYTES + 1), reader)).refusal, null);
    eq('...and so does a read that succeeded',
      (await FI.readPickedFile(file('a.md', 'x'), reader)).refusal, null);
  }
  {
    const boom = async () => { throw new Error('the disk said no'); };
    const got = await FI.readPickedFile(file('a.md', 'x'), boom);
    eq('a reader that throws becomes a refusal on the row, never an unhandled rejection',
      got.error, 'the disk said no');
  }
  {
    // A SEED COLLISION IS REPORTABLE WITHOUT A ROUND TRIP, which is why the
    // four slugs are mirrored at all.
    const got = await FI.readPickedFile(file('architecture.md', '# A'), reader);
    ok('an import landing on a seeded slug is detectable in the browser',
      FI.SKELETON_SLUGS.includes(got.slug), got.slug);
  }
}

// ═════════════════════════════════════════════════════════════════════════
section('§5 — THE CHOOSER, RENDERED, IN BOTH HOSTS');
// ═════════════════════════════════════════════════════════════════════════
{
  const c = FI.freshChooser({ allowLater: true });
  const full = FI.renderFoundationsChooser({ id: 'x', choice: c });
  ok('THREE answers on the create form', full.includes('data-fnd-own="curator"')
    && full.includes('data-fnd-own="repo"') && full.includes('data-fnd-own="later"'));
  ok('the chosen one carries aria-pressed, so the selection is in the accessibility tree and '
    + 'not only in a colour', /data-fnd-own="later" aria-pressed="true"/.test(full));
  // ── EACH LINE NAMES WHAT YOU DO NEXT (v3.61.1) ────────────────────────
  //
  // THE DEFECT, in the maintainer's words on the shipped v3.61.0 arm: "I
  // don't see any scan feature anywhere." Both lines described the END STATE
  // of a decision ("Copied byte for byte. You edit them in the folder, never
  // here.") and neither said what the arm would ask of him — so the step that
  // makes a mirror, PICKING WHICH FILES, was invisible until the card was
  // pressed. The mirror line now says it, and the words "You pick which
  // files" are pinned by name here for that reason.
  //
  // Where a mirrored document is EDITED is mechanism and lives in the hosts'
  // ⓘ ("A mirrored document belongs to its repository, so it is changed
  // THERE and re-copied here").
  ok('each answer carries its CONSEQUENCE — the reading a person needs before pressing',
    /Four skeletons to fill/.test(full)
    && /Copied byte for byte from a folder/.test(full)
    && /Nothing is written now/.test(full), full.slice(0, 900));
  ok('...and the read-only copy line says WHO PICKS THE FILES, which is the step the '
    + 'maintainer could not find', /You pick which files\./.test(full), full.slice(0, 900));
  // ≤ 13 VISIBLE WORDS EACH (design-system §3). Counted from the RENDERED
  // text rather than from a literal typed in this file, so a rewrite that
  // pushes a line over the ceiling reddens on the line itself.
  //
  // COUNTED THE WAY THE APP COUNTS. The filter is
  // test-next-settings-sections.js's `visibleWords` verbatim — a token counts
  // only if it holds a letter or a digit — so an em dash between two clauses
  // is punctuation here exactly as it is there. Two counters with two answers
  // to "how long is this lede" would be the drift this borrows to avoid.
  for (const line of full.match(/<span class="fnd-init-opt-line">([^<]*)<\/span>/g) || []) {
    const txt = line.replace(/<[^>]*>/g, '');
    const words = txt.trim().split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));
    ok('option line is at most 13 visible words (' + words.length + '): ' + txt,
      words.length <= 13, String(words.length));
  }
  // ── THE OWNER IS NAMED FIRST, AND THE WORD IS FOLDER ──────────────────
  // P1-12: a person can start a project here with NO agent and no repository
  // and write the first document by hand, so no line may presume an agent; and
  // where both ways in are named the owner's comes first.
  // P1-9: `resolveRepoRoot` requires only an absolute, reachable DIRECTORY, so
  // a label saying "repository" turns away everybody whose documents live in
  // ~/Documents/lumina-docs. That a git checkout additionally records the
  // commit is mechanism, and it belongs in the host's ⓘ.
  ok('the curator arm names the owner before the agent',
    full.indexOf('by you') >= 0 && full.indexOf('by you') < full.indexOf('or an agent'),
    full.slice(0, 900));
  // ── THE WORD IS FOLDER ON THE LOCAL ARM, AND ONLY THERE (v3.65.0) ─────
  // The rule this assertion carries is P1-9's and is unchanged: a label
  // saying "repository" on the LOCAL arm turns away everybody whose documents
  // live in ~/Documents/lumina-docs, because `resolveRepoRoot` requires only
  // an absolute, reachable DIRECTORY. A GitHub mirror is a different source
  // and the word is not a euphemism there — it IS a repository, named by
  // owner and repo — so the ban narrows from "anywhere" to "the local arm",
  // which is where it always meant something.
  const localArm = FI.renderFoundationsChooser({ id: 'x',
    choice: { ...FI.freshChooser({ allowLater: true }), ownership: 'repo' } });
  ok('...and the LOCAL read-only copy arm says "folder", never "repository"',
    !/repositor/i.test(localArm.slice(localArm.indexOf('fnd-init-arm'))),
    localArm.slice(localArm.indexOf('fnd-init-arm'), localArm.indexOf('fnd-init-arm') + 800));
  ok('...and the read-only copy arm says "folder" (A26: "this computer")', /Mirror a folder on this computer/.test(full));
  // ── AND THE THIRD CARD IS THE ONE THAT MAY SAY IT ────────────────────
  ok('the GitHub card is offered beside the other two',
    /data-fnd-own="remote"/.test(full) && /Mirror a GitHub repository/.test(full),
    full.slice(0, 1400));
  ok('no ⓘ of its own: both hosts already carry one on the block that contains it, and a '
    + 'third mark beside them would be a third voice', !/tx-vh-info/.test(full));
  ok('and NO native <select> anywhere — v3.18.0 purged those from /next because the popup a '
    + '<select> paints is an OS surface outside the design system', !/<select/.test(full));

  const two = FI.renderFoundationsChooser({ id: 'x', choice: FI.freshChooser({}) });
  ok('TWO answers in the Agent-memory block — "decide later" is meaningless on the surface '
    + 'somebody opened in order to decide', !two.includes('data-fnd-own="later"'));

  const armOnly = FI.renderFoundationsChooser({
    id: 'x', choice: { ...FI.freshChooser({}), ownership: 'repo' }, optionsHidden: true });
  ok('a project whose ownership is ALREADY set gets the arm and no choice: the store refuses '
    + 'a change, so painting the question would offer a decision that cannot be made',
  !armOnly.includes('data-fnd-own=') && armOnly.includes('id="x-root"'), armOnly.slice(0, 300));

  // THE SCAN'S CANDIDATE ROWS.
  const scanned = FI.renderFoundationsChooser({ id: 'x', choice: {
    ...FI.freshChooser({}), ownership: 'repo', repoRoot: '/r',
    candidates: [
      { path: 'docs/a.md', bytes: 4096, suggestedRole: 'architecture', firstHeading: 'How it fits' },
      { path: 'docs/big.md', bytes: 900000, suggestedRole: 'other', tooLarge: true },
    ],
    picks: { 'docs/a.md': true },
  } });
  ok('a row shows the path in the CODE face through a named class, never the `mono` utility — '
    + 'a path is DATA with a role, and test-next-views-kit ratchets that utility',
  /class="fnd-init-cand-path"/.test(scanned) && !/class="mono/.test(scanned));
  ok('...the document\'s own first heading beside it (D21)', scanned.includes('How it fits'));
  ok('...its size', scanned.includes('4 KB'));
  ok('...and its role as a control that opens the seven options',
    /data-fnd-role-open="docs\/a\.md"/.test(scanned));
  ok('a refused row is DISABLED with the reason on its own row rather than counted into a '
    + 'summary — the reason this one file cannot be copied is a fact about this one file',
  /data-fnd-cand="docs\/big\.md"[^>]* disabled/.test(scanned) && /per-document cap/.test(scanned));
  ok('the refused row is NEVER ticked', !/data-fnd-cand="docs\/big\.md"[^>]* checked/.test(scanned));
  // ── THE RUNNING TOTAL (v3.61.1) ───────────────────────────────────────
  // Ticks AND bytes, against the project budget. The tick count alone cannot
  // tell somebody they are about to mirror nine times what an agent will
  // receive, which is what happened on the maintainer's own repository: 25
  // documents, 1,875 KB, every one of them ticked by default.
  // v3.72.1 (truth audit tray-copy F2 / context F9): what it WEIGHS, neutrally
  // — no "of a 200 KB budget", the figure v3.70.0 withdrew on Context's add panel.
  ok('the count line says how many of what, AND what it weighs — with no retired 200 KB budget',
    /1 of 1 ticked · 4 KB</.test(scanned) && !/200 KB/.test(scanned), scanned.slice(-800));
  ok('...and the over-budget warning is EMITTED and `hidden` under the budget, so the tick '
    + 'that crosses the line can reveal it without a re-render',
  /class="fnd-init-note fnd-init-note-loud fnd-init-budget" id="x-budget" hidden/.test(scanned),
  scanned.slice(-800));
  ok('D21\'s typed path is offered whenever a root is named, not only after a scan found '
    + 'nothing', scanned.includes('id="x-extra"') && /Add a file the scan missed/.test(scanned));
  ok('...with the seven roles as option buttons', /data-fnd-extra-role="decisions"/.test(scanned));
  ok('the Add control is DISABLED with an empty field',
    /id="x-extra-add"[^>]* disabled/.test(scanned), scanned.slice(-900));

  // A SCAN REFUSAL IS PAINTED IN FLOW, NEVER FOLDED (v3.16.1).
  const failedScan = FI.renderFoundationsChooser({ id: 'x', choice: {
    ...FI.freshChooser({}), ownership: 'repo', repoRoot: '/r', scanError: 'that folder is not here' } });
  ok('a scan refusal is painted under the field the person typed into',
    /Nothing was read: that folder is not here/.test(failedScan));
  ok('...outside any <details>', !failedScan.includes('<details'));

  // THE FILE PICKER WEARS THE KIT'S BUTTON.
  const cur = FI.renderFoundationsChooser({ id: 'x', choice: FI.freshChooser({}) });
  // ── A REAL BUTTON, AND AN INPUT THAT IS `hidden` (v3.61.0, P1-7) ──────
  //
  // The first cut wrapped a `.visually-hidden` input in a <label> wearing the
  // button classes. A visually-hidden input is STILL FOCUSABLE: a keyboard
  // user's focus lands on something invisible while the thing that looks like
  // a button cannot be focused at all and can never paint `--ring-focus` — the
  // token that exists precisely because the one state that must be findable
  // was the hardest thing on the page to find. `hidden` takes the input out of
  // the tab order entirely and a `<button>` clicks it, which is the pattern
  // views/ingest.js's drop zone has shipped for releases.
  ok('the control is a real <button> wearing the kit\'s classes',
    /<button type="button" class="btn btn-secondary btn-xs fnd-init-file" id="x-files-btn">/.test(cur),
    cur.slice(0, 1800));
  ok('...and the input is `hidden`, so it is out of the tab order rather than '
    + 'merely invisible and still focusable',
  /<input type="file" id="x-files"[^>]* hidden/.test(cur), cur.slice(0, 1800));
  ok('...and NOT visually-hidden inside a label, which is the shape that put '
    + 'focus on something nobody can see',
  !/class="visually-hidden" id="x-files"/.test(cur)
    && !/<label class="btn[^"]*fnd-init-file"/.test(cur), cur.slice(0, 1800));
  ok('...accepting markdown and text only', /accept="\.md,\.txt,text\/markdown,text\/plain"/.test(cur));
  ok('...MULTIPLE on the create form, where each file becomes one document',
    /id="x-files"[^>]*multiple/.test(cur));

  // ── THE HINT'S "UNTIL…" CLAUSE IS HOST-DEPENDENT (v3.62.0) ─────────────
  //
  // On the create form the project genuinely does not exist yet, so "nothing
  // is uploaded until you create the project" is true as written — that is
  // `cur` above, built with no `existingProject`, the module's own default.
  // In Agent memory the project this chooser is attached to already exists;
  // what has not happened yet is the DOCUMENTS, so the same clause there
  // would be false. `existingProject` is the one flag the chooser's cfg
  // object carries for the difference, threaded through to `curatorArm`
  // rather than the two hosts each composing their own hint text.
  ok('CREATE FORM (no existingProject): the hint says "create the project"',
    /nothing is uploaded until you create the project\./.test(cur), cur.slice(0, 2000));
  ok('...and NOT the Agent-memory wording',
    !/until you set up documents/.test(cur));
  const curExisting = FI.renderFoundationsChooser({
    id: 'x', choice: FI.freshChooser({}), existingProject: true,
  });
  ok('AGENT MEMORY (existingProject: true): the hint says "set up documents"',
    /nothing is uploaded until you set up documents\./.test(curExisting),
    curExisting.slice(0, 2000));
  ok('...and NOT the create-form wording, which would be false there — the '
    + 'project already exists',
  !/until you create the project/.test(curExisting));
  // CONTROL: every other byte of the chooser is untouched by the flag — the
  // two only differ in the clause after "until you". Normalised with a plain
  // regex rather than a sentinel byte, so nothing unusual lands in this file's
  // own bytes (test-source-scan-helpers.js §9 checks for exactly that).
  ok('CONTROL: the flag touches ONLY the hint clause, nothing else in the chooser',
    cur.replace(/until you create the project\./, 'until you CLAUSE.')
      === curExisting.replace(/until you set up documents\./, 'until you CLAUSE.'),
    'cur: ' + cur.length + ' bytes, curExisting: ' + curExisting.length + ' bytes');

  // HOSTILE TEXT, through the real renderer.
  const XSS = '<img src=x onerror=alert(1)>';
  const hostile = FI.renderFoundationsChooser({ id: 'x', choice: {
    ...FI.freshChooser({}), ownership: 'repo', repoRoot: XSS,
    candidates: [{ path: XSS, bytes: 1, suggestedRole: 'other', firstHeading: XSS }],
    picks: {}, scanError: XSS, extras: [{ path: XSS, role: 'other' }] } });
  ok('every string that arrives from a filesystem or a server is escaped',
    !hostile.includes('<img src=x'), hostile.slice(0, 400));
  ok('...including inside an attribute, where a quote would break out',
    !/value="[^"]*"[^>]*onerror/.test(hostile));

  // THE REFUSED LIST (D21), shared by both hosts.
  const refused = FI.renderRefusedList([
    { path: 'notes/x.md', reason: 'is outside the repository root' },
    { path: 'y.txt', reason: 'is not a markdown file' },
  ]);
  ok('a refusal list names each path AND the store\'s own reason',
    /notes\/x\.md — is outside the repository root/.test(refused)
    && /y\.txt — is not a markdown file/.test(refused), refused);
  ok('...as a loud note in flow, never inside a fold',
    /fnd-init-note-loud/.test(refused) && !refused.includes('<details'));
  eq('nothing refused renders nothing at all', FI.renderRefusedList([]), '');
  eq('...and a missing field is not a crash', FI.renderRefusedList(null), '');
  ok('a long list is capped with a count rather than printing forty lines',
    /… and 2 more/.test(FI.renderRefusedList(
      Array.from({ length: 8 }, (_, i) => ({ path: 'p' + i, reason: 'no' })))));
}

// ═════════════════════════════════════════════════════════════════════════
section('§6 — THE CHOOSER, WIRED (a DOM model, the shipped listeners)');
// ═════════════════════════════════════════════════════════════════════════
//
// No DOM engine here (this repo ships zero devDeps), so this is a MODEL: nodes
// with the handful of properties the shipped binder reads, and real listener
// dispatch. It is still a model, and the note at the top of this file says what
// that leaves to the Browser-pane pass.
function node(attrs) {
  const n = {
    dataset: {}, files: null, value: '', checked: false, disabled: false,
    _listeners: {},
    addEventListener(t, fn) { (this._listeners[t] = this._listeners[t] || []).push(fn); },
    fire(t, ev) { (this._listeners[t] || []).forEach((f) => f(ev || {})); },
    getAttribute(k) {
      if (this._attrs && Object.hasOwn(this._attrs, k)) return this._attrs[k];
      return this.dataset[k.replace(/^data-/, '').replace(/-([a-z])/g, (m, c) => c.toUpperCase())];
    },
    // `aria-expanded` is written by the binder as an ATTRIBUTE, on the one
    // control whose state a screen reader reads out of the accessibility tree
    // rather than out of a class. Without this the shipped call is skipped by
    // its own `typeof` guard and the assertion for it measures nothing.
    setAttribute(k, v) { (this._attrs = this._attrs || {})[k] = String(v); },
    ...attrs,
  };
  return n;
}
function docModel(byId, bySel) {
  return {
    getElementById: (id) => byId[id] || null,
    querySelector: (s) => (bySel[s] ? bySel[s][0] : null),
    querySelectorAll: (s) => bySel[s] || [],
  };
}
{
  const choice = FI.freshChooser({ allowLater: true });
  let renders = 0;
  const curBtn = node({ dataset: { fndOwn: 'curator' } });
  const repoBtn = node({ dataset: { fndOwn: 'repo' } });
  const root = node({ value: '/r' });
  const scan = node({});
  const extra = node({ value: '' });
  const extraAdd = node({});
  const extraRole = node({ dataset: { fndExtraRole: 'decisions' } });
  const seed = node({ checked: true });
  const cand = node({ dataset: { fndCand: 'docs/a.md' }, checked: true });
  const roleOpen = node({ dataset: { fndRoleOpen: 'docs/a.md' }, textContent: 'architecture' });
  const roleBtn = node({ dataset: { fndRole: 'guide', fndRoleScope: 'docs/a.md' } });
  // ── THE ROW, THE COUNT AND THE WARNING (v3.61.1) ──────────────────────
  //
  // A tick no longer repaints anything: the binder writes the state and
  // PATCHES the nodes that read it, which is what keeps a reader of a 44-row
  // list where they were. So the model has to carry those nodes, and the
  // assertions below read them rather than counting renders.
  //
  // `roleSlot` is the per-row element the seven options are written INTO
  // (`innerHTML`), which is how one row's control opens without the list
  // being rebuilt around it.
  const roleSlot = node({ dataset: { fndRoleslot: 'docs/a.md' }, innerHTML: '' });
  const candRow = node({
    dataset: { fndCandRow: 'docs/a.md' },
    querySelector: (sel) => ({
      '[data-fnd-roleslot]': roleSlot,
      '[data-fnd-role-open]': roleOpen,
      '[data-fnd-cand]': cand,
    }[sel] || null),
  });
  const countNode = node({ textContent: '' });
  const budgetSpan = node({ textContent: '' });
  const budgetNode = node({ hidden: true, querySelector: () => budgetSpan });
  const shell = node({
    querySelector: (sel) => ({
      '[data-fnd-cand-row="docs/a.md"]': candRow,
      '.fnd-init-count': countNode,
    }[sel] || null),
    querySelectorAll: (s) => ({
      '[data-fnd-own]': [curBtn, repoBtn],
      '[data-fnd-extra-role]': [extraRole],
      '[data-fnd-extra-drop]': [],
      '[data-fnd-import-drop]': [],
    }[s] || []),
  });
  const doc = {
    ...docModel({
      'x-root': root, 'x-scan': scan, 'x-extra': extra, 'x-extra-add': extraAdd,
      'x-seed': seed, 'x-files': null, 'x-count': countNode, 'x-budget': budgetNode,
      'x-why': node({ hidden: false, querySelector: () => node({ textContent: '' }) }),
      'x-extra-as': node({ hidden: true }),
    }, { '[data-fnd-init="x"]': [shell] }),
  };
  let scanned = null;
  const selectReasons = [];
  FI.bindFoundationsChooser({
    doc, id: 'x', choice,
    onChange: () => { renders++; },
    // The host's own patch hook: what it is handed is the sentence under its
    // commit control, and '' means "the control is live".
    onSelect: (reason) => { selectReasons.push(reason); },
    fetchImpl: async (url) => {
      scanned = url;
      return { ok: true, json: async () => ({ ok: true, root: '/r', truncated: false,
        candidates: [
          { path: 'docs/a.md', bytes: 10, suggestedRole: 'architecture' },
          { path: 'docs/big.md', bytes: 900000, suggestedRole: 'other', tooLarge: true },
        ] }) };
    },
  });

  repoBtn.fire('click');
  eq('pressing an answer records it', choice.ownership, 'repo');
  eq('...and repaints, because it changes which controls are on screen', renders, 1);

  // THE PATH FIELD WRITES STRAIGHT INTO STATE WITH NO REPAINT — a render
  // rebuilds the input and takes the caret with it. The only thing on screen it
  // changes is the scan button's disabled state, set on the LIVE node.
  renders = 0;
  root.value = '/Users/x/p';
  scan.disabled = true;
  root.fire('input');
  eq('typing a path repaints NOT AT ALL', renders, 0);
  eq('...but is recorded', choice.repoRoot, '/Users/x/p');
  eq('...and arms the scan on the live node', scan.disabled, false);

  scan.fire('click');
  await new Promise((r) => setTimeout(r, 0));
  eq('the scan asks the repo-scan route, with the root ESCAPED',
    scanned, '/api/memory/repo-scan?root=%2FUsers%2Fx%2Fp');
  eq('what it found is recorded', choice.candidates.length, 2);
  // NOTHING IS TICKED (v3.65.3). v3.61.0 ticked everything, v3.61.1 the four
  // canonical roles; the maintainer: "default should be unticked, then you
  // select what you need." A first set-up is no exception — `docs/a.md` is an
  // `architecture` candidate, exactly the kind the old rule pre-ticked.
  eq('a first-set-up scan ticks NOTHING, not even a canonical-role candidate',
    JSON.stringify(choice.picks), '{}');
  ok('...and the one over the cap is not ticked either', !('docs/big.md' in choice.picks),
    JSON.stringify(choice.picks));
  // Tick it by hand so the patch assertions below run against a real tick.
  choice.picks['docs/a.md'] = true;
  eq('the scan cleared any earlier error', choice.scanError, null);

  // A LATE SCAN REPLY FOR A ROOT THE PERSON HAS SINCE CORRECTED IS DROPPED.
  {
    const c2 = FI.freshChooser({});
    c2.ownership = 'repo';
    c2.repoRoot = '/first';
    const s2 = node({});
    const r2 = node({ value: '/first' });
    let release;
    const gate = new Promise((res) => { release = res; });
    const d2 = docModel({ 'x-root': r2, 'x-scan': s2 }, { '[data-fnd-init="x"]': [node({
      querySelectorAll: () => [] })] });
    FI.bindFoundationsChooser({ doc: d2, id: 'x', choice: c2, onChange: () => {},
      fetchImpl: async () => { await gate; return { ok: true, json: async () => ({
        ok: true, candidates: [{ path: 'late.md', bytes: 1, suggestedRole: 'other' }] }) }; } });
    s2.fire('click');
    c2.repoRoot = '/second';            // the person corrected the path meanwhile
    release();
    await new Promise((r) => setTimeout(r, 0));
    eq('a scan answer for a root that is no longer typed is DROPPED — a corrected path must '
      + 'not have the first answer land on top of the second', c2.candidates, null);
  }

  // ══════════════════════════════════════════════════════════════════════
  // A TICK PATCHES; IT DOES NOT RENDER (v3.61.1)
  // ══════════════════════════════════════════════════════════════════════
  //
  // ── THE DEFECT, AND WHAT IT COST ──────────────────────────────────────
  // The maintainer, mirroring a real repository: "when I select or deselect a
  // document I'm always thrown at the top — confusing with 50 documents."
  // Measured in a real browser on a 44-candidate folder BEFORE the fix: the
  // list's own scrollTop went 1105 -> 0, the scroll container came back a
  // DIFFERENT NODE, and the focused checkbox lost focus. Every tick called
  // the host's `onChange`, which in Agent memory is `render(token)` — a full
  // view render for one boolean in a map.
  //
  // The listeners are DELEGATED on the chooser's root now (the role options
  // are written into a row AFTER binding, so a per-node listener would never
  // see them), so these assertions fire on the SHELL carrying a target,
  // exactly as a browser would.
  renders = 0;
  shell.fire('click', { target: roleOpen });
  eq('pressing a role opens that row\'s options', choice.roleOpenFor, 'docs/a.md');
  eq('...and NO repaint: the seven options are written into that row\'s own slot', renders, 0);
  ok('...the slot really holds them', /data-fnd-role="guide"/.test(roleSlot.innerHTML),
    roleSlot.innerHTML.slice(0, 120));
  eq('...with the row\'s control reporting itself expanded IN THE ACCESSIBILITY TREE',
    roleOpen.getAttribute('aria-expanded'), 'true');
  shell.fire('click', { target: roleBtn });
  eq('picking one records it', choice.roles['docs/a.md'], 'guide');
  eq('...closes the row', choice.roleOpenFor, null);
  eq('...emptying the slot rather than rebuilding the list', roleSlot.innerHTML, '');
  eq('...and saying so in the accessibility tree', roleOpen.getAttribute('aria-expanded'), 'false');
  eq('...and TICKS the file, because picking a role is also a statement that it is wanted',
    choice.picks['docs/a.md'], true);
  eq('...with the row\'s own label rewritten in place', roleOpen.textContent, 'guide');
  eq('...and STILL no repaint', renders, 0);

  cand.checked = false;
  shell.fire('change', { target: cand });
  ok('unticking removes the pick outright rather than storing a false',
    !('docs/a.md' in choice.picks), JSON.stringify(choice.picks));
  eq('A TICK REPAINTS NOTHING — the whole point of the change', renders, 0);
  ok('...and the count line is rewritten in place instead',
    countNode.textContent === '0 of 1 ticked · 0 bytes',
    countNode.textContent);
  // THE HOST'S COMMIT IS THE ONE THING THE CHOOSER CANNOT PATCH ITSELF: it
  // emits no primary (the other host has its own), so the reason travels back
  // through `onSelect` and the host writes its own two nodes.
  ok('the host is handed the reason its commit is off, on the same tick',
    selectReasons[selectReasons.length - 1] === 'Tick at least one document.',
    JSON.stringify(selectReasons));
  cand.checked = true;
  shell.fire('change', { target: cand });
  eq('...and handed the empty string when the reason goes away',
    selectReasons[selectReasons.length - 1], '');
  ok('...and the count line moved again, in place',
    /1 of 1 ticked/.test(countNode.textContent), countNode.textContent);
  // THE OVER-BUDGET WARNING is revealed by the same patch, never by a render.
  {
    const fat = FI.freshChooser({});
    fat.ownership = 'repo';
    fat.candidates = [{ path: 'docs/a.md', bytes: 300 * 1024, suggestedRole: 'architecture' }];
    fat.picks = { 'docs/a.md': true };
    // v3.65.3: "the rest is dropped" was FALSE — the store omits a document
    // from the session-start reading and keeps it in the index, fetched by
    // name. The sentence names the two budgets and what really happens.
    // v3.72.1: WITHDRAWN. The chooser raised "Over the 200 KB project budget"
    // with a literal 120 KB while Context's add panel (the same act) raised
    // nothing; the owner's reading budget is what bounds session-start text.
    eq('a 300 KB set raises NO "over budget" alarm — the retired 200 KB figure, as on Context\'s add panel',
      FI.budgetWarning(fat), '');
    eq('...the same answer foundations-add.js gives for the same act', FI.budgetWarning(fat), FA.budgetWarning());
    fat.picks = {};
    eq('...and says nothing at all under the budget', FI.budgetWarning(fat), '');
  }

  // D21's TYPED PATH.
  renders = 0;
  extra.value = ' notes/adr-1.md ';
  extraAdd.disabled = true;
  extra.fire('input');
  eq('typing a path repaints NOT AT ALL here either', renders, 0);
  eq('...and arms Add on the live node', extraAdd.disabled, false);
  extraRole.fire('click');
  eq('the role for it is recorded', choice.extraRole, 'decisions');
  extraAdd.fire('click');
  eq('Add appends it, normalised', choice.extras[0].path, 'notes/adr-1.md');
  eq('...with the chosen role', choice.extras[0].role, 'decisions');
  eq('...and clears the field so the next one can be typed', choice.extraPath, '');
  eq('...while KEEPING the role, so three ADRs do not need it picked three times',
    choice.extraRole, 'decisions');
  ok('the typed path reaches the request body',
    ((FI.chooserBody(choice) || {}).files || [])
      .some((x) => x.path === 'notes/adr-1.md' && x.role === 'decisions'),
    JSON.stringify(FI.chooserBody(choice)));

  seed.checked = false;
  seed.fire('change');
  eq('unticking the seeding is recorded', choice.seed, false);

  // SWITCHING ARMS KEEPS THE OTHER ARM'S WORK. Somebody who scans, reads the
  // list and presses the other answer to compare has not asked to throw the
  // scan away — and `chooserBody` reads only the chosen arm's fields, so
  // nothing leaks onto the wire from the arm that is not showing.
  curBtn.fire('click');
  eq('switching to the curator arm keeps the scan', choice.candidates.length, 2);
  ok('...and the body carries no root or files at all',
    !('repoRoot' in FI.chooserBody(choice)) && !('files' in FI.chooserBody(choice)),
    JSON.stringify(FI.chooserBody(choice)));
}
{
  // THE FILE INPUT: several files, each read, and a refused one still LISTED
  // with its reason — a file that silently did not arrive is the worst outcome
  // for somebody who picked six and got five.
  const choice = FI.freshChooser({ allowLater: true });
  const files = node({ files: [
    { name: 'a.md', size: 5, _t: '# A\n' },
    { name: 'giant.md', size: FI.MAX_FOUNDATION_BYTES + 1, _t: '' },
  ] });
  const doc = docModel({ 'x-files': files }, { '[data-fnd-init="x"]': [node({ querySelectorAll: () => [] })] });
  let renders = 0;
  FI.bindFoundationsChooser({ doc, id: 'x', choice, onChange: () => { renders++; },
    readerImpl: async (f) => f._t });
  files.fire('change');
  await new Promise((r) => setTimeout(r, 0));
  eq('both files are listed', choice.imports.length, 2);
  eq('the readable one carries its text', choice.imports[0].text, '# A\n');
  ok('the refused one is listed WITH its reason rather than dropped',
    choice.imports[1].error && /per-document cap/.test(choice.imports[1].error),
    String(choice.imports[1].error));
  eq('...and one repaint covers the batch', renders, 1);
}

// ═════════════════════════════════════════════════════════════════════════
section('§11 — THE FILE BUTTON REALLY OPENS THE HIDDEN INPUT (P1-7)');
// ═════════════════════════════════════════════════════════════════════════
//
// A `hidden` input is out of the tab order AND unclickable by the user, so the
// whole arrangement rests on ONE line: the button's handler calling `.click()`
// on it. Asserting the markup proves the input is hidden; only DRIVING the
// handler proves it can still be reached — and a lost click there is a picker
// that is simply gone, with every markup assertion above it green.
//
// A DOM MODEL, not jsdom (this repo ships zero devDeps): `bindFoundationsChooser`
// takes its `doc` as an argument precisely so it can be driven against one.
{
  const clicks = [];
  const mk = (id, extra) => ({
    id, _l: {}, dataset: {}, files: null, disabled: false, value: '',
    addEventListener(t, fn) { (this._l[t] = this._l[t] || []).push(fn); },
    fire(t, ev) { (this._l[t] || []).forEach((fn) => fn(ev || {})); },
    click() { clicks.push(id); this.fire('click', {}); },
    getAttribute() { return null; },
    ...extra,
  });
  const byId = {};
  const doc = {
    getElementById: (i) => byId[i] || null,
    querySelector: () => null,
    querySelectorAll: () => [],
  };
  byId['fnd-init-files'] = mk('fnd-init-files');
  byId['fnd-init-files-btn'] = mk('fnd-init-files-btn');
  const choice = FI.freshChooser({});
  FI.bindFoundationsChooser({ doc, id: 'fnd-init', choice, onChange: () => {} });
  ok('SETUP: the button\u2019s click handler was bound at all',
    (byId['fnd-init-files-btn']._l.click || []).length === 1,
    JSON.stringify(Object.keys(byId['fnd-init-files-btn']._l)));
  byId['fnd-init-files-btn'].fire('click');
  ok('pressing the button clicks the hidden input — the one line the whole '
    + '`hidden`-plus-<button> arrangement rests on',
  clicks.includes('fnd-init-files'), JSON.stringify(clicks));
  // AND IT IS DEFENSIVE about a host that has no `.click`: the same binder
  // runs against a DOM model in a suite and a real document in a browser.
  const clicks2 = [];
  const byId2 = { 'fnd-init-files': { addEventListener() {} },
    'fnd-init-files-btn': mk('fnd-init-files-btn') };
  FI.bindFoundationsChooser({ doc: { getElementById: (i) => byId2[i] || null,
    querySelector: () => null, querySelectorAll: () => [] },
  id: 'fnd-init', choice, onChange: () => {} });
  let threw = null;
  try { byId2['fnd-init-files-btn'].fire('click'); } catch (err) { threw = err; }
  ok('...and an input with no `.click` is a no-op rather than a throw',
    !threw, threw ? threw.message : 'ok');
}

// ═════════════════════════════════════════════════════════════════════════
section('§12 — v3.61.1: THE RHYTHM, THE PICKER, THE DEFAULT TICKS, THE AGE');
// ═════════════════════════════════════════════════════════════════════════
//
// Everything in this section answers one of the maintainer's five reports on
// the shipped v3.61.0 block. They are pinned here, in the module's own suite,
// because every one of them is a property of the SHARED chooser and therefore
// of both hosts.
{
  // ── (1) THE ARM IS A GROUP, WITH ITS OWN INSTRUCTION ─────────────────
  // "very cramped together", with a screenshot of six items in one flat list
  // at one indent. The px rhythm is CSS and is measured in the browser pass;
  // what this suite can hold is the STRUCTURE the rhythm is applied to: the
  // arm's controls are inside `.fnd-init-arm`, and the arm opens with an
  // instruction rather than with a control.
  const cur = FI.renderFoundationsChooser({ id: 'x', choice: FI.freshChooser({}) });
  const armOf = (html) => {
    const i = html.indexOf('<div class="fnd-init-arm">');
    return i < 0 ? '' : html.slice(i);
  };
  ok('the CURATOR arm holds its seed tick and its file row',
    /class="fnd-init-arm"/.test(cur) && /fnd-init-seed/.test(armOf(cur))
      && /fnd-init-file/.test(armOf(cur)), cur.slice(0, 200));
  ok('...and the option cards are OUTSIDE it, so the arm can be indented under the '
    + 'one that opened it', cur.indexOf('data-fnd-own=') < cur.indexOf('fnd-init-arm'));

  const repo = FI.renderFoundationsChooser({
    id: 'x', choice: { ...FI.freshChooser({}), ownership: 'repo' } });
  ok('the MIRROR arm opens with an instruction naming the two steps in order',
    /<p class="fnd-init-armhd">Point at the folder, then tick the documents to copy\.<\/p>/
      .test(repo), armOf(repo).slice(0, 200));
  {
    const txt = /<p class="fnd-init-armhd">([^<]*)</.exec(repo)[1];
    const words = txt.trim().split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));
    ok('...at most 13 visible words (' + words.length + ')', words.length <= 13, txt);
  }

  // ── (2) THE FILE HINT IS A ONE-LINE NOTE, AND THE MECHANICS MOVED ────
  ok('the curator arm’s hint is a .tx-note, not a paragraph beside the button',
    /class="tx-note fnd-init-why"><span>Optional/.test(cur), cur.slice(-600));
  {
    const txt = /class="tx-note fnd-init-why"><span>([^<]*)</.exec(cur)[1];
    const words = txt.trim().split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));
    ok('...of at most 13 visible words (' + words.length + '): ' + txt, words.length <= 13);
  }
  ok('...and the 22-word version is gone — "read on this computer" and "each file becomes '
    + 'one document" are mechanism and live in the hosts’ ⓘ',
  !/read on this computer/.test(cur) && !/Each file becomes one document/.test(cur),
  cur.slice(-600));

  // ── (3) THE NATIVE FOLDER PICKER ─────────────────────────────────────
  ok('the read-only copy arm offers a folder picker beside the typed field',
    /class="btn btn-secondary btn-xs fnd-init-pick" id="x-pick"/.test(repo), armOf(repo).slice(0, 700));
  ok('...and the typed field stays, as the fallback that always works',
    /id="x-root"/.test(repo));
  const noDialog = FI.renderFoundationsChooser({
    id: 'x', choice: { ...FI.freshChooser({}), ownership: 'repo',
      pickUnavailable: 'This build cannot open a folder picker (no desktop bridge).' } });
  ok('WITHHELD WITH ITS REASON where there is no picker — never silently absent (v3.16.1)',
    !/fnd-init-pick/.test(noDialog)
      && /This build cannot open a folder picker/.test(noDialog), noDialog.slice(0, 900));
  const picking = FI.renderFoundationsChooser({
    id: 'x', choice: { ...FI.freshChooser({}), ownership: 'repo', picking: true } });
  ok('...and while the dialog is open the control says so and is disabled',
    /id="x-pick" disabled>Choosing…</.test(picking), picking.slice(0, 900));

  // THE CLIENT half, against a fake fetch. Four answers, keyed on `reason`.
  {
    const call = async (status, body) => FI.pickFolder(async () => ({
      ok: status < 400, status, json: async () => body }));
    const a = await call(200, { ok: true, path: '  /Users/x/p  ' });
    ok('pickFolder: a path comes back trimmed', a.ok && a.path === '/Users/x/p', JSON.stringify(a));
    const b = await call(200, { ok: false, reason: 'cancelled' });
    eq('pickFolder: a cancel is a cancel', b.reason, 'cancelled');
    const c = await call(501, { ok: false, reason: 'no-dialog', message: 'no bridge', hint: 'type it' });
    ok('pickFolder: 501 is the one answer that withholds the button, and it carries the words',
      c.reason === 'no-dialog' && /no bridge type it/.test(c.message), JSON.stringify(c));
    const d = await call(500, { ok: false, reason: 'failed', message: 'boom' });
    eq('pickFolder: anything else is a FAILED ATTEMPT, which must not delete a control that '
      + 'works for other people', d.reason, 'failed');
    // A ROUTE THAT IS NOT THERE (an older server) is a failure, not a verdict
    // about this build — except for the 501 the route itself answers with.
    const e = await FI.pickFolder(async () => ({ ok: false, status: 404, json: async () => { throw new Error('html'); } }));
    eq('pickFolder: a 404 from an older server is `failed`, not `no-dialog`', e.reason, 'failed');
    const f = await FI.pickFolder(async () => { throw new Error('offline'); });
    eq('pickFolder: a throwing fetch never escapes', f.reason, 'failed');
  }

  // ── (4) THE DEFAULT TICKS: NONE (v3.65.3) ────────────────────────────
  //
  // v3.61.0 ticked all 25 candidates on the maintainer's repository (1,875 KB
  // against 200 KB); v3.61.1 ticked the four canonical roles; the remote arm
  // kept that rule and a real repository whose files all sit under
  // documentation/architecture/ arrived 22 of 32 ticked, 2,351 KB. Now every
  // scan starts with nothing ticked. `untickedPicks` is the one rule.
  eq('a fresh scan\u2019s picks are EMPTY', JSON.stringify(FI.untickedPicks()), '{}');
  ok('...a new object each time, so one chooser\u2019s ticks never leak into another\u2019s',
    FI.untickedPicks() !== FI.untickedPicks());
  ok('the role-based tick rule is gone from the module, not merely unused',
    FI.defaultPicks === undefined && FI.DEFAULT_TICK_ROLES === undefined
      && FI.ticksByDefault === undefined);

  // ── (5) THE RUNNING TOTAL AND THE BUDGET ─────────────────────────────
  {
    const c = { ...FI.freshChooser({}), ownership: 'repo',
      candidates: [{ path: 'a.md', bytes: 120 * 1024, suggestedRole: 'architecture' },
        { path: 'b.md', bytes: 90 * 1024, suggestedRole: 'decisions' },
        { path: 'big.md', bytes: 900000, suggestedRole: 'other', tooLarge: true }],
      picks: { 'a.md': true } };
    eq('the total counts the ticked candidates and nothing else',
      FI.tickedBytes(c), 120 * 1024);
    ok('the count line reads ticks and bytes in one line, neutrally',
      FI.countLineText(c) === '1 of 2 ticked · 120 KB', FI.countLineText(c));
    eq('...and under the budget there is no warning', FI.budgetWarning(c), '');
    c.picks['b.md'] = true;
    eq('a second tick crosses the budget', FI.tickedBytes(c), 210 * 1024);
    eq('...and past the old 200 KB figure there is still no warning (v3.72.1)', FI.budgetWarning(c), '');
    {
      const add = { ...c, addMode: true, projectBytes: 100 * 1024 };
      const h = FI.countLineHtml(add);
      ok('ADD mode states the project total as a reading — no bar, no danger, no 200 KB',
        /project total<\/span> 310 KB</.test(h) && !/cur-depth|danger|200 KB/.test(h), h);
    }
    // A TYPED EXTRA HAS NO SIZE, so it is disclosed rather than counted as 0 —
    // the figure would otherwise read as a measurement when it is a floor.
    c.extras = [{ path: 'notes/x.md', role: 'other' }];
    ok('a typed path is disclosed beside the figure, never counted as zero bytes',
      /1 added by path, size not known yet/.test(FI.countLineText(c)), FI.countLineText(c));
    eq('...and does not move the byte total', FI.tickedBytes(c), 210 * 1024);
  }

  // ── (6) THE REASON A CONTROL IS OFF ──────────────────────────────────
  eq('with no folder named, the scan’s reason is the sentence that arms it',
    FI.scanBlockedReason({ repoRoot: '' }), 'Type or choose the folder first.');
  eq('...and nothing once one is', FI.scanBlockedReason({ repoRoot: '/r' }), '');
  eq('...and nothing WHILE a scan is running, where the control says "Looking…" instead',
    FI.scanBlockedReason({ repoRoot: '', scanning: true }), '');
  ok('the note is EMITTED and `hidden`, so the field’s own input handler can reveal it '
    + 'without a render taking the caret',
  /<div class="tx-note fnd-init-why" id="x-why"><span>Type or choose the folder first\./
    .test(repo), armOf(repo).slice(0, 900));
  {
    const armed = FI.renderFoundationsChooser({
      id: 'x', choice: { ...FI.freshChooser({}), ownership: 'repo', repoRoot: '/r' } });
    ok('...and is present-but-hidden once the field is filled',
      /id="x-why" hidden><span><\/span>/.test(armed), armOf(armed).slice(0, 900));
  }
  // THE COMMIT'S OWN REASON, which is the host's control and the module's rule.
  {
    const c = { ...FI.freshChooser({}), ownership: 'repo', repoRoot: '/r' };
    eq('BEFORE a scan, pointing at a folder is a complete answer — documents can be added later',
      FI.commitBlockedReason(c), '');
    c.candidates = [{ path: 'a.md', bytes: 10, suggestedRole: 'architecture' }];
    eq('AFTER a scan with nothing ticked, the commit says why it is off',
      FI.commitBlockedReason(c), 'Tick at least one document.');
    c.picks = { 'a.md': true };
    eq('...and goes quiet when something is', FI.commitBlockedReason(c), '');
    c.picks = {};
    c.extras = [{ path: 'notes/x.md', role: 'other' }];
    eq('a typed path counts as a document, so the reason lifts', FI.commitBlockedReason(c), '');
    eq('the curator arm never carries this reason — it has nothing to tick',
      FI.commitBlockedReason({ ...FI.freshChooser({}), ownership: 'curator' }), '');
  }

  // ── (7) THE ROLE CHIPS BELONG TO THE TYPED-PATH FIELD ────────────────
  const scanned2 = FI.renderFoundationsChooser({ id: 'x', choice: {
    ...FI.freshChooser({}), ownership: 'repo', repoRoot: '/r',
    candidates: [{ path: 'docs/a.md', bytes: 10, suggestedRole: 'architecture' }],
    picks: { 'docs/a.md': true } } });
  ok('the seven chips sit INSIDE the typed-path group, behind the word "as"',
    /<div class="fnd-init-extra-as" id="x-extra-as" hidden><span class="fnd-init-as-word">as<\/span>/
      .test(scanned2), scanned2.slice(-900));
  ok('...hidden while the field is empty, because there is no file to give a role to',
    /id="x-extra-as" hidden/.test(scanned2));
  {
    const drafted = FI.renderFoundationsChooser({ id: 'x', choice: {
      ...FI.freshChooser({}), ownership: 'repo', repoRoot: '/r', extraPath: 'notes/x.md',
      candidates: [], picks: {} } });
    ok('...and shown once it has text', /id="x-extra-as"><span/.test(drafted), drafted.slice(-700));
  }
  ok('a CANDIDATE row keeps its own role control, which is a different question',
    /data-fnd-role-open="docs\/a\.md"/.test(scanned2));

  // ── (8) THE LIST IS THE ARM'S MAIN CONTENT, UNDER ONE INSTRUCTION ────
  // v3.65.2: the heading TELLS THE TRUTH. It said "Tick the documents an agent
  // must read first." — but a tick COPIES; "read first" is a separate flag set
  // per row in the documents table afterwards, and `pickedFiles` sends none.
  ok('the candidate list is introduced by what a tick MEANS — a copy',
    /<p class="fnd-init-listhd">Tick the files to copy into this project\.<\/p>/
      .test(scanned2), scanned2.slice(0, 1400));
  ok('...and nothing on the arm says a tick means "read first" any more',
    !/an agent must read first/.test(scanned2));
  ok('...above the list itself', scanned2.indexOf('fnd-init-listhd') < scanned2.indexOf('fnd-init-cands'));

  // ── (9) THE SOURCE FILE'S AGE, ON THE SHARED SCALE ───────────────────
  {
    const iso = new Date(Date.now() - 3 * 86400 * 1000).toISOString();
    const html = FI.candidateAgeHtml(iso);
    ok('an age carries the shared dot AND the word — colour is never the only signal',
      /class="fresh-dot fresh-week"/.test(html) && /3 days ago/.test(html), html);
    ok('...on the hook tickAges walks, so a picker left open does not drift',
      html.includes('data-mem-age-at="' + iso + '"'), html);
    ok('...inside a wrapper of this component’s own, because shared/freshness.css owns the '
      + '`fresh-` prefix outright', /class="fnd-init-cand-age"/.test(html), html);
    eq('no timestamp renders NOTHING rather than a dashed ring beside the word "unknown"',
      FI.candidateAgeHtml(null), '');
    eq('...and so does a string that is not a date', FI.candidateAgeHtml('not-a-date'), '');
    const row = FI.renderFoundationsChooser({ id: 'x', choice: {
      ...FI.freshChooser({}), ownership: 'repo', repoRoot: '/r',
      candidates: [{ path: 'docs/a.md', bytes: 10, suggestedRole: 'architecture', modifiedAt: iso }],
      picks: {} } });
    ok('a candidate row shows it', /fnd-init-cand-age/.test(row) && /3 days ago/.test(row),
      row.slice(0, 1600));
    // SORTED AS BEFORE. The maintainer asked to SEE the age, not to have the
    // rows rearranged by it — the store sorts by role rank then path and this
    // component must not re-sort.
    const two = FI.renderFoundationsChooser({ id: 'x', choice: {
      ...FI.freshChooser({}), ownership: 'repo', repoRoot: '/r',
      candidates: [
        { path: 'docs/architecture.md', bytes: 1, suggestedRole: 'architecture',
          modifiedAt: new Date(Date.now() - 400 * 86400 * 1000).toISOString() },
        { path: 'docs/decisions.md', bytes: 1, suggestedRole: 'decisions',
          modifiedAt: new Date(Date.now() - 60 * 1000).toISOString() }],
      picks: {} } });
    ok('...and the OLDEST document still comes first when its role ranks first — the rows are '
      + 'not re-sorted by age',
    two.indexOf('docs/architecture.md') < two.indexOf('docs/decisions.md'));
  }

  // ── (10) THE STORE AND THE ROUTE REALLY SEND IT ──────────────────────
  // The field is mirrored from `scanRepoForFoundations`, so a copy that drifts
  // renders an age for a value nobody sends. Checked against the two files
  // rather than trusted.
  ok('the store’s scan records the source file’s mtime as `modifiedAt`',
    /modifiedAt: st\.mtime && Number\.isFinite\(st\.mtime\.getTime\(\)\)/.test(storeSrc),
    'src/brain/working-state.js');
  {
    const routeSrc = readFileSync(join(ROOT, 'src/routes/memory.js'), 'utf8');
    const i = routeSrc.indexOf("router.get('/repo-scan'");
    const seg = routeSrc.slice(i, i + 3000);
    ok('...and the route forwards it through its per-field allow-list, never a spread',
      /modifiedAt: typeof c\.modifiedAt === 'string'/.test(seg) && !/\.\.\.c[,\s}]/.test(seg),
      seg.slice(0, 200));
  }
}

// ═════════════════════════════════════════════════════════════════════════
section('§13 — v3.61.1: THE PICK BUTTON, WIRED (fill the field, then scan)');
// ═════════════════════════════════════════════════════════════════════════
{
  // One gesture: somebody who has just chosen a folder in a dialog has
  // answered "which folder", and a second button press to find out what is in
  // it is the step that made the arm read as having no scan at all.
  const choice = FI.freshChooser({});
  choice.ownership = 'repo';
  let renders = 0;
  const mk = () => ({ dataset: {}, disabled: false, value: '', hidden: false, _l: {},
    addEventListener(t, f) { (this._l[t] = this._l[t] || []).push(f); },
    fire(t, e) { (this._l[t] || []).forEach((f) => f(e || {})); },
    querySelector: () => null, setAttribute() {} });
  const pick = mk();
  const scan = mk();
  const rootEl = mk();
  const byId = { 'x-pick': pick, 'x-scan': scan, 'x-root': rootEl };
  const urls = [];
  const doc = { getElementById: (i) => byId[i] || null,
    querySelector: () => null, querySelectorAll: () => [] };
  FI.bindFoundationsChooser({ doc, id: 'x', choice, onChange: () => { renders++; },
    fetchImpl: async (url, opts) => {
      urls.push(url);
      if (String(url).indexOf('/api/config/pick-path') === 0) {
        ok('the pick request names the prompt by KEY, never by sentence — the route’s repo '
          + 'arm interpolates it into a shell command',
        /"prompt":"foundations"/.test(String(opts && opts.body)), String(opts && opts.body));
        return { ok: true, status: 200, json: async () => ({ ok: true, path: '/Users/x/p' }) };
      }
      return { ok: true, status: 200, json: async () => ({ ok: true, root: '/Users/x/p',
        truncated: false, candidates: [
          { path: 'docs/architecture.md', bytes: 10, suggestedRole: 'architecture' },
          { path: 'README.md', bytes: 10, suggestedRole: 'guide' }] }) };
    } });
  pick.fire('click');
  await new Promise((r) => setTimeout(r, 5));
  eq('picking fills the field', choice.repoRoot, '/Users/x/p');
  ok('...and runs the scan in the same gesture',
    urls.some((u) => String(u).indexOf('/api/memory/repo-scan') === 0), JSON.stringify(urls));
  eq('...finding what is there', (choice.candidates || []).length, 2);
  ok('...with NOTHING ticked, not even the canonical-role candidate (v3.65.3)',
    JSON.stringify(choice.picks) === '{}', JSON.stringify(choice.picks));

  // NO DIALOG: the fact is recorded so the renderer can withhold the control.
  const c2 = FI.freshChooser({});
  c2.ownership = 'repo';
  const pick2 = mk();
  FI.bindFoundationsChooser({ doc: { getElementById: (i) => ({ 'x-pick': pick2 }[i] || null),
    querySelector: () => null, querySelectorAll: () => [] },
  id: 'x', choice: c2, onChange: () => {},
  fetchImpl: async () => ({ ok: false, status: 501,
    json: async () => ({ ok: false, reason: 'no-dialog', message: 'no bridge here' }) }) });
  pick2.fire('click');
  await new Promise((r) => setTimeout(r, 5));
  ok('a build with no picker records the REASON, which is what withholds the button',
    /no bridge here/.test(String(c2.pickUnavailable)), String(c2.pickUnavailable));
  eq('...and nothing was typed into the field on its behalf', c2.repoRoot, '');
  eq('...and no failure is reported, because this is not one', c2.pickError, null);

  // A CANCEL SAYS NOTHING AT ALL.
  const c3 = FI.freshChooser({});
  c3.ownership = 'repo';
  const pick3 = mk();
  FI.bindFoundationsChooser({ doc: { getElementById: (i) => ({ 'x-pick': pick3 }[i] || null),
    querySelector: () => null, querySelectorAll: () => [] },
  id: 'x', choice: c3, onChange: () => {},
  fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({ ok: false, reason: 'cancelled' }) }) });
  pick3.fire('click');
  await new Promise((r) => setTimeout(r, 5));
  ok('a dismissed dialog leaves no error, no path and no withheld control',
    c3.pickError === null && c3.pickUnavailable === null && c3.repoRoot === '' && c3.picking === false,
    JSON.stringify({ e: c3.pickError, u: c3.pickUnavailable, r: c3.repoRoot, p: c3.picking }));
}

// ═════════════════════════════════════════════════════════════════════════
section('§14 — EVERY `hidden` ELEMENT THIS MODULE EMITS REALLY HIDES');
// ═════════════════════════════════════════════════════════════════════════
//
// ── THE DEFECT CLASS (design-system §9, v3.56.0) ────────────────────────
// `[hidden] { display: none }` lives in the USER-AGENT stylesheet, and an
// author rule beats a UA rule at every specificity. So the moment a class on
// an element declares `display`, the `hidden` attribute stops doing anything —
// the element is visible in every state it will ever have, and every markup
// assertion about it stays GREEN, because the markup was never wrong.
//
// This module leans on that attribute three times, and it has to: each of
// those elements sits beside a field that writes into state WITHOUT a render
// (a render rebuilds the input and takes the caret with it), so the only way
// they appear and disappear is a binder toggling `hidden` on the live node.
//
// A mutation removing the counter-rule was GREEN against every other suite in
// this repository, which is what this section is for. It is written as a
// MEASUREMENT rather than a list of three class names: every element the
// module renders with a `hidden` attribute is found in the OUTPUT, each of its
// classes is looked up in the real stylesheets, and if any of them declares
// `display` then one of them must also carry a `[hidden]` counter-rule.
{
  const cssFiles = {
    'shared/foundations-init.css': readFileSync(join(NEXT, 'shared/foundations-init.css'), 'utf8'),
    'shared/text.css': readFileSync(join(NEXT, 'shared/text.css'), 'utf8'),
  };
  const allCss = Object.values(cssFiles).join('\n');
  // Does any STATELESS rule for `.cls` declare `display`? Stateless, because a
  // `display` inside `.cls[hidden]` or `.cls:empty` is the counter-rule itself
  // or a state, not the thing that defeats the attribute.
  const declaresDisplay = (cls) => {
    const re = new RegExp('(^|[\\s,])\\.' + cls.replace(/[-]/g, '\\-') + '(?![\\w-])([^{,]*)\\{([^}]*)\\}', 'g');
    let m;
    while ((m = re.exec(allCss))) {
      const between = m[2] || '';
      if (/\[|:/.test(between)) continue;            // a state or an attribute selector
      if (/(^|;|\s)display\s*:/.test(m[3])) return true;
    }
    return false;
  };
  const hasCounterRule = (cls) => new RegExp('\\.' + cls.replace(/[-]/g, '\\-')
    + '\\[hidden\\]\\s*\\{[^}]*display\\s*:\\s*none').test(allCss);

  // Every state this module can render, so the sweep sees every hidden element
  // it is capable of emitting rather than the ones one fixture happens to hit.
  const states = [
    FI.renderFoundationsChooser({ id: 'h', choice: FI.freshChooser({}) }),
    FI.renderFoundationsChooser({ id: 'h', choice: FI.freshChooser({ allowLater: true }) }),
    FI.renderFoundationsChooser({ id: 'h', choice: { ...FI.freshChooser({}), ownership: 'repo' } }),
    FI.renderFoundationsChooser({ id: 'h', choice: { ...FI.freshChooser({}), ownership: 'repo',
      repoRoot: '/r', extraPath: 'notes/x.md',
      candidates: [{ path: 'a.md', bytes: 10, suggestedRole: 'architecture' }], picks: {} } }),
  ];
  let checked = 0;
  const seen = new Set();
  for (const html of states) {
    for (const tag of html.match(/<div[^>]*\shidden[^>]*>/g) || []) {
      const cls = (/class="([^"]*)"/.exec(tag) || ['', ''])[1].split(/\s+/).filter(Boolean);
      const key = cls.join(' ');
      if (!cls.length || seen.has(key)) continue;
      seen.add(key);
      const needs = cls.filter(declaresDisplay);
      if (!needs.length) continue;
      checked++;
      ok('`hidden` really hides <div class="' + key + '"> — one of its classes carries the '
        + '[hidden] counter-rule that `display: ' + '…' + '` on ' + JSON.stringify(needs)
        + ' would otherwise defeat',
      cls.some(hasCounterRule), 'declares display: ' + JSON.stringify(needs));
    }
  }
  // WITHOUT THIS CONTROL the sweep above is satisfied by finding nothing —
  // which is exactly what a renderer that stopped emitting `hidden` elements
  // would produce, and that is a change this section must not bless silently.
  ok('CONTROL: the sweep really found `hidden` elements whose classes set `display` ('
    + checked + ')', checked >= 2, String(checked));
  // AND THE MEASUREMENT ITSELF IS NOT VACUOUS: a class nobody gave a
  // counter-rule must be reported as missing one.
  ok('CONTROL: `hasCounterRule` says NO for a class that has none',
    !hasCounterRule('fnd-init-opt'), 'fnd-init-opt');
  ok('CONTROL: `declaresDisplay` finds the `display` on .tx-note, which is what makes the '
    + 'counter-rule necessary in the first place', declaresDisplay('tx-note'));
}

// ═════════════════════════════════════════════════════════════════════════
section('§15 — v3.65.0: THE GITHUB ARM (record §D.7)');
// ═════════════════════════════════════════════════════════════════════════
//
// THE GAP IT CLOSES, in the store's own words: `initFoundations` refused
// anything that was not an absolute path on THIS machine, so a computer with
// no checkout could REFRESH a mirror somebody else started and could never
// START one. The maintainer asked for it twice.
//
// THE ONE THING A VIEW IS IN A POSITION TO GET WRONG HERE is putting a
// credential on screen or on the wire, so that is what most of this section
// is about. Every arm is driven with `fetch` intercepted; nothing reaches the
// network.
{
  const remoteChoice = (over) => ({ ...FI.freshChooser({ allowLater: true }),
    ownership: 'remote', ...over });

  // ── THE BODY ──────────────────────────────────────────────────────────
  eq('a remote read-only copy is still `ownership: repo` — the store keeps ONE '
    + 'ownership per project and a remote read-only copy IS a read-only copy',
  JSON.stringify(FI.chooserBody(remoteChoice({ remote: 'o/r' }))),
  JSON.stringify({ ownership: 'repo', remote: 'o/r' }));
  ok('...and it carries NO repoRoot — the store refuses the two together by '
    + 'name, because a read-only copy has one source',
  !('repoRoot' in FI.chooserBody(remoteChoice({ remote: 'o/r', repoRoot: '/x' }))));
  eq('a ref or a path makes `remote` the OBJECT the store also accepts',
    JSON.stringify(FI.chooserBody(remoteChoice({ remote: 'o/r', remoteRef: 'main',
      remotePath: 'docs/' })).remote),
    JSON.stringify({ owner: 'o', repo: 'r', ref: 'main', path: 'docs/' }));
  ok('...and a URL form is handed over UNPARSED rather than guessed at',
    FI.chooserBody(remoteChoice({ remote: 'https://github.com/o/r.git', remoteRef: 'v2' }))
      .remote.repo === 'https://github.com/o/r.git');
  eq('an absent ref and an absent path are OMITTED, never sent empty — the '
    + 'store reads absent as "the default branch" and "the whole repository"',
  JSON.stringify(FI.chooserBody(remoteChoice({ remote: 'o/r', remoteRef: '', remotePath: '' }))),
  JSON.stringify({ ownership: 'repo', remote: 'o/r' }));
  eq('with no repository named there is no body at all', FI.chooserBody(remoteChoice({})), null);
  ok('no choice of a token rides (v4.20.0): the store reads with the one of the repository\'s owner',
    !('tokenSource' in FI.chooserBody(remoteChoice({ remote: 'o/r', tokenSource: 'sync' }))));
  // THE ASSERTION THIS SECTION EXISTS FOR.
  // THE SAME PLANT ON THE BODY: a choice carrying a token must not put one on
  // the wire, and a fixture with no token could not tell the two apart.
  for (const c of [remoteChoice({ remote: 'o/r' }),
    remoteChoice({ remote: 'o/r', remoteRef: 'main', tokenSource: 'sync',
      token: 'ghp_PLANTED_SECRET_0000' })]) {
    ok('NO body from this arm carries a token, under any key or any value',
      !JSON.stringify(FI.chooserBody(c)).includes('"token"')
      && !/PLANTED|ghp_|github_pat/.test(JSON.stringify(FI.chooserBody(c))),
    JSON.stringify(FI.chooserBody(c)));
  }

  // ── THE MARKUP ────────────────────────────────────────────────────────
  const arm = FI.renderFoundationsChooser({ id: 'x',
    choice: remoteChoice({ remote: 'o/r', remoteRef: 'main' }) });
  ok('three fields: the repository, the ref and the folder',
    /id="x-remote"/.test(arm) && /id="x-remote-ref"/.test(arm) && /id="x-remote-path"/.test(arm),
    arm.slice(0, 900));
  ok('...and NO field for a token, in any shape at all',
    !/type="password"/.test(arm) && !/name="token"/.test(arm) && !/id="x-token"/.test(arm)
    && !/Paste/.test(arm), arm);
  ok('...and no choice between two tokens (v4.20.0)', !/fnd-token|type="radio"[^>]*token|Read with/i.test(arm), arm.slice(0, 1600));
  ok('a blank ref and a blank folder say what blank MEANS rather than nothing',
    /placeholder="the default branch"/.test(arm) && /placeholder="the whole repository"/.test(arm),
    arm.slice(0, 1200));

  // ── THE DISABLED CONTROL STATES ITS REASON (v3.61.1's finding) ─────────
  eq('with nothing named, the scan says why it is off',
    FI.scanBlockedReason(remoteChoice({})), 'Name the repository first.');
  eq('CONTROL: a build that does not report availability blocks NOTHING — '
    + '"we did not look" must not be rendered as "not set"',
  FI.scanBlockedReason(remoteChoice({ remote: 'o/r' })), '');

  // ── AND THE COMMIT ────────────────────────────────────────────────────
  eq('a remote read-only copy with nothing found cannot be committed — a remote init '
    + 'with no files performs NO network call, so it would record an ownership '
    + 'pointing at a repository nobody has proved exists',
  FI.commitBlockedReason(remoteChoice({ remote: 'o/r' })), 'Find the documents first.');
  eq('...and one found but nothing ticked says so',
    FI.commitBlockedReason(remoteChoice({ remote: 'o/r',
      candidates: [{ path: 'a.md', bytes: 1 }], picks: {} })), 'Tick at least one document.');
  eq('...and a ticked one is committable',
    FI.commitBlockedReason(remoteChoice({ remote: 'o/r',
      candidates: [{ path: 'a.md', bytes: 1, suggestedRole: 'other' }],
      picks: { 'a.md': true } })), '');

  // ── THE SCAN: ONE READ, AND NO TOKEN ON THE WIRE ──────────────────────
  {
    const urls = [];
    const fake = async (u) => { urls.push(String(u)); return { ok: true,
      json: async () => ({ ok: true, remote: { owner: 'o', repo: 'r' }, commit: 'abc',
        candidates: [{ path: 'docs/a.md', bytes: 10, suggestedRole: 'architecture',
          firstHeading: null, modifiedAt: null }], truncated: false }) }; };
    // A TOKEN IS PLANTED IN THE ARGUMENTS, and that is the whole point of
    // this fixture rather than a flourish: a scan driven with NO token cannot
    // tell a function that refuses to forward one from a function that would
    // have. The mutation adding `token=` to the query string was GREEN
    // against the token-less fixture and reds against this one.
    const got = await FI.scanRemote({ remote: 'o/r', ref: 'main', path: 'docs',
      tokenSource: 'sync', token: 'ghp_PLANTED_SECRET_0000' }, fake);
    eq('exactly one request', urls.length, 1);
    ok('...to the repo-scan route, in REMOTE mode, with the repository escaped',
      urls[0].startsWith('/api/memory/repo-scan?source=remote&remote=o%2Fr'), urls[0]);
    ok('...carrying the ref and the folder, and no choice of a token',
      /[?&]ref=main/.test(urls[0]) && /[?&]path=docs/.test(urls[0])
      && !/token/i.test(urls[0]), urls[0]);
    ok('...and NOT the token planted in its own arguments — the store reads a '
      + 'token from a FILE, and a token in an argument neither authorises a '
      + 'read nor appears in an answer',
    !/PLANTED/.test(urls[0]) && !/ghp_|github_pat/.test(urls[0])
      && !/[?&]token=/.test(urls[0]), urls[0]);
    eq('the candidates come back', got.candidates.length, 1);
    eq('...and a remote row carries NO age, uniformly — a git tree has no '
      + 'timestamps, so "not read" is the honest answer and a fake age would '
      + 'be worse than either', got.candidates[0].modifiedAt, null);
    eq('...which the row renderer respects', FI.candidateAgeHtml(null), '');
    // ── AND THE ARM SAYS SO ONCE, ABOVE THE LIST ──────────────────────
    // Twenty-five rows each carrying a dash is noise, and a FAKE age would be
    // worse than either — so the omission is DISCLOSED rather than left to be
    // noticed. Asserted over the rendered arm with a scan in hand, because
    // the sentence only appears once there is a list for it to qualify.
    const listed = FI.renderFoundationsChooser({ id: 'x', choice: remoteChoice({
      remote: 'o/r', candidates: got.candidates, picks: {} }) });
    ok('the remote arm discloses that no row carries an age',
      /Age is unknown for a remote scan/.test(listed), listed.slice(-900));
    ok('...and no row invents one', !/fnd-init-cand-age/.test(listed), listed.slice(-900));
    // CONTROL: the LOCAL arm, whose rows DO carry an age, says no such thing.
    const localListed = FI.renderFoundationsChooser({ id: 'x', choice: {
      ...FI.freshChooser({}), ownership: 'repo', repoRoot: '/r', picks: {},
      candidates: [{ path: 'docs/a.md', bytes: 10, suggestedRole: 'other',
        modifiedAt: new Date(Date.now() - 3600_000).toISOString() }] } });
    ok('CONTROL: the local arm makes no such disclosure, because its rows have ages',
      !/Age is unknown/.test(localListed) && /fnd-init-cand-age/.test(localListed),
      localListed.slice(-900));
  }
  {
    // EVERY REFUSAL IS A SENTENCE, AND EVERY SENTENCE NAMES THE SOURCE.
    const refuse = async (code) => FI.scanRemote({ remote: 'o/r', tokenSource: 'config' },
      async () => ({ ok: false, status: 403, json: async () => ({ ok: false, error: code }) }));
    ok('an unauthorised read names WHICH stored token was refused',
      /^GitHub refused the saved GitHub token for o\./.test((await refuse('unauthorised')).error),
      (await refuse('unauthorised')).error);
    ok('a missing token says whose, not "auth failed"',
      /The Curator has no GitHub token for o yet\./.test((await refuse('no-token')).error));
    ok('a truncated tree says what to DO — the store throws before the first '
      + 'blob rather than mirroring part of a repository',
    /Name a folder inside it/.test((await refuse('remote-tree-truncated')).error));
    ok('a rate limit is told apart from a refusal',
      /rate-limiting/.test((await refuse('rate-limited')).error));
    for (const code of ['unauthorised', 'no-token', 'rate-limited', 'remote-not-found',
      'remote-tree-truncated', 'remote-too-large', 'invalid-remote', 'invalid-token-source',
      'remote-unreachable', 'remote-http', 'remote-unavailable']) {
      const msg = (await refuse(code)).error;
      ok('`' + code + '` is a sentence a person can act on, not a protocol word',
        typeof msg === 'string' && msg.length > 20 && !msg.includes(code), msg);
    }
    const unknown = await FI.scanRemote({ remote: 'o/r' },
      async () => ({ ok: false, status: 400,
        json: async () => ({ ok: false, error: 'brand_new', message: 'the producer said this' }) }));
    eq('an unrecognised code falls back to the PRODUCER\'s own message rather '
      + 'than to a guess', unknown.error, 'the producer said this');
    const broke = await FI.scanRemote({ remote: 'o/r' }, async () => { throw new Error('offline'); });
    eq('a thrown fetch is caught and disclosed', broke.error, 'offline');
    eq('CONTROL: no repository named is refused before any request',
      (await FI.scanRemote({}, async () => { throw new Error('should not be called'); })).error,
      'name the repository first');
  }

  // ── THE BINDER: THE SAME TICK DEFAULT AS THE LOCAL ARM — NONE ─────────
  // The maintainer's screenshot 4 (v3.65.2): a repository whose documents all
  // sit under documentation/architecture/ arrived 22 of 32 ticked, because
  // the remote arm still ticked by role. It is DRIVEN here through the shipped
  // binder and a scan press, not read off a helper.
  {
    const choice = remoteChoice({ remote: 'o/r' });
    const scan = node({});
    const why = node({ hidden: true, querySelector: () => node({}) });
    const doc = docModel({ 'x-scan': scan, 'x-why': why,
      'x-remote': node({ value: 'o/r' }), 'x-remote-ref': node({ value: '' }),
      'x-remote-path': node({ value: '' }) }, {});
    FI.bindFoundationsChooser({ doc, id: 'x', choice, onChange: () => {},
      fetchImpl: async () => ({ ok: true, json: async () => ({ ok: true,
        candidates: [
          { path: 'docs/architecture.md', bytes: 10, suggestedRole: 'architecture' },
          { path: 'docs/notes.md', bytes: 10, suggestedRole: 'other' },
        ], truncated: false }) }) });
    scan.fire('click');
    await new Promise((r) => setTimeout(r, 0));
    eq('the scan landed', Array.isArray(choice.candidates) ? choice.candidates.length : -1, 2);
    ok('...and NOTHING is ticked — not the architecture candidate either, exactly as the '
      + 'local arm — "default should be unticked, then you select what you need"',
    JSON.stringify(choice.picks) === '{}', JSON.stringify(choice.picks));
    eq('...so the commit is off with its reason until the owner ticks one',
      FI.commitBlockedReason(choice), 'Tick at least one document.');
  }
}

// ═════════════════════════════════════════════════════════════════════════
section('§16 — v3.65.1: THE ARM IS SYMMETRIC, AND ITS HOST IS ONE BOX');
// ═════════════════════════════════════════════════════════════════════════
//
// THE REPORTED DEFECT, in the maintainer's words: *"an inner box narrower than
// the card, buttons clipped at the right edge"* — and nothing was clipped in
// the CSS sense (document overflow measured 0 at 1370 and at 1100). What he was
// reading is an ASYMMETRY: `.fnd-init-arm` declared
// `padding: var(--space-4) 0 var(--space-4) var(--space-8)` — 8px 0 8px 16px,
// ZERO on the right — over an `--accent-tint` ground with a visible edge, so
// "Find documents" and "Add" ended at x=1299 flush against that edge while the
// left had 16px. A control touching a visible edge reads as cut off.
//
// ASSERTED AS A MEASUREMENT, not as a literal: the two horizontal values are
// parsed out of the shipped rule and compared to each other, so the fix cannot
// be undone by re-writing the same asymmetry with different tokens, and the
// values may still be tuned.
{
  const css = readFileSync(join(NEXT, 'shared/foundations-init.css'), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '');
  const rule = /\.fnd-init-arm\s*\{([^}]*)\}/.exec(css);
  ok('CONTROL: the arm\'s rule was found (the scan is not vacuous)', !!rule, 'no rule');
  const pad = rule && /padding:\s*([^;]+);/.exec(rule[1]);
  ok('CONTROL: and it declares a padding', !!pad, rule ? rule[1].slice(0, 200) : '');
  if (pad) {
    // CSS shorthand: 1 value = all, 2 = block/inline, 3 = top/inline/bottom,
    // 4 = top/right/bottom/left.
    const parts = pad[1].trim().split(/\s+/);
    const right = parts.length === 1 ? parts[0] : parts[1];
    const left = parts.length <= 2 ? right : parts.length === 3 ? parts[1] : parts[3];
    eq('the tinted arm\'s horizontal padding is SYMMETRIC — a control flush '
      + 'against a visible tinted edge is what "clipped at the right" was',
    String(right), String(left));
    ok('...and the right padding is not zero, which is the exact value that '
      + 'shipped through v3.65.0', right !== '0' && right !== '0px', String(right));
  }

  // AND ITS HOST IS ONE BOX, on Wiki health's Quick-maintenance anatomy. The
  // five properties are views/domains.css's own values, copied deliberately
  // rather than shared — promoting a kit panel is recorded for v3.66.0 — so
  // the assertion is that all five are declared, not that they match a literal.
  const memCss = readFileSync(join(NEXT, 'views/memory.css'), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '');
  const panel = /\.mem-fnd-panel\s*\{([^}]*)\}/.exec(memCss);
  ok('the Add-from-folder panel is ONE box with a rule of its own', !!panel, 'no rule');
  if (panel) {
    for (const prop of ['padding', 'border-radius', 'border', 'background']) {
      ok('...declaring ' + prop + ', as .dm-quick does',
        new RegExp('(^|;|\\s)' + prop + '\\s*:').test(panel[1]), panel[1].slice(0, 200));
    }
    const p = /padding:\s*([^;]+);/.exec(panel[1]);
    eq('...and its padding is ONE value, so the box is symmetric on all four '
      + 'sides — three nested boxes at 405 / 421 / 436 is what it replaces',
    p ? p[1].trim().split(/\s+/).length : 0, 1);
  }
  // AND THE SPECIFICITY PATCH THAT CARD NEEDED IS GONE WITH IT.
  ok('the reserve-undo rule is deleted — there is no 46px pencil reserve to '
    + 'undo in a box with one symmetric padding',
  !/\.mem-fold-flat\s*>\s*\.mem-fold-body\.mem-fnd-init-body/.test(memCss),
  'the patch survives its card');
}

// ═════════════════════════════════════════════════════════════════════════
section('§17 — v4.15.0 (glossary D1): the chooser says "Foundations", not "Documents"');
// ═════════════════════════════════════════════════════════════════════════
//
// The shared chooser has TWO hosts — the Context view's step ① and the "New
// project" form on the Domains page — and it carries one sentence naming the
// block that will ask again. That sentence is the last place the old noun
// survived outside a comment, and it is reachable from neither host's own
// vocabulary census, because this module composes it. FOUND BY MUTATION.
{
  const later = FI.renderFoundationsChooser({
    id: 'x', choice: FI.freshChooser({ allowLater: true }),
  });
  // NOTE THE ARGUMENT ORDER: `ok(label, cond, detail)` in THIS file, and
  // `ok(cond, label, detail)` in scripts/test-next-monitor-kit.js. Writing the
  // wrong one does not fail — it passes a non-empty STRING as the condition, so
  // every assertion is vacuously green. It happened twice while this release
  // was built, once in each direction.
  ok('the "decide later" card names the block by its v4.15.0 word (Foundations; v3.65.1 said Documents)',
    /Foundations asks again when you are ready\./.test(later), later.slice(0, 600));
  ok('...and the old noun is gone from every card this module renders',
    !/\bDocuments\b/.test(later), (later.match(/.{0,60}Documents.{0,60}/) || [''])[0]);
  ok('CONTROL: the "decide later" card was really rendered (the scan is not vacuous)',
    /data-fnd-own="later"/.test(later), later.slice(0, 200));
}

process.exit(failed === 0 ? 0 : 1);
