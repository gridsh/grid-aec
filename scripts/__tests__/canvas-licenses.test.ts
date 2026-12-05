import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { CANVAS_LICENSES, namedParts, untar } from '../canvas-licenses.mjs'
import { checkCanvasNotices } from '../check-licenses.mjs'

/** One tar entry: a 512-byte ustar header, then the body padded to 512 bytes. */
function tarEntry(name: string, body: string, type = '0'): Buffer {
  const header = Buffer.alloc(512)
  header.write(name, 0, 100, 'utf8')
  header.write(`${Buffer.byteLength(body).toString(8).padStart(11, '0')}\0`, 124, 12, 'utf8')
  header.write(type, 156, 1, 'utf8')
  const data = Buffer.alloc(Math.ceil(Buffer.byteLength(body) / 512) * 512)
  data.write(body, 0, 'utf8')
  return Buffer.concat([header, data])
}

describe('untar (CMD-144)', () => {
  it('reads the files of a tar archive, with a GNU long name', () => {
    const long = `crate-1.0.0/${'deep/'.repeat(25)}LICENSE`
    const tar = Buffer.concat([
      tarEntry('crate-1.0.0/LICENSE-MIT', 'MIT text'),
      tarEntry('././@LongLink', long, 'L'),
      tarEntry('ignored-short-name', 'Apache text'),
      Buffer.alloc(1024),
    ])
    const files = untar(tar)
    expect(files.get('crate-1.0.0/LICENSE-MIT')?.toString()).toBe('MIT text')
    expect(files.get(long)?.toString()).toBe('Apache text')
    expect(files.size).toBe(2)
  })
})

describe('namedParts (CMD-144)', () => {
  it('reads each Part: line, whatever its line ending', () => {
    expect([...namedParts('x\nPart: pkg:cargo/a@1\r\nName: a\nPart: skia-vendored:zlib@abc\n')]).toEqual(['pkg:cargo/a@1', 'skia-vendored:zlib@abc'])
  })
})

describe('checkCanvasNotices (CMD-144)', () => {
  let root: string | undefined

  afterEach(() => {
    if (root) rmSync(root, { recursive: true, force: true })
    root = undefined
  })

  function installed(version: string, refs: string[]) {
    root = mkdtempSync(join(tmpdir(), 'grid-canvas-notices-'))
    const scope = join(root, 'node_modules', '@napi-rs')
    mkdirSync(join(scope, 'canvas'), { recursive: true })
    writeFileSync(join(scope, 'canvas', 'package.json'), JSON.stringify({ name: '@napi-rs/canvas', version }))
    mkdirSync(join(scope, 'canvas-linux-x64-gnu'))
    const components = [{ type: 'file', 'bom-ref': 'skia.linux-x64-gnu.node' }, ...refs.map((ref) => ({ type: 'library', 'bom-ref': ref }))]
    writeFileSync(join(scope, 'canvas-linux-x64-gnu', 'sbom.cdx.json'), JSON.stringify({ components }))
    return root
  }

  const file = (version: string, refs: string[]) =>
    [`Licences of the parts inside @napi-rs/canvas ${version}`, '', ...refs.map((ref) => `Part: ${ref}`)].join('\n')

  it('passes when the file is for the version installed and names every part but the binary itself', () => {
    const at = installed('1.1.0', ['pkg:cargo/a@1', 'skia-vendored:zlib@abc'])
    expect(checkCanvasNotices(at, file('1.1.0', ['pkg:cargo/a@1', 'skia-vendored:zlib@abc']))).toEqual({ lists: 1, version: '1.1.0', stale: false, missing: [] })
  })

  it('names the parts the file leaves out, and a file for another version', () => {
    const at = installed('1.2.0', ['pkg:cargo/a@1', 'pkg:cargo/b@2'])
    expect(checkCanvasNotices(at, file('1.1.0', ['pkg:cargo/a@1']))).toEqual({ lists: 1, version: '1.2.0', stale: true, missing: ['pkg:cargo/b@2'] })
  })

  it('checks nothing when no canvas is installed', () => {
    root = mkdtempSync(join(tmpdir(), 'grid-canvas-notices-'))
    expect(checkCanvasNotices(root, '')).toEqual({ lists: 0, version: undefined, stale: false, missing: [] })
  })

  it('the file kept in the repository names every part of the canvas installed here', () => {
    const result = checkCanvasNotices(resolve(__dirname, '../..'), readFileSync(CANVAS_LICENSES, 'utf8'))
    expect(result).toMatchObject({ stale: false, missing: [] })
  })
})

describe('the canvas licences file (CMD-144)', () => {
  const text = readFileSync(CANVAS_LICENSES, 'utf8')

  it('carries Skia, the credits FreeType and the IJG ask for, and the MPL-2.0 parts', () => {
    expect(text).toMatch(/^Part: skia@[0-9a-f]{40}$/m)
    expect(text).toContain('Portions of this software are copyright')
    expect(text).toContain('Independent JPEG Group')
    for (const part of ['cssparser@', 'cssparser-macros@', 'dtoa-short@', 'selectors@']) expect(text).toContain(`Part: pkg:cargo/${part}`)
  })

  it('gives every part at least one licence text', () => {
    const blocks = text.split(/^-{78}\nPart: /m).slice(1)
    expect(blocks.length).toBeGreaterThan(100)
    for (const block of blocks) expect([block.split('\n')[0], /\n[^\n]+:\n\n[^\n]*\S/.test(block)]).toEqual([block.split('\n')[0], true])
  })
})
