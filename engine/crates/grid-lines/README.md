# grid-lines

Read this when you work on how Grid draws the lines of a building (its plans, elevations,
sections and axonometrics), when you build or load the line crate's WebAssembly file, or when a
drawing's lines are refused or come out differently on two systems.

The crate turns a building's faces and curves into the lines of one view. TypeScript makes the line scene from the
plan (the building as flat faces in whole micrometres, and the curves Grid knows exactly, see
`grid-scene`) and asks for one view of it. The crate answers the lines of that view, each with its
part, its kind (outline, crease, border, change of material, cut, glazing, hidden), `qi` (how many
faces hide it), `hiddenBy` (their parts) and `behindGlass`. Pens, weights, hatches and styles stay
in TypeScript.

## Calling it

- From Rust: `grid_lines::Drawer` is the `LineDrawer` of `grid-scene`; `grid_lines::draw_json`
  takes the line scene's JSON and the ask's, and gives the lines' JSON or a refusal's.
- From TypeScript: `packages/floorplan/src/lines/load.ts`. `loadLines(bytes)` compiles the
  WebAssembly file once and gives a `LineDrawer`, plus `draw(sceneJson, askJson)` for the raw
  bytes. A refusal is thrown as a `SceneError`, whose message is its code.

The WebAssembly file imports nothing. It exports its memory and four functions:
`grid_lines_input(length)` makes room for the scene's JSON followed by the ask's and gives where
to write them; `grid_lines_draw(sceneLength, askLength)` draws, and answers 0 for lines or 1 for a
refusal; `grid_lines_output()` and `grid_lines_output_length()` say where the answer's JSON is.

## What it answers

Paper is in millimetres at 1:1, with x to the right and y up, measured from where the point
(0, 0, 0) of the faces' coordinates lands (the scene's `origin` is not read); `depth` is
millimetres from the camera's position along the view. The answer is sorted, so one scene and
one ask give one answer, byte for byte. Where two breaks on one line lie closer than a nanometre,
which in a turned view is only rounding, no line starts between them, so no line of no length
comes out.

| Code | When |
| --- | --- |
| `engine/bad-scene`, `engine/wrong-version` | the line scene breaks its contract, as `grid-scene` checks it; a bad ask is `engine/bad-scene` with `values.of` = `ask` |
| `lines/not-built` | the view's kind is one this version does not draw yet; `values.kind` names it |
| `lines/not-finite` | a number came out as NaN or infinity: a fault of the crate, never of the scene; `ids` names the part |

## The same bytes on every system

- No maths function of Rust's standard library whose result may differ by platform: every sine,
  cosine, arctangent, square root and rounding comes from the `libm` crate, built without its
  `arch` feature, so the same software runs on every target. `tests/maths.rs` fails on a call of
  one in `src/`.
- Signs of orientations are exact: Shewchuk's adaptive predicates, through the `robust` crate.
- No relaxed SIMD, whose answers may differ by processor, and no shared-memory threads: the crate
  will not compile with either target feature (`compile_error!` in `src/lib.rs`). The file CI
  builds is stripped, so it keeps no custom sections, `target_features` among them; `load.test.ts`
  checks that its one memory is not shared.
- `tests/fixtures/probe.json` holds the BLAKE3 of every drawing of three buildings (about 2,000
  faces, 14,000 faces, and a 50-floor tower of 47,000). `tests/probe.rs` checks all 14 natively on
  Linux, Windows and both Macs (`engine.yml`), and `load.test.ts` checks them through the
  WebAssembly file (`lines.yml`).
- `tests/known.rs` also moves every case worked out by hand 500 km, with its camera, and expects
  the same lines moved exactly as far on paper.

## Building and measuring

```sh
cd engine
rustup target add wasm32-unknown-unknown
CARGO_PROFILE_RELEASE_LTO=true CARGO_PROFILE_RELEASE_CODEGEN_UNITS=1 CARGO_PROFILE_RELEASE_STRIP=true \
  cargo build --locked --release -p grid-lines --target wasm32-unknown-unknown
cd ..
GRID_LINES_WASM=engine/target/wasm32-unknown-unknown/release/grid_lines.wasm GRID_LINES_TIMES=1 \
  npx vitest run packages/floorplan/src/lines
```

`load.test.ts` loads only the file `GRID_LINES_WASM` names, and skips without it: a file left
from an earlier build may be older than the crate, and would fail the hashes for no fault. Name
it only right after building it. `GRID_LINES_TIMES=1` prints the file's size and each drawing's
time. On the Rust side,
`GRID_LINES_TIMES=1 cargo test --release -p grid-lines --test probe -- --nocapture` prints the
native times, and `GRID_WRITE_GOLDEN=1` writes the hashes again after a change that is meant to
change the lines. `packages/floorplan/src/lines/__tests__/buildings.ts` makes the same buildings
as `tests/probe.rs`: change one, change both.

## What this version leaves for later

- Perspectives, oblique views and section-perspectives answer `lines/not-built`.
- Faces are not cleaned up in 3D first: where two parts' faces lie in one plane or touch, each
  keeps its own edges, so a joint may be drawn as one part's crease where it is a border.
- Points a section's plane makes are computed in floating point; in a turned view, every point is.
  Tests against a face's plane use the building's own coordinates, so they stay exact.
- Arcs are hidden by testing short chords of them, so where an arc goes behind a face is right to
  within a chord's distance from the curve (under half a millimetre on a 400 mm column).
- A sphere is not cut by a section's plane.
- The 500 km move is tested only in views along an axis; a turned view far from the datum, and a
  camera turned by a billionth of a radian, are not tested yet.
- No fills, no anchors, no shadows, no crossing lines between parts, no chaining of lines, and no
  limit on how many lines come out.
