# One job for one agent, and then another

A **project** is a notebook your AI agents share. An agent reads it when it starts and writes in it when it stops: the **handoff**. The next one reads that and goes on, whichever app or computer it runs in.

```mermaid
flowchart LR
    A["Agent 1<br/>works, then saves"] -->|handoff| P["The project<br/>brief · handoffs · documents"]
    P -->|reads it| B["Agent 2<br/>goes on"]
```

## Give one agent one job

1. **Connect the agent** once on this computer: **Setup**, under **Agents** press its line, or **Connect another…** and then **Connect…** beside it. Where it asks, choose what it is for and press **Continue**. Read what changes, press **Connect ‹agent›**, and restart the agent.
2. **See that it works.** Setup shows a sentence to paste into the agent. The line under it says what The Curator saw: waiting, connected but nothing read yet, or just read your domain.
3. **Make the project:** **Agents' brain** → **+ New project** → a name → **Create project**.
4. **Prepare the folder:** **Setup for this project** → set the folder that holds the project's files, then **Prepare the folder** (read the preview, then press). It adds a small file `.curator-project` and a short section to `CLAUDE.md` or `AGENTS.md`. It never commits.
5. Open the agent in that folder, say what to do, and at the end: **"save where we are"**.
6. The save appears on the project's page as **the last handoff**.

## Continue with another agent

Say a plan's limit is reached at 3 pm. On the project's page press **Continue…**.

1. **What should happen?** *Go on where ‹agent› stopped*, *Check the last work, change nothing*, or *Something else…* (one sentence of yours).
2. **With whom?** Choose an agent on this computer.
3. Press **Copy for ‹agent›** and paste it into a new chat in the project's folder. You press Enter; The Curator never sends anything and never starts an agent.

The words tell the agent which project, whose handoff and how old it is, that the last agent may have stopped without warning, and to save after each finished step.

| It says | It means |
|---|---|
| "‹computer› saved something newer. Back up now" | Fetch it first, or go on from the older one |
| "‹agent› is at work here now" | Allowed, but two agents writing in one folder can overwrite each other |

## If it does not work

| What you see | Do this |
|---|---|
| The agent cannot name your domains | Quit it completely and open it again; then **Check again** in Setup |
| It finds no project | Is it open in the folder you set? **Prepare the folder** again |
| Nothing was saved | Ask it to "save where we are". The older handoff stays as it was |

**Everything about this ›** [One project, several agents](../multi-harness-guide.md) · [Let one agent plan](../multi-harness-guide.md#let-one-agent-plan-orchestrate) · [Connecting](../user-guide.md#5b-connect-an-agent-harness-what-it-needs-and-what-you-do)
