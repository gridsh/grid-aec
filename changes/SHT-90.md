# 2026-12-12: the plan's key figures as data, and the figures a composed set writes in its own words held to them (SHT-90)

## For people

- `grid figures <plan>` prints the plan's key figures, the ones a cover or a report gives of the
  building, as Grid's own cover prints them: the footprint and the plot, the net and gross areas
  in all and by floor, each outdoor space's size and area (a deck among them), the storeys, each
  sloped roof's ridge and eaves above the floor and the ground, the top of the roof, each
  parapet's top, each roof's pitch, the glass of each wall that is mostly glass, and the rooms,
  bedrooms, doors, windows and flats counted. Each comes in the plan's units, with the words it
  answers to in English and Spanish. See [docs/areas.md](../docs/areas.md#key-figures).
- `grid ci <plan> --composed <set.pdf>` now fails a line of your own pages that names a key
  figure and writes another: a cover giving the cabin's building height as 3.05 m, where the top
  of its 50° roof is 5.13 m above the ground, or its pitch as 45°; a deck written 7.2 × 3.0 m where
  the plan has 9.8 × 3.0. It fails a line that gives a door's or window's mark a size or sill the
  schedule does not (`D4 0.80 m wide` where the schedule has 0.70 m), and, as on Grid's own sheets,
  a figure in another unit than the plan's and Grid's name or an id on a page. Each line gives the
  page, the place in millimetres and the figure to write. Grid does not read sentences that are
  not figures. See [docs/ci.md](../docs/ci.md#composed-sets).
- Grid's own cover prints the same figures as before, byte for byte; they now come from the same
  key figures.

## For agents

- New reading tool `grid_figures`, after `grid_fit_on_site`, in the `areas` group: `plan` only.
  Its answer's `figures` holds each figure's `key` (`footprint.length`, `gross`, `net:<floor>`,
  `deck:<item>.length`, `storeys.above`, `top.ground`, `ridge.floor:<floor>`, `pitch:<floor>`,
  `glass:<wall>`, `count.bedrooms`, `count.use:<use>`, `count.flats:<type>`), `kind` (length, area,
  angle, count), `name`, `words`, `value` and `unit` in the plan's display units, `text` as
  printed, `metric` and, for the two sides of a size, `group`. The command `grid figures` runs it;
  the library's `keyFigures(plan, { language })` gives the same figures.
- The guide's "Your own set" points the cover's key figures to `grid_figures`.
- Four new codes, below, all failing, run by `grid_ci` with `composed` as two more checks after
  SHT-89's. Each line's `where` is `page:<n>` and, for `pages/figure-differs`, the figure's key.
- A composed page's figures are read as lengths (`5.85 m`, `585 cm`, `16'-10"`), sizes with a
  times sign (`9.80 × 3.00 m`) and angles (`50°`, `50 degrees`) too, beside SHT-84's areas, levels
  and counts.
- Two new figures in the tolerances: `keyFigureGlassShare` and `pagesWordGapMost`.

## Codes

| `pages/figure-differs` | {label}: a figure in the set's words is not the plan's key figure | every key figure the words of the set name written as grid_figures gives it, to the places written |
| `pages/opening-differs` | {label}: a size written for a door or window mark is not the schedule's | every width, height and sill written for a mark the schedule's for it, to the places written |
| `pages/unit-mixed` | {label}: a figure is written in a unit that is not the plan's | every figure on a page in the plan's display unit |
| `pages/software-trace` | {label}: an id or the software's name is written on a page | only the plan's names, the marks and the firm's words on a page |
