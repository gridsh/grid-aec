# 2026-12-01: a stacking diagram of the floors, and sections and facades coloured by use (SHT-45)

## For people

- `grid draw --stack` draws the stacking diagram: every floor a band at its own level and
  floor-to-floor height, coloured by the kind of building, the zone or the room use
  (`--colour kind|zone|use`), labelled with its name, level, area and keys or units, with the lift
  banks beside it and one stack for each building. `--colour use` now goes with `--section` and
  `--facade`, filling the rooms cut and the faces by the use behind them (SHT-45).

## For agents

- `grid_view kind=stack` draws the stacking diagram, with `colour` `kind` (the default), `zone` or
  `use`; its data's `stack` holds the columns, bands (floor, bottom, top, area, measure, kind,
  count, parts), colours, lift banks and totals. `kind=section` and `kind=facade` take
  `colour use`, and refuse any other colour. No new code in the record.
