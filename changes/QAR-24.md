# 2026-12-10: grid ci checks the construction set's sheets against the plan, and --repeat builds the same bytes twice (QAR-24)

## For people

- `grid ci` now builds the construction set in memory, as `grid sheet` makes it, and checks what
  its sheets print. A door's, window's or wall's tag on a sheet that its schedule or the wall
  take-off does not list fails, naming the tag and the sheet: "Tag "D5": drawn on sheet A-03, in
  no row of the door and window schedule". So does a tag the schedule lists that no sheet draws
  (QAR-24).
- A sheet that writes a figure in a unit that is not the plan's (millimetres on a sheet in metres,
  metres on a sheet in feet and inches) fails, naming the unit and a figure in it (QAR-24).
- A sheet that prints an id of the plan, Grid's name, a tool's name or the label of Grid's answers
  fails, naming the text. The names and words the person wrote are never counted (QAR-24).
- A text printed over a line, a filled shape or another text warns, naming the sheet, the text
  and the move that clears it: "move it 1.2 mm up". A text printed less than 2.5 mm high warns
  with its height: "2.0 mm, 2.5 mm needed". `--fail-on warn` fails on them (QAR-24).
- A code that warns more than three times gives its first three lines and one line counting the
  rest; `grid ci --json` lists every one (QAR-24).
- `grid ci --repeat` also builds the construction set's PDF, the DXF, the IFC and the SVG twice
  from the plan at one time stamp, and fails on a file whose two builds differ (QAR-24).

## For agents

- `grid_ci` runs five checks more after the twelve, on the construction set it builds:
  "the construction set made", "the sheets' tags in their schedules", "one unit on each sheet",
  "no software trace on a sheet" and "the sheets' text clear of the drawing and large enough to
  read", with the `sheet/` codes below. A sheet finding's `where` is the sheet, as `sheet:A-03`;
  a tag's is the part's id. `ciPlan` and the check after every change build no set: their `checks`
  do not list these, and their findings are as before.
- The answer's text gives at most three warnings of one code, then "… and n more <code>"; the
  data's `findings` hold every one, and `fails`, `warns` and the last line count them all. The
  same holds for `ciPlan`'s text.
- `sheet/text-over-line` and `sheet/text-small` warn; the other sheet codes fail. When the set
  cannot be made (no canvas, a words file or sheet settings refused) `sheet/not-built` warns and
  the sheets are not checked.
- `grid ci --repeat` (the command only; no new tool argument) adds `sheet/bytes-differ` findings
  and the check "the same plan builds the same bytes" to the answer. It takes one plan, not
  `--plans-only`.
- The door and window schedule's mark cells carry `data-part="schedule-row-mark"` in the set's
  page nodes; the layout and the PDF are as before.

## Codes

| `sheet/tag-unscheduled` | {label}: drawn on a sheet, but in no row of its schedule | every tag a sheet draws in a row of its schedule |
| `sheet/tag-undrawn` | {label}: in its schedule, but on no sheet | every tag a schedule lists drawn on the plan of its floor |
| `sheet/text-over-line` | {label}: a text is printed over a line or another text | every text clear of the lines and of the other texts |
| `sheet/text-small` | {label}: a text is printed less than {least} high | every text {least} high or more on the paper |
| `sheet/unit-mixed` | {label}: a figure is printed in a unit that is not the plan's | every figure on a sheet in the plan's display unit |
| `sheet/software-trace` | {label}: an id or the software's name is printed on the sheet | only the plan's names and the firm's words on a sheet |
| `sheet/not-built` | {label}: not made, so its sheets were not checked | a construction set grid sheet can make |
| `sheet/bytes-differ` | {label}: two builds of the same plan differ | the same bytes from the same plan and the same time stamp |
