/**
 * src/brain/cloud-manifest.js: what this computer tells the person's server with a backup: the part `cloud` of the list
 * (`manifest.json` on the branch `curator-cloud`) that cloud-publish.js sends.
 *
 * The server keeps what Claude and ChatGPT save until this list says that it stands on GitHub (`through`); it lets those
 * brains and projects be written into that this list names. It cannot ask back. So there are two expensive mistakes:
 *
 *   A NUMBER THAT IS TOO HIGH: the server deletes a text that stands nowhere.
 *   A BRAIN OR A PROJECT HE CLOSED IS OPEN AGAIN: texts of an AI agent go where he no longer wants them.
 *
 * In doubt the lower number, and nothing new. A list too few costs a day: the next backup brings another one.
 *
 * WHERE THE NUMBER COMES FROM: from ONE commit, `main` as the press itself has just fetched it from GitHub, never from
 * this disk and never from HEAD. Not from refs/remotes/origin/main either: git keeps that only in a folder set up for it. On the disk lies what no backup has sent, and HEAD can hold what GitHub refused. Two
 * commits, one for the ledgers and one for the pages, could prove a save with a page that was never beside its line.
 *
 * WHAT ONLY THE CALLER CAN KEEP (cloud-publish.js), and what breaks without it:
 *   - `last` is the list as it was JUST fetched from GitHub, or nothing, and it went through stillStands(). See provenIn: a
 *     text can hang on it.
 *   - The new list is sent only while that one is still there (the lease). Otherwise two computers read the same `last`,
 *     and the later time is no longer the later list: a project he took off would come back.
 *   - `handoffs` is whole. handoffProjects() says in `unread` what it could not read; then nothing is sent, for a list
 *     that is too short tells the server that he took a project off.
 *
 * It writes nothing and prints nothing. Checked by scripts/test-cloud-manifest.js.
 */
import { cloudMark } from './cloud-brain.js';
import { AHEAD_MS, isCloudDomain } from './cloud-config.js';
import { readLedger, savesDone, throughOf } from './cloud-ledger.js';
import { PLAN_FILE } from './cloud-make.js';
import { blobId, parseBatch } from './cloud-publish.js';
import { isCredentialPath, isMachineLocal } from './sync-safety.js';
import { STATE_DIRNAME } from './working-state.js';

// The same two shapes, in capitals or not, by which cloud-ledger.js counts whether all of them were handed in.
const LEDGER_RE = /^\.curator\/cloud-saves\/[^/]+\.jsonl$/i;
const KEPT_RE = /^\.curator\/cloud-saves\/kept\/[^/]+\.jsonl$/i;
const BRAIN_RE = /^([^/]+)\/CLAUDE\.md$/;
const ID_RE = /^[0-9a-f]{8}$/;
const SHA_RE = /^[0-9a-f]{64}$/;
const PLAN_RE = /^plan [0-9a-f]{64}$/;

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isWhole = (v) => Number.isSafeInteger(v) && v >= 0;
const neverSent = (file) => isCredentialPath(file) || isMachineLocal(file);

/**
 * All that proves something, from one commit → { commit, onGitHub, ledgers, kept, brains }, or null when there is no such
 * commit. Three git children, however large the folder is. `brains`: { name, id, marked }, `marked` without an `id` where
 * the mark is damaged.
 */
export async function readRecords(git, ref) {
  // Its id first, and everything after it by that id: `ref` moves when another backup runs meanwhile.
  const commit = String((await git(['rev-parse', '--verify', '--quiet', `${ref}^{commit}`], { okCodes: [1, 128] })).stdout).trim();
  if (!commit) return null;

  // -z: without it git writes a name with a caron in quotes, and no line of a ledger would ever find its page.
  const tree = (await git(['ls-tree', '-r', '-z', '--full-tree', commit], { raw: true })).stdout.toString('utf8');
  const entries = tree.split('\0').filter(Boolean).map((rec) => {
    const tab = rec.indexOf('\t');
    return { sha: rec.slice(0, tab).split(' ')[2], path: rec.slice(tab + 1) };
  });
  const wanted = entries.filter((e) => LEDGER_RE.test(e.path) || KEPT_RE.test(e.path) || BRAIN_RE.test(e.path));

  // Asked for by the id of the text, not by its name: a name can hold a line end, and the answers would shift by one.
  const texts = new Map();
  if (wanted.length) {
    const ids = wanted.map((e) => e.sha);
    for (const item of parseBatch((await git(['cat-file', '--batch'], { raw: true, input: `${ids.join('\n')}\n` })).stdout, ids)) {
      // Compared with its own id. A text that is missing or cut off would else be one ledger less, and that ledger may be
      // the one with the line that speaks against a save.
      if (item.missing || blobId(item.body, item.name.length === 64 ? 'sha256' : 'sha1') !== item.name) throw new Error('cloud-manifest: a text of the commit cannot be read');
      texts.set(item.name, item.body.toString('utf8'));
    }
  }
  const textsOf = (form) => wanted.filter((e) => form.test(e.path)).map((e) => texts.get(e.sha));
  return {
    commit,
    onGitHub: entries.map((e) => e.path),
    ledgers: textsOf(LEDGER_RE),
    kept: textsOf(KEPT_RE),
    brains: wanted.filter((e) => BRAIN_RE.test(e.path)).map((e) => {
      const { id, marked } = cloudMark(texts.get(e.sha));
      return { name: BRAIN_RE.exec(e.path)[1], id, marked };
    }),
  };
}

/**
 * Up to which number the server was told already that it may let go, or 0.
 *
 * WHY A NUMBER OF OUR OWN COUNTS HERE, against rule 4 of cloud-ledger.js: he renames a page of an old save, its line names
 * a file that is not there any more, and the number falls below what the server has heard. There it never falls, so nothing
 * would leave the server ever again. What was told was proven when it was told.
 *
 * ITS BOUNDS. Each one keeps a text from being believed gone:
 *   - it is a whole list. Half a one, or one of a later form, may mean something else by `through`;
 *   - of the same server name. Another server counts from 1 as well;
 *   - the commit it was proven on is still in the `main` of now (stillStands). When `main` was put back to an older state, that
 *     text may stand nowhere any more, although its line does: then all is proven from nothing;
 *   - and the ledgers of THIS commit hold a line for that very number with that very text. They do not when the list belongs
 *     to other records.
 * It never proves anything above it, and cloud-ledger.js still wants a complete line for each number up to it.
 */
function toldBefore(last, server, lines) {
  const whole = isObject(last) && last.v === 1 && last.server === server && isWhole(last.through)
    && typeof last.sha === 'string' && SHA_RE.test(last.sha) && isObject(last.brains) && Array.isArray(last.handoffs);
  return whole && lines.some((l) => l.n === last.through && l.sha === last.sha) ? last.through : 0;
}

/** The last list, without its number when the commit it was proven on is not in `commit` any more. Its time stays. */
export async function stillStands(git, last, commit) {
  if (!isObject(last)) return null;
  const isIn = typeof last.commit === 'string' && /^[0-9a-f]{40,64}$/.test(last.commit)
    && (await git(['merge-base', '--is-ancestor', last.commit, commit], { okCodes: [1, 128] })).code === 0;   // 128: not even known here
  return isIn ? last : { ...last, through: 0 };
}

/**
 * What stands on GitHub → { through, sha, done, lines }. `sha`: of save number `through`, null at 0. The server compares it
 * with its own save of that number before it deletes anything.
 * `settled`: what the server said it has let go already (0: not asked). Once fallen (a list was lost, `main` was put back, and
 * an old page is gone), the number of the list comes back only by this: those saves have left the server, nothing hangs on them.
 * @param last  the part `cloud` of the list just fetched from GitHub, never one that this computer remembers; stillStands() first
 */
export function provenIn(records, server, last = null, settled = 0) {
  const lines = records.ledgers.flatMap((text) => readLedger(text).lines).filter((l) => l.server === server);
  // There from long ago, but no backup sends it any more: what stands there is an old text.
  const notSent = [...new Set(lines.flatMap((l) => l.files))].filter(neverSent);
  const told = toldBefore(last, server, lines);
  const files = { ledgers: records.ledgers, kept: records.kept, onGitHub: records.onGitHub, notSent, settled: Math.max(told, settled) };
  const through = throughOf(files, server);
  // Two texts can stand under a number the server was told long ago. Then it is the one it was told.
  const sha = through === 0 ? null : through === told ? last.sha : lines.find((l) => l.n === through).sha;
  return { through, sha, done: savesDone(files, server), lines };
}

/** The part `cloud` of the list. `settings`: readCloudSettings(); `handoffs`: handoffProjects(); `now` in milliseconds. */
export function cloudPart({ records, server, settings, last, handoffs, now, settled = 0 }) {
  const { through, sha, lines } = provenIn(records, server, last, settled);
  // Later than the list before it, whatever the clock says: of two lists with one number the server takes the later one.
  const time = isObject(last) && isWhole(last.time) ? Math.max(now, last.time + 1) : now;

  // Not one of a save that waits: its brain is not made yet, and that is not "deleted".
  const made = lines.filter((l) => l.state !== 'waits' && ID_RE.test(l.brain));
  const brains = {};
  for (const id of [...new Set(made.map((l) => l.brain))].sort()) {
    const entry = brainEntry(id, { records, settings, now, told: isObject(last) ? last.brains?.[id]?.at : null, was: isObject(last) ? last.brains?.[id]?.slug : null, plans: made.filter((l) => l.brain === id && PLAN_RE.test(l.why || '')) });
    if (entry) brains[id] = entry;
  }
  return { v: 1, server, time, commit: records.commit, through, ...(sha ? { sha } : {}), brains, handoffs: [...handoffs] };
}

/**
 * What the list says about one brain that was started on the server, or null: then the server keeps what it knows.
 * THE ORDER OF HIS PRESSES IS IN THEIR TIMES: the settings write each one later than all they know, whatever the clock says. So
 * the time of a press always goes along, and the server needs no second rule. `told`: the time in the list before this one.
 */
function brainEntry(id, { records, settings, now, told, was, plans }) {
  const press = isObject(settings.brains) && Object.hasOwn(settings.brains, id) ? settings.brains[id] : null;
  const folders = records.brains.filter((b) => b.id === id);
  if (folders.length > 1) return null;
  if (!folders.length) {
    // A folder with a damaged mark may be this one. "Deleted" is a word the server does not take back by itself.
    // With the time of his press, so a later one opens it. Without it where the server was told of a later one: older, it would not close.
    return records.brains.some((b) => b.marked && !b.id) ? null : { open: false, ...(press && !press.open && !(told > press.at) ? { at: press.at } : {}) };
  }
  const slug = folders[0].name;
  // By its id: the name on GitHub may be the old one still, and at home another brain may have it now.
  const names = isObject(settings.names) ? settings.names : {};
  // Only an id that readCloudSettings() counts as ticked is in `names`: the server and the gate at home give the same yes.
  const open = Object.hasOwn(names, id) ? isCloudDomain(slug) : (press?.open !== false && settings.domains.includes(slug) && !Object.values(names).includes(slug));
  const noted = press && press.open === open ? press.at : null;

  /*
   * Closed, but nobody noted that press: an older app unticked it. Or he renamed the brain and no backup has sent the new
   * name yet: the settings know the new name, the commit the old one, and the brain would be closed that he only renamed.
   * A ticked name that GitHub does not know is the sign of that; then nothing is said until the next backup.
   */
  if (!open && !noted && settings.domains.some((d) => !records.brains.some((b) => b.name === d))) return null;

  // The time of the press, NEVER of this publishing: a computer that was away would open with it what he closed meanwhile.
  let at = noted;
  if (!open && !at) at = new Date(settings.at).toISOString();
  // An opening from a clock that runs ahead: a closing by a computer that has not heard of it would be older. But after a press
  // that the server was told ahead of now, only this time is the later one. AHEAD_MS is no such clock: the settings add it.
  if (open && at && Date.parse(at) > now + AHEAD_MS && !(Date.parse(told) > now)) at = null;

  // Closed: never the name it has at home now, only the one the server already had. A brain he unticked and renamed stays unnamed.
  const name = open ? slug : was;
  return { ...(typeof name === 'string' ? { slug: name } : {}), open, ...(at ? { at } : {}), ...briefOf(slug, plans, records) };
}

/** Which plan was laid here last, by its number and not by its place in a ledger, and whether he has taken it away. */
function briefOf(slug, plans, records) {
  if (!plans.length) return {};
  const latest = plans.reduce((a, b) => (b.n > a.n || (b.n === a.n && b.made >= a.made) ? b : a));
  return { brief: { sha: latest.sha, done: !records.onGitHub.includes(`${slug}/${STATE_DIRNAME}/${PLAN_FILE}`), at: latest.made } };
}
