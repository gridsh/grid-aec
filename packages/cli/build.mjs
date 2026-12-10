// @ts-check
/**
 * Bundles the `grid` command into `dist/grid.mjs`, which `grid` and `grid-aec` run.
 *
 * Grid's packages are TypeScript sources; esbuild (MIT) turns the command and everything it
 * imports into an ES module that plain Node runs. `@napi-rs/canvas` stays outside: it is a
 * native module, loaded from `node_modules` on the first PNG.
 *
 * What a command imports only when it needs it goes into its own file under `dist/chunks/`,
 * so the rest start without it: a 3D still (`grid draw --3d`) brings Three and React, about
 * 1.7 MB, which every other command would otherwise read at start.
 *
 * CMD-73: the library beside it, `dist/index.mjs`, with its types, `dist/index.d.ts`.
 *
 * Usage: node build.mjs [--metafile]
 */
import { build } from 'esbuild'
import { chmodSync, cpSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { declarationsOf } from './declarations.mjs'
import { bundledPackageFolders, licenceWithBundled, readBundledLicences } from './licenses.mjs'

const here = (/** @type {string} */ path) => fileURLToPath(new URL(path, import.meta.url))

// Chunks of an earlier build would pile up under their old names.
rmSync(here('./dist'), { recursive: true, force: true })

const result = await build({
  entryPoints: { grid: here('./src/command/bin.ts') },
  outdir: here('./dist'),
  outExtension: { '.js': '.mjs' },
  chunkNames: 'chunks/[name]-[hash]',
  splitting: true,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  external: ['@napi-rs/canvas'],
  // CMD-40: the pages of docs/ are imported as text and served as resources.
  loader: { '.md': 'text' },
  // React's production build: the development one only adds checks and warnings.
  define: { 'process.env.NODE_ENV': '"production"' },
  banner: { js: '#!/usr/bin/env node' },
  // The licence comments of what is bundled stay, at the end of the file.
  legalComments: 'eof',
  // CMD-7: not `minify`, whose `minifySyntax` breaks a bundle split into chunks: esbuild 0.21 puts a
  // constant's value where it is used and drops the constant, though a module read whole
  // (`import * as`) still names it, so reading `grid://schema/plan` ended the tool server.
  minifyWhitespace: true,
  minifyIdentifiers: true,
  sourcemap: false,
  // CMD-144: the metafile names the packages bundled, whose licences dist/LICENSE carries.
  metafile: true,
  logLevel: 'warning',
})

// Runnable as ./dist/grid.mjs too. npm sets this itself when it links the bin.
chmodSync(here('./dist/grid.mjs'), 0o755)

// CMD-73: the library, `import ... from 'grid-aec'`: one module that runs nothing on import, and its
// types, written whole (declarations.mjs), so they need neither Grid's sources nor zod.
const library = await build({
  entryPoints: { index: here('./src/api/index.ts') },
  outdir: here('./dist'),
  outExtension: { '.js': '.mjs' },
  // CMD-147: the tool server the library runs its tools on is loaded on the first such call, from its chunk.
  chunkNames: 'chunks/[name]-[hash]',
  splitting: true,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  external: ['@napi-rs/canvas'],
  // CMD-147: the library runs the tool server's tools in memory, and they serve the pages of docs/.
  loader: { '.md': 'text' },
  define: { 'process.env.NODE_ENV': '"production"' },
  legalComments: 'eof',
  // Not `minify`: its `minifySyntax` breaks a bundle split into chunks (CMD-7, above).
  minifyWhitespace: true,
  minifyIdentifiers: true,
  metafile: true,
  logLevel: 'warning',
})
writeFileSync(here('./dist/index.d.ts'), declarationsOf(here('./src/api/index.ts'), here('./tsconfig.json')))

// CMD-7: the plan's structure as a JSON Schema, worked out from the code on every build, beside
// grid.mjs and in the package.
const schemaBuild = await build({
  stdin: { contents: "export { planJsonSchema } from '@ongrid/floorplan/types/planSchema'\n", resolveDir: here('.'), loader: 'ts' },
  bundle: true,
  write: false,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  logLevel: 'warning',
})
const schemaModule = await import(`data:text/javascript;base64,${Buffer.from(schemaBuild.outputFiles[0].text).toString('base64')}`)
writeFileSync(here('./dist/plan.schema.json'), `${JSON.stringify(schemaModule.planJsonSchema(), null, 2)}\n`)

// The sheet's fonts (VEW-7), read by the canvas beside grid.mjs.
cpSync(here('./fonts'), here('./dist/fonts'), { recursive: true })

// CMD-144: Grid's licence, then the licence of every library bundled above, which pack.mjs ships
// as the package's LICENSE.
const bundled = readBundledLicences(
  bundledPackageFolders([result.metafile, library.metafile], process.cwd()),
  here('./third-party/licenses'),
)
writeFileSync(here('./dist/LICENSE'), licenceWithBundled(readFileSync(here('../../LICENSE'), 'utf8'), bundled))

if (process.argv.includes('--metafile')) writeFileSync(here('./dist/meta.json'), JSON.stringify(result.metafile))
