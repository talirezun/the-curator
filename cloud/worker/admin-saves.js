/**
 * What the owner's computer may ask of the kept saves: the switch per app, taking them, counting them.
 *
 * THE EXPENSIVE MISTAKE IS LETTING A SAVE GO THAT STANDS NOWHERE ELSE: that text is lost for good. One that stays too
 * long costs nothing. So every doubt here ends in "keep", and only hear() lets anything go.
 *
 * HOW A SAVE LEAVES. The computer takes the saves, makes pages of them and backs them up to GitHub. That backup also
 * publishes a list, the manifest, with `through`: up to this number everything stands on GitHub (how the number comes
 * about: src/brain/cloud-ledger.js). hear() believes it only with the `sha` of that very save. WITHOUT THE SHA a list made
 * for an earlier store of the same name, which also counted from 1, would delete saves that no computer has seen.
 *
 * LETTING GO COMES FIRST in every question, before taking and before counting. The other way round a computer hears
 * "held by another one" about saves that stand on GitHub, takes some of them a second time, and removing the server never
 * sees that nothing waits. A list that could not be read is no reason to refuse: the answer then says `heard: false`.
 *
 * WHAT ONLY THE CALLER CAN KEEP, and what breaks without it:
 *   - It runs every function inside ONE transaction. A stop in the middle could leave the gate ahead of the store.
 *   - It reads the manifest from the owner's own branch, never from a request: whoever writes the list decides what is
 *     deleted and which projects take notes. `null` when GitHub did not answer.
 *   - A computer that goes on by force sends `force` with every piece (and `up_to`, if it does so by itself). Without it
 *     the second piece can be "held" again.
 *
 * No clock, no chance, no network, nothing printed. Checked by scripts/test-cloud-admin-saves.js.
 */

const COMPUTER_RE = /^[0-9a-f]{4,16}$/;   // an install id, as src/brain/paths.js has it
const SHA_RE = /^[0-9a-f]{64}$/;
/** What a computer gets of a save. Who took it before is not its business: the store's own columns stay here. */
const HANDED_OUT = ['n', 'at', 'app', 'tool', 'brain', 'project', 'scope', 'sha', 'body'];

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isCount = (v) => Number.isSafeInteger(v) && v >= 0;
/** Only what the text itself says: `__proto__` in it, or a name every object has, is no field. */
const own = (o, k) => (isObject(o) && Object.hasOwn(o, k) ? o[k] : undefined);
const no = (error, more) => ({ ok: false, error, ...more });

/** `saves` from openSaves, `gate` from openGate, over the same database; `server`: the name of this server. */
export function openAdminSaves({ saves, gate, server }) {
  // Without a name of its own this server could not tell its list from another one's.
  if (typeof server !== 'string' || !server) throw new TypeError('admin-saves: the name of this server is missing');

  /** The `cloud` part of a list when it is proven to be about THIS store, else null. */
  function cloudOf(manifest) {
    const cloud = own(manifest, 'cloud');
    if (own(cloud, 'v') !== 1 || own(cloud, 'server') !== server || !isObject(own(cloud, 'brains'))) return null;
    const through = own(cloud, 'through');
    const { highest, settled } = saves.count();
    // A number never given: the saves that get it later would be born as "already on GitHub".
    if (!isCount(through) || through > highest) return null;
    if (through > settled) {
      // The form is asked too: a save can be kept without a sha, and null equal to null would prove nothing.
      const sha = own(cloud, 'sha');
      if (typeof sha !== 'string' || !SHA_RE.test(sha) || sha !== saves.shaOf(through)) return null;
    }
    return cloud;   // at or below `settled` nothing is left to compare with, and nothing more can leave
  }

  /** Listen to what the owner's computer published → did its `cloud` part count? The only place where saves leave. */
  function hear(manifest) {
    if (!isObject(manifest)) return false;
    const names = own(manifest, 'list_domains');
    const domains = own(names, 'domains');
    const cloud = cloudOf(manifest);
    // A list that does not count is heard without its `cloud` part. With it the gate, which cannot know the sha, would
    // learn projects and brains from another store's list. The names are safe: such a list can only add some.
    const taken = gate.learn(cloud ? { list_domains: names, cloud } : { list_domains: names }, server, saves.count().highest);
    if (Array.isArray(domains) && domains.every((d) => typeof d === 'string') && saves.getMeta('admin:names') === null) saves.setMeta('admin:names', 'heard');
    // The gate refuses a list older than its last one and then answers with that one's number.
    if (!cloud || taken !== cloud.through) return false;
    saves.settle(cloud.through);
    return true;
  }

  /** What every answer says. Asked AFTER hear(), so that the numbers are those that count now. */
  function standing(heard) {
    const { settled, highest } = saves.count();
    return { server, heard, settled, highest };
  }

  function recording(change, manifest) {
    // Understood whole or not at all, and before anything is written. The gate says which apps there are.
    const asked = change === undefined ? [] : isObject(change) ? Object.entries(change) : null;
    const apps = Object.keys(gate.recording());
    if (!asked || (change !== undefined && !asked.length) || !asked.every(([app, on]) => apps.includes(app) && typeof on === 'boolean')) return no('bad-request');

    const heard = hear(manifest);
    // Off first, and always: also when the same request wants another app on and is refused for it.
    for (const [app, on] of asked) if (!on) gate.setRecording(app, false);
    const wanted = asked.filter(([, on]) => on);
    // An app that records can start a brain. Before the names from home are known it could take one of them.
    if (wanted.length && saves.getMeta('admin:names') === null) return no('names-unknown', { ...standing(heard), recording: gate.recording() });
    for (const [app] of wanted) gate.setRecording(app, true);
    return { ok: true, ...standing(heard), recording: gate.recording() };
  }

  function take(request, manifest, now) {
    const by = own(request, 'by');
    const { after = 0, force = false } = { after: own(request, 'after'), force: own(request, 'force') };
    // The store reads a wrong `after` as 0 and a wrong `force` as no. Here that would mark saves nobody asked for.
    if (typeof by !== 'string' || !COMPUTER_RE.test(by) || !isCount(after) || typeof force !== 'boolean') return no('bad-request');
    // A computer that goes on by itself knows only up to where GitHub has everything. By force over ALL marks it would also
    // get what another one took a moment ago, and that would be made into pages twice. Only his own press goes over all.
    const upTo = own(request, 'up_to');
    if (upTo !== undefined && !(force && isCount(upTo))) return no('bad-request');

    const stand = standing(hear(manifest));
    // It remembers a number of another store. An empty list would tell it that nothing waits here.
    if (after > stand.highest) return no('after-unknown', stand);
    const got = saves.take({ by, after, force, upTo: upTo ?? null }, now);
    if (got.held) return { ok: true, ...stand, held: got.held };
    return { ok: true, ...stand, saves: got.saves.map((row) => Object.fromEntries(HANDED_OUT.map((k) => [k, row[k]]))), more: got.more };
  }

  function count(manifest) {
    const heard = hear(manifest);   // before counting, or saves that stand on GitHub are still counted
    return { ok: true, server, heard, ...saves.count(), recording: gate.recording() };
  }

  return { hear, recording, take, count };
}
