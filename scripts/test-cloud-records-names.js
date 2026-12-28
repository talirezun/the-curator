#!/usr/bin/env node
/**
 * test-cloud-records-names.js: the names the pieces of "The cloud records" share, so that none of them invents its own.
 *   §1 folders and files (paths.js)   §2 the server's admin paths (WORKER_CONTRACT)   §3 the requests that tell the app (changed.js)
 * Offline.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
let passed = 0, failed = 0;
const ok = (c, name, detail) => { if (c) { passed++; console.log(`  ✓ ${name}`); } else { failed++; console.log(`  ✗ ${name}${detail === undefined ? '' : `\n      ${JSON.stringify(detail)}`}`); } };
const P = await import('../src/brain/paths.js');
const { WORKER_CONTRACT: W } = await import('../src/brain/cloud-deploy.js');
const { changesSomething } = await import('../src/public/next/shared/changed.js');

console.log('\n§1 folders and files');
const D = path.join(path.sep, 'x', 'domains'); const rel = (p) => (p === null ? null : path.relative(D, p).split(path.sep).join('/'));
ok(path.basename(P.getCloudUnsentDir()) === 'cloud-unsent' && path.dirname(P.getCloudUnsentDir()) === path.dirname(P.getCloudPublishedPath()), 'unsent texts lie in the user data, beside what was last published', P.getCloudUnsentDir());
ok(readFileSync(path.join(ROOT, '.gitignore'), 'utf8').split('\n').includes('cloud-unsent/'), 'and never in this repository');
ok(rel(P.cloudSavesDir(D)) === '.curator/cloud-saves' && rel(P.cloudLedgerPath(D, '0a1b2c')) === '.curator/cloud-saves/0a1b2c.jsonl' && rel(P.cloudKeptPath(D, 'deadbeef', '0a1b2c')) === '.curator/cloud-saves/kept/b-deadbeef.0a1b2c.jsonl', 'the ledger and the kept lines, one file per computer');
ok(rel(P.cloudKeptPath(D, 'con', '0a1b2c')) === '.curator/cloud-saves/kept/b-con.0a1b2c.jsonl', 'a brain called like a Windows device makes no such file');
ok(['../x', 'a/b', 'a\\b', '.', '', 'a.b', 'x'.repeat(300), null, 7].every((b) => P.cloudKeptPath(D, b, '0a1b2c') === null) && ['', '../a', 'XYZ', 'zzzz', null].every((i) => P.cloudLedgerPath(D, i) === null && P.cloudKeptPath(D, 'acme', i) === null) && P.cloudSavesDir('') === null, 'anything else makes no path at all');

console.log('\n§2 the server');
const paths = Object.values(W.admin);
ok(W.admin.savesRecording === '/admin/saves/recording' && W.admin.savesTake === '/admin/saves/take' && W.admin.savesCount === '/admin/saves/count' && new Set(paths).size === paths.length && Object.isFrozen(W.admin), 'three admin paths, none twice', W.admin);
ok(Number(W.version) >= 6 && W.migrationTag === 'v1' && W.durableObjects.length === 1, 'a new version of the server, no new class and no migration');

console.log('\n§3 what tells the app');
ok(['recording'].every((n) => changesSomething('PUT', `/api/cloud/${n}`)) && ['read', 'undo', 'bring-back', 'delete-left-out'].every((n) => changesSomething('POST', `/api/cloud-saves/${n}`)), 'the switch and every press on a save');
ok(!changesSomething('GET', '/api/cloud-saves/list') && !changesSomething('POST', '/api/cloud/check'), 'looking tells nothing');
console.log(`\nPassed: ${passed}   Failed: ${failed}`);
process.exit(failed ? 1 : 0);
