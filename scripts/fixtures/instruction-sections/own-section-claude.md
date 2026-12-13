# Lantern — guide for agents

Short intro. The rules that matter most are in the brief in The Curator.

## Working state (The Curator)

This repository's working state lives in The Curator, project `lantern` in domain `projects`
(see `.curator-project`). At the START of every session, before reading code or acting:

1. Call the my-curator MCP tool `get_working_state` with project `lantern` and no scope. Read the
   standing brief it returns in full and restate its directives in one line in your first reply.
2. Call it again with scope `latest` and re-run every `recheck` command before trusting a claim.

SAVE with `save_working_state` under project `lantern`, in ONE scope per session named
`session-YYYY-MM-DD-lantern-<topic>`, after every material decision and ALWAYS before you stop.

**If this harness has no my-curator MCP**, read the brief and the newest handoff as plain markdown
in the owner's knowledge folder, and tell the owner if you saved by hand.

## Hard stops that hold even before the brief is read

- Never touch production data.
