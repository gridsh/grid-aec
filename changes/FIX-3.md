# 2026-12-10: dimension chains whose printed figures add up, every figure led out where it has no room, and grid ci adding up the printed figures (FIX-3)

## For people

- A dimension chain's figures add up to the overall size printed beside them, on floor plans, elevations and sections. A line's chains and its overall are printed with the fewest decimals at which they agree: two 3.275 m parts print 3.275, 3.275 and 6.550, where they printed 3.28, 3.28 and 6.55. In feet and inches the inch is split finer instead (FIX-3).
- A figure with no room between its ticks, such as a 0.12 m wall at 1:100, is led out beside the chain on a short leader, past the chain's end where that is free, the next one on the other side; it was left off the drawing (FIX-3).
- `grid ci` adds up a chain's printed figures too: a chain that closes but whose printed figures do not add up to its printed overall fails `dimension/chain-not-closed`, its printed sum first (FIX-3).

## For agents

- Pictures (`grid_view`, `grid draw`, `grid sheet`): a chain's parts and its overall are printed with the rounding that keeps them adding up (`sumText`), so a figure may carry three decimals or more where two would not add up; a figure with no room between its ticks is drawn led out, a `dimension-leader` line from its part to the figure. The dimensions the tools report are unchanged.
- `grid_ci` and `grid ci`: `dimension/chain-not-closed` also fails a chain whose printed parts do not add up to its printed overall, with `found` "printed parts adding up to {parts}, printed overall {overall}". The finding's `severity` description in `grid_ci`'s schema names `accepted`, and the tool's description names the four checks QAR-23 added.
- Library: `ciPlan`'s answer carries `accepted`, the count of findings the plan accepts as design choices.
- No new code in the record.
