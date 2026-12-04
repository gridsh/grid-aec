# 2026-12-04: usage lines name every option, and the arithmetic guards have their rows (QAR-19)

## For people

- The first line of each command's help names every option it takes: `grid draw` gains
  `--labels`, `--units`, `--decimal`, `--state`, `--stack`, `--paper-scale`, `--paper` and
  `--frame`; `grid export` gains `usdz`, `--model-scale`, `--colliders` and `--date`; `grid sheet`
  gains `--layout works`, `--split` and `--date`; `grid write` `--decimal`; `grid mark` `--who` and
  `--note`; `grid diff` `--to`; `grid check` `--fail-on`; `grid serve` and `grid mcp`
  `--open-to-network`. `grid edit --help` names every verb. `grid preview --port` says 0 takes any
  free port, as it already did (QAR-19).
- `docs/tolerances.md` lists the arithmetic guards too, each with the figure Grid uses (QAR-19).

## For agents

- The plan schema's `units` says a file in cm, mm, ft or in is read in metres; the guide says
  `grid init` writes a starter plan of two rooms and that room-use words are read in Japanese
  too. No new code in the record.
