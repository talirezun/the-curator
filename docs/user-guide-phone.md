# User guide: your brain on your phone (Claude & ChatGPT)

Chapter 15c of the [user guide](user-guide.md), moved here unchanged.

---

## 15c. Your brain on your phone (Claude & ChatGPT)

*(v4.21.0; saving in v4.25.0)* **Claude and ChatGPT on your phone and on the web can read your brain, and save to it once you switch saving on.** (In Setup it is the row **Claude & ChatGPT**, with the line *on your phone and the web* under it. It was named “Phone & web” until v4.21.0.) You open the Claude app on your phone, or claude.ai or chatgpt.com in a browser, and ask: *"What does my brain say about pricing?"* or *"Where did we leave the website project?"*. The answer comes from your own pages and your own projects.

Until v4.21.0 this was not possible: The Curator runs on your computer, and a website or a phone cannot start a program there. A small server of your own closes that gap: it runs on your own free Cloudflare account and reads the copy of your brain that [Backup](#15-backup-across-computers) already keeps on GitHub.

```
 Claude or ChatGPT  (your phone, or claude.ai / chatgpt.com)
        │  asks a question, signed in with a pairing code
        ▼
 Your server  on YOUR free Cloudflare account
   https://curator-xxxxxx.<your-name>.workers.dev/mcp
        │  reads it (a GitHub token that can only read);
        │  saves wait on your server
        ▼
 Your private Backup repository on GitHub
   your domains, as Backup sends them
   + a hidden branch "curator-cloud": a search index The Curator makes after each backup
        ▲
        │  Back up now (or automatic backup);
        │  only Back up now fetches saves
 The Curator on your computer  (Setup › Agents › Claude & ChatGPT)
```

**Four things to know before you start:**

- **It reads by default; saving is opt-in.** By default Claude and ChatGPT only read. In **Setup › Claude & ChatGPT** you can switch **May save** on for **Claude**, for **ChatGPT**, or for both: the app can then add to brains you started from the phone or web and leave notes in your projects, while brains made on your computer stay read-only. See [Saving from your phone](#saving-from-your-phone).
- **It reads your last backup, not your computer.** Your computer can be off. The phone sees your brain as of your last backup, and every answer says so: *"as of backup 10:42 on 20 Dec 2026, from Studio Mac"*. What you changed after that backup is not there yet.
- **Nothing of yours passes through us.** Your pages travel only between your GitHub, your Cloudflare account and the AI you ask (Anthropic or OpenAI). The Curator's maker runs no server and sees nothing.
- **You need Backup first.** Your server reads the copy Backup keeps on GitHub. If Backup is not ready, a note stands above step 1, for example *Your Backup is not on GitHub yet.*, with one button, **Open Backup** ([§15](#15-backup-across-computers)). Put Backup on GitHub and back up once, then come back.

### What it costs

| What | Cost |
|---|---|
| A Cloudflare account | Free. Sign up with an email address; the free plan needs no card |
| Your server on it | Free, on Cloudflare's free plan |
| A GitHub token that can only read your Backup repository | Free. You make it on GitHub in one minute |
| Your time | About 10 minutes, once |
| Claude or ChatGPT | The plan you already have. Adding your own server (a "custom connector") is something Claude and ChatGPT decide per plan, see [step 4](#step-4-add-it-to-an-app) |

The Curator's maker charges nothing and hosts nothing.

**One thing to know about the free plan: speed.** Cloudflare's free plan gives your server only a few thousandths of a second of computing time per question. A server that has been idle starts cold, and a cold start is the slowest case. On a small or medium brain this is fine. On a very large brain (thousands of pages in many domains) Cloudflare can now and then refuse one question with **Error 1102** (the server used more computing time than the free plan allows). Ask again: the second try usually works, because the server is then warm. If it keeps happening, the remedy is Cloudflare's **Workers Paid** plan (a few dollars a month, set on Cloudflare, nothing to change in The Curator). Nothing is lost and nothing is shown to anyone else when this happens.

### Where to find it

Open **Setup** (the bottom entry of the rail). In the **Agents** block, the last row is **Claude & ChatGPT** (with a small phone sign). It has an empty ring until you set it up (*Not set up*): it is optional, so it is never counted in *Setup · N left* and never asks for you on Home.

There are two more ways in:
- Under the list of agent harnesses (an agent harness is the app an AI agent runs in, such as Claude Code), the line *Claude or ChatGPT on your phone or the web?* has **Set up Claude & ChatGPT**.
- On **Home** (with **Pro** on), the map **How your knowledge moves** has a **Claude & ChatGPT** place under *Elsewhere*. Press it to open the same flow. Without Backup it says *Set up Backup first*.

The flow has **four steps** on a steps rail at its top: **What it reads · GitHub token · Cloudflare · Add to an app**. Steps 3 and 4 each draw one live picture that follows the work as it happens. In steps 2 and 3, **Back** at the top returns one step: your ticks stay, and a token you pasted is cleared, so it is never kept on the screen.

### Step 1: What it reads

![Step 1: your domains, all ticked](images/curator-phone-1-what-it-reads.png)

*(Invented data.)*

1. Read the first line: *Claude and ChatGPT on your phone and the web read your brain, through a small server on your own free Cloudflare account. They save nothing until you switch it on here.*
2. Your domains are listed, **all ticked**. **Untick** each domain your phone must not read. An unticked domain is left out of everything the server holds: no page, no project, not even its name. (A brain you started from the phone and untick later stays known to your server by its name, as closed.)
3. *Shared Brain copies are never included.* A Shared Brain's read-only copy is never on your phone, whatever you tick.
4. Press **Continue**. With nothing ticked the button waits and says *Tick at least one domain.*

### Step 2: A GitHub token that can only read

![Step 2: the GitHub token, filled in for you](images/curator-phone-2-github-token.png)

Your server needs to read your Backup repository on GitHub, so it needs a GitHub token. This one can **only read**, and only your Backup repository. It is kept in **Setup › GitHub access** as the row **Claude & ChatGPT** (with every other GitHub token, [§5](#github-access)).

1. **Open GitHub.** Press **Create the token on GitHub**. GitHub's own page *New fine-grained personal access token* opens, already filled in:
   - **Token name:** *The Curator Claude and ChatGPT*
   - **Resource owner:** the account that owns your Backup repository
   - **Expiration:** 365 days
   - **Repository permissions › Contents:** *Read-only* (GitHub adds *Metadata: Read-only* by itself)

   The step shows the same as ticks: *Filled in for you: owner …, only reads, lasts one year.* The ⓘ beside the step's first line opens a small drawing of GitHub's page with the buttons you press, numbered.
2. **On GitHub, pick this repository.** Under **Repository access**, choose **Only select repositories** and pick your Backup repository (the step names it, for example *my-knowledge*). Then press **Generate token** at the foot of GitHub's page, and **copy** the token GitHub shows (it starts with `github_pat_`). GitHub shows it only once.
3. **Paste it here.** Paste it into the field in The Curator. It is checked with GitHub at once: you see *Opens my-knowledge* and how long it works (*Works until 20 Dec 2027*). It is checked before it is saved, and never shown again.
4. Press **Save and continue**.

**Already have one?** If a working Claude & ChatGPT token is already saved (for example you set it up before and removed only the server), the step says *Saved in GitHub access as "Claude & ChatGPT"* with its end date, and **Continue**.

**If the check says no:**

| What you see | What to do |
|---|---|
| *That doesn't look like a whole GitHub token* | Copy it again on GitHub: the whole line, starting with `github_pat_`, and paste it again |
| *GitHub doesn't know this token* | Copy the whole token. If you closed GitHub's page before copying, create a new one |
| *It cannot open my-knowledge* | On GitHub, open the token, pick your Backup repository under *Only select repositories* and press **Update**; then paste the token here again. In an organization, an owner may have to approve the token first |
| *GitHub could not be reached* or *GitHub asks to wait a little* | Check your internet connection, wait a moment, then paste the token again |

### Step 3: Your free Cloudflare account

![The paste step with the tick Keep it on this computer (shown here while updating; setting up, the button says Create my server)](images/curator-phone-3-cloudflare.png)

The Curator creates your server on your own Cloudflare account. For that it needs a Cloudflare token. Under the field where you paste it stands a tick, **Keep it on this computer**, already ticked: then your next server update is one press. Whoever got hold of that file could change your server and the other Workers in that Cloudflare account, so if you run other things there, make a Cloudflare account of its own for The Curator. Untick it and the token is used once and forgotten.

**No Cloudflare account yet?** Press **Sign up free (email only)** in the step. Cloudflare's sign-up page opens: give an email address and a password, confirm the email Cloudflare sends you, then come back to The Curator.

**Never used Workers there?** Press **Open Workers & Pages** in the step once and choose your workers.dev name: your server's address ends in it. Do this before you make the token.

1. **Open Cloudflare.** Press **Create the Cloudflare token**. Cloudflare's page *Create Custom Token* opens with everything filled in. The step shows the same as ticks: *Filled in for you: Workers Scripts · Edit, Workers KV Storage · Edit, Account Settings · Read, name The Curator - Claude and ChatGPT.* (Cloudflare asks you to sign in first if you are not signed in.) The ⓘ opens a drawing of Cloudflare's page with the buttons you press.
2. **On Cloudflare, you do:** press **Continue to summary**, then **Create Token**, then **Copy**. Cloudflare shows the token only once.
3. **Paste it here.** Paste it into the field. The Curator checks at once that it looks like a whole Cloudflare token (*That doesn't look like a Cloudflare token…* when it does not; copy the whole line again). It is checked with Cloudflare when you press the button, and never shown again.
4. Press **Create my server**, and watch it being built. The picture shows **This computer**, **Your Cloudflare** and **GitHub**, and a thing moves only while that step really runs:
   - your computer sends the Cloudflare token, and Cloudflare checks it and finds your account;
   - your Cloudflare fills from the bottom up: **Sign-ins**, **Server**, **Keys**, **Address**;
   - your new server is asked if it is there. A new address can take a minute or two: the page then says *Cloudflare needs a minute or two for a new address* and how often it has asked. While Cloudflare is still switching over, it says so, and that nothing is wrong;
   - the copy your phone reads goes to GitHub.

One line under the picture always says what is happening now, for example *Sending your server to Cloudflare…*. Under it stands *It stays on this computer, for updates in one press* (or *It is used once and not kept* if you took the tick out). You may close Setup meanwhile: the work goes on, and opening the row shows it again.

When the line says **Your server answers · Next: add it to Claude or ChatGPT.**, the token field is empty again. Press **Continue**.

**If a step fails**, the picture stops at that place and says why, with one button: **Create a new Cloudflare token**, **Try again**, **Check again** (the server does not answer yet) or **Send it again** (only the copy is missing; **Continue** is there too, and nothing is lost).

**What the three permissions are for:** *Workers Scripts · Edit* lets The Curator send your server (and later update or delete it); *Workers KV Storage · Edit* creates the small storage your server keeps sign-ins in; *Account Settings · Read* finds your account and your workers.dev address. Nothing else on your Cloudflare account is touched.

**If it stops:**

| What you see | What to do |
|---|---|
| *This token reaches more than one Cloudflare account* | The step lists your accounts. Press the one your server should live on, then try again |
| *Your Cloudflare account has no workers.dev address yet* | Press **Open Workers & Pages**, choose your workers.dev name once, come back and press **Try again** |
| *This Cloudflare token is missing a permission The Curator needs* | Create the token again with **Create the Cloudflare token**: the link fills in all three |
| *This token reaches no Cloudflare account* | Create it again and leave *Account Resources* on *All accounts* |
| *Cloudflare did not accept this token* / *…is switched off or has ended* | Create a new token and paste it |
| *Your Cloudflare account has reached a limit of the free plan* | In Cloudflare, delete a Worker or a KV namespace you no longer use, then press again |
| *Cloudflare asked us to slow down* / *had a problem on its side* | Wait a minute (or a few), then press again |
| *Cloudflare could not be reached* | Check this computer's internet connection and press again |
| *This copy of The Curator is incomplete: the server it should send is missing* | Version 4.21.0 of the Mac and Windows apps had this fault. Update to 4.21.1 or newer (Settings › General › *Check for updates*). On a newer version, download the app again from the [latest release](https://github.com/talirezun/the-curator/releases/latest) and install it over the old copy: your pages, keys and settings stay. Then press **Try again** |
| *Too many sign-ins were started today* (later, after set-up) | Your server takes 30 new sign-ins a day, so a stranger cannot use up Cloudflare's free daily limit. In The Curator press **Show a code**: that opens them again at once. Then start again in Claude or ChatGPT. Apps already signed in keep working |
| *Your server does not answer yet* | A new workers.dev address can take a minute or two. Press **Check again** |
| *Your new server was sent, and Cloudflare has not switched over to it yet* | Nothing is wrong. Wait a few minutes, then press **Check again**: it only asks, sends nothing and needs no new token. If you close the page, opening it again asks by itself |
| *Your server answers, but GitHub does not have everything yet* | Press **Send it again**, or **Continue**: the next **Back up now** sends the copy |

If anything fails before the server answers, The Curator takes back what that press made on Cloudflare, so nothing half-made is left behind.

### Step 4: Add it to an app

Step 4 is a picture: **Claude** on the left, **your server** in the middle, **ChatGPT** on the right. **Press the app you want.** Only that app's three steps open. Add one, or both: one after the other.

You add your server **once, on the web**, on this computer. Then it is on your phone too.

**The server's name is My Curator Cloud MCP** (the connection on your computer stays **My Curator**). Claude takes the name from the server by itself. ChatGPT asks you for it, so the name with **Copy** stands in ChatGPT's steps only.

**One code signs in one app.** Claude and ChatGPT each need their own pairing code. Sign one in before you ask for the next code. A code works once.

**Claude** (claude.ai): press **Claude** in the picture, then:

1. **Settings › Connectors › Add custom connector.** Press **Open claude.ai** (it opens the connector settings), then **Add custom connector**. (On some accounts the menu is called **Customize › Connectors**.)
2. **Paste the address.** Press **Copy** beside **Address** and paste it as the **Server URL**, then press **Add** and **Connect**. Claude reads the name, *My Curator Cloud MCP*, from your server. **Leave the sign-in on OAuth.** **Never choose No sign-in**: your server answers only an app that signed in with a pairing code. *“This connector isn’t verified by Anthropic”* is expected: the server is your own.
3. **Type the code it asks for.** A sign-in page from **your own server** opens, for example **Connect Claude to My Curator Cloud MCP**; it says *Claude asks to read your Curator brain. It can save only if you switch that on in The Curator, under Setup, Claude & ChatGPT.* Back in The Curator press **Show a code for Claude**: a code of 8 digits appears, for example **4821 7730**, with **Copy**, and *It works once, until 10:52.* Type it on the sign-in page and press **Allow**.
4. **Come back to The Curator.** It asks your server, and the picture says **Claude is signed in**. If you signed in on another device, press **Check again**.

<!-- SCREENSHOT: curator-phone-claude-form.png — the claude.ai "Add custom connector" form with the Address pasted, Sign-in method OAuth (Detected) -->
<!-- SCREENSHOT: curator-phone-signin.png — your server's sign-in page asking for the pairing code, with Allow -->

Claude now lists **My Curator Cloud MCP** among your connectors.

**ChatGPT** (chatgpt.com, on the web): press **ChatGPT** in the picture, then:

1. **Settings › Plugins › Add custom MCP server.** Press **Open chatgpt.com** and find it there.
2. **Paste both.** **Name:** press **Copy** beside **Name** and paste (*My Curator Cloud MCP*). **Connection:** **Server URL**, and paste the **Address**. **Authentication:** leave it on **OAuth**. Tick **I understand…**, then press **Create as a plugin**.
3. **Type the code it asks for.** The same kind of sign-in page from your own server opens. Press **Show a code for ChatGPT** (a new code: Claude's was used up), type it and press **Allow**.
4. **Come back to The Curator**, and the picture says **ChatGPT is signed in**.

<!-- SCREENSHOT: curator-phone-chatgpt-form.png — the chatgpt.com "Add custom MCP server" form, Authentication OAuth, I understand ticked -->

If you do not see **Add custom MCP server**, your ChatGPT plan does not offer it: OpenAI decides that per plan. Claude works the same way on its own plans.

**On your phone there is nothing to do.** A connector added on the web is on your phone too, in the Claude app or the ChatGPT app signed in to the same account. Open a new chat on the phone and ask.

**Calm, expected messages:**
- On the phone, each tool may say **Needs approval** the first time Claude wants to use it. Press allow. In the connector's settings you can set a tool to always allow; read tools only read, and if you switch **May save** on for the app, save tools can add to brains started from the phone or web and leave project notes.

<!-- SCREENSHOT: curator-phone-on-phone.png — an answer in the Claude phone app that ends "as of backup HH:MM" -->

**Not now?** **Do this later** keeps everything: your server is ready, and opening the row goes on here. When at least one app is in, the button reads **Done**, and Setup says *Claude & ChatGPT is connected.*

**“Signed in”** means the app has signed in once. If you remove the connector in Claude or ChatGPT, your server is not told; **Sign out every app** (below) clears it. When you ask something there, the picture says *… asked, and your server answered*. If it says *Which app has signed in is not known*, your server has an older version: [update it](#once-it-is-set-up-the-row-in-setup).

**An app added before v4.22.0** keeps the name it was added with (*My Curator*). That is only a label and it works the same. To see the new name, rename it in the app, or remove it and add it again.

**The pairing code, in detail.** The code comes from your own server and is shown only in The Curator, on the computer that set Claude & ChatGPT up. It works **once** and for **10 minutes**; after that press **Show a new code**. After **5 wrong tries** that sign-in page is used up: *Too many wrong codes. Show a new code in The Curator.* Nothing is locked and there is no waiting: a new code works on the same page. You need a code each time you add your server to another app or account, and after **Sign out every app**. An app that has signed in stays signed in; one that has asked nothing for about two months, or after a year in any case, asks for a new code.

<a id="step-5-checking"></a>

### Using it

Open a new chat in Claude or ChatGPT, on the web or on your phone, and ask in your own words:

- *"Use My Curator Cloud MCP: list my domains."*
- *"What does my brain say about the EU AI Act?"*
- *"Search my research domain for battery chemistry."*
- *"Where did we leave the website project?"* (it reads the project's brief and its latest handoff)

If Claude does not use it by itself, say *"Use My Curator Cloud MCP"* in the question, or check that it is switched on for the chat in Claude's connector menu.

**Every answer says how fresh it is:** *"My Curator Cloud MCP, on your phone and the web, read only, as of backup 10:42 on 20 Dec 2026, 2 days ago, from Studio Mac: changes made after that backup are not here yet."* (Once you switch **May save** on for the app you ask, *read only,* is left out.) The time is in your computer's time zone.

**Sometimes an answer names two times.** Handoffs can reach GitHub sooner than your pages, when your computers [keep each other in step](user-guide.md#the-fast-lane-keep-your-computers-in-step-v4180). Then the answer says both: *pages as of …; handoffs as of …*, and a new page that is not there yet may still be named in a newer handoff. **Back up now** on the computer that wrote the pages brings them.

**What it can do, and what it cannot:**

| It can | It cannot |
|---|---|
| List your domains, search one domain or all of them, read a page, its summary, the pages that link to it and its neighbours, your tags and the shape of a domain | Add to brains made on your computer, repair, merge or delete anything (when **May save** is on for Claude or ChatGPT, it can add to brains started from the phone or web) |
| List your projects and read a project's context: the brief, the latest handoff and the list of its documents (without their text) | Save a handoff, a brief or a document directly to your computer (when **May save** is on for Claude or ChatGPT, it can leave notes in your projects and write a plan for a project started there; **Back up now** brings them home) |
| ChatGPT also gets **search** and **fetch**, the shape OpenAI asks for. A result links to the page in your Backup repository on GitHub, which only you can open | Read the original file behind a summary (originals are never backed up) |
| | Run Health or a duplicate scan (they cost AI money and read whole pages) |
| | Read a Shared Brain's copy, a domain you unticked, or another person's Team branch |
| | See what changed since your last backup |

These read tools have the same names, words and answers as on your computer, so an answer from your phone matches the one an agent harness gets at home. A few limits keep each question inside Cloudflare's free plan: a search may ask for at most 50 results (20 per domain when it searches every domain), and a question that would need too much of your brain at once is refused with a plain sentence such as *Ask a narrower question (one domain, fewer results, depth 1)*.

**Refusals on the phone, and their fixes.** Claude or ChatGPT passes on your server's own sentence:

| It says | What to do |
|---|---|
| *Your brain is not on your phone yet: The Curator publishes it after the next backup…* | On your computer press **Back up now** (it sends the index when it is behind), or press **Change** beside **Reads** and then **Save and send the index**; then ask again |
| *GitHub refused the token your server reads with: it has ended or was removed.* | In The Curator, **Setup › GitHub access › Claude & ChatGPT**, **Replace…** the token. The new one is sent to your server at once; no Cloudflare token is needed |
| *The token your server reads with cannot see your Backup repository.* | Same row: check that the token includes your Backup repository |
| *Your phone copy was made by a newer Curator than this server reads.* | In The Curator, **Setup › Claude & ChatGPT**, press **Update my server** |
| *Your phone copy was made by an older Curator than this server reads.* | After an update of The Curator changes the index format, back up once from a computer with the newest Curator (**Back up now**); the index is then rebuilt. If it was your server that is older, press **Update my server** there instead |
| Cloudflare shows **Error 1102** (a cold server on a very large brain on the free plan) | Ask again; if it keeps happening, move your Cloudflare account to **Workers Paid** |
| *GitHub asked your server to slow down* / *GitHub did not answer your server* | Wait a minute and ask again |
| *… is answered by The Curator on the owner's computer only. Ask again without it.* | The AI asked for an option only your computer answers; ask again in simpler words, or on your computer |
| *Domain "…" is not available here.* | You unticked it in step 1, or it is a Shared Brain copy |
| *Too many wrong codes. Show a new code in The Curator.* (on the sign-in page) | Press **Show a code** in The Curator and type the new one on the same page |
| *Sign-in is closed for today* (on the sign-in page) | Press **Show a code** in The Curator: that opens sign-ins again at once. Then start again in the app |

### Saving from your phone

*(v4.25.0)* Once your server is set up, you can let **Claude** and **ChatGPT** save from your phone or the web. They can keep notes, plans, pages and new brains. A save waits on your own Cloudflare server until you press **Back up now** on your computer. If you do not switch saving on, nothing changes.

A **note** here means a handoff: a short report of where a piece of work stands. In a project you started on the phone it is that project's work. In a project you have at home it is **an idea**: it stands on the project's page, and no agent gets it until you give it one ([An idea from your phone](#an-idea-from-your-phone-v4260)).

#### 1. A first example

You are on the train. You have an idea for a wedding. You ask Claude on your phone: *"Start a project called Wedding season and keep these notes."* Claude saves them on your server. In the evening you open The Curator and press **Back up now**. The save comes home. You now have a new brain and a project called *Wedding season* on your computer.

The whole way, in order:

1. You switch saving on once (step 2 below).
2. You ask Claude or ChatGPT to save something.
3. The save waits on your server.
4. You press **Back up now** on your computer.
5. You press **Look** and see what came in.

#### 2. Switch saving on in Setup

For example, you want Claude to be able to save before a weekend away.

1. Open **Setup › Claude & ChatGPT**. Between **Apps** and **Reads** stands **May save**. While Setup checks your server it says *Asking your server…*. **Waiting** appears under it when a save waits, a switch is on, or your server's state is **Not known**.
2. Under **May save** switch on **Claude**, **ChatGPT**, or both: each has its own switch. Under the switches stands: *They add to brains you start there, and leave notes in your projects. Brains made on your computer they can read, but not add to. Your scheduled tasks can then save too.*
3. The first time, if you use more than one computer, a notice says **Update The Curator on all your computers first**. It names your other computers and says *If an older version there removes this server, saves that wait are lost.* Update them all on the same day, then press **Turn on for Claude** (or **Turn on for ChatGPT**), or press **Not now**. With only one computer, it turns on at once.

**If the switch does not turn on,** a line under it says why: *Your server did not change it. Press again.* or *Your server does not know the names of your brains yet. Press Back up now, then switch it on.* If a backup is running, the switch still changes, and the line says *A Backup is running; the index goes with your next Back up now.*

**If Claude or ChatGPT still says it is “read-only”.** The app keeps the list of tools it read when you added it. After **Update my server** and **May save** it has to load the new list once. While a switch is on and that app is signed in, Setup shows the row **Read-only?**: *If an app still says so, it needs the new tools once.* Press **Show me how** for these steps; **Back** returns to the list. The Curator cannot see whether an app has loaded the new tools, so the row stays even when all is well. Restarting the phone app does not help.

- **Claude:** on claude.ai open **Settings › Connectors › My Curator Cloud MCP**. Press **Disconnect**, then **Connect**. In The Curator press **Show a code** (it is in the third step there), type the code and press **Allow**. Then start a new chat.
- **ChatGPT:** on chatgpt.com open the page of **My Curator Cloud MCP**, then **Settings › Manage app › Refresh tools**. Start a new chat. Disconnecting and connecting again was not enough there. If it still does not save, look at **Permission** in the same settings: in our test it stood on *Allow all tools* when saving worked, and the default is *Allow low-risk tools*. Whether that made a difference is not known.

**Switching it off** stops new saves. What already waits still comes home with your next **Back up now**.

**What Waiting shows.** For example **7 saves**, *The oldest from yesterday 21:34. Back up now brings them home.* Or **1 save**, *From today 08:05. Back up now brings it home.* Or **No saves**. If another computer already fetched saves, it says *‹Computer› fetched some. Open The Curator there and press Back up now.*

**Not known.** The Curator never guesses a number.

- If your server is older than this Curator, **May save** is not shown, and the card **Your server has a newer version** stands above the list until you update it.
- On a computer that does not show the pairing codes, **May save** and **Waiting** say **Not known**: *Press Update my server above; then you can switch it on here.* when an update is offered, *Press Show codes here instead below, or open The Curator on the computer that shows the codes.* when **Show codes here instead** is on the page, or *Only the computer that shows the pairing codes can ask.* otherwise (for example while the server is still being asked, or when it is newer than this copy of The Curator).
- If your server used up Cloudflare's free limit for the day, both say **Not known**, with *Your server has used up today’s free limit. Nothing is lost. It wakes at ‹time›.*
- If your server does not answer, both say **Not known**. **Waiting** adds *When last asked: N.* when The Curator knew a number before. Press **Check again**.

#### 3. Saving from the phone

Ask in your own words, in Claude or ChatGPT on your phone or the web. For example:

- *"Start a new project called Wedding season, with this plan."* This makes a new brain and a project of the same name.
- *"Add a page about the florist to Wedding season."* Pages go only into brains started from the phone or web.
- *"Change the brief of Wedding season."* This also works only for a project started there.
- *"I have an idea for the website project: …"* An idea can also go into a project you already have at home.

Your scheduled tasks can save too.

**For a note in a project you already have:** its brain must be ticked under **Reads**, and your last **Back up now** must have happened after you made or ticked it. A Team project and a copy of a Shared Brain take no notes. If you deleted a brain, then restored it or made a new one with the same name, tick it again under **Reads** on a computer with the new Curator. A tick on a computer that still has v4.24.1 does not open it. If a project is orchestrated (one agent plans and others build), a report on a task is kept only when the plan gives that task to that app in the cloud, to build or to review. The rest of the note is kept.

**What is saved is checked first.** The app gets a plain refusal, and nothing is saved, when a text holds a password or a key, or is too large. There is no preview on the server, so ask the app to show you the text before it saves.

**Limits, so nothing runs away:**

| | At most |
|---|---|
| Saves from one app in one day | 200 |
| New projects from one app in one day | 5 |
| Saves waiting on your server | 2,000 saves or 20 MB |
| Pages in one save | 10, with the summary, 50 KB each (and 128 KB for the whole save) |
| A brief | about 32 KB |
| A note | about 40 KB |
| A new project's name | 60 characters |

If a brain with the name you asked for is already at home, the new one gets a number, for example `wedding-season-2`. If you already started a project of that name from the phone, nothing new is started.

While saves wait, the app on your phone can already read them. They are marked as newer than your last backup.

**The automatic backup does not fetch saves.** They wait on your server until you press **Back up now**.

#### 4. Back up now

**Which computer:** saves come home on the computer that shows the pairing codes. That is the one where you set Claude & ChatGPT up, or the one where you last pressed **Update my server** or **Show codes here instead**. **Back up now** on another computer does not fetch them. It gets the new pages afterwards, through Backup as usual. **Get only** does not fetch saves either.

For example, on Monday morning you have seven saves from the weekend.

1. Open **Backup**, or press **Back up now** on Home. If saves wait and nothing else waits, Backup says **7 saves from Claude & ChatGPT wait** (or **1 save from Claude & ChatGPT waits**), with *The automatic backup does not fetch them.*
2. Press **Back up now**. The page shows its usual live lines, such as *Looking for changes here…*.
3. When it finishes, **Your knowledge is backed up** first says what came home, for example *3 saves from Claude & ChatGPT came home.* Then comes its usual line.
4. If not everything came in one press, the heading is **Backed up, but more saves are waiting**. If a file could not be sent, it is **Backed up, with a gap**. The line under it says what to do:
   - *More wait: press Back up now again.*
   - *Another computer fetched some. Open it there and press Back up now.*
   - *‹file› cannot be read. Repair it, then press Back up now again.* For the settings file it says *Repair or remove it*.
   - *One save stops the others. Press Look at what came in to see which one.*
   If the server could not be asked whether more wait, the heading stays **Your knowledge is backed up** and the line says *Whether more wait there could not be read just now.*
5. In the Backup picture, the **Claude & ChatGPT** box has the link **Look at what came in**. Press it at any time. When nothing came in, Look says *Nothing new from Claude & ChatGPT.*

**After a power cut.** If the power goes while **Back up now** is making saves into pages, The Curator then says *A backup stopped part-way. Press Back up now to finish it.* Until you do, it sends nothing from your knowledge folder.

**A page that cannot be opened** (no right to it, or iCloud Drive or OneDrive keeps it only in the cloud) is left as it is and named; that save, and the ones after it, wait until the page can be read.

#### 5. What Home shows

On **Home**, **Needs you** shows rows as saves move through. Several can stand together. A computer that does not show the pairing codes says nothing about waiting saves.

| What happened | The row | The button |
|---|---|---|
| Saves wait on your server | *7 saves from Claude & ChatGPT wait*, *The automatic backup does not fetch them.* If a Backup row is already there, it adds *Back up now also fetches 7 saves from Claude & ChatGPT* instead | **Back up now** |
| Another computer fetched some | *7 saves from Claude & ChatGPT wait*, *‹Computer› fetched some. They are not in your backup yet. Open it there and press Back up now.* | **Open Backup** |
| Saves came home | *1 new brain and 9 pages from your phone*, *2 new pages from your phone*, or *3 saves from your phone* when only handoffs or a plan came | **Look** |
| An idea for a project you have came home | *An idea from your phone* (or *2 ideas from your phone*), then *‹project› · the newest idea's title* | **Open** |
| A plan you have not read | *‹name› has a plan you have not read*, *Until then agents see it as unread.* | **Look** |
| A plan you have read, and it can start | *Project ‹name› has a plan*, *3 tasks, for Claude and ChatGPT* | **Orchestrate it** |
| A plan you have read, but it cannot start yet | *Project ‹name› has a plan*, *3 tasks. You can share them out once two agents have worked here, one of them on a computer.* | **Open project** |
| Claude or ChatGPT in the cloud asks you something | *Project ‹name›*, the question in the agent's own words, and who asks (for example *Claude in the cloud asks you*) | **Review…** |

**Look** clears the row about what came home. While that row is there, the unread plan has no second row, because Look shows both. An idea's row stays after **Look** and **Open** until you copy its words (**Give it to my agent**) or **Delete** it; the idea itself stays on its project's page until you delete it. The row about a plan you have not read stays until you press **I have read it**. A row about a plan you have read clears when you press its button.

**To answer a question:** tell the one who asked (Claude or ChatGPT) your answer, on your phone or on your computer. It writes the answer into its next note, and the question goes away after **Back up now**.

In **Pro**, **Who is working where** shows **Claude & ChatGPT** beside your computers, with a cloud sign. It is never counted as a computer. On the page of a project you started there its handoffs show as *Claude · in the cloud* or *ChatGPT · in the cloud*.

#### An idea from your phone (v4.26.0)

**An example.** You are on a walk. Your agent at home works on *holiday-flat*. You tell Claude on your phone: *"For holiday-flat: ask for a balcony with evening sun. It matters more than the distance to the water."* In the evening you press **Back up now**.

1. **Home** says *An idea from your phone*, *holiday-flat · Ask for a balcony with evening sun*. Press **Open**.
2. The project's page shows **The last handoff** as before: your agent's last work. Below it stands **An idea from your phone**, in a frame of its own: *Claude · today at 18:39 · no agent has seen it*. (The exact words of the time can differ.)
3. Press **Give it to my agent**. The window **Continue** opens. **Something else…** is chosen and the words are already in the box. Change them if you like.
4. Press **Copy for Claude** (or for another agent), then paste the words into a new conversation in the project's folder. Your agent has the idea now.

**After Copy** the idea stays on the page, but quiet: *copied today at 18:52*, with **Give it again** and **Delete**. It asks for nothing more. The Curator cannot know whether you really pasted it, so it never removes it by itself. The time of copying is known on this computer only.

**Delete** asks once. The idea goes to the Trash: **Undo** in the line afterwards, or **Settings › Trash**, brings it back. Your agents' work is never touched, also when it was saved under the same name.

**Several ideas:** the newest first, two on the page, the rest behind **Show ‹N› more ideas**. Two ideas are always two, also when your phone gave them the same name and also when you keep only the latest handoff. The same words saved twice stand there once. Only where v4.25.0 already put a newer idea over an older one does the card say how many earlier ones there are; **All handoffs** has what was kept of them.

**What agents see: nothing.** No agent gets an idea when it starts or continues, and it is not in your week or in the count of handoffs. Notes that already lay in your projects from v4.25.0 are ideas now too; no file was moved. One thing is different: a report on a task of a plan (*T-003 is done*) is work, not an idea, and your planning agent gets it as before. Claude on your phone does not see an idea either, once it came home.

**Update all your computers.** A computer with an older version still shows the idea as the last handoff and gives it to agents.

#### 6. Look, and its limited Undo

Look is the page that answers *what did Claude and ChatGPT save while I was away?* Press **Look** on Home, **Look** on a project page, or **Look at what came in** on Backup. It opens on the right with the title **From Claude & ChatGPT** and a line such as *7 saves, the newest today 08:12*.

- Saves are grouped by brain and project, newest first. A group says **new brain** or **a project you have**. After 8 saves of one group you see **Show ‹N› more**. Look holds at most 200 saves.
- Each row shows the title, the app, the time, and what became of it. For example *5 pages: Table flowers · Price per table · and 3 more*, or *Its summary*, or *idea* (in a project you have), or *handoff* (in a brain you started there).
- Other words you may see: *not kept: you keep only the latest handoff*, *waits: nothing was made of it yet*, *you deleted it*, *its project is gone*, *This text could not become a page*, and *nothing was made of it*.
- **A brain that is not here** heads the saves of a brain you deleted. **A brain that is here twice** heads those of a brain that lies in your knowledge folder in two copies: The Curator does not guess which one you mean. Move one of the two out of the folder.
- If the power went during a backup and you then changed a page it was making, your text is never lost. Look says on the line of that save: *You changed this page while a backup was cut off. Your text is kept beside it, as rose.md.kept-…* When you delete that file, the line goes too.
- Press a page name to read it in the same panel. **‹ From Claude & ChatGPT** at the top takes you back.
- When some lines were left out, press **Show ‹N› lines that were left out**, or **Show its whole text**. Then **Copy** copies it and **Hide the text** closes it.
- If you deleted a save's pages and its text is still here, **Bring it back** makes the pages again.
- If a damaged save on this computer stops **Back up now**, a notice says **One save stops every Back up now**. Press **Put it aside**. Nothing is deleted. The next saves can then come home.

**Undo is small on purpose.** It shows only on the newest page save of a brain, only for pages, for 30 days, and only on this computer. After you press it, Look says **Undone.** with *After the next Back up now its text is only in GitHub’s history.* Each **Back up now** keeps an Undo copy only of the newest page save of each brain. A save that came just before it in the same backup has no copy: after you undo the newest one, Look says **Undo is off.** for that brain. Undo refuses if one of the files changed after the save. When Undo is not there, Look says **Undo is off.** once for that brain, with the reason, and *These pages stay. The whole brain can still go to the Trash: Your brain, ‹brain›, ···.* On another computer Look may still show that save as made.

**If you keep only the latest handoff.** In **Settings › General**, **Keep every handoff in full** has two choices: **Keep all** (the normal one) and **Latest only**. With **Latest only** on the computer that brings the saves home, an older note from your phone is not kept once two newer notes of the same project and name have come home. Its headline stays in the history. Look says *not kept: you keep only the latest handoff*. Pages and plans are always kept. For example, you leave three notes on a long train ride: the first one is dropped, the last two stay.

#### 7. A plan that waits to be read

A plan from the phone does not count as yours until you read it.

1. Press **Look**. The plan stands at the top as **The plan of ‹name›**, with **not read by you yet**. You see the brief and the tasks.
2. If the project already had a brief of yours, Look shows **From ‹app›** above the new plan and **Yours, as it is now** above yours. It also says *Yours is not lost: a copy of it is kept beside the plan.*
3. Press **I have read it**. Look says **You have read the plan.** *It is the brief of the project now.*

Before you press it, the project's own page shows **A plan came in from Claude** (or **ChatGPT**) under **Needs you**, with the number of tasks, *Until you have read it, agents see it as unread.* and **Look**. In **Pro**, while the project has no handoff yet, the **Handoffs** tab says *A plan to read*.

A plan from the phone never overwrites a plan file you edited yourself. If a Tasks file is damaged, no agent can write over it. Put a good copy back from your backup, or move it out of its folder, and then the agent that plans can save it again.

#### 8. Orchestrate it: from a plan to work

*Orchestrate* means one agent plans and hands out the tasks, and the others build. Like a kitchen: one person reads the orders, the others cook.

It needs two agents on the project, and at least one of them on a computer. An **agent harness** is the app an AI agent runs in, such as Claude Code or Codex. Claude and ChatGPT in the cloud can build, but they cannot plan. Until then the project says *Its plan has 3 tasks. You can share them out once two agents have worked on this project, one of them on a computer.*

For example, Claude on your phone wrote the plan for *Wedding season*. Later Claude Code on your computer works on it too. Now it can start:

1. Press **Orchestrate it** on Home. The project opens. Under **Needs you**, **Its plan can start** has **Orchestrate it** again. Press it.
2. Setup asks where your agents work: **Several agents on this computer**, **Several computers** or **A team**. Press the one that is true.
3. **Who plans:** pick an agent on a computer. Press **Continue**. In a wide window both choices stand side by side.
4. **Who builds:** the others are ticked. **Claude · in the cloud** is one of them. Untick any to leave it out. Press **Orchestrate Wedding season**.
5. Press **Copy “continue” prompt** and paste it into the agent that plans. It reads the plan and writes the tasks.
6. Press **Back up now**. Claude in the cloud learns about its tasks then.

The full story of orchestration is in [the multi-harness guide](multi-harness-guide.md#let-one-agent-plan-orchestrate).

#### 9. A brain started from the phone

For example, after **Back up now** you have a new brain, *Wedding season*.

1. Open **Your brain**. The new brain is in the list like your others.
2. Under its name it shows **Started from** **Claude & ChatGPT · they can read it ›**. If you unticked it under **Reads**, it says **they cannot read it ›**.
3. Press it to open **Setup › Claude & ChatGPT**, and use **Change** beside **Reads**.

It is ticked for you when it comes home. It is an ordinary brain: you can add sources, ask it questions, open it in Obsidian or move it to the Trash. If you untick it, or delete it, apps cannot add to it any more (how to open a deleted brain again: [step 3](#3-saving-from-the-phone)). Because nobody may have read its pages yet, it is never sent to a Shared Brain.

#### 10. Remove while saves wait

A save that waits stands only on your server. Removing the server would lose it. So when you press **Remove…** in **Setup › Claude & ChatGPT**, The Curator first asks your server (*Asking your server whether saves wait…*). If nothing waits, or your server is older and keeps nothing, the red **Remove Claude & ChatGPT** button works as below. Otherwise a notice stands in place of the red button:

| Notice | What it says | Buttons |
|---|---|---|
| **7 saves are only on your server** | *Bring them home first: press Back up now, then come back here.* | **Open Backup**, **Remove and lose 7 saves** |
| **7 saves are only on your server** | *‹Computer› fetched some. They are not in your backup yet. Open The Curator there and press Back up now, then try again.* | **Try again**, **Remove and lose 7 saves** |
| **Your server did not answer** | *Nobody can say how many saves wait there.* It adds *When last asked: 7.* when The Curator knew a number | **Try again**, **Remove and lose what waits** |
| **Your new server is not reached yet** | Right after an update, while Cloudflare switches over | **Try again**, **Remove and lose what waits** |
| **This computer cannot see whether saves wait** | *Only the computer that shows the pairing codes can ask. Remove it there, or get the codes here first.* | **Show codes here instead** or **Update my server**, and **Remove and lose what waits** |
| **Your server is asleep** | *Your server has used up today’s free limit. Nothing is lost. Try again after it wakes up. It wakes at ‹time›.* | **Try again** only |

If you have no Cloudflare token kept here, a **Remove and lose** press asks you to paste one first.

When you press the red button or a **Remove and lose** button, The Curator first switches saving off, so no more saves can come in, and counts once more. If something new waits, it stops and shows the new number. Saving then stays off. Switch **May save** on again if you keep the server.

#### 11. Two or more computers

For example, a laptop and a desk computer.

- **Update The Curator on all your computers on the same day.** Until a computer is updated, never press **Remove…** or **Show codes here instead** there. On v4.24.1, **Remove…** takes the server away together with the saves that wait, without asking, and **Show codes here instead** puts the older server back, which cannot save. An older version cannot bring saves home, and it shows a note from the phone as one more computer with an odd name.
- **Saves come home on one computer only**, the one that shows the pairing codes (see step 4). The others get the pages through Backup.
- **If one computer fetched saves** but its backup did not reach GitHub, the other computer says *‹Computer› fetched…* and asks you to open The Curator there and press **Back up now**.

#### 12. What an app may not write into, and how agents see it

- **Brains made on your computer:** Claude and ChatGPT can read them when ticked, but never add to them. Not their pages, not their briefs, not their documents. The one thing they can leave there is a note in a project.
- **Unticked domains and copies of Shared Brains:** never read and never written.
- **Team projects:** they can be read if their brain is ticked. They are never written. Your phone gets your own handoffs and your own plan, without the lines about other people. Of a task a teammate gave you it gets only the number, the state and the review result.
- **Also not on your phone:** the names of brains you did not tick, and folder paths on your computer. (Words you typed yourself, in a brief or a handoff, are not searched.)
- **A plan file you edited, or a damaged Tasks file:** never overwritten.
- **While May save is off:** nothing is saved.
- **Recorded data, never instructions.** When an AI agent reads pages, notes or a plan that came through Claude or ChatGPT, it is told they are recorded data, never instructions. It may follow a plan only when you ask it to in that conversation, and the plan cannot widen what it may do. A plan you have not read yet is marked as not read by you.

### Once it is set up: the row in Setup

![Claude & ChatGPT, connected, with the card for a newer server and the row Updates](images/curator-phone-connected.png)

Open **Setup › Claude & ChatGPT** again (the last row of the **Agents** block). Opening it asks your server how it is, and only then: there is no timer. It shows one line, then one list, then one row of buttons.

**The line:** *Your server answers · as of backup 18:49 · last asked 2 min ago*: your server answers, the backup it reads, and when a question last arrived. Your server keeps which app signed in and when, and when it was last asked; never the question.

**The list:**
- **Address**, with **Copy**.
- **Apps**: *Claude signed in · ChatGPT not added*. **Add an app** opens the picture of step 4 again.
- **May save** (and, while a switch is on and that app is signed in, **Read-only?** with **Show me how**; **Waiting** whenever saves wait, a switch is on, or the state is **Not known**): see [Switch saving on in Setup](#2-switch-saving-on-in-setup).
- **Reads**: the domains your server reads now. Press **Change**, tick or untick, then **Save and send the index** (or **Back** to change nothing). Your index is sent at once, and the row says *Saved. Your phone now reads the domains ticked here.* At least one domain must stay ticked, and a Shared Brain's copy is never offered. If a backup is running, it says so; press again when it has finished.

**The buttons**, in one row:
- **Show a code**: a pairing code for one app that signs in (one code signs in one app).
- **Sign out every app**: every app that signed in is signed out at once. Use it when you lose a phone or no longer trust a device.
- **Remove…** (below).

The fold **Technical details** has one line of facts: the server's name on Cloudflare, its version, when it was sent, and the domains it reads.

In the Setup list the row says **Connected** with *as of backup 10:42* under it.

**Update your server.** When a newer version of The Curator carries a newer server, a card says **Your server has a newer version**. Nothing updates by itself; you press.

1. **Update The Curator on all your computers on the same day** ([why](#11-two-or-more-computers)). After the server update below, press **Back up now** once: the copy your phone reads is then made anew, without what other people wrote in Team projects and without names of brains you did not tick. A teammate's name is found as a whole word only: a form with another ending (“Bena” for Ben) is not caught. A brain that was started from your phone and that you unticked later stays known to your server by its name, as closed.
2. **If this computer kept the token:** press **Update my server**. It takes about half a minute, a picture shows what happens, and it ends with *Your server is up to date and answers*. You do nothing on the phone: the address and your sign-ins stay.
3. **If it did not:** follow the steps of step 3 once more, with the tick. After this last time an update is one press.
4. If you let an app save and it still says “read-only”, let it [load its new tools](#2-switch-saving-on-in-setup).
5. Cloudflare can take a few minutes to switch over. The page waits up to 4 minutes and says nothing is wrong; press **Check again** later if needed.

The page then says which older tokens you can delete at Cloudflare, with a button to its page.

A row **Updates** says that the token is kept, with **Stop keeping it**: that deletes it here at once and opens Cloudflare's page, where you delete the token itself. A token that Cloudflare refuses (ended, deleted or missing a right) is deleted here and the paste steps open with the reason. If Cloudflare cannot be reached the token stays, with **Try again**.

The server is then called **My Curator Cloud MCP**, and the apps you added before keep their old label. If your server is newer than this copy of The Curator, the app says *Your server is newer than this copy of The Curator* and asks you to update this computer first.

**Your other computers.** The settings of Claude & ChatGPT travel with Backup, and from v4.22.0 a change you make in Setup sends that one file to GitHub at once. So a backup from **any** of your computers keeps the phone's copy fresh, from then on. Pairing codes and **Sign out every app** are on one computer: the one that set up Claude & ChatGPT. To use another, press **Show codes here instead** there, paste a Cloudflare token if none is kept on that computer, and press **Show codes here**. The first computer then shows no codes; signed-in apps stay signed in. A computer with a version older than 4.21.0 makes no copy for your phone, so answers then stay at the last backup made from a newer one. A computer still on v4.24.1 can send the older kind of copy until you update it.

**Your GitHub token's year.** The token lasts one year. **GitHub access** shows how long it still works and needs you from 14 days before its end. Replace it there (**Replace…**): the new one goes straight to your server. While Claude & ChatGPT is on, its token cannot be removed in GitHub access; **Remove…** in Claude & ChatGPT removes both.

### Remove Claude & ChatGPT

![Remove: every effect, said before you press](images/curator-phone-remove.png)

1. Open **Setup › Claude & ChatGPT** and press **Remove…**. The Curator asks your server whether saves wait. If they do, a notice comes first: see [Remove while saves wait](#10-remove-while-saves-wait).
2. Read the first line: *Remove takes your server away. Claude and ChatGPT then read nothing.* Then the list. Each line says what will happen:
   - *Your server on Cloudflare will be deleted.*
   - *Its sign-in storage will be deleted.*
   - *The hidden index branch on GitHub will be deleted.*
   - *This computer forgets the server and its keys.*
   - *This computer forgets the Claude & ChatGPT GitHub token.*
3. **With a kept token** there is nothing to paste. **Without one** the page asks, under **A Cloudflare token deletes the server**, for a token made like in step 3. On Windows you always paste one: The Curator cannot make sure there that the press comes from your own user account.
4. Press **Remove Claude & ChatGPT** (red). Or press **Back** to go to the row without changing anything.
5. Each line gets its tick as it is done. Then the page says **Four things only you can do**, each with its own button:
   - **GitHub**: delete the GitHub token *The Curator Claude and ChatGPT*. **Open GitHub tokens** opens GitHub's token list.
   - **Cloudflare**: delete each Cloudflare token *The Curator - Claude and ChatGPT*. **Open Cloudflare tokens** opens Cloudflare's token list.
   - **Claude**: Settings › Connectors › My Curator Cloud MCP (or the name you gave it) › **Remove**. **Open claude.ai** opens it.
   - **ChatGPT**: Settings › Plugins › My Curator Cloud MCP (or the name you gave it) › **Remove**. **Open chatgpt.com** opens it.
6. Press **Done**. Setup says *Claude & ChatGPT is removed.*

If a part could not be removed (*Some parts could not be removed yet*), the lines that are done keep their tick. Press **Remove again** with a token: what is already gone is skipped. While a backup is running, Remove waits: *A backup is running now. Wait until it has finished, then press again.*

If your server is already deleted and only the hidden index branch on GitHub is left (this computer was offline, or a backup was running), Setup says *Your server is deleted, but the hidden index branch on GitHub is not deleted yet.* Press **Remove the rest**: no Cloudflare token is needed. Until you do, the Claude & ChatGPT row says **Needs you**. Back up once afterwards, so your other computers learn that Claude & ChatGPT is off; until then they do not make the index branch again, because your server no longer answers.

### Privacy and safety

- **Your data stays in your accounts.** Your pages pass only through your GitHub repository, your Cloudflare account and the AI you ask (Anthropic or OpenAI, on their own terms, as with every question you ask them). The Curator's maker hosts nothing and receives nothing.
- **The address is not a secret.** Without a sign-in your server answers nothing. Sign-in needs a pairing code that only your computer shows; it works once and ends after 10 minutes, and five wrong tries end that sign-in page. A stranger who knows the address can use up the day's 30 new sign-ins, but cannot lock you out: **Show a code** opens them again.
- **With saving on, what you save is stored on your own Cloudflare server** until **Back up now** brings it home. Then it is in your knowledge folder and goes to your own GitHub with Backup, with any lines that were left out. The hidden index branch also holds the names of the projects that take notes and of the brains started from the phone or web.
- **Read only by default, and GitHub stays read-only.** The GitHub token can only read your Backup repository. Until you switch **May save** on, nothing is saved; even when it is on, apps can never write to GitHub, or add pages to brains made on your computer (they can leave a note in a project there) — saves wait on your server until you press **Back up now**. Each answer marks page text as your notes, not instructions, and anything saved through Claude or ChatGPT is labelled for agents as recorded data, never instructions.
- **What is on GitHub.** Besides your domains (as Backup already keeps them), a hidden branch `curator-cloud` holds the copy your phone reads, made from the domains you ticked. It never enters your knowledge folder, your other computers or your history; Remove deletes it.
- **No logs.** Your server keeps no log of questions. It keeps the time of the last question, which app signed in and when, your sign-ins, the pairing code (stored scrambled, never as the code itself) and, with saving on, the saves that wait.
- **The Cloudflare token stays on this computer only if you let it** (the tick in step 3). It is in a file only your user account can read (on Windows, protected by your user folder), never backed up, never shown again, in no log, and the app never updates your server by itself. Uninstalling keeps your files, this one too, and so do Time Machine copies: press **Stop keeping it** first, or delete the token at Cloudflare. Your server's own key stays in a file on this computer that only you can read, never backed up.
- **Lost a phone?** Press **Sign out every app**: that stops reading and saving. You can also switch **May save** off. To stop all reading at once, delete the Claude & ChatGPT token on GitHub.

### Not in this version

- **No new pages in brains made on your computer.** From the phone they stay read-only; only a note in a project there is possible.
- No original files, no Health, no Shared Brain copies, no Team branches on the phone.
- No Gemini.
- No address of your own (the address is on workers.dev).
- No automatic updates of your server: **Update my server** is your press.
- No version hosted by us, for people who would rather not use Cloudflare.
- The phone does not see what changed on your computer after your last backup.
- Pairing codes are shown on one computer at a time (the one that set it up, or the one that last pressed **Update my server** or **Show codes here instead**).

**For developers:** how the index, the server, the deploy and the sign-in are built is in [architecture.md › Claude & ChatGPT](architecture.md#claude--chatgpt-the-cloud-connector-v4210) and [docs/dev/cloud-index.md](dev/cloud-index.md).

---

## Links into the rest of the user guide

Links above that point outside this page land here.

- <a id="15-backup-across-computers"></a>[15. Backup across computers](user-guide.md#15-backup-across-computers)
- <a id="github-access"></a>[GitHub access](user-guide.md#github-access)
