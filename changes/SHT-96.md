# 2026-12-11: a door's way out under the roof's edge needs headroom, a head under the roof room for a lintel, and a window no eave across it (SHT-96)

## For people

- `grid ci` fails a door to the outside whose way out passes under the roof's edge or soffit lower
  than the door's head, or than 2.00 m over its threshold, whichever is higher: a cabin under a 45
  degree roof with 0.50 m of overhang brings its edge down to 1.75 m in front of a 2.10 m front
  door. The line names the edge's height, the most overhang on that side that clears it and the
  eaves height that would: "the roof's edge over its way out at 1.75 m, under the 2.10 m it needs
  (its head 2.10 m, 2.00 m to walk under), on Floor "Ground floor"; an overhang of at most 0.15 m
  on that side, or the eaves at 2.75 m". A door kept so on purpose may be listed in the plan's
  `accepted` (SHT-96).
- `grid ci` warns on a door or window whose head stands less than 0.15 m under the roof's
  underside at a face of its wall, too little for a lintel, and on a window whose head stands above
  the roof's edge in front of it, so the eave crosses it on the elevation. `grid check` names all
  three (SHT-96).

## For agents

- `grid_ci` and `ciPlan` run one check more, after "doors and edges above the ground reach it or
  are guarded": "doors and windows clear of the roof's edge". It fails with `opening/eave-low`
  (`where` the door's id then its room's; a design finding, which `accepted` may keep, C48) and
  warns with `opening/head-at-roof` and `opening/eave-over-window` (`where` the opening's id then
  its wall's).
- `grid_check` and `checkPlan` give the three codes as `worth-a-look` lines, each `found` the
  check's own sentence with its figures: "The roof's edge over the way out of door "front" comes
  down to 1.75 m, under the 2.10 m it needs: …", "Door "front" has its head at 2.10 m, leaving 0 mm
  under the roof's underside at a face of wall "s" (2.10 m): …", "Window "w1" has its head at
  2.10 m, above the roof's edge in front of it at 1.61 m: …".
- New limit `walkHeadroom` (2 m), Grid's own size; `headClearance` (0.15 m) now also decides
  `opening/head-at-roof`.
- `eaveHeadroom` and `eaveHeadroomIssues` in `@ongrid/floorplan/geometry` give the doors, heads and
  windows as data.

## Codes

| `opening/eave-low` | {label} opens under the roof's edge, lower than a person walks out | the roof's edge over the way out of a door at least as high as the door's head and {walk} m over its threshold |
| `opening/head-at-roof` | {label} has its head close under the roof | at least {limit} mm between the head of an opening and the roof's underside at either face of its wall |
| `opening/eave-over-window` | {label} has its head above the roof's edge in front of it | a window head no higher than the roof's edge in front of it, so the eave does not cross it on the elevation |
