// This file is licensed under the Curator Enterprise License — NOT MIT.
// Free for personal, educational, evaluation, development and testing use,
// and for production use of the GitHub-backed Shared Brain (free forever).
// Other organizational production use will require a license key once keys
// exist — until then it is free too (grace clause). Each release's version of
// this file converts to MIT two years after that release was published.
// See LICENSES/LICENSE-ENTERPRISE.txt and LICENSES/ENTERPRISE-FILES.txt.
/**
 * Team projects — WHO PUSHED THIS? (v4.19.0, CONTRACT-v4190 §7, Amendment O1)
 *
 * Pure: no I/O, no clock. One question, one answer, and the only place it is
 * decided. A branch is named after a GitHub account number
 * (`curator-team/u200/<computer>`). Anybody who can write to the repository can
 * move it, and the commit's author fields are text the pusher types. The one
 * fact that is not the pusher's to choose is the account GitHub itself records
 * for the push: `GET /repos/{owner}/{repo}/activity`, "associates these changes
 * with commits and users" (docs.github.com/en/rest/repos/repos, read 2026-12-15).
 *
 *   confirmed  the NEWEST entry of this branch is a push of exactly the commit we
 *              are about to read, by the account the branch is named after
 *   held       … by another account. The copy in use stays; a person is told
 *   waiting    everything else: no entry yet, an entry without an account, the
 *              list could not be read, or it names another commit. The copy in
 *              use stays; nobody is accused. There is no fourth answer, and no
 *              number of tries turns `waiting` into `confirmed` (O1)
 *
 * WHY THE NEWEST ENTRY DECIDES, and not every entry since the last one we
 * confirmed (§7.2's first wording). Each commit here is a COMPLETE copy of one
 * computer's part, so what the right account pushed last is wholly its own,
 * whatever lay on the branch before. With "every entry", one foreign push would
 * shut a person out for good, by anyone, at no cost. What it must not be fooled
 * by is an OLDER right entry for the same commit: somebody who moves a branch
 * back to a commit its owner once pushed makes the newest entry theirs, so an
 * entry further down never counts, and a newest entry about another commit is
 * `waiting`.
 */
const SHA_RE = /^[0-9a-f]{40}$/;
const LOGIN_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,38}$/;
/** A merge of a pull request is pressed by one account and written by another, so it confirms nobody. */
const PUSHES = new Set(['push', 'force_push', 'branch_creation']);

/**
 * @param entries  GitHub's answer for `?ref=<ref>`, newest first (its default)
 * @param ref      'refs/heads/curator-team/u200/1a2b3c4d'
 * @param tip      the commit the branch points at
 * @param person   200, the number in the branch's name
 * @returns {{ verdict: 'confirmed', at, login } | { verdict: 'held', at, by: { id, login } } | { verdict: 'waiting', reason }}
 */
export function whoPushed({ entries, ref, tip, person }) {
  const wait = (reason) => ({ verdict: 'waiting', reason });
  if (!Array.isArray(entries)) return wait('unreadable');
  const top = entries[0];
  if (!top || typeof top !== 'object') return wait('not-listed');
  if (top.ref !== ref || !SHA_RE.test(String(tip)) || top.after !== tip) return wait('not-listed');
  const at = typeof top.timestamp === 'string' && Number.isFinite(Date.parse(top.timestamp)) ? new Date(Date.parse(top.timestamp)).toISOString() : null;
  if (!at) return wait('not-listed');
  // Newest first is GitHub's promise; an order that breaks it proves nothing.
  if (entries.some((e) => e && typeof e === 'object' && Date.parse(e.timestamp) > Date.parse(at))) return wait('not-listed');
  const a = top.actor;
  if (!a || typeof a !== 'object' || !Number.isSafeInteger(a.id) || a.id < 1) return wait('no-account');
  const login = typeof a.login === 'string' && LOGIN_RE.test(a.login) ? a.login : null;
  if (a.id !== person) return { verdict: 'held', at, by: { id: a.id, login } };
  if (!PUSHES.has(top.activity_type)) return wait('not-a-push');
  return { verdict: 'confirmed', at, login };
}
