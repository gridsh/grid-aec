/**
 * The line crate's WebAssembly file for the tests that draw with it: only the file
 * GRID_LINES_WASM names, as CI and the release name the one they have just built (see
 * `load.test.ts`). Without the name the drawing tests skip; GRID_REQUIRE_LINES_WASM=1 makes a
 * missing file fail.
 */
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { linesFromFile, type SyncLines } from '../views/drawer'

const ROOT = resolve(__dirname, '../../../../..')
const NAMED = process.env['GRID_LINES_WASM'] ?? ''
const FILE = NAMED === '' ? undefined : resolve(ROOT, NAMED)

/** Whether CI asks that the file be there. */
export const REQUIRED = process.env['GRID_REQUIRE_LINES_WASM'] === '1'

/** The file's bytes, read once, or undefined when it is not named or not built. */
export const WASM = FILE !== undefined && existsSync(FILE) ? new Uint8Array(readFileSync(FILE)) : undefined

let drawer: SyncLines | undefined

/** The crate, loaded once for the run. */
export function wasmLines(): SyncLines {
  if (WASM === undefined) throw new Error('GRID_LINES_WASM names no built file')
  drawer ??= linesFromFile(WASM)
  return drawer
}
