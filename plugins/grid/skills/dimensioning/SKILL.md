---
name: dimensioning
description: Use when the person wants a Grid plan dimensioned: the sizes along its walls, the rooms' inside sizes and the clear widths, on a drawing or a sheet. Not for changing a size: that is an edit.
---

# Dimensioning a plan

1. Measure before you draw: `grid_measure` gives a room's sizes and widest circle and the
   clear distance between walls, doors and windows, from their faces; `grid_areas` gives each
   room's inside size and net area.
2. Show the sizes with `grid_view`, one floor at a time: the plan is drawn with its sizes
   unless `dimensions` is false.
3. For a drawing to hand over, `grid_sheet` writes an A3 PDF of the plan into `exports/`.
4. Give every size in metres, as Grid measures it, and say what it is measured to: a wall's
   face, its middle, or the hole in the wall. A size is a size, never a verdict on the plan.

This skill is plain text. A firm can copy it into its own repository, keep it in git and change it to its own ways of working.

When you retell what Grid said, never give a verdict on the plan, such as that it is allowed, signed off or up to code: say what the checks found and what they did not check. The checks are about the drawing (doors, stairs, passages, rooms with no way in), and the figures a firm sets against it are the firm's own, from its firm-standards file.
