// views/projects/team-wire.js — THE PRESSES OF A TEAM PROJECT'S DRAWERS
// (v4.19.0, contract v4190 §2.2, §7; pictures 07b, 08c). views/memory.js owns
// the page and the one drawer; this module owns what a press may do.
//
// ── WHAT ACCEPT NEEDS ──────────────────────────────────────────────────────
// Accepting turns another person's text into work for an agent, so the press
// is refused (it says why, and nothing is sent) unless ALL of this holds:
//   1. every piece of exactly the text drawn now was on screen for half a
//      second in a visible window (shared with the review desk: watchVisible);
//   2. the press BEGAN after that: a key held down since another screen, a
//      pointer that went down before, the second click of a double click, never
//      count. A click with no key or pointer behind it (a screen reader) does;
//   3. no press is on its way already.
// The hash that is sent is read from the block that shows the text, at the
// press. A drawer opened again starts again; a repaint of the same text does
// not; another text (the tick brought it, or the server answered `changed`)
// closes the gate, is shown, and says so. Nothing is ever pressed by itself.

import { watchVisible } from '../health-review.js';
import { offerDrawerParts, offerGoneParts, planDrawerParts, heldDrawerParts, offerKey } from './team.js';
import { TEAM_PAGE, refusalWords } from '../../shared/words.js';

export const SEEN_MS = 500;

/** The route of one press (build/R-API.md §1). */
const teamPath = (p, tail) => '/api/team/' + encodeURIComponent(p.domain) + '/' + encodeURIComponent(p.project) + tail;

/**
 * Which presses count. Pure state over events, so a suite can press it.
 *   down(e)   every keydown and pointerdown inside the drawer (capture)
 *   up()      the key or pointer went up
 *   counts(e, since) is this click a press that began at or after `since`?
 */
export function createPressGuard(now = () => Date.now()) {
  let last = null;
  return {
    down(e) { last = { at: now(), repeat: e.repeat === true, upAt: null }; },
    up() { if (last) last.upAt = now(); },
    forget() { last = null; },
    counts(e, since) {
      if (e && Number(e.detail) > 1) return false;
      // A click comes right after its key or pointer goes up; one that does not has neither behind it.
      if (!last || (last.upAt !== null && now() - last.upAt > 100)) return true;
      return last.repeat !== true && last.at >= since;
    },
  };
}

/**
 * o = { project() → {domain, project}, fetchImpl?, now?, repaint(), done(outcome) }
 * → the desk: one open drawer at a time.
 */
export function createTeamDesk(o = {}) {
  const now = () => (typeof o.now === 'function' ? o.now() : Date.now());
  const send = async (method, url, body) => {
    const f = o.fetchImpl || globalThis.fetch;
    let status = 0; let json = null;
    try {
      const r = await f(url, { method, headers: { Accept: 'application/json', ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
      status = r.status; json = await r.json().catch(() => null);
    } catch { json = null; }
    if (json && json.ok === true) return json;
    const words = json && json.words && typeof json.words.simple === 'string' ? json.words : refusalWords(json && json.reason);
    return { ok: false, status, reason: (json && json.reason) || 'failed', words, offer: (json && json.offer) || null };
  };

  let open = null;          // { key, project, agent, shown, openAt, busy, refusal, changed, held, seenAll }
  let stopWatch = () => {};
  const seen = new Set();   // the texts (hashes) shown for long enough since this page was opened
  const guard = createPressGuard(now);

  /** A drawer is opened by a press: everything starts again. */
  function begin(key) {
    stopWatch(); guard.forget();
    open = { key, project: { ...o.project() }, agent: null, shown: null, openAt: null, busy: false, refusal: null, changed: false, fresh: null, held: null, seenAll: false };
    return open;
  }
  const same = () => { const p = o.project(); return !!open && p.domain === open.project.domain && p.project === open.project.project; };
  /** The desk's state for the drawer `key` (team.js draws from it). */
  function state(key) { return open && open.key === key ? open : begin(key); }

  const gatedButtons = (root) => [...root.querySelectorAll('[data-team-gated]')];
  function setGate(root, isOpen) {
    for (const b of gatedButtons(root)) { if (isOpen) b.removeAttribute('aria-disabled'); else b.setAttribute('aria-disabled', 'true'); }
  }
  const say = (root, text) => { const p = root.querySelector('#prj-team-say'); if (p) p.textContent = text; };

  /** After each draw of a team drawer: watch its text, and take its presses. `offers` = the hashes that wait, for "Accept all". */
  function wire(root, offers = []) {
    if (!open || !root) return;
    const me = open;
    const block = root.querySelector('[data-offer-text]');
    const text = block ? block.getAttribute('data-offer-text') : null;
    if (me.shown !== null && text !== null && me.shown !== text && !me.changed && !/^held:|^plan:/.test(text)) { me.changed = true; me.openAt = null; me.shown = text; o.repaint(); return; }
    if (me.shown !== text) { me.shown = text; me.openAt = null; }
    stopWatch();
    if (text !== null && me.openAt !== null) setGate(root, true);
    else if (text !== null) {
      setGate(root, false);
      stopWatch = watchVisible([...root.querySelectorAll('[data-seen]')], SEEN_MS, () => {
        if (open !== me || me.shown !== text) return;
        me.openAt = now();
        seen.add(text);
        setGate(root, true);
        say(root, '');
        const all = offers.length > 1 && offers.every((h) => seen.has(h));
        if (all !== me.seenAll) { me.seenAll = all; o.repaint(); }
      });
    }
    if (root.__teamGuard !== true) {
      root.__teamGuard = true;
      for (const t of ['keydown', 'pointerdown']) root.addEventListener(t, (e) => guard.down(e), true);
      for (const t of ['keyup', 'pointerup', 'pointercancel']) root.addEventListener(t, () => guard.up(), true);
    }
    for (const b of root.querySelectorAll('[data-team-agent]')) b.addEventListener('click', () => pickAgent(root, b));
  }

  /** One choice, in place: nothing is drawn again, so the text stays seen and focus stays put. */
  function pickAgent(root, b) {
    if (!open || open.busy) return;
    open.agent = b.getAttribute('data-team-agent');
    for (const x of root.querySelectorAll('[data-team-agent]')) { const on = x === b; x.setAttribute('aria-checked', on ? 'true' : 'false'); x.classList.toggle('is-on', on); }
  }

  /** May this press go through? A refused one answers in the drawer's own line. */
  function allowed(e, b, root) {
    if (!open || open.busy || !same()) return false;
    if (Number(e && e.detail) > 1) return false;
    if (!b.hasAttribute('data-team-gated')) return true;
    if (open.openAt === null) {
      say(root, TEAM_PAGE.readToEnd);
      const rest = [...root.querySelectorAll('[data-seen]')].pop();
      if (rest && typeof rest.scrollIntoView === 'function') rest.scrollIntoView({ block: 'nearest' });
      return false;
    }
    return guard.counts(e, open.openAt);
  }
  function busy(root, b, on) {
    open.busy = on;
    for (const x of root.querySelectorAll('[data-prj-act^="team-"]')) { if (on) x.setAttribute('aria-disabled', 'true'); else x.removeAttribute('aria-disabled'); }
    if (on) b.setAttribute('aria-busy', 'true'); else b.removeAttribute('aria-busy');
  }
  const chosen = (root) => { const b = root.querySelector('[data-team-agent][aria-checked="true"]'); return b ? { id: b.getAttribute('data-team-agent'), name: (b.querySelector('b') || { textContent: '' }).textContent } : null; };

  /** The text was changed meanwhile: show the new one, accept nothing. */
  function refused(me, r) {
    if (r.reason === 'changed') { me.changed = true; me.refusal = null; me.openAt = null; me.shown = null; me.fresh = r.offer && typeof r.offer.text === 'string' ? r.offer : null; } else me.refusal = r.words;
    me.busy = false;
    return { refused: r.reason };
  }

  /**
   * A press inside a team drawer. → an outcome for the page ({…, refused} when
   * nothing was done), or null when the press did not count.
   */
  async function press(act, b, e, root, offer) {
    if (!allowed(e, b, root)) return null;
    const me = open;
    const at = me.project;
    const answer = b.getAttribute('data-answer');
    guard.forget();
    if (act === 'team-answer') {
      const block = root.querySelector('[data-offer-text]');
      // The hash of what is ON SCREEN. Giving back names the text that was accepted.
      const text = answer === 'given-back' ? b.getAttribute('data-text') : block && block.getAttribute('data-offer-text');
      if (!text || (answer === 'accepted' && text !== me.shown)) return null;
      const agent = answer === 'accepted' ? chosen(root) : null;
      if (answer === 'accepted' && !agent) return null;
      busy(root, b, true);
      const r = await send('POST', teamPath(at, '/answer'), { task: offer.task, kind: offer.kind, answer, text, ...(agent ? { agent: agent.id } : {}) });
      if (r.ok) { me.busy = false; return { answer, task: offer.task, kind: offer.kind, agent: agent ? agent.name : null, queued: r.queued === true }; }
      return refused(me, r);
    }
    if (act === 'team-plan-answer') {
      const agent = answer === 'accepted' ? chosen(root) : null;
      if (answer === 'accepted' && !agent) return null;
      busy(root, b, true);
      // `expect` is the version of the record the answer is about.
      const t = await send('GET', teamPath(at, ''));
      const r = t.ok ? await send('POST', teamPath(at, '/orchestrator/answer'), { offer: Number(b.getAttribute('data-plan')), answer, expect: t.version, ...(agent ? { agent: agent.id } : {}) }) : t;
      me.busy = false;
      if (r.ok) return { answer, plan: true, queued: r.queued === true };
      return refused(me, r);
    }
    if (act === 'team-held-answer') {
      busy(root, b, true);
      const r = await send('POST', teamPath(at, '/held/' + encodeURIComponent(b.getAttribute('data-held'))), { use: answer === 'use', commit: b.getAttribute('data-commit') });
      me.busy = false;
      if (r.ok) return { held: true, used: answer === 'use', person: me.held && me.held.person, by: me.held && me.held.pushedBy ? me.held.pushedBy.name || me.held.pushedBy.login : null };
      // Another change came meanwhile: read it again, decide about that one.
      if (r.reason === 'moved') { me.held = null; me.openAt = null; me.shown = null; loadHeld(b.getAttribute('data-held')); }
      return refused(me, r);
    }
    return null;
  }

  /** Accept all that wait, each with its own shown text. Stops at the first that is refused. */
  async function pressAll(b, e, root, offers) {
    if (!allowed(e, b, root) || !open.seenAll || offers.some((x) => !seen.has(x.text))) return null;
    const me = open; const at = me.project; const agent = chosen(root);
    if (!agent) return null;
    guard.forget(); busy(root, b, true);
    const took = []; let queued = false;
    for (const x of offers) {
      const r = await send('POST', teamPath(at, '/answer'), { task: x.task, kind: x.kind, answer: 'accepted', text: x.text, agent: agent.id });
      if (!r.ok) return { ...refused(me, r), took, at: x };
      took.push(x.task); queued = queued || r.queued === true;
    }
    me.busy = false;
    return { answer: 'accepted', task: took.join(', '), took, agent: agent.name, queued };
  }

  /** Read the change that is on GitHub (once per open drawer). */
  function loadHeld(id) {
    const me = open;
    if (!me || me.reading) return;
    me.reading = true;
    send('GET', teamPath(me.project, '/held/' + encodeURIComponent(id))).then((r) => {
      me.reading = false;
      if (open !== me) return;
      if (r.ok) me.held = r; else me.refusal = r.words;
      o.repaint();
    });
  }

  return {
    begin, state, wire, press, pressAll, loadHeld,
    /** Ask GitHub now ("Try again"). */
    check: () => { const p = o.project(); return send('POST', teamPath(p, '/check'), {}); },
    close() { stopWatch(); stopWatch = () => {}; open = null; },
    current: () => open,
  };
}

/** The drawers this module answers for, beside a task's own ("Give T-009 back"). */
export const TEAM_DRAWERS = Object.freeze(['offer', 'plan', 'held']);

/**
 * THE GLUE between the page and the desk. views/memory.js hands in what is its
 * own; a suite hands in a small document and presses the same code.
 *   d = { project(), model() → tasksModel(…) | null, refresh() → Promise<boolean>,
 *         open(which), current() → the open drawer | null, close(), focus(ids),
 *         needIds() → the fixes of Needs you, root(), toast(o), pro(), fetchImpl?, now? }
 */
export function createTeamPage(d) {
  const desk = createTeamDesk({ project: d.project, fetchImpl: d.fetchImpl, now: d.now, repaint: () => { const w = d.current(); if (w) d.open(w); } });
  const team = () => { const m = d.model(); return m && m.team ? m.team : null; };
  const keyOf = (w) => w.kind + ':' + (w.key || '');
  const idOf = (s) => String(s).replace(/[^A-Za-z0-9_-]/g, '-');

  /** A drawer's parts (drawerContent's input), or null: not a team drawer, or not this one's any more. */
  function parts(w) {
    const tm = team();
    if (!tm) return null;
    const o = { pro: d.pro() };
    if (w.kind === 'offer') {
      const st = desk.state(keyOf(w));
      const x = st.fresh || tm.asked.get(w.key);
      const m = d.model();
      return offerDrawerParts(tm, w.key, st, { ...o, task: x ? m.all.find((t) => t.id === x.task) : null }) || offerGoneParts(w.key);
    }
    if (w.kind === 'plan') return planDrawerParts(tm, desk.state(keyOf(w)), o);
    if (w.kind === 'held') { const st = desk.state(keyOf(w)); if (!st.held && !st.refusal) desk.loadHeld(w.key); return heldDrawerParts(tm, w.key, st, o); }
    return null;
  }
  /** Which drawer a task's row opens: what was asked of this person and not taken opens the request. */
  function forTask(id) {
    const tm = team();
    const x = tm && [...tm.asked.values()].find((a) => a.task === id && a.state !== 'accepted');
    return x ? { kind: 'offer', key: offerKey(x) } : null;
  }
  /** One plain sentence: what somebody came for is not there any more. */
  function gone() { d.toast({ key: 'prj-team', tone: 'neutral', title: TEAM_PAGE.arrivalGone, lines: [] }); d.focus([...d.needIds(), 'prj-tab-now', 'main']); }
  /**
   * An arrival from Home or the widget: { task | held | plan } opens its drawer;
   * a target that is gone says so on the Tasks tab. → true when it was handled.
   */
  function arrive(want) {
    const tm = team();
    if (!tm) { if (want.held || want.plan) { gone(); return true; } return false; }
    const w = want.plan === true ? (tm.needs.some((n) => n.kind === 'plan') ? { kind: 'plan', key: '', back: 'prj-task-fix-team-plan' } : null)
      : want.held ? (tm.needs.some((n) => n.id === 'held:' + want.held) ? { kind: 'held', key: want.held, back: 'prj-task-fix-team-held-' + want.held } : null)
        : forTask(want.task);
    if (w) { d.open({ ...w, back: w.back || 'prj-task-fix-' + idOf(want.task) + (w.key.startsWith('review:') ? '-review' : '') }); return true; }
    if (want.task && d.model().all.some((t) => t.id === want.task)) return false;   // an ordinary task: its own drawer
    gone();
    return true;
  }

  /** After a drawer was drawn. `fresh`: a press opened it; otherwise it is a repaint. */
  const begin = (w) => desk.begin(keyOf(w));
  function wire(root) { const tm = team(); desk.wire(root, tm ? tm.offers.map((x) => x.text) : []); }

  const outcomeToast = (out, tm) => {
    const owner = tm ? tm.label((tm.planner && tm.planner.name) || tm.owner) : '';
    const later = out.queued !== true ? [] : [TEAM_PAGE.seenLater(owner || 'Your team')];
    if (out.held) return { title: out.used ? TEAM_PAGE.heldUsed(tm.label(out.by || 'Another account')) : TEAM_PAGE.heldKept(tm.label(out.person || 'Someone')), lines: [] };
    if (out.plan) return { title: out.answer === 'accepted' ? TEAM_PAGE.planTaken : TEAM_PAGE.planKept(owner), lines: later };
    if (out.answer === 'accepted') return { title: TEAM_PAGE.accepted(out.task), lines: [TEAM_PAGE.acceptedLine(String(out.agent || 'your agent').split(' · ')[0])].concat(later) };
    return { title: TEAM_PAGE.wentBack(out.task, owner), lines: (out.answer === 'given-back' ? [TEAM_PAGE.withHandoff] : []).concat(later) };
  };

  /** The outcome of a press inside a drawer. */
  async function settle(out, w) {
    if (!out) return;
    const still = () => d.current() === w || (d.current() && w && d.current().kind === w.kind && d.current().key === w.key);
    if (out.refused) {
      if (['changed', 'not-offered', 'already-answered'].includes(out.refused)) { const read = await d.refresh(); const st = desk.current(); if (read && st) st.fresh = null; }
      if (!still()) { const st = desk.current(); if (st && st.refusal) d.toast({ key: 'prj-team', tone: 'danger', title: st.refusal.simple, lines: [st.refusal.act].filter(Boolean) }); return; }
      d.open(d.current());
      d.focus(out.refused === 'changed' || out.refused === 'moved' ? ['kit-drawer-title'] : ['prj-team-accept', 'prj-team-decline', 'kit-drawer-title']);
      return;
    }
    const tm = team();
    if (still()) { d.close(); d.focus([w.back, 'main']); }
    desk.close();
    d.toast({ key: 'prj-team', tone: 'success', ...outcomeToast(out, tm) });
    await d.refresh();
    // The need that was pressed is gone: the task's own row, else the next need, else the tab.
    const id = out.task ? idOf(out.task) : '';
    if (!d.current()) d.focus([...(id ? ['prj-task-' + id, 'prj-tcard-' + id] : []), ...d.needIds(), 'prj-tab-now', 'main']);
  }

  /** A press on the page or in a drawer. → true when it was one of these. */
  function press(act, b, e) {
    const back = b.id || null;
    if (act === 'team-offer') { d.open({ kind: 'offer', key: b.getAttribute('data-offer') || '', back }); return true; }
    if (act === 'team-plan') { d.open({ kind: 'plan', key: '', back }); return true; }
    if (act === 'team-held') { d.open({ kind: 'held', key: b.getAttribute('data-held') || '', back }); return true; }
    if (act === 'team-check') {
      if (b.getAttribute('aria-busy') === 'true') return true;
      b.setAttribute('aria-busy', 'true');
      desk.check().then(async (r) => { b.removeAttribute('aria-busy'); if (r.ok) await d.refresh(); else d.toast({ key: 'prj-team', tone: 'danger', title: r.words.simple, lines: [r.words.act].filter(Boolean) }); });
      return true;
    }
    if (!/^team-(answer|answer-all|plan-answer|held-answer)$/.test(act)) return false;
    const w = d.current(); const tm = team(); const root = d.root();
    if (!w || !tm || !root) return true;
    const st = desk.current();
    const run = act === 'team-answer-all' ? desk.pressAll(b, e, root, tm.offers)
      : desk.press(act, b, e, root, (st && st.fresh) || tm.asked.get(b.getAttribute('data-offer') || '') || null);
    run.then((out) => settle(out, w)).catch(() => { if (desk.current()) desk.current().busy = false; });
    return true;
  }
  return { parts, forTask, arrive, gone, begin, wire, press, desk };
}
