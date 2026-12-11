# 2026-12-11: grid ci --composed checks a set made with grid compose against the plan (SHT-83)

## For people

- `grid ci <plan> --composed <set.pdf>` checks a set you composed yourself with `grid compose`,
  reading `<set>.parts.json` beside the PDF; a set with no parts file is refused. It finds a Grid
  part drawn from an earlier version of the plan, with the `grid part` command that draws it
  again; a scale written by a drawing that is not the scale it prints at, on its page or on the
  paper it names (`1:100 at A3`); a section, elevation or detail mark naming a sheet that is no
  page of the set; text over a line or another text, with the move that clears it; text under the
  least height, Grid's or the firm's; and an element marked `data-grid-part` that Grid cannot
  read. Every line names the page and the place on it in millimetres. See
  [docs/ci.md](../docs/ci.md#composed-sets).
- A firm's `firm-standards.json` may state `smallestText` in `sheets`, the least text height on
  the paper in millimetres the composed checks hold a set to.
- `grid compose` writes a plan part's `placedScale` and `transform` from the part's own
  millimetres: a part placed whole on an A3 page at 1:50 now says 1:50.

## For agents

- `grid_ci` takes `composed`, the PDF's path, and answers `composed`: the PDF, the parts file and
  each page's `page`, `file`, and the `number` and `title` read on it (`null` with no
  `composed`). Six new codes, below; `pages/part-stale`, `pages/scale-written` and
  `pages/sheet-missing` fail, `pages/text-over-line`, `pages/text-small` and `pages/part-unknown`
  warn. Each line's `where` is `page:<n>`.

## Codes

| `pages/part-stale` | {label}: a Grid part drawn from an earlier version of the plan | every part on the pages drawn from the plan as it is now |
| `pages/scale-written` | {label}: a scale written by a drawing is not the scale it prints at | the scale written by each drawing the scale it prints at on its page, or on the paper it names |
| `pages/sheet-missing` | {label}: a mark names a sheet that is no page of the set | every mark naming a page of the set |
| `pages/text-over-line` | {label}: a text is printed over a line or another text | every text clear of the lines and of the other texts |
| `pages/text-small` | {label}: a text is printed less than {least} high | every text {least} high or more on the paper |
| `pages/part-unknown` | {label}: an element marked as a Grid part that Grid cannot read | every data-grid-part a part grid part drew, with its plan and scale |
