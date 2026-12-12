# 2026-12-12: grid ci compares a set with the same set before a change, and warns of sheets renumbered, drawings rescaled and changed pages with no new revision (SHT-98)

## For people

- `grid ci <plan> --composed <after.pdf> --since-set <before.pdf>` compares the set you composed
  with the set you handed over before the change. It warns for a page renumbered, retitled, split,
  merged, added or taken out where no new or removed drawing needs it (`pages/renumbered`), for a
  drawing printed at another scale than before (`pages/rescaled`), and for a page that changed
  whose revision did not move on, or that carries no lettered mark by what changed where the
  other changed pages do (`pages/revision-missing`). Each line names the pages before and after,
  and the pages after it whose numbers moved. See [docs/ci.md](../docs/ci.md#after-a-change) and
  [docs/composed-sets.md](../docs/composed-sets.md#after-a-change).
- `grid ci <plan> --since <version>` now works without `--lock`: it builds Grid's own construction
  set from that version beside the set now and warns for its sheets renumbered
  (`sheet/renumbered`) and its drawings rescaled (`sheet/rescaled`). With `--lock`, it does this
  as well as the lock.
- The answer's first line says, after the set checked, how many pages changed, came and went.
- The guide's way of working on your own set ends a change with the check against the set before.

## For agents

- `grid_ci` takes `since_set`, the PDF of the composed set before the change (its parts file beside
  it), with `composed`; refused with no composed set checked. `since` without `lock` is no longer
  refused: it compares Grid's own set with the set of that version, and is refused only where only
  a composed set is checked. The data's new `since` is null, or holds `composed` (`pdf`, `parts`,
  `changed`, `came`, `went`) and `own` (`since`, `built`, and the same counts).
- The five new codes below all warn. `where` holds the pages after (`page:N`), the pages before
  (`before:page:N`) and, for a part, its id; for Grid's own set `sheet:<number>` and
  `before:sheet:<number>`. They run only with the set before, after the other composed and sheet
  checks, and the check after a change leaves them out.

## Codes

| `pages/renumbered` | {label}: a page was renumbered, retitled, added, taken out or split with no drawing that needs it (in the composed set, against the set before) | every page keeping its number, title and drawings through a change, unless a drawing that came or went needs another |
| `pages/rescaled` | {label}: a drawing prints at another scale than in the set before (in the composed set) | every drawing at the scale it had before the change |
| `pages/revision-missing` | {label}: a page that changed does not carry its revision (in the composed set, against the set before) | every page that changed writing its new revision, and marking it by what changed as the set's other changed pages do |
| `sheet/renumbered` | {label}: a sheet was renumbered, retitled, added, taken out or split with no drawing that needs it (in Grid's own construction set, against the version before) | every sheet keeping its number, title and drawings through a change, unless a drawing that came or went needs another |
| `sheet/rescaled` | {label}: a drawing prints at another scale than at the version before (in Grid's own construction set) | every drawing at the scale it had before the change |
