# 2026-12-01: finishes, saved views and branding on the client sheet (SHT-46)

## For people

- A client sheet now prints the plan's finishes with their quantities and its saved views, 2 to
  4 to a page with captions, and takes the author or studio, a logo, a brand colour, a
  disclaimer and a paper for portals and screens (A4 portrait or square) from the sheet words
  (SHT-46).

## For agents

- `grid_sheet layout=client` and `grid sheet`: the sheet words (`sheet`, `<plan>.sheet.json`)
  take `author`, `logo` (a PNG or JPEG path in the project), `brand` (`#rrggbb`), `disclaimer`,
  `paper` (`A3 landscape`, `A4 portrait`, `square`), `views` (`[{ view, caption? }]`, up to 12)
  and `viewsPerPage` (2 to 4); the tool's schema shows them. A missing or false logo, or a view
  the plan does not save, is refused by name. Pages gain the kinds `finishes` (when the plan names
  a finish) and `views` (when it saves a view). On a paper other than A3 landscape there are no
  elevations or sections pages. No new code in the record.
