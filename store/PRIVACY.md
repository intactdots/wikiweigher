# Privacy policy

Last updated: 2026-12-25

## The short version

This extension has no server, no account and no analytics. It does not collect, transmit or
sell anything about you. Everything it stores stays in your own browser.

## What it talks to

Two hosts, both public, both read anonymously:

- `*.wikipedia.org` - the MediaWiki API, to list an article's other languages and to measure
  each version's prose length and reference count.
- `www.wikidata.org` - to read Featured and Good article badges for those language versions.

Requests carry no identifier and no account. Every call sets `origin=*`, which tells the
MediaWiki API to answer anonymously and ignore any session you may be signed in to.

The extension itself requests data from no other host, and runs no server of its own.

Some buttons open a new tab, and only when you press them. The card's translate link opens
Google Translate with the public Wikipedia address of that article. The two Report a bug
buttons open either a GitHub issue or your mail app addressed to support@intactdots.com. The About page links to the
source repository and to our GitHub page, and the Rate link opens this extension's page in the store for your browser.
Press none of them and none of those places is contacted.

## What it stores, and where

All of this is stored locally through the browser's extension storage. None of it leaves
your machine unless you choose to send a bug report or use Export settings, both described
below.

| Stored | Why |
| --- | --- |
| Your settings | Ranking weight, analysis depth, theme, accent, card language, reading languages, on/off |
| The card's position, and whether it starts minimized | So the card reappears where you left it |
| A measurement cache | So revisiting an article does not re-measure it; entries expire after 7 days, and the whole cache is dropped once the extension's local storage reaches 2 MB |
| Diagnostics from the last run | So a bug report can describe what actually happened |
| The last 20 runs | Steps, timings, which Wikipedia requests failed, window size and card position, without the article's name, so a bug report can explain a problem you may not have seen |
| A recent debug log, up to 400 lines | What the extension did on each run, so a bug report can describe it. Up to 200 lines go into a report file |
| Rating prompt state | How many articles have been ranked, when that started, when you were last asked and whether you answered, so the question stays rare and stops once you answer. Nobody else sees this |
| The settings format version | So an update can migrate older settings instead of discarding them |

## Permissions

- `storage` - to keep the settings and cache above.
- Host access to `*://*.wikipedia.org/*` - to read the article you are on and to call the
  Wikipedia API. The card is only ever shown on Wikipedia article pages; the script loads on
  `wikipedia.org/wiki/` addresses and does nothing at all on talk, user, category or special
  pages.

There is no `tabs` permission, no `history` and no `cookies`. Wikidata is read as an
anonymous cross-origin request, which needs no host permission of its own.

## Bug reports

Nothing is sent automatically. When you press Email us or Open a GitHub issue, the extension
saves a report file (a zip with three text files) on your computer. It is sent only if you
attach it yourself. You can read its contents first, on the Support page or by opening it.

The file contains: the extension version, your browser and its major version, your operating
system, your browser's languages, the settings you changed, whether the extension may run on
Wikipedia, how much storage it uses, the last article's title, wiki and measurements, the
steps, timings and Wikipedia answers of up to 20 recent runs, the window size and card
position, and recent log lines. The runs show the wiki and the languages measured, never the
article.

GitHub issues are public, and so is any file attached to one. The file made for GitHub
therefore leaves out the article's title, its measurements and your list of languages. The
form shows the title in its own field, where you can clear it. Email reaches only us.

A report never contains page addresses, a list of the articles you read, your IP address, or
your name.

## Children

The extension is not directed at children and collects nothing from anyone.

## Changes

Material changes to this policy will be noted in the changelog shipped with the extension.
