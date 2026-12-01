# SHT-44: neighbours cut in sections with their footings, and party walls drawn as shared

## Outcome

A section through a terrace's basement dig cut through both neighbours and drew neither, and a
neighbour's footing depth or a party wall's underpinning could not be stated at all. When this is
done:

- A neighbour (a context shape, C23) MAY state its `base`, how far its building goes below the
  ground (a basement), and its `footing`, how far below the ground its foundations reach, both in
  metres. `grid_change_neighbour` takes both on add and resize.
- A section cuts every neighbour its line crosses: a mass from its base (else the ground, or the
  floor it stands on) up to its height, drawn as context, lighter than the building's own cut,
  with its name. A stated footing is drawn dashed under it, down to its depth, with its level. A
  neighbour with no height is named in the list under the section and not cut; one with no base
  or footing stated says that nothing of it is drawn below the ground.
- A wall MAY state its `underpinning`: how far below its foot it is carried down, in metres.
  `grid_set_party_wall` takes it. A section draws it as a part of its own under the wall, with its
  own outline, never joined into the wall's cut.
- A party wall the section cuts is drawn as shared: a chain line up the middle of its cut, the
  line it is shared on.
- An elevation of a side whose every wall is a party wall says so in its answer; one with some
  party walls names them.
- `grid_view kind=section` says all of it in words and data (`context`).

## Design

- Schema (`types/floorplan.ts`, C23 reopened, no new convention number): `ContextShape.base` and
  `ContextShape.footing` (non-negative and positive metres), `Wall.underpinning` (positive
  metres). Optional and never defaulted: a plan with none reads as before (version 1).
- `packages/floorplan/src/geometry/sectionContext.ts` (new): `sectionContext` works out the
  neighbours cut, their footings, the underpinning and the shared lines from what the section
  already has (its frame, its cut parts, its ground and levels) and gives them with the sentences
  for the list. `facadePartyWalls` says which walls a facade shows are party walls and whether
  every one is. Pure and never throws. A party wall is the 3D view's (`partyWall`, CNT-60).
- One hook in `section.ts`: `PlanSection.context`, worked out at the end, its points in the
  section's bounds. One hook in `facadeLeftOut.ts`: the facade's party walls as one more entry.
- Viewer: `picture/sectionContext.ts` (new) draws the neighbours and footings under the cut and
  the underpinning and shared lines over it; one hook in `picture/section.ts` puts them in, and
  the key lists the sentences under their own heading.
- CLI: `edit/context.ts` writes `base`, `footing` and `underpinning`, its new receipts said from
  the message files; `contextTools.ts` takes the new arguments; `sectionAnswer.ts` says the
  context lines and gives `context` in its data. No new tool, so `serveTools.ts` is untouched.
- A footing at or above the neighbour's base is refused by the change, and drawn as nothing by
  the section. No new tolerance: every figure is the plan's own.
- Not here: neighbours and underpinning in the 3D views and the GLB, rooms text lines for them
  (the rooms compiler is another change's), neighbours seen beyond the cut.

## Done

- `geometry/__tests__/sectionContext.test.ts`: a terrace with a basement and two neighbours, cut
  across both: each neighbour a mass from its base to its height, a stated footing dashed to its
  depth, a neighbour with no height listed and not cut, underpinning under the party wall as its
  own part, the shared line at the party wall's middle, the bounds taking them in; a plan with
  no context and no party wall gives no `context`. A facade wholly party wall says so.
- `viewer/src/picture/__tests__/sectionContext.test.ts`: the picture draws the neighbour, its
  dashed footing, the underpinning and the shared line, and the key lists the sentences.
- `cli/src/edit/__tests__/context.test.ts`: base, footing and underpinning written and refused.
- `npm run typecheck`, `npm run lint`, `npm run build`, vitest on the folders changed plus
  ownWords, tolerances and contract tests; `npm run scoreboard` not worse.
