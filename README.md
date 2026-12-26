<div align="center">

<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="store/logo-dark.svg">
    <img src="store/logo-light.svg" width="312" alt="Wikiweigher">
  </picture>
</h1>

**The same Wikipedia article is not the same in every language. This tells you which one to read.**
It measures the leading language versions of the article you are on and names the strongest.

[![CI](https://github.com/intactdots/wikiweigher/actions/workflows/ci.yml/badge.svg)](https://github.com/intactdots/wikiweigher/actions/workflows/ci.yml)
[![Chrome Web Store](https://img.shields.io/chrome-web-store/v/liepeplciapidcddoaihbemdhgijceja?label=chrome&color=blue)](https://chromewebstore.google.com/detail/liepeplciapidcddoaihbemdhgijceja)
[![Firefox Add-ons](https://img.shields.io/amo/v/wikiweigher?label=firefox&color=blue)](https://addons.mozilla.org/firefox/addon/wikiweigher/)
[![Film](https://img.shields.io/badge/film-watch-blue)](https://www.youtube.com/watch?v=vODv6vl2FhA)
[![Changelog](https://img.shields.io/badge/changelog-read-blue)](CHANGELOG.md)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue)](LICENSE)
[![Dependencies](https://img.shields.io/badge/runtime%20dependencies-none-blue)](package.json)

</div>

<div align="center">

[<img src="store/film-poster.jpg" width="720" alt="Watch the film on YouTube, 1 minute 7 seconds: which language has the best Wikipedia article?">](https://www.youtube.com/watch?v=vODv6vl2FhA)

<sub>[Watch the film on YouTube](https://www.youtube.com/watch?v=vODv6vl2FhA) (1:07, with sound). [Film credits](store/VIDEO-CREDITS.md)</sub>

</div>

![Wikiweigher on the English article for Onigiri: the Japanese version ranked best overall and best sourced at 5.3k words and 116 references, with the English version second at 1.4k words and 23 references](store/screenshots-1.1.0/1-best-version.png)

<div align="center"><sub>A real run on the English article for Onigiri, one of 50 language versions. Japanese leads on both length and references; the English article is second. Rows are ordered on length and sourcing together, so the longest article is not always first.</sub></div>

**An article can exist in more than 200 languages, and nobody has time to compare them.** Wikiweigher does it in seconds.

---

- **It reads prose, not bytes.** References, navigation and infoboxes come out before anything is counted.
- **It marks the language you are on when nothing else scores higher.** No verdict is invented to justify moving you.
- **Word counts are corrected for how compactly each language writes**, measured rather than guessed.
- **No server, no account, no analytics.** It calls Wikipedia and Wikidata's public API and nothing else. The translate button opens Google Translate in a tab, and only when you press it.

| | |
|---|---|
| **Size** | About 620 KB packaged, no runtime dependencies |
| **Needs** | Chrome, any Chromium browser, or Firefox |
| **Tested** | 187 unit tests, plus nine browser sweeps against live Wikipedia |

## What it measures

| Signal | Why it is there |
|---|---|
| Prose words, references excluded | An article padded with citations should not outrank one with more to say |
| Reference count | Length and sourcing are different virtues, so they are scored separately |
| Featured and Good badges | A community quality judgement, capped at 5% of the score: enough to settle a near-tie, not enough to overturn a clear gap |
| Verbosity factor | Vietnamese needs 1.44 words where English needs 1, Korean 0.67; without this, verbose languages win by default |

Length and references are weighted 50/50 by default. You can move the slider, or pick Most
complete or Best sourced.

The verbosity factors are measured against the Universal Declaration of Human Rights, the same
text in every language. They cover 220 languages. The rest, mostly very small Wikipedias, are
counted as they are.

## Install

| Browser | Install from | Status |
| --- | --- | --- |
| Chrome | [Chrome Web Store](https://chromewebstore.google.com/detail/liepeplciapidcddoaihbemdhgijceja) | Published |
| Firefox | [Firefox Add-ons](https://addons.mozilla.org/firefox/addon/wikiweigher/) | Published |
| Edge | [Chrome Web Store](https://chromewebstore.google.com/detail/liepeplciapidcddoaihbemdhgijceja) | Works after allowing extensions from other stores |
| Brave, Vivaldi | [Chrome Web Store](https://chromewebstore.google.com/detail/liepeplciapidcddoaihbemdhgijceja) | Works as is |
| Opera | [Chrome Web Store](https://chromewebstore.google.com/detail/liepeplciapidcddoaihbemdhgijceja) | Needs Opera's Install Chrome Extensions add-on |

Or build it yourself:

```bash
npm install && npm run build          # chrome, loads from the repository root
npm run build:firefox                 # firefox, writes firefox/
```

Load the folder at `chrome://extensions` with Developer mode on, or at
`about:debugging` on Firefox, then open a Wikipedia article that exists in several
languages.

## When something breaks

The card says what failed and offers Retry and Report. **Report a bug** saves one file on your
computer, and you attach it to an email or to a GitHub issue. You can read it first. It holds
your browser and system, the settings you changed, and what the extension did on its last runs.
GitHub issues are public, so that file leaves out the article's name; the form has its own field
for it, which you can clear. Never the full page address, never your history. Details are in the
[privacy policy](store/PRIVACY.md).

## What it cannot do

- **Judge whether an article is any good.** It measures how much there is and how well it is cited, which is not the same as correct, current or neutral.
- **Rank every language.** It takes exact counts for the 6, 12 or 24 you ask for, out of the 50 strongest candidates. Anything past that is not measured.
- **Read a language's quality conventions.** A wiki that cites generously and one that cites sparsely are compared on the same scale.

## Prior art

[WikiRank](https://wikirank.net/) scores article quality across languages as a separate site
with a closed formula. What is different here is doing it on the page you are already
reading, with references removed from the count and every figure shown next to the ranking.

---

Wikiweigher is an independent, unofficial extension. It is not affiliated with, endorsed by,
or sponsored by the Wikimedia Foundation.

Pictures show Wikipedia articles, written by Wikipedia contributors and licensed
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Photographers and sources are in
[NOTICE.txt](store/screenshots-1.1.0/NOTICE.txt). Browser names are trademarks of their owners
and only show where Wikiweigher works.

[Contributing](CONTRIBUTING.md) &middot; [Security](SECURITY.md) &middot; Apache-2.0, &copy; 2026 Intactdots
