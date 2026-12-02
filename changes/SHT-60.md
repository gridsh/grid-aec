# 2026-12-02: guards drawn in sections and facades (SHT-60)

## For people

- Sections and elevations draw handrails, balustrades and guards (SHT-60). A railing may say its
  kind, `"guard": "rail"`, `"glass"` or `"solid"`, and is drawn as that guard at its height, no
  longer as a short wall. Where the plan states none but a floor is open to a drop (a gallery
  round a void, a stair's opening, a balcony's open side on an upper floor), Grid draws a 1 m rail
  of its own and the section says so. The plan file is not changed.

## For agents

- No new code in the record. A wall may state `guard` (`rail`, `glass` or `solid`; C26, reopened):
  the kind of guard a railing is; a wall stating it is a railing.
- `planSection` gives `guards` (each cut or seen beyond, with its kind, whether the plan states it,
  its stretch across and its height) and no longer cuts a railing as a wall; a guard Grid took is
  listed in `assumed` with kind `guard`. `planFacade` gives `guards`, those on a floor's outside
  edge turned toward the side, and no longer shows a railing as a wall face. `planGuards` works
  them all out. The section and facade pictures draw `section-guard` and `facade-guard` nodes.
- Tolerances `guardHeight` (1 m) and `guardThickness` (0.05 m): Grid's drawing sizes, judging nothing.
