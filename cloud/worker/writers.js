/**
 * One save, from the request to the answer: the check of its shape (cloud-save-shape.js), the gate that says who may write
 * where (gate.js) and the store that keeps the text (saves.js), joined.
 *
 * TWO MISTAKES ARE EXPENSIVE HERE, and every rule below is there because of one of them:
 *   - "saved" about a text that is not whole in the store: the person believes it, closes the chat, and the text is gone;
 *   - a key or a password that is kept, or repeated in an answer.
 * In doubt a request is refused, and the answer says that nothing was saved. That costs a second try.
 *
 * WHY THE STEPS STAND IN THIS ORDER. The key is looked for before anything is said about the request: any other refusal may
 * repeat a name, a path or a title, and the key can stand in one of them. Then fields nobody here knows: a field that is
 * dropped in silence is a lost text. Then the shape. Gate and store come last, together in ONE transaction, because a
 * brain without its save, or a brief in sight that is in no save, would look saved and never reach the owner's computer.
 *
 * A REFUSAL INSIDE THE TRANSACTION IS THROWN (`Refusal`) and caught outside. The transaction takes back what was written
 * only when its function throws; a plain "no" as its result would leave the half that came before it. The answer is made
 * inside too, counting included: after the transaction nothing may fail any more, or a save that is there is called lost.
 *
 * ONLY THE CALLER CAN KEEP THIS:
 *   - `app` comes from the sign-in, never from the request: a request is written by a model and can claim to be anybody.
 *   - The gate has heard the newest list of the owner's computer before (`gate.learn`). With an old one it refuses a brain
 *     that was renamed, or lets a handoff into a project that no longer takes them.
 *   - A call that brings no answer is NOT saved, as far as anybody knows. Asked again, the same request is known
 *     (`already_there`); only a handoff becomes a new save, and it takes the place of the first.
 *   - `transaction` and what is handed to it do not wait: no promise, here or in `sha256` and `randomHex`.
 *   - `ok: true` alone does not say that a text was kept. `saved` does: a project that is there already is no error, but
 *     the brief that came with the request was not kept.
 */

import { CLOUD_LABEL } from '../../src/brain/cloud-brain.js';
import { LIMITS, brainSlug, checkBrief, checkHandoff, checkPages, checkStart, cleanLine, findKey, neutraliseProtocol, scopeSlug } from '../../src/brain/cloud-save-shape.js';
import { START_PROJECT, WRITERS } from './catalogue.js';
import { utf8Bytes } from './util.js';

const START = START_PROJECT.name;
const BRIEF = 'save_project_brief';
const HANDOFF = 'save_working_state';
const PAGES = 'compile_to_wiki';

/**
 * The fields each tool keeps, in the order of the catalogue: what an agent is offered and what is kept are one list, so
 * that no field can be offered and then dropped. A Map, because `__proto__` or `constructor` can be asked for as a tool.
 */
const FIELDS = new Map([
  [START, Object.keys(START_PROJECT.inputSchema.properties)],
  ...WRITERS.map((w) => [w.name, [...w.keep, ...Object.keys(w.more)]]),
]);
/** The same inside the entries of a list. */
const ENTRY_FIELDS = new Map([
  ['tasks', ['id', 'state', 'review', 'commit', 'pr', 'note']],
  ['observations', ['statement', 'observedAt', 'observed_at', 'recheck']],
  ['additional_pages', ['path', 'content']],
]);
/** Fields of the same tools at home that mean nothing here. An agent sends them out of habit; that is no reason to refuse its text. */
const LEFT_OUT = ['harness', 'machine', 'seen', 'replace', 'foundations_read', 'broken_link_policy'];
/** What gate and store need as a text. The rest (title, headline …) is asked by the check of the shape. */
const NEEDED = new Map([[START, ['project', 'brief']], [BRIEF, ['domain', 'text', 'base_saved_at']], [HANDOFF, ['domain', 'project', 'scope']], [PAGES, ['domain']]]);
const TEXTS = ['project', 'model', 'source_text'];

const ALMOST_FULL = { saves: 1600, bytes: 16 * 1024 * 1024 };   // of the store's 2,000 and 20 MB
const ID_RE = /^[a-f][0-9a-f]{7}$/;
const ID_TRIES = 200;                   // 6 of 16 draws begin with a letter: 200 bad ones in a row do not happen by chance

const isText = (v) => typeof v === 'string';
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isThere = (v) => v !== undefined && v !== null;
/** Something from outside, to be named in `words`: short and on one line. Whole it could be a letter to the reader. */
const named = (v) => cleanLine(v, 40);

// ── what a person reads ──────────────────────────────────────────────────────

const NOTHING = 'Nothing was saved.';
const PRESS = 'when the owner presses Back up now on their computer.';
const PAGES_LATER = `It becomes pages ${PRESS}`;
const HOME_LATER = `It reaches their computer ${PRESS}`;
const UNREAD = 'Until the owner has read it, agents are told that it is unread.';
const AT_HOME = 'It reached the owner’s computer already.';

/** One sentence for each reason of the gate and the store. */
const REASONS = new Map([
  ['recording-off', 'Recording from this app is switched off on the owner’s server. The owner can switch it on there.'],
  ['not-from-here', 'This app may not write there. Pages and briefs go only into a brain started here with start_project, handoffs also into a project of the owner that takes them. Call list_projects for the exact names.'],
  ['brain-gone', 'This brain was closed or deleted by the owner. Ask them before starting it again.'],
  ['name-unusable', 'No brain can be called that. Use a name with some letters from a to z or digits.'],
  ['name-taken', 'That name and the numbered ones after it are taken. Choose another name.'],
  ['limit-day', 'This app has reached its limit of saves for today. Try again tomorrow (UTC), and keep the text until then.'],
  ['full', 'The server is full. It has room again when the owner presses Back up now on their computer. Keep the text until then.'],
  ['store-asleep', 'The server could not keep it just now. Try again in a few minutes, and keep the text until then.'],
]);
const TOO_MANY_NEW = 'This app has started its number of new projects for today. Try again tomorrow (UTC), and keep the text until then.';

const refusal = (reason, words, more) => ({ ok: false, saved: false, reason, ...more, words: `${NOTHING} ${words}` });
const refusalOf = (reason) => refusal(reason, REASONS.get(reason) || 'The server refused it.');

/** Thrown inside the transaction, so that all of it is taken back. */
class Refusal extends Error {
  constructor(answer) { super(answer.reason); this.answer = answer; }
}

/** An answer in the shape of a tool result. What is not plainly `ok` is marked as an error. */
export function toolResult(answer) {
  const result = { content: [{ type: 'text', text: JSON.stringify(answer ?? null) }] };
  return isObject(answer) && answer.ok === true ? result : { ...result, isError: true };
}

// ── steps 1 to 6: the request alone ──────────────────────────────────────────

/** The first field of `o` that is not in `known`. Object.keys, because `__proto__` in JSON is a field like any other. */
const strangeIn = (o, known) => Object.keys(o).find((k) => !known.includes(k));
/** Only the known fields that hold something, in one order: the same request, written in another order, has the same sha. */
const inOrder = (o, known) => Object.fromEntries(known.filter((k) => Object.hasOwn(o, k) && isThere(o[k])).map((k) => [k, o[k]]));
/** A list, or the single entry the check of a handoff also takes for one. */
const eachOf = (v, fn) => (Array.isArray(v) ? v.map(fn) : fn(v));

/** → { refused } or { fields, notes }: what would be kept, and what has to be said about it. */
function look(tool, sent) {
  const no = (reason, words, more) => ({ refused: refusal(reason, words, more) });
  if (!isObject(sent)) return no('bad-request', 'The arguments must be an object with named fields.');
  let args;
  try {
    // From here on a copy: what is checked is then exactly what is kept, whatever the caller's object does.
    const json = JSON.stringify(sent);
    if (utf8Bytes(json) > LIMITS.requestBytes) return no('too-large', `The request is over ${LIMITS.requestBytes / 1024} KB. Send it in parts.`);
    args = JSON.parse(json);
  } catch { return no('bad-request', 'The arguments cannot be read.'); }
  if (!isObject(args)) return no('bad-request', 'The arguments must be an object with named fields.');

  // Before every other look, on everything that was sent: see the head.
  const key = findKey(args);
  if (key) return no('secret-found', `There is a key or password in it (${key.kind}, ${key.where}). Take it out and send it again; the owner should replace that key.`, { where: key.where, kind: key.kind });

  // An agent that asked for a preview tells the person "nothing is written yet". A save would make that a lie.
  if (isThere(args.dry_run) && args.dry_run !== false) return no('no-preview', 'There is no preview here. Show the text to the person, then send it without dry_run.');

  const known = FIELDS.get(tool);
  const strange = strangeIn(args, [...known, ...LEFT_OUT, 'dry_run']);
  if (strange !== undefined) return no('not-on-phone', `The field "${named(strange)}" is not taken here, and its text would be lost. Put it into another field, or leave it out.`);
  for (const [field, inside] of ENTRY_FIELDS) {
    if (!known.includes(field)) continue;
    for (const entry of [args[field]].flat()) {
      const odd = isObject(entry) ? strangeIn(entry, inside) : undefined;
      if (odd !== undefined) return no('not-on-phone', `The field "${named(odd)}" inside ${field} is not taken here, and its text would be lost. Put it into another field, or leave it out.`, { field });
    }
  }
  const leftOut = LEFT_OUT.filter((k) => isThere(args[k]));
  const notes = leftOut.length ? [`Not kept, because it means nothing here: ${leftOut.join(', ')}.`] : [];

  for (const field of NEEDED.get(tool)) if (!isText(args[field]) || !args[field].trim()) return no('bad-request', `"${field}" is needed, as a text.`, { field });
  for (const field of TEXTS) if (known.includes(field) && isThere(args[field]) && !isText(args[field])) return no('bad-request', `"${field}" must be a text.`, { field });
  if (known.includes('model') && isThere(args.model) && args.model.length > LIMITS.modelChars) return no('too-large', `"model" is over ${LIMITS.modelChars} characters. Send only the name of the model.`, { field: 'model' });

  const fields = inOrder(args, known);
  for (const [field, inside] of ENTRY_FIELDS) {
    if (field in fields) fields[field] = eachOf(fields[field], (entry) => (isObject(entry) ? inOrder(entry, inside) : entry));
  }
  return shape(tool, fields) || { fields, notes };
}

/** Step 6: the check of the shape. Writes scope, task ids and a project's name the way the app does; null when all is well. */
function shape(tool, fields) {
  const no = (reason, words, more) => ({ refused: refusal(reason, words, more) });
  const wrong = tool === PAGES ? checkPages(fields) : tool === HANDOFF ? checkHandoff(fields) : checkBrief(tool === START ? fields.brief : fields.text);
  if (wrong) return no(wrong.reason, wrong.words, wrong.field ? { field: wrong.field } : {});

  if (tool === HANDOFF) {
    const seen = [fields.observations].flat().filter(isObject);
    if (seen.some((o) => [o.observedAt, o.observed_at].some((t) => isThere(t) && !isText(t)))) return no('bad-handoff', 'The time of an observation must be a text.', { field: 'observations' });
    const scope = scopeSlug(fields.scope);
    if (scope === null) return no('bad-handoff', 'This scope cannot be used. Take a short name of letters, digits and hyphens.', { field: 'scope' });
    // The gate compares sign by sign. As they came, `Claude Phone` or ` T-001 ` would lose a task that is its own.
    fields.scope = scope;
    if (fields.tasks) fields.tasks = fields.tasks.map((t) => ({ ...t, id: t.id.trim() }));
  }
  if (tool === START) {
    const name = cleanLine(fields.project);
    if (name.length > LIMITS.nameChars) return no('too-large', `The name is over ${LIMITS.nameChars} characters. Choose a shorter one.`, { field: 'project' });
    // Asked here, not left to the gate: the gate lets a brain be called `foundations`, and the app then refuses its brief
    // and every note at home, for good. The person would have been told that the project is saved.
    const unusable = checkStart(brainSlug(name));
    if (unusable) return no(unusable.reason, unusable.words, { field: 'project' });
    fields.project = name;
  }
  return null;
}

// ── step 7: gate and store ───────────────────────────────────────────────────

/**
 * `saves`, `gate`: openSaves() and openGate() over the same database. `transaction(fn)` gives what `fn` gives, and takes
 * everything back only when `fn` throws. `sha256(text)`: 64 hex digits, `randomHex(bytes)`: both at once.
 */
export function openWriters({ saves, gate, transaction, randomHex, sha256 }) {
  /** One transaction. Whatever was thrown in it, nothing of it is there; what was not foreseen is not told outside. */
  function together(fn) {
    try { return transaction(fn); } catch (err) { return err instanceof Refusal ? err.answer : refusalOf('store-asleep'); }
  }

  /** The answer to a request whose text is in the store, or (`saved: false`) whose project is there with another text. */
  function answer({ n, saved = true, brain, project }, more, words) {
    const { saves: waiting, bytes } = saves.count();
    const full = saved && (waiting >= ALMOST_FULL.saves || bytes >= ALMOST_FULL.bytes)
      ? ['The server is almost full: the owner should press Back up now on their computer soon.'] : [];
    return { ok: true, saved, ...(n === undefined ? {} : { n }), brain, project, waiting, ...more, words: [...words, ...full].join(' ') };
  }

  /** Text and sha as they are kept. With the brain's id in it: a project started again after its deletion is not "there already". */
  function sealed(tool, brain, fields) {
    const body = JSON.stringify(fields);
    return { body, sha: sha256(`${tool}\n${brain}\n${body}`) };
  }

  /** Into the store, or all of it back. `brain` is the id the gate gave, never a name: names change. */
  function keep(request, now) {
    const kept = saves.add({ scope: null, ...request }, now);
    if (!kept.ok) throw new Refusal(refusalOf(kept.reason));
    return kept;
  }

  /**
   * For a brief that is there already. Once its save has left the server no press brings it again, and "when the owner presses"
   * would have the person wait for nothing. Saves leave in order: while any brief of this brain waits, the newest does.
   */
  const whereBrief = (id) => ([START, BRIEF].some((tool) => saves.waiting({ brain: id, tool }).length) ? HOME_LATER : AT_HOME);

  const brainOf = (id) => gate.brains().find((b) => b.id === id);

  function start(app, { project: name, brief }, notes, now) {
    const slug = brainSlug(name);
    const rows = gate.brains();
    let id = null;
    // Eight digits, or 1e234567, are a number to an editor that reads the mark of a brain, and it writes them back changed.
    for (let i = 0; i < ID_TRIES && id === null; i++) { const hex = randomHex(4); if (ID_RE.test(hex) && !rows.some((b) => b.id === hex)) id = hex; }
    if (id === null) throw new Error('writers: no id for a new brain');
    const { body, sha } = sealed(START, id, { project: name, brief });

    /** `project`: how its one project is called. → the answer, or { renamed } when the gate gives the brain another name. */
    const attempt = (project) => together(() => {
      const got = gate.start({ id, name, slug, project, brief, sha, app }, now);
      if (!got.ok) throw new Refusal(got.reason === 'limit-day' ? refusal(got.reason, TOO_MANY_NEW) : refusalOf(got.reason));
      const place = { brain: got.slug, project: got.slug };
      if (got.already) {
        const there = brainOf(got.id);
        const same = there.brief === brief;   // null when the owner's computer has it already: then nobody here can say, so it is not
        return answer({ ...place, saved: same }, { already_there: true, by: got.app, at: got.at, ...(same ? { saved_at: there.briefAt } : {}) }, same
          ? [`The project "${got.slug}" is there already, with exactly this brief.`, whereBrief(got.id), UNREAD, ...notes]
          : [`A project called "${got.slug}" is there already. THE BRIEF YOU SENT WAS NOT SAVED.`, 'Read the one that is there with get_project_context; then change it with save_project_brief, or start the project under another name.', ...notes]);
      }
      // A brain started here has one project, called like the brain. Thrown, so that the brain with two names is taken back.
      if (got.slug !== project) throw new Refusal({ renamed: got.slug });
      const { n } = keep({ app, tool: START, brain: id, project, sha, body }, now);
      return answer({ ...place, n }, { saved_at: brainOf(id).briefAt }, [
        `The project is started and its brief is saved. It is called "${got.slug}" here: use that name as domain and as project.`, PAGES_LATER, UNREAD, ...notes]);
    });

    const first = attempt(slug);
    if (!first.renamed) return first;
    const second = attempt(first.renamed);
    return second.renamed ? refusalOf('store-asleep') : second;
  }

  /** The three tools that write into something that is there. */
  function into(app, tool, fields, notes, now) {
    return together(() => {
      // A brain renamed at home keeps its old project in the gate, and an agent only knows the new name of both.
      const here = gate.brains().find((b) => b.open && b.slug === fields.domain);
      const project = here && fields.project === here.slug ? here.project : fields.project;
      const got = gate.admit({ app, tool, domain: fields.domain, project, scope: fields.scope, tasks: fields.tasks, base: fields.base_saved_at });
      if (!got.ok) {
        if (got.reason === 'brief-moved') return moved(here, got, fields, notes);
        const more = got.now ? { now: got.now } : {};
        throw new Refusal(got.now ? refusal(got.reason, `This brain has another name now: "${named(got.now)}". Send it again with that name.`, more) : refusalOf(got.reason));
      }
      const fromHome = got.brain.startsWith('home:');
      const place = { brain: got.slug, project: fromHome ? got.project : got.slug };
      const row = { app, tool, brain: got.brain, project: got.project };

      if (tool === HANDOFF) {
        const kept = { ...fields };
        const lost = got.notKept;
        if (lost.length) {
          kept.tasks = fields.tasks.filter((t) => !lost.includes(t.id));
          if (!kept.tasks.length) delete kept.tasks;
        }
        const { n, replaced } = keep({ ...row, scope: fields.scope, ...sealed(tool, got.brain, kept) }, now);
        return answer({ ...place, n }, {
          ...(replaced ? { replaced: { app: replaced.app, at: replaced.at } } : {}), ...(lost.length ? { tasks_not_kept: lost } : {}),
        }, [
          'The handoff is saved.', HOME_LATER,
          ...(replaced ? ['It takes the place of the one before it in this scope.'] : []),
          ...(lost.length ? [`Not kept, because the plan does not give them to this scope: ${lost.map(named).join(', ')}.`] : []), ...notes]);
      }

      const text = sealed(tool, got.brain, fields);
      const { n, already } = keep({ ...row, ...text }, now);
      if (tool === PAGES) {
        return answer({ ...place, n }, already ? { already_there: true } : {}, [already ? 'This was saved before, word for word.' : 'It is saved.',
          // Not in the store any more: it was brought home, and a page that was deleted there does not come back by itself.
          already && saves.shaOf(n) === null ? `${AT_HOME} If they deleted it there, change the text to save it again.` : PAGES_LATER, ...notes]);
      }
      // The brief is shown only after the store took it. Its time is what the next writer names as its base, so it must be
      // later than the one before it, always: the same time twice, also by a clock that went back, and somebody who saw
      // the older text could write over one that nobody showed them.
      const base = Date.parse(fields.base_saved_at);
      gate.setBrief(got.brain, { text: fields.text, sha: text.sha }, base >= now ? base + 1 : now);
      return answer({ ...place, n }, { saved_at: brainOf(got.brain).briefAt }, ['The new brief is saved.', HOME_LATER, UNREAD, ...notes]);
    });
  }

  /** The brief was changed since the one this writer saw. Nothing is written here. */
  function moved(here, got, fields, notes) {
    // Its own doing: the first answer got lost, and the same request came again.
    if (got.brief === fields.text) return answer({ brain: here.slug, project: here.slug }, { already_there: true, saved_at: got.at }, ['Exactly this brief is there already.', whereBrief(here.id), UNREAD, ...notes]);
    // The owner's computer has taken the text, so it cannot be shown here. Its time alone would be a licence to write over
    // a text nobody saw.
    if (!isText(got.brief)) throw new Refusal(refusal(got.reason, 'The brief was changed since you read it. Read it again with get_project_context and work your changes into that one.'));
    throw new Refusal(refusal(got.reason, 'The brief was changed since you read it. The one that is there now is in "brief": work your changes into it and send it with this "saved_at" as base_saved_at.', { content_from_apps: CLOUD_LABEL, brief: neutraliseProtocol(got.brief), saved_at: got.at }));
  }

  /** `null` when `tool` is no writing tool; otherwise always an answer, never an error. */
  function write(app, tool, args, now) {
    if (!FIELDS.has(tool)) return null;
    try {
      const { refused, fields, notes } = look(tool, args);
      if (refused) return refused;
      return tool === START ? start(app, fields, notes, now) : into(app, tool, fields, notes, now);
    } catch { return refusalOf('store-asleep'); }
  }

  return { write };
}
