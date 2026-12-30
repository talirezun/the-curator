#!/usr/bin/env node
/**
 * test-default-ceiling.js — OFFLINE (v4.23.0): DEFAULT STAYS SMALL.
 *
 * Until v4.23.0 every new picture went into both modes and nothing noticed:
 * Home had 404 words in Default and 427 in Pro. Each page here has a ceiling
 * for the words and the controls it may show, measured over its real markup on
 * a CALM day and on a BAD day.
 *
 * WHAT NEEDS YOU NEVER COUNTS. A ceiling that counted it would reward hiding a
 * need, so every element marked as one is left out of both figures, and the bad
 * day must still show every need it was given (`needs`).
 *
 * ADDING A PAGE: one entry in PAGES. `calm` and `bad` return markup rendered by
 * the page's real functions, without the rail and the sidebar; `isNeed` says
 * which elements are needs (default: Home's groups and anything that carries
 * `data-need`). A ceiling is the measured figure plus a little room; it is
 * lowered when a page gets smaller, and raising one is the owner's decision.
 */
import { parseHtml, textOf } from './test-helpers/pro-guard.js';

const N = new URL('../src/public/next/', import.meta.url);
const HM = await import(new URL('views/home/model.js', N));
const HP = await import(new URL('views/home/page.js', N));
const { carryCards } = await import(new URL('views/home/carry.js', N));

let pass = 0; let fail = 0;
function ok(c, name, detail) { if (c) { pass++; console.log('  ✓ ' + name); } else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '\n      ' + JSON.stringify(detail).slice(0, 900) : '')); } }

const has = (n, cls) => String((n.attrs && n.attrs.class) || '').split(/\s+/).includes(cls);
const NEED = (n) => !!n.attrs && ('data-need' in n.attrs || has(n, 'hn-head') || 'data-hm-clear' in n.attrs);
const isControl = (n) => ['button', 'a', 'input', 'textarea', 'select'].includes(n.tag) || /^(button|link|tab|switch|combobox|checkbox)$/.test((n.attrs && n.attrs.role) || '');
/** → { words, controls, needs } of what a person sees, the needs counted apart. */
export function measure(html, isNeed = NEED) {
  const out = { words: 0, controls: 0, needs: 0 };
  const walk = (n) => {
    if (n.tag !== '#root' && n.tag !== '#text') {
      if ('data-need' in n.attrs) out.needs++;
      if (isNeed(n)) { (function count(k) { for (const c of k.children || []) { if (c.attrs && 'data-need' in c.attrs) out.needs++; count(c); } })(n); return; }
      if (has(n, 'visually-hidden') || 'hidden' in n.attrs || n.attrs['aria-hidden'] === 'true') return;
      if (isControl(n)) out.controls++;
    }
    if (n.tag === '#text') out.words += textOf(n).split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
    for (const c of n.children || []) walk(c);
  };
  walk(parseHtml(html));
  return out;
}

// ── Home ──────────────────────────────────────────────────────────────────
const NOW = Date.now();
const ago = (h) => new Date(NOW - h * 3600e3).toISOString();
const DOMAINS = [{ slug: 'early-computing', displayName: 'Early Computing', pageCount: 23, identitySlot: 1, lastIngestDate: ago(48) }, { slug: 'night-sky', displayName: 'Night Sky', pageCount: 6, identitySlot: 2 }];
const added = { domain: 'early-computing', row: { title: 'Notes on the Analytical Engine', pagesWritten: 23, pages: ['entities/a.md', 'concepts/b.md', 'summaries/c.md'] } };
const talks = [{ id: 'a', domain: 'early-computing', title: 'What linked the Analytical Engine to the stored-program computer?', updatedAt: ago(0.1) }, { id: 'b', domain: 'early-computing', title: 'Who wrote the first compiler?', updatedAt: ago(3) }];
const ask = { draft: '', slot: 1, name: 'Early Computing', picker: '<button type="button" role="combobox" aria-label="Domain to ask">Early Computing</button>', button: { label: 'Ask', paid: { low: 0.001, high: 0.009, exact: true } } };
const home = ({ data = {}, left = null, carry, sync = { configured: true }, ...o }) => {
  const levels = HM.homeLevels(HM.homeNeeds({ domains: DOMAINS, sync, now: NOW, ...data }), left);
  const presence = HM.presenceModel(data.presence || null);
  return HP.homePageHtml({ levels, unchecked: HM.uncheckedSources({ domains: DOMAINS, ...data }), missing: [], presence, sentence: HM.homeLine(levels, presence), ask,
    carry: carryCards({ now: NOW, domains: DOMAINS, conversations: talks, cites: { a: 5, b: 2 }, added, presence, ...carry }), note: HM.footNote(sync, true), folder: '~/Curator', ...o });
};
const project = { domain: 'early-computing', project: 'exhibit-site', lastWriteAt: ago(0.2) };
const presence = { ok: true, here: [{ id: 'claude-code', label: 'Claude Code', inUseNow: true, task: { id: 'T-002', title: 'Captions', state: 'in-progress', project: 'exhibit-site' } }, { id: 'antigravity', label: 'Antigravity', inUseNow: true, task: { id: 'T-001', title: 'Offline test on the kiosk', state: 'blocked', project: 'exhibit-site' } }] };
const ownerCarry = { projects: [project], tasks: { ok: true, on: true, counts: { merged: 1, blocked: 1, 'in-progress': 1, todo: 2 } } };
const question = { kind: 'tasks', domain: 'early-computing', project: 'exhibit-site', tasks: [{ id: 'T-001', why: 'blocked', question: 'May I test on the real kiosk on Thursday?' }] };
const team = { enabled: true, connections: [{ id: 'c1', label: 'Lab Notes', local_domains: ['early-computing'], pending_pages: 23, estimate: { push: { pages: 23, usdLow: 0.015, usdHigh: 0.18 } } }] };
const item = (key, kind, level, title, detail) => ({ key, kind, level, title, detail, target: { section: 'github' }, section: 'connect', projects: [] });
const badLeft = { known: true, projects: [], items: [item('harness:antigravity', 'agent', 'red', 'Antigravity', 'It failed to connect on this computer'), item('github:sb:c1', 'github', 'amber', 'Lab Notes · GitHub access', 'GitHub refused this token'),
  item('project:early-computing/engine-sim', 'project', 'amber', 'engine-sim', 'Agents don’t know this project yet'), item('harness:claude-desktop', 'agent', 'amber', 'Claude app', 'Lost its connection'), item('project:early-computing/exhibit-site', 'project', 'grey', 'exhibit-site', 'Update available · agent instructions')] };
const badSync = { configured: true, needs: [{ id: 'last-run-failed', code: 'sync-push-refused' }, { id: 'secret-in-repo' }] };

// ── A project, and Backup ─────────────────────────────────────────────────
// Both draw their needs with the kit's own list; the last handoff is the agent's text, not the page's.
const { readFileSync } = await import('node:fs');
const { register } = await import('node:module');
const STUB = 'export const icon = () => "<svg></svg>"; export const escapeHtml = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, ""); export const openReader = () => {}; export const currentMountToken = () => 1;';
register('data:text/javascript,' + encodeURIComponent('export async function resolve(s,c,n){ if (/(^|\\/)app\\.js$/.test(s) && c.parentURL && c.parentURL.includes("/src/public/next/")) return { url: "data:text/javascript," + encodeURIComponent(' + JSON.stringify(STUB) + '), shortCircuit: true }; return n(s,c); }'));
const PP = await import(new URL('views/projects/page.js', N));
const RM = await import(new URL('views/projects/read-model.js', N));
const RP = await import(new URL('views/projects/read-page.js', N));
const SM = await import(new URL('views/sync/model.js', N));
const SP = await import(new URL('views/sync/page.js', N));
const { livePicture } = await import(new URL('views/sync/live.js', N));
const KIT_NEED = (n) => !!n.attrs && (has(n, 'kit-home-needs') || has(n, 'kit-band-needs') || has(n, 'kit-notice') || has(n, 'prj-last-text'));
const need = (i) => ({ id: 'n' + i, reason: 'Need ' + i, detail: 'What it is about.', icon: 'computer', fix: { label: 'Fix in Setup', attrs: { 'data-setup-act': 'sync' } } });
const read = { domain: 'early-computing', brief: { present: true, text: 'x' }, foundations: { documents: [{ slug: 'a.md', title: 'Architecture', bytes: 4000, readFirst: true }, { slug: 'c.md', title: 'Captions', bytes: 4000 }] }, knowledgeDomains: ['early-computing', 'night-sky'] };
const projectPage = (x = {}) => PP.projectPage({ title: 'exhibit-site', domain: 'early-computing', project: 'exhibit-site', sentence: 'Claude Code saved 5 min ago on this computer.', menuHtml: '<button>···</button>', red: [], needs: [],
  last: { by: 'Claude Code · Studio Mac · 11:51', text: '## Where things stand\n\nThe plan is ready.\n', headline: 'Plan ready', md: (t) => '<p>' + t + '</p>' }, foot: { canContinue: 'Which agent can continue here: 2 of 2', howMuch: 'How much they read: 2% of their memory' }, ...x })
  + RP.tilesHtml(RM.tilesModel({ read, stats: {} }));
const FX = JSON.parse(readFileSync(new URL('fixtures/backup-v412/readings.json', import.meta.url), 'utf8'));
const backup = (status, overview) => {
  const f = SM.backupFacts({ status, remote: null, overview, originals: FX.originals, computers: FX.computers });
  const p = livePicture({ f, now: Date.parse(FX.now) });
  return SP.backupPage({ backUpHtml: SP.backUpNowButton(p.header, null, false), alertsHtml: '', pictureHtml: SP.pictureHtml(p, { rename: true }), needsHtml: SP.backupNeedsHtml(p.band, false, false), rowsHtml: SP.backupRowsHtml(SM.backupRows(f, Date.parse(FX.now), {})) });
};

// The other pages are held in the browser: scripts/e2e-page-size.mjs.
const PAGES = [
  { page: 'A project', words: 85, controls: 13, isNeed: KIT_NEED, calm: () => projectPage(), bad: () => projectPage({ red: [need(1)], needs: [need(2), need(3), need(4)] }), needs: 4, rows: /class="kit-home-need[ "]/g },
  { page: 'Backup', words: 115, controls: 8, isNeed: KIT_NEED, calm: () => backup(FX.statusSafe, FX.overviewSafe), bad: () => backup(FX.statusNeeds, FX.overviewNeeds), needs: null },
  { page: 'Home', words: 70, controls: 9,
    calm: () => home({ data: { presence }, carry: ownerCarry }),
    bad: () => home({ data: { presence, taskNeeds: [question], team }, left: badLeft, sync: badSync, carry: ownerCarry }), needs: 9, more: true },   // v4.26.0: compact card + fold holds all 9 needs in place
  { page: 'Home, a writer without agents', words: 60, controls: 9,
    calm: () => home({ sync: { configured: false } }),
    bad: () => home({ sync: badSync }), needs: 2 },
  { page: 'Home, the first launch', words: 25, controls: 0,
    calm: () => home({ data: { domains: [] }, ask: null, carry: { conversations: [], added: null }, hello: true, note: null }),
    bad: () => home({ data: { domains: [] }, left: { known: true, projects: [], items: [item('section:get-started', 'section', 'amber', 'Add an API key', 'x'), item('section:your-brain', 'section', 'amber', 'Name your first domain', 'x')] }, ask: null, carry: { conversations: [], added: null }, hello: true, note: null }), needs: 2 },
];

console.log('\n§1 each Default page under its ceiling, on both days');
for (const p of PAGES) {
  for (const day of ['calm', 'bad']) {
    const m = measure(p[day](), p.isNeed);
    ok(m.words > 5 && m.words <= p.words && m.controls <= p.controls, `${p.page}, ${day}: ${m.words} words of ${p.words}, ${m.controls} controls of ${p.controls}`, m);
    if (day === 'bad' && p.needs !== null) ok((p.rows ? (p.bad().match(p.rows) || []).length : m.needs) === p.needs, `${p.page}: every one of its ${p.needs} needs is on the page`, m);
    if (day === 'bad' && p.more) ok(/id="hn-more"/.test(p.bad()), `${p.page}: fold toggle #hn-more is present`);
  }
}

{
  // Setup's own key of an agent is `harness:<id>` (views/setup/left.js): its row wears the agent's icon, not a project's.
  const row = (/<li[^>]*data-need="left:harness:antigravity"[\s\S]*?<\/li>/.exec(PAGES.find((p) => p.page === 'Home').bad()) || [''])[0];
  const { icon } = await import(new URL('shared/icons.js', N));
  ok(row.includes(icon('harness', { size: 15 })) && !row.includes(icon('project', { size: 15 })), 'an agent that can’t work wears the agent’s icon', row.slice(0, 300));
}

console.log('\n§2 the measure itself');
{
  const HOME = PAGES.find((p) => p.page === 'Home');
  const base = HOME.bad();
  const m = measure(base);
  const more = measure(base.replace('</div><p class="kit-band-quiet"', '<p>' + 'word '.repeat(HOME.words) + '<button type="button">Press</button></p></div><p class="kit-band-quiet"'));
  ok(more.words === m.words + HOME.words + 1 && more.controls === m.controls + 1 && more.words > HOME.words, '★ a paragraph and a button added to Home are seen, and break its ceiling', { m, more });
  const need = measure(base.replace('<ul class="hn-list">', '<ul class="hn-list"><li class="hn-need" data-need="x">' + 'word '.repeat(200) + '</li>'));
  ok(need.words === m.words && need.needs === m.needs + 1, 'a need added costs nothing: hiding one never helps', { m, need });
}
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
