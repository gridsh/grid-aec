// @ts-check
/**
 * ENG-0: writes the third-party notices the engine ships: for every Rust crate in it, the
 * licence it is used under and that licence's text with the crate's copyright line. `cargo about`
 * does the reading, with `engine/about.toml` (the licences the gate allows) and `engine/about.hbs`
 * (the layout). A crate under a licence off the list stops it, and nothing is written.
 *
 * Usage: node scripts/write-engine-notices.mjs [output-file]
 *   The default output file is engine/third-party-notices.txt, which engine/.gitignore leaves out of
 *   the repository: a release writes it fresh.
 *
 * This is a contributor and release step. No npm script and no install hook runs it, and it needs
 * Rust, which people who only install Grid never have. See engine/LICENCES.md.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, renameSync, rmSync } from 'node:fs'
import { homedir } from 'node:os'
import { delimiter, dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

/** The version of `cargo-about` the engine's workflow installs, and the one the notices were tried with. */
export const CARGO_ABOUT_VERSION = '0.9.3'

/** How to install it. The command-line program is behind a feature that `cargo install` must ask for. */
export const CARGO_ABOUT_INSTALL = `cargo install cargo-about --locked --version ${CARGO_ABOUT_VERSION} --features cli`

/** The default output file, relative to the repository. */
const DEFAULT_OUTPUT = join('engine', 'third-party-notices.txt')

/**
 * @typedef {{ status: 'absent' | 'skipped' | 'ok' | 'failed', lines: string[] }} NoticesResult
 */

/**
 * @param {string} engineDir the `engine/` folder
 * @param {string} output the file to write
 * @param {{ cargo?: string, require?: boolean }} [options] `cargo` is the command to run (default
 *   GRID_CARGO, then `cargo`); `require` makes a missing `cargo-about` a failure (default: true when
 *   GRID_REQUIRE_ENGINE_LICENCES is `1`)
 * @returns {NoticesResult}
 */
export function writeNotices(engineDir, output, options = {}) {
  if (!existsSync(join(engineDir, 'Cargo.toml'))) return { status: 'absent', lines: ['The engine has no Cargo.toml yet: no crates to write notices for.'] }
  const cargo = options.cargo ?? process.env.GRID_CARGO ?? 'cargo'
  const require = options.require ?? process.env.GRID_REQUIRE_ENGINE_LICENCES === '1'
  // rustup puts cargo in ~/.cargo/bin, which a shell may not have on its path.
  const env = { ...process.env, PATH: `${process.env.PATH ?? ''}${delimiter}${join(homedir(), '.cargo', 'bin')}` }
  // Run in the engine folder, so rustup reads the pinned compiler in engine/rust-toolchain.toml.
  const run = (/** @type {string[]} */ args) => spawnSync(cargo, args, { cwd: engineDir, env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  if (run(['about', '--version']).status !== 0) {
    if (require) return { status: 'failed', lines: [`cargo-about is not installed, and the notices must be written: ${CARGO_ABOUT_INSTALL}`] }
    return { status: 'skipped', lines: [`cargo-about is not installed: no notices were written. Install it with ${CARGO_ABOUT_INSTALL}`] }
  }
  // Written beside the target and moved into place, so a failed run leaves no half-written file.
  const partial = `${output}.partial`
  mkdirSync(dirname(output), { recursive: true })
  const result = run([
    'about',
    'generate',
    '--manifest-path',
    join(engineDir, 'Cargo.toml'),
    '--config',
    join(engineDir, 'about.toml'),
    '--workspace',
    // The engine commits its Cargo.lock and builds with it; a workspace with none (a test's) cannot be
    // locked. The run stays online on purpose: a crate that ships no licence file has its notice (with
    // its copyright line) fetched from its repository, and offline it would get a bare template.
    ...(existsSync(join(engineDir, 'Cargo.lock')) ? ['--locked'] : []),
    '--output-file',
    partial,
    join(engineDir, 'about.hbs'),
  ])
  if (result.status !== 0) {
    rmSync(partial, { force: true })
    const said = `${result.stdout ?? ''}\n${result.stderr ?? ''}`.split(/\r?\n/).filter((line) => line.trim() !== '').slice(0, 20)
    return { status: 'failed', lines: said.length > 0 ? said : ['cargo about stopped without a message.'] }
  }
  renameSync(partial, output)
  return { status: 'ok', lines: [] }
}

/**
 * @param {string[]} argv the arguments after the script's name
 * @returns {number} the exit code
 */
export function main(argv) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
  const output = resolve(argv[0] ?? join(root, DEFAULT_OUTPUT))
  const result = writeNotices(join(root, 'engine'), output)
  if (result.status === 'ok') {
    console.log(`Wrote the engine's third-party notices to ${output}.`)
    return 0
  }
  // Asked for by name, so nothing written is a failure whatever the reason.
  for (const line of result.lines) console.error(line)
  return 1
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exitCode = main(process.argv.slice(2))
}
