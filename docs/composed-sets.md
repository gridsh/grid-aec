# Composed sets: your own pages as one PDF

Read this when you have drawn a set's pages yourself, one SVG file per page with Grid's drawing
parts placed on them, and need them as one PDF, or when you read what is on those pages back.

- [Making the PDF](#making-the-pdf)
- [The page rules](#the-page-rules)
- [The SVG Grid draws](#the-svg-grid-draws)
- [Text and faces](#text-and-faces)
- [Placing a part](#placing-a-part)
- [The parts file](#the-parts-file)
- [What a whole set holds](#what-a-whole-set-holds)
- [After a change](#after-a-change)
- [The same pages give the same file](#the-same-pages-give-the-same-file)

## Making the PDF

Put one `.svg` file per page in a folder inside the project, named in the order the pages go,
then:

```bash
grid compose sheets --out exports/set.pdf
```

The tool server's `grid_compose` does the same with `folder` and `out`; from code,
`composeSetPdf(pages, options)` takes the pages as `{ name, svg }` and gives back the PDF's bytes
and what is on each page. Both write two files: the PDF, and beside it `<set>.parts.json`
(`exports/set.parts.json` here). With no `--out`, the PDF is `<folder>.pdf` beside the folder.
`--title` sets the title in the PDF's properties (its file name when left out).

The answer gives the page count, the Grid parts found on each page with the scale they print at,
and the parts file's path. Every page is read and checked before anything is written: a page Grid
cannot draw is refused, naming the page and the element, and no file is written.

## The page rules

- One file is one page. The pages go in file-name order, numbers counted as numbers:
  `page-9.svg` comes before `page-10.svg`. Files not ending `.svg` are passed over.
- The page's size is its outermost `<svg>`'s `width` and `height`, in `mm`:
  `width="420mm" height="297mm"` is an A3 landscape page, which the PDF makes 1190.55 by 841.89
  points (420 / 25.4 × 72). A page with no size in mm is refused. A side may be up to 5080 mm, the
  most a PDF page takes.
- The `viewBox` gives the units inside the page. Write `viewBox="0 0 420 297"` on an A3 page and
  one unit is one millimetre on the paper. With no `viewBox` the units are CSS pixels, 96 to the
  inch, as in a browser.
- A length written with a unit (`px`, `mm`, `cm`, `in`, `pt`, `pc`) is that unit as CSS reads it,
  converted into the page's units, as a browser converts it: `stroke-width="0.35mm"` inside a page
  whose viewBox is in millimetres is 1.32 of its units, not 0.35. Inside the page, write plain
  numbers in the viewBox's units.
- Nothing paints the paper: a page is white where nothing is drawn.

## The SVG Grid draws

The elements: `svg` (nested too, with `x`, `y`, `width`, `height` and `viewBox`, its drawing
fitted into its box and clipped to it), `g`, `path`, `line`, `polyline`, `polygon`, `rect`
(with `rx`), `circle`, `ellipse`, `text` and `tspan`. `title`, `desc` and `metadata` draw nothing
and are passed over.

The attributes, besides each element's own geometry: `fill`, `stroke`, `stroke-width`,
`stroke-dasharray`, `stroke-linecap`, `stroke-linejoin`, `fill-rule`, `opacity`, `fill-opacity`,
`stroke-opacity`, `transform` (`translate`, `scale`, `rotate`, `matrix`), `font-size`,
`font-weight`, `font-family` and `text-anchor`, and `dx` and `dy` on text. Colours are hex,
`rgb()` or a colour's name. A `style` attribute is read as the attributes it sets. `id`, `class`,
`data-*`, `aria-*` and the namespace attributes say what a part is and are kept out of the drawing.

Anything else is refused, with the page, the element, its line and the attribute named, so
nothing on a page is left off the PDF in silence: a `foreignObject`, an `image`, `use`, `defs`,
gradients and patterns, `clip-path`, masks and filters, `skewX`, a list of positions on a text,
`preserveAspectRatio` other than the default, and `currentColor`.

Everything is drawn as vector: paths stay paths, text stays text, and no part of a page is turned
into a picture.

## Text and faces

Text is drawn in the faces Grid ships, embedded in the PDF: Source Sans 3 and Source Serif 4, in
regular and semibold (`font-weight` 600 or more, or `bold`). A `font-family` list is drawn in the
first family of it Grid carries: `Source Sans 3`, `sans-serif`, `Grid Sheet Sans` (the sans) and
`Source Serif 4`, `serif`, `Grid Sheet Serif` (the serif). A family Grid does not carry, such as
`Helvetica`, is drawn in the sans, and the answer names it once.

A `tspan` inside a `text` is a run of it: with its own `x` or `y` it starts a new line of it, and
`dx` and `dy` move it on. Each line is anchored as a whole by `text-anchor`. Spaces are as SVG
spaces them: line breaks and runs of spaces are one space, and a text's first and last spaces go.

## Placing a part

A Grid drawing part (`docs/drawing-parts.md`) is an SVG whose root group carries
`data-grid-part`, `data-grid-plan` and `data-grid-scale`, and whose units are the part's
millimetres. Place it on a page whose units are millimetres in one of two ways:

```xml
<!-- The part's own svg, its width and height as plain numbers in the page's millimetres. -->
<g transform="translate(20 10)">
  <svg width="180" height="280" viewBox="0 0 180 280">
    <g data-grid-part="plan:ground" data-grid-plan="3f9c2a1b7d4e" data-grid-scale="50"> … </g>
  </svg>
</g>

<!-- Or its root group alone, moved into place. -->
<g transform="translate(20 10)">
  <g data-grid-part="plan:ground" data-grid-plan="3f9c2a1b7d4e" data-grid-scale="50"> … </g>
</g>
```

Copy the part's `svg` with its width and height written as plain numbers: `width="180mm"` inside
a page in millimetres is 180 CSS millimetres, 680 of the page's units, as a browser draws it.

A part drawn at 1:50 and placed with `scale(0.5)` prints at 1:100: the parts file says both.

## The parts file

`<set>.parts.json` holds what is on each page, for the checks that read the finished set. Every
length and position is in millimetres on the page, from its top-left corner, y down; a box is
`[left, top, right, bottom]`.

```json
{
  "pdf": "set.pdf",
  "units": "mm",
  "pages": [
    {
      "page": 1,
      "file": "01-plans.svg",
      "width": 420,
      "height": 297,
      "parts": [
        {
          "part": "plan:ground",
          "plan": "3f9c2a1b7d4e",
          "scale": 50,
          "placedScale": 100,
          "transform": [0.5, 0, 0, 0.5, 20, 10],
          "drawing": [20, 0, 0, 20, 12.5, 14.2],
          "box": [20, 10, 110, 150]
        }
      ],
      "texts": [{ "text": "GROUND FLOOR", "box": [20.4, 153.2, 52.1, 156.1], "size": 4, "part": 0 }],
      "lines": [[5, 5, 415, 5]]
    }
  ]
}
```

- **parts**: each element with `data-grid-part`, in the order drawn. `part`, `plan` and `scale`
  are its own attributes (`null` where one is missing); `placedScale` is the scale it prints at
  on the page, its own divided by how much the page grows it. `transform` takes a point of the
  part, in its millimetres, to the page: SVG's six numbers `a b c d e f`, the point (x, y) going to
  (a x + c y + e, b x + d y + f). `drawing` is the map from the frame the part's drawing is in (a
  plan's plan metres, an elevation's, a section's or a wall's own metres, y down) into the part's
  millimetres: its root group's own `transform`, as `grid part` writes it, left out where the group
  has none. `box` is the part's own drawing, its `svg`, on the page; for a part placed with no
  `svg` round it, the box of its ink.
- **texts**: each line of text drawn, with its ink box (from the top of its tallest letter to the
  foot of its lowest), its `size` (the letters' size on the page in mm), `angle` in degrees when
  it is turned, and `part`, the part it is in as its place in `parts`, when it is in one.
- **lines**: every line stroked outside the parts, as `[x1, y1, x2, y2]`: lines, the sides of
  rectangles and polygons, and curves in short straight pieces.

`grid ci <plan> --composed <set.pdf>` reads this file to check the set against the plan: parts
drawn from an earlier plan, scales written wrong, marks naming no page, and text over lines or too
small ([composed sets](ci.md#composed-sets)). It also holds the figures you write to the plan's:
every tag a part draws in a table on your pages and every mark a table writes drawn, the areas you
write by the rooms, the levels by the level lines, and the counts in a type table's rows. Write a
table as one text to a cell, each column started at one x, and Grid reads its rows
([how a table is read](ci.md#composed-sets)).

The figures you write in your own words are held too: a line of yours that names one of the plan's
key figures (the footprint, the plot, the areas, an outdoor space, the storeys, a roof's ridge,
eaves, top or pitch, the glass of a wall, the counts) and writes another fails
`pages/figure-differs`; a line that gives a door's or window's mark a size or a sill the schedule
does not fails `pages/opening-differs`; and your texts are held to the plan's display unit
(`pages/unit-mixed`) and to the plan's own names, with no id or software name
(`pages/software-trace`). Write the cover's key figures from `grid_figures`
([key figures](areas.md#key-figures)), each the text it gives, or its value to the places you
write. Grid does not read sentences that are not figures ([the codes](ci.md#composed-sets)).

Each wall tag names one wall across the whole set. A tag that stands for two walls, most often
an existing plan drawn from a plan file of its own beside the new plan drawn from the plan of
works, fails `pages/tag-reused`: draw the existing, demolition and new plans with `grid part` from
the one plan of works, and each kept wall has the same tag on all three
([wall tags](construction-set.md#wall-tags)). A wall tag in the letters of a mark your tables
hold (`W01` beside a window `W1`) warns `pages/tag-stem-clash`; `grid part` picks the wall tags'
letters clear of the plan's own marks and types.

## What a whole set holds

`grid ci <plan> --composed <set.pdf>` also holds the set to being whole, from the Grid parts on its
pages and its tables ([composed sets](ci.md#composed-sets)). A set holds:

- **A plan of every floor** of the plan: a `plan:<floor>` part of each.
- **The sections it needs**: two at least, and for every stair one whose cut crosses it. The cuts
  are the plan's `sections` (C49), or those Grid chooses when it states none, as `grid part` draws
  them. Each section is marked on a plan of the set (a plan part drawn with its `sections` layer
  on), and every section a plan marks is drawn. An elevation's mark is your own text, and is not
  read.
- **An elevation of every side** the building has a facade on.
- **The site plan**, when the plan has a site to draw: a plot, or neighbours or streets round it.
- **A table of each kind of tag the parts draw**: a schedule holding the doors' marks, the
  windows' marks, and the walls' tags when the plans draw them.
- **A drawing list**: a table on a page, the cover as a rule, with a row for each page of the set,
  its number first, then its title and the scale its drawings print at (`as shown` for a page of
  drawings at two scales, or both scales). Grid reads as the list any table two or more of whose
  rows start with a sheet number written as the set's pages are numbered (`A-101`, `A101`); a
  schedule of `D1` and `W1` is no list.

A drawing left out on purpose (a side that is a party wall, with no elevation of its own) goes in
the plan's `accepted`, with why, by what is left out: the floor's id, the stair's room's id, the
side (`west`), `sections`, `site`, `schedule:doors`, `schedule:windows`, `schedule:walls` or `list`.

Its pages are filled: on each page of drawings, the drawings cover at least 0.35 of its drawing
area (`pagesSparseShare`); a drawing alone on its page is at the largest usual scale (1:50, 1:100,
1:200, 1:500) that fits, turned a quarter or not; and the plans of the floors, placed at one scale,
stand at one place on their pages, so they register. Draw the plans with the `floors` frame, the
default, and place each at the same point of its page.

**The drawing area** is the page less 10 mm round every edge, and less its strip: a band down the
right or the left side, or across the foot, at least 40 mm wide, outside every part and holding
your text (the title block). The band starts at a line along it (the title block's edge, drawn at
least half the page's height, or width, long), or with none, where its first text starts. A page
with no Grid part, and the page holding the drawing list, are not held to how they are filled.

## After a change

A change to the plan is drawn into the set you handed over, not into a new one. Keep the PDF and
its parts file of each set you hand over (`set-rev-a.pdf`, `set-rev-a.parts.json`), make the set
after the change from the same pages, and check it against the one before with
`grid ci <plan> --composed <after.pdf> --since-set <before.pdf>` (`grid_ci` with `composed` and
`since_set`; [after a change](ci.md#after-a-change)):

- Keep each drawing on its page, with its page's number and title, at its scale. A new drawing goes
  on a number of its own after its neighbours (`A-301a`), so the pages after it keep theirs; a page
  that drops out leaves its number unused. Grid warns `pages/renumbered` and `pages/rescaled`
  otherwise, and a change of pages or scales the person asked for is said on the cover.
- On every page that changed, move its revision on where the page writes it (`Rev B`, and the day,
  in the strip or a row of its revision table), and mark what changed: a cloud round it with the
  letter in a triangle beside it (`△B`), as its own text. Grid reads the letter, so letter every
  cloud. Grid warns `pages/revision-missing` for a page drawn again whose revision did not move, or
  whose change carries no letter where the set's other changed pages do.

## The same pages give the same file

The PDF holds no date or time and names no program, so the same pages give the same bytes on
every machine, and the parts file is written in a fixed order.
