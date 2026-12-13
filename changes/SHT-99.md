# 2026-12-12: the set's tables count their rows, give each room and wall its own height and name each row's flat, a layer of no thickness is no longer labelled 0 mm, and grid ci finds a total miscounted and a text cut short (SHT-99)

## For people

- The room schedule's total counts its rows in the right words ("1 room", "12 rooms, 11 in the
  area" where some rooms are left out of the area). The opening schedule's total counts doors,
  windows and other openings from its rows ("4 doors, 6 windows, 0 openings").
- A room under a roof or a sloping ceiling prints its lowest and highest height ("2.52 to 6.81 m");
  an outdoor space such as a deck or a terrace prints no height. The room schedule's CSV gains a
  lowest height column when a room is sloped.
- On a plan with flats, both schedules gain a Flat column, and each row names its flat (or the
  common parts). The opening schedule's CSV gains a flat column.
- The take-off sheet gives each wall segment its own height, its face over its length, so an eaves
  wall no longer prints the ridge's height.
- On the types and details sheets a layer of no thickness, such as a vapour barrier, is drawn as a
  line labelled by its material alone, never 0 mm. Leaders to the layers no longer cross.
- The room plan numbers each room as its schedule does.
- `grid ci` fails a table's total that does not count the rows it closes (`sheet/rows-miscounted`),
  and warns for a text cut short by its drawing's frame or the sheet's edge (`sheet/text-clipped`)
  and, in a composed set, by its part's frame or the page's edge (`pages/text-clipped`). See
  [docs/ci.md](../docs/ci.md) and [docs/construction-set.md](../docs/construction-set.md#what-the-schedules-say).

## For agents

- The room schedule's rows gain `heights` (`lowest`, `highest`) for a room under a roof or a
  sloping ceiling; `height` is null for outdoor and outside space. The opening schedule's rows gain
  `flat` (the flat both sides share, or null) on a plan that lists flats. The CSVs gain a
  `lowest height` column (rooms, when any is sloped) and a `flat` column (openings).
- The room schedule's rule now says heights are as `grid_measure` gives them, the lowest and the
  highest under a roof or a sloping ceiling, and outdoor space has none.
- The opening total reads `{doors}, {windows}, {openings}`.
- The three new codes below. `sheet/rows-miscounted` fails and `sheet/text-clipped` warns, `where`
  holding `sheet:<number>`; `pages/text-clipped` warns, `where` holding `page:N`. Each line names
  the table and its count, or the text, where it stands, how far it runs past and on which side.

## Codes

| `sheet/rows-miscounted` | {label}: a table's total does not count the rows it closes (in Grid's own construction set) | every total that counts a table's rows counting them |
| `sheet/text-clipped` | {label}: a text is cut short by its drawing's frame or the sheet's edge (in Grid's own construction set) | every text whole, inside its drawing's frame and on the sheet |
| `pages/text-clipped` | {label}: a text is cut short by its part's frame or the page's edge (in the composed set) | every text whole, inside its part's frame and on the page |
