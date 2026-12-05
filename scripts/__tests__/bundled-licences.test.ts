import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { bundledPackageFolders, keptLicenceFile, licenceWithBundled, readBundledLicences } from '../../packages/cli/licenses.mjs'

const cli = resolve(__dirname, '../../packages/cli')

describe('the licences of what the build bundles (CMD-144)', () => {
  let root: string | undefined

  afterEach(() => {
    if (root) rmSync(root, { recursive: true, force: true })
    root = undefined
  })

  function pkg(name: string, version: string, files: Record<string, string>) {
    const folder = join(root as string, 'node_modules', ...name.split('/'))
    mkdirSync(folder, { recursive: true })
    writeFileSync(join(folder, 'package.json'), JSON.stringify({ name, version, license: 'MIT' }))
    for (const [file, text] of Object.entries(files)) writeFileSync(join(folder, file), text)
    return folder
  }

  it('finds each package once from the metafile paths, scoped, nested and with \\ between names', () => {
    const inputs = {
      '../../node_modules/three/build/three.module.js': {},
      '../../node_modules/three/src/math/Vector3.js': {},
      '..\\..\\node_modules\\@react-three\\fiber\\dist\\index.js': {},
      '../../node_modules/@react-three/fiber/node_modules/zustand/index.js': {},
      'src/command/bin.ts': {},
    }
    expect(bundledPackageFolders([{ inputs }], '/repo/packages/cli').map((folder: string) => folder.replace(/\\/g, '/'))).toEqual([
      '/repo/node_modules/@react-three/fiber',
      '/repo/node_modules/@react-three/fiber/node_modules/zustand',
      '/repo/node_modules/three',
    ])
  })

  it('reads each licence file, a kept one for a package that ships none, and fails on a package with neither', () => {
    root = mkdtempSync(join(tmpdir(), 'grid-bundled-'))
    const kept = join(root, 'kept')
    mkdirSync(kept)
    writeFileSync(join(kept, keptLicenceFile('@scope/bare')), 'MIT, Copyright (c) Bare\r\n')
    const folders = [pkg('three', '1.0.0', { LICENSE: 'MIT, Copyright (c) Three\n', 'README.md': 'not a licence' }), pkg('@scope/bare', '2.0.0', {})]
    expect(readBundledLicences(folders, kept)).toEqual([
      { name: '@scope/bare', version: '2.0.0', license: 'MIT', files: [{ name: expect.stringContaining('LICENSE (from its repository'), text: 'MIT, Copyright (c) Bare' }] },
      { name: 'three', version: '1.0.0', license: 'MIT', files: [{ name: 'LICENSE', text: 'MIT, Copyright (c) Three' }] },
    ])
    expect(() => readBundledLicences([...folders, pkg('nameless', '3.0.0', {})], kept)).toThrow(/nameless@3\.0\.0/)
  })

  it('writes Grid\'s licence first, then each library\'s', () => {
    const text = licenceWithBundled('Apache License\r\n', [{ name: 'three', version: '1.0.0', license: 'MIT', files: [{ name: 'LICENSE', text: 'MIT text' }] }])
    expect(text.startsWith('Apache License\n')).toBe(true)
    expect(text).toContain('- three 1.0.0 (MIT)')
    expect(text).toMatch(/three 1\.0\.0: LICENSE\n-+\n\nMIT text\n$/)
  })

  it('the built dist/LICENSE carries Grid\'s licence and those of three.js, React and zod', () => {
    const built = join(cli, 'dist', 'LICENSE')
    expect(existsSync(built)).toBe(true)
    const text = readFileSync(built, 'utf8')
    expect(text.startsWith(readFileSync(resolve(cli, '../../LICENSE'), 'utf8').trimEnd())).toBe(true)
    for (const name of ['three', 'react', 'zod', 'polygon-clipping', 'splaytree', '@react-three/fiber']) expect(text).toMatch(new RegExp(`^- ${name} `, 'm'))
    expect(text).toContain('Copyright (c) Facebook, Inc. and its affiliates.')
  })
})
