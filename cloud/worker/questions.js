/**
 * Finds the still-open questions of stuck agents from a list of handoffs.
 *
 * Rule 1: Only each agent's newest handoff asks (at the same moment the later
 * entry in the list wins, and a handoff without a readable time is older than
 * all others).
 * Rule 4: A question is gone when any strictly later handoff of any agent has
 * a decision starting with that task's id followed by a colon and non-empty text.
 */

const MAX_QUESTION_CHARS = 200;
const TASK_ID_RE = /^[A-Za-z]+-\d+$/;
const DECISION_RE = /^\s*(?:[-*]\s+)?([A-Za-z]+-\d+)\s*:[\s\u0000-\u001F\u007F-\u009F\u2028\u2029]*[^\s\u0000-\u001F\u007F-\u009F\u2028\u2029]/;
const CONTROL_RE = /[\u0000-\u001F\u007F-\u009F\u2028\u2029]/g;
const ISO_TIME_RE = /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/i;

function parseTime(at) {
  if (typeof at !== 'string') return { ms: -Infinity, at: null };
  const trimmed = at.trim();
  if (!trimmed || !ISO_TIME_RE.test(trimmed)) return { ms: -Infinity, at: null };
  const ms = Date.parse(trimmed);
  if (!Number.isFinite(ms)) return { ms: -Infinity, at: null };
  return { ms, at };
}

function cleanLine(text) {
  if (typeof text !== 'string') return '';
  return text.replace(CONTROL_RE, ' ').replace(/\s+/g, ' ').trim();
}

function clipLine(text, limit = MAX_QUESTION_CHARS) {
  if (text.length <= limit) return text;
  const chars = [];
  for (const ch of text) {
    chars.push(ch);
    if (chars.length > limit) return `${chars.slice(0, limit - 1).join('')}…`;
  }
  return text;
}

/**
 * Returns up to `max` open questions from `handoffs`, newest first.
 */
export function openQuestions(handoffs, { max = 20 } = {}) {
  if (!Array.isArray(handoffs)) return [];

  const newestByAgent = new Map();
  const latestDecisionMs = new Map();

  for (let i = 0; i < handoffs.length; i++) {
    const h = handoffs[i];
    if (!h || typeof h !== 'object' || Array.isArray(h)) continue;

    const { ms, at } = parseTime(h.at);

    if (Number.isFinite(ms)) {
      const decisions = typeof h.decisions === 'string'
        ? [h.decisions]
        : Array.isArray(h.decisions)
          ? h.decisions
          : [];
      for (let j = 0; j < decisions.length; j++) {
        const d = decisions[j];
        if (typeof d !== 'string') continue;
        const m = DECISION_RE.exec(d);
        if (!m) continue;
        const key = m[1].toLowerCase();
        const prev = latestDecisionMs.get(key);
        if (prev === undefined || ms > prev) latestDecisionMs.set(key, ms);
      }
    }

    if (typeof h.agent !== 'string' || !h.agent.trim()) continue;
    const agentKey = h.agent.normalize('NFC');
    const prev = newestByAgent.get(agentKey);
    if (!prev || ms >= prev.ms) {
      newestByAgent.set(agentKey, { handoff: h, ms, at, index: i });
    }
  }

  const open = [];
  for (const { handoff: h, ms, at, index } of newestByAgent.values()) {
    if (!Array.isArray(h.tasks)) continue;
    const seen = new Set();
    const app = typeof h.app === 'string' && h.app.trim() ? h.app : null;
    const headline = clipLine(cleanLine(h.headline));

    for (let t = 0; t < h.tasks.length; t++) {
      const task = h.tasks[t];
      if (!task || typeof task !== 'object' || Array.isArray(task)) continue;
      const id = typeof task.id === 'string' ? task.id.trim() : '';
      if (!TASK_ID_RE.test(id)) continue;
      if (typeof task.state !== 'string') continue;
      const idKey = id.toLowerCase();
      if (seen.has(idKey)) continue;
      seen.add(idKey);
      if (task.state.trim() !== 'blocked') continue;

      const decidedAt = latestDecisionMs.get(idKey);
      if (decidedAt !== undefined && decidedAt > ms) continue;

      const note = cleanLine(task.note);
      const said = note.length > 0;
      const question = said ? clipLine(note) : headline;

      open.push({
        ms,
        index,
        taskIndex: t,
        item: { id, agent: h.agent, app, question, said, at },
      });
    }
  }

  open.sort((a, b) => {
    if (a.ms !== b.ms) return b.ms > a.ms ? 1 : -1;
    if (a.index !== b.index) return a.index - b.index;
    return a.taskIndex - b.taskIndex;
  });

  const result = [];
  const count = Math.min(open.length, max);
  for (let i = 0; i < count; i++) result.push(open[i].item);
  return result;
}
