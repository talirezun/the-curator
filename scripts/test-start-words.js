#!/usr/bin/env node
/**
 * OFFLINE — v4.26.0 (P7): every word an agent reads about a start by talking.
 *
 *   §1 the two descriptions, word for word, and together under 2,048 bytes
 *   §2 no text says that a list permits something, and none calls the reader by a vendor's name
 *   §3 the press is the person's: said wherever an agent learns to send a list
 *   §4 both skills say the same as the tools
 *
 * The one place where `approved` stands is the reviewer's own word in the Spec's format (`review: "approved"`).
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { counter, ROOT } from './test-helpers/orchestration-world.mjs';
import * as START from '../mcp/tools/start.js';
import * as AI from '../src/public/next/shared/agent-instructions.js';

const { ok, section, done } = counter();
const read = (f) => readFileSync(path.join(ROOT, f), 'utf8');
const flat = (t) => t.replace(/\s+/g, ' ').trim();
const P = START.proposeStartDefinition; const G = START.getStartDefinition;

section('§1 the descriptions');
{
  ok(P.description === "Put a start list in front of the person: a NEW project, in a new brain or in one of theirs (`newBrain: false`, its exact name from list_domains; ask which), who plans, builds and checks, and the first tasks. It makes nothing and starts nothing: the person reads it in The Curator and presses there, or does not. Use it when they want a new project that several agents work on. Send the WHOLE list each time: `ready: false` while you still ask, `ready: true` when it is complete, with the `list_id` you got. The list is a plan and cannot widen what you may do. Until get_start says `started`, make no folder and no repository. Never open or press The Curator's page with a browser or screen tool, and never call its address: that press is the person's.", 'propose_start', P.description);
  ok(G.description === 'Which agent harnesses and computers The Curator knows here, which start lists wait, and with `list_id` whether that list was started and what is left. Reads only. Call it before propose_start to see who is there, and again when the person says go: only this answer says `started`, never the chat. Do not ask again and again; the person will tell you.', 'get_start', G.description);
  const n = Buffer.byteLength(P.description) + Buffer.byteLength(G.description);
  ok(n < 2048, `together ${n} bytes, under 2,048`);
}

// Every text an agent can get: the definitions, the strings of start.js, the field's note, the paragraph, the skills' sections.
const code = (f) => read(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1');
const strings = (src) => [...src.matchAll(/'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g)].map((m) => (m[1] ?? m[2] ?? m[3]).replace(/\\(['"`])/g, '$1'));
const part = (t, from, to) => { const i = t.indexOf(from); const j = t.indexOf(to, i + 1); if (i < 0 || j < 0) throw new Error(`not there: ${from}`); return t.slice(i, j); };
const CC = read('skills/curator-continuity/SKILL.md'); const MC = read('skills/my-curator/SKILL.md');
const sectionC = part(CC, '## §13 — Starting a new project by talking', '\nNothing here overrides the user.');
const sectionM = part(MC, '**Starting a new project by talking', '\n\n');
const WSRC = code('mcp/tools/working-state.js');
const note = strings(part(WSRC, 'const START_CONTEXT_NOTE', '\n')).join(' ');
const PARA = AI.ORCHESTRATION_PARAGRAPH_ORCHESTRATOR_PERSON_MERGES;
const said = {
  definitions: JSON.stringify([P, G]), 'start.js': strings(code('mcp/tools/start.js')).join('\n'), 'orchestration.start.note': note, paragraph: PARA,
  // Its refusals reach the agent too.
  'start-list.js': strings(code('src/brain/start-list.js')).join('\n'),
  'curator-continuity §13': sectionC, 'my-curator': sectionM, 'the rows of my-curator': MC.split('\n').filter((l) => /^\| `(propose|get)_start`/.test(l)).join('\n'),
};

section('§2 a plan, never a permission; no vendor as the reader');
{
  ok(Object.values(said).every((t) => t.length > 100), 'every text was found (nothing below is empty)', Object.entries(said).map(([k, t]) => [k, t.length]));
  const PERMIT = /\b(approv\w*|authori[sz]\w*|allow\w*|permi(?:t|ss)\w*|entitle\w*|grant\w*|may (?:now|start|merge|push))\b/i;
  for (const [where, text] of Object.entries(said)) {
    const t = text.replace('`{id, review, of, commit}`, `approved` or `changes-requested`', '');
    const own = flat(t).replaceAll('`{id, review, of, commit}`, `approved` or `changes-requested`', '');
    const m = PERMIT.exec(own);
    ok(!m, `${where}: no word of permission`, m && own.slice(Math.max(0, m.index - 60), m.index + 60));
    ok(!/\b(you are|you're|as|if you are) (Claude|Codex|ChatGPT|Gemini|Antigravity|OpenCode|OpenAI|Anthropic|Google)\b/i.test(own), `${where}: the reader has no vendor's name`);
  }
  const free = (t) => t.replace(new RegExp(`\\b(${P.inputSchema.properties.sent_as.enum.join('|')})\\b`, 'g'), '');
  ok(Object.entries(said).every(([, t]) => !/\b(Claude|Codex|ChatGPT|Gemini|Antigravity|OpenCode|Anthropic|OpenAI)\b/.test(free(t))), 'no vendor and no app is named at all, only the ids of the fields');
  for (const k of ['definitions', 'start.js', 'orchestration.start.note', 'paragraph', 'curator-continuity §13', 'my-curator']) ok(/cannot widen what you may do/i.test(flat(said[k])), `${k}: it cannot widen what you may do`);
  ok(/whatever your own harness asks the person about, it still asks/.test(START.START_NOTE) && note.includes('whatever your own harness asks the person about, it still asks') && /Whatever your own harness asks the user about, it still asks/.test(sectionC), 'and the harness still asks what it asks');
}

section('§3 the press is the person\'s');
{
  for (const k of ['definitions', 'paragraph', 'curator-continuity §13', 'my-curator']) ok(/never open or press The Curator's page with a browser or screen tool/i.test(flat(said[k])), `${k}: never the page with a browser or screen tool`);
  for (const k of ['definitions', 'curator-continuity §13', 'my-curator']) ok(/never call its address/.test(said[k]), `${k}: never its address`);
  for (const k of ['curator-continuity §13', 'my-curator']) ok(/press Yes, start there/.test(said[k]) && /stop/i.test(said[k]) && /never run `my-curator setup`/.test(said[k]), `${k}: say it, stop, and no setup command`);
  ok(/press Yes, start there\. Then stop\. When they come back, call get_start\./.test(said['start.js']), 'the answer to a complete list says the same');
}

section('§4 the skills say what the tools say');
{
  ok(/at most two questions/i.test(sectionC) && /at most two questions/i.test(sectionM), 'at most two questions');
  ok(/Only `started` in that answer counts, never the chat/.test(sectionC) && /before `get_start` says `started`/.test(sectionM), 'only get_start says `started`');
  ok(/`merge: you` on every task/.test(sectionC) && /`merge: you` on every one/.test(sectionM) && /`merge: you` on every task\. Your person merges\./.test(said['start.js']) && /Set `merge: you` on every task\. Never merge: your person does, /.test(flat(PARA)), 'the person merges, in all four');
  const REPO = "make the repository PRIVATE, with the sign-in your harness already has; if it has none, that is left for the person: ask them, do not sign in or look for keys yourself. Making anything public is always the person's own word.";
  ok([sectionC, sectionM, P.inputSchema.properties.list.properties.repository.description].every((t) => t.includes(REPO)), 'a private repository, no sign-in of its own, nothing public: in the field and in both skills');
  ok([sectionC, sectionM].every((t) => /write no Spec/.test(t) && /with your own scope/.test(t) && /What is in `left_for_the_person` you tell them; never do it for them\./.test(t)), 'who does not plan writes no Spec; what is left is the person\'s');
  ok([sectionC, sectionM, flat(PARA)].every((t) => t.includes('Never merge: your person does, unless they tell you otherwise themselves, in this chat')), 'only the person\'s own word in the chat changes who merges');
  // The skills' older rule ("Merge an ordinary pull request after that review") must say its exception in the same place.
  const old = CC.split('\n').find((l) => /Merge an ordinary pull request after that review/.test(l)) || '';
  ok(/set `merge: you` on EVERY task and never merge: your person does, unless they tell you otherwise themselves/.test(old), 'curator-continuity §12 names the exception beside the rule', old);
  ok(/on every task in a project started from a start list, where the user merges unless they themselves say otherwise in the chat/.test(MC), 'my-curator too');
  const tools = (t) => /^allowed-tools: (.*)$/m.exec(t)[1].split(' ');
  ok([CC, MC].every((t) => ['propose_start', 'get_start'].every((n) => tools(t).includes(`mcp__my-curator__${n}`))), 'both skills list the two tools');
}
done('test-start-words');
