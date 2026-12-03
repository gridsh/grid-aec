# SHT-51: a section's line weights graded by depth

## Outcome

In a section, what is cut is drawn heaviest, then what stands nearest beyond the cut, then what
stands set back, then what stands furthest back, as an elevation already grades its faces. A far
wall and a door a fifth of a metre behind the cut no longer share one pen: a person reading the
drawing sees the order the building lies in.

## Design

- `packages/viewer/src/picture/sectionDepth.ts` (new, pure): `sectionTiers` gives each face beyond
  the cut its plane, 0 the nearest, 1 set back, 2 furthest back, the way a facade's faces are
  planed: faces within `facadeSameDepth` of each other, front to back, share a plane. No new number:
  the tolerance is the facade's own. `beyondPart` names the line part of a plane, the elevation's
  own `elevationNear`, `elevationBack` and `elevationFar`, so every look already gives the pens.
- `section.ts`: the faces beyond the cut take the pen of their plane (a small hook in the one
  place that drew them all with `elevationBack`), and carry their plane as `data-tier`. The cut's
  outline (twice the cut pen) stays heavier than any of them. The faces' ink is left alone, so this
  stays compatible with elevations toned by distance (SHT-50): a later change may tone a section's
  faces by the same planes.
- Nothing in the plan or the core changes; a loaded plan is never altered.

## Done

- `sectionDepth.test.ts`: planes by depth (within the tolerance one plane, further back the next,
  never past 2); a section's faces carry decreasing widths nearest to furthest, all lighter than
  the cut's outline, in the screen look and a paper look.
- The section tests, `npm run typecheck`, `npm run lint`, ownWords, tolerances and contract tests,
  and `npm run scoreboard` (no count worse).
