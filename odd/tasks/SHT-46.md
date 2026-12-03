# SHT-46: finishes, saved views and the author's branding on the client sheet

## Outcome

An agent making a client sheet for an interior or a listing no longer builds its own pages or
edits the PDF afterwards:

- A plan that names any finish gets two pages on its client sheet: each finish of each surface
  with its quantity (floor, wall faces and ceilings by area, skirting by length) and the rooms it
  covers, then each room's finishes with its floor area. The figures are `grid_schedule
  of=finishes`' own (`planFinishes`).
- The plan's saved views (VEW-3) are printed on views pages, 2 to 4 to a page, each with its
  caption. The sheet words choose which (`views`, each a saved view's name and a caption) and how
  many to a page (`viewsPerPage`); left out, every saved view is printed, captioned by its name.
- The sheet words take the author or studio (`author`), a logo (`logo`, a PNG or JPEG in the
  project folder), a brand colour (`brand`, `#rrggbb`) and a disclaimer (`disclaimer`). A sheet
  file with these is no longer refused.
- The sheet words take a paper for portals and screens (`paper`): `A3 landscape` (as before),
  `A4 portrait` or `square`.

## Design

- `packages/floorplan/src/types/sheet.ts`: the new fields, checked as the others are (a refusal
  names the field and the limit). `jsonSchemaOf` learns an enum, a whole number and a pattern so
  the tool's schema shows them.
- `packages/cli/src/sheet/sheetPaper.ts`: the page frame of each paper (size, margins, columns,
  the floor plan's box). A3 landscape's numbers are the ones `pdf.ts` had. On A4 portrait and
  square the floor plan stands above its table, at one size on every floor page.
- `packages/cli/src/sheet/finishesPages.ts`: the two finishes pages from `planFinishes`.
- `packages/cli/src/sheet/viewsPages.ts`: the views pages (pure: which views, their camera
  records, how many to a page) and their drawing (each view's still through `drawStill` with the
  view's camera record, as `grid draw --view` takes it, in a grid of cells with its caption).
- `packages/cli/src/sheet/brand.ts`: the logo read through the project's files (its header
  checked as a trace image's is), the views named checked against the plan, and the brand drawn:
  a bar in the brand colour at each page's top, table headings in it, the logo on the cover and in
  each footer, the author in the cover's top line and each footer, the disclaimer above each
  footer.
- Small hooks only in `pages.ts` (the client sheet's extra bodies, the paper and the brand on the
  sheet), `pdf.ts` (each layout function takes the page frame; the new picture kind) and
  `sheetFile.ts` (the logo and views read when the sheet is made). The elevations and sections are
  laid out at a true scale for A3 and stay on A3 sheets; on another paper the cover says so.
- The author's new words are checked for claims as the headline and paragraphs are (SHT-12): the
  author and each caption. The disclaimer is left out: it says what the sheet is not.
- Decided: the finishes pages come whenever the plan names a finish; the views pages whenever the
  plan saves a view, unless `views` is an empty list. The file name stays `<name>-client.pdf`.

## Done

- `packages/floorplan/src/types/__tests__` and `packages/cli/src/sheet/__tests__`: the new fields
  read and refused by field; the schema shows them; finishes pages with the quantities of
  `planFinishes`; views pages 2 to 4 to a page with captions, an unknown view refused; a logo
  drawn, a missing or false logo refused; the brand colour, author and disclaimer in the PDF;
  A4 portrait and square pages of that size with nothing past the footer.
- ownWords, tolerances, contract; typecheck, lint, build, scoreboard.
