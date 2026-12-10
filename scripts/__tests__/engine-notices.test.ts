import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { readAllowedLicences } from '../check-licenses.mjs'
import { CARGO_ABOUT_INSTALL, writeNotices } from '../write-engine-notices.mjs'

/**
 * ENG-0: `cargo-about` writes the third-party notices the engine ships, from the same list of
 * licences as the gate. Where cargo-about is missing these tests are skipped, with the reason in
 * the title; the Engine workflow installs it, sets GRID_REQUIRE_ENGINE_LICENCES=1, and then a
 * missing tool fails them.
 */

const root = resolve(__dirname, '../..')
const aboutText = readFileSync(join(root, 'engine/about.toml'), 'utf8')
const denyText = readFileSync(join(root, 'engine/deny.toml'), 'utf8')

const folders: string[] = []
function temp(): string {
  const folder = mkdtempSync(join(tmpdir(), 'grid-engine-notices-'))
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

describe('engine/about.toml', () => {
  it('accepts exactly the licences the gate allows', () => {
    const accepted = /^accepted = \[([\s\S]*?)\]/m.exec(aboutText.replace(/#.*$/gm, ''))
    expect(accepted, 'an accepted list').not.toBeNull()
    expect([...accepted![1].matchAll(/"([^"]+)"/g)].map((m) => m[1])).toEqual(readAllowedLicences(denyText))
  })

  it('looks at the same systems as the gate, and leaves out test-only crates, which are not shipped', () => {
    expect(aboutText).toMatch(/^ignore-dev-dependencies = true$/m)
    expect(aboutText).toMatch(/^ignore-build-dependencies = false$/m)
    for (const target of ['x86_64-unknown-linux-gnu', 'aarch64-apple-darwin', 'x86_64-pc-windows-msvc', 'wasm32-unknown-unknown']) {
      expect(aboutText).toContain(target)
    }
  })
})

describe('keeping it out of what an npm installer runs', () => {
  it('is named in no package.json, so no script or install hook can run it', () => {
    for (const manifest of ['package.json', 'packages/cli/package.json', 'packages/floorplan/package.json']) {
      const text = readFileSync(join(root, manifest), 'utf8')
      expect(text, manifest).not.toMatch(/cargo-about|write-engine-notices|about\.hbs/)
    }
  })

  it('is not in the files the published package lists', () => {
    const cli = JSON.parse(readFileSync(join(root, 'packages/cli/package.json'), 'utf8')) as { files?: string[] }
    for (const entry of cli.files ?? []) expect(entry).not.toMatch(/^(engine|scripts)\b/)
  })
})

const cargo = process.env.GRID_CARGO ?? 'cargo'
const haveAbout = spawnSync(cargo, ['about', '--version'], { encoding: 'utf8' }).status === 0
const required = process.env.GRID_REQUIRE_ENGINE_LICENCES === '1'
const skipReason = ` (skipped: cargo-about was not found; install it with ${CARGO_ABOUT_INSTALL})`

const MIT_TEXT = `MIT License

Copyright (c) 2026 Alpha Authors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
`

/** A workspace `engine/` whose one member `app` uses the crate `alpha` 1.2.3, under the given licence. */
function workspace(licence: string): string {
  const dir = temp()
  write(join(dir, 'engine/Cargo.toml'), '[workspace]\nmembers = ["app"]\nresolver = "2"\n')
  write(join(dir, 'engine/about.toml'), aboutText)
  write(join(dir, 'engine/about.hbs'), readFileSync(join(root, 'engine/about.hbs'), 'utf8'))
  write(join(dir, 'engine/deny.toml'), denyText)
  write(join(dir, 'engine/app/Cargo.toml'), '[package]\nname = "app"\nversion = "0.1.0"\nedition = "2021"\nlicense = "Apache-2.0"\n[dependencies]\nalpha = { path = "../alpha" }\n')
  write(join(dir, 'engine/app/src/lib.rs'), '')
  write(join(dir, 'engine/alpha/Cargo.toml'), `[package]\nname = "alpha"\nversion = "1.2.3"\nedition = "2021"\nlicense = "${licence}"\n`)
  write(join(dir, 'engine/alpha/src/lib.rs'), '')
  write(join(dir, 'engine/alpha/LICENSE'), MIT_TEXT)
  return join(dir, 'engine')
}

if (!haveAbout && !required) console.warn(`SKIPPED tests that run cargo-about:${skipReason}`)

describe.skipIf(!haveAbout && !required)(`writeNotices, with cargo-about${haveAbout || required ? '' : skipReason}`, () => {
  it('finds cargo-about where the run requires it', () => {
    if (required) expect(haveAbout, 'cargo-about must be installed here').toBe(true)
  })

  it('writes, for a known crate, its name, version, licence and the licence text with its copyright line', () => {
    const engine = workspace('MIT')
    const out = join(temp(), 'notices.txt')
    const result = writeNotices(engine, out, { cargo })
    expect(result).toMatchObject({ status: 'ok' })
    const text = readFileSync(out, 'utf8')
    expect(text).toContain('alpha 1.2.3')
    expect(text).toContain('MIT License')
    expect(text).toContain('Copyright (c) 2026 Alpha Authors')
    expect(text).toMatch(/^Used by:\n(?: {2}.*\n)*? {2}alpha 1\.2\.3$/m)
  })

  it('writes the same text twice', () => {
    const engine = workspace('MIT')
    const [a, b] = [join(temp(), 'a.txt'), join(temp(), 'b.txt')]
    writeNotices(engine, a, { cargo })
    writeNotices(engine, b, { cargo })
    expect(readFileSync(a, 'utf8')).toBe(readFileSync(b, 'utf8'))
  })

  it('fails, and writes nothing, for a crate under a licence off the list', () => {
    const engine = workspace('MPL-2.0')
    const out = join(temp(), 'notices.txt')
    const result = writeNotices(engine, out, { cargo })
    expect(result.status).toBe('failed')
    expect(result.lines.join('\n')).toMatch(/alpha/)
    expect(existsSync(out)).toBe(false)
  })
})

describe('writeNotices, without an engine or a tool', () => {
  it('has nothing to write before the engine has a Cargo.toml', () => {
    const dir = temp()
    mkdirSync(join(dir, 'engine'))
    expect(writeNotices(join(dir, 'engine'), join(dir, 'out.txt'), { cargo })).toMatchObject({ status: 'absent' })
  })

  it('says it was skipped when cargo-about is missing and not required, and fails when it is required', () => {
    const engine = workspace('MIT')
    const out = join(temp(), 'notices.txt')
    expect(writeNotices(engine, out, { cargo: 'grid-no-such-cargo-tool', require: false }).status).toBe('skipped')
    const required = writeNotices(engine, out, { cargo: 'grid-no-such-cargo-tool', require: true })
    expect(required.status).toBe('failed')
    expect(required.lines.join('\n')).toContain(CARGO_ABOUT_INSTALL)
  })
})
