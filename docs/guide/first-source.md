# Your first source

You give The Curator one article. It writes a summary and a page for each person, tool and idea in it, all linked. Then you ask it a question.

```mermaid
flowchart LR
    K["1 · Add an AI key"] --> A["2 · Add one article<br/>its pages appear"] --> Q["3 · Ask"]
```

## Before you start

The app is installed ([how](../install.md)). You need one AI key: Google Gemini has a free tier to try it. [How to get a key](../user-guide.md#4-get-your-api-key-gemini-claude-or-openrouter).

## The first ten minutes

While your brain is still new, **Home** shows **Your first ten minutes** and does the steps in one place:

![Your first ten minutes on Home](../images/curator-first-ten.png)

1. **Your key.** Paste it and press **Use this key**. The app recognises Google, Anthropic or OpenRouter.
2. **One article.** Press **Choose an article…** and pick a PDF, Markdown, text or CSV file. The price of reading it is then on the button (**Read it**). Press it. With no domain yet, it goes into a new one, **My notes** (you can rename it later).
   Its pages then appear: the summary first, then the ideas and the people or things. Press one to read it.
3. **Your first question.** One is suggested: press **Put it in the box**, then **Ask**.

**Not now** ends the ten minutes for good on this computer. Setup still shows what is left.

## The same, on a domain's page

1. **Your brain** → **New domain**, name a subject, **Create domain**.
2. On its **Add** tab, drop the file (or **Choose files…**).
3. Check the price and press **Add**. A report says what was written.
4. **Ask ‹domain›**, type a question. The numbers in the answer lead to the pages it used.

## If it does not work

| What you see | Do this |
|---|---|
| No price, or a message about a key | **Settings › AI model & keys**: the provider must say **Connected** |
| The add stops with an error | Read the sentence; [the error messages](../errors.md) say what each means |
| A PDF gives very little text | It may be a scan (pictures of pages). The Curator reads text, not pictures |
| Pages are "not written" | Press **Write them**; its price is on the button |

**Everything about this ›** [Add a source](../user-guide.md#8-add-a-source) · [Ask your brain](../user-guide.md#9-ask-your-brain) · [Cost](../user-guide.md#19-api-keys-cost--free-tier)
