# Third-party licence texts

Read this when a library Grid ships changes, or `npm run build` or `npm run check:licenses`
asks for a licence text (CMD-144).

Grid passes on other people's code in two ways, and their licences ask that each one's
copyright notice and licence text travel with it.

- **Libraries bundled into `grid.mjs`, `index.mjs` and `chunks/`** (three.js, React, zod and
  others). `build.mjs` writes `dist/LICENSE`: Grid's licence, then the licence file of every
  package the build read, which `licenses.mjs` collects from the package itself. `pack.mjs` ships
  it as the `LICENSE` of the npm package and of the `.mcpb` bundle. A package that ships no
  licence file stops the build; keep its text in `licenses/`, named as `keptLicenceFile()` names
  it, and say below where it came from.
- **The parts inside the `@napi-rs/canvas` binary** that the `.mcpb` bundle carries (Skia,
  FreeType, HarfBuzz, ICU, libpng, libjpeg-turbo and others, and about 130 Rust libraries).
  `canvas-licenses.txt` holds their texts; `pack.mjs` puts it in the bundle beside `NOTICE`.
  `scripts/canvas-licenses.mjs` writes it, from the parts lists of every platform's binary
  and each part's source; never edit it by hand. When the canvas is updated,
  `npm run check:licenses` fails until it is written again: run
  `node scripts/canvas-licenses.mjs` (it needs the network and git) and commit the result.

## Kept licence texts

| File | Package | Taken from |
| --- | --- | --- |
| `licenses/@react-three__fiber.txt` | @react-three/fiber 8.18.0 | `LICENSE` of github.com/pmndrs/react-three-fiber at tag v8.18.0 |
| `licenses/splaytree.txt` | splaytree 3.2.4 | the "License" section of `Readme.md` of github.com/w8r/splay-tree at tag v3.2.4 |
