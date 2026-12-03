# 2026-12-01: a drawing problem from Grid's own writer says so (MSG-45)

## For people

- When a wall stops short of its corner, leaves a gap in a straight side or runs past its corner in
  a plan that is still as `grid write` made it, the check now says Grid made it itself. It is not an
  error in a survey, and walls drawn over it only add to it: change the rooms text and write it
  again (MSG-45).

## For agents

- `wall/short`, `wall/gap` and `wall/overrun` end with one more sentence when the plan still has
  the fingerprint `grid write` stamped (`written.revision`): Grid worked this geometry out itself,
  so do not patch it with raw walls or report it as a survey error; change the rooms text and write
  again. Any change to the walls, rooms or openings since the write takes the sentence away. The
  fix `grid_tidy` offers is as before.
- No new code in the record.
