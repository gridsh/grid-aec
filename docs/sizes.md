# One design in several sizes

Read this when one design is wanted in several sizes (a cabin kit in three widths, a flat type in
two depths), or when a change must reach every size of it at once.

- [The design file](#the-design-file)
- [Writing the sizes](#writing-the-sizes)
- [Shared types and the parts that take them](#shared-types-and-the-parts-that-take-them)
- [One take-off across the sizes](#one-take-off-across-the-sizes)
- [Safety: a size changed by hand](#safety-a-size-changed-by-hand)

## The design file

A design is held once, in a file of its own beside the plans: `<name>.sizes.json` (CMD-90). It
holds:

- `rooms`: one rooms text ([rooms-first.md](rooms-first.md)) with `$name` wherever a figure
  changes with the size: `room living "Living" living $width x $depth at 0,0`. A unit's own
  settings (`unit bay w=3`, `$w` inside it) stay the unit's; a size may not give a figure of the
  same name.
- `sizes`: each a `name`, its `values` (one for every `$name` the text uses, a number or a short
  word) and the plan `file` it is written to, `<name>-<size>.json` beside the design unless it
  names another. At most twelve sizes.
- `types`: the wall, door and window types every size shares, as a plan file holds them
  ([plan-file.md](plan-file.md), C24), with their `defaults`.
- `parts`: a wall's, door's or window's id to the id of the type it takes in every size.
- `written`: each size's plan revision as the design last wrote it. Grid writes this; it is how a
  size changed by another tool is told apart.

The sizes are ordinary plans: every tool reads, draws, checks and changes them as any plan, and no
plan names its design. The design's types are copied into each size when it is written.

## Writing the sizes

`grid_write_sizes` with `design`, `rooms` and `sizes` makes the design and writes every size in
one call. Each size's text, its figures put in, is written by the same writer as
`grid_write_rooms`, with its checks; every size is tried first, so a size whose text fails stops
the call before any size is written, and the answer names the size.

Called again with only what changes, it writes every size again from the design: `sizes` to add a
size or change a figure, `rooms` to change the design's text, `types` or `parts` to change the
types. What the call leaves out is the design's own.

```json
{ "design": "cabin.sizes.json",
  "rooms": "walls outside 0.2 inside 0.1 height 2.6\nroom living \"Living\" living $width x $depth at 0,0\nwindow w1 in living south, 1.0 from west, 1.2 wide, sill 0.9, height 1.2",
  "sizes": [{ "name": "small", "values": { "width": 4, "depth": 4 } },
            { "name": "large", "values": { "width": 6, "depth": 6 } }],
  "types": { "windows": [{ "id": "W1", "name": "Cabin window", "width": 1.2, "height": 1.2, "sill": 0.9 }] },
  "parts": { "w1": "W1" } }
```

## Shared types and the parts that take them

A type in `types` is given by its id with only the values that change, and merged into the
design's: `{ "windows": [{ "id": "W1", "width": 1.4 }] }` makes the cabin window 1.4 m wide in
every size, in one call. A new id is a new type and needs its name.

A door or window named in `parts` takes its type outright: the values the type states (width,
height, sill, kind, the part that opens) are left to the type, as `grid_change_type` does with
`parts`, and its near edge stays where the text put it. A wall named in `parts` takes the type's
name and material, and keeps the thickness and height the text's walls lines give it, since those
place the rooms; it leaves to the type only what is the same. A part that takes a type by the
types' `defaults` reads as in any plan: what it states itself wins. `null` for a part in `parts`
takes its type away.

## One take-off across the sizes

Every `grid_write_sizes` answers with one table, a column per size: floor area, ceiling,
skirting and wall face to finish, the walls by kind (gross and net of openings) and by type, the
doors and windows counted by type and size (else by kind and size), and the slab and roof, which
are assumed from the outlines as in `grid_takeoff`. When the sizes were there before the call,
it gives every figure that changed, row by row and size by size: a window type made wider moves
its count from the old size's row to the new one, and the walls' net length goes down in each.

`grid_sizes` with `design` gives the design's sizes, each with its file and its state (as the
design wrote it, changed since, not written by the design, or not there) and the same table. With
`plans` instead it gives the table across any 2 to 12 plans.

## Safety: a size changed by hand

A size changed by another tool since the design wrote it is not written over: `grid_write_sizes`
is refused, names each such size, and writes nothing. Make the change in the design instead, or
pass `replace=true` to write over it. A plan already at a size's file that the design did not
write is refused the same way. `grid_sizes` says what changed in such a size since the design
wrote it, from the plan its change log kept.

Every size written is one entry in that plan's change log, so `grid_undo` on one size puts back
the plan it replaced.
