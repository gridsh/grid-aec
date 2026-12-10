---
name: grid
description: Use when the person wants to see, measure, check or change a floor plan kept in a Grid plan file (plan.json, or a folder grid init made), or asks about its rooms, doors, windows, areas or walls. Not for plans that exist only as pictures or PDFs.
---

# Grid

Prefer one Node script to many tool calls: import grid-aec, build with compileRooms and addOpening, check, measure and draw with checkPlan, planAreas and planToSvg.

grid://guide opens with that script: read it before a first plan. The plan's JSON Schema is grid://schema/plan.

Grid's tools work on one plan file inside the project folder. Pass `plan`, the plan file's path
inside that folder; in a folder `grid init` made, leave it out and the tools read `plan.json`.

1. Start with `grid_describe` to learn the rooms and what each door joins.
2. Answer questions about sizes with `grid_areas`, `grid_measure`, `grid_schedule` or `grid_takeoff`.
   Find, count and sum parts by any field or fact of the person's own (a fire rating, a
   department) with `grid_fields`, then `grid_find` or `grid_count`.
3. Show the plan with `grid_view` when the person wants to see it.
4. Run `grid_check` after any change, and tell the person what it finds. When they set a note
   aside, `grid_mark_seen` marks it seen with their reason and the name they give; it stays listed.
   With `firm-standards.json` beside the plan, the firm's own standards are set against it too,
   under their own heading, apart from the code figures (the firm-standards skill).
5. Before the first room, write the brief from the person's own words with `grid_write_brief`:
   each wish with its level and whether they gave it or you assumed it. Every change then
   says which lines are met and which missed; a line met never means a plan is allowed.
   Then write the plan rooms first, as below. For one sentence of request, one change: `grid_change_opening`,
   `grid_move_room_side`, `grid_merge_rooms`, `grid_split_room`, `grid_add_room`,
   `grid_stretch`, `grid_rename_room` or `grid_mirror`; each says what it changed, what it
   guessed and what it could not keep. Change the plan only when asked.
   Before a change, `grid_mark_start` keeps the plan as it is; after every save, `grid_diff`
   says what the change did, issues first, and names any change outside the rooms you meant.
   For a refurbishment, mark phases with `grid_start_works` (before the changes), `grid_set_phase` or `grid_phase_from`:
   `grid_diff` with since: phase says what the work does, and `grid_takeoff` with for=change costs it.
6. When a Grid tool's answer looks wrong, `grid_report_problem` drafts an issue about it.
   Grid sends nothing: show the person the draft and let them decide whether to file it.

Write a plan rooms first, the main way to write one: name the rooms with their inside sizes and neighbours, and the doors and windows by the rooms they join, and grid_write_rooms works out the walls.

The plan file is the source of truth; rooms text is a way of writing and reading it. To change a plan, read it back with grid_describe as=rooms, change the text and write it with grid_write_rooms. Each room's boundary is derived: never edit it by hand.

A room's size is to the inside faces of its walls, unless its line says centre or outside. A stair is a room used as stair on every floor it joins, in the same place (through <top floor> writes it once); a lift is a room used as lift. A room's use is one of Grid's words: an office is office, a toilet or a WC is toilet, and the room's name keeps the person's own word. Where one open space has parts, such as a kitchen open to a living room, the line between them is a dividing line with no thickness: open on the room line, or a virtual wall. An L-shaped room is one room, written with polygon and its inside corners.

Room names and ids go into every export (DXF, IFC, OBJ, GLB) and sheet, and travel with the plan file: put a person's name in one only when the person asks, and then say so once. Who sits where belongs in the occupancy file beside the plan (plan.occupancy.json), which no export carries.

Work in the person's units: settle them with the brief, from their words (12 ft, 1,800 sq ft, 4 m) or their place, and ask only when neither says. Record them with a display line in the rooms text (display ft-in, display m): Grid's drawings, figures and sheets follow it, and the plan file stays in metres. A length may carry its unit in one word (360cm, 12ft, 12'6").

Before the first change to a plan, check it has a version to compare with: Grid keeps the plan as it was as the marker start at the first change, unless a marker named start is there, and grid_diff with no since compares with it. since=first and since=last (or previous) name the plan before the first and the last change. To keep a version of your own, set a marker with grid_mark_start before the change; a marker is never replaced unasked.

Every report carries the label General guidance, not your local rules. When you retell what Grid said, start with its label, "General guidance, not your local rules", and keep it. Never give a verdict on the plan, such as that it is allowed, signed off or up to code: say what the checks found and what they did not check, which is general guidance and not the local rules. Give a figure as the figure used here, with its basis (the document, edition and clause, or where it was looked up) and its status, such as found by an AI and not yet checked by a person. The answers that apply no figure from a code (reading the plan, a picture, a count, a comparison) carry the label in their data and do not repeat it in their text: give it once, where you first give a figure or a check, and not at the head of every message.
