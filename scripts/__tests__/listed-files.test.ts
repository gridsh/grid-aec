import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { LISTED_FILES, withListedVersion } from '../release/prepare.mjs'

/**
 * CMD-8: the release raises the version in the files at the repository's top that carry it: the
 * marketplaces, the plugin's manifests and server.json. The list is every one of them that does.
 */

const root = resolve(__dirname, '../..')
const version = (JSON.parse(readFileSync(join(root, 'packages/cli/package.json'), 'utf8')) as { version: string }).version
const walk = (folder: string): string[] => readdirSync(join(root, folder), { withFileTypes: true })
  .flatMap((entry) => entry.isDirectory() ? walk(`${folder}/${entry.name}`) : [`${folder}/${entry.name}`])
const committed = [...walk('.agents'), ...walk('.claude-plugin'), ...walk('.cursor-plugin'), ...walk('plugins'), 'server.json']

describe('the files the release raises the version in', () => {
  it('are every file at the top that carries the package\'s version', () => {
    const carrying = committed.filter((path) => readFileSync(join(root, path), 'utf8').includes(`"version": "${version}"`))
    expect([...LISTED_FILES].sort()).toEqual(carrying.sort())
  })

  it('get the next version in every place, and keep every other byte', () => {
    for (const path of LISTED_FILES) {
      const text = readFileSync(join(root, path), 'utf8')
      const raised = withListedVersion(text, version, '9.8.7')
      expect(raised, path).not.toContain(`"version": "${version}"`)
      expect(raised.replaceAll('"version": "9.8.7"', `"version": "${version}"`), path).toBe(text)
    }
    const server = JSON.parse(withListedVersion(readFileSync(join(root, 'server.json'), 'utf8'), version, '9.8.7')) as { version: string; packages: Array<{ version: string }> }
    expect([server.version, ...server.packages.map((entry) => entry.version)]).toEqual(['9.8.7', '9.8.7'])
  })
})
