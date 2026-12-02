# 2026-12-02: the library listed before a plan exists (MSG-47)

## For people

- Asking for furniture and fixture sizes no longer needs a plan: Grid's library and the office's library folder are listed before any room is drawn (MSG-47).

## For agents

- `grid_measure what=library` works when the plan is not written yet (a named file that does not exist, or no default plan): it lists Grid's entries and the office's, says no plan is written yet, and leaves out the plan's own entries. No new code in the record.
