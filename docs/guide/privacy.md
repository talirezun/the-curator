# What leaves your computer

There is no Curator server and no account. Your pages, projects and keys are files on your computer. Something leaves only along the routes below, and only the ones you set up.

```mermaid
flowchart LR
    C["Your computer<br/>pages · projects · keys"]
    C -->|a source or a question| AI["The AI provider you chose"]
    C <-->|Backup| GH["Your private GitHub"]
    C <-->|Shared Brain or Team project| T["Your team's GitHub"]
    GH -->|reads| PH["Your own server on Cloudflare<br/>Claude &amp; ChatGPT on your phone"]
    PH -.->|"Claude or ChatGPT saves, if on: Back up now brings them"| C
    C -->|what an agent reads| AG["That agent's own provider"]
```

## The three routes between computers

| Route | What it carries | Who sends it |
|---|---|---|
| **Backup** | Domains: pages, sources' full text, project memory, conversations | You press **Back up now**, or **Automatic backup** does |
| **Keep your computers in step** | New handoffs and tasks, usually within about 2 minutes, while The Curator is open | The app, when you switch it on in Setup |
| **Your project's git** | Your code and its `CLAUDE.md`, `AGENTS.md`, `.curator-project` | You and your agent; The Curator never commits |

**Never leaves:** your AI keys, your GitHub tokens, your Cloudflare token (when kept), the original files you added, and which folder on this computer belongs to which project.

## Each route

| When you | What goes | To |
|---|---|---|
| add a source | The text of the source and the relevant pages | Your AI provider |
| ask a question | The question and the pages chosen to answer it | Your AI provider |
| let an agent read | Whatever it asked for | The company behind that agent |
| use a Shared Brain | Only the domains you chose to send | Your group's GitHub |
| set up your phone | A read-only copy of what you ticked | Your own Cloudflare account |
| switch **May save** on for Claude or ChatGPT | What Claude or ChatGPT saves waits there until **Back up now** brings it home | Your own Cloudflare account, then your computer and your GitHub |

A password inside a document you add is kept in its full text, and so reaches your GitHub with your backup. Look before you add.

The free Google key: outside the EU, the UK and Switzerland Google may use your text. Free models on OpenRouter are not offered, because their hosts may use it.

**Everything about this ›** [Backup](../sync.md) · [Your brain on your phone](../user-guide-phone.md) · [Shared Brain](../shared-brain-user-guide.md)
