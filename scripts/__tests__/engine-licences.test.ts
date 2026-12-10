import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { CARGO_ABOUT_INSTALL } from '../write-engine-notices.mjs'
import { CARGO_DENY_VERSION, checkEngine, describeDenyOutput, readAllowedLicences, scanHeaders } from '../check-licenses.mjs'

/**
 * ENG-0: the licence gate for the engine's Rust crates, the pinned compiler and the Rust checks on
 * GitHub. GitHub cannot run here: the workflow is held to what it must say, and the gate itself
 * runs for real against small workspaces built in a temporary folder.
 */

const root = resolve(__dirname, '../..')
const denyText = readFileSync(join(root, 'engine/deny.toml'), 'utf8')
const workflow = readFileSync(join(root, '.github/workflows/engine.yml'), 'utf8')

/** The licences the engine's crates may be under, and no others. */
const ALLOWED = [
  'MIT',
  'MIT-0',
  'Apache-2.0',
  'Apache-2.0 WITH LLVM-exception',
  'BSD-2-Clause',
  'BSD-3-Clause',
  'BSD-3-Clause-LBNL',
  'ISC',
  'Zlib',
  'Unicode-3.0',
  'CC0-1.0',
  'BSL-1.0',
  'Unlicense',
  'IJG',
]

const folders: string[] = []
function temp(): string {
  const folder = mkdtempSync(join(tmpdir(), 'grid-engine-licences-'))
  folders.push(folder)
  return folder
}
afterEach(() => {
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true })
})

function write(file: string, text: string) {
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, text)
}

describe('engine/LICENCES.md', () => {
  const page = readFileSync(join(root, 'engine/LICENCES.md'), 'utf8')

  it('names no program Grid might one day adapt code from, since nothing is adapted yet', () => {
    expect(page).not.toMatch(/Mitsuba|Radiance|pbrt|Cycles|Blender/)
  })

  it('names every file of the notices step and the scan\'s bluntness', () => {
    for (const file of ['about.toml', 'about.hbs', 'write-engine-notices.mjs', 'deny.toml']) expect(page).toContain(file)
    expect(page).toMatch(/blunt/)
  })
})

describe('the pinned compiler', () => {
  const toolchain = readFileSync(join(root, 'engine/rust-toolchain.toml'), 'utf8')

  it('is one exact version, never a moving channel', () => {
    expect(toolchain).toMatch(/^channel = "\d+\.\d+\.\d+"$/m)
    expect(toolchain).not.toMatch(/^channel = "(stable|beta|nightly)/m)
  })

  it('brings the formatter and the linter the checks run', () => {
    expect(toolchain).toMatch(/^components = \[.*"rustfmt".*\]$/m)
    expect(toolchain).toMatch(/^components = \[.*"clippy".*\]$/m)
  })
})

describe('engine/deny.toml', () => {
  it('allows exactly the licences the engine may use', () => {
    expect(readAllowedLicences(denyText)).toEqual(ALLOWED)
  })

  it('refuses an unknown registry and an unknown git source, and lists no git source', () => {
    expect(denyText).toMatch(/^unknown-registry = "deny"$/m)
    expect(denyText).toMatch(/^unknown-git = "deny"$/m)
    expect(denyText).toMatch(/^allow-git = \[\]$/m)
    expect(denyText).toMatch(/^allow-registry = \["https:\/\/github\.com\/rust-lang\/crates\.io-index"\]$/m)
  })

  it('checks the crates only a build or a test needs, and every system the engine is built for', () => {
    expect(denyText).toMatch(/^exclude-dev = false$/m)
    for (const target of ['linux-gnu', 'windows-msvc', 'apple-darwin', 'wasm32-unknown-unknown']) expect(denyText).toContain(target)
  })

  it('names no copyleft licence as allowed', () => {
    for (const id of readAllowedLicences(denyText)) expect(id).not.toMatch(/GPL|MPL|EPL|CDDL|OSL/i)
  })
})

describe('readAllowedLicences', () => {
  it('reads the allow list of the licences table and nothing else', () => {
    const text = '[licenses]\nallow = [\n  "MIT",\n  "Apache-2.0 WITH LLVM-exception", # comment\n]\ndeny = ["GPL-3.0"]\n[bans]\nallow = ["x"]\n'
    expect(readAllowedLicences(text)).toEqual(['MIT', 'Apache-2.0 WITH LLVM-exception'])
  })

  it('fails when the file has no list', () => {
    expect(() => readAllowedLicences('[bans]\n')).toThrow(/allow/)
  })
})

describe('scanHeaders', () => {
  it('fails a licence header outside the list, with its file and line', () => {
    const dir = temp()
    write(join(dir, 'engine/crates/a/src/lib.rs'), '// SPDX-License-Identifier: MIT\nfn a() {}\n')
    write(join(dir, 'engine/crates/b/src/lib.rs'), 'fn b() {}\n// SPDX-License-Identifier: GPL-3.0-or-later\n')
    const findings = scanHeaders(dir, ['engine'], ALLOWED)
    expect(findings).toHaveLength(1)
    expect(findings[0]).toMatchObject({ file: 'engine/crates/b/src/lib.rs', line: 2, license: 'GPL-3.0-or-later' })
  })

  it('passes a choice of licences when one of them is on the list', () => {
    const dir = temp()
    write(join(dir, 'engine/x.rs'), '// SPDX-License-Identifier: (MIT OR GPL-2.0-only)\n')
    write(join(dir, 'engine/y.rs'), '/* SPDX-License-Identifier: GPL-2.0-only AND MIT */\n')
    expect(scanHeaders(dir, ['engine'], ALLOWED).map((f) => f.file)).toEqual(['engine/y.rs'])
  })

  it('fails the words of a copyleft header that carry no identifier', () => {
    const dir = temp()
    write(join(dir, 'engine/c.c'), '/* This program is free software; you can redistribute it under the terms of the GNU General Public License */\n')
    write(join(dir, 'engine/d.c'), '/* This Source Code Form is subject to the terms of the Mozilla Public License, v. 2.0. */\n')
    const files = scanHeaders(dir, ['engine'], ALLOWED).map((f) => f.file)
    expect(files).toEqual(['engine/c.c', 'engine/d.c'])
  })

  it('does not read build output, installed packages or its own list, and skips folders that do not exist', () => {
    const dir = temp()
    write(join(dir, 'engine/target/debug/x.rs'), '// SPDX-License-Identifier: GPL-3.0\n')
    write(join(dir, 'engine/node_modules/y/index.js'), '// SPDX-License-Identifier: GPL-3.0\n')
    write(join(dir, 'engine/deny.toml'), '# GNU General Public License, SPDX-License-Identifier: GPL-3.0\n')
    expect(scanHeaders(dir, ['engine', 'packages/not-here'], ALLOWED)).toEqual([])
  })
})

describe('describeDenyOutput', () => {
  const diagnostic = {
    type: 'diagnostic',
    fields: {
      code: 'rejected',
      message: 'failed to satisfy license requirements',
      severity: 'error',
      labels: [{ span: 'MPL-2.0', message: 'rejected: license is not explicitly allowed' }],
      graphs: [{ Krate: { name: 'symphonia', version: '0.5.4' }, parents: [{ Krate: { name: 'mid', version: '0.2.0' }, parents: [{ Krate: { name: 'app', version: '0.1.0' } }] }] }],
    },
  }

  it('says the crate, its licence and who brings it in', () => {
    const lines = describeDenyOutput(JSON.stringify(diagnostic))
    expect(lines).toEqual(['symphonia@0.5.4  MPL-2.0  (brought in by mid@0.2.0, which app@0.1.0 brings in)'])
  })

  it('names the first three ways in and counts the rest', () => {
    const many = { ...diagnostic, fields: { ...diagnostic.fields, graphs: [{ Krate: { name: 'core', version: '1.0.0' }, parents: ['a', 'b', 'c', 'd', 'e'].map((name) => ({ Krate: { name, version: '1.0.0' } })) }] } }
    expect(describeDenyOutput(JSON.stringify(many))).toEqual(['core@1.0.0  MPL-2.0  (brought in by a@1.0.0; and by b@1.0.0; and by c@1.0.0; and 2 more)'])
  })

  it('names a crate the workspace itself uses as brought in by the workspace', () => {
    const direct = { ...diagnostic, fields: { ...diagnostic.fields, graphs: [{ Krate: { name: 'symphonia', version: '0.5.4' } }] } }
    expect(describeDenyOutput(JSON.stringify(direct))).toEqual(['symphonia@0.5.4  MPL-2.0  (a crate of the workspace)'])
  })

  it('says why a source was refused, and passes the summary and warnings by', () => {
    const source = { type: 'diagnostic', fields: { code: 'source-not-allowed', severity: 'error', message: 'detected 1 unknown registry', graphs: [{ Krate: { name: 'odd', version: '1.0.0' } }], labels: [] } }
    const warning = { type: 'diagnostic', fields: { code: 'x', severity: 'warning', message: 'meh', graphs: [], labels: [] } }
    const summary = { type: 'summary', fields: { licenses: { errors: 1 } } }
    const text = [source, warning, summary].map((line) => JSON.stringify(line)).join('\n')
    expect(describeDenyOutput(text)).toEqual(['odd@1.0.0  detected 1 unknown registry  (a crate of the workspace)'])
  })

  it('ignores lines that are not JSON', () => {
    expect(describeDenyOutput('warning: something\n')).toEqual([])
  })
})

// The real gate, against small workspaces of path crates (no download). It needs `cargo` and
// `cargo-deny`; set GRID_CARGO to run them some other way, such as through a build slot.
const cargo = process.env.GRID_CARGO ?? 'cargo'
const haveDeny = spawnSync(cargo, ['deny', '--version'], { encoding: 'utf8' }).status === 0

/** A workspace `engine/` with `app` -> `mid` -> a crate under the given licence. */
function workspace(licence: string, name = 'symphonia'): string {
  const dir = temp()
  const crate = (folder: string, id: string, version: string, license: string, deps = '') => {
    write(join(dir, 'engine', folder, 'Cargo.toml'), `[package]\nname = "${id}"\nversion = "${version}"\nedition = "2021"\nlicense = "${license}"\n${deps}`)
    write(join(dir, 'engine', folder, 'src/lib.rs'), '')
  }
  write(join(dir, 'engine/Cargo.toml'), '[workspace]\nmembers = ["app"]\nresolver = "2"\n')
  write(join(dir, 'engine/deny.toml'), denyText)
  crate('app', 'app', '0.1.0', 'Apache-2.0', '[dependencies]\nmid = { path = "../mid" }\n')
  crate('mid', 'mid', '0.2.0', 'MIT', `[dependencies]\n${name} = { path = "../dep" }\n`)
  crate('dep', name, '0.5.4', licence)
  return join(dir, 'engine')
}

// Where the run requires the tool (the Engine workflow sets GRID_REQUIRE_ENGINE_LICENCES=1) a
// missing cargo-deny fails these tests. Anywhere else they are skipped, and the title says why.
const required = process.env.GRID_REQUIRE_ENGINE_LICENCES === '1'
const skipReason = ` (skipped: cargo-deny was not found; install it with cargo install cargo-deny --locked --version ${CARGO_DENY_VERSION})`

if (!haveDeny && !required) console.warn(`SKIPPED tests that run cargo-deny:${skipReason}`)

describe.skipIf(!haveDeny && !required)(`checkEngine, with cargo-deny${haveDeny || required ? '' : skipReason}`, () => {
  it('finds cargo-deny where the run requires it', () => {
    if (required) expect(haveDeny, 'cargo-deny must be installed here').toBe(true)
  })

  it('passes when every crate is under an allowed licence', () => {
    const result = checkEngine(workspace('MIT OR Apache-2.0', 'fine'), { cargo })
    expect(result).toMatchObject({ status: 'ok', lines: [] })
  })

  it('turns red when the symphonia crate (MPL-2.0) is added on purpose', () => {
    const result = checkEngine(workspace('MPL-2.0'), { cargo })
    expect(result.status).toBe('failed')
    expect(result.lines).toEqual(['symphonia@0.5.4  MPL-2.0  (brought in by mid@0.2.0, which app@0.1.0 brings in)'])
  })

  it('fails a crate under a strong copyleft licence', () => {
    expect(checkEngine(workspace('GPL-3.0-only', 'gnu'), { cargo }).status).toBe('failed')
  })

  it('records the permissive side of a choice of licences', () => {
    expect(checkEngine(workspace('MIT OR GPL-3.0-only', 'choice'), { cargo }).status).toBe('ok')
    expect(checkEngine(workspace('GPL-3.0-only OR MPL-2.0', 'choice'), { cargo }).status).toBe('failed')
  })
})

describe('checkEngine, without an engine or a tool', () => {
  it('has nothing to check before the engine has a Cargo.toml', () => {
    const dir = temp()
    mkdirSync(join(dir, 'engine'))
    expect(checkEngine(join(dir, 'engine'), { cargo })).toMatchObject({ status: 'absent', lines: [] })
  })

  it('says it was skipped, not passed, when cargo-deny is not installed and nobody asked for it', () => {
    const engine = workspace('MIT')
    const result = checkEngine(engine, { cargo: 'grid-no-such-cargo-tool' })
    expect(result.status).toBe('skipped')
  })

  it('fails when cargo-deny is not installed and the run requires it', () => {
    const engine = workspace('MIT')
    const result = checkEngine(engine, { cargo: 'grid-no-such-cargo-tool', require: true })
    expect(result.status).toBe('failed')
    expect(result.lines.join('\n')).toMatch(/cargo install cargo-deny/)
  })
})

describe('the Rust workflow', () => {
  const runs = workflow
    .split('\n')
    .filter((line) => !/^\s*#/.test(line))
    .map((line) => /^\s*run: (.+)$/.exec(line)?.[1])
    .filter((run): run is string => run !== undefined)

  it('runs on every pull request and on pushes to main', () => {
    expect(workflow).toMatch(/^on:\n {2}pull_request:\n {2}push:\n {4}branches: \[main\]$/m)
  })

  it('builds on Ubuntu, Windows and both kinds of Mac, and lets one system fail without stopping the others', () => {
    expect(workflow).toMatch(/^ {8}os: \[ubuntu-latest, windows-latest, macos-latest, macos-15-intel\]$/m)
    expect(workflow).toMatch(/runs-on: \$\{\{ matrix\.os \}\}/)
    expect(workflow).toMatch(/^ {6}fail-fast: false$/m)
    expect(workflow.match(/^ {4}timeout-minutes: \d+$/gm)?.length).toBe(2)
  })

  it('formats, lints with warnings as errors, and tests, all on the locked dependencies', () => {
    expect(runs).toContain('cargo fmt --all --check')
    expect(runs).toContain('cargo clippy --locked --workspace --all-targets -- -D warnings')
    expect(runs).toContain('cargo test --locked --workspace')
  })

  it('runs the licence gate with cargo-deny at a pinned version, and requires it', () => {
    expect(runs.some((run) => /^cargo install cargo-deny --locked --version \d+\.\d+\.\d+$/.test(run))).toBe(true)
    expect(runs).toContain('node scripts/check-licenses.mjs')
    expect(workflow).toMatch(/GRID_REQUIRE_ENGINE_LICENCES: '1'/)
  })

  it('installs the cargo-deny version the script names', () => {
    expect(runs).toContain(`cargo install cargo-deny --locked --version ${CARGO_DENY_VERSION}`)
  })

  it('does nothing, and stays green, until the engine has a Cargo.toml, so Node alone builds Grid', () => {
    expect(workflow).toContain("hashFiles('engine/Cargo.toml') != ''")
    // The Rust job is Rust only. The licences job installs the Node packages for its tests.
    const rustJob = workflow.slice(workflow.indexOf('  rust:'), workflow.indexOf('  licences:'))
    expect(rustJob).not.toMatch(/\bnpm\b/)
  })

  it('runs these tests, and the notices tests, in the licences job, where cargo and the tools are installed and required', () => {
    const job = workflow.slice(workflow.indexOf('  licences:'))
    expect(runs).toContain('npm ci --ignore-scripts')
    expect(runs).toContain('npx vitest run scripts/__tests__/engine-licences.test.ts scripts/__tests__/engine-notices.test.ts')
    // The tools are installed whether or not the engine has a Cargo.toml yet: the tests build their own workspaces.
    const install = job.slice(job.indexOf('Install the pinned compiler'), job.indexOf('Install cargo-deny'))
    expect(install).not.toContain('hashFiles')
    expect(job.slice(job.indexOf('Install cargo-deny'), job.indexOf('Run the licence and notices tests'))).not.toContain('hashFiles')
    expect(job.slice(job.indexOf('Check licences'))).toContain("hashFiles('engine/Cargo.toml') != ''")
    const tests = job.slice(job.indexOf('Run the licence and notices tests'), job.indexOf('Check licences'))
    expect(tests).toMatch(/GRID_REQUIRE_ENGINE_LICENCES: '1'/)
  })

  it('installs cargo-about at the version the notices script names', () => {
    expect(runs).toContain(CARGO_ABOUT_INSTALL)
  })
})
