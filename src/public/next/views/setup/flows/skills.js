// views/setup/flows/skills.js — GET (OR UPDATE) AN AGENT HARNESS'S SKILLS
// (v4.17.0, F; owner A9, s03 → s04 → s04b).
//
// One press from the project's item ("Get the skills") or the harness's
// item: the installer's preview of the two skill folders (parts ['skills']),
// then WHO does it (A6) and the press. The outcome is said once, in place:
// "Antigravity's skills are installed. It can continue from its next session."
// (s04b). A copy newer than this app, or changed by the person, is LEFT AS IT
// IS (a ✓ with its sentence, never ◆, never a downgrade — A9). The Claude
// app's chat skills are an upload (said on screen, with Download the skills).

import { drawerGroup } from '../../../shared/drawer.js';
import { button } from '../../../shared/button.js';
import { planModel } from '../model.js';
import { esc, refusalHtml, directionsHtml, mainActs, outcomeHtml, saidLine, undoHtml, undoButton, undoPress, cardChangesHtml, changeLines } from './common.js';

/** A refused part's quiet second line (its reason code's own words, else nothing). */
function pro2(x) { return String((x && x.words && x.words.pro) || (x && x.reason) || ''); }

function labelOf(list, id) {
  const h = (Array.isArray(list) ? list : []).find((x) => x && x.id === id);
  return h ? String(h.label).replace(/ \(chat\)$/, '') : id;
}

const CLAUDE_APP = 'claude-desktop';
const SKILLS = ['my-curator', 'curator-continuity'];
/** Which skills the Claude app's account needs: the older and the missing ones; [] = up to date, null = not known. Pure. */
export function uploadsOf(st, ov) {
  const sec = ov && Array.isArray(ov.sections) ? ov.sections.find((x) => x && x.id === 'connect') : null;
  const it = sec && Array.isArray(sec.items) ? sec.items.find((x) => x && x.id === 'harness:' + st.harness) : null;
  if (!it || typeof it.skills !== 'string' || it.skills === 'not-checked') return null;
  const names = [...(it.skills === 'missing' ? SKILLS : []), ...(it.skillsMissing || []), ...(it.skillsOlder || [])];
  return SKILLS.filter((n) => names.includes(n));
}
/** F34: the skills live in the Claude account, so the person uploads them: which one, the three steps, and a way to check. */
function uploadHtml(st) {
  const zips = st.names.map((n) => '<b>' + esc(n + '.zip') + '</b>').join(' and ');
  const one = st.names.length === 1;
  return '<ol class="su-num" data-never-pro><li>Press <b>' + (one ? 'Download the skill' : 'Download the skills') + '</b></li>' +
      '<li>In the Claude app, open <b>Customize › Skills › Upload a skill</b> and choose ' + zips + (one ? '' : ', one after the other') + '. It replaces the one that is there</li>' +
      '<li>Come back and press <b>Check again</b></li></ol>' + saidLine(st.copied) +
    '<div class="su-card-acts">' + button({ kind: 'primary', label: one ? 'Download the skill' : 'Download the skills', id: 'su-card-download', attrs: { 'data-su-act': 'download-skills' } }) +
      button({ kind: 'secondary', label: st.busy ? 'Checking…' : 'Check again', id: 'su-skills-check', disabled: st.busy, attrs: { 'data-su-act': 'skills-check' } }) + '</div>';
}

const KEPT = ['skills_newer_or_changed', 'skills_changed'];
/** Does this plan only add what is missing? Pure. */
const onlyAdds = (plan) => { const w = (plan && Array.isArray(plan.items) ? plan.items : []).filter((i) => i && (i.action === 'add' || i.action === 'update')); return w.length > 0 && w.every((i) => i.action === 'add'); };

export const flow = {
  id: 'skills',
  steps: null,
  init(t) {
    return { harness: t.args.harness, domain: t.args.domain || null, project: t.args.project || null, label: t.args.harness, plan: null, planError: null,
      busy: false, loading: true, dir: 'me', outcome: null, copied: null, copyTexts: {}, runId: null, undo: null, names: SKILLS.slice(), card: t.args.card === true };
  },
  async load(st, api) {
    const h = await api.get('/api/setup/connect/harnesses').catch(() => null);
    st.label = labelOf(h && h.harnesses, st.harness);
    const due = uploadsOf(st, api.overview());
    if (due && due.length) st.names = due;
    const j = await api.post('/api/setup/connect/plan', { harnesses: [st.harness], role: 'build', parts: ['skills'] }).catch(() => null);
    st.loading = false;
    if (j && j.ok !== false) { st.plan = j; st.copyTexts.prompt = (j.otherWays && j.otherWays.prompt) || ''; }
    else st.planError = j && j.words ? j.words : { simple: 'The Curator could not work out what to change, so it changed nothing.' };
    api.render();
  },
  html(st, ctx) {
    const pro = !!(ctx && ctx.pro);
    // v4.17.1 (UI2, A31): inside a card, the simple body — what changes, ONE "Update", the agent link.
    if (st.card && !st.outcome) {
      if (st.loading) return cardChangesHtml({ loading: true });
      if (st.harness === CLAUDE_APP) return uploadHtml(st);
      if (st.planError) return cardChangesHtml({ error: st.planError, pro });
      const pm = planModel(st.plan, st.label, pro);
      return cardChangesHtml({
        pro, lines: changeLines(st.plan, pro),
        note: pm.writes ? 'Only a copy this app shipped is replaced; one that is newer, or that you changed, is left as it is. ' + pm.backup : '',
        nothing: pm.nothing ? st.label + '’s skills are already in place. Nothing would change.' : '',
        verb: pm.canConnect ? (onlyAdds(st.plan) ? { label: 'Add', id: 'su-card-do', act: 'apply', busy: st.busy, busyLabel: 'Adding…' } : { label: 'Update', id: 'su-card-do', act: 'apply', busy: st.busy, busyLabel: 'Updating…' }) : null,
        download: pm.uploads ? { label: 'Download the skills', act: 'download-skills' } : null,
        agent: pm.prompt && !pm.nothing ? { id: 'su-card-agent', act: 'agent-go' } : null,
        applyError: st.applyError, said: st.copied,
      });
    }
    const head = '<p class="su-lead">' + esc(st.label) + '’s skills: the two short guides that teach it how to use The Curator.</p>';
    // v4.17.0 review M4: the outcome carries the Undo it promised (30 days).
    if (st.outcome) {
      return head + (st.undo && st.undo.result ? '' : outcomeHtml(st.outcome.kind, st.outcome.text, st.outcome.pro, pro)) +
        (st.outcome.rows && st.outcome.rows.length ? drawerGroup({ label: 'Not done', rows: st.outcome.rows }) : '') +
        undoHtml(st, pro, st.label) +
        (st.outcome.kind === 'needs-you' || undoButton(st) ? '<p class="su-acts">' +
          (st.outcome.kind === 'needs-you' ? button({ kind: 'secondary', size: 'sm', label: 'Try again', id: 'su-skills-retry', attrs: { 'data-su-act': 'retry' } }) : '') + undoButton(st) + '</p>' : '');
    }
    if (st.loading) return head + '<p class="su-lead" aria-busy="true">Working out what would change…</p>';
    if (st.planError) return head + refusalHtml(st.planError, pro);
    const pm = planModel(st.plan, st.label, pro);
    const rows = pm.rows.map((r) => (r.icon ? { icon: r.icon, title: r.title, sub: pro && r.display ? r.display : r.sub }
      : { kind: r.kind, title: r.title, sub: r.sub, unseen: r.unseen, word: r.word,
        action: r.upload ? { kind: 'secondary', label: 'Download the skills', attrs: { 'data-su-act': 'download-skills' } } : undefined }));
    const canMe = pm.canConnect;
    const dir = canMe ? st.dir : 'agent';
    const primary = pm.uploads && !canMe ? null
      : dir === 'agent' ? { label: 'Copy the prompt', icon: 'copy', id: 'su-copy-agent', attrs: { 'data-su-act': 'agent-go' } }
        : { label: st.busy ? 'Writing its skills…' : 'Get the skills', id: 'su-skills-go', attrs: { 'data-su-act': 'apply' }, disabled: st.busy };
    return head +
      '<p class="su-plan-line" data-never-pro>' + esc(pm.nothing ? st.label + '’s skills are already in place. Nothing would change.' : pm.line) + '</p>' +
      (rows.length ? drawerGroup({ label: 'On this computer', route: pm.os, rows }) : '') +
      (pm.writes ? '<p class="su-line" data-never-pro>Only a copy this app shipped is replaced; one that is newer, or that you changed, is left as it is.</p>' : '') +
      (pm.backup ? '<p class="su-line su-backup-note" data-never-pro>' + esc(pm.backup) + '</p>' : '') +
      (pm.prompt && !pm.nothing ? directionsHtml(dir) : '') +
      (st.applyError ? refusalHtml(st.applyError, pro) : '') +
      saidLine(st.copied) +
      (primary && !pm.nothing ? mainActs(primary) : '');
  },
  async press(act, el, st, api) {
    if (await undoPress(act, st, api, { section: 'connect', item: 'harness:' + st.harness, flow: 'undo' })) return;
    if (act === 'retry') { st.outcome = null; st.undo = null; st.loading = true; st.planError = null; st.applyError = null; api.render(); await flow.load(st, api); api.focus('su-skills-go') || api.focus('su-title'); return; }
    if (act === 'direction') { st.dir = el.getAttribute('data-su-value') === 'agent' ? 'agent' : 'me'; api.render(); return; }
    if (act === 'skills-check') {
      if (st.busy) return;
      st.busy = true; st.copied = null; api.render();
      await Promise.resolve(api.refresh()).catch(() => {});
      st.busy = false;
      const now = uploadsOf(st, api.overview());
      if (now && !now.length) { st.outcome = { kind: 'ready', text: 'Both Curator skills in the Claude app are up to date.' }; api.changed({ section: 'connect', item: 'harness:' + st.harness, flow: 'skills' }); }
      else st.copied = now ? 'This computer still sees the earlier ' + now.join(' and ') + '. The Claude app may need a while, or a restart, to bring the new one here. Nothing is wrong meanwhile.' : 'The skills could not be read just now. Try again.';
      st.names = now && now.length ? now : st.names;
      api.render(); api.focus('su-skills-check') || api.focus('su-title'); return;
    }
    if (act === 'download-skills') {
      const names = st.card && st.harness === CLAUDE_APP ? st.names : SKILLS;
      if (names.length < SKILLS.length) {
        api.download(names.map((n) => ({ href: '/api/setup/skills/' + n + '.zip', name: n + '.zip' })));
        st.copied = 'Downloading ' + names[0] + '.zip.';
        api.render(); return;
      }
      api.download(SKILLS.map((n) => ({ href: '/api/setup/skills/' + n + '.zip', name: n + '.zip' })));
      st.copied = 'Downloading my-curator.zip and curator-continuity.zip. Then upload each one in the Claude app: Customize › Skills › Upload a skill.';
      api.render(); return;
    }
    if (act === 'agent-go') {
      const ok = await api.copy(st.copyTexts.prompt || '');
      st.copied = ok ? 'Copied. Paste it into ' + st.label + '; it runs The Curator’s own setup and shows you the preview first.' : 'Could not copy here. Turn on Pro view to see the prompt.';
      api.render(); return;
    }
    if (act === 'apply') {
      if (!st.plan || !st.plan.token || st.busy) return;
      st.busy = true; st.applyError = null; api.render();
      const j = await api.post('/api/setup/connect/apply', { token: st.plan.token }).catch(() => null);
      st.busy = false;
      if (!j || j.ok === false) { st.applyError = j && j.words ? j.words : { simple: 'Nothing was changed.' }; api.render(); return; }
      st.runId = j.runId || null;
      // A copy that is newer, or changed by the person, is LEFT AS IT IS on purpose (the preview said so): never "not done".
      const refusedRows = (Array.isArray(j.results) ? j.results : []).filter((x) => x && x.outcome === 'refused' && KEPT.indexOf(x.reason) === -1);
      st.added = onlyAdds(st.plan);
      const refused = refusedRows.length;
      // review m5: a part not done says WHICH and WHY (its own words), and the retry.
      st.outcome = refused ? { kind: 'needs-you', text: st.label + ': ' + refused + (refused === 1 ? ' part was' : ' parts were') + ' not done. Try again, or copy the prompt for your agent harness.',
        rows: refusedRows.map((x) => ({ kind: 'needs-you', title: String((x.words && x.words.simple) || x.display || x.name || 'A skill'), sub: pro2(x) })) }
        : { kind: 'ready', text: st.label + '’s skills are installed. It can continue from its next session.' };
      if (refused) { st.plan = null; st.loading = false; }
      api.changed({ section: 'connect', item: 'harness:' + st.harness, flow: 'skills' });
      if (st.card) return;
      // review m4: a door from a project (s04 → s04b) comes back to that project.
      if (st.domain && st.project && !refused) api.finish({ item: 'project:' + st.domain + '/' + st.project, outcome: st.outcome });
      else { api.render(); api.focus('su-undo') || api.focus('su-title'); }
    }
  },
};
