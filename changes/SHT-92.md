# 2026-12-12: every solid wall a walls chain meets has its own figure, and grid ci fails a chain part that takes in part of a wall (SHT-92)

## For people

- Partitions now have their own figure in every walls chain. A wall thinner than 0.12 m that
  meets a facade was marked at its centre line, so the rooms either side read to that line and
  disagreed with their own sizes: a cabin with 0.10 m partitions read 0.30, 4.45, 3.10, 3.05 and
  0.30 along its 11.20 m. It now reads 0.30, 4.40, 0.10, 3.00, 0.10, 3.00 and 0.30, each room to
  its inside faces as written, so a note that sizes are to the inside faces of the walls holds
  for every chain. Only a dividing line, which has no thickness, is marked at its line. The
  sample house's ground floor gains two figures on its south and north sides, one for each of the
  hall's partitions. See [docs/commands.md](../docs/commands.md).
- `grid ci` fails a walls chain with a part that runs across a solid wall's face with no mark
  there (`dimension/wall-unmeasured`), naming the chain, the wall, the part and the room's figure
  that would fit. Grid draws its chains this way, so the code means a fault in Grid: report the
  plan. See [docs/ci.md](../docs/ci.md#dimension-chains-close).

## For agents

- The tolerance `chainThinWall` is gone: no wall is marked at its centre line in a chain for being
  thin.
- `outsideChains(drawing)` gives each chain `along`, the way its places are measured by, and
  `walls`: for a walls chain, the solid walls that meet its facade (`ChainWall`: their ids and
  their two faces along the chain), each face a mark of the chain; none for an openings chain.
- One new code, below, from grid ci's "dimension chains close" check, before it adds up the
  same chains. `where` is the floor and the wall's id.

## Codes

| `dimension/wall-unmeasured` | {label}: a part of it runs into the thickness of wall {wall}, with no mark at its face, so a room's figure takes in part of the wall | a mark at both faces of every solid wall the chain meets, so each wall's thickness is a figure of its own |
