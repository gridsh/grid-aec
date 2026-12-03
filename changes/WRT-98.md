# 2026-12-01: squaring a scan can turn the plan onto the page or a given angle (WRT-98)

## For people

- Squaring a scanned plan used to leave the whole plan on its own main directions, so a plan read
  off a tilted photo could be squared and still sit a few degrees off the page. It can now be
  turned onto the page, or onto an angle you give, and the answer says which it did (WRT-98).

## For agents

- `grid_square_scan` takes `to_page` (walls along x and y) or `to_angle` (degrees
  counter-clockwise from the page's x axis, taken to a quarter turn), not both. The squared walls
  turn as one piece about their centre and the answer's first line says what they were turned
  onto. With neither it works as before, onto the plan's own main directions. No new code in the
  record.
