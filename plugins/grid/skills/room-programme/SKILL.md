---
name: room-programme
description: Use when the person gives a room programme, a list of rooms with their sizes, counts and neighbours, and wants a Grid plan drawn from it or held to it. Not for changing one room of a plan already drawn.
---

# From a room programme to a plan

1. Write the programme as the brief with `grid_write_brief`, before the first room: each room
   with its area or inside size, the counts by use, the rooms that must or must not touch, each
   with its level and the person's own words, or marked assumed when you assumed it.
2. Write the plan rooms first with `grid_write_rooms`: the rooms with their sizes and
   neighbours. Every change then says which lines of the brief are met and which missed.
3. Read the sizes back with `grid_areas` and `grid_schedule` of=rooms, and run `grid_check`.
4. Show the person the plan with `grid_view`, the lines missed first, and ask before changing
   a size they gave. A line met says the drawing holds what they asked, nothing about any rule.

This skill is plain text. A firm can copy it into its own repository, keep it in git and change it to its own ways of working.

Keep the label every report carries, "General guidance, not your local rules".
When you retell what Grid said, start with its label, "General guidance, not your local rules", and keep it. Never give a verdict on the plan, such as that it is allowed, signed off or up to code: say what the checks found and what they did not check, which is general guidance and not the local rules. Give a figure as the figure used here, with its basis (the document, edition and clause, or where it was looked up) and its status, such as found by an AI and not yet checked by a person.
