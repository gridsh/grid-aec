# The construction set

Read this when you want the plan as the set of drawings a builder, a permit office or another
consultant reads: numbered sheets, true to scale, black on white, in one PDF.

- [Making the set](#making-the-set)
- [What is in it, and in what order](#what-is-in-it-and-in-what-order)
- [The title block](#the-title-block)
- [Templates: ISO and US](#templates-iso-and-us)
- [The settings, and which wins](#the-settings-and-which-wins)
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
| Lighting and sockets | each floor with a light, a switch, a socket or a data point on it, at the plans' scale, with a legend beside the title block: each of those kinds placed on the floor, its symbol, its name and how many | on from the plans | A-1xx, after the plans |
| Elevations | the four sides of the building on one sheet, more when they do not fit | on from the plans | A-201 … |
| Sections | the cuts the plans mark (A along the building, B across it) | on | A-301 … |
| Structure | each floor drawn for the engineer: the structural grid with its axes and the chain between them, the walls that carry load hatched, the columns, the beams overhead dashed, the way each slab spans and the foundations dashed, with a note that the sizes and calculations are the engineer's | S-01 … | S-101 … |
| Schedules | the door and window schedule (mark, type, width, height, sill, the rooms either side, the floor) and the room schedule (number, name, use, floor, net area, height, and the totals) | on | A-601 … |

The registry in `packages/cli/src/sheet/set/families.ts` also holds a place for the families
other work fills: the site plan, setting-out, the roof plan, interior elevations, wall types,
details and the take-off. A family with nothing to draw prints no sheet, and a sheet
too full goes on over the next (a long schedule says "continued").

## Structure and services

The structure sheet is drawn only when the plan states some structure: a wall with
`loadBearing`, a column, a structural grid, or a beam, slab span or foundation in `structure`
([the plan file](plan-file.md#structure-drawn-for-the-engineer)). It draws each floor without its
furniture and fittings, the rooms named without their areas, dimensioned overall and along the
grid. Beside the title block a note says what is drawn and that the sizes and calculations are
the engineer's. Nothing on it is sized or worked out: no member size, load or reinforcement is
written, and no code is named. The plans draw the same structure, so a load-bearing wall is
hatched on the plan of its floor too.

The lighting and sockets sheet is drawn only for a floor with a ceiling light, a pendant light, a
wall light, a switch, a socket or a data point on it, placed as items
([the plan file](plan-file.md#fixtures)). Every item of the floor is drawn where the plan places
it; the legend beside the title block lists only the kinds placed, each counted as the drawing
draws them. The sheet gives positions only: no circuit, rating or size, and a note says those are
the electrical designer's.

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
