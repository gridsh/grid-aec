# 2026-12-07: a room assumed with no size or count reads "assumed, drawn" (BRF-7)

## For people

- A brief's line for a room Grid assumed, with no size or count, now reads "assumed, drawn" or
  "assumed, not drawn" instead of "assumed for, drawn". A room the person asked for still reads
  "asked for, drawn" (BRF-7).

## For agents

- `grid_write_brief` and every answer that carries the brief: the line for a room wish with no
  size, count, seats or needs and `source: "assumed"` says `assumed, drawn` or
  `assumed, not drawn` where it said `assumed for, drawn`. Given wishes and wishes to avoid keep
  their words. No new code in the record.
