---
name: The Curator
description: A local app that builds and keeps your knowledge, your team's and your agents'. Operate mode — one kit, one pattern per kind of information.
colors:
  canvas-dark: "#08080E"
  surface-dark: "#0C0C14"
  surface-raised-dark: "#10101A"
  border-dark: "#22222F"
  text-dark: "#EDEDF4"
  text-2-dark: "#BDBDD1"
  text-3-dark: "#8F8FA5"
  canvas-light: "#FBFBFD"
  surface-light: "#FFFFFF"
  border-light: "#E2E2EA"
  text-light: "#14141F"
  text-2-light: "#45455A"
  text-3-light: "#66667B"
  accent-violet-dark: "#7C5AF5"
  accent-violet-light: "#6538E0"
  status-ok-dark: "#4FD3A4"
  status-ok-light: "#14714F"
  status-attn-dark: "#EDBB63"
  status-attn-light: "#8A5A12"
  status-err-dark: "#F87F8D"
  status-err-light: "#C33345"
  brain-you-dark: "#A08CFF"
  brain-you-light: "#6538E0"
  brain-team-dark: "#4FA8F5"
  brain-team-light: "#1766C9"
  brain-agents-dark: "#EB7AE0"
  brain-agents-light: "#A62598"
typography:
  page-title:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', ui-sans-serif, Helvetica, Arial, sans-serif"
    fontSize: "27px"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "-0.014em"
  section-title:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', ui-sans-serif, Helvetica, Arial, sans-serif"
    fontSize: "16px"
    fontWeight: 600
    lineHeight: 1.25
  body:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', ui-sans-serif, Helvetica, Arial, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.45
    letterSpacing: "-0.006em"
  label:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', ui-sans-serif, Helvetica, Arial, sans-serif"
    fontSize: "13px"
    fontWeight: 500
    lineHeight: 1.25
  eyebrow:
    fontFamily: "ui-monospace, 'SF Mono', Menlo, Consolas, monospace"
    fontSize: "11px"
    fontWeight: 500
    lineHeight: 1
    letterSpacing: "0.09em"
  mono:
    fontFamily: "ui-monospace, 'SF Mono', Menlo, Consolas, monospace"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: 1.45
rounded:
  xs: "3px"
  sm: "5px"
  md: "6px"
  control: "7px"
  lg: "10px"
  xl: "14px"
  full: "999px"
spacing:
  space-2: "4px"
  space-3: "6px"
  space-4: "8px"
  space-6: "12px"
  space-8: "16px"
  space-12: "24px"
  control-sm: "28px"
  control-md: "32px"
  sidebar-w: "248px"
  page-max: "1200px"
components:
  button-primary:
    backgroundColor: "{colors.accent-violet-light}"
    textColor: "#FFFFFF"
    rounded: "{rounded.control}"
    height: "32px"
    padding: "0 12px"
  button-secondary:
    backgroundColor: "{colors.surface-light}"
    textColor: "{colors.text-light}"
    rounded: "{rounded.control}"
    height: "32px"
    padding: "0 12px"
  button-sm:
    height: "28px"
    padding: "0 8px"
  status-chip:
    rounded: "{rounded.full}"
    height: "24px"
  row:
    padding: "12px 16px"
  notice:
    backgroundColor: "{colors.surface-light}"
    rounded: "{rounded.lg}"
    padding: "12px 16px"
---

# Design System: The Curator

> **Not the same document as `H/DESIGN.md`.** The v4.17.0 orchestration folder has a file of the same
> name that is a *design pass* (a proposal for the Setup release). This file, at the repository root,
> is the *design system*: what already exists in the kit and the rules for using it. When they
> disagree, this file wins for style; the owner-approved storyboard wins for what a screen shows.
>
> Written from the real kit (`src/public/next/tokens/*`, `src/public/next/shared/*`, `shell.css`)
> and a walk of the running app (two simulated computers, Simple and Pro, light and dark, 1440 and
> 900 px). Every part named below exists today. **Anything this file does not name is not part of
> the system:** a screen that needs it asks the owner for a new kit part first.
>
> Token values in the frontmatter are the semantic aliases as they resolve today; the CSS custom
> properties in `tokens/*.css` are the source of truth and stay the only thing code reads.

## Overview

**North star: "The quiet instrument."** The Curator is an Operate surface: a person comes to see
where their brains stand and to do one thing. The app answers in a sentence, shows the state as a
shape, and offers at most one next step. Restraint is the brand: a near-neutral shell, one violet
for the one next action, three status tones that always travel with a shape and a word, and a
monospace voice for everything the machine owns (paths, counts, versions, eyebrows).

**Simple by default, Pro adds facts.** Two layouts, one data model. Simple composes an answer;
Pro may add tabs, columns and detail. Nobody has to turn Pro on to finish a task or to learn of a
warning, a cost, a refusal, a confirm or an outcome.

**Pages show, Setup does.** Setup (the right-side panel) is the only place anything is set up,
connected or fixed. Pages show state, and where a need exists they offer one small door into Setup.

**Key characteristics:**
- One kit: seven parts (`format`, `status`, `notice`, `row`, `tabs`, `table`, the `cur-fold` fold)
  plus `object-page` and `verbs`, and the shell's button tiers. No page-private class for a kind of
  thing the kit already draws.
- One pattern per kind of information (see Do's and Don'ts).
- One control per action per screen; one control kind per action app-wide.
- Shape + word + tone for every state; never colour alone.
- Depth from 1 px borders and tonal surfaces, not shadow.

## Colors

A cool near-black / near-white neutral ramp, one brand violet, a status triad, and two identity
families that are never state. Dark is the primary theme; light is full parity (every alias is
redefined under `[data-theme="light"]`, so no component branches on theme).

### Primary
- **Curator Violet** (`--accent`: #7C5AF5 dark, #6538E0 light): the ONE primary action per view,
  the focus ring, links (`--text-link`). Never a data type, never a state.

### Status (always with a shape and a word — `shared/status.js`)
- **Ready teal** (`--status-ok`: #4FD3A4 dark, #14714F light): filled dot.
- **Needs-you amber** (`--status-attn`: #EDBB63 dark, #8A5A12 light): diamond ◆.
- **Working violet** (`--status-work` = accent text): turning ring (still under reduced motion).
- **Off grey** (`--status-off` = `--text-3`): hollow ring. **Unknown**: dashed ring.
- **Failed red** (`--status-err`: #F87F8D dark, #C33345 light): square.

### Identity (not state)
- **Brain accents** (`--brain-you` / `--brain-team` / `--brain-agents`, set by `data-brain` on the
  page): the kicker tile and the active rail item of that brain. Nothing else.
- **Domain identity** (`--id-1 … --id-12`, `tokens/identity.css`): a domain's RECORDED slot, drawn
  as its identity dot (`identitySlotClass(slot)` / `domainIdentityClass(map, slug)`). Never a list
  position, never on a status chip.
- **Page type triad** (cyan entity / green concept / amber summary): data markers only.

### Neutral
- Surfaces `--canvas`, `--surface`, `--surface-raised`, `--surface-sunken`; borders `--border`,
  `--border-subtle`, `--border-strong`; text `--text`, `--text-2`, `--text-3`, `--text-faint`
  (`--text-faint` is NOT for running text). There is no `--text-dim`; use `--text-2`.

**The One Violet Rule.** Violet marks the one next thing on a screen. Two violet buttons on one
screen means one of them is not the next thing.

**The Shape-First Rule.** A state is readable in greyscale: its shape and its word carry it; the
tone is the third, redundant carrier.

## Typography

**Families:** two jobs. A sans for everything a person reads as prose or a label; a mono for
everything the machine owns (paths, slugs, counts, versions, token figures, timestamps, eyebrows).
The design system names Instrument Sans and IBM Plex Mono; the app ships the system stacks in
`tokens/fonts-local.css` (local-first: no request to a font CDN), so the rendered faces are the
platform's sans and mono. Never set a path or a `[[wiki-link]]` in sans; never set body copy in mono.

### Hierarchy (tokens in `tokens/typography.css`, all scaled by `--font-scale`)
- **Page title** (`--type-h1`: 600, 27 px, 1.25, −0.014em): `kit-op-title`, the page's one `<h1>`.
- **Status sentence** (400, 16 px, 1.45, `--text-2`, max 48rem): `kit-op-status`, ONE sentence under the title.
- **Section title** (`--type-h3`: 600, 16 px): a block inside a page.
- **Eyebrow** (`--type-eyebrow`: mono 500, 11 px, uppercase, 0.09em): `cur-eyebrow`, the label over
  a list or band ("NEEDS YOU", "LATEST HANDOFF").
- **Row title** (500, 14 px) and **row meta** (400, 12–13 px, `--text-3`): `kit-row-title`,
  `kit-row-meta`.
- **Body** (`--type-body`: 400, 14 px, 1.45) and **label** (`--type-label`: 500, 13 px).
- **Mono figure** (`--type-mono`: 12 px): every number `shared/format.js` writes.

**The Eleven Pixel Floor.** Functional text (anything a person reads to act) is never below 11 px.

## Layout

- **Shell:** the rail (fixed, left), an optional sidebar (`--sidebar-w` 248 px, the one sidebar
  component, `shared/sidebar.js`), the main column (`--page-max` 1200 px), and the Setup dock on the
  right (docks only when the page keeps ≥ 640 px; otherwise overlays).
- **Rail:** Home · Your brain · Team's brain · Agents' brain, then Setup · Backup · the Pro tile ·
  Light/Dark · Settings. Names come ONLY from `shared/brains.js`.
- **Page anatomy (`shared/object-page.js`):** kicker → title (+ ⓘ) → ONE status sentence → optional
  figure strip → tab strip → body. One primary action in the header, the rest in the `···` menu.
- **Spacing:** a 2 px-based scale (`--space-1` 2 px … `--space-64` 128 px); rows use 12 × 16 px,
  cards and notices 12 × 16 px, sections 24 px apart. Controls are `--control-sm` 28 px (rows,
  sections) and `--control-md` 32 px (headers, drawer footers).
- **Below 900 px** a `table` stacks into label/value cards; nothing scrolls sideways.

## Elevation & Depth

Flat with tonal layering: surfaces step `canvas → surface → surface-raised`, and a 1 px border
separates them. Shadows are reserved for things that float over the page:

- `--shadow-pop` (0 12px 32px −8px + a 1 px border ring): the ⓘ toggletip panel, listbox menus.
- `--shadow-md` / `--shadow-lg`: the Setup overlay, the reader, dialogs.
- Buttons carry the shell's gloss devices (`--gloss-*`, `--elev-2` on hover); nothing else is lifted.

**The Border Not Shadow Rule.** A card on the page is separated by a border and a surface step,
never by a shadow.

## Shapes

- Corners: `--radius-control` 7 px on every control; `--radius-lg` 10 px on cards, notices, drawer
  groups, tables; `--radius-full` on chips, counts and the theme pair.
- Borders: `--border-w` 1 px everywhere; `--border-w-strong` 1.5 px only where the kit already uses it.
- Status shapes are fixed per kind (dot, diamond, ring, dashed ring, square); a new state does not
  get a new shape.

## Components

Each part below is the ONE way to draw its kind of thing. File = the module that owns the markup.

### Buttons — `shared/button.js` on the shell's tiers (`shell.css .btn-*`)
Four kinds, two sizes, one rule each.
- **primary** (`.btn-primary`, violet fill): the one next thing on the view. **secondary**
  (`.btn-secondary`, raised surface + control edge): every other action. **destructive**
  (`.btn-danger`, red outline) opens a confirm; the solid red face exists only inside that confirm.
  **quiet** (`.btn-ghost`): Cancel / Close / dismiss only.
- Sizes: `md` 32 px (headers, drawer footers), `sm` 28 px (`.btn-xs`: rows, sections).
- **paid** modifier: the price is ON the button (`[✦ Send 23 · ≈ $0.015–$0.086]`); a paid button
  without a readable price throws.
- **iconButton**: square, quiet; its label is its accessible name (the one "open ›" chevron).
- **linkButton** (`kit-link`): only navigates ("Turn on Pro ›", "Open Backup ›").
- **infoTip** (`kit-tip`): the ⓘ toggletip, ≤ 3 sentences, floats; the one disclosure for an explanation.

### Status — `shared/status.js`
- `statusChip(kind)` (`kit-chip`): six kinds, closed words (Ready · Nothing new / Needs you /
  Working / Not connected · Off / Unknown / Failed); count form "21 to review".
- `marker(kind, {word})` (`kit-mark`): the same shapes inline, with the closed `MARKER_WORDS`
  list (adds the `waiting` kind). An off-list word throws in tests and degrades to a neutral
  "unknown" mark in the running app (`data-vocab-fault`).

### Notice — `shared/notice.js` (`kit-notice`)
tone `info | attention | error` · a title of ≤ 12 words · one optional line · ≤ 2 actions · an
optional "Why?" through the ⓘ. Error is `role="alert"`, the others `role="status"`. Never Pro-only.

### Row — `shared/row.js` (`kit-row`)
Icon tile or identity dot · title · ONE meta line · one status · at most one action · a chevron when
the row opens. The whole row is the target (the title's own button stretched over the row).

### Drawer group — `shared/drawer.js` (`kit-drawer-grp`)
The row's form inside a drawer or Setup: an eyebrow label over lines of mark · title · quiet sub ·
≤ 1 action. `drawerChecks()` for pure checks with no action.

### Needs you — `shared/bands.js needsHome()` (`kit-home-need`)
One problem · its reason · ONE fix · › to its drawer. The fix is the door into Setup ("Fix in
Setup") or the run itself ("Back up now").

### Tabs and segmented — `shared/tabs.js`
`tabs()` (`kit-tab`) switches panels; a Pro tab is absent (not hidden) while Pro is off.
`segmented()` (`kit-seg`) picks one of 2–4 values of ONE setting. Five or more → listbox.

### Listbox — `shared/listbox.js` (`lb`)
A value setting with more than four choices, and the page's `···` menu.

### Table — `shared/table.js` (`kit-table`)
Records to compare (Pro's full detail). Sortable heads, Pro columns, stacks below 900 px. Cells hold
text, figures from `format.js`, or kit markup (a chip).

### Fold — `shared/section.js renderFoldRow()` (`cur-fold`)
"N more" that opens in place. The one disclosure for more of the same list.

### Page — `shared/object-page.js` (`kit-op`) and `shared/bands.js pageBands()`
The page header and the five-band page (brain tile + kicker, title, status sentence, strip, tabs).
One primary per page is enforced by `pageBands`.

### Figures and words — `shared/format.js`, `shared/verbs.js`, `shared/words.js`
Every size (÷ 1024), count, token estimate (≈), age and price is written by `format.js`. Every
action's name comes from `verbs.js`; every product word from `words.js`.

### The six design rules (views)
One overview card (`renderOverview`), one heading rule, the step-body rule, the monitor
(`renderMonitor`), continuity by identity (recorded slot), the depth bar (`renderDepthCell`).

### Setup panel — `views/setup/` (the one place that does)
Head ("Setup · N of M ready", still ring), sections (`su-sec`) whose head reads like a row
(`kit-row-title` + `kit-row-meta`), items as drawer-group lines, choice cards (`su-card`, one choice),
option list (`su-pick`, a long list or several picks), steps rail (`stepsRail`, ≤ 3 steps) with
`su-acts-main` (primary Continue, quiet Back), outcome line (`su-outcome`), field (`cn-field`).

## Do's and Don'ts

### Do: one pattern per kind of information (STYLE-AUDIT §3)

| Kind | On a page | In Setup / a drawer |
|---|---|---|
| A list of items, each with a state and ≤ 1 action | **row** (`kit-row`; state in the meta line, drawer behind the chevron) | **drawer group** line (mark · title · sub · ≤ 1 action); `drawerChecks` only for a pure check |
| A problem with one fix | **Needs you** (`kit-home-need`), one fix: "Fix in Setup" or the run itself | the same item as a drawer-group line with ◆ "Needs you" and its one action — no separate problem box |
| A choice between options | none — choices live in Setup | **choice cards** (`su-card`, one choice, 2–4 options); **option list** (`su-pick` + `su-opt`, radio or `cur-check`) for a long list or several picks |
| A value setting | **listbox** (`lb`), or **segmented** for 2–4 values | listbox |
| A step-by-step flow | none — flows live in Setup | **steps rail** + `su-acts-main`, at most 3 steps |
| A section or summary that opens | row with chevron → drawer | Setup section (`su-sec`), its head = row title + meta |
| "N more" | **fold** (`cur-fold`) | fold |
| An outcome | the need disappears; a **notice** only when it must be said | `su-outcome` (mark + sentence) |
| A text field | — | `cn-field` (label · input · hint) |
| A state | **status chip / marker**, closed words | the same |
| Something to know on this page | **notice** (≤ 2 actions) | notice |
| Records to compare (Pro) | **table** | table in a drawer |

- **Do** draw a page's list with `row()` and a drawer's or Setup's list with `drawerGroup()` — the
  split is by container, never a third look.
- **Do** give every kind of action ONE control kind, app-wide (the verb→kind map below), and the
  same kind in Simple and Pro.
- **Do** name actions from `verbs.js` and words from `words.js`; one word per state: "Needs you"
  (Setup included); a fresh install reads "Not yet" + "Next: …".
- **Do** say a state once per screen: the status sentence summarises, the list itemises, the rail
  badge counts — never a second sentence that restates the first.
- **Do** keep Simple the default: Simple composes an answer, Pro adds facts (tables, per-file and
  per-computer detail, paths, timings). A non-default Pro setting is said in Simple.
- **Do** put the price on the button that spends it, and say every warning, cost, refusal,
  confirm and outcome in Simple.
- **Do** write every figure with `format.js` (sizes ÷ 1024, "≈" on estimates).

### Do: the verb → control-kind map (from CONSISTENCY-AUDIT-FABLE §1; to be made closed in `verbs.js` by guard G2)

| Verb / action | Control | Size |
|---|---|---|
| The one next thing on a view (e.g. Send 23, Ask, Repair N pages) | `button` primary (paid modifier if it spends) | md in a header, sm in a row/section |
| Fix in Setup (a page's door for a need) | `button` secondary | sm |
| Back up now | `button` secondary (primary only where it is the page's one next thing: Backup) | sm in a row, md in a header |
| Check again | `button` secondary | sm, in the section head |
| Connect ‹harness› / Connect / Add / Rename / Copy … | `button` secondary (+ icon for Copy) | sm in rows, md in drawer footers |
| Disconnect / Delete / Remove | `button` destructive (outline) → confirm with the solid face | sm / md |
| Cancel / Close / Not now / Dismiss | `button` quiet | md |
| Open › (a row or card opens) | the row's stretched target, or `iconButton` chevron | — |
| Turn on Pro ›, Open ‹page› ›, a link out ↗ | `linkButton` (`kit-link`) | — |
| Explain (ⓘ, "Why?") | `infoTip` | — |
| Pick a value | `segmented` (2–4) or `listbox` (5+) | — |

### Don't

- **Don't** add a class or a style outside the kit: no page-private class for a kind the kit
  draws, no inline `style=`, no raw `<button>` without a kit kind, no view CSS that sets a control's
  height, padding or font.
- **Don't** put two controls for one action on one screen (one door per drawer; one "Back up now";
  one Close), and don't draw the same action as two different controls in two places.
- **Don't** set up, connect or fix anywhere but Setup: no setup grid, drawer, wizard or installer on a
  page. A page offers one small "Fix in Setup" door.
- **Don't** draw a second look for choice cards (`tb-door`, the Backup decision cards retire), a
  second fold (`<details>`, "show more" text buttons), a second chip family (`provider-pill`,
  `tx-badge`, private `*-chip`), or a second notice (inline-styled banners).
- **Don't** use colour alone for a state, an identity colour on a chip, or a domain's list position
  for its colour.
- **Don't** hide a warning, cost, refusal, confirm or outcome behind Pro, a chevron or a fold.
- **Don't** make a Simple and a Pro form of one action differ in kind (Simple "Add key" and Pro "Add
  key" are the same button).
- **Don't** make an identity claim about another vendor's agent in any text an agent reads.
- **Don't** set functional text below 11 px, running text in `--text-faint`, or a line of prose wider
  than `--prose-max` (68ch).
- **Don't** use a retired word. `shared/words.js RETIRED_WORDS` is the list (among them: Sync /
  Push / Pull, Ingest, Chat, wiki as "your wiki", Memory, MCP bridge, machine, token as a bare
  word, Standing brief, Foundational documents, journal, mirror, collective, cohort, Setup guide,
  Getting started), plus `RETIRED_AGENTS_WORDS` on Agents' brain screens, plus "this Mac" and a
  bare "Connect an agent" (guard G8). And "To do" is retired in Setup (owner, 2026-12-12).
- **Don't** invent a seventh status kind or an off-list status word; add it to `status.js` with the
  owner's approval or use the closest existing one.
