#!/usr/bin/env node
/**
 * test-settings-page.js — OFFLINE. The Settings page's MODEL and MARKUP
 * (v4.6.0, phase 5 release 1, CONTRACT-settings-v460): what the page SAYS
 * (views/settings/model.js) and what it DRAWS around today's blocks
 * (views/settings/page.js), in plain Node, in both modes.
 *
 *   §1  the five tabs: ids, labels, and SETTINGS_SECTIONS in views/settings.js
 *       (cut out and EXECUTED) agreeing with them; SETTINGS_SECTIONS[0] lands
 *   §2  every door: old section ids and the new names resolve to a tab and an
 *       element; an unknown or inherited name is no door
 *   §3  the ONE status sentence, clause by clause; a clause it cannot know is left out
 *   §4  the quiet lines and the non-default spending limits said in words (P5-D2)
 *   §5  the markup: kit parts only (no `stg-` class names a row, chip, note,
 *       table or fold), the header in both modes, the panel, Turn on Pro ›
 *   §6  P5-D10 price parity: Chat's range in Settings is priced by
 *       shared/answer-price.js, held EQUAL to the real messageCostUsd cut out
 *       of views/chat.js over flat, tiered, cached, free and unpriced entries;
 *       the typical-article words are ingest.js's own function and constant
 *   §7  the Pro switch's hint is true; the folder and token sentences
 *   §8  P5-D11: the tray says Projects, never Project Context
 *
 * The page's REAL render, tab by tab and mode by mode, with every never-hide
 * fixture, is scripts/test-settings-behaviour.js; the browser half is
 * scripts/e2e-settings.mjs (LIVE_LOCAL).
 */
import './test-helpers/format-globals.js';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseHtml, textOf } from './test-helpers/pro-guard.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SETTINGS = readFileSync(join(ROOT, 'src/public/next/views/settings.js'), 'utf8');
const CHAT = readFileSync(join(ROOT, 'src/public/next/views/chat.js'), 'utf8');
const INGEST = readFileSync(join(ROOT, 'src/public/next/views/ingest.js'), 'utf8');

const M = await import('../src/public/next/views/settings/model.js');
const P = await import('../src/public/next/views/settings/page.js');
const { answerCostUsd } = await import('../src/public/next/shared/answer-price.js');
const { typicalAnswerRange, typicalRangeText } = await import('../src/public/next/views/chat/model.js');

let pass = 0;
let fail = 0;
function ok(cond, name, detail) {
  if (cond) { pass++; console.log('  ✓ ' + name); } else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '\n      ' + String(detail).slice(0, 900) : '')); }
}
const section = (t) => console.log('\n' + t);
const words = (h) => textOf(parseHtml(String(h))).replace(/\s+/g, ' ').trim();

function extract(source, name) {
  const marker = new RegExp(`(?:^|\\n)(?:async\\s+)?function ${name}\\s*\\(`);
  const m = marker.exec(source);
  if (!m) throw new Error(`extract: "${name}" not found`);
  const start = m.index + (m[0].startsWith('\n') ? 1 : 0);
  let p = source.indexOf('(', start); let pd = 0;
  for (; p < source.length; p++) { if (source[p] === '(') pd++; else if (source[p] === ')') { pd--; if (pd === 0) { p++; break; } } }
  let i = source.indexOf('{', p); let d = 0;
  for (; i < source.length; i++) { if (source[i] === '{') d++; else if (source[i] === '}') { d--; if (d === 0) { i++; break; } } }
  return source.slice(start, i);
}

// ═══════════════════════════════════════════════════════════════════════════
section('§1 the five tabs, and SETTINGS_SECTIONS agreeing with them');
// ═══════════════════════════════════════════════════════════════════════════
{
  ok(M.SETTINGS_TAB_IDS.join(',') === 'general,providers,storage,mcp,trash', 'five tabs, in the old sidebar order, keeping the old ids', M.SETTINGS_TAB_IDS.join(','));
  ok(M.SETTINGS_TABS.map((t) => t.label).join(' · ') === 'General · AI model & keys · Knowledge folder · Agents · Trash',
    'their labels are P5-D1\'s (MCP server → Agents, P5-D3)', M.SETTINGS_TABS.map((t) => t.label).join(' · '));
  const src = /const SETTINGS_SECTIONS = \[[\s\S]*?\n\];/.exec(SETTINGS);
  ok(!!src, 'SETTINGS_SECTIONS is found in views/settings.js');
  const SS = src ? new Function(src[0] + '\nreturn SETTINGS_SECTIONS;')() : [];
  ok(SS.map((r) => r[0]).join(',') === M.SETTINGS_TAB_IDS.join(','), 'its ids are the tabs\' (EXECUTED, not read)', SS.map((r) => r[0]).join(','));
  ok(SS.map((r) => r[1]).join('|') === M.SETTINGS_TABS.map((t) => t.label).join('|'), 'its labels are the tabs\'');
  ok(!SS.some((r) => r[0] === 'health'), '"health" is not a tab any more (Spending limits is on AI model & keys, P5-D2)');
  const items = M.settingsTabItems({ trashCount: 3, agentsNeedYou: 1 });
  ok(items.length === 5 && !items.some((t) => t.pro), 'every tab is drawn in both modes (no Pro-only tab on Settings)');
  ok(items.find((t) => t.id === 'trash').count === 3 && items.find((t) => t.id === 'mcp').count === 1, 'Trash carries its count; Agents the agents that need you');
  ok(M.settingsTabItems({ trashCount: 0 }).find((t) => t.id === 'trash').count === undefined, 'an empty trash carries no count');
  ok(M.landingTab(null, null).tab === 'general' && M.landingTab(null, 'trash').tab === 'trash' && M.landingTab(null, 'nope').tab === 'general',
    'landing: the remembered tab, else the first (SETTINGS_SECTIONS[0])');
  ok(M.landingTab('health', 'trash').tab === 'providers', 'a door wins over the remembered tab');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§2 every door resolves (P5-D1: no door in the app breaks)');
// ═══════════════════════════════════════════════════════════════════════════
{
  const want = {
    general: ['general', null], updates: ['general', 'stg-updates'],
    providers: ['providers', null], ai: ['providers', null], health: ['providers', 'stg-limits'], limits: ['providers', 'stg-limits'],
    storage: ['storage', null], folder: ['storage', null], 'github-token': ['storage', 'stg-gh-token'],
    mcp: ['mcp', null], agents: ['mcp', null], trash: ['trash', null],
  };
  for (const [door, [tab, anchor]] of Object.entries(want)) {
    const r = M.resolveSettingsSection(door);
    ok(r && r.tab === tab && r.anchor === anchor, 'door "' + door + '" → ' + tab + (anchor ? ' › #' + anchor : ''), JSON.stringify(r));
  }
  ok(M.resolveSettingsSection('constructor') === null && M.resolveSettingsSection('__proto__') === null, 'an inherited name is no door');
  ok(M.resolveSettingsSection('') === null && M.resolveSettingsSection(null) === null && M.resolveSettingsSection('bogus') === null, 'an empty or unknown name is no door (the landing tab stands)');
  // The doors the app's own modules ask for, read from where they ask.
  const asked = new Set();
  for (const f of ['views/domains.js', 'views/memory.js', 'views/onboarding.js', 'shared/ai-run.js', 'views/ingest.js', 'views/chat.js']) {
    const s = readFileSync(join(ROOT, 'src/public/next', f), 'utf8');
    for (const m of s.matchAll(/requestSettingsSection\('([a-z-]+)'\)/g)) asked.add(m[1]);
  }
  ok(asked.size > 0 && [...asked].every((d) => M.resolveSettingsSection(d)), 'every door another module asks for lands (' + [...asked].join(', ') + ')', [...asked].join(','));
}

// ═══════════════════════════════════════════════════════════════════════════
section('§3 the ONE status sentence');
// ═══════════════════════════════════════════════════════════════════════════
{
  const s = M.settingsStatusSentence({
    update: { version: '4.5.0', verdict: { kind: 'current' } },
    model: { modelLabel: 'Flash Lite 3.5', providerName: 'Gemini' },
    agents: { connected: 2, needYou: 0 },
    trashCount: 3,
  });
  ok(s === 'Up to date — v4.5.0. Your knowledge builds on Flash Lite 3.5 (Gemini). 2 agents connected on this computer. 3 things in the trash.', 'the mockup\'s sentence, from real readings', s);
  ok(M.settingsStatusSentence({ update: { version: '4.5.0', verdict: { kind: 'idle' } } }) === 'The Curator v4.5.0.', 'before a check, the running version alone (never "up to date" on a guess)');
  ok(M.settingsStatusSentence({}) === '', 'nothing read: nothing said');
  ok(M.updateClause({ version: '4.5.0', verdict: { kind: 'available', latest: '4.6.0' } }) === 'Update available — v4.6.0 (you have v4.5.0).', 'an update available');
  ok(M.updateClause({ version: '4.5.0', verdict: { kind: 'restart-required', onDisk: '4.6.0' } }) === 'Restart The Curator to finish the update to v4.6.0.', 'restart needed');
  ok(M.modelClause({ noKey: true }) === 'Add an API key to build your knowledge.', 'no key: says what to do');
  ok(M.modelClause({ modelLabel: 'Flash Lite 3.5', providerName: 'Gemini', fellBackTo: 'Flash 3.5' }) === 'Your knowledge builds on Flash 3.5 for now — Flash Lite 3.5 (Gemini) is not answering.', 'a fallback is said in the sentence');
  ok(M.agentsClause({ connected: 0 }) === 'No agent connected on this computer yet.' && M.agentsClause({ connected: 1, needYou: 1 }) === '1 agent connected on this computer, 1 needs you.', 'agents: none, one, and one needing you');
  ok(M.agentsClause({}) === '' && M.trashClause(0) === '' && M.trashClause(1) === '1 thing in the trash.', 'unknown agents and an empty trash say nothing');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§4 the quiet lines; the spending limits said in words (P5-D2)');
// ═══════════════════════════════════════════════════════════════════════════
{
  const defaults = { costCeilingTokens: 200000, semanticDupeMaxPairs: 500 };
  ok(M.limitWords({ costCeilingTokens: 200000, semanticDupeMaxPairs: 500, defaults }).length === 0, 'at the defaults: nothing to say');
  const w = M.limitWords({ costCeilingTokens: 150000, semanticDupeMaxPairs: 300, defaults });
  ok(w[0] === 'Duplicate scans stop at 150,000 tokens — your setting.' && w[1] === 'Duplicate scans send at most 300 pairs — your setting.', 'a non-default value is said, as the mockup says it', w.join(' | '));
  ok(M.limitWords({ costCeilingTokens: 150000 }).length === 0, 'with no defaults known, a value is never called "your setting"');
  const q = M.quietLine('providers', { nonDefault: w });
  for (const named of ['Test on your pages', 'every model', 'model lists', 'spending limits']) {
    ok(q.includes(named), 'the AI tab\'s quiet line NAMES the Pro-only "' + named + '"');
  }
  ok(q.endsWith('Duplicate scans send at most 300 pairs — your setting.'), 'and states every non-default value after it');
  ok(/Install for me/.test(M.quietLine('mcp')) && /Test all tools/.test(M.quietLine('mcp')) && /tool activity/.test(M.quietLine('mcp')), 'Agents\' quiet line names the install surface, Test all tools and tool activity');
  ok(P.renderQuietLine('x', true) === '' && /data-stg-act="pro-on"/.test(P.renderQuietLine('x', false)), 'the quiet line is Simple\'s, with Turn on Pro ›');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§5 the markup: kit parts only; the header in both modes');
// ═══════════════════════════════════════════════════════════════════════════
{
  const items = M.settingsTabItems({ trashCount: 2 });
  const simple = P.renderSettingsHeader({ pro: false, sentence: 'S.', items, tab: 'providers', strip: '<div id="strip">tiles</div>' });
  const pro = P.renderSettingsHeader({ pro: true, sentence: 'S.', items, tab: 'providers', strip: '<div id="strip">tiles</div>' });
  ok(/kit-op-kicker[\s\S]*Settings/.test(simple) && /<h1 class="kit-op-title">Settings<\/h1>/.test(simple), 'kicker and title');
  ok((simple.match(/role="tab"/g) || []).length === 5 && (pro.match(/role="tab"/g) || []).length === 5, 'five tabs in both modes');
  ok(/aria-selected="true"[^>]*data-kit-tab="providers"/.test(simple), 'the asked tab is selected');
  ok(/id="stg-guide-btn"/.test(simple) && /id="stg-guide-btn"/.test(pro), 'Show Setup is the header\'s action in both modes');
  ok(!simple.includes('id="strip"') && pro.includes('id="strip"'), 'the figure strip is Pro\'s');
  const panel = P.renderTabPanel('mcp', '<p>x</p>');
  ok(/role="tabpanel"[^>]*id="stt-panel-mcp"[^>]*aria-labelledby="stt-tab-mcp"/.test(panel), 'the panel is the tab\'s tabpanel');
  ok(/How this works/.test(panel) && /Whether your agents can reach your knowledge/.test(words(panel)), 'each tab opens with its sentence and How this works');
  // The kit guard: a stg- class is layout only.
  const all = SETTINGS + readFileSync(join(ROOT, 'src/public/next/views/settings/page.js'), 'utf8');
  const bad = [...new Set((all.match(/\bstg-[a-z-]+/g) || []).filter((c) => /(?:^|-)(?:row|chip|note|notice|table|fold|tab|tabs|badge|pill)$/.test(c)))];
  ok(bad.length === 0, 'no stg- class names a row, chip, note, table, fold or tab (they are the kit\'s)', bad.join(', '));
  const css = readFileSync(join(ROOT, 'src/public/next/views/settings.css'), 'utf8');
  const stgCss = css.slice(css.indexOf('THE OBJECT PAGE (v4.6.0'));
  ok(stgCss.length > 0 && !/\.kit-[a-z]/.test(stgCss), 'the stg- layout sheet restyles no kit- class');
  // Rows the page draws are kit rows, with ONE action.
  const pr = P.providerRowHtml({ id: 'gemini', name: 'Gemini', connected: true, keyTail: 'a91F' });
  ok(/kit-row/.test(pr) && /data-status="ready"/.test(pr) && /····a91F/.test(words(pr)) && (pr.match(/<button/g) || []).length === 1, 'a provider row: kit Row, Ready chip, masked key, ONE action');
  const off = P.providerRowHtml({ id: 'anthropic', name: 'Anthropic', connected: false, tagline: 'Claude models · one key' });
  ok(/data-status="off"/.test(off) && /Not connected/.test(words(off)) && /Add key/.test(words(off)), 'not connected: the Off chip says "Not connected" and the action is Add key');
  const ag = P.agentRowHtml({ id: 'codex', label: 'Codex', state: 'needs-you', meta: 'Its settings file needs a fix.' });
  ok(/data-status="needs-you"/.test(ag) && /data-mcpi-act="to-projects"/.test(ag) && />Fix</.test(ag), 'an agent that needs you: Needs you, and Fix opens the connect flow');
  ok(!/<button[^>]*data-mcpi-act/.test(P.agentRowHtml({ id: 'claude-code', label: 'Claude Code', state: 'ready' })), 'a ready agent has no action');
  const esc = P.providerRowHtml({ id: 'x', name: '<img src=x onerror=1>', connected: false });
  ok(!/<img/.test(esc), 'names are escaped');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§6 P5-D10: the prices are the ones Domain › Add and Ask say');
// ═══════════════════════════════════════════════════════════════════════════
{
  // The REAL messageCostUsd, cut out of views/chat.js with its helpers.
  const chatPrice = new Function(
    extract(CHAT, 'offerableEntries') + '\n' + extract(CHAT, 'resolveChatModel') + '\n'
    + extract(CHAT, 'messageUsageTokens') + '\n' + extract(CHAT, 'cacheMultipliers') + '\n'
    + extract(CHAT, 'messageCostUsd') + '\nreturn messageCostUsd;')();
  const entries = {
    gemini: [{ id: 'flat', input: 0.30, output: 2.50 }, { id: 'free', free: true, input: 0, output: 0 }, { id: 'unpriced' }],
    anthropic: [{ id: 'tiered', input: 1, output: 5, priceTierThresholdTokens: 10000, priceAbove: { input: 2, output: 10 }, cacheReadMultiplier: 0.05 },
      { id: 'cached', input: 3, output: 15 }],
    openrouter: [{ id: 'or', input: 0.1, output: 0.4 }],
  };
  const providers = Object.keys(entries);
  const usages = [
    { inputTokens: 1000, outputTokens: 300, cachedReadTokens: 0, cacheWriteTokens: 0 },
    { inputTokens: 22000, outputTokens: 800, cachedReadTokens: 0, cacheWriteTokens: 0 },
    { inputTokens: 9000, outputTokens: 100, cachedReadTokens: 2000, cacheWriteTokens: 500 },
    { inputTokens: 10000, outputTokens: 1, cachedReadTokens: 0, cacheWriteTokens: 0 },
  ];
  let checked = 0;
  const diffs = [];
  for (const p of providers) {
    for (const e of entries[p]) {
      for (const u of usages) {
        const a = chatPrice({ model: e.id, usage: u }, { offerable: entries, availableProviders: providers });
        const b = answerCostUsd(e, p, u);
        checked++;
        if (!(a === b || (a !== null && b !== null && Math.abs(a - b) < 1e-15))) diffs.push(p + '/' + e.id + ' ' + JSON.stringify(u) + ': chat ' + a + ' settings ' + b);
      }
    }
  }
  ok(diffs.length === 0 && checked === 24, 'shared/answer-price.js prices every answer EXACTLY as chat.js messageCostUsd (' + checked + ' cases: flat, tiered under/over, cached, per-model cache rate, free, unpriced)', diffs.join('\n'));
  const tiered = entries.anthropic[0];
  const r = typicalAnswerRange(tiered, (u) => answerCostUsd(tiered, 'anthropic', u));
  const rc = typicalAnswerRange(tiered, (u) => chatPrice({ model: 'tiered', usage: u }, { offerable: entries, availableProviders: providers }));
  ok(typicalRangeText(r) === typicalRangeText(rc) && /an answer$/.test(typicalRangeText(r)), 'so Ask\'s quiet-line range and Settings\' Ask row say the same words: "' + typicalRangeText(r) + '"');
  ok(r.high > 22000 / 1e6 * 1 + 800 / 1e6 * 5, 'a tiered model\'s high end is priced at its upper tier (never a flat rate)');
  // The typical article: ingest.js's own function and constant, exported.
  ok(/export \{ typicalCostWords, TYPICAL_ARTICLE_BYTES \};/.test(INGEST), 'ingest.js exports the run line\'s words and its 20 KB constant');
  const { typicalCostWords, TYPICAL_ARTICLE_BYTES } = await import('../src/public/next/views/ingest.js').catch(() => ({}));
  if (typicalCostWords) {
    ok(TYPICAL_ARTICLE_BYTES === 20 * 1024 && typicalCostWords({ usdLow: 0.04, usdHigh: 0.07 }) === 'about $0.04–$0.07 for a typical article', 'the words are Domain › Add\'s');
  } else {
    // ingest.js reaches the shell at import; the words are pinned through its source here and through the real page in test-settings-behaviour.js.
    const fn = new Function('formatUsdHonest', extract(INGEST, 'typicalCostWords') + '\nreturn typicalCostWords;');
    const { formatUsdHonest } = await import('../src/public/next/shared/format-usd.js');
    ok(fn(formatUsdHonest)({ usdLow: 0.04, usdHigh: 0.07 }) === 'about $0.04–$0.07 for a typical article', 'the words are Domain › Add\'s (its function, run)');
  }
  const settingsImports = /import \{ typicalCostWords, TYPICAL_ARTICLE_BYTES \} from '\.\/ingest\.js';/.test(SETTINGS)
    && /import \{ typicalAnswerRange, typicalRangeText \} from '\.\/chat\/model\.js';/.test(SETTINGS);
  ok(settingsImports, 'views/settings.js takes both from their owners (no second copy of either)');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§7 words that must be true');
// ═══════════════════════════════════════════════════════════════════════════
{
  ok(!/Today it opens more of the Projects page/.test(M.PRO_SWITCH_HINT) && /every page/.test(M.PRO_SWITCH_HINT) && /this computer/.test(M.PRO_SWITCH_HINT),
    'the Pro switch\'s hint says what Pro does across the app (the old "Projects page" line was false since v4.4.0)');
  ok(M.folderSentence([{ pageCount: 3527 }, { pageCount: 1070 }, { pageCount: 600 }, { pageCount: 5 }]) === '4 domains · 5,202 pages', 'the folder sentence');
  ok(M.folderSentence([{ pageCount: 1 }, { pageCount: null }]) === '2 domains', 'a domain whose count was not read: no page total (never a wrong one)');
  ok(M.folderSentence(null) === '', 'not read: nothing');
  ok(/is saved/.test(M.ghTokenSentence({ present: true })) && /No GitHub read-only token/.test(M.ghTokenSentence({ present: false })) && M.ghTokenSentence(null) === '', 'the token sentence: saved, not saved, not read');
  ok(M.checkChipKind('ok') === 'ready' && M.checkChipKind('warn') === 'needs-you' && M.checkChipKind('fail') === 'error' && M.checkChipKind('info') === null && M.checkChipKind('odd') === 'unknown', 'System check statuses in the closed chip vocabulary (D9); a reading (info) gets no chip (audit minor 4)');
  // Screen review 3: the Software update row states where you are.
  ok(M.updateStateLine({ version: '4.5.0' }).words === 'Not checked yet · running v4.5.0' && M.updateStateLine({ version: '4.5.0' }).kind === null,
    'update row, before a check: "Not checked yet · running v4.5.0", no chip', JSON.stringify(M.updateStateLine({ version: '4.5.0' })));
  const cur = M.updateStateLine({ version: '4.5.0', verdict: { kind: 'current' }, checkedAgo: '2 min ago' });
  ok(cur.kind === 'ready' && cur.words === 'You’re up to date · running v4.5.0 · checked 2 min ago', 'update row, up to date: the mockup\'s line with a Ready chip', JSON.stringify(cur));
  ok(M.updateStateLine({ version: '4.5.0', verdict: { kind: 'available', latest: '4.6.0' } }).kind === 'needs-you'
    && /Update available — v4\.6\.0 · running v4\.5\.0/.test(M.updateStateLine({ version: '4.5.0', verdict: { kind: 'available', latest: '4.6.0' } }).words), 'update row, an update: needs you, both versions');
  ok(M.updateStateLine({ version: '4.5.0', verdict: { kind: 'error' } }).kind === 'error' && M.updateStateLine({ checking: true }).kind === 'working', 'update row: a failed check is an error chip; a check in flight is Working');
  {
    const t = P.checksTableHtml([{ label: 'Installed version', status: 'info', detail: 'The Curator v4.6.0' }, { label: 'Git', status: 'ok', detail: 'git 2.47' }]);
    ok(!/Unknown/.test(t) && /Ready/.test(t) && /—/.test(t), 'Pro\'s System check table: no "Unknown" chip beside a reading', t.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 300));
  }
  ok(M.checksSimpleShows([{ status: 'ok' }, { status: 'warn' }, { status: 'fail' }, { status: 'info' }]).length === 2, 'Simple shows every check that failed or needs you');
  ok(M.installFactsLine({ form: 'Mac app', version: '4.5.0', onDisk: '4.5.0', updateStyle: 'download-installer' }) === 'Mac app · v4.5.0 on disk and running · updates from the releases page', 'the install\'s facts line');
  ok(M.simpleWarnWords('Its MCP entry needs attention: outdated.') === 'Its connection to The Curator needs attention: outdated.', 'an agent warning in the Simple words');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§8 P5-D11: the tray says Projects');
// ═══════════════════════════════════════════════════════════════════════════
{
  const menu = await import('../desktop/lib/tray-menu.js');
  ok(menu.WIN_LEAF_ACTION_LABELS[Object.keys(menu.WIN_LEAF_ACTION_LABELS)[0]] === 'Open Projects…', 'the Windows leaf says "Open Projects…"');
  const trayModel = await import('../desktop/lib/tray-model.js');
  const noop = () => {};
  let tpl = null;
  try {
    const m = trayModel.buildTrayModel({ ok: true, lastSave: null, scopes: [] }, { now: new Date('2026-11-29T12:00:00') });
    tpl = menu.buildTrayMenuTemplate(m, { onOpenScope: noop, onOpenMemory: noop, onOpenApp: noop, onOpenSettings: noop, onRowAction: noop });
  } catch (e) { tpl = null; console.log('    (tray build: ' + e.message + ')'); }
  const labels = tpl && typeof menu.flattenTrayMenu === 'function' ? menu.flattenTrayMenu(tpl).map((i) => i.label || '') : [];
  ok(labels.includes('Open Projects…'), 'the menu\'s open item says "Open Projects…"', labels.join(' | '));
  const desk = readFileSync(join(ROOT, 'desktop/main.js'), 'utf8') + readFileSync(join(ROOT, 'desktop/lib/tray-menu.js'), 'utf8') + readFileSync(join(ROOT, 'desktop/lib/tray-model.js'), 'utf8');
  ok(!/'[^'\n]*Project Context[^'\n]*'/.test(desk), 'no string the desktop app shows says "Project Context"');
}

console.log(`\n${fail ? '✗' : '✓'} test-settings-page: ${pass} passed, ${fail} failed`);
process.exitCode = fail ? 1 : 0;
