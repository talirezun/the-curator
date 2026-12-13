#!/usr/bin/env node
/**
 * test-no-antigravity-refusal.js — OFFLINE. v4.16.0 rev 2 (urgent).
 *
 * Google Antigravity (v2.39.0) puts a workspace AGENTS.md / GEMINI.md into the
 * model's system prompt, and Google's backend answers every request HTTP 429
 * ("models unavailable") while those rules hold "if you ... are ... Claude
 * Code". The owner bisected it; this suite keeps it from coming back in ANY
 * text an agent harness reads from The Curator:
 *
 *   §1 the pattern itself (one shared regex, ANTIGRAVITY_REFUSED): it catches
 *      the three failing spellings the owner measured and passes the wording
 *      that was verified live, so the guard is not vacuous or too wide;
 *   §2 every composition the app can produce (the block for a one-domain and
 *      a two-domain name, the whole four paragraphs, each pinned paragraph,
 *      the drafting request) is free of it;
 *   §3 every text an agent reads, as a file: both skills (skills/**), the MCP
 *      server (mcp/**), the setup prompt, the resume prompt, the context
 *      read's framing, the installer, this repo's own AGENTS.md / CLAUDE.md
 *      block, and the two docs that carry the block as a fenced copy;
 *   §4 ...and as the MCP's own runtime text (every tool description and every
 *      argument description), which no file scan sees composed.
 *
 * The earlier shipped texts (KNOWN_BLOCKS, which Setup must still recognise)
 * are the ONE allowed place the sentence survives: §2 pins that exactly the
 * three per-tool-scope texts carry it, so the allowance cannot grow.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

let passed = 0;
let failed = 0;
const ok = (cond, label, detail) => {
  if (cond) { passed++; console.log(`  ✓ ${label}`); }
  else { failed++; console.log(`  ✗ ${label}${detail !== undefined ? `\n      ${String(typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 500)}` : ''}`); }
};
const section = (t) => console.log(`\n${t}`);
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const AI = await import('../src/public/next/shared/agent-instructions.js');
const { ANTIGRAVITY_REFUSED, stopsAntigravity } = AI;
// The guard reads the text as the model sees it, and also with every line
// break turned into a space, so a re-wrapped sentence cannot slip past.
const hits = (t) => stopsAntigravity(t) || stopsAntigravity(String(t).replace(/\s+/g, ' '));

section('§1  the pattern');
{
  ok(Array.isArray(ANTIGRAVITY_REFUSED) && ANTIGRAVITY_REFUSED.length === 2, 'one shared definition: two patterns');
  for (const bad of [
    '"claude-code" if you are Claude Code,',
    'if you are using Claude Code',
    'if you, as the agent, are Claude Code',
    'If You Are Claude Code',
    'say so if you\nare Claude Code',
    'you are Claude Code',
  ]) ok(hits(bad), `caught: ${JSON.stringify(bad)}`);
  for (const good of [
    '"claude-code" for Claude Code, "antigravity" for Antigravity, "opencode" for opencode, otherwise your',
    'If you use Claude Code, run it. It is fine. You are done with Claude Code today',
    '"antigravity" if you are Antigravity,',
    'Claude Code reads CLAUDE.md',
    '',
    null,
  ]) ok(!hits(good), `passes: ${JSON.stringify(good)}`);
}

section('§2  every composition the app can produce');
{
  const D = { domain: 'projects', project: 'harbor' };
  const variants = {
    'block, one domain': AI.composeAgentInstructions(D),
    'block, name in two domains': AI.composeAgentInstructions({ ...D, domainNeeded: true }),
    'whole composition': AI.composeAgentInstructionsFull(D),
    'whole composition, two domains': AI.composeAgentInstructionsFull({ ...D, domainNeeded: true }),
    'TEMPLATE (raw)': AI.TEMPLATE,
    'TEMPLATE_FOUNDATIONS': AI.TEMPLATE_FOUNDATIONS,
    'TEMPLATE_SEED': AI.TEMPLATE_SEED,
    'TEMPLATE_READ_FIRST': AI.TEMPLATE_READ_FIRST,
    'TEMPLATE_DRAFT_ASK': AI.TEMPLATE_DRAFT_ASK,
    // v4.17.1 (R4/A30): the short section every project's file now carries, and
    // the full instructions get_project_context delivers.
    'SECTION_TEMPLATE (raw)': AI.SECTION_TEMPLATE,
    'short section, one domain': AI.composeProjectSection(D),
    'short section, two domains': AI.composeProjectSection({ ...D, domainNeeded: true }),
    'agent_instructions (get_project_context)': AI.agentInstructionsFor(D),
  };
  for (const [k, v] of Object.entries(variants)) ok(typeof v === 'string' && v.length > 0 && !hits(v), `${k}: free of it`);
  const carrying = AI.KNOWN_BLOCKS.filter((e) => hits(AI.composeKnownBlock(e))).map((e) => e.id);
  // v4.17.1: the v4.16.0 S3 intermediate text (found in git history, never in a release) carries it too.
  ok(carrying.join('|') === 'v3.76.0 W1|v3.76.0|v3.76.1|v4.16.0 S3', 'only the four earlier per-tool-scope texts (kept for Setup) still carry it', carrying);
  ok(/"claude-code" for Claude Code,\n"antigravity" for Antigravity, "opencode" for opencode, otherwise your\n/.test(AI.TEMPLATE), 'the current block names the three scopes with "for", the wording verified live');
}

section('§2b  v4.17.0: every setup-prompt variant, the extension manifest, the CLI help');
{
  const SP = await import('../src/public/next/shared/setup-prompt.js');
  const L = { command: '/Applications/The Curator.app/Contents/Resources/mcp-launcher.sh', args: [] };
  const P = { role: 'build', domain: 'projects', project: 'harbor', os: 'macOS', launchCommand: L, unverifiedParts: ['mcp', 'skills', 'instructions'] };
  for (const h of ['claude-code', 'claude-desktop', 'antigravity', 'codex', 'opencode', 'cursor', 'custom']) {
    for (const variant of SP.VARIANTS) {
      for (const keepLocal of [false, true]) {
        const t = SP.composeSetupPrompt({ ...P, harness: h, variant, keepLocal, name: 'My agent' });
        ok(!hits(t), `setup prompt ${variant} · ${h}${keepLocal ? ' · keep-local' : ''}: free of it`);
      }
    }
  }
  for (const [k, v] of Object.entries(SP.PARAGRAPHS)) ok(!hits(v), `setup-prompt paragraph ${k}: free of it`);
  const M = await import('../src/brain/setup-install/mcpb.js');
  const man = JSON.stringify(M.manifestFor('4.17.0'));
  ok(!hits(man) && !hits(M.EXTENSION_DESCRIPTION), 'the extension manifest (name, display name, description): free of it');
  ok(!hits(M.shimBytes().toString('utf8')), 'the extension shim\'s messages: free of it');
  const cli = readFileSync(path.join(ROOT, 'src/cli/setup.js'), 'utf8');
  ok(!hits(cli), 'the CLI\'s help text (src/cli/setup.js): free of it');
}

section('§3  every text an agent reads, as a file');
{
  const walk = (p) => {
    const abs = path.join(ROOT, p);
    const st = statSync(abs);
    if (!st.isDirectory()) return [p];
    return readdirSync(abs).filter((n) => n !== 'node_modules' && !n.startsWith('.')).flatMap((n) => walk(path.join(p, n)));
  };
  const textual = (f) => /\.(md|js|mjs|json|txt|toml|yml|yaml)$/.test(f);
  const files = [
    ...walk('skills').filter(textual),
    ...walk('mcp').filter(textual),
    ...walk('src/brain/setup-install').filter(textual),
    'src/public/next/shared/setup-prompt.js', 'desktop/lib/resume-prompt.js', 'src/brain/context-markdown.js',
    'AGENTS.md', 'CLAUDE.md', 'llm-docs/curator-agent-memory.md', 'docs/working-state.md',
  ];
  ok(files.length > 30 && files.some((f) => f.startsWith('skills/my-curator/')) && files.some((f) => f.startsWith('skills/curator-continuity/')) && files.some((f) => f.startsWith('mcp/tools/')), `${files.length} files scanned, including both skills and the MCP tools`);
  for (const f of files) {
    const t = readFileSync(path.join(ROOT, f), 'utf8');
    ok(!hits(t), `${f}: free of it`);
  }
}

section('§4  the MCP\'s runtime text');
{
  const { tools } = await import('../mcp/tools/index.js');
  ok(tools.length >= 24, `${tools.length} tools read`);
  for (const t of tools) {
    const d = t.definition || {};
    ok(!hits(d.name + '\n' + d.description + '\n' + JSON.stringify(d.inputSchema || {})), `${d.name}: description and arguments free of it`);
  }
}

console.log(`\n${'─'.repeat(60)}\nPassed: ${passed}   Failed: ${failed}`);
if (failed) { console.log('❌ Antigravity-refusal guard FAILED'); process.exit(1); }
console.log('✅ No agent-read text holds the sentence Antigravity refuses');
