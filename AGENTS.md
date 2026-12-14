## Working state

This repository's working state lives in The Curator (project `projects/curator`, see
`.curator-project`). Make your first action of every session, before you read code or run
anything, a call to the my-curator MCP tool `get_project_context` with project "curator",
and call it again when the user says continue or resume. Follow the agent instructions it
returns: they say how to read the brief and handoff and how to save. If the my-curator
tools are missing, tell the user to open The Curator: Setup › Connect your AI agent.

## Model tiers for delegated work

When this project's work is split across agents: **Fable 5.2** (`claude-fable-5-2`) for
truly complex audits (independent reviews, security and data-safety audits, proven
repros); the newest **Opus** (Opus 5.5) for complex builds and read-only design passes;
**Sonnet** for mechanical work. Fable 5.2 replaces Fable 5.1 for audits from 2026-11-14.
