# 2026-12-12: the level marks of a sloping interior elevation clear its chain, the docs keep level with the commands, and two numbers of the composed-set check join the tolerance table (FIX-9)

## For people

- On the construction set, an interior elevation whose low end is on the right (a lean-to rising to the left), or whose highest point is at its right end, prints its floor and ceiling level marks to the right of the height chain there, no longer over it (FIX-9).
- `grid ci --help` lists `--composed <set.pdf>` and `--sheets own|both`. The pages on commands and on the tool server have rows for `grid part` / `grid_part` and `grid compose` / `grid_compose`, and the page on the plan file lists every design finding a plan may accept (FIX-9).

## For agents

- `grid_view kind=elevation` says on which side each vertical chain stands ("up the left side", "up the right side", or "up the face 1.50 m from its left end" beside the highest point), where it said every one stood on the left, and `data.elevation` carries `outline` (the face's corners as [u, height] pairs, counter-clockwise from the floor's left end) and `glass` (each glazed stretch's wall, `u0`, `u1` and outline) (FIX-9).
- The caption reach of the composed-set check is the tolerance `pagesCaptionReach` (a limit, 25 mm), and its scale comparison reads `pagesScaleSame`, as the rest of that check does; the answers are unchanged (FIX-9).
- No new codes.
