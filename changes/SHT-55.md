# 2026-12-02: the page order from sheet.json, and a site page that leads (SHT-55)

## For people

- A client sheet of a plan with a site or several buildings now has a site plan page, the plot
  seen from above with every building on it, straight after the cover and ahead of the floors. `pages` in the sheet file
  sets any other order, such as `["site", "cover"]`.

## For agents

- The sheet words take `pages`, a list of page names (`site`, `cover`, `floors`, `elevations`,
  `sections`, `areas`) in the order wanted; a name twice or an unknown name is refused naming the
  field. Pages left out follow in Grid's order. A client sheet of a plan with a site or more than
  one building has a `site` page, right after the cover by default; `grid_sheet`'s pages list says `site` as its
  kind. A check sheet is unchanged.
- No new code in the record.
