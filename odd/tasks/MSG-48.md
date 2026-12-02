# MSG-48: document plan, item and door coordinates for 3D

## Outcome

An agent writing a hand-off for a 3D program no longer guesses. `docs/3d-files.md` has one
section, "Plan coordinates in each 3D format", that says how the plan's x and y become each
format's axes, that an item's `at` is the middle of its footprint and its `turn` counter-clockwise
degrees with `size` as width along its back by depth to its front, and what a door's `hinge` and
`swing` mean in the file. The `grid_export` description points at that page.

## Design

- The section goes into the existing 3D files page, after "Axes and units", so its headings stay
  stable. It covers GLB, OBJ, DXF and IFC in one table, then items, then doors.
- Only what the code does is written: items are written into a GLB and OBJ already in the world
  (no node holds `at` or `turn`); a door's leaf is a node on its hinge; `gridOpens` gives the
  direction.
- `grid_export`'s description gets one sentence naming `grid://docs/3d-files`. The commands and
  tool-server pages, which already link the page, get the section's anchor.
- A test (`export/__tests__/coordinates.test.ts`) holds the claims to a GLB read back with the
  reader's own code, so the page cannot drift from the file.
- No new code, tolerance or convention.

## Done

- The new test passes; the 3D export tests and the tool-list, ownWords and docs tests still pass.
- Typecheck, lint and build exit 0; scoreboard no worse.
