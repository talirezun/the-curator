#!/usr/bin/env node
// scripts/test-home-who.js — OFFLINE (v4.24.0): Pro's Home, "Who is working where" (views/home/pictures/), back from
// v4.22.0 with its own tests (test-presence-view.js there), over the contract's response shapes (fixtures/presence-v412, -v418).
//
//   §1 "in use now" only from `inUseNow`; §2 another computer: only what its saves prove; §3 the chat app is one quiet line;
//   §4 "used" a call, "saved" a save; §5 names are text; §13 tasks, the Orchestrator, the one motion (once, from a real
//   event, none with reduced motion or on a hidden page); §14 the one door, other people, the ways to travel;
//   §15 (v4.24.0) every place is a door to the thing itself; the backup's age stands in its box.

import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseHtml, textOf } from './test-helpers/pro-guard.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const BASE = await import('../src/public/next/views/home/model.js');
const HM = { ...BASE, ...await import('../src/public/next/views/home/pictures/who-model.js') };
const BS = await import('../src/public/next/views/home/backup-state.js');
const { WAITING_FOR_GITHUB } = await import('../src/public/next/shared/words.js');
const HP = await import('../src/public/next/views/home/pictures/who.js');

let pass = 0;
let fail = 0;
function ok(c, label, detail) {
  if (c) { pass++; console.log('  ✓ ' + label); } else { fail++; console.log('  ✗ ' + label + (detail !== undefined ? ' — ' + JSON.stringify(detail).slice(0, 400) : '')); }
}
const FX = join(ROOT, 'scripts/fixtures/presence-v412');
const load = (f) => JSON.parse(readFileSync(join(FX, f), 'utf8'));
const PRES = load('presence.json');
const NOW = Date.parse(PRES.now);
const text = (h) => textOf(parseHtml(h)).replace(/\s+/g, ' ');
const clone = (x) => JSON.parse(JSON.stringify(x));
const homeHtml = (p, pro) => HP.whoHtml(HM.whoModel(p, { now: NOW }), { pro });
const nodes = (h) => h.split('<article').slice(1).map((x) => '<article' + x.split('</article>')[0] + '</article>');

// ── §1 "in use now" only from inUseNow ─────────────────────────────────────
console.log('\n§1 "in use now" — only from inUseNow');
{
  const m = HM.whoModel(PRES, { now: NOW });
  ok(m.chips.filter((c) => c.live).map((c) => c.id).join() === 'codex', 'Codex (inUseNow) is the one live chip, and it is first', m.chips.map((c) => c.id + ':' + c.live));
  const h = homeHtml(PRES, false);
  // v4.26.0: the legend moved behind the section's ⓘ (home.presence); no legend under the picture.
  ok((text(h).match(/in use now/g) || []).length === 1, 'the rows say "in use now" once', text(h));
  ok(!/hm-pc-legend|data-pc-legend/.test(h) && /data-explainer="home\.presence"/.test(h),
    'no legend under the picture — its words stand behind the section ⓘ (home.presence)', h.slice(-300));
  const p2 = clone(PRES);
  p2.here.forEach((x) => { x.inUseNow = false; x.inUse = true; });
  ok(!/in use now/.test(text(homeHtml(p2, false))), 'in use (14 days) but no call within 10 min → never "in use now"');
  const p3 = clone(PRES);
  p3.here.find((x) => x.id === 'claude-desktop').inUseNow = true;
  ok(!HM.whoModel(p3, { now: NOW }).chips.find((c) => c.id === 'claude-desktop').live, 'a chat app is never drawn "in use now" (C-13: its own word)');
}

// ── §2 another computer: saves only ────────────────────────────────────────
console.log('\n§2 another computer says only what its saves prove');
{
  const h = homeHtml(PRES, false);
  const other = nodes(h).find((n) => /MacBook Pro/.test(n));
  ok(!!other, 'the MacBook Pro has its node');
  const t = text(other);
  // RETIRED BY NAME (v4.13.0, N-5 / words.js AS_OF_BACKUP): "as of its last backup, ‹age›" and "saved ‹project› ‹age›".
  ok(/as of its backup 20 min ago/.test(t), '"as of its backup 20 min ago"', t);
  ok(/Claude Code exhibit-site last save 25 min ago/.test(t) && /class="hw-o1"[^>]*>[\s\S]*?exhibit-site[\s\S]*?<\/span>[\s\S]*?last save 25 min ago/.test(other), 'its one save: "exhibit-site" on line 1, "last save 25 min ago" on line 2 (its own age, because the head says another)', t);
  // RETIRED BY NAME (v4.12.0 integration, screen note C6): 'the honesty line is on the node' (prose).
  ok(/data-explainer="home\.other-computer"/.test(other) && /we only know what they saved — not their setup/.test(t) && !/hm-pc-honest/.test(other),
    'the honesty is the node\u2019s ⓘ (home.other-computer), not a prose line');
  ok(!/\b(used|in use|Resumes|connected|Connected|skills|Skills|Instructions|instructions|Ready|Set up later)\b/.test(t), 'no setup or use fact about another computer', t);
}

// ── §3 the chat app ───────────────────────────────────────────────────────
console.log('\n§3 a chat app: on Home with its own word, never in the grid');
{
  const t = text(homeHtml(PRES, false));
  // RETIRED BY NAME (v4.13.0, m1 / N-6): "asked your notes ‹age› · a chat app".
  ok(/Claude app its chat: last searched your brain 40 min ago/.test(t), 'Home: "Claude app · its chat: last searched your brain 40 min ago"', t);
}

// ── §4 used / saved never swapped ─────────────────────────────────────────
console.log('\n§4 "used" means a call, "saved" a save — never swapped');
{
  const m = HM.whoModel(PRES, { now: NOW });
  for (const c of m.chips) {
    const src = PRES.here.find((x) => x.id === c.id);
    for (const w of [c.line, c.used]) if (/\bused\b/.test(w)) ok(src && src.kind === 'harness' && !!src.lastUsedAt, c.label + ': "used" stands on a call here (' + w + ')');
    ok(!/\bsaved\b/.test(c.line + ' ' + c.used), c.label + ': a chip on this computer never says "saved" for a call');
  }
  for (const o of m.others) for (const s of o.saves) {
    const src = PRES.others.find((x) => x.name === o.name).saves.find((x) => x.label === s.label);
    ok(!!src && /(^| · )last save /.test(s.line) && !/\bused\b/.test(s.line), o.name + ' · ' + s.label + ': "last save" stands on a save');
  }
}

// ── §5 untrusted names ────────────────────────────────────────────────────
console.log('\n§5 another computer\'s name is escaped everywhere');
{
  const evil = '<img src=x onerror=alert(1)>';
  const p = clone(PRES);
  p.others[0].name = evil;
  const h = homeHtml(p, true);
  ok(!/<img/.test(h) && h.includes('&lt;img src=x onerror=alert(1)&gt;'), 'Home presence escapes it');
}

// ── §13 v4.18.0 ALIVE (contract §6, §7, §8; pictures 01, 01b, 01c) ─────────
// Over the §6 presence shape (scripts/fixtures/presence-v418): each agent's
// task line, the ONE Orchestrator tag, "kept in step", the Needs-you row per
// orchestrated project, and the ONE motion — only from a real event, once,
// and under reduced motion no token and no offset-path at all.
console.log('\n§13 v4.18.0 — task lines, the Orchestrator tag, kept in step, the one motion');
{
  const FX8 = join(ROOT, 'scripts/fixtures/presence-v418');
  const P8 = JSON.parse(readFileSync(join(FX8, 'presence.json'), 'utf8'));
  const N8 = JSON.parse(readFileSync(join(FX8, 'needs-tasks.json'), 'utf8'));
  const NOW8 = Date.parse(P8.now);
  const S = await import('../src/public/next/shared/status.js');
  const W = await import('../src/public/next/shared/words.js');
  const m = HM.whoModel(P8, { now: NOW8 });
  const h = HP.whoHtml(m, { backup: BS.backupState({ sync: { configured: true, repoUrl: 'https://github.com/demo/knowledge-folder', lastSync: P8.now, changesCount: 0, auto: { enabled: true } }, connection: m.connection, now: NOW8 }) });
  const chipText = (agent) => { const i = h.indexOf('data-pc-agent="' + agent + '"'); const li = h.slice(h.lastIndexOf('<li', i), h.indexOf('</li>', i)); return text(li); };

  // Task lines.
  ok(/T-004 Results page In progress/.test(chipText('codex/macbook-pro-862f5b')), 'a chip here draws its task: shape + id + title + state word', chipText('codex/macbook-pro-862f5b'));
  ok(/T-006 reviewing Filter chips In review/.test(chipText('claude-code/macbook-pro-862f5b')), 'a reviewer\'s line reads "reviewing ‹title›" only because the server says `as: review`', chipText('claude-code/macbook-pro-862f5b'));
  ok(/T-005 Rate limit for search Blocked · asks you/.test(chipText('antigravity/mac-mini-4b1e')), 'another computer\'s save carries its task too; Blocked says it asks you', chipText('antigravity/mac-mini-4b1e'));
  ok(!/T-001/.test(h), 'a chat app never draws a task line (it is not an agent on a task)');
  // Each of the seven states: its word is the glossary's, its kind is the one the closed vocabulary files it under.
  const states = Object.keys(HM.TASK_MARK);
  ok(states.join() === 'todo,in-progress,in-review,merged,blocked,canceled,done', 'seven task states, the wire values of §1.1 (done: v4.22.0)', states);
  for (const st of states) {
    const t = HM.taskLineOf({ id: 'T-010', title: 'X', state: st });
    const word = st === 'blocked' ? 'Blocked' : t.word;
    const filed = st === 'blocked' ? S.NEEDS_REASONS.includes('Blocked') : (S.MARKER_WORDS[t.kind] || []).includes(word);
    ok(W.TASK_STATES.includes(word) && filed && HP.taskHtml(t).includes('data-k="' + t.kind + '"'), st + ' → ' + t.kind + ' "' + word + '" (glossary word, filed under its marker kind)');
  }
  ok(HM.taskLineOf({ id: 'T-1', title: 'x', state: 'in-progress' }) === null && HM.taskLineOf({ id: 'T-010', title: 'x', state: 'building' }) === null && HM.taskLineOf(null) === null,
    'a task the Spec could not hold (bad id, unknown state) draws no line — never a guess');
  ok(!/<script/i.test(HP.taskHtml(HM.taskLineOf({ id: 'T-011', title: '<script>alert(1)</script>', state: 'todo' }))), 'a task title is another agent\'s words: escaped');

  // The ONE Orchestrator tag.
  const tags = (h.match(/data-pc-orch="1"/g) || []).length;
  ok(tags === 1 && /Claude Code Orchestrator/.test(chipText('claude-code/macbook-pro-862f5b')), 'ONE Orchestrator tag, on the orchestrator\'s row (never on the chat app that claims it)', tags);
  ok(/class="hm-pc-tag hm-pc-orch"/.test(h) && !/kit-mk[^"]*"[^>]*data-pc-orch/.test(h), 'the tag is the neutral "this computer" tag part — never a marker, never a colour');
  const p0 = clone(P8); p0.here.forEach((x) => { x.role = null; });
  ok(!/data-pc-orch/.test(HP.whoHtml(HM.whoModel(p0, { now: NOW8 }), {})), 'no orchestrator → no tag (workers wear none)');
  const p1 = clone(PRES);
  ok(!/hm-pc-task|data-pc-orch|has-tasks/.test(HP.whoHtml(HM.whoModel(p1, { now: NOW }), {})), 'a v4.17 presence reading (no role, no task) draws exactly as before: no line, no tag');

  // In use now + kept in step.
  ok(m.chips.filter((c) => c.live).length === 2 && (h.match(/hm-pc-agent is-live/g) || []).length === 2, 'in use now: the two chips the reading says (the ring rides .is-live only)');
  const mini = nodes(h).find((x) => /Mac mini/.test(x));
  // v4.19.0 (contract §9.1): RETIRED BY NAME '"kept in step · 1 min ago" on the computer', 'the aside … say kept in step' and
  // '"kept in step · every 2 min"': a computer says its last change, the connection its last check, and the line at the right is gone.
  ok(/last change 1 min ago/.test(text(mini)) && !/kept in step/.test(text(mini)) && /hm-pc-instep/.test(mini), 'the other computer reads "last change 1 min ago", never "kept in step"', text(mini));
  ok(/Your backup All backed up/.test(text(h)) && /in step/.test(text(h)) && /GitHub · demo\/knowledge-folder\. Kept in step · checked 1 min ago\./.test(text(h)) && !/every 2 min|this computer: live/.test(text(h)), 'your backup\'s card says the state and its tooltip says the connection: "Kept in step · checked 1 min ago."', text(h).slice(0, 300));
  const pb = clone(P8); pb.others[0].route = 'backup'; pb.lane = { on: false, backupConnected: true };
  { const tb = text(HP.whoHtml(HM.whoModel(pb, { now: NOW8 }), {}));
    ok(/Mac mini as of its backup 3 hr ago/.test(tb) && !/kept in step|last change/.test(tb), 'the lane off → "as of its backup 3 hr ago" (retired: "as of its newest save")', tb.slice(0, 300)); }
  ok(!/hm-pc-legend|data-pc-legend/.test(h) && !/hm-pc-legend|data-pc-legend/.test(HP.whoHtml(HM.whoModel(PRES, { now: NOW }), {})) && !/hm-pc-legend|data-pc-legend/.test(HP.whoWait()),
    'v4.26.0: no legend under the picture (with or without orchestration, and in whoWait)');
  ok(HM.aliveSentence(m) === 'Four agents are working on project ticket-search', 'the sentence above the map: "Four agents are working on project ticket-search"', HM.aliveSentence(m));
  ok(HM.aliveSentence(HM.whoModel(PRES, { now: NOW })) === null, 'no orchestration → no such sentence (Home keeps today\'s)');
  // v4.19.0 (C2): the first sentence says where the agents are, from the map's own rows; never "working".
  { const ch = (n) => Array.from({ length: n }, (_, i) => ({ chat: false, label: 'a' + i }));
    const oc = (...ns) => ns.map((n) => ({ saves: Array.from({ length: n }, () => ({})) }));
    const W = (chips, others, people = []) => HM.whereSentence({ chips, others, people });
    ok(W(ch(2), oc(1, 1)) === 'Two agents here, two on your other computers', 'two here, two on two other computers', W(ch(2), oc(1, 1)));
    ok(W(ch(1), oc(1)) === 'One agent here, one on your other computer', 'one and one, one other computer', W(ch(1), oc(1)));
    ok(W(ch(2), []) === 'Two agents here', 'no other computer: only here');
    ok(W(ch(1), oc(0)) === 'One agent here, none seen on your other computer', 'another computer, nothing seen there');
    ok(W([], oc(1, 1)) === 'No agent here, two on your other computers', 'none here, two there');
    ok(W([], []) === 'No agent here yet', 'none anywhere');
    ok(W([{ chat: true }], []) === 'No agent here yet', 'the chat app alone is not an agent row');
    ok(W(ch(1), oc(1), [{}, {}]) === 'One agent here, one on your other computer, and two other people on your Team projects', 'people on Team projects', W(ch(1), oc(1), [{}, {}]));
    ok(HM.whereSentence(null) === 'Where your agents are is not known yet', 'not read yet');
    ok(!/work|needs? you|backed up/.test(W(ch(2), oc(1, 1), [{}])), 'never says working, a count of needs or the backup'); }
  { const sy = { configured: true, repoUrl: 'https://github.com/you/my-brain.git', changesCount: 0, needsCount: 0, lastSync: new Date(NOW - 12 * 6e4).toISOString() };
    ok(HM.backupLinkModel(sy, NOW).when === 'backed up 12 min ago', 'the Your backup box says the backup time', HM.backupLinkModel(sy, NOW));
    // v4.24.0: the chip that said it beside the header is gone, so the box says what waits, too.
    ok(HM.backupLinkModel({ ...sy, changesCount: 3 }, NOW).when === 'last backup 12 min ago · 3 changes waiting' && !/backed up/.test(HM.backupLinkModel({ ...sy, needsUnknown: true }, NOW).when) && HM.backupLinkModel({ configured: false }) === null, '★ changes waiting, or needs that could not be read: never "backed up"'); }

  // The ONE motion: only from a real event, once.
  const plan = HM.motionPlan(m, {});
  ok(plan.length === 1 && plan[0].kind === 'travel' && plan[0].id === 'T-006' && plan[0].lane === true && plan[0].from.where === 'install:4b1e00' && plan[0].to.where === 'here',
    'a task-moved event 30 s old → ONE travel, OpenCode (Mac mini) → Claude Code here, through your backup; the 11-min-old one is past the window', plan);
  const seen = new Set(plan.map((s) => s.key));
  ok(HM.motionPlan(m, { seen }).length === 0, 'played once: the same event never travels again (no timer re-plays it)');
  const pn = clone(P8); delete pn.events;
  ok(HM.motionPlan(HM.whoModel(pn, { now: NOW8 }), {}).length === 0 && HM.motionPlan(HM.whoModel(pn, { now: NOW8 + 30000 }), {}).length === 0, 'no event → no motion, at any time (never invented)');
  const pf = clone(P8); pf.events.push({ kind: 'task-moved', at: P8.now, from: 'someone/else', to: 'nobody/here', id: 'T-099' }, { kind: 'idle', at: P8.now });
  ok(HM.motionPlan(HM.whoModel(pf, { now: NOW8 }), {}).filter((s) => s.kind === 'travel').length === 1, 'an event naming agents not drawn, or of an unknown kind, never travels');
  const pr = HM.motionPlan(m, { reduced: true });
  ok(pr.length === 1 && pr.every((s) => s.kind === 'update'), 'reduced motion: the plan has NO travel step, only the end state', pr);

  // Reduced motion in the CSS: no old token, a still ring, no offset-path animation.
  const css = readFileSync(join(ROOT, 'src/public/next/views/home/pictures/pictures.css'), 'utf8');
  const red = (css.match(/@media \(prefers-reduced-motion: reduce\) \{[^]*?\n\}/g) || []).join('\n');
  ok(!/\.hm-pc-token/.test(css) && /\.hm-pc-task\.is-landed/.test(red) && !/is-live[^}]*animation/.test(css), 'pictures.css under reduced motion: no old token, landed line fades, the ring is still always (v4.26.0)', red.slice(0, 300));
  // (outline-offset is the live ring's breath, not a motion path — v4.18.0 gate.)
  ok(!/offset-path|offset-distance|hm-pc-travel/.test(red) && !/@keyframes[^{]*\{[^}]*(?<!outline-)offset/.test(css), 'pictures.css under reduced motion animates no offset-path');
  ok(/@keyframes x \{ to \{ offset-distance: 100%; \} \}/.test('@keyframes x { to { offset-distance: 100%; } }') && /@keyframes[^{]*\{[^}]*(?<!outline-)offset/.test('@keyframes x { to { offset-distance: 100%; } }'), '…the cross-check: that regex still catches an offset-distance keyframe');
  // v4.18.0 gate (e2e-setup-wide "Home beside wide Setup: .hm-pc-mono scrollWidth 31>26"): the live
  // ring never overflows the 26 px tile's box — no negative inset, no transform; it is an outline.
  const ring = (css.match(/\.hm-pc-agent\.is-live \.hm-pc-mono::after \{[^}]*\}/) || [''])[0];
  ok(/outline:/.test(ring) && /inset: 0;/.test(ring) && !/inset: -/.test(ring) && !/transform|scale/.test(ring), 'the live ring is an outline on the tile (no negative inset, no transform): it never counts as the mono tile\'s overflow', ring);

  // Reduced motion & hidden window in the DOM: who-flow.js playWho + shared/live-flow.js flow layer.
  const made = [];
  const fakeEl = (cls, attrs = {}, kids = [], rect = { l: 0, t: 0, w: 100, h: 20 }) => {
    const el = {
      className: cls, cls: new Set(cls.split(' ').filter(Boolean)), attrs, kids, parent: null, style: {}, isConnected: true, offsetParent: {}, clientLeft: 0, clientTop: 0,
      classList: {
        add: (c) => el.cls.add(c),
        remove: (c) => el.cls.delete(c),
        toggle: (c, v) => (v ? el.cls.add(c) : el.cls.delete(c)),
        contains: (c) => el.cls.has(c),
      },
      getAttribute: (k) => (k in attrs ? attrs[k] : null),
      setAttribute: (k, v) => { attrs[k] = String(v); },
      getBoundingClientRect: () => ({ left: rect.l, top: rect.t, right: rect.l + rect.w, bottom: rect.t + rect.h, width: rect.w, height: rect.h }),
      getClientRects: () => [1],
      appendChild: (c) => { kids.push(c); made.push(c); return c; },
      remove: () => {},
      animate: (kf, opts) => { el.kfs = (el.kfs || []).concat([kf]); el.kf = kf; el.opts = opts; return { finished: Promise.resolve(), cancel() {} }; },
      closest: () => null,
      querySelector: (q) => el.querySelectorAll(q)[0] || null,
      querySelectorAll: (q) => {
        const all = []; const walk = (n) => { for (const k of n.kids || []) { all.push(k); walk(k); } }; walk(el);
        const want = q.replace(':scope > ', '').trim().split(' ').pop();
        const a1 = /^\[([\w-]+)\]$/.exec(want);
        if (a1) return all.filter((n) => n.attrs && a1[1] in n.attrs);
        const p1 = /^path\.([\w-]+)$/.exec(want);
        if (p1) return all.filter((n) => n.attrs && n.attrs.tag === 'path' && n.cls.has(p1[1]));
        const m1 = /^\.([\w-]+)(?:\[([\w-]+)="([^"]*)"\])?$/.exec(want);
        if (!m1) return [];
        return all.filter((n) => n.cls && n.cls.has(m1[1]) && (!m1[2] || n.attrs[m1[2]] === m1[3]));
      },
    };
    return el;
  };
  const makeFlowMap = () => {
    const taskLine = fakeEl('hm-pc-task', { 'data-task': 'T-006', 'data-k': 'waiting' });
    const ccRow = fakeEl('hm-pc-agent', { 'data-hw': 'a:claude-code', 'data-pc-agent': 'claude-code/macbook-pro-862f5b' }, [taskLine]);
    const pathEl = fakeEl('kl-line', { tag: 'path', 'data-line': 'a:claude-code', d: 'M100 10C150 10 150 10 200 10' });
    const linesEl = fakeEl('kl-lines', {}, [pathEl]);
    const signsEl = fakeEl('kl-signs', {}, []);
    const layer = fakeEl('kl-flow', {}, [linesEl, signsEl], { l: 0, t: 0, w: 800, h: 300 });
    return fakeEl('hm-pc-map hw-map', {}, [layer, ccRow], { l: 0, t: 0, w: 800, h: 300 });
  };
  const story = { key: 'task:claude-code|T-006', steps: [{ line: 'a:claude-code', back: true, label: 'T-006' }], slide: 'a:claude-code' };
  globalThis.document = { hidden: false, visibilityState: 'visible', documentElement: {}, createElement: (t) => fakeEl('', { tag: t }) };
  globalThis.window = globalThis;
  globalThis.getComputedStyle = () => ({ getPropertyValue: () => '' });
  const WF = await import('../src/public/next/views/home/pictures/who-flow.js');
  const MO = await import('../src/public/next/views/home/pictures/motion.js');
  globalThis.matchMedia = () => ({ matches: false });
  made.length = 0;
  await WF.playWho(makeFlowMap(), [story]);
  const signNormal = made.filter((x) => x.className === 'kl-sign');
  ok(signNormal.length === 1 && Array.isArray(signNormal[0].kfs[0]) && /^path\('M/.test(signNormal[0].kfs[0][0].offsetPath || '') && signNormal[0].opts.duration === 1500, 'normal motion: one sign on the flow layer, travelling an offset-path for 1.5 s (the cross-check that the fake can make one)', signNormal.map((x) => x.kfs));
  globalThis.matchMedia = (q) => ({ matches: /prefers-reduced-motion: reduce/.test(q) });
  made.length = 0;
  await WF.playWho(makeFlowMap(), [story]);
  ok(made.filter((x) => x.className === 'kl-sign').length === 0 && !made.some((x) => x.kf), 'reduced motion: playWho makes NO travelling sign and sets NO offset-path', made.map((x) => x.className));
  globalThis.document = { hidden: true, visibilityState: 'hidden', documentElement: {}, createElement: (t) => fakeEl('', { tag: t }) };
  globalThis.matchMedia = () => ({ matches: false });
  made.length = 0;
  await WF.playWho(makeFlowMap(), [story]);
  ok(made.filter((x) => x.className === 'kl-sign').length === 0 && !made.some((x) => x.kf), 'a hidden page plays nothing (travel stops when Home is not visible)');
  delete globalThis.document; delete globalThis.matchMedia; delete globalThis.getComputedStyle;
  // B5: a wire starts on the box's own edge; a card lower than the box is reached through the gap, never from the air
  const bx = (l, t, w, h) => ({ l, t, r: l + w, b: t + h, cx: l + w / 2, cy: t + h / 2, w, h });
  const box0 = bx(0, 0, 100, 60);
  const level = MO.edge(box0, bx(200, 10, 100, 60)); const low = MO.edge(box0, bx(200, 200, 100, 60));
  const startY = Number(/^M\S+ (\S+)/.exec(low)[1]);
  ok(/^M100 30 H200$/.test(level) && startY >= 8 && startY <= 52 && / V212 H200$/.test(low) && /H150 V/.test(low), '★ B5: level boxes: one straight wire; a card below the box: starts inside the box edge, bends in the gap', { level, low });
}

// ── §14 v4.19.0 (contract §9; pictures 01, 09): the one door, other people, the ways to travel ──
console.log('\n§14 v4.19.0 — the one door, other people, one node per way to travel');
{
  const { arrivals } = await import('../src/public/next/shared/arrivals.js');
  const W = await import('../src/public/next/shared/words.js');
  const N = Date.parse('2026-12-15T10:00:00.000Z');
  const ago = (min) => new Date(N - min * 60000).toISOString();
  const task = (id, title, state, from = null) => ({ project: 'ticket-search', id, title, state, as: 'build', from });
  const sv = (id, label, min, o = {}) => ({ harnessId: id, label, at: ago(min), domain: 'work', project: 'ticket-search', ...o });
  const base = { ok: true, now: ago(0), thisComputer: { name: 'MacBook Pro' }, hereIdle: [], events: [],
    here: [{ id: 'claude-code', label: 'Claude Code', kind: 'harness', state: 'in-use-now', inUseNow: true, lastUsedAt: ago(1), lastReadAt: ago(2), project: { project: 'ticket-search' }, agent: 'claude-code/mbp', role: null, task: null }],
    others: [{ key: 'm', name: 'Mac mini', named: true, sentAt: ago(9), backupAt: ago(1200), saves: [sv('opencode', 'OpenCode', 9, { agent: 'opencode/mini' })] }] };
  const OFF = { on: false, trouble: null, backupConnected: true };
  const ON = { on: true, trouble: null, sentAt: ago(3), checkedAt: ago(1), arrivedAt: ago(9), backupConnected: true };
  const draw = (p, o = {}) => {
    const m = HM.whoModel(o.teams ? { ...p, teams: o.teams } : p, { now: N });
    return HP.whoHtml(m, {
      backup: BS.backupState({ sync: { configured: true, repoUrl: 'https://github.com/demo/knowledge-folder', lastSync: ago(3), changesCount: 0, auto: { enabled: true } }, connection: m.connection, now: N }),
      pro: o.pro,
    });
  };
  const doors = (h) => [...h.matchAll(/<button[^>]*data-setup-door="([^"]*)"/g)].map((x) => JSON.parse(x[1].replace(/&quot;/g, '"')));
  const nodeOf = (h, name) => nodes(h).find((n) => n.includes('>' + name + '</strong>')) || '';

  // v4.24.0: used here before is "used earlier"; "Set up later" stays for one never used (the map called the same agent connected).
  { const m = HM.whoModel({ ...base, lane: OFF, hereIdle: [{ id: 'opencode', label: 'OpenCode', state: 'set-up-later', lastUsedAt: ago(30000) }, { id: 'cursor', label: 'Cursor', state: 'set-up-later', lastUsedAt: null }] }, { now: N });
    ok(/^\+1 more, used earlier · OpenCode$/.test(m.moreLine) && /Set up later here: Cursor$/.test(m.idleLine), '★ an agent used here before is not "Set up later"', [m.moreLine, m.idleLine]); }

  // The one door: Backup connected, another computer known, the lane off.
  const h0 = draw({ ...base, lane: OFF });
  ok(doors(h0).length === 1 && JSON.stringify(doors(h0)[0]) === JSON.stringify({ section: 'backup', item: 'backup', flow: 'lane' }) && text(h0).includes('Handoffs travel only when you back up.') && text(h0).includes(W.HOME_WORDS.door), '★ off: the card tooltip says why, and its foot holds the one door to the lane’s card in Setup', text(h0));
  ok(doors(draw({ ...base, lane: { ...OFF, backupConnected: false } })).length === 0, 'Backup not connected: no door');
  ok(doors(draw({ ...base, others: [], lane: OFF })).length === 0 && !/Your backup/.test(text(HP.whoHtml(HM.whoModel({ ...base, others: [], lane: { ...OFF, backupConnected: false } }, { now: N }), {}))), 'one computer: no lane door; without backup connected, no Your backup box');
  ok(doors(draw({ ...base, lane: ON })).length === 0, 'the lane on: no door');
  // Three lines that are gone, in every state of the connection.
  for (const [k, lane] of Object.entries({ off: OFF, on: ON, waiting: { ...ON, arrivedAt: null }, quiet: { ...ON, checkedAt: ago(50) }, stopped: { ...ON, trouble: 'paused' } })) for (const pro of [false, true]) {
    const p = clone({ ...base, lane }); p.others[0].savesWaiting = 2;
    const t = text(draw(p, { pro }));
    ok(!/this computer: live|newer handoff|every 2 min/.test(t) && !/hm-sec-aside/.test(draw(p, { pro })), k + (pro ? ' (Pro)' : '') + ': none of the three removed lines');
  }
  ok(text(nodeOf(draw({ ...base, lane: ON }), 'Mac mini')).includes(W.LAST_CHECK_HOW) && !text(nodeOf(h0, 'Mac mini')).includes(W.LAST_CHECK_HOW), 'the lane on: another computer’s ⓘ says when its changes come; off, they come with its backup');
  // Every state: the card’s words and tooltip follow arrivals()’ own.
  const say = (lane) => text(draw({ ...base, lane }));
  ok(say(ON).includes('in step') && say(ON).includes('Kept in step · checked 1 min ago.') && say(ON).includes('Mac mini last change 9 min ago'), 'in step: the card says in step, the tooltip its check, the computer its last change');
  const w = say({ ...ON, arrivedAt: null });
  ok(w.includes('in step: waiting') && w.includes('On · sent 3 min ago · nothing has arrived yet.') && !/kept in step/i.test(w), '★ nothing has arrived yet: never "kept in step", not in the legend either', w);
  ok(say({ ...ON, checkedAt: ago(50) }).includes('in step: waiting') && say({ ...ON, checkedAt: ago(50) }).includes('Kept in step · last checked 50 min ago.'), 'an old check says waiting on the card and its age in the tooltip');
  // Stopped: ONE need, with the one press; the card says Handoffs stopped and where to act, never "All backed up".
  const stop = { ...base, lane: { ...ON, trouble: 'paused' } };
  const need = HM.homeNeeds({ presence: stop, now: N });
  ok(need.length === 1 && need[0].detail === W.LANE_TROUBLE.paused.simple && need[0].fix.door.flow === 'lane' && text(draw(stop)).includes('Handoffs stopped') && text(draw(stop)).includes('see Needs you') && !text(draw(stop)).includes('All backed up'), 'stopped: one Needs-you row says why and opens the lane’s card; the card says Handoffs stopped and never All backed up', need);
  ok(HM.homeNeeds({ presence: { ...base, lane: ON }, now: N }).length === 0 && HM.homeNeeds({ presence: { ...base, lane: { ...ON, checkedAt: ago(50) } }, now: N }).length === 0, 'in step or merely quiet: no need');
  // A computer nobody named.
  const un = clone({ ...base, lane: OFF }); un.others.push({ key: 'u', name: 'Unnamed computer', named: false, backupAt: ago(4320), saves: [sv('codex', 'Codex', 4320)] });
  ok(/Unnamed computer as of its backup 3 days ago/.test(text(draw(un))) && text(nodeOf(draw(un), 'Unnamed computer')).includes('Open The Curator there to name it.') && !/to name it/.test(text(nodeOf(draw(un), 'Mac mini'))), 'an unnamed computer says what to do about it; a named one does not');
  // This computer: the newer of its last save and its last read; never a missing save.
  const line = (o) => HM.whoModel({ ...base, here: [{ ...base.here[0], ...o }] }, { now: N }).chips[0].line;
  ok(line({}) === 'ticket-search · last read 2 min ago' && line({ lastSavedAt: ago(1) }) === 'ticket-search · last save 1 min ago' && line({ lastSavedAt: null, lastReadAt: undefined }) === 'ticket-search', 'last read or last save, the newer; nothing about a save that is missing');
  ok(line({ state: 'used', inUseNow: false, lastUsedAt: ago(60), lastReadAt: ago(60) }) === 'ticket-search', 'a read as old as "used 1 hr ago" is not said twice');
  // The answer is kept (a minute by the server, longer by Home, which paints its last one first): its own `now` stands still, the person's clock does not.
  const back = (m) => new Date(Date.now() - m * 60000 - 1000).toISOString();
  const kept = { ...base, now: back(30), here: [{ ...base.here[0], state: 'used', inUseNow: false, lastUsedAt: back(90), lastSavedAt: back(40), lastReadAt: undefined }] };
  ok(/last save 40 min ago/.test(HM.whoModel(kept).chips[0].line), '★ an answer kept for 30 minutes: ages are counted from now, not from when it was made', HM.whoModel(kept).chips[0].line);

  // Other people.
  const people = [{ person: 200, name: 'Ben Ito', asOf: ago(14), confirmation: 'confirmed', saves: [sv('codex', 'Codex', 20, { computer: 'ThinkPad', task: task('T-009', 'Highlight matches', 'in-progress') })] },
    { person: 300, name: 'Cara Lund', asOf: ago(4320), confirmation: 'waiting', saves: [sv('antigravity', 'Antigravity', 4320, { computer: 'Studio PC' })] },
    { person: 400, name: 'dan-demo', asOf: null, confirmation: 'never', saves: [] }];
  const teams = [{ domain: 'work', project: 'ticket-search', brain: { id: 'c1', label: 'Platform team' }, repo: 'acme-demo/platform-brain', checkedAt: ago(1) }];
  const P9 = { ...base, lane: ON, people };
  const h9 = draw(P9, { teams }); const t9 = text(h9);
  const routes = h9.split(/<div class="hw-route"[^>]*>/).slice(1);
  ok(routes.length === 2 && /Your backup/.test(text(routes[0])) && /Mac mini/.test(text(routes[0])) && !/Ben Ito/.test(text(routes[0])) && text(routes[1]).includes('Shared Brain “Platform team” your team’s tasks come and go here GitHub · acme-demo/platform-brain checked 1 min ago') && /Ben Ito[^]*Cara Lund/.test(text(routes[1])) && !/Mac mini/.test(text(routes[1])), '★ one node per way to travel, each beside what travels on it', routes.map(text));
  ok(t9.includes('Ben Ito as of their last update, 14 min ago') && /Codex ticket-search · ThinkPad T-009 Highlight matches In progress/.test(t9) && !/(Ben|Cara)[^.]{0,60}(live|in use now|kept in step)/.test(t9), '★ a person is as of their last update, never live, never in step', t9);
  ok(t9.includes('as of their last update, 3 days ago · waiting for GitHub to confirm'), 'a copy GitHub has not confirmed yet: the last confirmed one, said quietly');
  const dan = nodeOf(h9, 'dan-demo');
  ok(text(dan).trim() === 'dan-demo ' + WAITING_FOR_GITHUB && !/data-tx-info|hm-pc-empty|hm-pc-agents/.test(dan), 'never confirmed (owner C3): the name and Setup\'s own words under it, nothing else', text(dan));
  ok(text(nodeOf(draw(P9, { teams, pro: true }), 'dan-demo')).includes(WAITING_FOR_GITHUB), 'the same in Pro');
  ok((t9.match(/waiting for GitHub to confirm/g) || []).length === 2, 'said once for each person it is true of (Cara in her head, Dan under his name)');
  ok(/GitHub · acme-demo\/platform-brain/.test(t9), 'the repository is named (this page is Pro’s)');
  ok(HM.aliveSentence(HM.whoModel({ ...P9, teams }, { now: N })) === 'Three people work on project ticket-search', 'the sentence counts you and the people who saved there', HM.aliveSentence(HM.whoModel({ ...P9, teams }, { now: N })));
  ok(HM.homeNeeds({ presence: P9, now: N }).length === 0, 'people waiting for GitHub are never a need');
  // The same words as the widget’s list.
  const heard = arrivals({ lane: ON, computers: base.others, people, now: N }).others;
  ok(heard.every((x) => text(nodeOf(h9, x.name)).includes((x.name + ' ' + x.words).trim())), 'every head is arrivals()’ own words', heard);
  // Two Shared Brains, and a project whose Shared Brain is not known.
  const two = { ...P9, people: [people[0], { ...people[1], saves: [{ ...people[1].saves[0], project: 'docs-site' }] }] };
  const m2 = HM.whoModel({ ...two, teams: [...teams, { domain: 'work', project: 'docs-site', brain: { id: 'c2', label: 'Docs' }, repo: 'a/b', checkedAt: null }] }, { now: N });
  ok(m2.teamRoutes.length === 2 && m2.teamRoutes[1].title === 'Shared Brain “Docs”' && m2.teamRoutes[1].checked === '' && m2.teamRoutes[1].people[0].name === 'Cara Lund', 'two Shared Brains: two nodes; a check that never was is not invented', m2.teamRoutes);
  ok(HM.whoModel(P9, { now: N }).teamRoutes[0].known === false && !/data-pc-team/.test(draw(P9)) && /Ben Ito/.test(text(draw(P9))), 'the Shared Brain could not be read: the people stay, no node is guessed');
  ok(draw({ ...base, lane: OFF, people: [] }) === draw({ ...base, lane: OFF }) && !/hw-team|data-pc-team|data-person/.test(h0), '★ no Team project: byte for byte the same map');
  // Another person’s text is text.
  const evil = '<img src=x onerror=alert(1)>';
  const hx = draw({ ...P9, people: [{ ...people[0], name: evil, saves: [{ ...people[0].saves[0], label: evil, computer: evil, project: evil, task: { ...task('T-009', evil, 'in-progress') } }] }] }, { teams: [{ ...teams[0], brain: { id: 'c1', label: evil } }], pro: true });
  ok(!/<img/.test(hx) && (hx.match(/&lt;img/g) || []).length >= 5, 'a name, agent, computer, project, task title and Shared Brain are escaped');
  // A question on a task somebody else plans is theirs to answer.
  ok(HM.taskLineOf(task('T-1', 'x', 'blocked')) === null && /asks you/.test(HM.taskLineOf(task('T-010', 'x', 'blocked')).word) && HM.taskLineOf(task('T-010', 'x', 'blocked', { person: 100, name: 'Ana Kos' })).word === 'Blocked', '"asks you" only when you plan');
  // Motion: a real event of a person travels by the team’s node; nothing is invented for one who is not drawn.
  const ev = (from, to, kind = 'task-moved') => ({ kind, at: ago(0.5), from, to, id: 'T-009' });
  const plan = (e, o) => HM.motionPlan(HM.whoModel({ ...P9, teams, events: [e] }, { now: N }), o);
  ok(plan(ev('u200:codex@1a2b3c4d', 'claude-code/mbp'))[0].from.where === 'person:200' && plan(ev('u200:codex@1a2b3c4d', 'claude-code/mbp'))[0].kind === 'travel', 'Ben’s report: from his node to the agent here');
  ok(plan(ev('u999:codex@1a2b3c4d', 'claude-code/mbp', 'arrived'))[0].kind === 'update' && plan(ev('u400', 'claude-code/mbp'))[0].kind === 'update', '★ a person who is not drawn, or not confirmed, sends nothing across the map (never the first computer instead)');
  ok(plan(ev('u200', 'claude-code/mbp'), { reduced: true })[0].kind === 'update' && plan(ev('u200', 'claude-code/mbp'), { seen: new Set(plan(ev('u200', 'claude-code/mbp')).map((x) => x.key)) }).length === 0, 'reduced motion: no travel; played once');
}

// ── §15 v4.24.0: every place leads to the thing it draws ──────────────────
console.log('\n§15 v4.24.0 — every place is a door');
{
  const { controlsOf, screenFaults } = await import('./test-helpers/screen-controls.js');
  const P8 = JSON.parse(readFileSync(join(ROOT, 'scripts/fixtures/presence-v418/presence.json'), 'utf8'));
  for (const [name, p, now] of [['v4.12', PRES, NOW], ['v4.18', P8, Date.parse(P8.now)]]) {
    const m = HM.whoModel(p, { now });
    const h = HP.whoHtml(m, { backup: BS.backupState({ sync: { configured: true, repoUrl: 'https://github.com/a/b', lastSync: new Date(now).toISOString(), changesCount: 0 }, connection: m.connection, now }) });
    const places = [...h.matchAll(/<li class="hm-pc-agent[^>]*>|<strong class="hm-pc-title"[^>]*>|<div class="kl-place hw-cur"[^>]*>|<span class="hwb-cap"[^>]*>|<div class="kl-place hw-backup hw-team[^>]*>.*?<b[^>]*>/g)].map((x) => x[0]);
    ok(places.length >= m.chips.length + 1 && places.every((x) => /role="link" tabindex="0" title="(?:[^"]+ · )?Open [^"]+" data-(hm-act|setup-door)="/.test(x)), name + ': each agent, computer and way between them is a door that says where it leads (' + places.length + ')', places.filter((x) => !/role="link" tabindex="0" title="(?:[^"]+ · )?Open [^"]+" data-(hm-act|setup-door)="/.test(x)));
    ok(!screenFaults(h).length && controlsOf(h).length >= places.length, name + ': no two of them the same press', screenFaults(h));
  }
  const m = HM.whoModel(P8, { now: Date.parse(P8.now) }); const h = HP.whoHtml(m, {});
  const on = m.chips.concat(...m.others.map((c) => c.saves)).filter((c) => c.task && c.on);
  ok(on.length > 1 && on.every((c) => new RegExp('data-pc-agent="' + c.agent + '"[^>]*data-hm-act="open" data-hm-domain="' + c.on.domain + '" data-hm-project="' + c.on.project + '" data-hm-task="' + c.task.id + '"').test(h)), '★ an agent on a task opens its project at that task', on.map((c) => [c.agent, c.on, c.task.id]));
  // v4.26.0: call bars live in an aria-hidden hover/focus panel inside the row, with visually-hidden words for screen readers.
  const act = HM.whoModel({ ...PRES, activity: { here: [{ id: 'codex', buckets: Array.from({ length: 24 }, (x, i) => (i > 20 ? 7 : 0)) }], others: [] } }, { now: NOW });
  const ah = HP.whoHtml(act, {});
  ok((ah.match(/hm-pc-act/g) || []).length === 1 && /class="hm-pc-act hw-act" aria-hidden="true"/.test(ah) && /asked 21× in 24 h/.test(text(ah)) && /asked 21 times in 24 hours/.test(text(ah)) && /Codex, calls to The Curator per hour, last 24 hours/.test(ah), '★ how often an agent asked your brain, hour by hour, in its row panel + hidden words; none for one that did not ask');
  const box = (s, o = {}) => {
    const now8 = Date.parse(P8.now);
    const m = HM.whoModel(P8, { now: now8 });
    const sy = { configured: true, repoUrl: 'https://github.com/a/b', lastSync: P8.now, changesCount: 3, ...s };
    return HP.whoHtml(m, { backup: BS.backupState({ sync: sy, connection: m.connection, live: o.live, now: now8 }), backUp: true, ...o });
  };
  ok(/data-hm-act="back-up-here"/.test(box({})) && /3 changes waiting/.test(text(box({}))) && !/back-up-here/.test(box({ changesCount: 0 })) && !/back-up-here/.test(box({}, { backUp: false })) && !/back-up-here/.test(box({}, { live: { going: true, words: 'Backing up…' } })), '★ Back up now stands in the box of the backup while changes wait: not when nothing waits, when a need already has it, or while it goes');
  ok(/automatic off/.test(text(box({ auto: { enabled: false } }))) && /Automatic backup is off on this computer\./.test(text(box({ auto: { enabled: false } }))) && !/automatic/i.test(text(box({ auto: { enabled: true } }))), 'automatic backup off is said there');
  const lone = HP.whoHtml(HM.whoModel({ ok: true, here: [{ id: 'codex', label: 'Codex', state: 'in-use-now', inUseNow: true, lastUsedAt: new Date().toISOString(), project: null }], others: [] }), {});
  ok(/data-presence="codex"[^>]*data-setup-door="[^"]*harness:codex/.test(lone), 'an agent on no project opens its own page in Setup');
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
