# SHT-57: each opening's box, size and levels in the facade answer

## Outcome

An agent that draws `grid_view kind=facade` can point at, crop to or caption any window or door in
the elevation. Each opening seen comes with its box on the picture in pixels, its width and height,
its sill and head above the ground, its levels from the ground floor's floor level and its phase,
as the plan view gives part boxes.

## Design

- `packages/cli/src/mcp/facadeOpenings.ts` (new): works the figures out from the facade's faces
  (`facade.faces[].openings`, each opening once, in the facade's own order) and the view's pixel
  transform (`pixelToMetres`, already at the scale asked), so a box is exactly where the picture
  draws the opening. Sill and head are taken above the ground at the opening's middle
  (`facadeGroundAt`), so a sloped site gives each its own; `bottom` and `top` are the levels from
  the ground floor's floor level. The phase comes from `partPhases` and is null when the plan
  states none.
- `readTools.ts` `facadeAnswer`: a small hook. `boxes` (empty until now) holds the openings as part
  boxes (id, kind door, window or opening, box), and `facade.openingFigures` holds the full
  record. The text gains one line saying where they are. `facade.openings` stays the list of ids.
- No new tolerance, message code or schema convention.

## Done

- `facadeOpenings.test.ts`: figures, boxes in the picture's scale and order, the phase.
- `facadeView.test.ts`, the ownWords and contract tests still pass; typecheck, lint, build and
  the scoreboard do not get worse.
