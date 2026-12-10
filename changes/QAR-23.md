# 2026-12-10: grid ci fails on set-backs, dimension chains, open wall junctions and rooms no entrance reaches, and a plan can accept its design choices (QAR-23)

## For people

- `grid ci` now fails when the building stands nearer an edge of its plot than the set-back asked
  from it, or past the edge, with the distance found, the distance needed and how far to move:
  "2.96 m from the north boundary, 3.00 m needed; move 0.04 m south". A change that moves the
  building into its set-back ends with that line (QAR-23).
- `grid ci` adds up every dimension chain of the floor plans, the elevations and the sections
  against the overall size it is drawn against, and each plan's overall size against the
  building, and fails one that does not close with both numbers: "parts 10.89 m, overall
  11.85 m". A plan of more than 600 walls has its floor plans' chains added up, and a warning says
  its elevations' and sections' were not (QAR-23).
- `grid ci` fails a wall that stops short of its corner, leaves a gap in a straight side or runs on
  past its corner, with the gap and the end to move (QAR-23).
- `grid ci` fails a room no entrance reaches, naming the nearest room it could open to: "a door to
  Room "Hall"" (QAR-23).
- A plan may list the design findings its person keeps on purpose in `accepted`, each with its
  code, where it is and why. `grid ci` reports one as accepted, with the reason, and passes. Only
  design findings can be accepted (a set-back, a boundary, a room reached by choice); a
  contradiction listed there still fails, and the line says it cannot be accepted (QAR-23).

## For agents

- `grid_ci` and `ciPlan` run four checks more, after the eight: "the building inside its
  set-backs", "dimension chains close", "wall junctions closed" and "every room reached from an
  entrance". They fail with these codes they reuse: `plan/setback-short`, `plan/over-boundary`,
  `wall/short`, `wall/gap`, `wall/overrun`, `room/no-route-out`, `room/no-route-to-door-out`,
  `room/no-door`, `floor/no-exit` and `floor/no-stair`; and with the new `dimension/` codes below.
  A set-back finding's `where` is its edge, as `edge:3` and `edge:north`.
- New plan field `accepted` (C48): `[{ code, where, reason }]`, optional and never defaulted
  (version 1). A failing design finding whose code and one of whose `where` ids an entry names is
  reported with `severity` `accepted`, listed last, its line ending with the reason; it counts in
  neither `fails` nor `warns`. A contradiction an entry names keeps `severity` `fail`, and its line
  ends "listed in accepted, but a contradiction is no design choice and cannot be accepted".
- A change tool's answer ends with a new failing set-back, chain, junction or reachability finding
  as it ends with any other `grid_ci` finding the change made new.
- New limit `chainDrawingsWallsMost` (600 walls); `setLength` now also decides when a chain closes.

## Codes

| `dimension/chain-not-closed` | {thing}: its parts add up to {parts}, but its overall size is {overall} | parts that add up to the overall size, and an overall size the same as the building's, to {within} |
| `dimension/chains-not-checked` | {thing}: their dimension chains were not added up, as the plan has more than {most} walls | a plan of {most} walls or fewer, for grid ci to draw every elevation and section |
