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
const NEED = (n) => !!n.attrs && ('data-need' in n.attrs || (has(n, 'hm-needs') && n.attrs['data-level'] !== 'grey') || 'data-hm-clear' in n.attrs);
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
const badLeft = { known: true, projects: [], items: [item('agent:antigravity', 'agent', 'red', 'Antigravity', 'It failed to connect on this computer'), item('github:sb:c1', 'github', 'amber', 'Lab Notes · GitHub access', 'GitHub refused this token'),
  item('project:early-computing/engine-sim', 'project', 'amber', 'engine-sim', 'Agents don’t know this project yet'), item('agent:claude-desktop', 'agent', 'amber', 'Claude app', 'Lost its connection'), item('project:early-computing/exhibit-site', 'project', 'grey', 'exhibit-site', 'Update available · agent instructions')] };
const badSync = { configured: true, needs: [{ id: 'last-run-failed', code: 'sync-push-refused' }, { id: 'secret-in-repo' }] };

const PAGES = [
  { page: 'Home', words: 85, controls: 9,
    calm: () => home({ data: { presence }, carry: ownerCarry }),
    bad: () => home({ data: { presence, taskNeeds: [question], team }, left: badLeft, sync: badSync, carry: ownerCarry }), needs: 9 },
  { page: 'Home, a writer without agents', words: 85, controls: 9,
    calm: () => home({ sync: { configured: false } }),
    bad: () => home({ sync: badSync }), needs: 2 },
  { page: 'Home, the first launch', words: 40, controls: 0,
    calm: () => home({ data: { domains: [] }, ask: null, carry: { conversations: [], added: null }, hello: true, note: null }),
    bad: () => home({ data: { domains: [] }, left: { known: true, projects: [], items: [item('section:get-started', 'section', 'amber', 'Add an API key', 'x'), item('section:your-brain', 'section', 'amber', 'Name your first domain', 'x')] }, ask: null, carry: { conversations: [], added: null }, hello: true, note: null }), needs: 2 },
];

console.log('\n§1 each Default page under its ceiling, on both days');
for (const p of PAGES) {
  for (const day of ['calm', 'bad']) {
    const m = measure(p[day](), p.isNeed);
    ok(m.words > 5 && m.words <= p.words && m.controls <= p.controls, `${p.page}, ${day}: ${m.words} words of ${p.words}, ${m.controls} controls of ${p.controls}`, m);
    if (day === 'bad') ok(m.needs === p.needs, `${p.page}: every one of its ${p.needs} needs is on the page`, m);
  }
}

console.log('\n§2 the measure itself');
{
  const base = PAGES[0].bad();
  const m = measure(base);
  const more = measure(base.replace('</div><p class="kit-band-quiet"', '<p>' + 'word '.repeat(PAGES[0].words) + '<button type="button">Press</button></p></div><p class="kit-band-quiet"'));
  ok(more.words === m.words + PAGES[0].words + 1 && more.controls === m.controls + 1 && more.words > PAGES[0].words, '★ a paragraph and a button added to Home are seen, and break its ceiling', { m, more });
  const need = measure(base.replace('<ul class="hm-needs-list">', '<ul class="hm-needs-list"><li class="hm-need" data-need="x">' + 'word '.repeat(200) + '</li>'));
  ok(need.words === m.words && need.needs === m.needs + 1, 'a need added costs nothing: hiding one never helps', { m, need });
}
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
