#!/usr/bin/env node
/**
 * scripts/test-map-consistency.js — OFFLINE. The Map is not a separate design
 * (owner, 2026-12-08: "a constellation cannot be a totally separate design …
 * the fine things: icons, buttons, colours of specific nodes or data, if it's a
 * concept, a summary"). Pre-release consistency pass; decided the same day:
 * details now, the map's DOTS by type next release (they keep their domain's
 * colour).
 *
 *   §1 ONE page-type part (shared/page-kind.js): the kit's tag with the
 *      page-type DATA dot, painted from the app's type tokens in both themes;
 *      the stage re-scopes those tokens to the app's own values, never its own
 *   §2 every map / Ask surface that shows ONE page's type uses it: the hover
 *      card and the page card (stage.js, source pins — the stage needs WebGL),
 *      Connect's steps, Sources' Pro kind column and the read drawer's rows
 *      (rendered)
 *   §3 the icon follows the type as Your brain's Pages list draws it
 *      (a summary is the 'source' icon)
 *   §4 the map's controls are the kit's: "Only" in Layers, "Open Settings"
 *      under the light ⓘ, Connect's "Free" ⓘ (the kit's toggletip, no panel
 *      that pushes the list down)
 */
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadAnswerModules } from './test-helpers/answer-modules.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
let passed = 0; let failed = 0;
function ok(c, name, detail) {
  if (c) { passed++; console.log('  \x1b[32m✓\x1b[0m ' + name); }
  else { failed++; console.log('  \x1b[31m✗\x1b[0m ' + name + (detail !== undefined ? '\n      ' + String(typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 500) : '')); }
}
const section = (s) => console.log('\n' + s);

const PK = await import('../src/public/next/shared/page-kind.js');
const { ICON_NAMES } = await import('../src/public/next/shared/icons.js');
const KINDS = ['entity', 'concept', 'summary'];

section('§1 one page-type part, on the app\'s type tokens');
for (const k of KINDS) {
  const t = PK.pageKindTag(k);
  ok(/^<span class="kit-tag"><span class="kit-tag-dot kit-tag-dot-/.test(t) && t.includes('kit-tag-dot-' + k + '"') && />[a-z]+<\/span>$/.test(t) && t.endsWith('>' + k + '</span>'),
    '★ ' + k + ': the kit tag with the "' + k + '" data dot and the word "' + k + '"', t);
}
ok(PK.pageKindTag('other') === '<span class="kit-tag">page</span>' && PK.pageKindTag(undefined) === '<span class="kit-tag">page</span>' && PK.pageKindTag('__proto__') === '<span class="kit-tag">page</span>',
  'a page outside the three folders (or an odd kind) is a plain "page" tag, no dot');
const MARKER = read('src/public/next/shared/marker.css');
for (const k of KINDS) {
  ok(new RegExp('\\.kit-tag-dot-' + k + '\\s*\\{\\s*background:\\s*var\\(--type-' + k + '\\);\\s*\\}').test(MARKER), '★ the ' + k + ' dot is painted from the app\'s --type-' + k + ' token (marker.css)');
}
const COLOR = read('src/public/next/tokens/color.css');
const lightAt = COLOR.search(/^\[data-theme="light"\] \{/m);
for (const k of KINDS) {
  const dark = new RegExp('--type-' + k + ':\\s*var\\(--' + k + '-500\\)').exec(COLOR);
  const light = new RegExp('--type-' + k + ':\\s*var\\(--' + k + '-600\\)').exec(COLOR);
  ok(!!dark && dark.index < lightAt && !!light && light.index > lightAt, '--type-' + k + ' is defined for both themes (dark ' + k + '-500, light ' + k + '-600)');
}
const CST = read('src/public/next/shared/constellation/constellation.css');
const typeDecls = [...CST.matchAll(/--type-(entity|concept|summary)\s*:\s*([^;]+);/g)].map((m) => ({ k: m[1], v: m[2].trim() }));
ok(typeDecls.length >= 3 && typeDecls.every((d) => d.v === 'inherit' || d.v === 'var(--' + d.k + '-500)'),
  '★ the stage never invents a type colour: its dark scope restates the app\'s dark token, its light scope inherits the app\'s', typeDecls);
const CHP = read('src/public/next/views/chat/chat-page.css');
ok(!/\.kit-tag/.test(CST) && !/\.kit-tag/.test(CHP), 'neither map stylesheet restyles the kit tag (constellation.css, chat-page.css)');
ok(!/(?:entity|concept|summary)-[0-9]{3}/.test(CHP) && [...CST.matchAll(/var\(--(entity|concept|summary)-[0-9]{3}\)/g)].every((m) => /--type-|--status-attn|--attention-text/.test(CST.slice(CST.lastIndexOf('\n', m.index), m.index))),
  'no map rule paints a page type from a raw rung (only the token restatements)');

section('§2 every surface that shows one page\'s type uses it');
const STAGE = read('src/public/next/shared/constellation/stage.js');
ok(/'<p class="cst-card-meta">' \+ pageKindTag\(kind\)/.test(STAGE) && !/esc\(W\.cardMeta\(/.test(STAGE),
  '★ the hover card shows the type as the kit tag (SOURCE-LEVEL LINE PIN, said as such: the stage needs WebGL)');
ok(/'<p class="cst-pcard-meta"><span>' \+ esc\(d\.label\) \+ '<\/span>' \+ pageKindTag\(D\.kind\[g\]\)/.test(STAGE) && !/esc\(W\.cardFacts\(/.test(STAGE),
  '★ the page card shows the type as the kit tag (source pin)');
ok(/import \{ pageKindTag, pageKindIcon \} from '\.\.\/page-kind\.js';/.test(STAGE), 'stage.js reads both from shared/page-kind.js (source pin)');
const P = await import('../src/public/next/views/chat/page.js');
const cx = P.mapConnectPanelHtml({ state: 'ready', domains: 2, steps: [
  { title: 'Koji', domainLabel: 'Fermentation', kind: 'entity', dotClass: '' },
  { title: 'Umami', domainLabel: 'Fermentation', kind: 'concept', dotClass: '' },
  { title: 'Field notes', domainLabel: 'Ocean Science', kind: 'summary', dotClass: '', bridge: true },
] });
const metas = [...cx.matchAll(/<span class="chp-map-step-meta">([\s\S]*?)<\/span><\/span><\/button>/g)].map((m) => m[1]);
ok(metas.length === 3 && metas.every((m, i) => m.includes(PK.pageKindTag(['entity', 'concept', 'summary'][i]))) && /<span>Ocean Science<\/span>/.test(metas[2]),
  '★ Connect: each step says its domain and its type as the kit tag', metas);
ok(/aria-label="Step 1: Koji, Fermentation · entity"/.test(cx), 'a step\'s accessible name still says its type in words');
const { A, AP } = await loadAnswerModules();
const pro = A.sourcesHtml([{ n: 1, path: 'entities/eniac.md', type: 'entity', title: 'ENIAC' }, { n: 2, path: 'concepts/a.md', type: 'concept', title: 'A' },
  { n: 3, path: 'summaries/s.md', type: 'summary', title: 'S' }, { n: 4, path: 'notes/x.md', type: 'other', title: 'X' }], [], { detail: true });
const kinds = [...pro.matchAll(/<span class="answer-src-kind">(<span class="kit-tag">[\s\S]*?<\/span>)<\/span>/g)].map((m) => m[1]);
ok(kinds.length === 4 && kinds[0] === PK.pageKindTag('entity') && kinds[1] === PK.pageKindTag('concept') && kinds[2] === PK.pageKindTag('summary') && kinds[3] === PK.pageKindTag('page'),
  '★ Sources (Pro): the kind column is the same tag, a page outside the folders a plain "page"', kinds);
const simple = A.sourcesHtml([{ n: 1, path: 'entities/eniac.md', type: 'entity', title: 'ENIAC' }], [], { detail: false });
ok(!/answer-src-kind|kit-tag/.test(simple), 'Sources (Simple): no kind column, as before');
ok(typeof AP.lightLineHtml === 'function', '(the read drawer\'s rows are pinned in test-ask-answer: the same tag)');

section('§3 the icon follows the type');
ok(PK.pageKindIcon('summary') === 'source' && PK.pageKindIcon('entity') === 'page' && PK.pageKindIcon('concept') === 'page' && PK.pageKindIcon('other') === 'page',
  '★ a summary is the "source" icon, the rest "page" (Your brain\'s Pages list: views/domain/model.js)');
const DOMAIN_MODEL = read('src/public/next/views/domain/model.js');
ok(/icon: folder === 'summaries' \? 'source' : 'page'/.test(DOMAIN_MODEL), 'CROSS-CHECK: Your brain\'s Pages list draws the same rule (source pin)');
ok(ICON_NAMES.includes('source') && ICON_NAMES.includes('page'), 'both are in the closed icon set');
ok(/icon: pageKindIcon\(kind\), label: W\.BUTTONS\.open/.test(STAGE) && /icon: pageKindIcon\(D\.kind\[g\]\), label: W\.NAV\.open/.test(STAGE) && !/icon: 'page', label: W\.(BUTTONS|NAV)\.open/.test(STAGE),
  '★ the cards\' Open buttons take the page\'s icon (source pins)');

section('§4 the map\'s controls are the kit\'s');
const LP = await import('../src/public/next/shared/constellation/layers-panel.js');
const L = await import('../src/public/next/shared/constellation/layers.js');
const panel = LP.layersPanelHtml({ on: L.RESEARCH, counts: { types: { summary: 3, entity: 4, concept: 5 } }, facts: { state: 'idle', undated: 0 }, pro: false, hasOthers: false });
const onlys = [...panel.matchAll(/<button\b[^>]*data-cst-only="[a-z]+"[^>]*>/g)].map((m) => m[0]);
ok(onlys.length === 3 && onlys.every((b) => /data-kit-btn="secondary"/.test(b) && /data-kit-size="sm"/.test(b) && /class="btn cst-ly-only btn-secondary btn-xs kit-btn"/.test(b)),
  '★ Layers: every "Only" is the kit\'s secondary sm button', onlys);
const onlyRule = (/\.cst-ly-only\s*\{([^}]*)\}/.exec(CST) || [])[1] || '';
ok(!/background|border|color|font|height|padding/.test(onlyRule) && !/\.cst-ly-only:hover|\[data-theme="light"\] \.cst-ly-only/.test(CST),
  '…and the panel only places and reveals it (no face of its own)', onlyRule);
const head = P.mapHeadHtml({ mode: 'auto', tier: 'still', tierReason: 'slow', tipOpen: true, kicker: 'Map', line: 'x' });
const settingsBtn = (/<button\b[^>]*id="chat-map-open-settings"[^>]*>/.exec(head) || [''])[0];
ok(!!settingsBtn && /data-kit-btn="secondary"/.test(settingsBtn) && /data-kit-size="sm"/.test(settingsBtn), '★ the light ⓘ\'s "Open Settings" is the kit\'s secondary sm button', settingsBtn || head.slice(0, 300));
ok(/data-tx-info="chat-map-free-tip"/.test(cx) && /data-explainer="map\.connect-free"/.test(cx) && !/chat-map-free-panel|chat-map-free-info/.test(cx),
  '★ Connect: "Free · worked out…" carries the kit\'s ⓘ (an explainer), no hand-built panel that pushes the list down', cx.slice(cx.indexOf('chp-map-free'), cx.indexOf('chp-map-free') + 300));

console.log('\n' + (failed ? '\x1b[31m✗' : '\x1b[32m✓') + ' test-map-consistency: ' + passed + ' passed, ' + failed + ' failed\x1b[0m');
process.exit(failed ? 1 : 0);
