/**
 * src/brain/cloud-index-worker.js — the phone's copy, built off the main thread (v4.22.0, the owner's test T12).
 *
 * Building the cloud index of a big brain is minutes of pure CPU in long unbroken stretches (one domain's
 * graph, its postings, its replies): in the app's own thread nothing answered meanwhile. Here it runs beside
 * the app, and its memory goes when it ends.
 *
 * composeCloudCommit(input) → what `git fast-import` is fed: `head`, one line per file (an unchanged file by its
 * blob id, a new one with its bytes), `tail`. Input: { root, build (buildCloudIndex's options without `previous`),
 * tree (`ls-tree -r -z` of the copy on GitHub, or null), texts ([[path, text]]: its manifest and slugs files),
 * algo, head, tail }. It reads the knowledge folder; it writes nothing, starts no git child and no request.
 * As a worker thread it answers { domain: { n, of } } after each domain, then { ok: true, stream, … } or
 * { ok: false, code, error }. Never writes to stdout.
 */
import { parentPort, workerData } from 'node:worker_threads';
import { buildCloudIndex } from './cloud-index.js';
import { blobId } from './cloud-publish.js';
import { __setDomainsDirOverride, getDomainsDir } from './config.js';

// A path fast-import takes as it is (no quoting): no control character, no quote, no backslash.
const PLAIN_PATH_RE = /^[^\u0000-\u001f"\\][^\u0000-\u001f\\]*$/;

export async function composeCloudCommit({ build, tree = null, texts = [], algo, head, tail }, onDomain) {
  const previous = new Map();
  const known = new Set();
  if (tree !== null) {
    for (const rec of tree.split('\u0000')) {
      const m = /^\d+ blob ([0-9a-f]+)\t(.+)$/s.exec(rec);
      if (m) { previous.set(m[2], { blob: m[1] }); known.add(m[1]); }
    }
    for (const [p, text] of texts) previous.set(p, text);
  }
  const built = await buildCloudIndex({ ...build, previous: tree !== null ? { files: previous } : null, onDomain });
  const parts = [Buffer.from(head)];
  let newBlobs = 0, newBytes = 0;
  for (const [p, v] of built.files) {
    if (!PLAIN_PATH_RE.test(p)) throw Object.assign(new Error('a file name'), { code: 'bad-name' });
    let sha;
    if (typeof v === 'string') {
      const buf = Buffer.from(v, 'utf8');
      sha = blobId(buf, algo);
      if (!known.has(sha)) {
        known.add(sha);
        newBlobs++; newBytes += buf.length;
        parts.push(Buffer.from(`M 100644 inline ${p}\ndata ${buf.length}\n`), buf, Buffer.from('\n'));
        continue;
      }
    } else if (v && typeof v.blob === 'string') sha = v.blob;
    else throw new Error('no content for a file');
    parts.push(Buffer.from(`M 100644 ${sha} ${p}\n`));
  }
  parts.push(Buffer.from(tail));
  return { stream: Buffer.concat(parts), files: built.files.size, newBlobs, newBytes, reused: built.reused, leftOut: built.leftOut, problems: built.problems };
}

if (parentPort && workerData && workerData.job === 'cloud-index') {
  try {
    // The folder the app reads now, also when a setting changes while this runs.
    if (getDomainsDir() !== workerData.root) __setDomainsDirOverride(workerData.root);
    const out = await composeCloudCommit(workerData, (n, of) => parentPort.postMessage({ domain: { n, of } }));
    // Bytes of its own: a small Buffer lies in Node's shared pool, which cannot be handed over (a small brain's second copy).
    const stream = new Uint8Array(out.stream);
    parentPort.postMessage({ ok: true, ...out, stream }, [stream.buffer]);
  } catch (err) {
    parentPort.postMessage({ ok: false, code: err && err.code === 'bad-name' ? 'bad-name' : 'build-failed', error: String((err && err.message) || err).slice(0, 300) });
  }
}
