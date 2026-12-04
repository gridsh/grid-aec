# 2026-12-02: an inclined lift and a stair-lift, and a stack of lift rooms counted as one lift (LVL-54)

## For people

- A stair the plan states may be an `inclined-lift` (a car on a track up a slope, as on a hillside block) or a `stair-lift` (a chair on a rail along a stair) (`kind`). An inclined lift joins its two floors along its line on the slope: it is drawn in plan as its two rails and its car at its foot, cut in a section as a smooth track on the slope and built in 3D on its track; it is a lift, so it is never taken as a way out and never asked about its going. A stair-lift is a stair drawn with its rail along one side, and a stair in every other way (LVL-54).
- Lift rooms drawn on floor after floor, one over the other, are one lift: `grid describe` says each lift once by its name with the floors it serves (two shafts side by side were said as one run, and a stack of six rooms read as six lifts), and a brief that asks for a number of lifts is met by lifts, not by lift rooms, an inclined lift among them (LVL-54).

## For agents

- The plan file: a stair's `kind` also takes `inclined-lift` and `stair-lift` (a stair when unstated). `grid_add_stair` and `grid_change_stair` take them in `kind`; the answer starts `Added inclined-lift <id>` or `Added stair-lift <id>`.
- An inclined lift's join between its floors is a lift's: the way-out check, `grid_measure what=route`'s way out and `grid_measure what=access` read it as a lift (a route takes it only where it takes lifts; an access way names it `the inclined lift <id>`). A stair-lift is asked about a short going (`stair/going-short`) as a stair is; an inclined lift never is.
- `grid describe`: the stairs line says each lift once, `the lift "<name>" runs from <lowest floor> to <highest floor>`, and an inclined lift as `the inclined lift "<name>" runs on its slope from <lower> up to <upper>`, in place of one `the lift shaft runs from … to …` per run of floors; the agent text writes `lift <id> "<name>" <floor>-><floor>…` (or `inclined lift …`) in place of `lift <floor>-><floor>`. An inclined lift is no longer said as a stair of risers. A lift's name is the name all its rooms share, else its lowest room's name, else its id.
- The brief: a count asked of rooms used as a lift counts lifts (each stack of lift rooms once, the inclined lifts added when the wish names no room, floor or fact): `drawn <n> (<lift names>)`, with `, each lift counted once: <rooms> lift rooms on floor after floor make <n>` when there are more rooms than lifts, and its parts are each lift's lowest room.
- New tolerance `inclinedLiftTrack` (0.3 m, a drawing size) in the tolerance table. No new code in the record.
