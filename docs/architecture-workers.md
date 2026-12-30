# Worker and plan reports (`workers.json`, v4.26.0)

The leading agent (orchestrator) of an orchestrated project reports workers it hands work to and plan figures it has read via `workers` and `plans` on `save_working_state`. Nothing queries Anthropic, Google or OpenAI; agents nobody reports are not shown, and plan figures can be hours old. Pro's Home draws them (`views/home/pictures/who-model.js` `crew`, `plans.js`; [decisions-app.md](dev/decisions-app.md)); All projects does not yet.

| Module | Role |
|---|---|
| `src/brain/workers.js` | Pure rules (no I/O, reachable from `mcp/`): input cleaning, model-id regex (`1–64` chars), closed `https://claude.ai/code/session_*` link allow-list, caps (40 workers / 6 plans / 32 KiB), 5-minute little-writing gate, read validation, TTL pruning, plan/room ageing and worker state classification |
| `src/brain/workers-file.js` | Read/write `<scope>/<machine>/workers.json` beside `current.md`; cross-process lock under user-data `.workers-locks/` (outside `domains/`); atomic replacement; `workers.json.unreadable` backup for damaged files; dual-source folder + fast-lane read by `saved`; `readScopeWorkersForLead()` (open workers from own scope across computers, ≤ 10, no links, 7-day TTL) |
| `src/brain/room.js` | Samples this computer's CPU load and free memory (`room` snapshot); Windows avoids `os.loadavg()` zeros |
| `mcp/tools/working-state.js` | `save_working_state` accepts `workers` and `plans`; with `headline: ""` and no handoff fields it writes only `workers.json`, leaves `current.md`/`journal.jsonl`/`handoffs/` untouched, and logs `small: true` in the usage log. `get_project_context` attaches `workers` only for the lead's own scope (never workers, team branches, `shared-*`, or the phone copy), adds `plan_reading` (one fixed sentence that names the ways to read a plan) for an orchestrating lead whose own reading is missing or older than an hour (at a check-in only when it sent one in the last day), and omits the workers instruction paragraph when `internal.phone` is set |

Format contract: [docs/spec/working-state-v1.md §7g](spec/working-state-v1.md#7g-workersjson--open-workers-and-plan-figures-v4260).
