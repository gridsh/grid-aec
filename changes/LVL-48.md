# 2026-12-01: a stated stair's risers and going, a flight through a wall and one in open air questioned (LVL-48)

## For people

- A stair that states its number of risers is questioned when twice its riser plus its going is far from the stride Grid chooses risers by (0.63 m, within 0.12 m, Grid's own size, not a code figure): a stair of 13 risers of 0.12 m no longer passes without a word (LVL-48).
- A stair whose walking line runs through the solid body of a wall of the floor it climbs from, with no door or opening where it passes, is questioned, and so is one that runs outside every room of the floors it joins, in open air (LVL-48).

## For agents

- New codes, all worth a look (warnings, the stair is kept in every view and in the way-out check): `stair/steps-off-stride` (the stair states its risers and twice its riser plus its going is more than `stairStrideOff` from `stairStepLength`; the sentence names the risers, the riser, the going and the stride), `stair/crosses-wall` (the walking line runs through the solid body of the walls it names on the floor it climbs from, where they have no opening) and `stair/outside-rooms` (a stretch of the walking line lies in no room of either floor it joins and in no wall's body; the sentence names its length). A ladder or an escalator is never asked about its stride. A stair that states no risers is never asked about it. A stair already in a plan that does one of these now carries the warning.
- New limit `stairStrideOff` (0.12 m, Grid's own size, not a code figure) in the tolerance table.

## Codes

| `stair/steps-off-stride` | {thing} states risers and treads far from the stride Grid chooses by | twice the riser plus the going near the stride Grid chooses risers by |
| `stair/crosses-wall` | {thing} runs through a wall with no opening | a walking line that keeps off solid wall or passes through an opening |
| `stair/outside-rooms` | {thing} runs outside every room of its floors | a walking line inside the rooms it joins |
