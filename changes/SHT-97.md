# 2026-12-12: ways past the furniture, the clear floor at each fixture, and rooms that carry their fixtures (SHT-97)

## For people

- `grid ci` warns where a room's fixtures leave a way through it narrower than a body: from each
  doorway to each other, and from the doorway it is entered by to its widest point, under 0.90 m,
  Grid's own indicator, or under the firm's `corridor_width` for the room. A hall 1.40 m wide with a
  post and a bench in it: "0.51 m from door "de" to door "dw", at its narrowest at (2.11, 0.82)
  beside lab bench "b1" and column "p1"" (SHT-97).
- `grid ci` warns where a fixture keeps less than 0.60 m of clear floor at a face it is used from:
  a bed's foot and sides, a wardrobe's or a cupboard's front, a table's and a WC's front and sides,
  or less than the firm's `fixture_clearance` in front of it. The line names the face and what
  stands there: "0.20 m of clear floor at its front, to the front of bed "bed"" (SHT-97).
- On a furnished plan, `grid ci` warns on a kitchen with no sink or no hob, a bathroom with no WC,
  no basin, or no shower or bath, and a bedroom with no bed. A room meant so may be listed in the
  plan's `accepted` (SHT-97).

## For agents

- `grid_ci` and `ciPlan` run one check more, after "doors and windows clear of the roof's edge":
  "rooms that can be used". It warns with `use/passage-narrow` (`where` the room, the two doorways,
  then the fixtures and columns at the narrowest point), `use/fixture-boxed` (`where` the fixture,
  what stands at its face, then the room) and `room/fixtures-missing` (`where` the room; a design
  finding `accepted` may keep, C48, reported as `accepted`). Each `fits` says whose figure it is:
  "Grid's own indicator for …" or "the firm's corridor_width … in "firm-standards.json"".
- `grid_ci` and `ciPlan` now read the firm's standards in `firm-standards.json` (`ciPlan`'s
  `project.firmStandards`) as well as its sheet list.
- A plan's `accepted` now also turns a design finding that warns into `accepted`.
- The check after a change runs only the checks that can fail, so these three are not in it.
- Grid's kinds carry `usedFrom`, the faces a fixture is used from: `toilet` and `table` their front
  and both sides, `bed` its front and a side (one may stand against a wall), `storage` its front.

## Codes

| `use/passage-narrow` | {label} leaves a way past its fixtures narrower than a body | a way at least {width} m wide past the fixtures from each doorway of a room to each other, and from the doorway it is entered by to its widest point: Grid's own indicator, or the firm's corridor width for the room |
| `use/fixture-boxed` | {label} keeps too little clear floor at a face it is used from | at least {space} m of clear floor at the foot and sides of a bed, the front of a wardrobe or cupboard, and the front and sides of a table or a WC: Grid's own indicator, or in front of a fixture the firm's clearance for its kind |
| `room/fixtures-missing` | {label} lacks a fixture its use needs | on a plan that is furnished, a kitchen with a sink and a hob, a bathroom with a WC, a basin and a shower or a bath (a shower room its shower), and a bedroom with a bed |
