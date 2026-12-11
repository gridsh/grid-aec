# 2026-12-11: a lock proves a change touched only the parts it named (QAR-25)

## For people

- `grid diff --lock kitchen,dining` proves a change touched only what it should: every wall,
  door, window, room, fixture, column and floor outside the parts named is held to its place and
  size in the earlier version, and each that moved, changed size, went or came is listed with how
  far (`Door "front": moved 0.30 m east`). It exits 3 when one did. A room named frees its own
  walls, the doors and windows into it and what stands in it, but not the room beside it (QAR-25).
- `grid ci --lock <ids> --since <version>` runs the same check with the others, and the git hook
  of `grid ci --install-hook` passes it on when `GRID_LOCK` is set, as
  `GRID_LOCK=kitchen,dining git commit`, so one commit can stop when anything else changed since
  the last. Grid reads no commit message for it. Run `--install-hook` again for a hook written
  before (QAR-25).

## For agents

- `grid_diff` takes `lock`, the ids of the parts meant to change: its text has `Lock:`, after the rooms, and a
  line for each part outside them that moved, changed size, went or came, and its data has `lock`
  (`ids`, `pass`, `findings` as `grid_ci` gives them), null with none. An id neither version has
  is refused.
- `grid_ci` takes `lock` and `since` (the version the lock compares with, as `grid_diff` names
  one; `since` alone is refused); its data has `lock` (`ids`, `since` in words), null with none,
  and `checks` lists `everything outside the parts named kept its place and size` only with a
  lock.
- `lockCheck(before, after, ids)` in the library gives the same findings in memory: `pass`,
  `fails`, `findings` and `text`; an unknown id is refused with `call/arguments`.
- New codes `lock/moved`, `lock/resized`, `lock/removed` and `lock/added`, below.

## Codes

| `lock/moved` | {label} moved, outside the parts named to change | every part outside the parts named where it stood |
| `lock/resized` | {label} changed size, outside the parts named to change | every part outside the parts named at the size it was |
| `lock/removed` | {label} was taken out, outside the parts named to change | every part outside the parts named still there |
| `lock/added` | {label} was added, outside the parts named to change | nothing new outside the parts named |
