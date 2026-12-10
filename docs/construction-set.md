# The construction set

Read this when you want the plan as the set of drawings a builder, a permit office or another
consultant reads: numbered sheets, true to scale, black on white, in one PDF.

- [Making the set](#making-the-set)
- [What is in it, and in what order](#what-is-in-it-and-in-what-order)
- [The title block](#the-title-block)
- [Templates: ISO and US](#templates-iso-and-us)
- [The settings, and which wins](#the-settings-and-which-wins)
- [Interior elevations](#interior-elevations)
- [How it looks](#how-it-looks)
- [The same plan gives the same file](#the-same-plan-gives-the-same-file)

## Making the set

`grid sheet plan.json` with no `--layout` makes the construction set (SHT-66). It writes `exports/<name>-construction.pdf` beside the
plan, or the `.pdf` that `--out` names. The tool server's `grid_sheet` makes it with no `layout`,
or with `set: "construction"`, and answers with each sheet's number and title and a small picture
of each sheet.

The other sheets are still there when you ask for them: `--layout client` (a presentation),
`check`, `access`, `works`, `drawing` (one floor at a scale) and `options`.

## What is in it, and in what order

The set is made of families, each a kind of sheet, in a fixed order. Grid draws these now:

| Family | Sheets | ISO number | US number |
|---|---|---|---|
| Cover and index | the project, the drawing index (every sheet that follows by its number, title, scale and revision), and the symbols and abbreviations the set uses | A-00 | A-000 |
| Plans | a plan of each floor, lowest first, with its dimension chains, room names and numbers, door and window marks, section marks and north | A-01, A-02 … | A-101, A-102 … |
| Elevations | the four sides of the building on one sheet, more when they do not fit | on from the plans | A-201 … |
| Sections | the cuts the plans mark (A along the building, B across it) | on | A-301 … |
| Interior elevations | every wall of each kitchen, bathroom, toilet and utility room seen from inside, one view a wall ([below](#interior-elevations)) | on | A-401 … |
| Schedules | the door and window schedule (mark, type, width, height, sill, the rooms either side, the floor) and the room schedule (number, name, use, floor, net area, height, and the totals; with each room's floor, walls, ceiling and skirting finishes when a room of the plan states one) | on | A-601 … |

The registry in `packages/cli/src/sheet/set/families.ts` also holds a place for the families
other work fills: the site plan, setting-out, the roof plan, wall types, details, structure and
the take-off. A family with nothing to draw prints no sheet, and a sheet
too full goes on over the next (a long schedule says "continued").

A firm can choose which families print and in what order with `list` in its standards file (see
[below](#the-settings-and-which-wins)).

## The title block

Every sheet has the same title block in its bottom-right corner: the project (the name, then the
site's name and address), the client and architect when the words file gives them, the sheet's
title, its scale (or NTS for a sheet not to scale), the date, the revision, the status, who drew
it and who checked it, and the sheet number, largest. The status is the one the settings give
(`For permit`, `For construction`), and `Draft` when none is given. A plan sheet also has a
north arrow when the plan states its north, and a scale bar.

## Templates: ISO and US

| | ISO (`iso`, the default) | US (`us`) |
|---|---|---|
| Paper | A3 landscape; any A size | ANSI B (11 × 17 in) landscape; ANSI A to E, ARCH A to E, Letter, Tabloid |
| Numbers | A-01, A-02 … by discipline | A-101 by discipline, series and sheet |
| Lengths | metres (`3.81 m`) | feet and inches (`12'-6"`) |
| Areas | square metres | square feet |
| Scales | 1:50, 1:100, 1:200 … | 1/4" = 1'-0", 1/8" = 1'-0" … |

A plan that states its own units (`display`) keeps them under either template.

## The settings, and which wins

The plan file may keep the set's settings in `sheets` (C47, [the plan file](plan-file.md#the-construction-sets-settings)):

```json
"sheets": {
  "template": "us",
  "paper": "ARCH D",
  "scales": { "plan": 48, "elevation": 96, "section": 48 },
  "north": true,
  "dimensions": { "overall": true, "rooms": true },
  "schedules": ["doors-windows", "rooms"],
  "status": "For permit",
  "drawnBy": "AB",
  "checkedBy": "CD"
}
```

Each field is taken from the first of these that states it:

1. the plan's own `sheets`;
2. `sheets` in the words file beside the plan, `<plan>.sheet.json`, which still reads;
3. `sheets` in the firm's `firm-standards.json` ([a firm's own standards](firm-standards.md#the-firms-construction-set)), which may also give `list`, the families in the firm's order, and `language`;
4. the template's own.

A paper Grid does not print on is refused, naming the papers it does.

## Interior elevations

Every room whose `use` is `kitchen`, `bathroom` (a shower room is one), `toilet` or `utility` gets
a view of each of its walls, seen square on from inside: one view a line of solid wall, from
north round clockwise, so a rectangular room has four. A side open to the next room (a virtual
wall, or none) is not drawn. Each view shows:

- the wall's outline: the floor, the ceiling and the corners, the room's height high (its own
  `height`, else its storey's);
- each door, window and opening in the wall, at its sill and head;
- the fixtures and fitted items standing against the wall (a bath, a basin, a kitchen run, a wall
  unit), at their heights and sizes;
- the room's wall finish and its bands named (C24's `finishes`, [the plan file](plan-file.md#named-wall-door-and-window-types-and-finishes)); a room that states no wall
  finish has none written;
- the dimension chains up the left (floor, sills, heads, bands, ceiling) and under it (corners and
  openings), and the levels of the floor and the ceiling on the right.

Each view is titled with its number, its room and the way the wall looks out of the room:
`3. Bathroom, south wall`. The plans carry the same numbers: in each room drawn, under its name,
a small disc with an arrow at each wall drawn and that view's number beside it; the cover's key
explains the mark.

The views are drawn at the largest of 1:20, 1:25 and 1:50 (on the US template 1/2", 3/8" and
1/4" to the foot) at which every room's views fit one sheet, and rooms share a sheet while they
fit. On A3 a 2.40 × 1.80 m bathroom's four walls fit at 1:50; on A1 at 1:20. A room too large for
a sheet at 1:50 gets a sheet a view. A firm's `list` that leaves out `interior-elevations` leaves
out both the sheets and the marks on the plans.

## How it looks

Black lines on white paper, true to scale and vector throughout: no picture, no colour, no
shadow and no 3D view. One grey is kept for what lies beyond a cut and for what stands already
on a plan with phases. Walls cut by a plan are drawn white inside their black outline.

No sheet says what drew it: no label, no program's name, no id of the plan's parts (a room is
named, a door or window marked as in the schedule), and the PDF's metadata holds its title only.

A brief that says `renders: false` ([the brief](brief.md)) keeps every 3D picture out of the
other sheets too: the client sheet's cover has no 3D still and no saved 3D view is printed.

## The same plan gives the same file

The set depends on the plan, its settings, the words beside it and the date: the same plan and
the same date give the same bytes. The date is `--date`, else `SOURCE_DATE_EPOCH`, else today.
