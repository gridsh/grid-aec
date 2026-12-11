# 2026-12-11: grid ci warns where glass meets a solid wall on a mitre or runs into it (QAR-26)

## For people

- `grid ci` warns where a glazed wall (a curtain wall, a glass partition) meets a solid wall on a
  mitre, or runs into or through a solid wall's thickness, or a solid wall into the glass's:
  neither can be built as drawn. The line names both walls by their tags and ids, the point and
  the floor, and where the glass would end at the solid wall's face: "Glass wall W03 "south":
  meets solid wall W04 "west" on a mitre at (0.15, 0.15), on Floor "Ground floor"; the glass
  ending at (0.30, 0.15), at the face of wall W04 "west", which ends square". Glass stopped
  square at a solid wall's face, and glass meeting glass, give nothing. A warning never fails
  (QAR-26).

## For agents

- `grid_ci` and `ciPlan` run one check more, after "every room reached from an entrance": "glass
  meets solid walls at a face or a post". It warns with the new code `wall/glass-joint`, one
  finding per joint, `where` the glazed wall's id then the solid wall's. Its `found` says "meets
  solid wall {tag} {id} on a mitre at (x, y), on {floor}", "runs {by} into solid wall …, an
  overlap at (x, y), on {floor}" or "solid wall … runs {by} into it, an overlap …"; its `fits`
  gives the point the glass (or the solid wall) would end at, at the other's face, and its `fix`
  the rooms-text line and the change tools that do it.
- New tolerance `glassJoint` (0.001 m).

## Codes

| `wall/glass-joint` | {label} meets a solid wall on a mitre or runs into it | glass that starts at a solid wall's face or at a post, the solid wall ending square at the glass |
