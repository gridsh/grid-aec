# 2026-12-01: the openings existing against proposed, with hole area and status (CMD-78)

## For people

- The window and door table of a survey against a proposal comes in one call: each opening paired
  by where it stands, its existing and proposed size and sill, its hole area before and after,
  the change and whether it is kept, widened, narrowed, new, reopened, blocked or removed, with
  totals for each face of the building, each room and the whole plan, as text or CSV. The check
  sheet of a plan with phases ends with the same table (CMD-78).

## For agents

- `grid_schedule` takes `compare` with `of=openings`: `phase`, a marker's name or a version as
  `grid_diff since` names one, or another plan file in the project (a marker wins over a file of
  the same name). The answer's data is `compare` (`kind`: phase, marker, version or file, and
  `name`), `rows` (each with `id`, `mark`, `type`, `floor`, `floorName`, `face`: a compass point
  or `inside`, `between`, `rooms`, `existing` and `proposed`: `id`, `mark`, `width`, `height`,
  `sill`, `area`, `blocked`, or null; `change` in square metres and `status`: kept, widened,
  narrowed, altered, new, reopened, blocked or removed), `faces`, `rooms` and `total` (`key`,
  `name`, `openings`, `before`, `after`, `change`), `counts` by status and `rule`. An opening with
  the fact `blocked: true` is a blocked-up hole of no area. `compare` is refused with any other
  `of` and beside `state`; `phase` is refused on a plan that states no phase. The CSV has a `row`
  column: `opening`, then `face`, `room` and `all` for the totals. No new code in the record.
- `grid sheet --layout check` on a plan with phases ends with a page "Openings, existing and
  proposed" from the same rows, compared by phase.
