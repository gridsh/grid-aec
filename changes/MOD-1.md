# 2026-12-10: outside walls without stripes, textures that line up (MOD-1)

## For people

- The outside of a wall keeps one colour from the ground to the roof: the edge of a slab or a roof
  that lies on the wall now takes the wall's colour, in the 3D files.
- Textures line up: they run along each wall from its start, up from the floor, once round the
  building, on a roof along the eaves, and on a curved wall along its length (MOD-1).

## For agents

- A wall type can say `exposedSlabs: true` to keep the slab's colour on its outside face.
- GLB and OBJ have extra parts `strip_<wall id>`, and every `TEXCOORD_0` is in metres on the part's
  own axes instead of box-projected. No new code in the record.
