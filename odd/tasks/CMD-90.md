# CMD-90: one design in several sizes, one set of types and one table across them

## Outcome

- A design made in several sizes (a cabin kit in three sizes, a flat type in two widths) is held
  once: one rooms text with a name for each figure that changes with the size (`$width`,
  `$depth`), the sizes with their figures, the types every size shares and which parts take
  them. It lives in one file beside the plans, `<name>.sizes.json`, and one call,
  `grid_write_sizes`, writes every size's plan from it (`<name>-<size>.json` beside it).
- The sizes share one list of wall, door and window types (C24 `types`, as the plan file holds
  them). A change to a type is one call (`grid_write_sizes` with `types`): the design keeps the
  change and every size is written again with it, so a window type made wider is wider in every
  size at once, where before it was one change per plan.
- Every write answers with one take-off table across the sizes, a column per size: the floor and
  wall areas, the walls by kind and by type, the doors and windows by type and size, the slab
  and roof. After a change it gives the difference, row by row and size by size, between the
  plans before the call and after it.
- `grid_sizes` reads the design back: its sizes, their files, which size was changed by another
  tool since the design last wrote it (so writing again would lose that change), and the same
  take-off table. Given `plans` instead of a design, it gives the table across any plans.
- Safety: a size changed since the design last wrote it is never written over unless `replace`
  is true; every size written is recorded in its own change log, so `grid_undo` on one size puts
  it back. Nothing a plan already stores is rewritten: a size is a plan like any other, written
  through the rooms-text writer.

## Design

- `packages/cli/src/sizes/design.ts`: the design file. Read and written through the project's
  files (`fs/projectFiles.ts`); its fields: `version`, `rooms` (the text), `sizes` (each a name,
  its figures and its plan file), `types` (checked by the plan schema's `PartTypesSchema`),
  `parts` (a part's id to its type's id) and `written` (each size's file and the revision the
  design wrote). The size names, figure names and values are checked here with one refusal each.
  A figure name that is also a unit's setting in the text is refused (`$name` would mean two
  things). The file holds no `walls`, `rooms` list or `written` stamp of a plan's, so no reader
  takes it for a plan.
- `packages/cli/src/sizes/write.ts`: for each size, the text with its figures put in, written by
  `writeRoomsIntoProject` (the one writer of rooms text, whose checks and answer every size
  gets), then the shared types written into the file and each part's type set from `parts` or
  the types' `defaults`: a door or window given a type takes the type's size (its own taken out,
  as `grid_change_type` does, keeping its near edge where the text put it); a wall keeps the
  thickness and height the text's walls lines give it, and states only what differs from its type.
  One change-log entry per size (`recordChange`), under the size's lock. A size changed since
  the design wrote it is refused before anything is written, with every such size named.
- `packages/cli/src/sizes/table.ts`: the take-off table: rows from `planTakeoff` (floor area,
  ceiling, skirting, wall face, walls by kind), `wallTypeRuns` (walls by type), the doors and
  windows counted by type and size, and the slabs and roofs; one value per plan, and the
  difference between two tables row by row.
- `packages/cli/src/mcp/sizesTool.ts`: `grid_write_sizes` (`write-file`) and `grid_sizes`
  (`read`), registered in `serveTools.ts` after `grid_copy_plan`; nothing else in that file.
- Decided: the design is its own side file and the sizes are ordinary plans, so no plan names its
  design and no new field enters the plan's schema; the shared types are copied into each size
  when it is written, and the design's list is the one changed. A convention by which a plan
  reads its types from another file would need a number in `types/floorplan.ts`, which this
  change does not take.
- Docs: `docs/sizes.md` with a row in the README's table; `docs/tool-server.md`; AGENTS.md's
  tool list and count. Fragment `changes/CMD-90.md`.

## Done

- `packages/cli/src/sizes/__tests__/`: a three-size design writes three plans whose rooms have
  the sizes' figures; every plan holds the design's types; a window type made wider in one call
  is wider in all three plans; the table has a column per size and the difference names the
  window rows; a size changed by another edit is refused without `replace` and nothing is
  written; a figure missing from a size, an unknown `$name` and a name shared with a unit setting
  are refused; each size's change log has the write.
- `packages/cli/src/mcp/__tests__/`: both tools through the server; the tool list tests (order,
  count, ceilings), `everyPath`'s slots for `design` and `plans`, the own-words count and the
  contract test; typecheck, lint, build and the scoreboard, unchanged.
