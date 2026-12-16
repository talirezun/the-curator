#!/usr/bin/env node
/**
 * test-shared-brain-page.js — OFFLINE. The Domain page's Shared Brain TAB, its
 * MODEL and its MARKUP (v4.7.0, CONTRACT-sharedbrain-v470): views/shared-brain/
 * model.js and page.js run in plain Node, in both modes, plus the server's
 * typical-price module (src/brain/sharedbrain-estimate.js, P5-D9).
 *
 *   §1 the role, the pending reading, the ONE status sentence (only from data
 *      the tab reads; the owner's "just created" case word for word)
 *   §2 the "Next steps" checklist: each step ticks from REAL state, ✓ then the
 *      number, it leaves when all are done, admin vs member, Simple's step 3
 *      runs Run synthesis in both modes (owner, 2026-11-29), a local-folder brain has no invite step
 *   §3 the D9 price: a RANGE through the app's tier-aware pricer, never a flat
 *      rate; the confirm always says it spends credits; synthesis is priced
 *      per conflicting pair, never as a run total; the stated assumption is
 *      checked against a fresh measurement of the demo workspace
 *   §4 words: no internal id in Simple, "group" never "cohort", a member is a
 *      display name or "you"
 *   §5 the page: kit parts only (an sbp- class never names a row, chip, note,
 *      table or fold; no kit- rule in the tab's stylesheet), the checklist's
 *      markup, the shown-once token in both modes, escaping
 *
 * The REAL tab render (views/shared.js gathering its state into these) is
 * scripts/test-shared-brain-behaviour.js; the browser is
 * scripts/e2e-shared-brain.mjs (LIVE_LOCAL).
 */
import './test-helpers/format-globals.js';
import { readFileSync, readdirSync, mkdtempSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { parseHtml, textOf } from './test-helpers/pro-guard.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const M = await import('../src/public/next/views/shared-brain/model.js');
const P = await import('../src/public/next/views/shared-brain/page.js');
const E = await import('../src/brain/sharedbrain-estimate.js');
const { priceUsageUsd } = await import('../src/brain/llm.js');
const { buildDeltaPrompt } = await import('../src/brain/sharedbrain-delta.js');
const { CHARS_PER_TOKEN } = await import('../src/brain/ingest-queue.js');

let pass = 0;
let fail = 0;
function ok(cond, name, detail) {
  if (cond) { pass++; console.log('  ✓ ' + name); } else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '\n      ' + String(detail).slice(0, 900) : '')); }
}
const section = (t) => console.log('\n' + t);
const words = (h) => textOf(parseHtml(String(h))).replace(/\s+/g, ' ').trim();
const NOW = Date.parse('2026-11-29T12:00:00Z');
const ago = (h) => new Date(NOW - h * 3600 * 1000).toISOString();

const adminNew = {
  id: 'c1', label: 'Silver Harbor', storage_type: 'github', github_repo_owner: 'acme', github_repo_name: 'silver',
  local_domains: ['articles'], shared_brain_slug: 'silver', has_admin_token: true, read_only: false,
  pending_pages: 33, pending_retry_pages: 0, permanent_skip: [], last_push_at: null, last_pull_at: null, last_synthesis_at: null,
  fellow_id: 'bf356d1e-0000-4000-8000-000000000000',
};
const member = { ...adminNew, id: 'c2', has_admin_token: false, pending_pages: 0, last_push_at: ago(30), last_contribution_at: ago(30), last_pull_at: ago(72) };
const readOnly = { ...member, id: 'c3', read_only: true, local_domains: [] };

// ═════════════════════════════════════════════════════════════════════════
section('§1 the role, the pending reading, the ONE status sentence');
ok(M.roleOf(adminNew) === 'admin' && M.roleOf(member) === 'member' && M.roleOf(readOnly) === 'read-only', 'role from has_admin_token / read_only');
ok(M.roleOf({ admin_token: 'sbat_xxxxxxxx…' }) === 'member', 'CONTROL: a masked admin_token alone is never read as admin (has_admin_token is the one signal)');
ok(M.pendingOf({ pending_pages: null }).pending === null, 'pending null = could not be counted, never 0');
ok(M.pendingOf({ pending_pages: 3, pending_retry_pages: 9 }).retry === 3, 'retries are a subset: capped at the pending count');
{
  const s = M.statusSentence({ conn: adminNew, mirrorPages: null }, NOW);
  ok(s === 'You have 33 pages ready to send. You have not combined yet, so the shared wiki is empty until you do.',
    'the owner\'s new brain: "You have 33 pages ready to send. …synthesis…empty"', s);
}
ok(M.statusSentence({ conn: { ...adminNew, pending_pages: null } }, NOW).startsWith('The pages waiting to be sent could not be counted.'),
  'pending unknown is said, never "nothing to send"');
ok(M.statusSentence({ conn: member, mirrorPages: 418 }, NOW) === 'Everything you wrote has been sent. The shared wiki has 418 pages, updated 3 days ago.',
  'a member who pushed and updated', M.statusSentence({ conn: member, mirrorPages: 418 }, NOW));
ok(M.statusSentence({ conn: { ...member, last_pull_at: null, last_push_at: null, last_contribution_at: null } }, NOW)
  === 'There is nothing to send yet. You have not got the group’s pages yet.', 'a member who has done nothing yet');
ok(/^You read this brain; you do not send pages to it\./.test(M.statusSentence({ conn: readOnly }, NOW)), 'a read-only member');
ok(/^This is the group’s shared wiki, read-only on this computer\. The shared wiki has 12 pages/.test(M.statusSentence({ conn: member, mirrorPages: 12, onMirror: true }, NOW)),
  'the read-only copy\'s own page');
ok(!/synthesis/.test(M.statusSentence({ conn: { ...adminNew, last_synthesis_at: ago(5) }, mirrorPages: null }, NOW)),
  'CONTROL: once a synthesis ran, the sentence stops saying it has not');

// ═════════════════════════════════════════════════════════════════════════
section('§2 the Next steps checklist');
{
  const s = M.nextSteps({ conn: adminNew, invited: false, pro: false });
  ok(Array.isArray(s) && s.map((x) => x.key).join() === 'send,invite,synth,pull', 'admin: Send · Invite · Run a synthesis · Get updates', s && s.map((x) => x.key).join());
  ok(s.every((x, i) => x.n === i + 1 && !x.done && x.action), 'nothing done: numbered 1–4, each with its action');
  // v4.7.0 pre-audit: RETIRED by name — "Simple: step 3 says Run synthesis is
  // in Pro and offers Turn on Pro › (P5-D7)" and "Pro: step 3 runs the
  // synthesis confirm": the owner decided (2026-11-29) that Run synthesis is
  // the admin's in BOTH modes.
  const p = M.nextSteps({ conn: adminNew, invited: false, pro: true });
  ok(s[2].action.label === 'Combine…' && s[2].action.attrs['data-sb-action'] === 'synthesize-open' && !/in Pro/.test(s[2].line)
    && JSON.stringify(p[2]) === JSON.stringify(s[2]),
    'owner decision: step 3 runs the synthesis confirm in BOTH modes, the same step in Simple and Pro');
  // REVIEW-screen-v470 item 3: a real GitHub brain ALWAYS shows the Invite
  // step, at 2, in either mode, whatever else is done (until it is ticked).
  for (const extra of [{}, { last_push_at: ago(1) }, { last_push_at: ago(2), last_synthesis_at: ago(1) }, { last_pull_at: ago(1) }]) {
    for (const pro of [false, true]) {
      const st = M.nextSteps({ conn: { ...adminNew, ...extra }, invited: false, pro });
      ok(Array.isArray(st) && st[1] && st[1].key === 'invite' && st[1].n === 2 && !st[1].done && st[1].action && st[1].action.attrs['data-sb-act'] === 'invite-helper',
        'a GitHub admin brain shows Invite your group at step 2 (' + (pro ? 'Pro' : 'Simple') + ', ' + (Object.keys(extra).join('+') || 'new') + ')');
    }
  }
  // Fix round, audit M1: RETIRED by name — "a push ticks step 1
  // (last_push_at), and it loses its action". `last_push_at` is the scan
  // watermark: it advances on a push that sent nothing.
  const pushed = M.nextSteps({ conn: { ...adminNew, last_contribution_at: ago(1) }, invited: false });
  ok(pushed[0].done && pushed[0].action === null && !pushed[1].done, 'a written contribution (last_contribution_at) ticks step 1, and it loses its action');
  const watermarkOnly = M.nextSteps({ conn: { ...adminNew, last_push_at: ago(1) }, invited: false });
  ok(!watermarkOnly[0].done && watermarkOnly[0].action, 'M1: a push that sent nothing (last_push_at only) does NOT tick step 1');
  ok(M.statusSentence({ conn: { ...adminNew, pending_pages: 0, last_push_at: ago(1) } }, NOW).startsWith('There is nothing to send yet.'),
    'M1: …nor say "Everything you wrote has been sent."');
  ok(M.hasPushed({ last_contribution_at: ago(1) }) && !M.hasPushed({ last_push_at: ago(1) }), 'hasPushed reads last_contribution_at only');
  ok(M.nextSteps({ conn: adminNew, invited: true })[1].done, 'the invite mark ticks step 2');
  // Fix round, minor 5: RETIRED by name — "more than one member ticks step 2
  // too; the admin alone does not" (the member count is Pro-only, so Simple
  // and Pro disagreed). views/shared.js now REMEMBERS a group of more than one
  // as the same mark.
  ok(!M.nextSteps({ conn: adminNew, members: 3 })[1].done, 'minor 5: the model ticks step 2 from the stored mark only (a member count alone does not)');
  ok(M.nextSteps({ conn: { ...adminNew, last_synthesis_at: ago(1) } })[2].done, 'last_synthesis_at ticks step 3');
  // Fix round, minor 9: RETIRED by name — "last_pull_at ticks step 4".
  ok(M.nextSteps({ conn: { ...adminNew, last_pull_at: ago(1) }, mirrorPages: 12 })[3].done, 'a pull that brought pages ticks step 4');
  const empty = M.nextSteps({ conn: { ...adminNew, last_pull_at: ago(1) }, mirrorPages: 0 });
  ok(!empty[3].done && /The shared wiki was empty when you got updates\. Get updates again after you combine the sends\./.test(empty[3].line),
    'minor 9: a pull of an EMPTY collective leaves step 4 open, and says why');
  ok(!M.nextSteps({ conn: { ...adminNew, last_pull_at: ago(3), last_synthesis_at: ago(1) } })[3].done
    && M.nextSteps({ conn: { ...adminNew, last_pull_at: ago(1), last_synthesis_at: ago(3) } })[3].done,
    'minor 9: page count unknown — an admin\'s pull counts only after their synthesis');
  ok(/after the admin combines the sends/.test(M.nextSteps({ conn: { ...member, last_pull_at: ago(1) }, mirrorPages: 0 })[1].line), '…a member is told to wait for the admin');
  ok(M.nextSteps({ conn: { ...adminNew, last_contribution_at: ago(3), last_synthesis_at: ago(2), last_pull_at: ago(1) }, invited: true, mirrorPages: 4 }) === null,
    'every step done: the checklist leaves');
  const none = M.nextSteps({ conn: { ...adminNew, pending_pages: 0 } });
  ok(none[0].action.attrs['aria-disabled'] === 'true' && /nothing to send yet/.test(none[0].line),
    'minor 1: nothing waiting — step 1\'s Send… cannot run (aria-disabled) and says why');
  ok(!M.nextSteps({ conn: adminNew })[0].action.attrs['aria-disabled'], 'CONTROL: with pages waiting, Send… runs');
  const m = M.nextSteps({ conn: { ...member, last_pull_at: null } });
  ok(m.map((x) => x.key).join() === 'send,pull' && m[0].done && !m[1].done, 'member: Send · Get updates');
  ok(M.nextSteps({ conn: readOnly }) === null, 'a read-only member has no checklist (its one task is the Get updates row)');
  ok(M.nextSteps({ conn: { ...adminNew, storage_type: 'local' } }).map((x) => x.key).join() === 'send,synth,pull',
    'a local-folder brain has no invite step (an invite code is a GitHub repository\'s)');
  const html = P.checklistHtml(pushed);
  ok(/<span class="sbp-step-num" aria-hidden="true">✓<\/span>/.test(html) && /<span class="sbp-step-num" aria-hidden="true">2<\/span>/.test(html),
    'the markup: ✓ for a done step, the number for the rest');
  ok(/<span class="visually-hidden"> — done<\/span>/.test(html), 'a done step says so to a screen reader');
  ok((html.match(/data-never-pro/g) || []).length === 4, 'every step is never-hide (both modes draw it)');
}
{
  const h = M.inviteHelp(adminNew);
  ok(h.collaborators && h.collaborators.url === 'https://github.com/acme/silver/settings/access', 'the invite helper links the repo\'s GitHub Collaborators page');
  ok(h.tokenCases.length === 2 && /fine-grained/.test(h.tokenCases[0].what) && /classic token with the repo scope/.test(h.tokenCases[1].what)
    && /every private repository/.test(h.tokenCases[1].what), 'the token advice (v4.5.1 Amendment 2): both cases, the classic token\'s breadth said');
  const ih = P.inviteHelperHtml(h, { connId: 'c1', inviteToken: 'sbi_<x>' });
  ok(/sbi_&lt;x&gt;/.test(ih) && !/sbi_<x>/.test(ih), 'the invite code is escaped');
  ok(/It is not your admin code/.test(words(ih)) && !/sbat_/.test(ih), 'owner 2026-11-30: the helper says the invite code is not the admin code, and shows no admin code');
  ok(/data-sb-act="invite-copy"/.test(ih) && /Copy invite code/.test(words(ih)), '…with Copy invite code');
  ok(/aria-busy="true"/.test(P.inviteHelperHtml(h, { connId: 'c1' })), '…and says it is getting the token until it is there');
  const caution = P.inviteHelperHtml(h, { connId: 'c1', inviteToken: 'sbi_x', cautionHtml: '<p class="CAUTION">default terms</p>' });
  ok(/class="CAUTION"/.test(caution), '…and carries the default-terms caution when there is one');
  ok(M.inviteRow().title === 'Invite someone' && M.inviteRow().action === 'Invite…', 'the permanent row: "Invite someone", Invite…');
  ok(/href="https:\/\/github\.com\/settings\/tokens\/new\?[^"]*scopes=repo/.test(ih) && /href="https:\/\/github\.com\/settings\/personal-access-tokens\/new\?[^"]*expires_in=365/.test(ih) && /target="_blank" rel="noopener"/.test(ih), 'GitHub links open outside, noopener');
}

// ═════════════════════════════════════════════════════════════════════════
section('§3 the D9 price');
{
  ok(M.rangeText(0.01495, 0.08625) === 'about $0.015–$0.086', 'rangeText: "about $0.015–$0.086"', M.rangeText(0.01495, 0.08625));
  ok(M.rangeText(0.002, 0.002) === 'about $0.002', 'one figure when both ends read alike');
  const priced = { model: 'gemini-3.5-flash-lite', modelLabel: 'Flash Lite 3.5', push: { usdLow: 0.02, usdHigh: 0.12, pages: 33 }, resolve: { usd: 0.0005 } };
  for (const [label, est] of [['priced', priced], ['unpriced', { modelLabel: 'X', push: null }], ['loading', 'loading'], ['error', { error: 'boom' }], ['needs-key', { needsKey: true }]]) {
    ok(/spends API credits/.test(M.pushCostLine(est, 33)), 'the Send row says Send spends API credits (' + label + ')', M.pushCostLine(est, 33));
    const c = M.pushConfirmWords({ conn: adminNew, estimate: est });
    ok(/spends API credits/.test(c.line) && /Nothing has been sent yet\.$/.test(c.line), 'the confirm says it spends credits and nothing was sent yet (' + label + ')', c.line);
  }
  ok(/about \$0\.020–\$0\.12 for 33 pages/.test(M.pushCostLine(priced, 33)), 'priced: the range for the pages waiting', M.pushCostLine(priced, 33));
  ok(M.pushConfirmWords({ conn: adminNew, estimate: priced, nameOf: (d) => d === 'articles' ? 'Articles' : d }).question === 'Send 33 pages from Articles?',
    'the confirm asks with the domain\'s display name');
  ok(/which is free/.test(M.pushCostLine({ free: true, modelLabel: 'Free one' }, 3)), 'a free model says free');
  const sc = M.synthCostWords(priced);
  ok(/about \$0\.0005 for each such pair/.test(sc) && /not known until it runs/.test(sc), 'synthesis: priced per conflicting pair, and says the count is unknown', sc);
  ok(!/\$0\.0[0-9]*–/.test(sc), 'CONTROL: synthesis never shows a run total range');
}
{
  // The server: one call per page through priceUsageUsd (calls: 1), tier-aware.
  const fake = E.estimateSharedBrain({ pages: 10 }, { describe: () => ({ model: 'claude-haiku-5-5', modelLabel: 'Haiku 5.5', costNote: 'priced' }) });
  const per = priceUsageUsd('claude-haiku-5-5', { inputTokens: 500, outputTokens: 200, cachedReadTokens: 0, cacheWriteTokens: 0, calls: 1 });
  ok(fake.push && Math.abs(fake.push.perPageLow - Math.round(per * 1e6) / 1e6) < 1e-9 && Math.abs(fake.push.usdLow - Math.round(10 * per * 1e6) / 1e6) < 1e-6,
    'a TIERED model is priced per call with priceUsageUsd (calls: 1) and multiplied by the pages', JSON.stringify(fake.push));
  const flat = priceUsageUsd('claude-haiku-5-5', { inputTokens: 500, outputTokens: 200, cachedReadTokens: 0, cacheWriteTokens: 0 });
  ok(flat !== per, 'CONTROL: the same usage WITHOUT calls: 1 prices differently (the upper tier) — so the per-call form is what is read');
  const seen = [];
  E.estimateSharedBrain({ pages: 3 }, { describe: () => ({ model: 'm', modelLabel: 'M' }), price: (m, u) => { seen.push(u); return 0.001; } });
  ok(seen.length === 3 && seen[0] === E.SB_PUSH_PAGE_RANGE.low && seen[1] === E.SB_PUSH_PAGE_RANGE.high && seen[2] === E.SB_RESOLVE_CALL,
    'the estimator prices exactly the stated low and high per-page usages and the one resolve call');
  ok(E.estimateSharedBrain({ pages: 3 }, { describe: () => ({ needsKey: true }) }).needsKey === true, 'no key: says so, no figure');
  const unp = E.estimateSharedBrain({ pages: 3 }, { describe: () => ({ model: 'x', modelLabel: 'X' }), price: () => null });
  ok(unp.push === null && unp.costNote === 'price-not-published', 'an unpublished price: no figure, never $0');
  const free = E.estimateSharedBrain({ pages: 3 }, { describe: () => ({ model: 'f', modelLabel: 'F', free: true }) });
  ok(free.free && free.push.usdHigh === 0, 'a free model: $0, said as free');
  ok(E.estimateSharedBrain({ pages: -4 }, { describe: () => ({ model: 'x' }), price: () => 1 }).push.pages === 0, 'a bad page count is 0, never negative');
}
{
  // The stated assumption, re-measured: build the demo workspace and run the
  // REAL buildDeltaPrompt over every page (no model call).
  const dir = mkdtempSync(join(os.tmpdir(), 'curator-sb-d9-'));
  try {
    execFileSync(process.execPath, [join(ROOT, 'scripts', 'demo-domain.mjs'), join(dir, 'd'), '--now', '2026-11-29T12:00:00Z'], { stdio: 'ignore' });
    const toks = { n: [], u: [] };
    for (const dom of readdirSync(join(dir, 'd'))) {
      for (const t of ['entities', 'concepts', 'summaries']) {
        let files = [];
        try { files = readdirSync(join(dir, 'd', dom, 'wiki', t)); } catch { continue; }
        for (const f of files.filter((x) => x.endsWith('.md'))) {
          const c = readFileSync(join(dir, 'd', dom, 'wiki', t, f), 'utf8');
          const n = buildDeltaPrompt(t + '/' + f, t, c, null, true);
          const u = buildDeltaPrompt(t + '/' + f, t, c, c, false);
          toks.n.push((n.system.length + n.user.length) / CHARS_PER_TOKEN);
          toks.u.push((u.system.length + u.user.length) / CHARS_PER_TOKEN);
        }
      }
    }
    toks.n.sort((a, b) => a - b); toks.u.sort((a, b) => a - b);
    const med = toks.n[Math.floor((toks.n.length - 1) / 2)];
    ok(toks.n.length >= 20, 'the demo workspace was measured (' + toks.n.length + ' pages)');
    ok(Math.abs(E.SB_PUSH_PAGE_RANGE.low.inputTokens - med) / med < 0.15,
      'the LOW end (' + E.SB_PUSH_PAGE_RANGE.low.inputTokens + ' in) is the demo\'s median new-page prompt (' + Math.round(med) + ')');
    ok(E.SB_PUSH_PAGE_RANGE.high.inputTokens > toks.u[toks.u.length - 1] * 4,
      'the HIGH end (' + E.SB_PUSH_PAGE_RANGE.high.inputTokens + ') is far above the demo\'s largest UPDATED page (' + Math.round(toks.u[toks.u.length - 1]) + '): it is the stated 8 KB assumption, not the demo');
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

// ═════════════════════════════════════════════════════════════════════════
section('§4 words');
{
  ok(M.memberName({ fellow_id: 'x', display_name: 'River' }, 'y') === 'River', 'a member is their display name');
  ok(M.memberName({ fellow_id: 'x', short_id: '3f9a2c' }, 'y') === 'Unnamed member', 'no name: "Unnamed member", never the id');
  ok(M.memberName({ fellow_id: 'y', display_name: 'Ada' }, 'y') === 'you', 'yourself: "you"');
  const rows = M.memberRows([{ fellow_id: 'y', pages: 3, short_id: 'aaaa' }, { fellow_id: 'z', pages: 1, short_id: 'bbbb' }], 'y', NOW);
  ok(rows[0].share === 75 && rows[1].share === 25 && rows[0].self, 'shares are each member\'s distinct pages over the sum');
  const all = [M.whatLeaves(adminNew).line, M.statusSentence({ conn: adminNew }, NOW), M.leaveRow().meta, M.ADMIN_SIMPLE_LINE,
    ...M.nextSteps({ conn: adminNew }).map((s) => s.title + ' ' + s.line), M.emptyWords({ enabled: false }).line, M.emptyWords({ enabled: true }).line,
    M.pushConfirmWords({ conn: adminNew, estimate: 'loading' }).line, M.synthCostWords('loading'), M.leaveConfirmWords('shared-silver')].join(' ');
  ok(!M.SIMPLE_FORBIDDEN.some((re) => re.test(all)), 'no "fellow", no "cohort" in the tab\'s own words', all.match(/fellow|cohort/gi));
  ok(!/bf356d1e/.test(all), 'no internal id in any sentence the tab composes');
  ok(/never your sources, and never your other domains/.test(M.whatLeaves(adminNew).line), 'What leaves says never your sources and never your other domains');
  ok(M.whatLeaves(adminNew).meta === '' && (M.whatLeaves(adminNew).line.match(/never your sources/g) || []).length === 1,
    'What leaves this computer is said ONCE: no meta line repeating the sentence (REVIEW-screen-v470 item 1)');
  // Owner decision 2026-11-30: RETIRED by name — "the Simple admin sentence
  // no longer names Run synthesis (it is a Simple row now)" (it named the
  // invite token's details as Pro's).
  ok(M.ADMIN_SIMPLE_LINE === 'You are this brain’s admin. Rotating the admin code and removing a member are in Pro.',
    'the Simple admin sentence, the owner\'s words (2026-11-30): rotate and remove are Pro\'s; inviting is not named as Pro\'s');
}

// ═════════════════════════════════════════════════════════════════════════
section('§5 the page: kit parts only');
{
  const dir = join(ROOT, 'src/public/next/views/shared-brain');
  // By WORD (a dash-separated segment): "sbp-grow" and "sbp-eyebrow" are not
  // rows; "sbp-row" or "sbp-note-x" would be.
  const KIT_WORDS = new Set(['row', 'chip', 'pill', 'badge', 'tag', 'note', 'notice', 'warn', 'alert', 'table', 'cell', 'th', 'td', 'fold', 'summary', 'details', 'status', 'dot', 'tab']);
  const FORBIDDEN = { test: (c) => c.split('-').slice(1).some((w) => KIT_WORDS.has(w)) };
  const own = new Set();
  for (const f of readdirSync(dir)) for (const m of readFileSync(join(dir, f), 'utf8').matchAll(/\bsbp-[a-z0-9-]+/g)) own.add(m[0]);
  const bad = [...own].filter((c) => FORBIDDEN.test(c));
  ok(own.size > 20 && bad.length === 0, 'no sbp- class names a row, chip, notice, table, fold, tab or status (' + own.size + ' checked)', bad.join(', '));
  const css = readFileSync(join(dir, 'shared-brain.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  ok(!/\.kit-/.test(css), 'the tab\'s stylesheet restyles no kit- class');
  const html = readFileSync(join(dir, 'page.js'), 'utf8');
  ok(/from '\.\.\/\.\.\/shared\/row\.js'/.test(html) && /from '\.\.\/\.\.\/shared\/notice\.js'/.test(html) && /from '\.\.\/\.\.\/shared\/table\.js'/.test(html),
    'page.js draws from the kit\'s row, notice and table');
  const once = P.shownTokenHtml({ value: 'sbat_<b>x</b>', brain: 'Silver' });
  ok(/data-never-pro/.test(once) && /role="alert"/.test(once) && /sbat_&lt;b&gt;x&lt;\/b&gt;/.test(once), 'the shown-once token: never-hide, an alert, escaped');
  ok(/data-sb-action="token-copy"/.test(once) && /data-sb-action="token-hide"/.test(once), '…with Copy and "I\'ve stored it — hide" on the actions the view already wires');
  const keyed = P.shownTokenHtml({ value: 'sbat_x', keyCopy: 'c1:token-copy', keyHide: 'c1:token-hide' });
  ok(/data-sb-action="token-copy" data-sb-key="c1:token-copy"/.test(keyed) && /data-sb-key="c1:token-hide"/.test(keyed), 'minor 2: both carry focus keys');
  const mh = P.membersHtml({ connId: 'c1', state: 'ready', revoke: true, rows: [{ id: 'm0', fellowId: 'f-1', name: 'River', pages: 1, share: 100, lastText: 'now', lastSort: 1 }] });
  ok(/data-sb-revoke-member="f-1" data-sb-key="c1:revoke-f-1"/.test(mh), 'M4: a member\'s Revoke… carries its focus key');
  // Audit M5 (c4): link() refuses any scheme but https (it is private; pinned through the parts that call it).
  const js = P.identityRow({ name: 'x', roleWords: 'admin', toSend: 0, repo: { label: 'acme/x', url: 'javascript:alert(1)' } });
  ok(!/href=/.test(js) && /acme\/x/.test(js), 'c4: a javascript: URL is never a link (the label stays, as text)');
  const http = P.inviteHelperHtml({ ...M.inviteHelp(adminNew), collaborators: { label: 'C', url: 'http://evil.example', line: 'l' } }, { connId: 'c1' });
  ok(!/href="http:/.test(http), 'c4: …nor an http: one');
  ok(/href="https:\/\/github\.com\/acme\/x"/.test(P.identityRow({ name: 'x', roleWords: 'admin', toSend: 0, repo: { label: 'acme/x', url: 'https://github.com/acme/x' } })), 'CONTROL: an https URL is a link');
  const rw = M.emptyWords({ enabled: true });
  const ready = P.sharedTabHtml({ pro: false, state: 'ready', blocks: [], words: rw });
  ok(/Another group\?/.test(words(ready)) && /data-sb-act="join"/.test(ready) && /data-sb-act="start"/.test(ready),
    'minor 6: Simple, a domain already in a brain — Join and Start, quietly');
  ok(!/Another group/.test(P.sharedTabHtml({ pro: true, state: 'ready', blocks: [], words: rw, brains: [] })), '…Pro has them under Your shared brains instead');
  const id = P.identityRow({ name: 'A<b>', roleWords: 'admin', toSend: 33, repo: { label: 'acme/silver', url: 'https://github.com/acme/silver' } });
  ok(/A&lt;b&gt;/.test(id) && /33 to send/.test(id) && /data-status="needs-you"/.test(id), 'identity row: the name escaped, the "N to send" chip from the closed vocabulary');
  ok(!/to send/.test(P.identityRow({ name: 'x', roleWords: 'member', toSend: 0 })), 'nothing to send: no chip');
  ok(/class="kit-row kit-row-wrap"/.test(P.itemHtml({ key: 'leaves', title: 'What leaves this computer' })), 'minor 8: a tab row\'s title wraps (kit row `wrap`), never cut off at 375 px');
  const conf = P.confirmHtml({ question: 'Send?', line: 'It spends.', go: { label: 'Send', attrs: { 'data-sb-action': 'push-confirm' } }, cancel: { label: 'Cancel', attrs: { 'data-sb-action': 'push-cancel' } } });
  ok(/data-never-pro/.test(conf) && /btn-primary" data-sb-action="push-confirm"/.test(conf), 'a confirm is never-hide, its go button primary');
  const danger = P.confirmHtml({ question: 'Leave?', line: 'x', danger: true, go: { label: 'Leave', attrs: {} }, cancel: { label: 'Cancel', attrs: {} } });
  ok(!/btn-primary/.test(danger), 'a destructive confirm (Leave) has no primary button');
  const w = M.emptyWords({ enabled: false });
  const simpleEmpty = P.sharedTabHtml({ pro: false, state: 'empty', emptyWords: w });
  const proEmpty = P.sharedTabHtml({ pro: true, state: 'empty', emptyWords: w });
  ok(/Turn on Shared Brain and join…/.test(words(simpleEmpty)) && /id="sbp-join"/.test(simpleEmpty), 'the empty tab, flag off: "Turn on Shared Brain and join…"');
  ok(/class="sbp-textbtn" id="sbp-start"/.test(simpleEmpty) && /btn-xs btn-secondary" id="sbp-start"/.test(proEmpty),
    'Start: a quiet second action in Simple, a button in Pro (both reachable)');
  ok((simpleEmpty.match(/btn-primary/g) || []).length === 1, 'one primary: Join');
  ok(/data-sb-mode="simple"/.test(simpleEmpty) && /data-sb-mode="pro"/.test(proEmpty), 'the root says which layout it is');
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
