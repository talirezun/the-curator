#!/usr/bin/env node
/**
 * OFFLINE — the per-harness × OS location table and its resolver
 * (`src/brain/harness-locations.js`, Setup package S0).
 *
 * WHAT THIS SUITE EXISTS TO STOP
 *   §1 A cell reported verified that the research does not verify. The table is
 *      compared, cell by cell, with `scripts/fixtures/harness-locations.json`,
 *      a hand-kept mirror of setup/LOCATIONS.md written separately from the
 *      module. Every Windows cell the docs give only as `~` is unverified.
 *   §2 An unverified cell that can be written (`location_unverified`), and a
 *      verified cell the installer must not write by file (`location_not_writable`).
 *   §3 Wrong paths on a platform: every (harness × part × OS) cell is resolved
 *      on a fake home for darwin, win32 and linux and compared with Node's own
 *      `path.win32` / `path.posix` (the module has no `node:path` of its own).
 *   §4 Separators and roots: a Windows result has only backslashes, a POSIX
 *      one only slashes; APPDATA / LOCALAPPDATA / XDG_CONFIG_HOME / CODEX_HOME
 *      inside home are honoured, outside home are `outside_home` (case-
 *      insensitive on Windows), a missing or root home is `no_home`.
 *   §5 Vendor commands: the exact argv, never a shell string; an unverified
 *      remove or an env the vendor cannot take is refused.
 *   §6 The resolver reads no process global (a hostile process env changes nothing).
 *
 * Pure: touches no file and no network.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as L from '../src/brain/harness-locations.js';
import * as A from '../src/brain/harness-adapters.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FIX = JSON.parse(readFileSync(path.join(HERE, 'fixtures', 'harness-locations.json'), 'utf8'));

let passed = 0;
let failed = 0;
const ok = (cond, label, detail) => {
  if (cond) { passed++; console.log(`  ✓ ${label}`); } else {
    failed++; console.log(`  ✗ ${label}`);
    if (detail !== undefined) console.log(`      ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`);
  }
};
const section = (t) => console.log(`\n${t}`);

const HOMES = { darwin: '/Users/dana', linux: '/home/dana', win32: 'C:\\Users\\dana' };
const ENVS = {
  darwin: {},
  linux: {},
  win32: { APPDATA: 'C:\\Users\\dana\\AppData\\Roaming', LOCALAPPDATA: 'C:\\Users\\dana\\AppData\\Local', USERPROFILE: 'C:\\Users\\dana' },
};
const PROJECTS = { darwin: '/Users/dana/code/exhibit-site', linux: '/home/dana/code/exhibit-site', win32: 'C:\\Users\\dana\\code\\exhibit-site' };
const P = { darwin: path.posix, linux: path.posix, win32: path.win32 };
const base = (platform, extra = {}) => ({ platform, home: HOMES[platform], env: ENVS[platform], project: PROJECTS[platform], ...extra });
const OSES = ['darwin', 'win32', 'linux'];

// ─────────────────────────────────────────────────────────────────────────
section('§0  THE TABLE IS WHOLE — the six harnesses, three parts, three platforms');
// ─────────────────────────────────────────────────────────────────────────
{
  ok(L.HARNESS_IDS.join() === 'claude-desktop,claude-code,codex,antigravity,opencode,cursor', 'the six harnesses of the Setup contract', L.HARNESS_IDS);
  ok(L.HARNESS_IDS.every((id) => A.adapterFor(id)), 'every id is an adapter id');
  ok(Object.keys(FIX.userPrimary).length > 0 && FIX.userPrimary.length === 18 * 3, 'the fixture mirrors 6 harnesses x 3 parts x 3 platforms', FIX.userPrimary.length);
  ok(Object.isFrozen(L.LOCATIONS) && Object.isFrozen(L.LOCATIONS.codex) && Object.isFrozen(L.LOCATIONS.codex.mcp.user.win32[0]), 'the table is frozen all the way down');
  const allCells = [];
  for (const h of L.HARNESS_IDS) for (const part of L.PARTS) {
    const sec = L.LOCATIONS[h][part];
    for (const o of OSES) for (const c of sec.user[o]) allCells.push(c);
    for (const c of (Array.isArray(sec.project) ? sec.project : [])) allCells.push(c);
  }
  ok(allCells.every((c) => L.SOURCES[c.sourceRef] && /^https:\/\//.test(L.SOURCES[c.sourceRef])), 'every cell names a source id that has a URL', allCells.filter((c) => !L.SOURCES[c.sourceRef]).map((c) => c.sourceRef));
  ok(allCells.every((c) => c.verifiedOn === '2026-12-10' || (c.verifiedOn === '2026-12-11' && c.source === 'observed') || (c.verifiedOn === '2026-12-13' && L.VERIFIED_SOURCES.includes(c.source) && /owner report, 2026-12-13/.test(c.note || ''))), 'every cell carries the date it was read (2026-12-11 / 2026-12-13 only for cells the owner\'s Windows checks observed, and they say so)');
  ok(allCells.every((c) => c.source !== 'unverified' || c.write === false), 'no unverified cell is writable');
  ok(allCells.every((c) => c.segments.every((s) => s && !/[\\/]/.test(s) && s !== '..')), 'no segment holds a separator or ..');
  ok(L.PARTS.join() === 'mcp,skills,instructions' && L.PLATFORMS.join() === 'darwin,win32,linux', 'parts and platforms');
}

// ─────────────────────────────────────────────────────────────────────────
section('§1  VERIFIED CELLS = the research (fixture mirror of LOCATIONS.md)');
// ─────────────────────────────────────────────────────────────────────────
const counts = { darwin: { v: 0, u: 0, n: 0 }, win32: { v: 0, u: 0, n: 0 }, linux: { v: 0, u: 0, n: 0 } };
{
  const wrong = [];
  for (const row of FIX.userPrimary) {
    const r = L.resolveLocation(row.harness, row.part, base(row.os));
    if (row.state === 'none') {
      counts[row.os].n++;
      if (r.ok !== false || r.refusal !== 'no_location') wrong.push(`${row.harness}.${row.part}.${row.os}: expected no_location, got ${JSON.stringify(r)}`);
      continue;
    }
    if (!r.ok) { wrong.push(`${row.harness}.${row.part}.${row.os}: refused ${r.refusal}`); continue; }
    const want = row.state === 'verified';
    counts[row.os][want ? 'v' : 'u']++;
    if (r.verified !== want) wrong.push(`${row.harness}.${row.part}.${row.os}: verified=${r.verified}, research says ${row.state}`);
    if (r.sourceRef !== row.ref) wrong.push(`${row.harness}.${row.part}.${row.os}: source ${r.sourceRef}, research ${row.ref}`);
    if (want && !L.VERIFIED_SOURCES.includes(r.source)) wrong.push(`${row.harness}.${row.part}.${row.os}: verified with source ${r.source}`);
    if (!want && r.source !== 'unverified') wrong.push(`${row.harness}.${row.part}.${row.os}: unverified cell has source ${r.source}`);
    if (!r.sourceUrl) wrong.push(`${row.harness}.${row.part}.${row.os}: no source URL`);
  }
  ok(wrong.length === 0, 'every user-level primary cell agrees with the fixture on verified / unverified / none, source id and URL', wrong);
  ok(counts.darwin.u === 0 && counts.linux.u === 0, 'macOS and Linux: every cell the research covers is verified', counts);
  ok(counts.win32.v === 11 && counts.win32.u === 4,
    'Windows: the Claude app config (S4), Codex config + instructions (S9/S11), the four the owner\'s first Windows check observed (Claude Code mcp + skills, OpenCode mcp + instructions) and the four of his 2026-12-13 report (Codex + OpenCode skills, Antigravity mcp + skills) are verified; the other 4 are not', counts.win32);
  const wo = (h, part) => L.resolveLocation(h, part, base('win32'));
  ok(wo('claude-code', 'skills').abs === 'C:\\Users\\dana\\.claude\\skills' && wo('claude-code', 'skills').verified && wo('claude-code', 'skills').write && wo('claude-code', 'skills').source === 'observed', 'Windows Claude Code skills: %USERPROFILE%\\.claude\\skills, observed, writable');
  ok(wo('claude-code', 'mcp').abs === 'C:\\Users\\dana\\.claude.json' && wo('claude-code', 'mcp').verified && wo('claude-code', 'mcp').write === false, 'Windows Claude Code ~\\.claude.json: verified, never written by file');
  ok(wo('opencode', 'mcp').abs === 'C:\\Users\\dana\\.config\\opencode\\opencode.json' && wo('opencode', 'mcp').verified, 'Windows OpenCode global config: ~\\.config\\opencode\\opencode.json, verified');
  ok(wo('opencode', 'instructions').abs === 'C:\\Users\\dana\\.config\\opencode\\AGENTS.md' && wo('opencode', 'instructions').verified, 'Windows OpenCode AGENTS.md: ~\\.config\\opencode\\AGENTS.md, verified');
  ok(L.PARTS.every((p) => { const r = wo('cursor', p); return r.ok === false || !r.verified; }) && !wo('antigravity', 'instructions').verified, 'Cursor, and Antigravity\'s instruction file, stay unverified on Windows (docs not Windows-specific, not observed)');
  // v4.17.1 (A5, A6): from the owner's 2026-12-13 Windows report.
  ok(wo('antigravity', 'mcp').abs === 'C:\\Users\\dana\\.gemini\\config\\mcp_config.json' && wo('antigravity', 'mcp').verified && wo('antigravity', 'mcp').source === 'observed', 'Windows Antigravity: %USERPROFILE%\\.gemini\\config\\mcp_config.json, observed');
  ok(['codex', 'opencode'].every((h) => wo(h, 'skills').abs === 'C:\\Users\\dana\\.agents\\skills' && wo(h, 'skills').verified && wo(h, 'skills').write), 'Windows Codex and OpenCode skills: %USERPROFILE%\\.agents\\skills, verified, writable (one folder for both)');

  const projWrong = [];
  for (const row of FIX.projectPrimary) {
    const r = L.resolveLocation(row.harness, row.part, base('linux', { scope: 'project' }));
    if (!r.ok || !r.verified || r.sourceRef !== row.ref || r.scope !== 'project') projWrong.push(`${row.harness}.${row.part}: ${JSON.stringify(r)}`);
  }
  ok(projWrong.length === 0, 'project-level cells are verified and match the fixture', projWrong);

  // The fixture and the table list the same set of unverified cells (no extra, no missing).
  const tableUnverified = [];
  for (const h of L.HARNESS_IDS) for (const part of L.PARTS) for (const o of OSES) {
    for (const c of L.LOCATIONS[h][part].user[o]) if (c.source === 'unverified') tableUnverified.push(`${h}.${part}.${o}`);
  }
  const fixUnverified = FIX.userPrimary.filter((r) => r.state === 'unverified').map((r) => `${r.harness}.${r.part}.${r.os}`);
  ok(JSON.stringify([...tableUnverified].sort()) === JSON.stringify([...fixUnverified].sort()), 'the set of unverified cells in the table equals the fixture\'s', { table: tableUnverified.length, fixture: fixUnverified.length });
  // Extra (also-read) cells are never primary, never writable.
  const extras = [];
  for (const h of L.HARNESS_IDS) for (const part of L.PARTS) for (const o of OSES) {
    L.LOCATIONS[h][part].user[o].forEach((c, i) => { if (i > 0 && (c.role !== 'also-read' || c.write)) extras.push(`${h}.${part}.${o}[${i}]`); });
  }
  ok(extras.length === 0, 'only the first cell of a list is primary and writable; the rest are also-read', extras);
  const obs = FIX.observedReadOnly.every((o) => {
    const rs = L.resolveLocations(o.harness, o.part, base('darwin'));
    const hit = rs.find((r) => r.ok && r.abs === path.posix.join(HOMES.darwin, ...o.segments));
    return hit && hit.source === 'observed' && hit.write === false && hit.verified === true && hit.role === 'also-read';
  });
  ok(obs, 'Antigravity\'s two observed files are listed read-only (verified as observed, never written)');
  const cd = L.resolveLocation('claude-desktop', 'mcp', base('win32'));
  ok(cd.abs === 'C:\\Users\\dana\\AppData\\Roaming\\Claude\\claude_desktop_config.json' && cd.verified && cd.write && cd.sourceRef === 'S4',
    'Claude app on Windows: %APPDATA%\\Claude\\claude_desktop_config.json, documented (S4)', cd);
  const cx = L.resolveLocation('codex', 'mcp', base('win32'));
  ok(cx.abs === 'C:\\Users\\dana\\.codex\\config.toml' && cx.source === 'source' && cx.sourceRef === 'S9' && cx.write, 'Codex on Windows: %USERPROFILE%\\.codex\\config.toml, source-verified (S9)', cx);
  const cxs = L.resolveLocation('codex', 'skills', base('win32'));
  // v4.17.1 (A5): settled — $HOME/.agents/skills (S10) with $HOME = %USERPROFILE% (S9), the owner's 2026-12-13 report.
  ok(cxs.verified === true && cxs.write === true && cxs.abs === 'C:\\Users\\dana\\.agents\\skills', 'Codex skills on Windows: %USERPROFILE%\\.agents\\skills, verified (S10 + S9; owner report 2026-12-13)', cxs);
}

// ─────────────────────────────────────────────────────────────────────────
section('§2  WRITE GUARDS — an unverified cell is never written');
// ─────────────────────────────────────────────────────────────────────────
{
  const bad = [];
  let refused = 0;
  for (const row of FIX.userPrimary) {
    if (row.state === 'none') continue;
    const r = L.resolveLocation(row.harness, row.part, base(row.os, { forWrite: true }));
    if (row.state === 'unverified') {
      refused++;
      if (r.ok !== false || r.refusal !== 'location_unverified') bad.push(`${row.harness}.${row.part}.${row.os} wrote-through: ${JSON.stringify(r)}`);
    } else if (r.ok === false && r.refusal === 'location_unverified') bad.push(`${row.harness}.${row.part}.${row.os}: verified cell refused as unverified`);
  }
  ok(refused === 4 && bad.length === 0, 'forWrite: all 4 unverified cells are `location_unverified`; no verified cell is', bad);
  // Without forWrite the path is still shown (read, detect, "not yet checked on Windows").
  const shown = L.resolveLocation('cursor', 'skills', base('win32'));
  ok(shown.ok === true && shown.verified === false && shown.write === false && shown.abs === 'C:\\Users\\dana\\.agents\\skills', 'without forWrite an unverified cell is still shown, flagged not verified', shown);
  // Claude Code's ~/.claude.json: verified path, but never a file write (F5).
  for (const o of ['darwin', 'linux']) {
    const r = L.resolveLocation('claude-code', 'mcp', base(o, { forWrite: true }));
    ok(r.ok === false && r.refusal === 'location_not_writable', `Claude Code ~/.claude.json on ${o}: verified yet not written by file`, r);
  }
  // The vendor-only rule survives for the read view.
  const rd = L.resolveLocation('claude-code', 'mcp', base('darwin'));
  ok(rd.ok && rd.verified && rd.write === false && rd.abs === '/Users/dana/.claude.json', 'Claude Code ~/.claude.json is readable and verified', rd);
  const obsw = L.resolveLocations('antigravity', 'mcp', base('darwin', { forWrite: true }));
  ok(obsw[0].ok && obsw[1].refusal === 'location_not_writable' && obsw[2].refusal === 'location_not_writable', 'forWrite over Antigravity\'s list: the documented file writes, the two observed ones refuse');
  ok(L.resolveLocation('claude-desktop', 'skills', base('darwin')).refusal === 'no_location' && /upload/.test(L.resolveLocation('claude-desktop', 'skills', base('darwin')).message),
    'Claude app skills: no folder (a guided upload)');
  ok(L.resolveLocation('cursor', 'instructions', base('linux')).refusal === 'no_location', 'Cursor user instructions: no file (UI only)');
  ok(L.resolveLocation('nope', 'mcp', base('linux')).refusal === 'unknown_harness' && L.resolveLocation('codex', 'hooks', base('linux')).refusal === 'unknown_part'
    && L.resolveLocation('codex', 'mcp', base('freebsd')).refusal === 'platform_unsupported', 'unknown harness, part and platform are refusals, not throws');
}

// ─────────────────────────────────────────────────────────────────────────
section('§3  EVERY CELL, EVERY OS — against Node\'s own path.win32 / path.posix');
// ─────────────────────────────────────────────────────────────────────────
{
  let n = 0;
  const bad = [];
  for (const h of L.HARNESS_IDS) for (const part of L.PARTS) for (const o of OSES) {
    for (const scope of ['user', 'project']) {
      const rs = L.resolveLocations(h, part, base(o, { scope }));
      for (const r of rs) {
        if (!r.ok) continue;
        n++;
        const Pn = P[o];
        const rootDir = scope === 'project' ? PROJECTS[o] : HOMES[o];
        const rel = Pn.relative(rootDir, r.abs);
        const cells = scope === 'project' && part === 'instructions' ? null : (scope === 'project' ? L.LOCATIONS[h][part].project : L.LOCATIONS[h][part].user[o]);
        if (Pn.normalize(r.abs) !== r.abs) bad.push(`${h}.${part}.${o}.${scope}: not normalised ${r.abs}`);
        if (!Pn.isAbsolute(r.abs)) bad.push(`${h}.${part}.${o}.${scope}: not absolute ${r.abs}`);
        const wrongSep = o === 'win32' ? r.abs.includes('/') : r.abs.includes('\\');
        if (wrongSep) bad.push(`${h}.${part}.${o}.${scope}: wrong separator ${r.abs}`);
        if (rel.startsWith('..') || Pn.isAbsolute(rel)) bad.push(`${h}.${part}.${o}.${scope}: outside its root ${r.abs}`);
        if (cells) {
          // Independent join: some cell's segments, on the platform's own path module, give exactly this path.
          const expected = cells.map((c) => {
            const baseDir = c.base === 'appdata' ? ENVS.win32.APPDATA : c.base === 'localappdata' ? ENVS.win32.LOCALAPPDATA : c.base === 'codexHome' ? Pn.join(HOMES[o], '.codex') : c.base === 'xdgConfig' ? Pn.join(HOMES[o], '.config') : c.base === 'project' ? PROJECTS[o] : HOMES[o];
            return Pn.join(baseDir, ...c.segments);
          });
          if (!expected.includes(r.abs)) bad.push(`${h}.${part}.${o}.${scope}: ${r.abs} is none of ${expected.join(' | ')}`);
        }
      }
    }
  }
  ok(n >= 100 && bad.length === 0, `${n} resolved cells equal Node's own join, are normalised, absolute, inside their root, with the platform's separator`, bad.slice(0, 5));

  // Windows: backslashes only, drive kept, and displays use the Windows variables.
  const w = L.resolveLocation('claude-desktop', 'mcp', base('win32'));
  ok(w.display === '%APPDATA%\\Claude\\claude_desktop_config.json', 'Windows display names the variable', w.display);
  ok(L.resolveLocation('codex', 'mcp', base('win32')).display === '%USERPROFILE%\\.codex\\config.toml', 'Codex Windows display', L.resolveLocation('codex', 'mcp', base('win32')).display);
  ok(L.resolveLocation('codex', 'mcp', base('darwin')).display === '~/.codex/config.toml' && L.resolveLocation('opencode', 'mcp', base('linux')).display === '~/.config/opencode/opencode.json',
    'POSIX display is ~/…');
  ok(L.resolveLocation('opencode', 'mcp', base('darwin')).format === 'jsonc' && L.resolveLocation('opencode', 'mcp', base('darwin')).serversKey === 'mcp.servers', 'OpenCode: jsonc, documented servers key mcp.servers');
  ok(L.resolveLocation('codex', 'mcp', base('darwin')).format === 'toml' && L.resolveLocation('codex', 'mcp', base('darwin')).serversKey === 'mcp_servers', 'Codex: toml, mcp_servers');
  ok(L.resolveLocation('claude-desktop', 'mcp', base('darwin')).abs === '/Users/dana/Library/Application Support/Claude/claude_desktop_config.json', 'the macOS Claude app path keeps its space');
  ok(L.resolveLocation('claude-desktop', 'mcp', base('linux')).abs === '/home/dana/.config/Claude/claude_desktop_config.json', 'the Linux Claude app path is the documented ~/.config/Claude');

  // Instructions in a project: primary first, the others read-only.
  const ins = L.resolveLocations('claude-code', 'instructions', base('win32', { scope: 'project' }));
  ok(ins[0].abs === 'C:\\Users\\dana\\code\\exhibit-site\\CLAUDE.md' && ins[0].write === true && ins.slice(1).every((r) => r.write === false)
    && ins.some((r) => r.abs.endsWith('.claude\\CLAUDE.md')), 'project instructions: CLAUDE.md first and writable, .claude\\CLAUDE.md and CLAUDE.local.md read-only, Windows separators', ins.map((r) => r.abs));
  const cxi = L.instructionNamesFor('codex');
  ok(cxi.cap === 32768 && cxi.override === 'AGENTS.override.md' && L.instructionNamesFor('antigravity').cap === 24000, 'caps (Codex 32 KiB, Antigravity 24,000) and the Codex override name are carried');
  ok(L.instructionNamesFor('claude-code').fallback === 'AGENTS.md', 'Claude Code\'s AGENTS.md is a fallback only');
  ok(L.resolveLocation('codex', 'instructions', base('linux', { scope: 'project', project: undefined })).refusal === 'no_project', 'a project path is required for project scope');
  // The names the adapter table already derives its checks from are a subset of these.
  const names = L.HARNESS_IDS.filter((id) => L.instructionNamesFor(id).names.length).every((id) => L.instructionNamesFor(id).names.includes(A.adapterFor(id).instructionFile.names.find((n) => !n.includes('/')) || '___'));
  ok(names || L.instructionNamesFor('cursor').names.join() === 'AGENTS.md', 'project instruction names agree with the adapter table\'s names');
}

// ─────────────────────────────────────────────────────────────────────────
section('§4  BASES — APPDATA, XDG_CONFIG_HOME, CODEX_HOME, home');
// ─────────────────────────────────────────────────────────────────────────
{
  // APPDATA inside home is honoured; outside is refused; case-insensitive on Windows.
  const roam = L.resolveLocation('claude-desktop', 'mcp', base('win32', { env: { APPDATA: 'C:\\Users\\dana\\Roam' } }));
  ok(roam.ok && roam.abs === 'C:\\Users\\dana\\Roam\\Claude\\claude_desktop_config.json', 'APPDATA inside home is honoured', roam);
  const out = L.resolveLocation('claude-desktop', 'mcp', base('win32', { env: { APPDATA: 'D:\\Roaming' } }));
  ok(out.ok === false && out.refusal === 'outside_home', 'APPDATA on another drive: outside_home', out);
  const unc = L.resolveLocation('claude-desktop', 'mcp', base('win32', { env: { APPDATA: '\\\\server\\share\\dana\\Roaming' } }));
  ok(unc.refusal === 'outside_home', 'APPDATA on a UNC share outside home: outside_home', unc);
  const ci = L.resolveLocation('claude-desktop', 'mcp', base('win32', { env: { APPDATA: 'c:\\users\\DANA\\appdata\\roaming' } }));
  ok(ci.ok && ci.abs === 'c:\\users\\DANA\\appdata\\roaming\\Claude\\claude_desktop_config.json', 'a differently-cased APPDATA inside home is inside home (Windows is case-insensitive)', ci);
  const ci2 = L.resolveLocation('claude-desktop', 'mcp', base('win32', { env: { appdata: 'C:\\USERS\\DANA\\X' } }));
  ok(ci2.ok && ci2.abs.startsWith('C:\\USERS\\DANA\\X\\Claude'), 'the variable name is case-insensitive on Windows too', ci2);
  const sibling = L.resolveLocation('claude-desktop', 'mcp', base('win32', { env: { APPDATA: 'C:\\Users\\danaX\\Roaming' } }));
  ok(sibling.refusal === 'outside_home', 'C:\\Users\\danaX is not inside C:\\Users\\dana (prefix is not containment)', sibling);
  const dots = L.resolveLocation('claude-desktop', 'mcp', base('win32', { env: { APPDATA: 'C:\\Users\\dana\\..\\bob\\Roaming' } }));
  ok(dots.refusal === 'outside_home', 'APPDATA with .. that leaves home: outside_home', dots);
  const noenv = L.resolveLocation('claude-desktop', 'mcp', base('win32', { env: {} }));
  ok(noenv.ok && noenv.derived === true && noenv.abs === 'C:\\Users\\dana\\AppData\\Roaming\\Claude\\claude_desktop_config.json', 'APPDATA unset: derived from home, and flagged', noenv);
  // Slash-form home on Windows is normalised to backslashes.
  const slash = L.resolveLocation('codex', 'mcp', base('win32', { home: 'C:/Users/dana' }));
  ok(slash.abs === 'C:\\Users\\dana\\.codex\\config.toml', 'a forward-slash Windows home is normalised', slash);
  // appdata cells only exist on Windows.
  ok(L.resolveCell({ base: 'appdata', segments: ['x'] }, base('linux')).refusal === 'no_location', 'an appdata cell on Linux is no_location');

  // CODEX_HOME.
  const ch = L.resolveLocation('codex', 'mcp', base('linux', { env: { CODEX_HOME: '/home/dana/work/codex-home' } }));
  ok(ch.ok && ch.abs === '/home/dana/work/codex-home/config.toml' && ch.display === '$CODEX_HOME/config.toml', 'CODEX_HOME inside home is honoured', ch);
  ok(L.resolveLocation('codex', 'mcp', base('linux', { env: { CODEX_HOME: '/srv/codex' } })).refusal === 'outside_home', 'CODEX_HOME outside home is refused, never silently redirected');
  ok(L.resolveLocation('codex', 'mcp', base('linux', { env: { CODEX_HOME: 'relative/dir' } })).refusal === 'outside_home', 'a relative CODEX_HOME is refused');
  ok(L.resolveLocation('codex', 'instructions', base('darwin', { env: { CODEX_HOME: '/Users/dana/.codex2' } })).abs === '/Users/dana/.codex2/AGENTS.md', 'CODEX_HOME also moves the global AGENTS.md');
  ok(L.resolveLocation('codex', 'skills', base('darwin', { env: { CODEX_HOME: '/Users/dana/.codex2' } })).abs === '/Users/dana/.agents/skills', 'CODEX_HOME does not move ~/.agents/skills');

  // XDG_CONFIG_HOME (no verified cell uses it today; the resolver is driven with a synthetic cell).
  const xc = { base: 'xdgConfig', segments: ['opencode', 'opencode.json'] };
  ok(L.resolveCell(xc, base('linux', { env: {} })).abs === '/home/dana/.config/opencode/opencode.json', 'XDG unset: ~/.config');
  ok(L.resolveCell(xc, base('linux', { env: { XDG_CONFIG_HOME: '/home/dana/cfg' } })).abs === '/home/dana/cfg/opencode/opencode.json', 'XDG_CONFIG_HOME inside home is honoured');
  ok(L.resolveCell(xc, base('linux', { env: { XDG_CONFIG_HOME: '/etc' } })).refusal === 'outside_home', 'XDG_CONFIG_HOME outside home is refused');

  // Home.
  ok(L.resolveLocation('codex', 'mcp', { platform: 'linux', env: {} }).refusal === 'no_home', 'no home: no_home');
  ok(L.resolveLocation('codex', 'mcp', base('linux', { home: '' })).refusal === 'no_home', 'empty home: no_home');
  ok(L.resolveLocation('codex', 'mcp', base('linux', { home: 'dana' })).refusal === 'no_home', 'relative home: no_home');
  ok(L.resolveLocation('codex', 'mcp', base('linux', { home: '/' })).refusal === 'no_home', 'a filesystem-root home: no_home');
  ok(L.resolveLocation('codex', 'mcp', base('win32', { home: 'C:\\' })).refusal === 'no_home', 'a drive-root home: no_home');
  ok(L.resolveLocation('codex', 'mcp', base('win32', { home: '/home/dana' })).refusal === 'no_home', 'a POSIX-shaped home on win32: no_home');
  ok(L.resolveLocation('codex', 'mcp', base('linux', { home: 'C:\\Users\\dana' })).refusal === 'no_home', 'a Windows-shaped home on linux: no_home');
  ok(L.resolveLocation('codex', 'mcp', base('linux', { home: '/home/dana/../bob' })).abs === '/home/bob/.codex/config.toml', 'a home with .. is normalised first');
  // Project.
  ok(L.resolveLocation('claude-code', 'mcp', base('linux', { scope: 'project', project: 'relative' })).refusal === 'no_project', 'a relative project folder: no_project');
  const pj = L.resolveLocation('claude-code', 'mcp', base('win32', { scope: 'project', project: 'C:/code/exhibit-site/' }));
  ok(pj.abs === 'C:\\code\\exhibit-site\\.mcp.json' && pj.display === '.mcp.json', 'a project outside home resolves (the repo can live anywhere); trailing slash and slash form normalised', pj);
  // Plain-name segments only.
  ok(L.resolveCell({ base: 'home', segments: ['..', 'x'] }, base('linux')).refusal === 'outside_home' && L.resolveCell({ base: 'home', segments: ['a/b'] }, base('linux')).refusal === 'outside_home',
    'a segment with .. or a separator is refused');

  // normalizeAbs differential test against Node.
  const probes = ['/a/b/../c', '/a//b/./c/', '/..', '/', '/a/b/c/../../..'];
  ok(probes.every((p) => L.normalizeAbs('linux', p).abs === path.posix.normalize(p).replace(/(.)\/$/, '$1')), 'normalizeAbs (posix) equals path.posix.normalize', probes.filter((p) => L.normalizeAbs('linux', p).abs !== path.posix.normalize(p).replace(/(.)\/$/, '$1')));
  const wprobes = ['C:\\a\\b\\..\\c', 'C:/a//b/./c/', 'C:\\', 'c:\\Users\\Dana\\', '\\\\srv\\share\\x\\..\\y'];
  ok(wprobes.every((p) => L.normalizeAbs('win32', p).abs === path.win32.normalize(p).replace(/(.)\\$/, '$1') || L.normalizeAbs('win32', p).abs === path.win32.normalize(p)), 'normalizeAbs (win32) equals path.win32.normalize', wprobes.map((p) => [p, L.normalizeAbs('win32', p).abs, path.win32.normalize(p)]).filter(([, a, b]) => a !== b && a !== b.replace(/\\$/, '')));
  ok(L.normalizeAbs('win32', 'relative\\x') === null && L.normalizeAbs('win32', '\\x') === null && L.normalizeAbs('linux', 'x') === null && L.normalizeAbs('linux', '/a\0b') === null, 'relative and NUL paths are not absolute');
}

// ─────────────────────────────────────────────────────────────────────────
section('§5  VENDOR COMMANDS — exact argv, never a shell string');
// ─────────────────────────────────────────────────────────────────────────
{
  const LINE = { name: 'my-curator', command: '/opt/My Tools/node', args: ['/opt/My Tools/mcp/server.js', '--domains-path', '/tmp/kb'] };
  const CMD = ['--', '/opt/My Tools/node', '/opt/My Tools/mcp/server.js', '--domains-path', '/tmp/kb'];
  const ENV1 = { ELECTRON_RUN_AS_NODE: '1' };
  const cc = L.vendorAddArgv('claude-code', LINE);
  ok(cc.ok && cc.bin === 'claude' && JSON.stringify(cc.argv) === JSON.stringify(['mcp', 'add', '--transport', 'stdio', '--scope', 'user', 'my-curator', ...CMD]),
    'Claude Code, no env: claude mcp add --transport stdio --scope user <name> -- <cmd> args (one argv element per argument, spaces untouched)', cc);
  const ccE = L.vendorAddArgv('claude-code', { ...LINE, env: ENV1 });
  ok(JSON.stringify(ccE.argv) === JSON.stringify(['mcp', 'add', '--transport', 'stdio', '--scope', 'user', 'my-curator', '--env', 'ELECTRON_RUN_AS_NODE=1', ...CMD]), 'Claude Code with env: --env K=V AFTER the name (the flag is variadic and would swallow the name), then -- <cmd>', ccE.argv);
  const ccE2 = L.vendorAddArgv('claude-code', { ...LINE, env: { A: '1', B: '2' } });
  ok(JSON.stringify(ccE2.argv.slice(6, 12)) === JSON.stringify(['my-curator', '--env', 'A=1', '--env', 'B=2', '--']), 'Claude Code with two variables: each gets its own --env, all after the name', ccE2.argv);
  const cx = L.vendorAddArgv('codex', { ...LINE, env: ENV1 });
  ok(cx.ok && cx.bin === 'codex' && JSON.stringify(cx.argv.slice(0, 6)) === JSON.stringify(['mcp', 'add', 'my-curator', '--env', 'ELECTRON_RUN_AS_NODE=1', '--']) && cx.argv[6] === '/opt/My Tools/node', 'Codex: codex mcp add <name> --env K=V -- <cmd>', cx.argv);
  const ag0 = L.vendorAddArgv('antigravity', LINE);
  ok(ag0.ok && JSON.stringify(ag0.argv) === JSON.stringify(['mcp', 'add', 'my-curator', ...CMD]), 'Antigravity, no env: agy mcp add <name> -- <cmd>', ag0.argv);
  const ag = L.vendorAddArgv('antigravity', { ...LINE, env: { A: '1', B: '2' } });
  ok(ag.ok && ag.bin === 'agy' && JSON.stringify(ag.argv) === JSON.stringify(['mcp', 'add', '-e', 'A=1', '-e', 'B=2', 'my-curator', ...CMD]), 'Antigravity with env: agy mcp add -e K=V <name> -- <cmd> (flags first, the name, then --)', ag.argv);
  const oc = L.vendorAddArgv('opencode', LINE);
  ok(oc.ok && oc.bin === 'opencode' && JSON.stringify(oc.argv) === JSON.stringify(['mcp', 'add', '--global', 'my-curator', ...CMD]), 'OpenCode, no env: opencode mcp add --global <name> -- <cmd>', oc.argv);
  const ocE = L.vendorAddArgv('opencode', { ...LINE, env: ENV1 });
  ok(ocE.ok && JSON.stringify(ocE.argv) === JSON.stringify(['mcp', 'add', '--global', '--env', 'ELECTRON_RUN_AS_NODE=1', 'my-curator', ...CMD]), 'OpenCode with env: opencode mcp add --global --env K=V <name> -- <cmd> (its real help lists --env)', ocE);
  ok(L.LOCATIONS['claude-code'].cli.helpText === 'claude 2.1.345, 2026-12-11' && L.LOCATIONS.opencode.cli.helpText === 'opencode-cli 2.2.5, 2026-12-11', 'the CLI cells name the help text they were read from');
  ok(['cursor', 'claude-desktop'].every((id) => L.vendorAddArgv(id, LINE).refusal === 'no_vendor_cli'), 'Cursor and the Claude app have no vendor command');
  ok(L.vendorAddArgv('claude-code', { name: 'x' }).ok === false, 'no command: refused');
  const ev = L.vendorAddArgv('codex', { ...LINE, env: { 'bad name': 'x', ok_1: 'y' } });
  ok(ev.argv.includes('ok_1=y') && !ev.argv.some((a) => /bad name/.test(a)), 'an env key that is not a plain variable name is dropped');
  ok(Object.isFrozen(cc.argv) && cc.argv.every((a) => typeof a === 'string'), 'argv is a frozen array of strings');
  // Removal.
  ok(JSON.stringify(L.vendorRemoveArgv('claude-code', { name: 'my-curator' }).argv) === JSON.stringify(['mcp', 'remove', '--scope', 'user', 'my-curator']), 'Claude Code remove: --scope user');
  ok(JSON.stringify(L.vendorRemoveArgv('antigravity', { name: 'my-curator' }).argv) === JSON.stringify(['mcp', 'remove', 'my-curator']), 'Antigravity remove');
  ok(L.vendorRemoveArgv('codex', { name: 'my-curator' }).refusal === 'cli_remove_unverified' && L.vendorRemoveArgv('opencode', { name: 'my-curator' }).refusal === 'cli_remove_unverified',
    'Codex and OpenCode remove are unverified (not on the docs page): refused, never guessed');
  // The table and the adapters' own vendor strings agree on the binary and the add head.
  const bad = [];
  for (const [id, v] of Object.entries(FIX.vendorCommands)) {
    const row = A.adapterFor(id).mcpConfig;
    const bin = String(row.cli?.add || '').split(/\s+/)[0];
    if (bin !== v.bin) bad.push(`${id}: adapter binary ${bin} vs ${v.bin}`);
    if (!String(row.cli.add).startsWith([v.bin, ...v.add].join(' '))) bad.push(`${id}: adapter add "${row.cli.add}" does not start with "${[v.bin, ...v.add].join(' ')}"`);
    const mine = L.vendorAddArgv(id, { name: 'n', command: 'c' });
    if (!mine.ok || mine.bin !== v.bin || !v.add.every((t, i) => mine.argv.includes(t) && mine.argv.indexOf(t) <= v.add.length + 3 + i)) bad.push(`${id}: resolver argv ${JSON.stringify(mine.argv)}`);
    if (v.addVerified !== true) bad.push(`${id}: fixture says add unverified`);
    if ((L.vendorRemoveArgv(id, { name: 'n' }).ok === true) !== v.removeVerified) bad.push(`${id}: remove verified mismatch`);
  }
  ok(bad.length === 0, 'the resolver\'s vendor argv, the adapter table\'s command strings and the fixture agree', bad);
  // Restart.
  ok(L.restartFor('claude-desktop').documented === true && /Quit the Claude app fully/.test(L.restartFor('claude-desktop').words), 'Claude app restart: documented, quit fully');
  ok(L.restartFor('claude-code').how === 'new-session' && L.restartFor('claude-code').documented === false, 'Claude Code: a new session, not documented as required');
  ok(['opencode', 'cursor'].every((id) => L.restartFor(id).how === 'unstated' && L.restartFor(id).documented === false), 'OpenCode and Cursor: unstated, so the safe default "Restart it"');
  ok(L.HARNESS_IDS.every((id) => L.restartFor(id) && L.restartFor(id).words && L.SOURCES[L.restartFor(id).sourceRef]), 'every harness has restart words and a source');
}

// ─────────────────────────────────────────────────────────────────────────
section('§6  PURE — no process global is read');
// ─────────────────────────────────────────────────────────────────────────
{
  const before = { ...process.env };
  process.env.APPDATA = 'Z:\\evil';
  process.env.CODEX_HOME = '/evil';
  process.env.HOME = '/evil-home';
  process.env.XDG_CONFIG_HOME = '/evil-xdg';
  const w = L.resolveLocation('claude-desktop', 'mcp', { platform: 'win32', home: 'C:\\Users\\dana', env: {} });
  const c = L.resolveLocation('codex', 'mcp', { platform: 'linux', home: '/home/dana', env: {} });
  ok(w.abs === 'C:\\Users\\dana\\AppData\\Roaming\\Claude\\claude_desktop_config.json' && c.abs === '/home/dana/.codex/config.toml', 'a hostile process environment changes nothing: only the injected env is read', { w: w.abs, c: c.abs });
  const noEnv = L.resolveLocation('codex', 'mcp', { platform: 'linux', home: '/home/dana' });
  ok(noEnv.ok && noEnv.abs === '/home/dana/.codex/config.toml', 'env may be omitted');
  for (const k of ['APPDATA', 'CODEX_HOME', 'HOME', 'XDG_CONFIG_HOME']) { if (before[k] === undefined) delete process.env[k]; else process.env[k] = before[k]; }
  const src = readFileSync(path.join(HERE, '..', 'src', 'brain', 'harness-locations.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  ok(!/\bprocess\b/.test(src) && !/^\s*import\s/m.test(src) && !/require\(/.test(src), 'the module has no import and never names `process` (comments stripped)');
  const r1 = JSON.stringify(L.resolveLocations('opencode', 'mcp', base('darwin')));
  ok(r1 === JSON.stringify(L.resolveLocations('opencode', 'mcp', base('darwin'))), 'the same input gives the same answer');
}

console.log(`\n${failed === 0 ? '✓' : '✗'} test-harness-locations: ${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
