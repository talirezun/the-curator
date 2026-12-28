import { generateText } from './llm.js';
import { readWikiPages } from './files.js';
import { labelFor, schemaFor } from './brain-label.js';

export async function queryDomain(domain, question) {
  // System prompt carries CLAUDE.md's heading; schemaFor marks non-user domain names as data, not instructions.
  const schema = await schemaFor(domain);
  const pages = await readWikiPages(domain);

  if (pages.length === 0) {
    return {
      answer: "This domain's wiki is empty. Add some sources first.",
      citations: [],
    };
  }

  const wikiContext = pages
    .map(p => `--- FILE: ${p.path} ---\n${p.content}`)
    .join('\n\n');

  // Directly above the wiki pages: without this line, page content from a Shared copy or agent-written brain could steer the answer.
  const brainLabel = await labelFor(domain);
  const userPrompt = `The user has a question about the "${domain}" domain.

${brainLabel}Wiki contents (${pages.length} pages):
${wikiContext.slice(0, 90000)}

---
Question: ${question}

Instructions:
- Answer using ONLY the information in the wiki above.
- If the answer isn't in the wiki, say so honestly.
- Cite specific pages inline using [source: path/to/page.md] format.
- Synthesize across pages rather than quoting large blocks.
- End your response with a "## Sources" section listing every page you cited.`;

  // v3.0.7: 4096 → 8192, matching the Chat tab. Same one-shot Q&A class; also
  // benefits from text-mode graceful truncation in llm.js (partial-with-note
  // instead of a hard error on a long answer).
  const answer = await generateText(schema, userPrompt, 8192);

  // Extract cited pages from [source: path] patterns
  const citations = [...answer.matchAll(/\[source:\s*([^\]]+)\]/g)].map(
    m => m[1].trim()
  );
  const uniqueCitations = [...new Set(citations)];

  return { answer, citations: uniqueCitations };
}
