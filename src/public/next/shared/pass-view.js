/**
 * shared/pass-view.js — pure view model for where a project's tasks are
 * (on this computer vs in the cloud), what the action button says, and what
 * failed in Needs you (v4.27.0).
 *
 * Pure, DOM-free, no views/ imports, never throws on bad input.
 */

export const TAKE_IT = 'Take it to the cloud';
export const BRING_IT = 'Bring it back';
/** Said behind the agents' word while GitHub does not let the token look. */
export const NO_RIGHT = 'To check it, The Curator needs a GitHub token that may read pull requests: Setup › GitHub access.';

/** The same place, when the repository is not a personal one: nobody's `Answer:` counts there and nothing rings. */
export const NO_ORGANISATION = 'This repository belongs to an organisation, and that is not supported yet: nothing rings your phone and no answer counts there.';
/** A check that did not come: what to do, on the project's page and on Home. */
export const NOT_CHECKED = 'No check came for 3 hours: press Run now for your cloud agent, or look yourself and merge.';
/** The order no longer matches: an answer does not help, sending it again does. */
export const ORDER_CHANGED = 'Its order was changed after it was sent, so nothing was built. Ask your agent to send it again.';

/** `pass-stop` is on: one row for the project, never one for each task. */
export const STOPPED = 'The cloud agents are stopped';
export const stoppedDetail = (pr) => 'The label pass-stop is on ' + (Number.isInteger(pr) && pr > 0 ? 'pull request #' + pr : 'a pull request') + '. To let them go on, take it off on GitHub and press Run now.';

/** What is out besides the tasks in the cloud, in the one order of the project's line and Home's row. */
function restWords(c, back = c.cloud > 0) {
  return [
    c.notTaken > 0 ? c.notTaken + ' not taken yet' : '',
    c.stopped > 0 ? c.stopped + ' stopped' : '',
    c.elsewhere > 0 ? c.elsewhere + ' on another computer' : '',
    c.back > 0 && back ? c.back + ' finished' : '',
    c.closed > 0 ? c.closed + ' closed without a merge' : '',
  ].filter(Boolean);
}
const noneThere = (back) => (back === 0 ? 'No task in the cloud' : back === 1 ? '1 task finished in the cloud' : back + ' tasks finished in the cloud');
/** Home's row about a project's tasks out there: the same counts, and where nothing is in the cloud the same words, as the project's own line. What
 *  `pass-stop` holds is not in it: that has a row of its own. '' when nothing else is out. Pure. */
export function homeWords(counts) {
  const c = { ...counts, elsewhere: 0, stopped: 0 };
  if (!(c.cloud || c.notTaken || c.back || c.closed)) return '';
  return [c.cloud > 0 ? (c.cloud === 1 ? '1 task is' : c.cloud + ' tasks are') + ' in the cloud' : noneThere(c.back), ...restWords(c)].join(', ');
}

const CHECK_PLACES = new Set(['cloud', 'here', 'not-sent', 'not-taken', 'back']);
const REPORT_PLACES = new Set(['cloud', 'here', 'not-sent']);
const FINISHED_STATES = new Set(['merged', 'done', 'canceled', 'cancelled']);

function isObj(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function cleanStr(v) {
  return typeof v === 'string' ? v.trim() : '';
}

function normState(v) {
  return typeof v === 'string' ? v.trim().toLowerCase().replace(/\s+/g, '-') : '';
}

function formatClock(clock, iso) {
  if (typeof clock !== 'function' || iso == null || iso === '') return '';
  try {
    const out = clock(iso);
    return typeof out === 'string' ? out.trim() : '';
  } catch {
    return '';
  }
}

function safeGithubUrl(v) {
  return typeof v === 'string' && v.startsWith('https://github.com/') ? v : null;
}

function formatPlaceWords(entry, clock) {
  if (entry.place === 'cloud') {
    if (entry.asks === true) return 'in the cloud · waits for your answer';
    // Taken only when an agent really took it; until then it lies there, sent.
    const at = formatClock(clock, entry.taken ? entry.takenAt : entry.sentAt);
    const tail = entry.taken ? ' · taken' + (at ? ' ' + at : '') : at ? ' · sent ' + at : '';
    return 'in the cloud' + tail;
  }
  if (entry.place === 'not-taken') {
    if (entry.stopped === true && entry.order !== true) return 'in the cloud · stopped';
    return 'in the cloud · not taken yet';
  }
  return '';
}

/**
 * Compute the project page's cloud-pass summary, button choice, Needs you rows,
 * per-task place words, counts, and change mark.
 *
 * @param {{
 *   check?: { state?: 'none'|'unknown'|'checked', checkedAt?: string, ended?: Array<{ id?: string, closed?: boolean }>, tasks?: Array<{ id?: string, place?: string, taken?: boolean, lab?: string, since?: string, pr?: unknown }>, mainChanged?: unknown },
 *   report?: { repository?: string, by?: string, items?: Array<{ id?: string, task?: string, harness?: string, label?: string, place?: string, sentAt?: string, takenAt?: string, open?: boolean }> },
 *   tasks?: Array<{ id?: string, title?: string, state?: string, here?: boolean }>,
 *   asks?: Array<{ id?: string, since?: string|null, pr?: number|null, url?: string|null, q?: string, opened?: { at?: string }, news?: boolean }>,
 *   stuck?: Array<{ id?: string, what?: 'unchecked'|'order'|'stopped', pr?: number|null }>,
 *   by?: string,
 *   clock?: (iso: string) => string,
 *   age?: (iso: string) => string
 * }} [input]
 */
export function passView(input) {
  const opts = isObj(input) ? input : {};
  const checkObj = isObj(opts.check) ? opts.check : null;
  const reportObj = isObj(opts.report) ? opts.report : null;
  const taskList = Array.isArray(opts.tasks) ? opts.tasks : [];
  const asksList = Array.isArray(opts.asks) ? opts.asks : [];
  const clock = opts.clock;
  const age = opts.age;

  const checkState = checkObj && (checkObj.state === 'checked' || checkObj.state === 'unknown' || checkObj.state === 'none')
    ? checkObj.state
    : 'none';
  const isChecked = checkState === 'checked';

  const byName = cleanStr(opts.by) || cleanStr(reportObj && reportObj.by) || 'Your agent';
  const repository = reportObj && typeof reportObj.repository === 'string' && reportObj.repository
    ? reportObj.repository
    : null;

  // Index plan tasks in order and collect finished task IDs (step 2).
  const taskOrder = [];
  const taskById = new Map();
  const finishedIds = new Set();
  for (const t of taskList) {
    if (!isObj(t)) continue;
    const id = cleanStr(t.id);
    if (!id) continue;
    if (!taskById.has(id)) taskOrder.push(id);
    taskById.set(id, t);
    if (FINISHED_STATES.has(normState(t.state))) {
      finishedIds.add(id);
    } else {
      finishedIds.delete(id);
    }
  }

  // Index valid report items by key (task id or 'w:' + item.id).
  const reportItems = Array.isArray(reportObj && reportObj.items) ? reportObj.items : [];
  const reportByKey = new Map();
  for (const item of reportItems) {
    if (!isObj(item)) continue;
    if (typeof item.place !== 'string' || !REPORT_PLACES.has(item.place)) continue;
    const taskId = cleanStr(item.task);
    const itemId = cleanStr(item.id);
    const hasTask = Boolean(taskId);
    const key = hasTask ? taskId : (itemId ? 'w:' + itemId : '');
    if (!key) continue;
    if (hasTask && finishedIds.has(taskId)) continue;
    reportByKey.set(key, {
      place: item.place,
      sentAt: typeof item.sentAt === 'string' ? item.sentAt : null,
      takenAt: typeof item.takenAt === 'string' ? item.takenAt : null,
      open: item.open,
      hasTask,
    });
  }

  // Step 1: build internal places map.
  const rawPlaces = new Map();

  if (isChecked) {
    const checkTasks = Array.isArray(checkObj.tasks) ? checkObj.tasks : [];
    for (const ct of checkTasks) {
      if (!isObj(ct)) continue;
      const id = cleanStr(ct.id);
      if (!id || finishedIds.has(id)) continue;
      if (typeof ct.place !== 'string' || !CHECK_PLACES.has(ct.place)) continue;
      const rep = ct.place === 'cloud' ? reportByKey.get(id) : null;
      // GitHub still shows it hung, but the newest report says it is on a computer again (asked back and at work here,
      // or never left): the label may not be changed yet. Work that runs here is never promised away.
      if (rep && rep.place === 'here') {
        rawPlaces.set(id, { place: 'here', sentAt: null, takenAt: null, taken: false, source: 'report', open: rep.open === true, hasTask: true });
        continue;
      }
      rawPlaces.set(id, {
        place: ct.place,
        // GitHub decides whether an agent took it (a claim is there); a label the sender set himself, or a report, proves nothing.
        // `since` is the claim's time once taken, else when it was put there.
        sentAt: ct.taken === true ? null : (rep && rep.sentAt) || (typeof ct.since === 'string' ? ct.since : null),
        takenAt: ct.taken === true ? (typeof ct.since === 'string' && ct.since) || (rep && rep.takenAt) || null : null,
        taken: ct.taken === true,
        source: 'check',
        open: true,
        hasTask: true,
        // The check says so of a task in progress on another computer: closing this one does not stop it, but it is not in the cloud either.
        elsewhere: ct.place === 'here' && ct.onThis === false,
        // Finished there, and nobody asked for it back yet (the agents' report says which were sent and are still out).
        closed: ct.place === 'back' && ct.closed === true,
        stopped: ct.stopped === true,
        order: ct.order === true,
        waits: ct.place === 'back' && !!reportByKey.get(id) && reportByKey.get(id).open === true,
      });
    }

    // Report items for tasks the check does not know.
    for (const [key, rep] of reportByKey) {
      if (rawPlaces.has(key)) continue;
      if (rep.open === false) continue;
      const place = rep.place === 'cloud' ? 'here' : rep.place;
      rawPlaces.set(key, {
        place,
        sentAt: rep.sentAt,
        takenAt: rep.takenAt,
        taken: Boolean(rep.takenAt),
        source: 'report',
        open: rep.open === true,
        hasTask: rep.hasTask,
      });
    }
  } else {
    // What the last look saw finished or closed is not "in the cloud" again only because that look is some minutes old.
    const ended = new Map((Array.isArray(checkObj && checkObj.ended) ? checkObj.ended : []).filter(isObj).map((t) => [cleanStr(t.id), t]));
    for (const [key, rep] of reportByKey) {
      const end = rep.place === 'cloud' ? ended.get(key) : null;
      if (end) {
        rawPlaces.set(key, { place: 'back', sentAt: null, takenAt: null, taken: false, source: 'check', open: true, hasTask: true, closed: end.closed === true, waits: rep.open === true });
        continue;
      }
      // Brought back and at work here again: an ordinary task, nothing to say. One that finishes there (open false) keeps its place.
      if (rep.open === false && rep.place !== 'cloud') continue;
      rawPlaces.set(key, {
        place: rep.place,
        sentAt: rep.sentAt,
        takenAt: rep.takenAt,
        taken: Boolean(rep.takenAt),
        source: 'report',
        open: rep.open === true,
        hasTask: rep.hasTask,
      });
    }
  }

  // Index waiting cloud questions (asks): finished tasks ignored; first entry per id wins.
  const asksById = new Map();
  for (const a of asksList) {
    if (!isObj(a)) continue;
    const id = cleanStr(a.id);
    if (!id || finishedIds.has(id) || asksById.has(id)) continue;
    const pr = Number.isInteger(a.pr) && a.pr > 0 ? a.pr : null;
    const openedAt = isObj(a.opened) ? cleanStr(a.opened.at) : '';
    asksById.set(id, {
      id,
      since: cleanStr(a.since) || null,
      pr,
      url: safeGithubUrl(a.url),
      q: cleanStr(a.q),
      opened: openedAt ? { at: openedAt } : null,
      news: a.news === true,
    });
  }

  // Apply asks to places: cloud gets asks: true; absent id becomes cloud (source 'check', open true); non-cloud place wins.
  for (const id of asksById.keys()) {
    const existing = rawPlaces.get(id);
    if (existing) {
      if (existing.place === 'cloud') existing.asks = true;
    } else {
      rawPlaces.set(id, {
        place: 'cloud',
        sentAt: null,
        takenAt: null,
        taken: false,
        source: 'check',
        open: true,
        hasTask: taskById.has(id),
        asks: true,
      });
    }
  }

  // What stands still without a question (pass-check.js stuckOf): no check came, or the order no longer matches.
  for (const x of Array.isArray(opts.stuck) ? opts.stuck : []) {
    const id = isObj(x) ? cleanStr(x.id) : '';
    if (!id || finishedIds.has(id) || (x.what !== 'unchecked' && x.what !== 'order')) continue;
    const had = rawPlaces.get(id);
    if (had && had.place !== 'cloud' && had.place !== 'not-taken') continue;
    const entry = had || { place: 'cloud', sentAt: null, takenAt: null, taken: false, source: 'check', open: true, hasTask: taskById.has(id) };
    if (x.what === 'order') { entry.place = 'not-taken'; entry.order = true; } else if (entry.place === 'cloud') entry.unchecked = true;
    rawPlaces.set(id, entry);
  }

  // STOP, as the look saw it: of this answer, or kept from the last one.
  const stopKept = (Array.isArray(opts.stuck) ? opts.stuck : []).find((x) => isObj(x) && x.what === 'stopped') || null;
  const stop = !!stopKept || [...rawPlaces.values()].some((e) => e.stopped === true);

  // Steps 3, 4, 5: counts and out.
  let cloud = 0;
  let taken = 0;
  let asks = 0;
  let herePlaces = 0;
  let notSent = 0;
  let notTaken = 0;
  let back = 0;
  let closed = 0;
  let elsewhere = 0;
  let stopped = 0;
  let out = 0;

  for (const entry of rawPlaces.values()) {
    if (entry.place === 'cloud') {
      cloud++;
      if (entry.taken) taken++;
      if (entry.asks === true) asks++;
      if (entry.source === 'check' || entry.open === true) out++;
    } else if (entry.place === 'not-taken') {
      if (entry.stopped === true && entry.order !== true) stopped++; else notTaken++;
      if (entry.source === 'check' || entry.open === true) out++;
    } else if (entry.place === 'here') {
      if (entry.elsewhere) elsewhere++; else herePlaces++;
    } else if (entry.place === 'not-sent') {
      notSent++;
    } else if (entry.place === 'back') {
      if (entry.closed) closed++; else back++;
      if (entry.waits) out++;
    }
  }

  // Step 4: silent local agent tasks count as 'here' only when (out > 0 || notSent > 0).
  let silentHere = 0;
  if (out > 0 || notSent > 0) {
    for (const id of taskOrder) {
      if (finishedIds.has(id) || rawPlaces.has(id)) continue;
      const t = taskById.get(id);
      if (t && t.here === true && normState(t.state) === 'in-progress') {
        silentHere++;
      }
    }
  }

  const here = herePlaces + notSent + silentHere;
  const counts = { cloud, taken, asks, here, notTaken, back, notSent, elsewhere, closed, ...(stopped ? { stopped } : {}) };

  // Step 6: summary line.
  let line = '';
  if (out > 0 || cloud > 0 || notSent > 0) {
    const rest = (here > 0 ? [here + ' still here'] : []).concat(restWords(counts)).join(', ');

    // Nothing out there any more, and GitHub showed it: no agent's word is needed for that.
    if (isChecked || (cloud === 0 && back + closed > 0)) {
      let head;
      if (asks > 0) {
        if (asks === cloud) {
          head = (cloud === 1 ? '1 task in the cloud waits' : cloud + ' tasks in the cloud wait') + ' for your answer';
        } else {
          head = cloud + ' tasks in the cloud, ' + (asks === 1 ? '1 waits' : asks + ' wait') + ' for your answer';
        }
      } else {
        head = cloud === 0
          ? noneThere(back)
          // Nobody took any of them yet: they were sent, and no more is said.
          : (cloud === 1 ? '1 task' : cloud + ' tasks') + (taken ? ' in the cloud' : ' sent to the cloud');
      }
      line = head + (rest ? ', ' + rest : '') + '.';
      if (cloud > 0 && !rest && !stop) {
        line += ' You can close this computer.';
      }
    } else {
      if (asks > 0) {
        const head = asks === cloud
          ? (cloud === 1 ? '1 task in the cloud waits' : cloud + ' tasks in the cloud wait') + ' for your answer'
          : cloud + ' tasks are in the cloud, ' + (asks === 1 ? '1 waits' : asks + ' wait') + ' for your answer';
        line = byName + ' says ' + head + (rest ? ', ' + rest : '') + '.';
      } else {
        const head = cloud === 0
          ? 'no task is'
          : cloud === 1
            ? taken ? '1 task is' : '1 task was sent'
            : cloud + (taken ? ' tasks are' : ' tasks were sent');
        line = byName + ' says ' + head + (cloud && !taken ? ' to the cloud' : ' in the cloud') + (rest ? ', ' + rest : '') + '.';
      }
      // Why there is no more than their word, where a press can mend it: the saved token may not list pull requests.
      if (checkState === 'unknown' && checkObj.why === 'no-right') line += ' ' + NO_RIGHT;
    }
  }
  if (checkState === 'unknown' && checkObj.why === 'organisation') line = [line, NO_ORGANISATION].filter(Boolean).join(' ');

  // Step 7: button.
  const button = out > 0 && notSent === 0 ? 'back' : 'leave';

  // Step 8: Needs you rows in task order (plan tasks first, then remaining keys).
  const orderedKeys = [];
  const seenKeys = new Set();
  for (const id of taskOrder) {
    if (rawPlaces.has(id)) {
      orderedKeys.push(id);
      seenKeys.add(id);
    }
  }
  for (const key of rawPlaces.keys()) {
    if (!seenKeys.has(key)) {
      orderedKeys.push(key);
      seenKeys.add(key);
    }
  }

  const taskLabel = (key) => {
    const t = taskById.get(key);
    const title = t ? cleanStr(t.title) : '';
    return title ? key + ' ' + title : key;
  };

  const rows = [];
  for (const key of orderedKeys) {
    const entry = rawPlaces.get(key);
    if (!entry || entry.place !== 'cloud' || entry.asks !== true) continue;
    const ask = asksById.get(key);
    if (!ask) continue;
    const label = ask.pr ? 'Open #' + ask.pr : 'Open on GitHub';
    let detail = 'In the cloud.';
    if (ask.opened) {
      const a = formatClock(age, ask.opened.at);
      detail = 'Opened ' + (a || 'earlier') + ', waiting for your answer.';
    } else if (ask.news) {
      detail = 'Asked something new since you opened it.';
    } else if (ask.since) {
      const c = formatClock(clock, ask.since);
      detail = c ? 'In the cloud, since ' + c + '.' : 'In the cloud.';
    }
    rows.push({
      kind: 'asks',
      id: key,
      reason: key + ' waits for your answer',
      detail,
      icon: 'cloud',
      q: ask.q,
      url: ask.url,
      pr: ask.pr,
      label,
      ...(ask.opened ? { opened: ask.opened, calm: true } : {}),
    });
  }
  for (const key of orderedKeys) {
    const entry = rawPlaces.get(key);
    if (entry.place !== 'not-sent') continue;
    rows.push({
      kind: 'not-sent',
      id: key,
      reason: entry.hasTask
        ? taskLabel(key) + ' was not sent'
        : 'One piece of work was not sent',
      detail: 'No agent in the cloud can take it. It stays on this computer and stops when you close it.',
      icon: 'cloud',
    });
  }
  if (stop) rows.push({ kind: 'stopped', id: 'stop', reason: STOPPED, detail: stoppedDetail(stopKept && stopKept.pr), icon: 'cloud' });
  for (const key of orderedKeys) {
    const entry = rawPlaces.get(key);
    if (entry.place !== 'not-taken' || (entry.stopped === true && entry.order !== true)) continue;
    rows.push({
      kind: entry.order ? 'order' : 'not-taken',
      id: key,
      reason: taskLabel(key) + ' was not taken',
      detail: entry.order ? ORDER_CHANGED : 'It is on GitHub, but no agent in the cloud has begun it.',
      icon: 'cloud',
    });
  }
  for (const key of orderedKeys) {
    if (rawPlaces.get(key).unchecked !== true) continue;
    rows.push({ kind: 'not-checked', id: key, reason: taskLabel(key) + ' was not checked', detail: NOT_CHECKED, icon: 'cloud' });
  }
  if (isChecked && checkObj.mainChanged) {
    rows.push({
      kind: 'main',
      id: 'main',
      reason: 'main was changed without a pull request',
      detail: 'Look at the change on GitHub before you go on.',
      icon: 'cloud',
    });
  }

  // Step 9: public places map with placeWords.
  const places = new Map();
  for (const [key, entry] of rawPlaces) {
    places.set(key, {
      place: entry.place,
      words: formatPlaceWords(entry, clock),
    });
  }

  const source = isChecked ? 'checked' : rawPlaces.size > 0 ? 'reported' : 'none';
  const mark = JSON.stringify([button, line, rows.map((r) => [r.kind, r.id])]);

  return {
    source,
    button,
    line,
    rows,
    places,
    counts,
    out,
    repository,
    mark,
  };
}

/**
 * Words for a task's place from a passView result, or ''.
 *
 * @param {{ places?: Map<string, { place: string, words: string }> }} view
 * @param {string} taskId
 * @returns {string}
 */
export function placeWordsOf(view, taskId) {
  if (!isObj(view) || !(view.places instanceof Map)) return '';
  if (typeof taskId !== 'string' || !taskId) return '';
  const entry = view.places.get(taskId);
  return entry && typeof entry.words === 'string' ? entry.words : '';
}
