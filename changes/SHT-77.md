# 2026-12-11: the section line on plans stops short of text (SHT-77)

## For people

- On every plan Grid draws that carries a section mark (the construction set's plans, the client
  sheet's plans and the plans `grid draw` and `grid_view` give), the section's line is broken where
  it would run through a room's name, an area, a wall or door tag or a dimension figure, the way a
  drafter lifts the pen. The line's two ends, their arrows and their letters stay where they are,
  and a line wholly under text still draws both ends. `grid ci` finds no section line through text
  on the sample house's sheets: its warnings of `sheet/text-over-line` go from 165 to 135, the 30
  fewer being the findings that named a section line.

## For agents

- The picture of a plan with `marks` of kind section draws each section's line in stretches: the
  `section-mark-line` path has one `M…L…` per stretch, and the `section-mark-lead` path, or none
  when the lead is wholly under text. The marks' answer is unchanged. No new codes.
