# 2026-12-01: headroom checked over every stair flight (LVL-49)

## For people

- Each flight of a stair is now checked for headroom along its nosings: where a slab that is not open over it, or another stair's flight or landing, lies less than 2 m above a nosing (Grid's own size, not a code figure), the stair is questioned and what it runs into is named. A loft stair that starts over the main stair's top treads no longer passes without a word (LVL-49).

## For agents

- New code `stair/headroom-short`, worth a look (a warning, the stair is kept in every view): the sentence names the stair, the flight, the clear height, the place, and either the floor whose slab lies over it or the stair above it. Only a stair is asked, not a ladder or an escalator, and only on the whole plan, not on one floor's slice. A stair already in a plan that does this now carries the warning.
- New limit `stairHeadroomLeast` (2 m, Grid's own size, not a code figure) in the tolerance table.

## Codes

| `stair/headroom-short` | {thing} has less headroom over a flight than a person needs | at least the headroom Grid asks over every nosing of a flight, up to the slab or stair above |
