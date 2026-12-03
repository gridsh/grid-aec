# 2026-12-02: a section says when the floors it cuts have no stair joining them (SHT-56)

## For people

- A section that cuts floors standing at different levels, with no stair or ramp stated between
  them, now says so in the list under the drawing, so a split-level house drawn as half levels
  with nothing between them no longer looks complete (SHT-56).

## For agents

- `grid_view` kind=section and `grid_section` list a new assumption, `kind: "no-join"`, in
  `section.assumed` (ids are the floors concerned), worded "No stair or ramp is stated between
  two floors cut at different levels: A and B. Nothing is drawn between them." Floors that both
  hold a room used as a stair or a lift are not named (the `no-stair` note speaks for those).
- No new code in the record.
