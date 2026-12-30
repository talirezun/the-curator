/**
 * src/brain/cloud-take.js: how the saves come from the person's own server to this computer, a piece at a time.
 *
 * The server numbers what Claude and ChatGPT save, from 1 without a gap, and marks what a computer took, so that two
 * computers do not make the same pages. It lets a save go only when GitHub has it. Here they are fetched and kept
 * (cloud-unsent.js); other code makes pages of them.
 *
 * TWO MISTAKES ARE EXPENSIVE. A save asked for twice costs nothing, so every doubt ends in asking again or in stopping.
 *   - To say "that is all" while a save is still on the server: nobody looks for it, and the backup's number stops before it
 *     for ever. So nothing counts as fetched before keep() has it on the disk, and "that is all" is said only when the
 *     numbers add up without a hole.
 *   - To take over by force what another computer is about to make: every page of it is then made twice.
 *
 * WHAT ONLY THE CALLER CAN KEEP
 *   - One press at a time. Two at once ask for the same pieces, and each reports the other's as its own.
 *   - `proven` is read from the ledgers on GitHub's `main`, never from this disk: what this computer only believes it has
 *     sent would never be asked for again, and would let it go by force past another one.
 *   - `until`: without it only the server decides how long a press lasts.
 *   - A server set up anew gets a new name. A save is known here by its number alone: a store emptied under its old name would
 *     have other texts under the numbers that are here, and they would not be asked for.
 *   - `force` from the start only by the person's own press ("Make them here"). No timer, no second try sets it.
 */

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isCount = (v) => Number.isSafeInteger(v) && v >= 0;

/**
 * `ask(action, json)` → { ok, status, body }, never throws. `unsent`: list() and keep(server, saves). `by`: this computer's
 * id. `proven`: up to this number everything stands on GitHub. `until`: when the press must end, in milliseconds.
 *   { ok: true, took, more, held }     `took`: how many came in whole pieces, also those that were here already; `more`: is
 *                                      something left there; `held`: null, or what the server said of the computer that has
 *                                      them: { by, since, count, last }
 *   { ok: false, why, took, status? }  no-answer (with `status`: 401 is a wrong key, 0 is offline), other-server,
 *                                      other-store, bad-answer, or the code of what could not be read or kept here
 * `held` and `why` can hold foreign words (the server's, the disk's): shown, they are text and nothing else.
 * It stops at the first thing that is wrong. What was kept before stays.
 */
export async function takeSaves({ ask, unsent, server, by, proven, force = false, until = Infinity, now = Date.now } = {}) {
  // Nothing is guessed. A missing `proven` read as 0 is only slow; one read as "all" would leave every save on the server.
  if (typeof ask !== 'function' || typeof unsent?.list !== 'function' || typeof unsent.keep !== 'function' || typeof server !== 'string' || !server
    || typeof by !== 'string' || !by || !isCount(proven) || typeof force !== 'boolean' || typeof until !== 'number' || Number.isNaN(until) || typeof now !== 'function') {
    throw new TypeError('takeSaves: ask, unsent, server, by and proven are needed; force is yes or no, until a time');
  }
  let took = 0;
  const no = (why, more) => ({ ok: false, why, took, ...more });

  /** One question → { body }, or { bad } with the answer to give up with. The same look at every answer, not only the first. */
  async function hear(action, json) {
    const r = await ask(action, json);
    const b = r?.body;
    if (r?.ok !== true || !isObject(b)) return { bad: no('no-answer', { status: r?.status, body: b }) };
    // The address can lead to another server from one piece to the next. Its save 5 is not ours. (A refusal may name none.)
    if (b.server !== server && (b.ok === true || b.server !== undefined)) return { bad: no('other-server') };
    // It never gave the number we go on from: a new store under the old name, which counts from 1 again.
    if (b.ok !== true) return { bad: b.error === 'after-unknown' ? no('other-store') : no('no-answer', { status: r.status, body: b }) };
    if (!isCount(b.settled) || !isCount(b.highest) || b.settled > b.highest) return { bad: no('bad-answer') };
    return { body: b };
  }

  const first = await hear('savesCount');
  if (first.bad) return first.bad;
  const { settled, highest } = first.body;
  let here;
  try { here = new Set((await unsent.list()).filter((e) => e.server === server).map((e) => e.n)); } catch (err) { return no(err.code || 'not-readable'); }
  // A number known here or on GitHub that this server never gave: another store. Taken for known, its first saves would
  // never be asked for, and we would say that nothing waits.
  // (A loop, not Math.max(...here): that throws when very many are here.)
  let known = proven;
  for (const n of here) if (n > known) known = n;
  if (known > highest) return no('other-store');

  // ON FROM THE FIRST HOLE, never from the highest number that is here: with 3 and 4 missing under 5 they would never be asked for.
  let after = Math.max(settled, proven);
  while (here.has(after + 1)) after++;
  if (after >= highest) return { ok: true, took, more: false, held: null };   // asking for a piece would only cost a request

  let whole = after;   // up to here nothing is missing
  let byForce = force;
  for (;;) {
    // Between two pieces only: a piece that was asked for is marked as ours, so it is also kept.
    if (now() >= until) return { ok: true, took, more: true, held: null };
    const { bad, body } = await hear('savesTake', { by, after, force: byForce });
    if (bad) return bad;
    if (body.highest < highest) return no('other-store');   // numbers never go back; with fewer of them a hole would look like the end

    if (body.held !== undefined && body.held !== null) {
      if (!isObject(body.held)) return no('bad-answer');
      // GitHub has all that the other one took; only the server has not heard it yet. Then nothing is made twice, and from here
      // on EVERY piece is asked for by force: the marks still stand there, and the second piece would be "held" again.
      // Held although it was by force: said, or this would ask for ever.
      // WHAT THIS CANNOT PREVENT: the server's force is yes or no for everything after `after`. So it also takes over what a
      // third computer holds (`held` names only ONE), and what the other one took since that answer. Those pages are made
      // twice, no text is lost. Only the server can end it: by passing over foreign marks up to `proven`, and no further.
      if (byForce || !isCount(body.held.last) || body.held.last > proven) return { ok: true, took, more: true, held: body.held };
      byForce = true;
      continue;
    }

    const { saves, more } = body;
    if (!Array.isArray(saves) || typeof more !== 'boolean' || (more && !saves.length)) return no('bad-answer');
    // All are looked at before one is kept. Each number above the one before: an older piece again would go round for ever.
    // And none above the highest it gave: kept, such a number would make every later press end as `other-store`.
    let last = after;
    for (const s of saves) { if (!isObject(s) || !isCount(s.n) || s.n <= last || s.n > body.highest) return no('bad-answer'); last = s.n; }

    // KEPT FIRST, then the next question. The other way round a stop loses a piece the server believes to be here.
    if (saves.length) { try { await unsent.keep(server, saves); } catch (err) { return no(err.code || 'not-kept'); } }
    took += saves.length;
    after = last;
    whole = Math.max(whole, body.settled);   // these left the server because GitHub has them: no hole
    for (const s of saves) if (s.n === whole + 1) whole = s.n;
    // The server's "no more" is not enough for "that is all": a number that did not come is still missing here.
    if (!more) return { ok: true, took, more: whole < body.highest, held: null };
  }
}
