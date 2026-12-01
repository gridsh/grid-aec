# 2026-12-01: areas as ranges when a size or a wall thickness is give-or-take (CMD-97)

## For people

- A room marked give-or-take (a `tolerance` on the whole room in the plan's `marks`) now has its
  area given as a range, and so do the gross areas when the thickness of the outside walls is
  marked assumed or give-or-take. Each range says why: which rooms and how many walls it rests on
  (CMD-97).

## For agents

- `grid_areas`: a mark on a whole room with a `tolerance` gives that room's `sureness` (`source`,
  `plusMinus`, `percent`) as half the tolerance on each side of the room; a mark on a wall's
  `thickness` adds half its tolerance on each face to the rooms against it and gives the gross
  totals a range. `sureness` gains `reasons`, a list of `{ kind: room | thickness |
  thicknessAssumed, count }`. New `grossSureness` (`grossInternal`, `grossExternal`, each in the
  shape of `sureness`) on the answer and on each floor, only when the outside walls' thickness is
  marked. An assumed thickness with no tolerance gives `plusMinus` and `percent` null. A plan
  with no such mark answers as before.
- No new code in the record.
