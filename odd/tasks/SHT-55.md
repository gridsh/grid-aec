# SHT-55: sheet.json sets the order of the pages, and a site leads the client sheet

## Outcome

An agent or person can put the pages of a client sheet in the order they want with `pages` in the
sheet words (`<plan>.sheet.json` or the `sheet` argument of `grid_sheet`). A plan with a site
(a plot, or things on it) or with several buildings gets a site page, the plot seen from above with
every building on it, and the client sheet opens on it unless `pages` says otherwise. An investor
sheet opens on the site plan, not on a small 3D picture.

## Design

- `types/sheet.ts`: `pages`, a list of page names from `SHEET_PAGE_NAMES`: `site`, `cover`,
  `floors`, `elevations`, `sections`, `areas`. A name twice, or a name that is not one of these,
  is refused naming the field. Naming a page the sheet has none of (a site on a plan without one)
  is not an error: there is nothing to place. Pages not named follow the named ones in the default
  order, so no page is lost by leaving it out.
- `sheet/pageOrder.ts` (new, pure): `siteLeads` says when a plan has a site page, and `inOrder`
  puts a client sheet's bodies in the order asked, else the default: the site first when there is
  one, then the pages as before.
- `sheet/pages.ts`: a `site` page kind with a `site` picture, made from `siteBody` for a client
  sheet only; one small hook in `clientBodies` and `sheetPages`. A check sheet takes nothing from
  sheet.json and keeps its pages.
- `sheet/pdf.ts`: draws the site page with the viewer's `sitePlanPicture` in the sheet's look, in
  a box under the header; its notes flow under it.
- Words: `sheet.site` (the page title) in `messages/en.ts` and `es.ts`.
- The tool's schema and `docs/commands.md` say what `pages` takes.
- No new convention number, no tolerance.

## Done

- Tests: `sheet/__tests__/pageOrder.test.ts` (the order, the default, names left out) and
  `types` words tests (a name twice, an unknown name); a plan with a site opens on the site page, a
  plan without keeps its pages, a sheet with `pages` puts the cover first.
- ownWords, tolerances, messages contract; typecheck, lint, build, scoreboard.
