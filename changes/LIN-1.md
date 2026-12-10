# 2026-12-10: hidden lines worked out exactly, from a plan's 3D shape (LIN-1)

## For people

- People who work on Grid's engine get exact hidden lines from the line crate: every edge is
  drawn once, split where other edges meet it; where parts touch (a wall on a slab, two walls
  end to end) the lines inside the building are left out, and where they cross (a wall running
  into a roof, a beam through a wall) the line where they cross is drawn. A part whose faces
  close is a solid: what lies inside it is not drawn, and a section closes each part it cuts
  again, so what lies behind the cut inside that part is not seen. A face's own edges, and what
  lies on its outline or in its plane, stay in sight of it, glazing is see-through, and every test
  of what hides what is worked out in whole numbers, so moving a building 500 km or mirroring it
  gives the same lines moved or mirrored. A plan's line scene is made in TypeScript
  (`lineScene`), each part's faces in one plane joined into one face with its holes, and each
  part a closed solid. Two checks that share nothing with the crate, one casting rays from every
  edge and one asking only of the parts' solids, find nothing missed, wrong or doubled in 40 views
  of the ten fixture buildings, a house and turned blocks; neither judges curves, nor which kind
  a line is. Grid's drawings do not use the crate yet (LIN-1).

## For agents

- No change to what a tool answers. No new code in the record.
