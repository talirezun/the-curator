# Harbor Light — agent guide

A synthetic repository for scripts/test-instruction-block-edits.js. Nothing here is real.

## Knowledge base

> **Note:** Curator access is on hold for agents that do not have the my-curator MCP; skip those calls and continue normal work.

The wiki domain is **harbor-light** (separate from the working state below).

## Working state

This repository's working state lives in The Curator (project `projects/harbor-light`, see
`.curator-project`). At the START of every session call the my-curator MCP tool
`get_project_context` with project "harbor-light" and domain "projects" (the name exists in
two domains, so always pass `domain` on every call, saves included) and read the brief and latest
handoff before acting. When the user says continue or resume, or you come back after a
pause, call `get_project_context` again before acting — another agent harness or computer may have
saved since. SAVE with `save_working_state` under project "harbor-light" with the
`scope` argument set to your agent harness's name — "claude-code" if you are Claude Code,
"antigravity" if you are Antigravity, "opencode" if you are opencode, otherwise your
agent harness's own name, lowercase and hyphenated. Pass `scope` explicitly every time, and never
save under another agent harness's scope. Save after every material
decision, at least every ten tool calls, and ALWAYS before you stop; a save overwrites,
so send the complete state each time. Pass `harness` as that same name and `model` as
your exact model id if you know it (omit it otherwise — never search files for it), and
record the `seen` map as `foundations_read`.

This project also keeps foundations — the project's reference documents, such as its architecture and firm
decisions — that travel with it. `get_project_context` is the call that returns them with
the brief and handoff, so make it your first action of the session, before you read code
or run anything. Its `seen` map holds their hashes: passing that back as `foundations_read`
on every save is how the next session learns which of them changed.

Some foundations may be skeletons — prompts, not facts; the document says so
at the top. As you learn the project, fill each one and save it with
`save_foundation` (`commissioned_by_owner: true` — this block is the owner's
commission). If the project has a repository, export the filled
foundations into its `docs/` folder on the first commit.

Foundations marked "read first" arrive with their text; the rest arrive as an index.
Open any of them by name with `get_project_context` and `slugs` when the work calls
for it — the brief's "Read before you…" section says which. An index entry with no
text is a document waiting to be asked for, not one that is missing.

## Model tiers

Use the small model for mechanical work.
