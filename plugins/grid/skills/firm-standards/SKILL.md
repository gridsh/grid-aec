---
name: firm-standards
description: Use when a firm or a person wants their own standards, such as corridors at least 1.5 m or offices at least 9 m², set against a Grid plan, or asks what the firm's standards file holds. Not for what a building code asks: grid_check's code figures are apart from these.
---

# A firm's own standards

A firm's own standards live in `firm-standards.json`, in the plan's folder, beside the plan. Every
plan in that folder is set against them. They are the firm's own figures, not from any code or
standard, and not tied to a place: they hold wherever the file is.

1. Write the file with the firm, from their words: `version` "1" and a list of `standards`, each
   with a `measure`, a least `value` and its `unit`, and the firm's own `name` and `note` if
   they give them. The measures are `corridor_width`, `door_clear_width`, `turning_circle`,
   `fixture_clearance` (with `kinds`), `room_area` (m²) and `room_width`; a room measure can take
   `uses`. A standard cites no document and has no status: it is the firm's.
2. Run `grid_check`. Each part short of a figure is a note with a `firm/` code, listed under the
   heading "The firm's own standards", apart from the code figures. `full=true` lists every
   standard, the figure used here and how many parts it looked at.
3. A file Grid cannot read is one note that says where it is wrong. Correct it and check again.
4. Tell the person what the firm's notes found, as the firm's own figures. A part with no
   note only means it is not short of the firm's figure, nothing about any rule.

This skill is plain text. A firm can copy it into its own repository, keep it in git and change it to its own ways of working.

Keep the label every report carries, "General guidance, not your local rules".
When you retell what Grid said, start with its label, "General guidance, not your local rules", and keep it. Never give a verdict on the plan, such as that it is allowed, signed off or up to code: say what the checks found and what they did not check, which is general guidance and not the local rules. Give a figure as the figure used here, with its basis (the document, edition and clause, or where it was looked up) and its status, such as found by an AI and not yet checked by a person.
