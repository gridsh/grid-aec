# grid-scene

Read this when you write or read a scene for Grid's engine, or a line scene for its line drawings,
in TypeScript or in Rust, or when one is refused and you want to know why.

The scene is everything the engine needs to film: the plan's floors, rooms and openings, the
triangles of every part, the materials, lamps, sky, mist and cameras. TypeScript makes it from the
plan, its set and its look; the engine reads it and never reads a plan. The line scene is the
building as flat faces, for line drawings, made from the plan alone.

TypeScript is the source of truth: `packages/floorplan/src/picture/contracts/scene.ts` holds the
types, and this crate mirrors every one of them field for field. Both languages hold a scene to the
same rules in the same order, so a fault is refused with the same code, rule and place in each.

## The file

A `.gridscene` file is:

| Bytes | What |
| --- | --- |
| 8 | `GRIDSCN1` |
| 4 | the JSON's length in bytes, a little-endian whole number and a multiple of 16 |
| 4 | zero |
| the length | the JSON, padded with spaces to the length |
| the rest | the binary block |

The block starts 16 bytes after a multiple of 16. A buffer in it is named by a `BufferRef`: its
`offset` in bytes from the start of the block, its `count` in elements (a `f32x3` element is three
numbers), and its `kind`. Every number is little-endian, and a buffer starts at a multiple of the
size of one of its numbers, so it is aligned in memory too. TypeScript's `SceneBlock` lays them so.

Files the scene names and does not carry (a model, a picture, a scan, a simulated grid) are named
by their SHA-256 and handed to the engine beside it; `namedFiles` and `named_files` list them.

The JSON is written with every object's keys in the byte order of their UTF-8, and every list in
the byte order of its ids, so one plan gives one file, byte for byte. A line scene is the JSON
alone, written the same way.

## Numbers and ids

- Lengths are metres in 32-bit floats, relative to `origin`, kept at 64 bits. Z is up, angles are
  radians, colours are linear with Rec.709 primaries, brightness is photometric.
- A transform is twelve numbers, three rows of four, the last column the translation. A mirrored
  one (a negative determinant) is allowed.
- The numbers kept at 64 bits: the origin, recipes' settings (`params` of a generator and of a
  copy) and patterns' settings. Every other number must be finite at 32 bits.
- A line scene's points, centres, radii and heights are whole micrometres from its origin, at most
  2^53 − 1 either way.
- A part's id path is `<floor>/<kind>/<plan id>[/<part>]`; inside an assembly,
  `@<assembly>/…`. Its 64-bit id is the first 8 bytes of BLAKE3 of the path, read little-endian
  (`idOf`, `id_of`). An id path is not empty, has no empty part between slashes, and holds no `|`.
- A seed is the first 8 bytes of BLAKE3 of `<project id>|<id path>|<purpose>|<n>`, where `n` is a
  whole number from 0 to 2^53 − 1 (`seedOf`, `seed_of`).
- Ids are ordered by the bytes of their UTF-8, which is how Rust orders strings. In TypeScript,
  `compareIds` does the same.

## Versions

A scene and a line scene each carry a `contract` (`grid-scene`, `grid-line-scene`) and a whole
`version`, now 1. A reader refuses a version it does not know with `engine/wrong-version` and
`{ contract, found, known }`. A reader ignores a field it does not know, and reads a missing field
that may be null as null.

## What is refused

A scene that breaks a rule is refused with `engine/bad-scene`: `ids` holds the id of the record
concerned, and `values` holds `rule` and, for every rule but `container`, `json` and
`id-clash`, `at`, the place as a JSON pointer. A seed refused names only its rule and its id path.

Only the first fault is named. Both languages look for faults in these stages, in this order:

1. the container, then the JSON's text;
2. the contract, then the version;
3. numbers JSON cannot hold (`finite`), over the whole JSON;
4. the shape, SHA-256s included;
5. ranges; then id paths; then the order of lists;
6. assemblies' ids and copies (`assembly`); then ids that clash;
7. buffers, mesh by mesh, then textures, then lamp patterns: where each is (`buffer`), the numbers
   in it (`finite`), corner and material indices (`index`), then triangles of no area;
8. materials' inputs (`index` for a texture, `reference` for a graph output), recipes' and copies'
   materials and the sky's picture (`index`);
9. what placings, mists and scans name (`reference`);
10. transforms with no volume (`zero-scale`);
11. assemblies that place themselves or are placed too deep (`assembly`).

A line scene: the JSON, the contract and version, `finite`, the shape, ranges, parts' id paths,
order, then rings of no area.

What each rule refuses:

| `rule` | What it refuses |
| --- | --- |
| `container` | A file that is not `GRIDSCN1`, a reserved word that is not zero, a length that is not a multiple of 16 or runs past the end. |
| `json` | Text that is not JSON, or not UTF-8. |
| `contract` | Another contract. |
| `shape` | A missing field, a field of the wrong type, a whole number past its type (a `u8` past 255), a SHA-256 that is not 64 lowercase hexadecimal digits, text with half a surrogate pair, a field left undefined. |
| `finite` | NaN, infinity, or a number past a 32-bit float where the contract keeps 32 bits; in a buffer, with `element`. |
| `range` | A seed past 2^53 − 1, panes other than 1 to 3, channels other than 1, 3 or 4, a CIE sky type other than 1 to 15, a texture or a lamp pattern of no size, a line scene's coordinate past 2^53 − 1, a curve's radius of 0 or less or height below 0. |
| `id` | An id path that is empty, has an empty part, or holds a `|`. |
| `order` | A list not in strictly increasing order of its ids, or an id twice in one; a line scene's faces or curves out of the order of their parts. |
| `assembly` | An assembly's id that does not begin with `@`, an id inside it that does not begin with its id and `/`, a copy's names on a placing of something else, an assembly that places itself, or one placed more than three deep. |
| `id-clash` | Two id paths with one 64-bit id: `ids` holds both, `values.id` the id in hexadecimal. |
| `buffer` | A buffer outside the block, not at a multiple of its number size, of a kind its field does not allow, or of the wrong count. |
| `index` | A corner index past the corners, a material index past the materials, a texture index past the textures; with `element` in a buffer. |
| `zero-area` | A triangle whose corners are on one line (with `triangle`), a line scene's ring of fewer than three points or no area, a face with no ring. |
| `zero-scale` | A transform whose determinant is exactly zero. |
| `reference` | A placing of a mesh, generator or assembly the scene does not have, a mist's or scan's mesh it does not have, a material input naming a graph output the material does not have. |

The buffer kinds each field allows:

| Field | Kinds | Count |
| --- | --- | --- |
| `positions` | `f32x3` | the corners |
| `normals` | `f32x3` | the corners |
| `uv` | `f32x2` | the corners |
| `indices` | `u32`, `u16` | three a triangle, at least one triangle |
| `triangleMaterials` | `u32`, `u16`, `u8` | one a triangle |
| `attributes` | `f32` | the corners |
| a texture's `pixels` | `u8`, `u16`, `f16`, `f32` | width × height × channels |
| a lamp pattern's `candela` | `f32` | vertical × horizontal |

A scene whose file the engine is not handed is refused with `engine/missing-file`, naming the part
and the file (`missing_file`).

Every refusal is a code, ids and values, never a sentence: TypeScript says it in the person's
language.

## Reading and writing

| TypeScript | Rust | What |
| --- | --- | --- |
| `writeScene(scene, block)` | `write_scene(&scene, &block)` | Holds the scene to every rule and writes the file. |
| `readScene(bytes)` | `read_scene(&bytes)` | Reads a file and holds it to every rule. |
| `checkScene(scene, block)` | `check_scene(&scene, &block)` | Holds a scene made in code to every rule. |
| `frameScene(json, block)` | `frame_scene(&json, &block)` | Frames JSON text and a block, unchecked. |
| `writeLineScene`, `readLineScene`, `checkLineScene` | `write_line_scene`, `read_line_scene`, `check_line_scene` | The same for a line scene. |

The line ask and its answer (`LineAsk`, `Lines`) and the line crate's call (`LineDrawer`) are
types only here.

## The fixtures both languages share

`tests/fixtures/` holds what each language writes for the other to read:

- `every-kind.gridscene`: a scene with every kind the contract has, written by TypeScript
  (`__tests__/everyKind.ts` beside `scene.ts`). `every-kind.rust.gridscene` is the same scene
  written back by Rust; numbers may be spelled differently (`4.0` for `4`) and are the same.
- `every-kind.json`: a line scene, a line ask, its answer and an error, written by TypeScript;
  `every-kind.rust.json` is Rust's.
- `ids.json`: ids and seeds TypeScript makes, which Rust must make the same.
- `refused.json`: faults written by hand, each with the code, ids, rule and place both languages
  must refuse it with.

To write them again after a change to the contract, run each side with `GRID_WRITE_GOLDEN=1`,
TypeScript first, then Rust:

```sh
GRID_WRITE_GOLDEN=1 npx vitest run packages/floorplan/src/picture
cd engine && GRID_WRITE_GOLDEN=1 cargo test -p grid-scene
```

and read the difference before you commit it.

BLAKE3 is written in both languages from its published description (J. O'Connor, J.-P. Aumasson,
S. Neves and Z. Wilcox-O'Hearn, "BLAKE3: one function, fast everywhere", 2020), so the crate needs
no C compiler; both are held to the reference implementation's answers.
