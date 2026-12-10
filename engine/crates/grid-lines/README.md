# grid-lines

Read this when you work on how Grid draws the lines of a building (its plans, elevations,
sections and axonometrics), when you build or load the line crate's WebAssembly file, or when a
drawing's lines are refused or come out differently on two systems.

The crate turns a building's faces and curves into the lines of one view. TypeScript makes the line scene from the
plan (the building as flat faces in whole micrometres, and the curves Grid knows exactly, see
`grid-scene`; `lineScene` in `packages/floorplan/src/lines/scene.ts` makes it from a plan) and
asks for one view of it. The crate answers the lines of that view, each with its
part, its kind (outline, crease, border, change of material, crossing, cut, glazing, hidden), `qi` (how many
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

## How a view is drawn

The pass is in `src/hidden/`, one step a file:

1. `solid.rs`: every face is moved to the drawing's middle, in whole micrometres, and a section's
   plane cuts away what lies in front of it. A face given twice in one part is taken once. The
   view looks along a direction held as whole numbers: the camera's, rounded to 2^24 steps, so a
   camera turned a billionth of a radian off an axis looks along the axis.
2. `body.rs`: a part is a closed solid when its faces close (each end of each face's side, on the
   line it lies on, is shared by an even number of sides). A point is inside it when rays from the
   point pass through its faces an odd number of times; a point on its surface is not inside. A
   section closes each closed part it goes through again with a face in its plane, the part's
   cut lines its sides: that face hides what lies behind the cut, inside the part.
3. `edges.rs`: every edge is found once on its line in the building and split where other edges
   start or end on it, so a long edge beside two short ones is drawn in three stretches, not
   three lines over each other. Each stretch is named by the faces on it: an outline, a crease
   (sharper than 15°), a border between parts or a change of material in one plane, glazing.
   Two faces in one plane on the same side of an edge, facing each other, are pressed together
   inside the building and are left out first.
4. `junctions.rs`: where a face of one part passes through a face of another at more than 15°,
   away from any edge (a wall running into the underside of a roof, a beam into a wall), the
   line where their planes meet, inside both faces, is a crossing.
5. `clean.rs`: where parts touch, in 3D. For a stretch strictly inside another part's face, each
   of its own faces is asked which way it runs on from it: in that face's plane facing it, the
   two parts are pressed together inside the building; in that plane facing the same way, they
   make one surface; into the other part's solid, it is buried; out of the plane, the surface
   turns. A stretch is dropped when all its faces are pressed or buried, or make one surface of
   one material; it is a change of material where they make one surface of two; and a crossing
   where one turns (a wall's foot on a floor). A cut line is dropped where it is pressed against
   a part of its own material, and is a border against another. Then every stretch is cut where
   it passes through a face of a closed part's solid, and what lies strictly inside another
   part's solid is dropped.
6. `visible.rs`: each stretch against the faces in front of it, nearest first, from a grid of
   their boxes on paper. A face hides the part of a stretch strictly behind its plane and
   strictly inside its outline seen along the view. What lies on a face's outline or in its plane
   stays in sight of that face, and so do the edges the face owns; glazing is see-through, and
   what is seen through it is marked so. Unless hidden lines are asked for, a stretch stops being
   tested once it is covered whole.
7. `assemble.rs`: the pieces on one line on paper are drawn once (seen before hidden, then the
   nearest, then by kind and part). Lines on paper that run the same way (to a thousandth, as
   a sine) and lie within 2 µm of each other are drawn as one: two points rounded to whole
   micrometres the opposite ways lie up to √3 µm apart, in a turned building. Each such group is
   measured along its longest piece, and a line under a micrometre long is not drawn. All of it
   is worked out relative to the drawing's middle, which is added only to the answer's numbers.

Every decision of steps 2 to 6 is the sign of a determinant of whole numbers, worked out without
rounding (`exact.rs`: 128-bit integers, and 256-bit products where places along an edge are
compared). The points a section's plane makes on edges, and the ends of the line where two faces'
planes meet, are rounded to the micrometre, halves to even, so a mirrored or moved building gives
the same points mirrored or moved. Curves (`curves.rs`) are drawn as conic arcs, hidden by testing
short chords of them.

Where a point lies exactly on an outline or in a plane, rules settle it rather than a nudge of the
points: a point on a face's outline or in its plane is not hidden by it, a face seen edge-on
hides nothing, a point on a section's plane is kept, and a point on a part's surface is not
inside it. So what lies on a boundary is seen. Nudging the points instead, by the order they come
in, would settle each such case one way or the other at random: outlines in views along an axis
would come and go, and a mirrored building would not draw the mirrored lines.

## What it answers

Paper is in millimetres at 1:1, with x to the right and y up, measured from where the point
(0, 0, 0) of the faces' coordinates lands (the scene's `origin` is not read); `depth` is
millimetres from the camera's position along the view. Give the camera's position and a cut's
point in the scene's own frame, the one `lineScene`'s `origin` moves the building into: they are
metres in single precision, which 500 km from zero land on a grid of about 3 cm. The answer is sorted, so one scene and
one ask give one answer, byte for byte. Where two breaks on one line lie closer than a nanometre,
which in a turned view is only rounding, no line starts between them, so no line of no length
comes out.

| Code | When |
| --- | --- |
| `engine/bad-scene`, `engine/wrong-version` | the line scene breaks its contract, as `grid-scene` checks it; a bad ask is `engine/bad-scene` with `values.of` = `ask` |
| `lines/not-built` | the view's kind is one this version does not draw yet; `values.kind` names it |
| `lines/not-finite` | a number came out as NaN or infinity: a fault of the crate, never of the scene; `ids` names the part |
| `lines/too-large` | a part lies farther than 2^36 micrometres (about 68 km) from the drawing's middle, past the reach of the exact tests; `ids` names it, `values.most` gives the reach in metres |
| `lines/too-many` | the drawing would test or give more lines than the crate draws at once; `values.count` and `values.most` say how many |

## The same bytes on every system

- No maths function of Rust's standard library whose result may differ by platform: every sine,
  cosine, arctangent, square root and rounding comes from the `libm` crate, built without its
  `arch` feature, so the same software runs on every target. `tests/maths.rs` fails on a call of
  one in `src/`.
- Signs of orientations are exact: whole-number determinants (`src/hidden/exact.rs`). The
  `robust` crate is no longer called.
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

## Checking the lines against the building

Two checks, in doubles, share nothing with the crate nor with each other:

- `tests/oracle/` walks every edge, cut line and crossing of two parts' faces in steps of 10 mm
  (a tenth of a millimetre on paper at 1:100), casts a ray from each point to the eye, and asks
  whether the point is seen (no face in front covers it, and no part the section goes through lies
  round it in the section's plane) and whether a line belongs there (it lies inside no other
  part's solid, and the faces there differ in direction, part or material). A line missing where
  one belongs, a line where none does, and two lines over each other all fail. Points within
  2 µm of a face's outline or plane, or of a solid's surface where that decides, are not judged:
  in a view along an axis, faces whose points lie exactly in one plane are judged exactly. Nor
  are a point on another part's face where materials differ, a cut where two parts touch, and an
  edge on another part's face in one plane whose outline runs within 2 µm of it but not along it.
- `tests/solids/` asks only of the parts' solids, with a millimetre to spare: a seen line drawn
  where everything that could carry it lies inside another part's solid, or behind a part the
  section cut, fails; so does a crossing of two parts' faces, seen and away from their outlines,
  with no line along it.

Neither judges curves, nor which kind a line is. `tests/hidden.rs` runs both on a house and on
turned blocks in 13 views each, on the turned blocks at twelve angles in four views (`GRID_TURNS`
asks for more), and on the ten fixture buildings in `tests/fixtures/drawings` (made by
`lineScene` from `packages/viewer/fixtures/drawings`, written again with `GRID_WRITE_GOLDEN=1 npx
vitest run packages/floorplan/src/lines`) in four views each. It also moves the house and the
turned blocks 500 km and expects the same lines moved, hidden ones too, mirrors the house, and
draws a slab with a hole cut in front of the hole, a beam through a wall, two slabs overlapping
in one plane, a panel given twice and a wall a micrometre thick. Turning the house a billionth of
a radian moves none of its points by a micrometre, so that test shows only that the lines depend
on the scene's whole micrometres and nothing finer. `tests/probe.rs` runs the first check on the
small probe building.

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
- Faces that should meet edge to edge but whose points were rounded to the micrometre one by
  one (a turned building's walls) may overlap or stand apart by under a micrometre. Where two
  such faces lie in one plane and overlap, the border between their parts is not drawn, as for
  any two parts overlapping in one surface; and two walls of one material that should touch are
  cut apart in a section, by a cut line along their joint.
- A section's cut parts hide what lies behind the cut, but are not filled: hatching them is left
  to TypeScript.
- Arcs are hidden by testing short chords of them, so where an arc goes behind a face is right to
  within a chord's distance from the curve (under half a millimetre on a 400 mm column). Curves
  hide nothing, and `lineScene` hands curved walls and round columns over as facets.
- A sphere is not cut by a section's plane.
- The exact tests run in 128-bit integers, which WebAssembly has no instruction for: the file
  draws three to five times slower than the native build. A floating-point filter in front of
  them, falling back to the exact sum only when it is too near zero to tell, is the next speed-up.
- No fills, no anchors, no shadows, and no chaining of lines.
