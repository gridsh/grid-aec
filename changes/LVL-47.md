# 2026-12-01: domes, barrel vaults and towers on a roof (LVL-47)

## For people

- A roof can raise a dome or a barrel vault over a room: a dome with its rise, a drum under it and
  where it springs, a barrel vault with its springing, its crown and which way it runs. The roof is
  open under it, so the room rises into it. A mosque's dome, a station's vaulted hall and a
  church's crossing can now be drawn (LVL-47).
- A roof can have towers rising past it: a minaret round its middle, or a bell tower by its
  outline, to its top, with a pointed spire if wanted. A tower beside the building rises from the
  ground floor's level.
- The 3D view, the stills and the GLB and OBJ files draw them; a section cuts each true, a dome and
  a vault on their curves and a tower through its walls and cap, and shows them beyond the cut. The
  elevations, the IFC and the take-off do not show them yet.
- A dome that does not fit its room, a vault over a room the floor does not have or whose crown is
  no higher than its springing, and a tower lower than the roof are named by the check and left
  out.

## For agents

- `floors[].roof` takes two optional lists: `vaults` (each `{ id, shape: "dome" | "barrel", room,
  springing?, rise?, drum?, centre?, radius?, crown?, axis? }`: a dome needs `rise`, a barrel
  vault `crown`) and `towers` (each `{ id, outline? | at? + radius?, base?, top, spire? }`).
  Heights are metres above the floor's level. Set them with `grid_set` (`set: { roof: { ... } }`)
  or rooms text's `raw floor`; changing the roof's words with `grid_set` keeps them. Rooms text has
  no words for them, and its read-back keeps such a roof whole on its `raw floor` line.
- The 3D scene's shell (`sceneShell`) gives `vaults`, each a closed triangle mesh, and its roof
  open under each dome and vault; the GLB writes each as a `roof` part with `gridVault` (`dome`,
  `barrel` or `tower`) in its extras, the OBJ as a `roof` object. A section's `parts` and `beyond`
  hold each as a `roof` part and face with the vault's or tower's id.
- New codes `floor/vault-misplaced` and `floor/tower-misplaced` (`worth-a-look`): a dome or barrel
  vault, or a tower, that is left out, with why.

## Codes

| `floor/vault-misplaced` | {thing} has a dome or a barrel vault with no place over its room | a dome or a barrel vault over a room of its floor, a dome inside its room, rising from its springing to its crown |
| `floor/tower-misplaced` | {thing} has a tower that does not rise past its roof | a tower whose top is higher than the roof where it stands |
