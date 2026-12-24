# User guide: your brain on your phone (Claude & ChatGPT)

Chapter 15c of the [user guide](user-guide.md), moved here unchanged.

---

## 15c. Your brain on your phone (Claude & ChatGPT)

*(v4.21.0)* **Claude and ChatGPT on your phone and on the web can read your brain.** (In Setup it is the row **Claude & ChatGPT**, with the line *on your phone and the web* under it. It was named “Phone & web” until v4.21.0.) You open the Claude app on your phone, or claude.ai or chatgpt.com in a browser, and ask: *"What does my brain say about pricing?"* or *"Where did we leave the website project?"*. The answer comes from your own pages and your own projects.

Until v4.21.0 this was not possible: The Curator runs on your computer, and a website or a phone cannot start a program there. A small server of your own closes that gap: it runs on your own free Cloudflare account and reads the copy of your brain that [Backup](#15-backup-across-computers) already keeps on GitHub.

```
 Claude or ChatGPT  (your phone, or claude.ai / chatgpt.com)
        │  asks a question, signed in with a pairing code
        ▼
 Your server  on YOUR free Cloudflare account
   https://curator-xxxxxx.<your-name>.workers.dev/mcp
        │  reads only (a GitHub token that can only read)
        ▼
 Your private Backup repository on GitHub
   your domains, as Backup sends them
   + a hidden branch "curator-cloud": a search index The Curator makes after each backup
        ▲
        │  Back up now (or automatic backup)
 The Curator on your computer  (Setup › Agents › Claude & ChatGPT)
```

**Four things to know before you start:**

- **It only reads.** Claude and ChatGPT can search your pages, read them and read where a project stands. They cannot add, change, save or delete anything. Saving a handoff or adding to your wiki stays on your computer.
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
- Under the list of agent harnesses, the line *Claude or ChatGPT on your phone or the web?* has **Set up Claude & ChatGPT**.
- On **Home**, the map **How your knowledge moves** has a **Claude & ChatGPT** place under *Elsewhere*. Press it to open the same flow. Without Backup it says *Set up Backup first*.

The flow has **four steps** on a steps rail at its top: **What it reads · GitHub token · Cloudflare · Add to an app**. Steps 3 and 4 each draw one live picture that follows the work as it happens. In steps 2 and 3, **Back** at the top returns one step: your ticks stay, and a token you pasted is cleared, so it is never kept on the screen.

### Step 1: What it reads

![Step 1: your domains, all ticked](images/curator-phone-1-what-it-reads.png)

*(Invented data.)*

1. Read the first line: *Claude and ChatGPT on your phone and the web read your brain, through a small server on your own free Cloudflare account. They can’t change anything.*
2. Your domains are listed, **all ticked**. **Untick** each domain your phone must not read. An unticked domain is left out of everything the server holds: no page, no project, not even its name.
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
3. **Type the code it asks for.** A sign-in page from **your own server** opens, for example **Connect Claude to My Curator Cloud MCP**; it says *It can only read: it cannot change anything*. Back in The Curator press **Show a code for Claude**: a code of 8 digits appears, for example **4821 7730**, with **Copy**, and *It works once, until 10:52.* Type it on the sign-in page and press **Allow**.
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
- Claude may say ***“This connector isn’t verified by Anthropic”***. That is expected: the server is your own, not a published one. The Curator shows it as a calm note in Claude's step. Press **Connect**.
- On the phone, each tool may say **Needs approval** the first time Claude wants to use it. Press allow. In the connector's settings you can set a tool to always allow; every tool only reads.

<!-- SCREENSHOT: curator-phone-on-phone.png — an answer in the Claude phone app that ends "as of backup HH:MM" -->

**Not now?** **Do this later** keeps everything: your server is ready, and opening the row goes on here. When at least one app is in, the button reads **Done**, and Setup says *Claude & ChatGPT is connected.*

**“Signed in”** means the app has signed in once. If you remove the connector in Claude or ChatGPT, your server is not told; **Sign out every app** (below) clears it. When you ask something there, the picture says *… asked, and your server answered*. If it says *Which app has signed in is not known*, your server has an older version: [update it](#once-it-is-set-up-the-row-in-setup).

**An app added before v4.22.0** keeps the name it was added with (*My Curator*). That is only a label and it works the same. To see the new name, rename it in the app, or remove it and add it again.

**The pairing code, in detail.** The code comes from your own server and is shown only in The Curator, on the computer that set Claude & ChatGPT up. It works **once** and for **10 minutes**; after that press **Show a new code**. **One code signs in one app.** After **5 wrong tries** that sign-in page is used up: *Too many wrong codes. Show a new code in The Curator.* Nothing is locked and there is no waiting: a new code works on the same page. You need a code each time you add your server to another app or account, and after **Sign out every app**. An app that has signed in stays signed in; one that has asked nothing for about two months, or after a year in any case, asks for a new code.

<a id="step-5-checking"></a>

### Using it

Open a new chat in Claude or ChatGPT, on the web or on your phone, and ask in your own words:

- *"Use My Curator Cloud MCP: list my domains."*
- *"What does my brain say about the EU AI Act?"*
- *"Search my research domain for battery chemistry."*
- *"Where did we leave the website project?"* (it reads the project's brief and its latest handoff)

If Claude does not use it by itself, say *"Use My Curator Cloud MCP"* in the question, or check that it is switched on for the chat in Claude's connector menu.

**Every answer says how fresh it is:** *"My Curator Cloud MCP, on your phone and the web, read only, as of backup 10:42 on 20 Dec 2026, 2 days ago, from Studio Mac: changes made after that backup are not here yet."* The time is in your computer's time zone.

**Sometimes an answer names two times.** Handoffs can reach GitHub sooner than your pages, when your computers [keep each other in step](user-guide.md#the-fast-lane-keep-your-computers-in-step-v4180). Then the answer says both: *pages as of …; handoffs as of …*, and a new page that is not there yet may still be named in a newer handoff. **Back up now** on the computer that wrote the pages brings them.

**What it can do, and what it cannot:**

| It can | It cannot |
|---|---|
| List your domains, search one domain or all of them, read a page, its summary, the pages that link to it and its neighbours, your tags and the shape of a domain | Add a source, save to your wiki, repair, merge or delete anything |
| List your projects and read a project's context: the brief, the latest handoff and the list of its documents | Save a handoff, a brief or a document (do that on your computer) |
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
| *Your phone copy was made by a newer Curator than this server reads.* | In The Curator, **Setup › Claude & ChatGPT**, press **Update** |
| *Your phone copy was made by an older Curator than this server reads.* | After an update of The Curator changes the index format, back up once from a computer with the newest Curator (**Back up now**); the index is then rebuilt. If it was your server that is older, press **Update** in the row instead |
| Cloudflare shows **Error 1102** (a cold server on a very large brain on the free plan) | Ask again; if it keeps happening, move your Cloudflare account to **Workers Paid** |
| *GitHub asked your server to slow down* / *GitHub did not answer your server* | Wait a minute and ask again |
| *… is answered by The Curator on the owner's computer only. Ask again without it.* | The AI asked for an option only your computer answers; ask again in simpler words, or on your computer |
| *Domain "…" is not available here.* | You unticked it in step 1, or it is a Shared Brain copy |
| *Too many wrong codes. Show a new code in The Curator.* (on the sign-in page) | Press **Show a code** in The Curator and type the new one on the same page |
| *Sign-in is closed for today* (on the sign-in page) | Press **Show a code** in The Curator: that opens sign-ins again at once. Then start again in the app |

### Once it is set up: the row in Setup

![Claude & ChatGPT, connected, with the card for a newer server and the row Updates](images/curator-phone-connected.png)

Open **Setup › Claude & ChatGPT** again (the last row of the **Agents** block). Opening it asks your server how it is, and only then: there is no timer. It shows one line, then one list, then one row of buttons.

**The line:** *Your server answers · as of backup 18:49 · last asked 2 min ago*: your server answers, the backup it reads, and when a question last arrived. Your server keeps which app signed in and when, and when it was last asked; never the question.

**The list:**
- **Address**, with **Copy**.
- **Apps**: *Claude signed in · ChatGPT not added*. **Add an app** opens the picture of step 4 again.
- **Reads**: the domains your server reads now. Press **Change**, tick or untick, then **Save and send the index** (or **Back** to change nothing). Your index is sent at once, and the row says *Saved. Your phone now reads the domains ticked here.* At least one domain must stay ticked, and a Shared Brain's copy is never offered. If a backup is running, it says so; press again when it has finished.

**The buttons**, in one row:
- **Show a code**: a pairing code for one app that signs in (one code signs in one app).
- **Sign out every app**: every app that signed in is signed out at once. Use it when you lose a phone or no longer trust a device.
- **Remove…** (below).

The fold **Technical details** has one line of facts: the server's name on Cloudflare, its version, when it was sent, and the domains it reads.

In the Setup list the row says **Connected** with *as of backup 10:42* under it.

**Update your server.** When a newer version of The Curator carries a newer server, a card says **Your server has a newer version**. Nothing updates by itself; you press.

1. **Update The Curator on every computer first**: an older computer can put the old server back.
2. **If this computer kept the token:** press **Update my server**. It takes about half a minute, a picture shows what happens, and it ends with *Your server is up to date and answers*. You do nothing on the phone: the address and your sign-ins stay.
3. **If it did not:** follow the steps of step 3 once more, with the tick. After this last time an update is one press.
4. Cloudflare can take a few minutes to switch over. The page waits up to 4 minutes and says nothing is wrong; press **Check again** later if needed.

The page then says which older tokens you can delete at Cloudflare, with a button to its page.

A row **Updates** says that the token is kept, with **Stop keeping it**: that deletes it here at once and opens Cloudflare's page, where you delete the token itself. A token that Cloudflare refuses (ended, deleted or missing a right) is deleted here and the paste steps open with the reason. If Cloudflare cannot be reached the token stays, with **Try again**.

The server is then called **My Curator Cloud MCP**, and the apps you added before keep their old label. If your server is newer than this copy of The Curator, the app says *Your server is newer than this copy of The Curator* and asks you to update this computer first.

**Your other computers.** The settings of Claude & ChatGPT travel with Backup, and from v4.22.0 a change you make in Setup sends that one file to GitHub at once. So a backup from **any** of your computers keeps the phone's copy fresh, from then on. Pairing codes and **Sign out every app** are on one computer: the one that set up Claude & ChatGPT. To use another, press **Show codes here instead** there (with a token kept on that computer, or a fresh one). The first computer then shows no codes; signed-in apps stay signed in. A computer on an older Curator cannot update the index, so answers then stay at the last backup made from a newer one.

**Your GitHub token's year.** The token lasts one year. **GitHub access** shows how long it still works and needs you from 14 days before its end. Replace it there (**Replace…**): the new one goes straight to your server. While Claude & ChatGPT is on, its token cannot be removed in GitHub access; **Remove…** in Claude & ChatGPT removes both.

### Remove Claude & ChatGPT

![Remove: every effect, said before you press](images/curator-phone-remove.png)

1. Open **Setup › Claude & ChatGPT** and press **Remove…**.
2. Read the first line: *Remove takes your server away. Claude and ChatGPT then read nothing.* Then the list. Each line says what will happen:
   - *Your server on Cloudflare will be deleted.*
   - *Its sign-in storage will be deleted.*
   - *The hidden index branch on GitHub will be deleted.*
   - *This computer forgets the server and its key.*
   - *This computer forgets the Claude & ChatGPT GitHub token.*
3. **With a kept token** there is nothing to paste. **Without one** the page asks, under **A Cloudflare token deletes the server**, for a token made like in step 3. On Windows you always paste one: The Curator cannot make sure there that the press comes from your own user account.
4. Press **Remove Claude & ChatGPT** (red). Or press **Back** to go to the row without changing anything.
5. Each line gets its tick as it is done. Then the page says **Four things only you can do**, each with its own button:
   - **Cloudflare**: delete the tokens you made for The Curator.
   - **GitHub**: delete the token *The Curator Claude and ChatGPT*. **Open GitHub tokens** opens GitHub's token list.
   - **Claude**: Settings › Connectors › My Curator Cloud MCP (or the name you gave it) › **Remove**. **Open claude.ai** opens it.
   - **ChatGPT**: Settings › Plugins › My Curator Cloud MCP (or the name you gave it) › **Remove**. **Open chatgpt.com** opens it.
6. Press **Done**. Setup says *Claude & ChatGPT is removed.*

If a part could not be removed (*Some parts could not be removed yet*), the lines that are done keep their tick. Press **Remove again** with a token: what is already gone is skipped. While a backup is running, Remove waits: *A backup is running now. Wait until it has finished, then press again.*

If your server is already deleted and only the hidden index branch on GitHub is left (this computer was offline, or a backup was running), Setup says *Your server is deleted, but the hidden index branch on GitHub is not deleted yet.* Press **Remove the rest**: no Cloudflare token is needed. Until you do, the Claude & ChatGPT row says **Needs you**. Back up once afterwards, so your other computers learn that Claude & ChatGPT is off; until then they do not make the index branch again, because your server no longer answers.

### Privacy and safety

- **Your data stays in your accounts.** Your pages pass only through your GitHub repository, your Cloudflare account and the AI you ask (Anthropic or OpenAI, on their own terms, as with every question you ask them). The Curator's maker hosts nothing and receives nothing.
- **The address is not a secret.** Without a sign-in your server answers nothing. Sign-in needs a pairing code that only your computer shows; it works once and ends after 10 minutes, and five wrong tries end that sign-in page. A stranger who knows the address can use up the day's 30 new sign-ins, but cannot lock you out: **Show a code** opens them again.
- **Read only, all the way down.** The GitHub token can only read your Backup repository; the server has no tool that writes; even text in your pages that tells an AI to do something cannot make it change anything. Each answer marks page text as your notes, not instructions.
- **What is on GitHub.** Besides your domains (as Backup already keeps them), a hidden branch `curator-cloud` holds the search index made from the domains you ticked. It never enters your knowledge folder, your other computers or your history; Remove deletes it.
- **No logs.** Your server keeps no log of questions. It keeps the time of the last question, which app signed in and when, your sign-ins and the pairing code (stored scrambled, never as the code itself).
- **The Cloudflare token stays on this computer only if you let it** (the tick in step 3). It is in a file only your user account can read (on Windows, protected by your user folder), never backed up, never shown again, in no log, and the app never updates your server by itself. Uninstalling keeps your files, this one too, and so do Time Machine copies: press **Stop keeping it** first, or delete the token at Cloudflare. Your server's own key stays in a file on this computer that only you can read, never backed up.
- **Lost a phone?** Press **Sign out every app**. To stop all reading at once, delete the Claude & ChatGPT token on GitHub.

### Not in this version

- **No writes from the phone.** Saving a handoff or adding to your wiki from the phone is planned for a later version.
- No original files, no Health, no Shared Brain copies, no Team branches on the phone.
- No Gemini.
- No address of your own (the address is on workers.dev).
- No automatic updates of your server: **Update my server** is your press.
- No version hosted by us, for people who would rather not use Cloudflare.
- The phone does not see what changed after your last backup.
- Pairing codes are shown on one computer at a time (the one that set it up, or the one that last pressed **Update** or **Show codes here instead**).

**How fresh an answer is.** Every answer says when the copy was made, for example *as of backup 10:42 on 20 Dec 2026, 2 days ago, from ‹computer›*. Nothing you tell Claude or ChatGPT there is saved, and a project's documents are listed without their text.

**For developers:** how the index, the server, the deploy and the sign-in are built is in [architecture.md › Claude & ChatGPT](architecture.md#claude--chatgpt-the-cloud-connector-v4210) and [docs/dev/cloud-index.md](dev/cloud-index.md).

---

## Links into the rest of the user guide

Links above that point outside this page land here.

- <a id="15-backup-across-computers"></a>[15. Backup across computers](user-guide.md#15-backup-across-computers)
- <a id="github-access"></a>[GitHub access](user-guide.md#github-access)
