# LVL-47: domes, barrel vaults and towers

## Outcome

A floor's roof (LVL-6) was flat, mono-pitch, gable or hip, so a mosque's dome and minaret, a
station's vaulted hall or a church's tower could not be drawn. Now:

- A roof lists `vaults`, each over one room of its floor:
  - a `dome`: it springs at `springing` metres above the floor's level (unstated, the roof's
    eaves, raised by its drum) and rises `rise` metres to its crown; a `drum`, metres of upright
    round wall under its springing, raises it off the roof. Round its `centre` (unstated, the
    middle of the room) with its `radius` (unstated, the largest circle round that centre inside
    the room).
  - a `barrel` vault: it springs at `springing` (unstated, the roof's eaves) along the room's two
    long sides, or the sides its `axis` (east-west or north-south, as the roof frame turns them)
    runs along, and rises to its `crown`, the underside's height over the middle.
- A roof lists `towers`: an `outline` on the plan, or a round one by its middle (`at`) and
  `radius`, rising from `base` (unstated, the roof where it stands on the building, else the
  floor) to `top`, with an optional pointed `spire` over it.
- The roof is open under each vault: the room rises into its dome or vault. In 3D (the app, the
  stills, GLB and OBJ) the dome, its drum, the vault with its end walls, and the tower with its
  cap and spire are drawn as solids; in a section each is cut true along the line (the dome and
  the vault on their curve, the tower's walls) and seen beyond it.
- A vault over a room the floor does not have, a dome that does not fit its room, a vault
  springing at or above its crown, and a tower that does not rise past the roof are named by the
  check and left out, with what to change.

## Design

- `types/floorplan.ts`: two optional lists on the existing `RoofSchema` only, `vaults`
  (`VaultSchema`) and `towers` (`TowerSchema`), with their own refinements (a dome takes `rise`,
  a barrel `crown`; a tower its outline or its `at` and `radius`). No new convention, as LVL-29
  added `overhang` and `parts`.
- `geometry/vaults.ts` (new, this change's module): each vault's and tower's place on its floor
  (`floorVaults`, kept per plan), the openings it makes in the roof (`roofLessVaults`, the
  roof's facets less the vaults' feet), its solid as a closed triangle mesh (a dome and its drum
  turned round their axis, a vault and its end walls drawn along its axis, a tower's walls, cap
  and spire), and its problems (`vaultProblems`).
- `geometry/vaultSection.ts` (new): the cut through each along a section line, sampled along the
  line on the true curve, and the face seen beyond it.
- Small hooks in shared files:
  - `geometry/scene3d.ts`: `sceneShell` cuts the roof's facets by the vaults' feet and gives the
    solids as `vaults` (`SceneVault`: id, kind and mesh).
  - `geometry/export/obj.ts` and `gltf.ts`: each vault and tower written as a `roof` part.
  - `viewer/canvas3d/Shell3D.tsx`: the meshes drawn with the roof.
  - `geometry/section.ts`: the roof cut less the vaults' feet, and the vaults' cuts and faces.
  - `geometry/validate.ts`: `floor/vault-misplaced` and `floor/tower-misplaced` (warnings), with
    their catalogue entries and words (en, es, fr).
  - `cli/src/mcp/setTool.ts`: a roof set by words keeps the floor's vaults and towers, as it keeps
    its parts.
- Figures in the tolerance table: how many pieces a dome or vault is drawn with round its curve
  and across it, and a tower's wall thickness.
- Decisions:
  - The dome's and vault's shell is as thick as Grid's roof (`SLAB_THICKNESS`), the curve an
    ellipse (a half circle when the rise is half the span), so a shallow saucer dome and a tall
    one are both drawn true without a stated radius of curvature.
  - A dome stands on a circle inside its room; between the circle and the walls the roof stays
    (the pendentives are not drawn). A barrel vault spans the rectangle that holds its room.
  - Rooms text has no words for them (its compiler is another change's area); a roof with vaults
    or towers is written with `grid_set` (`set: {roof: {...}}`) or rooms text's
    `raw floor {"roof": ...}`.
  - The elevation, the IFC and the take-off do not draw or count them yet.

## Done

- `geometry/__tests__/vaults.test.ts`: the schema takes and refuses them; a dome's and a vault's
  places, defaults and problems; their meshes are closed and face outward; the roof is open under
  them; the section cuts each on its curve; the check names a misplaced one; GLB and OBJ write
  them.
- `cli/src/mcp/__tests__`: a roof set by words keeps the vaults and towers.
- build, typecheck, lint, the touched folders' tests, ownWords, contract and tolerances tests
  and the scoreboard pass.
