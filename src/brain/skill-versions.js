/**
 * Which shipped version an installed skill folder is (v4.17.0, owner rule A9).
 *
 * Dependency-free (node:fs, node:path, node:url only) so the Setup check
 * (`setup-check.js`) and the Setup installer (`setup-install/skills-copy.js`)
 * read ONE classifier without an import cycle. The versions are
 * `setup-install/known-skills.json`, GENERATED from the release tags by
 * `node scripts/gen-known-skills.mjs` (`--check` is the offline test).
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const OS_FILES = Object.freeze(['.DS_Store', 'Thumbs.db', 'desktop.ini']);
const isOsFile = (rel) => OS_FILES.includes(String(rel).split('/').pop());

let _known = null;
/** `{name: [{from, to, files: {rel: sha}}]}` — every shipped version at a release tag, oldest first. */
export function knownSkillVersions() {
  if (_known) return _known;
  try {
    const p = path.join(path.dirname(fileURLToPath(import.meta.url)), 'setup-install', 'known-skills.json');
    _known = JSON.parse(readFileSync(p, 'utf8')).skills || {};
  } catch { _known = {}; }
  return _known;
}

/**
 * v4.17.0 (owner rule A9) — WHICH shipped version an installed skill folder
 * is, by KNOWN VERSIONS, never by "equal or not": `installed` and `current`
 * are `{rel: sha256}` (OS files ignored), `versions` the known-skills.json
 * list for that skill, oldest first.
 *
 *   'current'     equal to this app's own copy
 *   'older'       equal to a known version shipped BEFORE this app's copy
 *                 (still works; an update is available — never a need)
 *   'partial'     SKILL.md there, every file a file of this app's copy or of an
 *                 older known version, some missing (still loads; update available)
 *   'incomplete'  no SKILL.md: the harness cannot load it (counts as absent)
 *   'unknown'     matches nothing known: newer than this app, or changed by
 *                 the person — counted as working, and never replaced without
 *                 a confirm (an older app must never downgrade a newer copy)
 *   'empty'       no files at all (counts as absent)
 *
 * A known version listed AFTER the one equal to this app's copy (a newer
 * release than this app) is 'unknown' to this app: it is newer, not older.
 * Returns `{status, from?, to?}` (`from`/`to`: the release range of 'older').
 */
export function classifySkillFiles(installed, current, versions) {
  const files = {};
  for (const [r, v] of Object.entries(installed || {})) if (!isOsFile(r)) files[r] = typeof v === 'string' ? v : v && v.sha;
  const rels = Object.keys(files).sort();
  if (!rels.length) return { status: 'empty' };
  const cur = current ? Object.fromEntries(Object.entries(current).filter(([r]) => !isOsFile(r)).map(([r, v]) => [r, typeof v === 'string' ? v : v && v.sha])) : null;
  const same = (a, b) => { const ka = Object.keys(a).sort(); const kb = Object.keys(b).sort(); return ka.length === kb.length && ka.every((k, i) => k === kb[i] && a[k] === b[k]); };
  if (cur && same(files, cur)) return { status: 'current' };
  const list = Array.isArray(versions) ? versions.filter((v) => v && v.files && typeof v.files === 'object') : [];
  const at = cur ? list.findIndex((v) => same(v.files, cur)) : -1;
  // Versions shipped before this app's copy (all of them when this app's copy
  // is not listed: an unreleased change is newer than every tag).
  const older = at === -1 ? list : list.slice(0, at);
  const hit = older.find((v) => same(files, v.files));
  if (hit) return { status: 'older', from: hit.from || null, to: hit.to || null };
  const within = (v) => rels.every((r) => v[r] !== undefined && v[r] === files[r]);
  const known = (cur ? [cur] : []).concat(older.map((v) => v.files));
  if (known.some(within)) return { status: files['SKILL.md'] ? 'partial' : 'incomplete' };
  if (!files['SKILL.md']) return { status: 'incomplete' };
  return { status: 'unknown' };
}

/**
 * v4.18.0 (P15) — WHICH shipped version a SKILL.md alone is, by CONTENT.
 * The Claude app's local copy of the account's uploaded skills
 * (the plugin place, rpm/<plugin>/skills/<skill>/, and the older ~/.claude/skills/synced/<account>/<skill>/ — see claudeAccountSkillsCopy) holds SKILL.md only, and an
 * upload may carry no stamp, so the copy is judged by its text: the sha256
 * of its bytes, and of the same text with a BOM removed and CRLF line ends
 * made LF (an upload's round trip may change only those), against the
 * SKILL.md of this app's copy and of every known shipped version.
 *
 *   'current'  the same text as this app's SKILL.md
 *   'older'    the SKILL.md of a known version shipped BEFORE this app's copy
 *              (still works; `from`/`to` span every such release)
 *   'changed'  matches nothing known: changed by the person, or newer than
 *              this app — never downgraded, never called old
 *
 * `text` a Buffer or string; `current` this app's `{rel: sha}`; `versions`
 * the known-skills.json list for that skill, oldest first. Pure.
 */
export function classifySkillMdText(text, current, versions) {
  const buf = Buffer.isBuffer(text) ? text : Buffer.from(String(text == null ? '' : text), 'utf8');
  const sha = (b) => createHash('sha256').update(b).digest('hex');
  const shas = new Set([sha(buf)]);
  let norm = buf.toString('utf8');
  if (norm.charCodeAt(0) === 0xfeff) norm = norm.slice(1);
  norm = norm.replace(/\r\n/g, '\n');
  shas.add(sha(Buffer.from(norm, 'utf8')));
  if (!norm.endsWith('\n')) shas.add(sha(Buffer.from(norm + '\n', 'utf8')));
  const cur = current && typeof current === 'object' ? current : null;
  const curMd = cur ? (typeof cur['SKILL.md'] === 'string' ? cur['SKILL.md'] : cur['SKILL.md'] && cur['SKILL.md'].sha) : null;
  if (curMd && shas.has(curMd)) return { status: 'current' };
  const list = Array.isArray(versions) ? versions.filter((v) => v && v.files && typeof v.files === 'object') : [];
  const flat = (o) => Object.fromEntries(Object.entries(o || {}).filter(([r]) => !isOsFile(r)).map(([r, v]) => [r, typeof v === 'string' ? v : v && v.sha]));
  const same = (a, b) => { const ka = Object.keys(a).sort(); const kb = Object.keys(b).sort(); return ka.length === kb.length && ka.every((k, i) => k === kb[i] && a[k] === b[k]); };
  const at = cur ? list.findIndex((v) => same(flat(v.files), flat(cur))) : -1;
  const older = at === -1 ? list : list.slice(0, at);
  const hits = older.filter((v) => typeof v.files['SKILL.md'] === 'string' && shas.has(v.files['SKILL.md']));
  if (hits.length) return { status: 'older', from: hits[0].from || null, to: hits[hits.length - 1].to || null };
  return { status: 'changed' };
}

/** The statuses a harness can use (a skill folder that loads). */
export const USABLE_SKILL_STATUSES = Object.freeze(['current', 'older', 'partial', 'unknown']);


/**
 * v4.17.0 (contract §9.6): the optional version stamp `<!-- curator-skill X.Y.Z -->`
 * that `skills/build.mjs --stamp` puts at the end of each SKILL.md. Lets a copy
 * that matches nothing known be told NEWER (a later stamp) from CHANGED (the
 * person's edit). Unstamped copies keep the hash classification. Pure.
 */
export const STAMP_RE = /<!--\s*curator-skill\s+(\d+)\.(\d+)\.(\d+)\s*-->/;
export function readSkillStamp(text) {
  const m = STAMP_RE.exec(String(text == null ? '' : text));
  return m ? `${Number(m[1])}.${Number(m[2])}.${Number(m[3])}` : null;
}
/** -1 / 0 / 1 for two x.y.z strings (null sorts first). */
export function compareSemver(a, b) {
  if (a === b) return 0;
  if (!a) return -1;
  if (!b) return 1;
  const pa = String(a).split('.').map(Number);
  const pb = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) < (pb[i] || 0) ? -1 : 1;
  return 0;
}

/**
 * v4.19.0 — the RELEASE this app's skills are, for words ("v4.18.0 here"): the
 * newest known version whose SKILL.md equals this app's own. null when no
 * release has it yet (an unreleased change is newer than every tag). Over
 * several skills, the highest. `repoSkills` is repoSkillHashes' result. Pure.
 */
export function shippedSkillsVersion(repoSkills, known) {
  let best = null;
  for (const name of Object.keys(repoSkills || {})) {
    const cur = repoSkills[name] && repoSkills[name]['SKILL.md'];
    const curSha = typeof cur === 'string' ? cur : cur && cur.sha;
    const list = known && Array.isArray(known[name]) ? known[name] : [];
    if (!curSha) continue;
    for (let i = list.length - 1; i >= 0; i--) {
      const f = list[i] && list[i].files && list[i].files['SKILL.md'];
      if ((typeof f === 'string' ? f : f && f.sha) === curSha) {
        const v = list[i].to || list[i].from || null;
        if (v && (!best || compareSemver(String(v).replace(/^v/, ''), String(best).replace(/^v/, '')) > 0)) best = v;
        break;
      }
    }
  }
  return best;
}

/**
 * v4.19.0 — the versions of some older copies in words: "v4.17.1", or
 * "v4.14.2–v4.17.1" when they span releases. `items` are `{from, to}`. '' when
 * none names a version. Pure.
 */
export function versionWords(items) {
  let lo = null;
  let hi = null;
  const n = (v) => String(v).replace(/^v/, '');
  for (const it of items || []) {
    const f = it && (it.from || it.to);
    const t = it && (it.to || it.from);
    if (!f || !t) continue;
    if (lo === null || compareSemver(n(f), n(lo)) < 0) lo = f;
    if (hi === null || compareSemver(n(t), n(hi)) > 0) hi = t;
  }
  return lo === null ? '' : lo === hi ? lo : `${lo}–${hi}`;
}
