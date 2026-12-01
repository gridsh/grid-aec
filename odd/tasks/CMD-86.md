# CMD-86: compare a plan with a DXF or IFC drawing

## Outcome

An agent that has written a plan from a survey drawing, or been handed a drafter's changed DXF
or IFC file, asks Grid what differs instead of writing its own script:

- `grid diff --against <drawing.dxf|.ifc>` and the tool `grid_diff_drawing` read the drawing the
  way `grid write --from` reads it (the same DXF and IFC readers, the same project-folder rules),
  and list the rooms, walls and openings of the plan that differ from it by more than a
  tolerance (`within`, 0.02 m unless given), in Grid's room words: "the wall between Kitchen and
  Hall", "the door of Bath", a room by its name, each with its id for the agent.
- Each line says what differs and by how much: a room's outline apart from the drawing's, its
  two areas and a name the drawing gives otherwise; a wall face with no drawn line along it (and
  the nearest drawn line's distance and direction), a drawn wall line with no wall in the plan; a
  door, window or opening moved, of another width or kind, or found on one side only.
- A plan that agrees with the drawing says so in one line, with the counts that match.
- With a picture (the default for the tool, `--picture <file.png>` on the command), the plan is
  drawn pale and the drawing's walls, rooms and openings over it in blue, each difference ringed
  in red and numbered as the answer numbers it.
- The drawing is untrusted input: read through the project's one reader, inside the project, up
  to the size limit, never run.

## Design

- `packages/cli/src/drawing/fromDrawing.ts`: the reading of a drawing file (path inside the
  project, its ending, its text, the reader by format) is split out as `readDrawingFile`, which
  `writeDrawingIntoProject` now calls. No change to what `grid write --from` does.
- `packages/cli/src/versions/against.ts` (new, its own module): the comparison, pure. A plan and
  a `Drawing` in, a list of differences out. Floors: a DXF is one floor, compared with the floor
  asked for, else the plan's lowest; an IFC storey is paired with the plan floor of its name,
  else its elevation, else its place in order.
  - Rooms are paired by the source the plan keeps as a fact (`handle` or `guid`, as `grid write
    --from` writes it), else by place (a point well inside each lies inside the other). A pair
    differs when any corner of either outline is further than `within` from the other outline.
  - Openings are paired by source, else by the nearest of the same kind within `drawingSearch`,
    else the nearest of any kind. A pair differs when its middle is more than `within` apart, its
    width differs by more than `within`, or its kind differs.
  - Walls are compared by their faces, sampled along each wall: a stretch of a plan wall's face
    that is not in an opening, not inside another wall, and has no drawn wall line within
    `within`, longer than `drawingLineShortest`, differs; so does a stretch of a drawn wall line
    that lies on no plan wall face and inside no plan wall. A plan wall whose faces both differ
    and a drawn line beside it within `drawingSearch` is said to stand that far from the drawing.
    Drawn lines along a plan wall that differs, and face stretches where a drawn opening stands
    (said by the opening's line), are not said twice.
- `packages/cli/src/versions/againstPicture.ts` (new): the picture, the plan drawn with the
  comparison look through `planPicture`, framed round the plan and the drawing, and the drawing's
  lines and the numbered rings added as nodes. Nothing measured there.
- `packages/cli/src/command/diff.ts`: `--against`, `--within`, `--layers`, `--units`; `--since`,
  `--to`, `--rooms` and `--show` are refused beside `--against`. `command/main.ts` passes them.
- `packages/cli/src/mcp/drawingDiffTool.ts` (new): `grid_diff_drawing`, a reading tool,
  registered right after `grid_diff` in `serveTools.ts` (registration only).
- Tolerances `drawingApart` (0.02 m), `drawingLineShortest` (0.1 m) and `drawingSearch` (1 m)
  in `geometry/tolerances.ts` and `docs/tolerances.md`.
- No new message code: the comparison is an answer, not a check of the plan. No new
  dependency, no new convention.
- Decided: the comparison stands where both are drawn, with no shifting or turning; a drawing
  that lies elsewhere is said to (no part pairs, the two do not overlap). The plan is compared
  as it stands after its work when it has phases.

## Done

- `packages/cli/src/versions/__tests__/against.test.ts`: a plan exported as DXF and as IFC and
  compared with itself agrees; a plan written from an invented survey DXF agrees with it; a
  wall moved, a room grown, a door moved and widened, a window taken out of the drawing and a
  wall line added to it are each found, named in room words, with their distances; `within`
  wider than the change hides it; a storey of an IFC pairs with its floor; the picture is drawn.
- `packages/cli/src/command/__tests__/everyPath.e2e.test.ts` lists `--against` and the tool's
  `against`.
- `mcp/__tests__/tools.test.ts` holds the new order; `ownWords` counts the new sentences.
- `npm run typecheck`, `npm run lint`, `npm run build`, the changed folders' tests, the
  tolerance, ownWords and contract tests, and `npm run scoreboard`.
