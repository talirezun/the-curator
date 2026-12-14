# AGENTS.md — Relay

> Canonical instructions for every agent and harness. Rules and pointers only.

## Session start and end

1. **Sync (shared, mandatory).** Pull the team's sync repository and read the board.
2. **Curator (optional, owner's setup only).** If the `my-curator` MCP has project `relay` (domain `projects`):
   - call `get_project_context({project: "relay", domain: "projects", scope: "orchestrator"})` at start and on "continue" or "resume";
   - call `save_working_state` after every decision and every ~10 tool calls;
   - only the orchestrator writes it.

## Hard rules

- Never log secrets.
