# 2026-12-10: no figure from a code, no country switch, no figure packs, no label (COD-9)

## For people

- Grid sets no figure of its own from any building code or standard. The room-size and escape-window checks, and every note that said they were not checked for want of a place, a use or a kind of building, are gone. What a check is set against is the person's own figures (from the brief) and the firm's own (from `firm-standards.json`); the rest of `grid check` is about the drawing itself: doors, stairs, passages, rooms with no way in (COD-9).
- The country is a plain fact. `site.country` is kept and still guides the units a guide suggests, the words for a floor and the currency of a quantity sheet; it switches no check, and `grid check --country` is refused as an unknown option (COD-9).
- Figure packs are gone: `figure-packs/<name>.json` is no longer read, `grid_measure what=figures` and the `french_figures` and `outdoor_rules` arguments of `grid_areas` are refused, and `docs/figure-packs.md` is deleted. A pack's numbers move into `firm-standards.json`, which `docs/firm-standards.md` explains step by step (COD-9).
- The firm's standards file holds five more measures: `entrance_door_clear_width`, `exit_door_clear_width`, `exit_door_height`, `door_step` (a most, not a least) and `ceiling_height`. Each part short of a figure is a `firm/` note under "The firm's own standards" (COD-9).
- The label "General guidance, not your local rules" is no longer printed in any answer, file or sheet, in any language; the first line of an answer is its content (COD-9).

## For agents

- `grid_check`, `grid_mark_seen` and `grid_areas` take no `country`: a request that passes it is refused as an unknown argument naming the arguments the tool takes. `grid check` refuses `--country` the same way, naming the options.
- The record of `grid_check` and the rules report have no `place`, `withoutPlace`, `basis`, `lookupNotice`, `figures` or `label`; a line has no `figures`; a coverage entry has no `readFor`, `uses`, `buildings` or `wholeRooms`; the skip reasons `no_place`, `no_use`, `no_figures_for_place`, `above_escape_storeys`, `kind_not_said` and `not_for_building` are gone. The two rules `habitable-room-area` and `escape-opening` are gone. `Rule.source` is the plan-sanity check's own label only. `RESULT_VERSION` stays 1: no field changed meaning, fields were removed.
- No answer, `--json` output, tool schema, CSV, XLSX, DXF layer, IFC description, USDZ or sheet carries the label. The CSV's last row and the data's `label` field are gone, and so is the `label` option of `planToSvg`. The DXF layer `GRID-LABELS` stays and carries a floor's title in a file of several floors.
- `grid_measure what=access` sets a number only against the person's own figures; `figures.code`, the code figures of the access sheet and `confirmedFigure` are gone. Area readers give both gross areas, the inside face first, unless `gross` asks for one (`gross.chosen` is `asked` or `none`).
- Marks: `grid_mark_seen` and the marks file carry no `country`; a marks file that still holds one is read and the key ignored. `grid_rename_room`'s `checks` lists are always empty: no check goes by a room's use.
- Library: `checkPlan` and `planAreas` take no `country`; `@ongrid/rules/store` and the lookup prompt are not exported any more; `GENERAL_GUIDANCE_LABEL` is not exported.
- The firm's file: five measures added to `FIRM_MEASURES`, each with a `bound` of `least` or `most`; `report.firm.standard.most` says a `most`. Retell a report with no verdict on the plan.
- `grid_ci`'s answer carries `accepted`, the count of accepted findings (FIX-3's line, in the output fields, the tool's schema and `docs/ci.md`).

## Codes

Removed, with the checks that gave them:

- `room/too-small`, `room/no-escape-opening`, `room/escape-window-too-small`, `room/escape-window-too-high`
- `floor/not-checked-no-use`, `floor/not-checked-sizes-for-building`, `floor/not-checked-escapes-for-building`, `floor/not-checked-above-escape-storeys`
- `plan/not-checked-sizes-for-place`, `plan/not-checked-escapes-for-place`, `plan/not-checked-sizes-for-building`, `plan/not-checked-escapes-for-building`, `plan/not-checked-building-kind`

Added, for the firm's new measures: `firm/entrance-door-clear-width`, `firm/exit-door-clear-width`, `firm/exit-door-height`, `firm/door-step`, `firm/ceiling-height`.

Removed arguments and options: `--country` (`grid check`), `country` (`grid_check`, `grid_mark_seen`, `grid_areas`), `french_figures` and `outdoor_rules` (`grid_areas`), `what=figures` (`grid_measure`), the `label` field of every answer and record, the `label` option of `planToSvg`.
