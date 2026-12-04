# CNT-69: a pool, tank or pit inside a room

## Outcome

An agent puts an indoor pool, a tank set into the floor or a pit (a service pit, a sump) inside a
room as one item, never as a sunken room drawn inside another. It states the hollow's outline,
how deep it is, how deep its water stands and where its coping is, and Grid:

- cuts the room's slab over it, so the floor does not float over the water;
- draws it as a hollow with water: its edge and water marks in plan (a dry pit with its
  diagonals), its lining and water below the floor in section, and in 3D its lining, its water
  and a raised coping when it has one;
- leaves its outline out of the room's floor area, by a rule `grid_areas` states, so a pool hall
  no longer counts its water as floor finish;
- gives its water area, water depth and volume in `grid_takeoff`;
- says when a pool or pit states no hollow, when its water stands above its coping and when its
  outline crosses itself.

No wall, no room and no new convention number: it is an item (C6) with one more optional field.

## Design

- **Plan file** (`types/floorplan.ts`, C6 text, CNT-69): two kinds, `pool` and `pit`
  (`HOLLOW_KINDS`, fixtures), and an optional `hollow` on any item: `depth` (metres from the
  room's floor down to its bottom), `water` (metres of water over the bottom; unstated, dry),
  `coping` (metres its coping's top stands above the room's floor; unstated, flush) and
  `outline` (its edge, points in metres from `at` along its width and towards its front, turned
  with it; unstated, its footprint). A `tank` with `hollow` is a tank set into the floor. When an
  item states a hollow, `height` and `size` may be left out: `height` is read as the depth, `size`
  as the box round the outline. Plain words: swimming pool, plunge pool, sump, service pit.
- **The hollow** (`geometry/hollows.ts`, new): `itemHollow` (its outline on the plan, area,
  perimeter, levels, water area and volume), `hollowFault`, and the floor each room loses
  (`roomHollowArea`, `roomHollows`), worked out once per index as columns are.
- **Kinds** (`geometry/hollowKinds.ts`, new): the registry entries for `pool` and `pit`, with
  their own check `item/hollow-missing`.
- **Drawing** (`items.ts`): `itemSymbol` draws a hollow item by its outline: edge, water waves,
  or diagonals when dry. `itemSolid` raises it below the floor: lining bottom and sides
  (`hollowLiningDrawn`, a new drawing limit), the coping above the floor when raised, and its
  water as a block marked `water`. The 3D view (`Item3D`) draws water blocks in the site's water
  colour; the section (`section.ts`) gives them as water crossings, drawn as the site's water is.
  The IFC writes a hollow item from its bottom to its coping.
- **Slab** (`envelope.ts`): a new opening kind `hollow`, over each hollow item's outline, on its
  floor's slab (a sunken room's slab is cut too).
- **Areas** (`room.ts`, `areas.ts`, `docs/areas.md`): `roomFloorArea` takes the hollow's outline
  off (cut to the room); each room's figure carries `hollows` and each floor's `hollows`, and a note
  states the rule whenever a plan has one (the net rule's own words stay as they are, so the
  answers that quote it stay within their size). Every reader of room area (take-off floor finish, schedules, IFC net)
  follows. Free floor does not take it off twice.
- **Checks** (`items.ts`): `item/hollow-outline` (an error: the outline crosses itself or has no
  area; the item is left out), `item/hollow-overflow` (a warning: water above its coping),
  `item/hollow-missing` (a warning, the kinds' own: a pool or pit with no hollow). Their
  catalogue entries, English and Spanish words, and fragment rows. A hollow is not "too tall"
  for its room.
- **Take-off** (`cli/src/quantities/takeoff.ts`, `grid_takeoff`): `hollows`, each with its room,
  water area, perimeter, depth, water depth, coping and volume, a line and its rule.
- **Tool** (`grid_add_item`): `hollow` (its depth), `water` and `coping`, for a hollow at its
  footprint; a shaped outline is written in the plan file (`hollow.outline`). Built-in library entries
  `pool` and `pit`.
- Not here: rooms text lines for a hollow (the rooms compiler is another change's), a hollow that
  reaches into the storey below (checked by no one yet), and steps or a shallow end.

## Done

- `geometry/__tests__/hollows.test.ts`: a pool in a U-shaped hall: the slab opening, the room's
  floor area less the pool, the symbol, the 3D blocks (water below the floor), the section's water,
  the checks, the default size and height, and a turned shaped outline.
- `cli` take-off and `grid_add_item` tests for the new figures and arguments.
- The tolerances, own-words and contract tests; type check, lint, build and the scoreboard.
