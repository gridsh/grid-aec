// @ts-check
/**
 * The licence texts of the libraries the build bundles into `dist/` (CMD-144).
 *
 * esbuild copies three.js, React, zod and others into `grid.mjs`, `index.mjs` and their chunks.
 * Their licences, MIT for every one today, ask that each one's copyright notice and licence text
 * travel with every copy. esbuild keeps only the comments a library marks as legal, and most mark
 * none, so the build writes `dist/LICENSE` instead: Grid's own licence, then the licence file of
 * every package the build read a file of, as its `package.json` and licence file name them. A
 * package that ships no licence file has its text in `third-party/licenses/`, taken from its own
 * repository (`third-party/README.md` says where). `pack.mjs` ships that file as the `LICENSE` of the npm package and of the `.mcpb` bundle.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

/** A licence file's name: LICENSE, LICENCE, COPYING, each with or without an extension. */
const LICENCE_FILE = /^(?:licen[cs]e|copying)(?:[-._].*)?$/i

/**
 * The installed packages a build read files from, by the paths in its metafile.
 *
 * @param {Array<{ inputs: Record<string, unknown> }>} metafiles esbuild's metafiles
 * @param {string} cwd the folder esbuild ran in, which the metafile's paths are relative to
 * @returns {string[]} each package's folder, sorted, once each
 */
export function bundledPackageFolders(metafiles, cwd) {
  /** @type {Set<string>} */
  const folders = new Set()
  for (const metafile of metafiles) {
    for (const input of Object.keys(metafile.inputs)) {
      const path = input.replace(/\\/g, '/')
      const at = path.lastIndexOf('node_modules/')
      if (at < 0) continue
      const rest = path.slice(at + 'node_modules/'.length).split('/')
      const depth = rest[0]?.startsWith('@') ? 2 : 1
      if (rest.length <= depth) continue
      folders.add(join(cwd, path.slice(0, at + 'node_modules/'.length), ...rest.slice(0, depth)))
    }
  }
  return [...folders].sort()
}

/**
 * @typedef {{ name: string, version: string, license: string, files: Array<{ name: string, text: string }> }} BundledLicence
 */

/**
 * The file in `third-party/licenses/` that holds the licence of a package that ships none.
 *
 * @param {string} name a package's name, such as `@react-three/fiber`
 * @returns {string} its file name, such as `@react-three__fiber.txt`
 */
export function keptLicenceFile(name) {
  return `${name.replace('/', '__')}.txt`
}

/**
 * Reads each package's name, version, licence and licence files.
 *
 * @param {string[]} folders installed packages' folders
 * @param {string} kept the folder of licence texts kept for packages that ship none
 * @returns {BundledLicence[]} sorted by name, once per name and version
 * @throws {Error} when a package has no licence file, which a person then has to look into
 */
export function readBundledLicences(folders, kept) {
  /** @type {Map<string, BundledLicence>} */
  const byKey = new Map()
  /** @type {string[]} */
  const missing = []
  for (const folder of folders) {
    const manifest = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8'))
    const name = String(manifest.name)
    const version = String(manifest.version ?? '')
    const key = `${name}@${version}`
    if (byKey.has(key)) continue
    const license =
      typeof manifest.license === 'string' ? manifest.license : typeof manifest.license?.type === 'string' ? manifest.license.type : 'not stated'
    const files = existsSync(folder)
      ? readdirSync(folder)
          .filter((file) => LICENCE_FILE.test(file))
          .sort()
          .map((file) => ({ name: file, text: readFileSync(join(folder, file), 'utf8').replace(/\r\n/g, '\n').trimEnd() }))
      : []
    const keptFile = join(kept, keptLicenceFile(name))
    if (files.length === 0 && existsSync(keptFile)) {
      files.push({ name: `LICENSE (from its repository, as third-party/README.md says)`, text: readFileSync(keptFile, 'utf8').replace(/\r\n/g, '\n').trimEnd() })
    }
    if (files.length === 0) missing.push(key)
    byKey.set(key, { name, version, license, files })
  }
  if (missing.length > 0) {
    throw new Error(
      `These bundled packages ship no licence file, so their notice cannot travel with Grid: ${missing.join(', ')}. ` +
        `Find each one's licence text and copyright notice in its own repository, save it in ${kept} ` +
          'and say where it came from in third-party/README.md.',
    )
  }
  return [...byKey.values()].sort((a, b) => (a.name === b.name ? a.version.localeCompare(b.version) : a.name.localeCompare(b.name)))
}

/**
 * Grid's licence followed by the licences of what the build bundles.
 *
 * @param {string} gridLicence the text of Grid's own LICENSE
 * @param {BundledLicence[]} licences
 * @returns {string}
 */
export function licenceWithBundled(gridLicence, licences) {
  const rule = '-'.repeat(78)
  const lines = [
    gridLicence.replace(/\r\n/g, '\n').trimEnd(),
    '',
    '',
    rule,
    'Software bundled in this package',
    rule,
    '',
    'grid.mjs, index.mjs and the files in chunks/ include the following libraries, each under its',
    'own licence, whose text and copyright notice follow. NOTICE names the rest of the third-party',
    'software Grid ships.',
    '',
    ...licences.map((entry) => `- ${entry.name} ${entry.version} (${entry.license})`),
  ]
  for (const entry of licences) {
    for (const file of entry.files) {
      lines.push('', rule, `${entry.name} ${entry.version}: ${file.name}`, rule, '', file.text)
    }
  }
  return `${lines.join('\n')}\n`
}
