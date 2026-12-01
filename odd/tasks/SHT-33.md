# SHT-33: dimension chains on an elevation

## Outcome

An elevation carries its sizes, as a section already does (VEW-89). `grid draw --facade <side>`
and `grid_view kind=facade` draw, by default:

- under the ground line, the building's overall width, from the leftmost wall face to the
  rightmost;
- beside the building, on its left, a chain of levels (the ground where the chain stands, each
  floor's level, each roof's eaves and ridge or its top, each parapet's top) and, when it says
  more, the overall height from the ground to the top.

On request (`--marks openings`, `marks=["openings"]`) two chains more, nearest the building: the
sides of every door and window seen, under the drawing, and every sill and head, up the side.
`--hide dimensions` (`dimensions=false`) leaves the chains off. The tool's answer lists each
chain in words and in its data (`facade.dimensions`), as a section's does. Before this, a facade
carried no dimension, and `--marks` and `--hide` were refused for it.

## Design

- `packages/floorplan/src/geometry/facadeDimensions.ts`: `facadeChains(facade, { openings })`
  works the chains out from the facade alone, in its own coordinates (x = u across, y = level
  up), in the plan's own `Dimension` shape with what each end is at, as `sectionChains` does.
  Points closer than `chainSliver` are one; a chain that says no more than the next one out is
  left out. No new tolerance.
- `packages/viewer/src/picture/facadeDimensions.ts`: draws them through the section's own chain
  drawing (`sectionChainNodes`, given the part name) and gives the room they take. The viewer's
  `picture/facade.ts` keeps one small hook: `facadePicture` takes `dimensions`, frames the
  chains' room (`facadeFraming` takes it as an option) and `facadeScene` draws them and drops the
  caption under them.
- Decision: the viewer draws no chain unless asked (`dimensions` left out), so the sheet's
  elevation pages keep their scale and layout, as its sections do (VEW-89); `grid draw` and
  `grid_view` ask for them by default.
- Decision: the width chain measures the walls, not a roof's overhang; the height chain stands
  on the ground at the building's left edge, so on a slope it is the ground there.
- `packages/cli/src/command/draw.ts`: a facade takes `--hide dimensions` and `--marks openings`
  and refuses every other word by name. `grid_view` (`readTools.ts`) lets a facade take
  `dimensions` and `marks`; its answer gives the chains. `draw/views.ts` passes them through and
  sizes a paper-scale elevation with their room.
- No new convention, no new message code.

## Done

- Core tests: a two-floor gabled house gives the width chain under the ground and the levels
  chain from the ground through each floor and the eaves to the ridge; the openings chains on
  request; nothing for an empty side.
- Viewer tests: chains drawn only when asked, inside the picture's frame, the caption under them.
- CLI tests: `--hide dimensions` and `--marks openings` taken for a facade, other words refused;
  `grid_view kind=facade` answers with the chains and takes `dimensions=false`.
- `docs/` and `changes/SHT-33.md`; typecheck, lint, build, the touched test folders, ownWords,
  tolerances and contract tests, and the scoreboard.
