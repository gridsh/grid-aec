# 2026-12-12: grid ci --composed holds a composed set to being whole: every kind of drawing its plan needs, a drawing list that is the set, a mark for each section, and its pages filled (SHT-89)

## For people

- `grid ci <plan> --composed <set.pdf>` now fails a composed set that leaves out a kind of drawing
  its plan needs: a plan of a floor, a second section, a section through a stair, an elevation of a
  side, the site plan, a schedule of the tags its parts draw, or a drawing list. Each line names
  what is missing and gives the `grid part` command that draws it; a drawing left out on purpose
  goes in the plan's `accepted`, with why.
- It fails a drawing list that is not the set: a row for a page the set lacks, a page on no row, a
  title that is not the page's, or a scale that is not the one its drawings print at (`A-12` given
  at 1:50 where its plan prints at 1:100). It fails a section marked on no plan, and a section
  mark on a plan with no section in the set.
- It warns of a page its drawings leave empty (under 0.35 of its drawing area, naming the smaller
  paper that holds them: the sample house's ground floor at 1:50 covers 0.09 of an A1 page and 0.44
  of an A3), of a drawing alone on its page at a smaller scale than fits (a 9 by 14 m floor at
  1:100 on A3, which fits at 1:50 turned), and of floors' plans at one scale that do not stand at
  one place on their pages. See [docs/composed-sets.md](../docs/composed-sets.md#what-a-whole-set-holds),
  which says how a page's drawing area and its strip are found.

## For agents

- Six new codes, below. `pages/kind-missing`, `pages/list-differs` and `pages/mark-missing` fail;
  `pages/sparse`, `pages/scale-small` and `pages/floors-apart` warn. `grid_ci` with `composed` runs
  them, as two more checks after SHT-84's. Each line's `where` is `page:<n>` and the part, the
  sheet number or the section; `pages/kind-missing`'s is what is missing (a floor's id, a stair's
  rooms' ids, a side, `sections`, `site`, `schedule:doors`, `schedule:windows`, `schedule:walls`
  or `list`), and it may be listed in the plan's `accepted` (C48), as a design finding is.
- Seven new figures in the tolerances: `pagesMarkReach`, `pagesScaleSame`, `pagesMargin`,
  `pagesStripLeast`, `pagesStripLine`, `pagesSparseShare` and `pagesFloorsApart`.

## Codes

| `pages/kind-missing` | {label}: a kind of drawing the plan needs is not in the set | a plan of each floor, two sections and one through each stair, an elevation of each side, the site plan, a table of each kind of tag drawn and a drawing list |
| `pages/list-differs` | {label}: the drawing list is not the set | a row in the drawing list for each page, with its number, its title and the scale its drawings print at |
| `pages/mark-missing` | {label}: a section has no mark on a plan, or a mark no section | each section marked on a plan of the set, and each section mark drawn with its section |
| `pages/sparse` | {label}: the drawings fill too little of the page | the drawings covering {least} of each page's drawing area or more |
| `pages/scale-small` | {label}: a drawing is at a smaller scale than its page allows | each drawing alone on its page at the largest usual scale that fits it, turned or not |
| `pages/floors-apart` | {label}: the plans of two floors at one scale do not stand at one place on their pages | every floor's plan at one scale standing where the others do on their pages, so they register |
