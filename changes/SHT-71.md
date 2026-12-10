# 2026-12-10: section cuts kept in the plan or chosen by wing and stair, and four drawing fixes: roofs over the eaves, decks as platforms, elevations as long as the plan, openings cut to the roof (SHT-71)

## For people

- A plan may keep its own section cuts in `sections` (C49): each a name (A, B, C1), the line it
  is cut along and the side it looks at. The sheets and the construction set cut their sections
  there, in that order, and every floor's plan marks them.
- With none, Grid now chooses one cut along each wing of the building through its largest room,
  one across the building when every wing runs one way, and one along the stair's flight, each
  kept off the walls. An L-shaped house with a stair gets three. A plain rectangle with no stair
  gets A along and B across, as before. Grid gives the cuts it chose in the plan's own form, to
  copy into the plan and move.
- Facades: a roof with wide eaves is now drawn over the wall top it overhangs, not behind it, and
  an overhanging edge is drawn as eaves or verge. Faces are ordered by what is in front of what.
- A raised deck on the ground floor is drawn as a platform: on a facade a band along its edge, as
  long as the deck; on the plan its open edges solid, not dashed. Grid no longer draws a rail
  round it; a guard is drawn only where the plan states a railing.
- An elevation's overall width is now the plan's outside chain on that side, to the millimetre:
  a terrace's parapet is in both or in neither. A client sheet on A3 now prints its floor plans
  at the elevations' scale (1:100 for the sample house) and says so on each floor's page.
- A section no longer draws a door or window through the roof: one whose head rises past its
  wall's top under the eaves is drawn up to that top, and the section lists it under what it
  took, so the head can be lowered or the eaves raised.

## For agents

- The plan file has a new optional field, `sections` (C49): each `name` (one to three letters or
  digits, unique whatever the case), `from` and `to` (`[x, y]` in metres) and `looking` (`left`
  or `right`, `left` when left out). An entry that fails is left out on its own.
- `grid_view kind=section` with `cuts` now gives `planSections` in its data: each cut as the
  plan's `sections` hold it.
- `planSection` gives `aboveTop` (each opening drawn to its wall's top, with its head and that
  top, under the code `opening/above-roof`) and lists them under a new assumption kind,
  `opening-top`. `Facade.width` is the building's width as the plan's outside chains measure it,
  and `facadeChains` takes the width chain from it. `PlanWall.deckEdges` gives the spans of a
  dividing line drawn as a deck's edge; the plan picture draws them as `deck-edge`. A facade draws a deck's edge as a `slab` face, as
  a balcony's. `planGuards` takes no edge guard round a deck.
- The client sheet's floor pages state their scale (`sheet.sides.trueScale`) when the elevations
  are drawn to one.

## Codes

None new. `opening/above-roof` and `opening/too-tall` are the plan check's codes as before; a
section now names the openings it draws to the roof under `opening/above-roof`.
