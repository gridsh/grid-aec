# 2026-12-01: cut windows and doors in a section show glass, frame, sill and head (SHT-48)

## For people

- A section through a window no longer leaves an empty gap: the window is drawn with its glass, a frame at its sill and head, a sill that projects past the outside face and a head line. A cut door shows its leaf and head. A door or window seen on a wall beyond the cut is drawn as a leaf with its handle, or as glass, in its frame (SHT-48).

## For agents

- `grid_section` data: each entry of `openings` may carry `outside` (`left` or `right`, the side across the section that is outside where the line cuts its wall) and `along` (the line runs along the wall). Faces beyond may carry `openings` (id, type, from, to, sill, head). The picture draws them. No new code in the record.
