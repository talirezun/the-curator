// views/setup/flows/instructions-all.js — the agent instructions card's flow
// (v4.17.1, package UI; owner R4/A30, B5/B6, A31 pictures 03a, 06a, 06b).
//
// ONE route for every instruction update on this computer:
//   POST /api/setup/instructions-all/plan  {choices}  → the preview + a token
//   POST /api/setup/instructions-all/apply {token}    → one run, one Undo
// (package INS, routes/setup-instructions-all.js). A card scopes the same route
// to the projects it names (`args.only`, or one domain and project) by choosing
// "keep" for every other project's files. A team's repository is LEFT by
// default ("Leave it as it is") and asks on the card (the kit's su-pick with
// one consequence line per choice); leaving it settles it for good.
//
// THE FLOW INTERFACE: views/setup/flows/common.js. Extra api used here:
// api.done({text, runIds}) records the outcome line (with Undo) and closes the
// card (B6's "changes to commit" is read from facts, v4.21.0); api.settle(keys)
// stores the team choices that settle a project.

import { button } from '../../../shared/button.js';
import { markerShape } from '../../../shared/status.js';
import { icon } from '../../../shared/icons.js';
import { esc, words, refusalHtml, optionButton } from './common.js';

const PLAN = '/api/setup/instructions-all/plan';
const APPLY = '/api/setup/instructions-all/apply';

export const TEAM_CHOICES = Object.freeze([
  Object.freeze({ id: 'keep', title: 'Leave it as it is', why: 'Its agents keep working with the older section. This project stops asking.' }),
  Object.freeze({ id: 'update', title: 'Update it', why: 'Only your copy changes. Your team gets it when you commit it.' }),
]);

const keyOf = (d, p, f) => d + '/' + p + '/' + f;
/** `st.scope`: the 'domain/project' keys the card names, or null for all of them. */
const inScope = (st, p) => !st.scope || st.scope.indexOf(p.domain + '/' + p.project) !== -1;

/** The choices sent: out of scope → keep every older file; in scope → the person's team picks. Pure. */
export function choicesFor(st, plan) {
  const out = {};
  for (const p of (plan && Array.isArray(plan.projects) ? plan.projects : [])) {
    for (const f of Array.isArray(p.files) ? p.files : []) {
      if (!f || f.state !== 'older') continue;
      const k = keyOf(p.domain, p.project, f.name);
      if (!inScope(st, p)) out[k] = 'keep';
      else if (f.left) out[k] = st.team[p.domain + '/' + p.project] === 'update' ? 'update' : 'keep';
    }
  }
  return out;
}

/**
 * The person's own words an update keeps (review M1): every writing file's
 * `additions`, said as "<file> keeps your words: “…”". Pure.
 */
export function keptWordsOf(files) {
  const out = [];
  for (const f of Array.isArray(files) ? files : []) {
    const a = f && Array.isArray(f.additions) ? f.additions.filter((x) => x && typeof x.text === 'string' && x.text) : [];
    if (a.length) out.push({ file: f.name, texts: a.map((x) => x.text), negation: a.some((x) => x.negation === true) });
  }
  return out;
}
/** "CLAUDE.md keeps your words, after the short section: “…”, “…”." (+ the not/never check). Pure. */
export function keptWordsLine(k) {
  return k.file + ' keeps your words, after the short section: ' + k.texts.map((t) => '“' + t + '”').join(', ') + '.' +
    (k.negation ? ' One of them says not or never: check it is still true.' : '');
}

/** What the preview shows, in scope: {writes:[{project, files, note, kept}], team:[{key, project}], diff, nothing, keeps}. Pure. */
export function previewOf(st) {
  const plan = st.plan;
  const ps = plan && Array.isArray(plan.projects) ? plan.projects.filter((p) => inScope(st, p)) : [];
  const writes = [];
  const team = [];
  let diff = null;
  for (const p of ps) {
    const files = (p.files || []).filter((f) => f && f.writes);
    const links = (p.files || []).filter((f) => f && f.state === 'link');
    if (files.length) {
      writes.push({ project: p.project, files: files.map((f) => f.name), note: links.length ? links.map((l) => l.name + ' follows, it is a link to ' + l.linkTo).join(' · ') : '', kept: keptWordsOf(files) });
      if (!diff) { const f = files.find((x) => x.diff && typeof x.diff.after === 'string'); if (f) diff = f.diff.after; }
    }
    if ((p.files || []).some((f) => f && f.state === 'older' && f.left)) team.push({ key: p.domain + '/' + p.project, project: p.project });
  }
  return { writes, team, diff, nothing: !writes.length, keeps: writes.some((w) => w.kept.length) };
}

async function planNow(st, api) {
  st.loading = true; api.render();
  // First the whole picture, then (to scope or to apply the team picks) the plan the token is for.
  let j = await api.post(PLAN, {}).catch(() => null);
  if (j && j.ok !== false && Array.isArray(j.projects)) {
    const ch = choicesFor(st, j);
    if (Object.keys(ch).length) j = await api.post(PLAN, { choices: ch }).catch(() => null);
  }
  st.loading = false;
  if (!j) st.error = { simple: 'This update is not on this build of The Curator.', pro: 'POST ' + PLAN + ' did not answer JSON (404?).' };
  else if (j.ok === false) st.error = j.words || { simple: 'The preview could not be made just now.', pro: j.error || j.reason || '' };
  else { st.plan = j; st.error = null; }
  api.render();
}

function teamPick(t, chosen) {
  return '<div class="su-pick" role="radiogroup" aria-label="' + esc(t.project + ' · shared with your team') + '"><p class="su-ph">' + esc(t.project) + ' · shared with your team</p>' +
    TEAM_CHOICES.map((c) => optionButton({ cls: 'su-opt su-opt-why', radio: true, on: chosen === c.id, id: 'su-ia-' + t.key.replace(/[^A-Za-z0-9_-]/g, '-') + '-' + c.id,
      act: 'ia-pick', value: t.key + ':' + c.id,
      inner: '<span class="su-radio" aria-hidden="true"></span><span class="su-opt-text"><b>' + esc(c.title) + '</b><span>' + esc(c.why) + '</span></span>' })).join('') + '</div>';
}

export const flow = {
  id: 'instructions-all',
  steps: null,
  init(t) {
    const a = (t && t.args) || {};
    return { scope: Array.isArray(a.only) ? a.only : a.domain && a.project ? [a.domain + '/' + a.project] : null, plan: null, loading: true, busy: false, error: null, applyError: null, team: {}, runId: null };
  },
  async load(st, api) { await planNow(st, api); },
  html(st, ctx) {
    const pro = !!(ctx && ctx.pro);
    if (st.loading && !st.plan) return '<p class="su-card-s" aria-busy="true">Reading what changes…</p>';
    if (st.error) return refusalHtml(st.error, pro);
    const pv = previewOf(st);
    // 03a: one project → its file named once ("CLAUDE.md · The Curator’s section only"), no list under it;
    // 06a: several → the diff, then one line per project.
    const solo = pv.writes.length === 1 && !pv.team.length && !pv.writes[0].note;
    const head = pv.diff ? '<div class="su-group"><p class="su-card-file">' + icon('page', { size: 14 }) + (solo ? '<code>' + esc(pv.writes[0].files.join(' and ')) + '</code> · ' : '') + 'The Curator’s section only</p>' +
      '<div class="kit-diff su-diff"><div class="kit-diff-l is-gap"><span class="kit-diff-who">now</span><span class="kit-diff-text">The Curator’s older section</span></div>' +
      pv.diff.split('\n').filter((l) => l.trim()).slice(0, 6).map((l, i) => '<div class="kit-diff-l"><span class="kit-diff-who">' + (i === 0 ? 'after' : '') + '</span><span class="kit-diff-text">' + esc(l) + '</span></div>').join('') + '</div></div>' : '';
    const list = pv.writes.length && !solo ? '<ul class="su-steps">' + pv.writes.map((w) => '<li>' + markerShape('update', 14) + '<span><b>' + esc(w.project) + '</b> · ' + esc(w.files.join(' and ')) + (w.note ? ' · ' + esc(w.note) : '') + '</span></li>').join('') + '</ul>' : '';
    // M1: the person's own words are SHOWN (Simple and Pro), with where they go.
    const kept = pv.writes.filter((w) => w.kept.length).map((w) => w.kept.map((k) => '<p class="su-card-s" data-never-pro data-su-kept>' +
      (pv.writes.length > 1 ? '<b>' + esc(w.project) + '</b> · ' : '') + esc(keptWordsLine(k)) + '</p>').join('')).join('');
    const picks = pv.team.map((t) => teamPick(t, st.team[t.key] === 'update' ? 'update' : 'keep')).join('');
    const n = pv.writes.length;
    const label = n > 1 ? 'Update ' + n + ' projects' : 'Update';
    const settleOnly = !n && pv.team.length;
    const go = n || settleOnly
      ? button({ kind: 'primary', label: st.busy ? 'Updating…' : settleOnly ? 'Leave it as it is' : label, id: 'su-ia-go', disabled: st.busy || (!n && !settleOnly), attrs: { 'data-su-act': settleOnly ? 'ia-settle' : 'ia-apply' } }) : '';
    const total = n ? (pv.keeps ? 'Your own words stay in the file; nothing else changes. ' : 'Nothing else in the file changes. ') + 'A copy of each file is kept: one Undo for all, for 30 days. The Curator never commits.'
      : settleOnly ? 'Nothing is written. The Curator stops asking about it on this computer.' : 'Nothing needs updating here.';
    return head + list + kept + picks + (st.applyError ? refusalHtml(st.applyError, pro) : '') +
      '<div class="su-total"><p data-never-pro>' + esc(total) + '</p>' + go + '</div>';
  },
  async press(act, el, st, api) {
    const v = el && el.getAttribute ? String(el.getAttribute('data-su-value') || '') : '';
    if (act === 'ia-pick') {
      const i = v.lastIndexOf(':');
      const key = v.slice(0, i); const c = v.slice(i + 1);
      if (!key || (c !== 'keep' && c !== 'update')) return;
      st.team[key] = c;
      api.render();
      await planNow(st, api);
      api.focus(el.id);
      return;
    }
    if (act === 'ia-settle') {
      const keys = previewOf(st).team.map((t) => t.key).filter((k) => st.team[k] !== 'update');
      api.settle(keys);
      api.done({ text: keys.map((k) => k.split('/')[1]).join(' and ') + ' left as ' + (keys.length === 1 ? 'it is' : 'they are'), runIds: [] });
      return;
    }
    if (act === 'ia-apply') {
      if (!st.plan || !st.plan.token || st.busy) return;
      const pv = previewOf(st);
      st.busy = true; st.applyError = null; api.render();
      const j = await api.post(APPLY, { token: st.plan.token }).catch(() => null);
      st.busy = false;
      if (!j || j.ok === false) { st.applyError = (j && j.words) || { simple: 'Nothing was changed. Try again.', pro: (j && (j.reason || j.error)) || 'no answer' }; api.render(); return; }
      st.runId = j.runId || null;
      const kept = pv.team.map((t) => t.key).filter((k) => st.team[k] !== 'update');
      if (kept.length) api.settle(kept);
      const names = pv.writes.map((w) => w.project);
      const text = (names.length > 2 ? names.length + ' projects' : names.join(' and ')) + ' updated' +
        (kept.length ? ' · ' + kept.map((k) => k.split('/')[1]).join(' and ') + ' left as ' + (kept.length === 1 ? 'it is' : 'they are') : '');
      api.done({ text, runIds: st.runId ? [st.runId] : [], seen: names[0] || '' });
    }
  },
};

export { words };
