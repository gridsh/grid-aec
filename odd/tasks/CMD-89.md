# CMD-89: the change in the mix and the lettable area in grid_compare, rooms paired by place

## Outcome

An agent comparing two options of a building of many small rooms of one kind (a self-storage
block, a hotel, a block of flats) reads what was lost and gained without counting by hand:

- For each later plan against the first, `grid_compare` gives the change in the mix of the
  lettable rooms by type: how many rooms of each type before and after and the difference, and
  the rooms in all (62 lockers of 1.50 × 3.00 m out, 16 units of 3.00 × 6.00 m in, 46 fewer in
  all). A room's type is its stated `roomType`, else its use and its inside size.
- It gives the lettable area before and after and the change, by the same rule and the same
  choice (`lettable_uses`, `lettable_tenures`) as the options table, so the two agree.
- Two rooms of one name are no longer read as one room that grew when they are not: when a
  room's net changes by more than a share of the larger (`compareResize`), it is the same room
  only when it stands in the same place (its box and the other's overlap by at least
  `comparePlace` of the two together). Otherwise the room of that name is listed as taken out
  and a new one of the same name, never "4.50 → 18.30".

## Design

- `packages/cli/src/quantities/compareMix.ts` (new, this change's own module):
  - `roomCalled(room)`: the name a room's row is listed by (its name, with its floor where the
    plan names one on several floors), moved here from `roomDeltas` so both read one rule.
  - `splitByPlace(a, b, rows)`: the rows of one name in both plans whose net changed by more
    than `compareResize` of the larger are checked by place; a row whose one room in each plan
    does not stand in the other's place (box overlap over box union below `comparePlace`, on the
    same floor) becomes two rows, the room taken out and the new one, each marked
    `notSameRoom: true`. A name held by several rooms in either plan is left as it was: it sums
    its rooms, and no one place is its. Boxes, not exact outlines: the rooms this is for are
    rectangles, and a box needs no polygon cut.
  - `mixChange(a, b, choice)`: the counted, lettable rooms of each plan (the rule
    `lettableFigures` uses, CNT-27's counting) grouped by type, the types whose count changed,
    the rooms in all and the lettable area, each `{ before, after, change }`; and `mixLine`, its
    one line, through the message files (`compare.mix.*` in `en.ts` and `es.ts`), at most six
    types named and the rest counted in the data.
- `packages/cli/src/quantities/compare.ts`: `comparePlans` passes its rows through
  `splitByPlace`; `RoomDelta` gains `notSameRoom`. The likeness search is unchanged.
- `packages/cli/src/mcp/readTools.ts`: `grid_compare` adds `mixChange` to each comparison's data
  and its line after the verdict; its description and output schema name it. Nothing else of
  the tool changes. The answer stays under its length: the types past six are in the data only.
- `packages/floorplan/src/geometry/tolerances.ts` and `docs/tolerances.md`: `compareResize`
  (0.25 ratio) and `comparePlace` (0.5 ratio).
- No new code in the record, no schema change, no new convention.

Decisions taken: the mix counts the lettable rooms only, since corridors, stairs and plant are
not what a mix is about, and a type is the firm's `roomType` first because that is what the
person called it. The place test uses boxes; a curved or turned room of one name that changed by
more than a quarter is judged by its box.

## Done

- `packages/cli/src/quantities/__tests__/compareMix.test.ts`: 62 small rooms replaced by 16
  large ones, four of the new ones sharing old names: the mix gives each type's change and the
  total, lettable before and after match the option rows, and the shared names are listed as
  out and new, not grown; a room stretched in its place still reads as grown; a room of one name
  on several rooms is left summed.
- `grid_compare` through the tool server (`packages/cli/src/mcp/__tests__/compareMix.test.ts`):
  the data carries `mixChange`, the text its line, and the net in the verdict is the options
  table's.
- `tools.test.ts` (answers short, schema), `ownWords.test.ts`, `contract.test.ts`,
  `tolerances.test.ts`; typecheck, lint, build and the scoreboard.
