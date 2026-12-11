# 2026-12-11: your own SVG pages made into one PDF, with what is on each page beside it (SHT-82)

## For people

- `grid compose <folder> --out <set.pdf>` makes one PDF of the SVG pages in a folder, a page per
  file in file-name order, each the size its width and height give in mm (an A3 landscape page is
  1190.55 by 841.89 points). The pages are drawn as vector, their text as text in the faces Grid
  ships. Beside the PDF it writes `<set>.parts.json`: on each page, the Grid drawing parts placed
  on it with the scale they print at, and every text and line with where it falls in page
  millimetres. A page holding anything Grid does not draw, such as a `foreignObject` or an
  `image`, is refused, naming the page and the element, and nothing is written. The same pages
  give the same bytes. See [docs/composed-sets.md](../docs/composed-sets.md).

## For agents

- New tool `grid_compose` (`folder`, `out`, `title`), in the view group: it answers `pdf`,
  `parts` (the parts file's path) and, for each page, its `file`, `width` and `height` in mm, the
  `parts` found (`part`, `scale`, `placedScale`, `box`) and the count of its `texts`; and
  `notCarried`, the font families drawn in Grid's sans. The parts file gives each part's
  `transform` from part millimetres to page millimetres, each text's `box` and `size`, and the
  `lines` outside the parts. `composeSetPdf(pages, options)` in the library does the same in
  memory. No new codes.
