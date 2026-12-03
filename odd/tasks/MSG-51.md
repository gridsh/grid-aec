# MSG-51: a draft Japanese message file

## Outcome

- A plan whose display language is `ja`, or a command or tool call asked for `ja` (`--lang ja`,
  `language: "ja"`, `ja-JP`), gets Grid's own words in Japanese where the file has them: the
  label, the list joiners, how a line names a part, the drawing's key, notes and facades, and the
  sheet's title block, headings and schedules. A key the file lacks is said in English, as for
  every draft language; it is never said in another language in its place.
- Room uses have a Japanese label each (`寝室`, `台所`, `浴室`), a person's own Japanese words for a
  use (`洋室`, `トイレ`, `廊下`) are read as that use, and the one floor of a plan with no floor list
  is named `1階` in Japanese.
- The file is marked `draft translation, not reviewed`, in the file, in `DRAFT_STATUS` and in
  `docs/languages.md`. No AI is recorded as its reviewer.
- The line that names the languages Grid has words for names `ja (a draft, in part)`.
- The approval-word check holds Japanese lines to the same rule as the others: no line reads as a
  pass or an approval.

## Design

- `messages/ja.ts`: a partial table (`Partial<Messages>`), as `zh.ts` is. `say` falls back key by
  key to English, so no change to the fallback.
- `messages/languages.ts`: `ja` joins `DRAFT_LANGUAGES` and `DRAFT_STATUS`, with its ground floor
  name. Japanese writes a decimal point, the default, so no decimal entry.
- `messages/say.ts`: `loadLanguage('ja')` registers the file on demand, as the others.
- `messages/uses.ts`: a Japanese label for every room use and a short list of Japanese words that
  each mean one use (none that means two).
- `rules/result/approvalWords.ts`: one pattern for the Japanese words of a pass or an approval.
- The tests that quote the languages line get `ja (a draft, in part)` added.
- Nothing loaded is changed in place; the table is registered once.

## Done

- `messages/__tests__/japanese.test.ts`: the draft mark in the file, the status table and the
  docs; every key is an English key with its placeholders; a key it lacks is said in English;
  every use has one label that reads back as that use; the ground floor name.
- `rules/result/__tests__/japaneseWords.test.ts`: Japanese approval words refused, the file's own
  lines clean.
- An end-to-end `grid check` / `grid draw` with `--lang ja` answers with Japanese words and no
  "knows no language" line.
- typecheck, lint, build, ownWords, tolerances and contract tests; the scoreboard does not get worse.

## Left undone

- The rest of the keys (checks, reports, edits, descriptions) are English until a person writes them.
- A named architect who reads Japanese is to review every line.
