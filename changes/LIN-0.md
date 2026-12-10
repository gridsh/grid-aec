# 2026-12-10: the line crate, built to WebAssembly and loaded from TypeScript (LIN-0)

## For people

- People who work on Grid's engine get its line crate, `grid-lines`: a building's flat faces and
  curves in, the exact lines of a plan, elevation, section, axonometric or exploded view out, each
  with its part, its kind, how many faces hide it and whether it is seen through glass. CI builds
  it to a WebAssembly file and checks that the file gives the same bytes as the native build.
  Nothing draws with it yet, and nobody who installs Grid needs Rust (LIN-0).

## For agents

- No change to what a tool answers. No new code in the record.
