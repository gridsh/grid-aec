# 2026-12-02: the home said from its front door, in front, back, left and right (MSG-49)

## For people

- `grid describe --length front` says the home from its front door, for someone who knows it
  that way and reads no drawing: "Living, at the front, on the left. It is 5.78 m wide and
  4.77 m deep", what is in each room's front, back, left and right walls, and how you reach it,
  with no compass point and no coordinate (MSG-49).

## For agents

- `grid_describe` takes `length=front`: the home from the front door the plan names (or its
  front wall; with neither, the door the walk comes in by, said so), each room in the walk's
  order with where it lies (`at the front|in the middle|at the back|running from the front to
  the back`, `on the left|in the middle|on the right|across the whole width`), its width from
  left to right, its depth from front to back, its area, how it is reached and what is in each
  of its walls by side. Always in a person's words, whatever `for` says, and with no take-off
  pointer. `data.length` is `front`.
- No new code in the record.
