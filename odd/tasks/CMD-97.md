# CMD-97: areas as ranges when a room's size or a wall's thickness is give-or-take

## Outcome

- A room marked give-or-take (a mark on the whole room with a `tolerance`, in metres) gives its
  net area with a range and says why, as a room whose walls are marked already does.
- A wall whose thickness is marked (`value: thickness`), most often `assumed` with a tolerance,
  gives the room areas against its faces, and the gross internal and gross external areas, a
  range. A thickness marked assumed with no tolerance says the range is not stated.
- Each range names its reasons: how many rooms are marked give-or-take and how many walls have a
  thickness that is assumed or give-or-take.
- Nothing changes for a plan with no such mark.

## Design

- `packages/cli/src/quantities/areaRanges.ts` (new): the rule in one place. `roomRange` reads a
  room's own mark and its walls' thickness marks; `grossRanges` reads, per floor, the thickness
  marks on the walls that face outside (`planWallSides`, stretch by stretch).
- Rule, in Grid's own words: a room mark's tolerance is on each length of the room, so each
  face may move half of it; a thickness tolerance moves each face of a wall half of it, the
  wall's centre line staying where it is. A room's range adds each side times its face's move.
  A gross range adds the outside walls' lengths times half the thickness tolerance (corners
  are left out: a first-order figure, said so in the rule).
- `quantities/areas.ts`: `AreaSureness` gains `reasons`; `roomSureness` calls `roomRange`; floors
  and the plan gain `grossSureness`. Sums reuse `sumSureness`.
- `mcp/readTools.ts`: the sentence gains its reasons, and the gross lines their range. Words go in
  `messages/en.ts` and `es.ts`. The output schema lists `reasons` and `grossSureness`.
- No new tool, no new tolerance number, no schema change in `types/floorplan.ts`.

## Done

- `quantities/__tests__/areaRanges.test.ts`: a room give-or-take 0.5; a plan with no marks is
  unchanged; assumed thickness with a tolerance gives gross ranges and the room's; assumed
  thickness with none says not stated; inner walls leave the gross unmoved; the reasons.
- ownWords, tolerances and contract tests; typecheck, lint, build, scoreboard.
