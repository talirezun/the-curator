/**
 * The kept saves, joined to the server: what the Durable Object named `saves` does (class PairingGate in state.js). Store,
 * gate, writers, the owner's questions and the two overlays are finished pieces; each says in its head what only its caller
 * can keep. This file is that caller, together with a few lines in index.js and tools.js.
 *
 * THREE MISTAKES ARE EXPENSIVE HERE:
 *   - a save that passes for kept and is not. So a save has one transaction, made by writers.js, and only its answer is
 *     passed on. Whatever breaks on the way becomes "not saved", never silence;
 *   - a text let go because of a list that is not the owner's newest, or is not for this server. So only hear() listens,
 *     to what the Worker itself read from the owner's branch, and only under a name of its own (serverOf). A request can
 *     bring neither: whoever writes the list decides what is deleted and which projects take notes;
 *   - an answer that changes for a person who never switched recording on. So show() gives `null` as long as no app
 *     records, and the Worker then goes the way it went before this file was there.
 *
 * WHY ALL OF IT IS IN THE OBJECT. It takes one call at a time and nothing here waits (no promise), so gate, store and
 * overlay see one moment: between two calls a save could leave the one and not be in the other yet. And its work is not
 * under the 10 ms that a question has in the free Worker.
 *
 * WHY LISTENING HAS A TRANSACTION OF ITS OWN BEFORE A SAVE. transactionSync does not go into itself, and writers.js has to
 * open its own one to take a refused save back whole. A list that was heard is true also when the save after it fails.
 *
 * WHEN LISTENING THROWS, all of it is taken back and the question is answered without a list. Otherwise one bad list would
 * keep the owner from switching off, and the saves from being counted and taken. Nothing leaves without a list, so this
 * errs on the side that keeps.
 *
 * WHAT GOES IN AND OUT IS PLAIN DATA: a call to the object is copied on its way. TIME is the object's own clock, never a
 * caller's: the limit of a day and the time of a brief hang on it.
 *
 * Checked by scripts/test-cloud-records.js, which asks the built server over HTTP.
 */

import { createHash } from 'node:crypto';
import { openSaves } from './saves.js';
import { openGate } from './gate.js';
import { openWriters } from './writers.js';
import { openAdminSaves } from './admin-saves.js';
import { overlayPages } from './overlay-pages.js';
import { overlayProject } from './overlay-projects.js';
import { randomHex } from './util.js';

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const own = (o, k) => (isObject(o) && Object.hasOwn(o, k) ? o[k] : undefined);

// ── for the Worker, outside the object ───────────────────────────────────────

/**
 * The name of this server, from the address it was asked under, or null: then there are no kept saves at all. The owner's
 * computer writes its list for exactly this name. Under another address (a test address of Cloudflare, a domain of the
 * owner's) nobody could tell whether a list is meant for this store.
 */
export function serverOf(url) {
  const name = new URL(url).hostname.split('.')[0];
  return /^curator-[0-9a-f]{6}$/.test(name) ? name : null;
}

/** Of a manifest only what the gate listens to: the names of the brains and the part for this server. */
export function listFrom(manifest) {
  return isObject(manifest) ? { list_domains: { domains: own(own(manifest, 'list_domains'), 'domains') }, cloud: own(manifest, 'cloud') } : null;
}

/**
 * May the published notes of this project be opened for questions? Only when the list takes notes for it, or its brain was
 * started here. In any other project a question in a note was not asked from here and is nobody's business.
 */
export function takesNotes(manifest, { domain, project }, server) {
  const cloud = own(manifest, 'cloud');
  if (own(cloud, 'server') !== server) return false;
  const handoffs = own(cloud, 'handoffs');
  const brains = own(cloud, 'brains');
  return (Array.isArray(handoffs) && handoffs.some((h) => own(h, 'domain') === domain && own(h, 'project') === project))
    || (isObject(brains) && Object.values(brains).some((b) => own(b, 'open') === true && own(b, 'slug') === domain));
}

// ── in the object ────────────────────────────────────────────────────────────

/** `storage`: the object's `ctx.storage`. → ask(server, what, asked), which answers at once or throws. */
export function openRecords(storage) {
  const transaction = (fn) => storage.transactionSync(fn);
  const { saves, gate } = transaction(() => {
    const store = openSaves(storage.sql);
    return { saves: store, gate: openGate(storage.sql, store) };
  });
  // crypto.subtle only answers with a promise, and a transaction takes none.
  const sha256 = (text) => createHash('sha256').update(text).digest('hex');
  const writers = openWriters({ saves, gate, transaction, randomHex, sha256 });
  let owner = null;                     // the owner's questions, under the name of this server
  let heard = null;                     // the last list, as text: a list that was heard says nothing new

  function hear(list) {
    if (!list) return;
    try { transaction(() => owner.hear(list)); heard = JSON.stringify(list); } catch { heard = null; }   // see the head
  }

  const state = () => ({ recording: gate.recording(), kept: saves.count().highest > 0 });

  /** One save. `app` is the app of the sign-in: the Worker sets it, the request cannot. */
  function write({ app, tool, args, list }) {
    hear(list);
    return writers.write(app, tool, args, Date.now());
  }

  /** The published answer with what waits laid over it, or null when no app records. */
  function show({ tool, args, result, list, projects, scopes }) {
    if (!Object.values(gate.recording()).includes(true)) return null;
    // Before it is shown: what the last backup made into pages would stand there twice.
    if (JSON.stringify(list) !== heard) hear(list);
    const brains = gate.brains();
    // Each overlay gets only the rows it shows, and what it only counts is counted: the texts of all saves can be 20 MB.
    const waits = (kind) => (brain) => saves.waiting({ brain, tool: kind });
    const pages = overlayPages(tool, args, result, {
      brains, published: list.list_domains.domains, waiting: waits('compile_to_wiki'), count: saves.countOf, search: saves.search,
    });
    return { result: overlayProject(tool, args, pages, { brains, projects, scopes, waiting: waits('save_working_state') }) };
  }

  /** A question of the owner's computer: listening and answering in one transaction (admin-saves.js). */
  function admin({ question, body, list }) {
    const now = Date.now();
    const answer = (l) => transaction(() => {
      if (question === 'recording') return owner.recording(own(body, 'recording'), l);
      if (question === 'take') return owner.take(body, l, now);
      return { ...owner.count(l), limit_today: saves.fullToday(now) };
    });
    try { return answer(list); } catch { return answer(null); }   // see the head: switching off must always work
  }

  const does = new Map([['state', state], ['write', write], ['show', show], ['admin', admin]]);
  let name = null;
  return function ask(server, what, asked) {
    if (server !== name) { owner = openAdminSaves({ saves, gate, server }); name = server; heard = null; }
    return does.get(what)(asked);
  };
}
