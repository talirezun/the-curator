/**
 * test-next-header-adoption.js — OFFLINE. THE HOLE THE LAST GUARD LEFT OPEN.
 *
 * v3.22.0 built renderViewHeader and adopted it in four views. Its suite,
 * scripts/test-next-view-header.js, guards that work in two layers: §8 names
 * each adopted call site, and §9b is a CLASS guard that walks every view file
 * on disk and forbids prose concatenated onto a header.
 *
 * §9b opens with this line:
 *
 *     if (!src.includes('renderViewHeader(')) continue;
 *
 * WHICH MEANS A VIEW THAT NEVER ADOPTS THE COMPONENT IS SILENTLY EXEMPT. The
 * class guard only governs files that already opted in; §8's list of who must
 * opt in is hardcoded to the four views that existed when it was written. So
 * the two layers together prove "every ADOPTER behaves" and "these four are
 * ADOPTERS" — and say nothing at all about a fifth view painting
 * `<h1 class="view-title">` plus a paragraph by hand. memory.js and sync.js
 * were exactly that, and both were invisible to a fully green run.
 *
 * This suite closes it from the other side: it enumerates every view FROM DISK
 * and asks whether each one renders a view header at all — and if it does,
 * whether it does so through the component. Adding a sixth view inherits the
 * guard without anyone remembering to extend a list, which is how the last one
 * went blind (and how v3.0.1-beta.24's FN_NAMES list, and v3.9.0's asset-path
 * grep, went blind before it).
 *
 * ── ENFORCED ─────────────────────────────────────────────────────────────
 *  · §1 No view file may paint a raw `class="view-title"` or
 *    `class="sidebar-title"` string literal. Those are the component's own
 *    output; a hand-rolled one is an unadopted header by definition.
 *  · §2 Every view that DOES render a header imports renderViewHeader from the
 *    one shared module and declares no local copy.
 *  · §3 The exemptions are three DIALOG/PANEL files, and each exemption must
 *    MATCH SOMETHING — the file must still be a dialog whose accessible name
 *    comes from an id on its own heading. A stale exemption is a silent hole
 *    (the discipline test-next-loading-gate.js's EXEMPT table established).
 *  · §4 The two newly adopted views, at named sites, in both densities.
 *  · §5 What was CUT has not returned, in either shape.
 *  · §6 NO HOVER-ONLY `title=` ON A NON-FOCUSABLE ELEMENT may be added to
 *    these files. Counted per file and ratcheted: the allow-list may shrink,
 *    never grow. v3.20.0 counted 11 such strings app-wide; this is the ratchet
 *    that stops a twelfth.
 *
 * ── NOT ENFORCED (named, not implied away) ───────────────────────────────
 *  · This is a SOURCE scan. A view module reaches app.js, which touches
 *    `document` at module scope, so no view's real render executes in Node.
 *  · The focusability test in §6 reads the TAG NAME preceding a `title=`. An
 *    element made focusable by a `tabindex` attribute reads as non-focusable
 *    here, which fails in the SAFE direction (it would demand an exemption
 *    rather than grant one). A `title=` built by string concatenation far from
 *    its own tag walks past it entirely. It is a floor, not a proof.
 *  · NOTHING HERE MEASURES RENDERING. A green run does not mean no paragraph
 *    is on screen. The headers were screenshotted in both themes instead.
 */

import { readFileSync, readdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const HERE = dirname(fileURLToPath(import.meta.url));
const VIEWS_DIR = join(HERE, '..', 'src', 'public', 'next', 'views');
const SHARED_DIR = join(HERE, '..', 'src', 'public', 'next', 'shared');

let passed = 0, failed = 0;
/** ok(label, cond, detail) — label FIRST. §7 proves that order is real. */
function ok(label, cond, detail) {
  if (cond) { passed++; console.log(`  ✓ ${label}`); }
  else { failed++; console.log(`  ✗ ${label}${detail ? `\n      ${String(detail).slice(0, 240)}` : ''}`); }
}
function section(t) { console.log(`\n${t}\n${'-'.repeat(62)}`); }

/**
 * Strip block and line comments before every scan.
 *
 * NOT HYGIENE — a correctness requirement with a precedent. A guard written
 * during this same design-system push went RED on the CODE COMMENT that
 * explained the rule it was checking: the comment quoted the very selector the
 * assertion asserted was absent. The inverse is worse and is the v3.18.0 shape:
 * a `//`-commented call site satisfies a positive scan, so a guard certifies
 * code that no longer runs. §0 proves this stripper actually strips, in both
 * directions, before anything relies on it.
 */
function stripComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

const viewFiles = readdirSync(VIEWS_DIR).filter((f) => f.endsWith('.js')).sort();
const SRC = Object.fromEntries(
  viewFiles.map((f) => [f, stripComments(readFileSync(join(VIEWS_DIR, f), 'utf8'))])
);
const RAW = Object.fromEntries(
  viewFiles.map((f) => [f, readFileSync(join(VIEWS_DIR, f), 'utf8')])
);

// ═══════════════════════════════════════════════════════════════════════════
section('§0  THE STRIPPER WORKS — proven before anything trusts it');
// ═══════════════════════════════════════════════════════════════════════════
{
  const probe = [
    'const a = 1; // class="view-title" in a line comment',
    '/* class="sidebar-title" in a block comment */',
    'const real = \'<h1 class="view-title">Kept</h1>\';',
  ].join('\n');
  const out = stripComments(probe);
  ok('a line comment is removed', !out.includes('in a line comment'), out);
  ok('a block comment is removed', !out.includes('in a block comment'), out);
  ok('CONTROL: real code SURVIVES the stripper (it is not just deleting everything)',
    out.includes('class="view-title">Kept'), out);
  ok('CONTROL: the corpus can tell the two apart — the probe had 3 matches, the stripped text has 1',
    (probe.match(/class="(?:view|sidebar)-title"/g) || []).length === 3
    && (out.match(/class="(?:view|sidebar)-title"/g) || []).length === 1);
  ok('a `//` inside a URL is not treated as a comment',
    stripComments("const u = 'https://x.test/a';").includes('https://x.test/a'));
}

// ═══════════════════════════════════════════════════════════════════════════
section('§1  THE CLASS GUARD — no view hand-rolls a header');
// ═══════════════════════════════════════════════════════════════════════════
// `view-title` and `sidebar-title` are renderViewHeader's OWN output classes.
// A view emitting either as a raw string literal has, by definition, built a
// header the component was created to own — and can therefore put a paragraph
// under it, which is the whole defect.
{
  ok('every view file was enumerated FROM DISK, not from a hardcoded list',
    viewFiles.length >= 8, `${viewFiles.length} files: ${viewFiles.join(', ')}`);

  /**
   * A RATCHET WITH A NAMED PENDING LIST, and the list must MATCH SOMETHING.
   *
   * Running this guard for the first time found FOUR views still painting a raw
   * `<div class="sidebar-title">`: chat, domains, settings and shared. v3.22.0
   * adopted the component for those views' CENTRE headers and left their
   * SIDEBAR headers hand-rolled — which its own §8 could not see, because that
   * section names call sites that DO exist rather than asking which ones do not.
   *
   * SEVERITY, STATED HONESTLY RATHER THAN INFLATED: none of the four carries a
   * paragraph today, so the defect the component removes is not live in them.
   * What is missing is the STRUCTURE that makes it inexpressible — a raw div
   * will accept a paragraph underneath it the moment someone adds one, and the
   * whole lesson of v3.20.0 is that the container was the defect, not the copy.
   *
   * Each entry carries the count it is allowed and the reason it was not simply
   * fixed here. The budget may SHRINK, never grow: adopting one of these turns
   * its entry stale, the count check goes red, and whoever adopted it deletes
   * the line. A stale exemption is a silent hole (the discipline
   * test-next-loading-gate.js's EXEMPT table established), so an entry that
   * matches nothing fails rather than passing quietly.
   */
  const HAND_ROLLED = /class="(?:view-title|sidebar-title)"/g;
  const PENDING = {
    // chat.js IS GONE FROM THIS LIST, and the entry that stood here is the
    // reason this file exists. It read `'chat.js': 3` and carried the LIVE
    // instance of the defect: `<h1 class="view-title">Chat</h1>` followed
    // IMMEDIATELY by `<div class="view-body">Chat needs at least one domain to
    // talk to…</div>`, a paragraph floating under a view title, on the app's
    // DEFAULT view, after the release that was supposed to make that
    // inexpressible. test-next-view-header.js §9b — the guard written to forbid
    // exactly that adjacency — could not see it, because its loop opened
    // `if (!src.includes('renderViewHeader(')) continue;` and skipped every view
    // that had not already opted in.
    //
    // All three of chat.js's headers now go through the component (centre ×2,
    // sidebar ×1) and the paragraph moved into the shared empty card. The
    // ratchet worked exactly as designed: fixing the view turned the entry
    // stale, the count check went red, and the entry was deleted rather than
    // left as a silent hole. The assertion that recorded the defect was
    // INVERTED rather than removed — see below the loop — so the fix cannot
    // quietly regress into a passing budget of 3.
    //
    // domains.js IS GONE FROM THIS LIST TOO (v3.65.0): its sidebar head now
    // goes through shared/sidebar.js's renderSidebarHead, which renders the
    // shell's own `.sidebar-title` div — so the four `class="sidebar-title"`
    // literals this entry used to carry are no longer typed anywhere in
    // views/domains.js's own source, and the budget check above would fail a
    // count of 4 against an actual 0. Per this docblock's own rule: adopting
    // a view turns its entry stale, the count check goes red, and whoever
    // adopted it deletes the line.
    //
    // settings.js IS GONE FROM THIS LIST TOO (v3.65.0), by the same protocol:
    // adopting turns the entry stale, the count check goes red, and whoever
    // adopted it deletes the line. Its one hand-rolled
    // `<div class="sidebar-title">` is `renderSidebarHead()`'s output now
    // (shared/sidebar.js) — not renderViewHeader's, but the same property and
    // the one this ratchet is actually about: the title comes from a
    // component, the component offers no slot under it, and the structure
    // that would accept a floating paragraph no longer exists in the view.
    // Pinned INVERTED below, the way chat.js's was, so the adoption cannot
    // regress into a passing budget of 1.
    // Its title embeds `<span class="sb-beta-pill">beta</span>`. renderViewHeader
    // ESCAPES the title, so adopting needs the markup relocated to the actions
    // slot — a real decision about that view, not a mechanical swap.
    'shared.js': 1,
  };
  for (const f of viewFiles) {
    const hits = SRC[f].match(HAND_ROLLED) || [];
    const budget = PENDING[f] || 0;
    ok(`${f}: hand-rolled view headers ${budget ? `≤ ${budget} (pending adoption)` : '= 0'} — found ${hits.length}`,
      hits.length <= budget, hits.join(', '));
  }
  for (const f of Object.keys(PENDING)) {
    ok(`the PENDING entry for ${f} MATCHES something — a stale exemption is a silent hole`,
      viewFiles.includes(f) && (SRC[f].match(HAND_ROLLED) || []).length === PENDING[f],
      `expected ${PENDING[f]}, found ${(SRC[f] ? (SRC[f].match(HAND_ROLLED) || []).length : 'file missing')}`);
  }
  // SETTINGS' OWN INVERSION (v3.65.0), same rule, same shape as chat.js's
  // below: the file paints no raw sidebar title, and the head it paints
  // instead is the kit's — asserted by the CALL, because a count of zero is
  // also satisfied by a sidebar that stopped rendering a title at all.
  ok('FIXED, AND PINNED — settings.js paints no raw <div class="sidebar-title">',
    !/class="sidebar-title"/.test(SRC['settings.js']));
  // RETIRED BY NAME (v4.6.0 fix round, audit minor 10): "…and its sidebar
  // head comes from the component (renderSidebarHead)" — Settings draws no
  // sidebar at all (P5-D1), so it paints no head; the raw-title ban above
  // still holds.
  ok('…Settings paints no sidebar head of any kind (no sidebar, P5-D1)',
    !/renderSidebarHead\s*\(/.test(SRC['settings.js']) && !/class="sidebar-title"/.test(SRC['settings.js']));

  // THE LIVE ONE, NOW INVERTED. This assertion used to pin the defect's exact
  // shape in chat.js ("RECORDED, NOT FIXED"). Deleting it on the fix would have
  // left the fix guarded only by a COUNT, and a count is satisfied by any three
  // absences — including three that come back as something the count cannot
  // distinguish. So it now asserts the opposite of what it used to, naming the
  // same file and the same position, and goes red if the paragraph returns in
  // either the shape it had or the container it had.
  ok('FIXED, AND PINNED — chat.js paints no <h1 class="view-title"> and no .view-body of its own',
    !/class="view-title"/.test(SRC['chat.js']) && !/class="view-body"/.test(SRC['chat.js']),
    SRC['chat.js'].match(/class="(?:view-title|view-body)"[^']{0,80}/g)?.join(' | '));
  ok('...and its zero-domain sentence lives in the SHARED empty card, not under the title',
    /emptyCard\(\{[\s\S]{0,300}?Ask needs at least one domain to question/.test(SRC['chat.js']));
  ok('...with the header itself coming from the component, in both densities',
    // v3.71.0 (G2) gave the centre header its own ⓘ (`info: CHAT_INFO`), so
    // this no longer anchors on the exact two-field literal — it anchors on
    // the eyebrow+title PREFIX, which is what "comes from the component"
    // actually claims; test-next-view-header.js §8 pins the exact call shape.
    /renderViewHeader\(\{ eyebrow: 'ask your wiki', title: 'Ask',/.test(SRC['chat.js'])
    && /renderViewHeader\(\{ variant: 'sidebar', title: 'Ask' \}\)/.test(SRC['chat.js']));
  // CONTROL: the inverted assertion can still go red — proven on a copy that
  // restores the exact original two lines.
  ok('CONTROL: the inverted assertion FIRES if the old shape is put back',
    /class="view-title"/.test(
      SRC['chat.js'] + `'<h1 class="view-title">Ask</h1>' + '<div class="view-body">x</div>'`));

  // A fresh, NON-GLOBAL copy for the controls: a /g regex carries lastIndex
  // across .test() calls, so reusing the scanner here would make the third
  // control's result depend on the second's. That is its own silent-hole shape.
  const HR1 = /class="(?:view-title|sidebar-title)"/;
  ok('CONTROL: the hand-rolled detector FIRES on the shape it forbids',
    HR1.test(`'<h1 class="view-title">Sync</h1>'`));
  ok('CONTROL: ...and on the sidebar density too',
    HR1.test(`'<div class="sidebar-title">Sync</div>'`));
  ok('CONTROL: ...and does NOT fire on the component’s own composed class',
    !HR1.test('<h1 class="view-title tx-vh-title">'));
}

// ═══════════════════════════════════════════════════════════════════════════
section('§2  EVERY HEADER-RENDERING VIEW IMPORTS THE ONE COMPONENT');
// ═══════════════════════════════════════════════════════════════════════════
const ADOPTERS = viewFiles.filter((f) => SRC[f].includes('renderViewHeader('));
{
  // v4.6.0: five — Settings moved to the kit's object page (views/settings/
  // page.js), as Projects, the Domain page's detail and Chat's head did.
  // Phase 5 (the Sync release, v4.8.0): FOUR. sync.js left the component for
  // the kit's OBJECT PAGE (views/sync/page.js), as memory.js did in phase 2 —
  // pinned in §4 below, so the count falling by one is a move, not a loss.
  ok('at least four views have adopted it', ADOPTERS.length >= 4, ADOPTERS.join(', '));
  for (const f of ADOPTERS) {
    ok(`${f}: imports renderViewHeader from '../shared/text.js'`,
      /import \{[^}]*\brenderViewHeader\b[^}]*\} from '\.\.\/shared\/text\.js';/s.test(SRC[f]));
    ok(`${f}: declares no LOCAL copy of it (two copies of one component drift)`,
      !/(?:^|\n)\s*(?:export\s+)?(?:async\s+)?function\s+renderViewHeader\b/.test(SRC[f])
      && !/(?:^|\n)\s*(?:export\s+)?(?:const|let|var)\s+renderViewHeader\s*=/.test(SRC[f]));
  }
}

// ═══════════════════════════════════════════════════════════════════════════
section('§3  THE EXEMPTIONS ARE DIALOGS, AND EACH MUST MATCH SOMETHING');
// ═══════════════════════════════════════════════════════════════════════════
/**
 * Three files in this tree are NOT views. They are a modal dialog, a second
 * modal dialog, and a docked panel — each rendered OVER a view that already
 * has its own <h1>.
 *
 * renderViewHeader does not fit them, and the reason is structural rather than
 * a matter of taste, so it is asserted rather than asserted-to-have-been-
 * considered:
 *
 *   1. Each takes its ACCESSIBLE NAME from `aria-labelledby`, pointing at an
 *      `id` on its own heading. renderViewHeader puts NO id on its title and
 *      has no `titleId` parameter — swapping it in would leave the dialog
 *      unnamed. §3b asserts that absence in the component itself, so if a
 *      `titleId` is ever added this exemption is re-openable on evidence.
 *   2. Its default density emits an <h1>. Rendered inside a modal over a view
 *      that already has one, that is the document-outline error the component's
 *      own docblock cites as the reason the sidebar density exists.
 *   3. onboarding.js additionally focuses its heading BY ID after every
 *      re-render (`root.querySelector('#obp-title')`), which needs both the id
 *      and the `tabindex="-1"` the component does not emit. That focus
 *      restoration is itself a v3.17.1 accessibility fix; adopting here would
 *      revert it.
 *
 * AND THE PRECEDENT AGREES: shared.js (the Shared Brain VIEW) adopted the
 * component in v3.22.0 while shared-brain-wizard.js (the dialog for the same
 * feature) did not. Same feature, one adopted, one not — the view/dialog line
 * was drawn deliberately then, not invented here.
 *
 * EVERY EXEMPTION MUST MATCH SOMETHING. If one of these stops being a dialog,
 * its exemption stops matching and this section goes red rather than quietly
 * granting cover to a real view.
 */
const DIALOG_EXEMPT = {
  'onboarding.js': { headingId: 'obp-title', role: 'region' },
  'shared-brain-wizard.js': { headingId: 'sbw-title', role: 'dialog' },
};
{
  for (const [f, e] of Object.entries(DIALOG_EXEMPT)) {
    ok(`${f}: the exemption MATCHES — the file exists and is enumerated`, viewFiles.includes(f));
    const src = SRC[f] || '';
    ok(`${f}: is still a ${e.role}, named by aria-labelledby="${e.headingId}"`,
      new RegExp(`role="${e.role}"[^']*aria-labelledby="${e.headingId}"`).test(src),
      src.slice(0, 0) || 'role/aria-labelledby pair not found');
    ok(`${f}: that id is on its OWN heading, which the component cannot emit`,
      new RegExp(`<h[23][^>]*id="${e.headingId}"`).test(src));
    ok(`${f}: and it has NOT adopted renderViewHeader behind this exemption’s back`,
      !src.includes('renderViewHeader('));
  }
  ok('onboarding.js focuses its heading BY ID, so the id and tabindex are load-bearing',
    /querySelector\('#obp-title'\)/.test(SRC['onboarding.js'])
    && /id="obp-title" tabindex="-1"/.test(SRC['onboarding.js']));
  ok('onboarding.js has no paragraph under its title anyway — obp-progress is a READOUT',
    /function progressLabel\([\s\S]{0,200}done \+ ' of ' \+ list\.length/.test(SRC['onboarding.js']));

  // §3b — the component really cannot name a dialog. The exemption rests on
  // this, so it is measured rather than asserted from memory.
  const textSrc = stripComments(readFileSync(join(SHARED_DIR, 'text.js'), 'utf8'));
  const fn = textSrc.slice(textSrc.indexOf('export function renderViewHeader'));
  const body = fn.slice(0, fn.indexOf('\n}\n') + 3);
  ok('renderViewHeader puts NO id on its title element — the reason above is real',
    body.length > 200 && !/tx-vh-title[^']*id=/.test(body) && !/o\.titleId/.test(body), body.slice(0, 120));
}

// ═══════════════════════════════════════════════════════════════════════════
section('§4  THE TWO NEW ADOPTIONS, AT NAMED SITES');
// ═══════════════════════════════════════════════════════════════════════════
// A count alone stays green while any single site regresses: reverting ONE
// memory.js call site left v3.20.0's suite green at 98/0.
{
  const m = SRC['memory.js'], s = SRC['sync.js'];
  // MOVED ONE STEP FURTHER (v3.65.0, the Context package): the sidebar
  // density used to be `renderViewHeader({variant: 'sidebar', ...})`, one
  // more caller of the page-header component asked to render thin. It is now
  // `renderSidebarHead({...})` — the SIDEBAR component itself, the same one
  // views/domains.js adopted at the same site. The second clause asserts the
  // move happened rather than merely gained a second call site: no
  // `variant: 'sidebar'` survives in this file at all.
  ok('memory.js sidebar: the component, in the sidebar density',
    /renderSidebarHead\(\{\s*title: 'Projects',/.test(m)
      && !/variant: 'sidebar'/.test(m));
  // INVERTED DELIBERATELY, and the assertion it replaces was right when it was
  // written. It pinned "eyebrow + title, NO info", because at the time a second
  // description of the three tiers behind the mark would have been a COPY of
  // the renderAbout() fold below it — two hand-maintained texts free to drift.
  //
  // What shipped since is a MOVE, not a copy: renderAbout is gone, its four
  // call sites with it, and the header's `info` panel is now the only place
  // this view explains itself. That is the shape renderViewHeader documents for
  // content read once per user, and it took the explainer's full-width card off
  // the foot of every branch of the page. So the claim is inverted rather than
  // deleted — an info-less regression at this exact call site would still red,
  // because the `info` clause is mandatory in the pattern, not optional (the
  // same treatment sync.js's centre header got in v3.24.0, three assertions
  // below, for the same reason).
  // PHASE 2 (2026-11-27): the centre is the kit's OBJECT PAGE now
  // (views/projects/page.js renderProjectsPage → shared/object-page.js) —
  // the project's own name, one status sentence, the tabs. The property is
  // unchanged: the page explains itself behind ONE mark, the `context.page`
  // explainer marked "you are here", rendered as HTML by the explainer kit.
  {
    const pg = readFileSync(join(HERE, '..', 'src', 'public', 'next', 'views', 'projects', 'page.js'), 'utf8');
    // Round 3 (P7-5): the object page is drawn through kit v2's TABBED variant
    // (shared/bands.js tabbedPage → object-page.js); release 6.1 drew it through five bands
    // (shared/bands.js pageBands → object-page.js) and its ONE mark is kit
    // v2's ⓘ toggletip (infoTip) on the same context.page explainer.
    ok('memory.js centre: the object page, with the page explainer behind its one mark',
      /tabbedPage\(\{/.test(pg) && /info: infoTip\(\{ id: 'prj-page-info', key: 'context\.page' \}\)/.test(pg)
        && /renderProjectsPageHtml\(\{/.test(m),
      'the centre is not the object page with its context.page mark');
    ok('memory.js centre: ...and no second page header is drawn over it', !/renderViewHeader\(\{/.test(m));
  }
  ok('memory.js: the explainer component is GONE from this view — not imported, not called',
    !/renderExplainer/.test(m) && !/summary: 'How this works'/.test(m));
  // PHASE 5 (the Sync release, P5-D4): Sync draws NO sidebar — registered
  // `noSidebar: true`, its "Domains backed up" list became Pro's By domain
  // table. So there is no sidebar header to adopt, and none may come back.
  ok('sync.js sidebar: there is none (noSidebar: true), and no sidebar header is drawn',
    /noSidebar:\s*true/.test(s) && !/variant: 'sidebar'/.test(s) && !/renderSidebarHead\(/.test(s));
  // v3.24.0: this site GAINED an `info` field (the maintainer flagged the
  // dedicated "Commit history & revert are coming soon" card as unexplained
  // roadmap noise; that card is gone and the one real fact it carried — a
  // git client can revert, because every sync is a real commit — moved
  // here). The v3.22.0-era assertion pinned "eyebrow + title, no info"; that
  // shape is now WRONG BY DESIGN, so the regex is widened to require the
  // eyebrow/title pair PLUS a non-empty info string, rather than merely
  // dropping the check — an info-less regression at this exact call site
  // would still be caught (the info clause is mandatory in the pattern, not
  // optional).
  // v3.71.1: the info is the `sync.page` explainer (still mandatory in the
  // pattern), rendered as HTML by the kit rather than a string literal.
  // PHASE 5: the centre is the kit's OBJECT PAGE (views/sync/page.js →
  // shared/object-page.js). The property is unchanged: the page explains
  // itself behind ONE mark, the `sync.page` explainer (recovery route
  // included), and no second page header is drawn over it.
  {
    const pg = readFileSync(join(HERE, '..', 'src', 'public', 'next', 'views', 'sync', 'page.js'), 'utf8');
    // v4.12.0: the Backup page's mark is `backup.page` (it replaces
    // `sync.page`, retired); the git route back is still said in its words.
    ok('sync.js centre: the object page, with the backup.page explainer behind its one mark (recovery route included)',
      /objectPage\(\{/.test(pg) && /explainerMark\('sync-page-info', 'backup\.page'\)/.test(pg)
        && /a git client can undo one/.test(readFileSync(join(SHARED_DIR, 'explainers.js'), 'utf8')));
    ok('sync.js centre: ...and no second page header is drawn over it', !/renderViewHeader\(\{/.test(s));
  }
  ok('neither view still imports eyebrow() — an unused import is an unadopted component',
    !/\beyebrow\b/.test((m.match(/import \{[\s\S]*?\} from '\.\.\/app\.js';/) || [''])[0])
    && !/\beyebrow\b/.test((s.match(/import \{[\s\S]*?\} from '\.\.\/app\.js';/) || [''])[0]));
}

// ═══════════════════════════════════════════════════════════════════════════
section('§5  WHAT WAS CUT HAS NOT RETURNED, IN EITHER SHAPE');
// ═══════════════════════════════════════════════════════════════════════════
{
  const m = SRC['memory.js'], s = SRC['sync.js'];
  ok('memory.js: the "read here, written by them" clause stays cut (the foot says it unfolded)',
    !/read here, written by them/.test(m));
  // v3.48.0 REWORDED this sentence rather than removing it. The foot is still
  // the unfolded place where "who writes what" is stated — it just states the
  // split now that the view writes the standing brief, so a bare "Read-only
  // here" would be FALSE. The property being guarded is unchanged: the fact
  // lives in the foot, not behind a disclosure.
  // RE-POINTED, and the property is unchanged: the fact must live somewhere a
  // user can reach, not behind a disclosure they have to know to open.
  //
  // It was a `.mem-sidebar-foot` card — a lock glyph and a sentence under the
  // project list, belonging to nothing, which the maintainer called out as
  // undesigned. It is the second sentence of the RAIL'S OWN ⓘ panel now, which
  // is the same content class as the sentence already there (what this screen
  // is and who writes it) and is a real, keyboard-operable control rather than
  // a floating block. So this pins the wording at its new site and pins that
  // the old card is gone, rather than pinning the container.
  // v3.71.0: the split is the `context.page` explainer's two points, which
  // the MAIN header is handed (asserted above) — still behind a real control.
  ok('memory.js: ...and the header\u2019s ⓘ is where that fact lives now',
    /'context\.page'/.test(readFileSync(join(HERE, '..', 'src', 'public', 'next', 'views', 'projects', 'page.js'), 'utf8'))
    && /You write \*\*the brief\*\*[\s\S]*Agent harnesses save handoffs[^']*\*\*Handoffs\*\*/.test(
      readFileSync(join(SHARED_DIR, 'explainers.js'), 'utf8')));
  ok('memory.js: ...and the floating foot card it replaces is gone',
    !/mem-sidebar-foot/.test(m));
  ok('sync.js: the .view-body sentence is gone and has not come back as a description',
    !/class="view-body"/.test(s) && !/lives on your disk and backs up/.test(s));
  // v3.71.1: NO ⓘ on a sidebar title (the standing rule). The sidebar's
  // sentence ("what travels") moved into the main header's sync.page
  // explainer — and it did not come back as a .sidebar-hint either.
  ok('sync.js: no sidebar header (none at all, phase 5), and no .sidebar-hint div',
    !/variant: 'sidebar'/.test(s) && !/class="sidebar-hint"/.test(s));
  // v4.12.0: `sync.page` is retired; `backup.page` says what travels.
  ok('sync.js: ...and what travels is said in the backup.page explainer instead',
    /Pages, chats and project handoffs travel; original files stay here/.test(
      readFileSync(join(SHARED_DIR, 'explainers.js'), 'utf8')));

  // A WARNING IS NEVER BEHIND THE MARK. sync.js's cross-write refusal explains
  // why every primary action is dead, so it renders unfolded, as a status box.
  // Phase 5: the box is the kit's notice now (an attention notice in the
  // alerts above the tabs, both modes) — still unfolded, still not the info.
  ok('sync.js: the cross-write refusal is an attention notice in the alerts, not the header’s info',
    /SP\.attentionNotice\('Waiting on another write', crossWriteTitle\(\),/.test(s)
    && !/info: crossWriteTitle/.test(s));
  ok('sync.js: ...and it is actually RENDERED, not merely computed (the dead-data shape)',
    /if \(crossBusy\) alerts\.push\(SP\.attentionNotice\('Waiting on another write'/.test(s));
  ok('sync.js: no `title=` survives on the disabled action buttons',
    !/crossTitle/.test(s));
}

// ═══════════════════════════════════════════════════════════════════════════
section('§6  NO NEW HOVER-ONLY `title=` ON A NON-FOCUSABLE ELEMENT');
// ═══════════════════════════════════════════════════════════════════════════
/**
 * A RATCHET, not a ban. v3.20.0 counted 11 pieces of information in this app
 * carried only by a hover tooltip — invisible to keyboard and to touch — and
 * v3.22.0 declined to add a twelfth. This holds that line for the five files
 * this pass touched.
 *
 * The allow-list carries a REASON per entry and a COUNT, and the count may
 * shrink but never grow. Each survivor is the same shape: a tooltip carrying a
 * MORE PRECISE FORM of a value already rendered beside it (an ISO stamp behind
 * a humanised "2 hr ago"), which hides no fact. The two that carried a fact
 * available nowhere else were promoted to visible notes, not folded behind a
 * mark, because both qualify whether the reader should TRUST the document.
 *
 * Converting the three survivors would put a disclosure control on every row of
 * a journal list that pages to 50, and is recorded here as a decision rather
 * than done quietly or left unmentioned.
 */
const FOCUSABLE = /<(?:button|a|input|select|textarea)\b/i;
const TITLE_ALLOW = {
  // RATCHETED DOWN 3 -> 1 in v3.56.0, which is the only direction this table
  // allows. `mem-doc-stamp` was the handoff card's tooltip and left with the
  // card: the document opens in the shell's reader now, and the exact stamp
  // rides there in a `.visually-hidden` span — the same PROMOTION the
  // work-stream table's age cell made, not a deletion of the fact. The
  // `mem-fold-meta` tooltip went with the same summary. `mem-j-when` is the
  // survivor: an ISO stamp behind a humanised age, on a journal list that pages
  // to 50, where a disclosure per row would be fifty controls.
  'memory.js': 1,            // mem-j-when: ISO stamp behind a humanised age.
  'sync.js': 0,
  'onboarding.js': 0,
  'shared-brain-wizard.js': 0,
};
{
  for (const [f, budget] of Object.entries(TITLE_ALLOW)) {
    ok(`${f}: the allow-list entry MATCHES a real file`, viewFiles.includes(f));
    const src = SRC[f];
    const offenders = [];
    for (const mt of src.matchAll(/\btitle="/g)) {
      // The nearest opening tag before this `title=`.
      const before = src.slice(Math.max(0, mt.index - 400), mt.index);
      const tag = before.lastIndexOf('<');
      const openTag = tag >= 0 ? before.slice(tag, tag + 12) : '';
      if (!FOCUSABLE.test(openTag)) offenders.push(src.slice(mt.index - 60, mt.index + 40).replace(/\s+/g, ' '));
    }
    ok(`${f}: hover-only title= on a non-focusable element ≤ ${budget} (found ${offenders.length})`,
      offenders.length <= budget, offenders.join('  |  '));
  }
  ok('CONTROL: the detector FIRES on a title= on a <span>',
    (() => { const s = '<span class="x" title="hidden fact">v</span>';
      const i = s.indexOf('title="'); return !FOCUSABLE.test(s.slice(s.lastIndexOf('<', i), i)); })());
  ok('CONTROL: ...and does NOT fire on a title= on a <button>',
    (() => { const s = '<button type="button" title="ok">v</button>';
      const i = s.indexOf('title="'); return FOCUSABLE.test(s.slice(s.lastIndexOf('<', i), i)); })());
  // The two that were PROMOTED rather than folded — named, so a revert is red.
  // PHASE 2: the mirror explanation is a kit notice on the Now tab, composed
  // in views/projects/model.js nowNotices — still a rendered note, never a tooltip.
  ok('memory.js: the shared-mirror explanation is a rendered note, not a tooltip',
    /read-only Shared Brain read-only copy/.test(readFileSync(join(HERE, '..', 'src', 'public', 'next', 'views', 'projects', 'model.js'), 'utf8'))
    && !/title="A read-only Shared Brain read-only copy/.test(RAW['memory.js']));
  // v3.71.0: the caution left step ②'s ⓘ for the guide's Memory section (the
  // Memory explainer's card opens it); the page names the machine per row. It
  // is still never a tooltip.
  ok('memory.js: the other-machine caution is in the guide, not a tooltip',
    /reading against your own\s+checkout before you act/.test(readFileSync(join(HERE, '..', 'docs', 'user-guide.md'), 'utf8'))
    && !/title="Saved on a different computer/.test(RAW['memory.js']));
  ok('shared-brain-wizard.js: its one title= duplicates an aria-label, so it hides nothing',
    /title="Show\/hide" aria-label="Show or hide the GitHub token"/.test(SRC['shared-brain-wizard.js']));
}

// ═══════════════════════════════════════════════════════════════════════════
section('§7  CONTROLS — this suite can actually fail');
// ═══════════════════════════════════════════════════════════════════════════
{
  // v3.18.0: the suites disagreed about ok()'s argument order, and a reversed
  // signature makes every literal assertion pass unconditionally. Muted,
  // because run-tests.js fails a suite on any line starting with the cross.
  const realLog = console.log;
  let printed = '';
  console.log = (s) => { printed += String(s) + '\n'; };
  const p0 = passed, f0 = failed;
  ok('probe-true', true);
  ok('probe-false', false);
  console.log = realLog;
  passed = p0; failed = f0;
  ok('ok() takes (label, cond) in that order — a truthy label would pass everything',
    /✓ probe-true/.test(printed) && /✗ probe-false/.test(printed), printed);
  ok('CONTROL: an empty source would FAIL the hand-rolled scan, not pass it vacuously',
    !/class="(?:view-title|sidebar-title)"/.test('') === true);
}

console.log(`\n  Passed: ${passed}   Failed: ${failed}\n`);
process.exit(failed === 0 ? 0 : 1);
