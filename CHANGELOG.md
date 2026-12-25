# Changelog

## 1.1.0

Card

- Names the best version at the top, and says when yours is about as good.
- Shows words and references in their own columns, next to a bar for the overall score.
- The words shown are the corrected ones the ranking uses.
- Writes language names in your language, with the original name beside the winner.
- Uses your browser's language instead of the article's. You can still pick another one in settings.
- Shows the Wikiweigher logo, also when minimized.
- Opens below Wikipedia's languages button instead of on top of it, also when a banner appears later.
- Stays fully on screen and keeps its side when the page width changes.

Settings

- A live preview of the card shows what each change does.
- Pick the languages you read from a list instead of typing codes.
- "Completeness" is now "Languages to measure": 6, 12 or 24.
- Settings are translated in full, in 20 languages.
- A tidier toolbar window, with settings, the tutorial and rating one click away.
- Report a bug saves one file that shows what went wrong, even problems you did not notice.
- Email is private. The file for a public GitHub issue leaves out the article name.
- A new About page, with this list already open.
- The toolbar window greys out its buttons while Wikiweigher is off.
- Button text stays readable on light accent colors such as amber.
- The rating question waits 10 days and 10 articles, and stops once you answer.
- If you ignore it, it comes back after a month, three times at most.

Tutorial

- A new 45 second tutorial that shows what the extension saves you from doing by hand.

Fixes

- Word counts are now corrected for 220 languages instead of 46, all measured on the same text.
- Thai, Lao, Khmer, Burmese, Tibetan and Amharic articles no longer rank far too low.
- When Wikipedia asks to slow down, waits up to 15 seconds and retries, so fewer languages go missing.
- Articles laid out inside a table are counted instead of showing 0 words.
- Works on Chinese regional pages such as /zh-tw/ and /zh-cn/.
- Translations open in a language you read, also from Simple English.
- Norwegian, Cantonese, Alemannic and five other Wikipedias are recognized by both of their codes.
- Small grey text is darker and easier to read.
- No more unexplained dot on the toolbar icon after an update.

## 1.0.0

First release.

- Ranks the same Wikipedia article across its leading language versions.
- Measures prose words, excluding references and navigation.
- Counts references as a separate signal of how well sourced each version is.
- Reads Featured and Good article badges from Wikidata, worth up to 5% of the score.
- Adjusts word counts for how compactly each language writes.
- Names the best language to read, or marks the one you are on when nothing scores higher.
- Flags the best-sourced version when it differs from the overall winner.
- Offers a translate link when the winner is a language you do not read.
- Balanced, Most complete and Best sourced presets, plus a fine slider.
- Measures 6, 12 or 24 languages exactly.
- Light, dark and automatic themes, with seven accent colors.
- Drag the card anywhere on the page; it remembers where you left it.
- Minimize it to a pill, or close it for that page.
- Card text in 20 languages, following the article's language.
- Settings labels in 20 languages, with the longer explanations still in English.
- Alt+Shift+K opens the panel, Alt+Shift+E turns it on or off.
- Full keyboard navigation, visible focus, and reduced-motion support.
- Says what went wrong and offers Retry when Wikipedia cannot be reached.
- Support tab writes a bug report for you, as a GitHub issue or an email.
- Export, import and reset your settings.
- No server, no account, no tracking.
