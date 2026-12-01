# 2026-12-01: a ramp's gradient profile, and a sharp change of grade questioned (LVL-45)

## For people

- A ramp can say how it climbs (LVL-45): its stretches from one end, each with its slope and its
  length, one of them left for Grid to work out. A 1 in 10 ramp with 1 in 20 transitions at each
  end is three stretches, and Grid says how long a run they need. The take-off and the
  description give each stretch's slope and length, and the check says when the stretches do not
  climb the floors' rise or need a longer or shorter run than the one drawn. Grid also questions a
  sharp change of grade along a ramp, the level floors at its ends included, past its own figure
  (8 percentage points): a steep ramp with no gentler stretch at its foot and its head is now
  questioned there.

## For agents

- Plan format (C29): a ramp MAY state `profile`, a list of `{ slope, length? }` (percent; metres
  along the run) from its `from` end. At most one stretch leaves its length out, and that one is
  not level; at most 64 stretches. Version 1; a plan with none reads as before.
- `grid_takeoff`'s `ramps` each add `profile`: null, or `{ length, climbs, stretches }`, each
  stretch `{ along, length, slope, oneIn, rise, worked }` from the lower end (`oneIn` null for a
  level stretch, `worked` true for the length Grid worked out). Its text gives a line under each
  profiled ramp: `Its profile, from <floor> up: ...; <m> along it in all.`
- `grid describe` adds `It climbs from <floor> in <n> stretches: ...` under a profiled ramp; the
  agent form adds ` stretches <m>@<percent>%,...` to its `RAMP` line.
- `grid_add_ramp` takes `profile`, each stretch `"slope,length"` or a slope alone, and answers
  with `profileLength`.
- New warnings: `plan/ramp-profile-rise-differs`, `plan/ramp-profile-length-differs` and
  `plan/ramp-grade-change`. The last now comes on every ramp whose slope changes by more than
  `rampGradeChange` (8 percentage points) at one place, so a ramp with no profile steeper than
  8 % gets it, once per ramp, naming the sharpest place and how many there are.
- New tolerances: `rampGradeChange` (8 %), `rampProfileRiseDiffers` (0.02 m),
  `rampProfileLengthDiffers` (0.05 m).

## Codes

| `plan/ramp-profile-rise-differs` | The stretches of a ramp's profile do not climb the rise between its two floors | stretches whose rises add up to the difference between the two floors' levels |
| `plan/ramp-profile-length-differs` | The stretches of a ramp's profile take another length than its run on plan | a run on plan as long as the stretches of its profile |
| `plan/ramp-grade-change` | A ramp changes grade sharply at one place | a change of slope within Grid's own figure at each place, the level floors at its ends included |
