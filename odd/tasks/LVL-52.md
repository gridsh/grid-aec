# LVL-52: a storey added on top takes the cores and the building with it

## Outcome

An agent that adds a storey on top of a building, by writing its rooms text again with a new floor
line (`floor l5 "Fifth" level 5 copy l0 with openings`) or with `grid_add_storey`, gets a building
that reaches the new floor as a whole:

- the rooms written `through` the old top floor (the stair, the lift, a shaft) rise through the new
  top as well, so the copied floor holds them once instead of a stair and a lift of its own;
- a stair flight that reaches the old top floor goes on up to the new one, so the new floor has its
  way down and its way out is checked;
- the new floor joins the building's record, even when its floor line was written after the
  building's `end`;
- the write's answer and `grid_diff` say first that storeys were added: the building, its storeys,
  its height and its homes before and after.

A wall that rises through the old top floor is not copied onto the new floor by `grid_add_storey`
as well, since it now rises through it.

## Design

- `packages/cli/src/command/storeysRaised.ts` (new):
  - `raiseCores(text, before)`: when the text writes floors the plan before did not have, above a
    building's top floor, the text is changed before it is compiled: `through <old top>` on a room
    or column line of that building becomes `through <new top>`; each stair line from or to the old
    top floor gets a flight on to each new floor (`<id>-<floor>`, in the stair room of the floor
    below, found by the compiler's ids); a building line takes the new floor (its `floors` list, or
    its block written in the `floors` form, each floor's level stated so none moves). The changed
    text is compiled once to check it; one that fails is not used, and the text is written as it
    came. The changed text is the one the plan keeps, so the read-back gives it.
  - `storeysLines(before, after)`: for each building (the whole plan when it names none) whose
    storeys changed, one line: storeys, height and homes (flats) before and after.
- `command/write.ts`: two small hooks, the text raised before it is compiled, and the storey line
  and the cores' notes right after the first line of the answer.
- `versions/diff.ts`: the storey line after "Compared with".
- `edit/buildingEdits.ts` (`addStorey`): a wall of the floor copied that rises through the old top
  floor is left out of the copy (with its openings), as it rises through the new floor now.
- The words in `messages/en.ts` and `es.ts` (`storeys.*`).
- Decided: the text is rewritten rather than the compiled plan patched, so the plan, its kept text
  and the read-back agree; the compiler (`rooms/`) is not touched.

## Done

- `packages/cli/src/command/__tests__/storeysRaised.test.ts`: a five-storey condo with a stair and a
  lift through the top floor, written again with a sixth floor copied from the ground floor (inside
  the building block and after its `end`): the stair and lift rooms on the new floor are the risen
  ones, a flight joins the new floor, the building holds it, the answer leads with the storey line,
  and `grid_diff` says it first. A text that adds no floor is written as it came.
- `oneBuilding.test.ts`: `grid_add_storey` copying a floor whose wall rises through the top writes
  no second wall.
- typecheck, lint, build, scoreboard; vitest on the folders changed, ownWords and contract.
