// @ts-check
/**
 * Writes `packages/cli/third-party/canvas-licenses.txt`: the licence texts and copyright notices
 * of every part inside the ready-built binary of `@napi-rs/canvas` (CMD-144).
 *
 * The bundle for Claude's desktop app (`.mcpb`) carries that binary, which holds Skia, FreeType,
 * HarfBuzz, ICU, libpng, libjpeg-turbo and others, and about 130 Rust libraries. Their licences ask
 * that their notices travel with the binary, and its package ships only their names, in
 * `sbom.cdx.json`. So Grid keeps their texts, and `pack.mjs` puts them in the bundle beside
 * `NOTICE`. `npm run check:licenses` fails when an installed canvas holds a part this file does
 * not name; then run this again and commit what it writes.
 *
 * It reads the parts lists of every platform's binary of the installed version, so one file
 * covers a bundle packed on any computer, and fetches each part's licence files from where the
 * parts list says the part comes from: crates.io for a Rust library, the source repository at the
 * named commit for the rest.
 *
 * Usage: node scripts/canvas-licenses.mjs   (needs the network)
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gunzipSync } from 'node:zlib'

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..')
export const CANVAS_LICENSES = join(repo, 'packages', 'cli', 'third-party', 'canvas-licenses.txt')

/** A licence or notice file's name. */
const LICENCE_FILE = /^(?:licen[cs]e|copying|copyright|notice|patents|unlicense)(?:[-._].*)?$/i

/** The licence files looked for at the top of a repository on GitHub, whose files are not listed. */
const GITHUB_FILES = ['LICENSE', 'LICENSE.md', 'LICENSE.txt', 'LICENSE-APACHE', 'LICENSE-MIT', 'LICENSE-BSD3', 'COPYING', 'NOTICE', 'PATENTS', 'UNLICENSE']

/** Files below a repository's top that hold what its licence asks for: FreeType's licence text. */
const REPOSITORY_EXTRA_FILES = ['docs/FTL.TXT']

/**
 * @param {string} url
 * @returns {Promise<Buffer>}
 */
async function fetchBytes(url) {
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(url, { headers: { 'user-agent': 'grid-canvas-licenses' } })
    if (response.ok) return Buffer.from(await response.arrayBuffer())
    if (response.status === 404) throw Object.assign(new Error(`404 ${url}`), { notFound: true })
    if (attempt >= 6) throw new Error(`${response.status} ${url}`)
    // googlesource.com answers 429 to many requests in a row.
    await new Promise((done) => setTimeout(done, (response.status === 429 ? 10_000 : 1000) * attempt))
  }
}

/**
 * @param {string} url
 * @returns {Promise<Buffer | undefined>} the bytes, or nothing when there is no such file
 */
async function fetchIfThere(url) {
  try {
    return await fetchBytes(url)
  } catch (error) {
    if (/** @type {{ notFound?: boolean }} */ (error).notFound) return undefined
    throw error
  }
}

/**
 * The files of a tar archive, by path. Reads ustar, and the long names of GNU and pax headers.
 *
 * @param {Buffer} tar
 * @returns {Map<string, Buffer>}
 */
export function untar(tar) {
  /** @type {Map<string, Buffer>} */
  const files = new Map()
  let offset = 0
  /** @type {string | undefined} */
  let longName
  while (offset + 512 <= tar.length) {
    const header = tar.subarray(offset, offset + 512)
    if (header.every((byte) => byte === 0)) break
    const field = (/** @type {number} */ from, /** @type {number} */ length) =>
      header.subarray(from, from + length).toString('utf8').replace(/\0.*$/s, '')
    const size = parseInt(field(124, 12).trim() || '0', 8)
    const type = field(156, 1)
    const prefix = field(345, 155)
    const body = tar.subarray(offset + 512, offset + 512 + size)
    let name = longName ?? (prefix ? `${prefix}/${field(0, 100)}` : field(0, 100))
    longName = undefined
    if (type === 'L') longName = body.toString('utf8').replace(/\0.*$/s, '')
    else if (type === 'x') {
      const path = /\d+ path=([^\n]*)\n/.exec(body.toString('utf8'))
      if (path) longName = path[1]
    } else if (type === '0' || type === '') files.set(name, body)
    offset += 512 + Math.ceil(size / 512) * 512
  }
  return files
}

/**
 * @typedef {{ ref: string, name: string, version: string, license: string, source: string,
 *   files: Array<{ name: string, text: string }> }} Part
 */

/**
 * @param {unknown} licenses a CycloneDX component's `licenses` list
 * @returns {string}
 */
function licenceOf(licenses) {
  if (!Array.isArray(licenses)) return 'not stated in the parts list'
  const names = licenses
    .map((entry) => entry?.expression ?? entry?.license?.id ?? entry?.license?.name)
    .filter((name) => typeof name === 'string')
  return names.length > 0 ? names.join(' AND ') : 'not stated in the parts list'
}

/**
 * A crate's licence files, from its archive on crates.io: those at its top, and those at the top
 * of a library it carries the source of (`vendor/aom`, `libavif/`), never those of its tests.
 *
 * @param {string} name
 * @param {string} version
 * @param {string} license its licence, as the parts list gives it
 * @returns {Promise<Array<{ name: string, text: string }>>}
 */
async function crateFiles(name, version, license) {
  const files = untar(gunzipSync(await fetchBytes(`https://static.crates.io/crates/${name}/${name}-${version}.crate`)))
  /** @type {Array<{ name: string, text: string }>} */
  const found = []
  for (const [path, data] of files) {
    const inside = path.split('/').slice(1)
    const file = inside.at(-1) ?? ''
    if (!LICENCE_FILE.test(file) || /\.(?:rs|c|h|cc|cpp|py|sh|json|toml|html)$/i.test(file)) continue
    if (inside.length > 3) continue
    if (inside.some((part) => /^(?:tests?|testdata|examples|benches|fuzz|docs?)$/i.test(part))) continue
    found.push({ name: inside.join('/'), text: data.toString('utf8') })
  }
  if (found.length > 0) return found.sort((a, b) => a.name.localeCompare(b.name))
  // A crate that ships no licence file: its repository's, as its Cargo.toml names the repository.
  const cargo = [...files].find(([path]) => path.split('/').length === 2 && path.endsWith('/Cargo.toml'))?.[1]?.toString('utf8') ?? ''
  const github = /^repository\s*=\s*"https:\/\/github\.com\/([^/"]+)\/([^/".]+)/m.exec(cargo)
  const where = github ? `github.com/${github[1]}/${github[2]}` : undefined
  const fromRepository = where ? await repositoryFiles(`https://${where}`, 'HEAD') : []
  if (fromRepository.length === 0 && /^[A-Za-z0-9.+-]+$/.test(license)) {
    // Neither ships one (servo's selectors: each source file names the MPL-2.0 in its header).
    const text = await fetchBytes(`https://raw.githubusercontent.com/spdx/license-list-data/main/text/${license}.txt`)
    return [{ name: `${license} (neither the crate nor its repository ships a licence file: this is the licence's text as SPDX publishes it)`, text: text.toString('utf8') }]
  }
  return fromRepository.map((file) => ({
    name: `${file.name} (the crate ships none: this is the one at the top of ${where})`,
    text: file.text,
  }))
}

/**
 * A source repository's licence files at one commit.
 *
 * @param {string} repository its address, on googlesource.com or github.com
 * @param {string} commit
 * @returns {Promise<Array<{ name: string, text: string }>>}
 */
async function repositoryFiles(repository, commit) {
  const github = /^https:\/\/github\.com\/([^/]+\/[^/.]+)(?:\.git)?$/.exec(repository)
  const base = repository.replace(/\/$/, '')
  /** @param {string} file */
  const fileUrl = (file) => (github ? `https://raw.githubusercontent.com/${github[1]}/${commit}/${file}` : `${base}/+/${commit}/${file}?format=TEXT`)
  /** @param {Buffer} bytes */
  const decode = (bytes) => (github ? bytes : Buffer.from(bytes.toString('ascii'), 'base64')).toString('utf8')
  // The names at the repository's top, to fetch only its licence files.
  /** @type {string[]} */
  const top = github
    ? GITHUB_FILES
    : JSON.parse((await fetchBytes(`${base}/+/${commit}/?format=JSON`)).toString('utf8').replace(/^\)\]\}'\n/, ''))
        .entries.filter((/** @type {{ type: string }} */ entry) => entry.type === 'blob')
        .map((/** @type {{ name: string }} */ entry) => entry.name)
  /** @type {Array<{ name: string, text: string }>} */
  const found = []
  for (const file of [...top.filter((name) => LICENCE_FILE.test(name) || name === 'README.ijg').sort(), ...REPOSITORY_EXTRA_FILES]) {
    const bytes = top.includes(file) && !github ? await fetchBytes(fileUrl(file)) : await fetchIfThere(fileUrl(file))
    if (bytes !== undefined) found.push({ name: file, text: decode(bytes) })
  }
  return found
}

/**
 * @param {Array<() => Promise<void>>} jobs
 * @param {number} at_once
 */
async function inTurns(jobs, at_once) {
  let next = 0
  await Promise.all(
    Array.from({ length: at_once }, async () => {
      while (next < jobs.length) await jobs[next++]()
    }),
  )
}

/**
 * The parts a canvas licences file names, by the `Part:` line of each.
 *
 * @param {string} text the file's contents
 * @returns {Set<string>} each part's reference in the parts list (`bom-ref`)
 */
export function namedParts(text) {
  return new Set([...text.matchAll(/^Part: (.+)$/gm)].map((match) => match[1].trim()))
}

/**
 * The Skia commit the canvas's repository holds at a tag, as its submodule records it.
 *
 * @param {string} tag
 * @returns {string}
 */
function skiaCommitAt(tag) {
  const work = mkdtempSync(join(tmpdir(), 'grid-canvas-'))
  try {
    const git = (/** @type {string[]} */ ...args) => execFileSync('git', args, { cwd: work, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
    git('init', '--quiet')
    git('fetch', '--quiet', '--depth', '1', '--filter=blob:none', 'https://github.com/Brooooooklyn/canvas', `refs/tags/${tag}`)
    const line = git('ls-tree', 'FETCH_HEAD', 'skia')
    const commit = /^160000 commit ([0-9a-f]{40})\tskia$/m.exec(line)?.[1]
    if (!commit) throw new Error(`No skia submodule in Brooooooklyn/canvas at ${tag}: ${line}`)
    return commit
  } finally {
    rmSync(work, { recursive: true, force: true })
  }
}

async function main() {
  const canvasManifest = JSON.parse(readFileSync(join(repo, 'node_modules', '@napi-rs', 'canvas', 'package.json'), 'utf8'))
  const version = String(canvasManifest.version)
  const platforms = Object.keys(canvasManifest.optionalDependencies ?? {}).sort()
  process.stdout.write(`@napi-rs/canvas ${version}: reading the parts lists of ${platforms.length} binaries.\n`)

  /** @type {Map<string, Record<string, any>>} */
  const components = new Map()
  for (const platform of platforms) {
    const sbom = JSON.parse((await fetchBytes(`https://cdn.jsdelivr.net/npm/${platform}@${version}/sbom.cdx.json`)).toString('utf8'))
    for (const component of sbom.components ?? []) {
      if (component.type === 'file') continue
      if (!components.has(component['bom-ref'])) components.set(component['bom-ref'], component)
    }
  }

  // Skia itself is the binary's main part, and the parts list names it only by the file. Its commit
  // is the one the canvas's repository holds at the version's tag.
  const skiaCommit = skiaCommitAt(`v${version}`)

  /** @type {Part[]} */
  const parts = [
    {
      ref: `skia@${skiaCommit}`,
      name: 'Skia',
      version: skiaCommit,
      license: 'BSD-3-Clause',
      source: `https://github.com/google/skia/tree/${skiaCommit}`,
      files: await repositoryFiles('https://github.com/google/skia', skiaCommit),
    },
  ]
  /** @type {Array<() => Promise<void>>} */
  const jobs = []
  for (const component of [...components.values()].sort((a, b) => String(a.name).localeCompare(String(b.name)))) {
    const purl = String(component.purl ?? '')
    const part = /** @type {Part} */ ({
      ref: String(component['bom-ref']),
      name: String(component.name),
      version: String(component.version ?? ''),
      license: licenceOf(component.licenses),
      source: '',
      files: [],
    })
    parts.push(part)
    const fromRegistry = (component.properties ?? []).some(
      (/** @type {{ name: string, value: string }} */ p) => p.name === 'cdx:rust:source' && p.value.includes('crates.io-index'),
    )
    if (purl.startsWith('pkg:cargo/') && fromRegistry) {
      part.source = `https://crates.io/crates/${part.name}/${part.version}`
      jobs.push(async () => {
        part.files = await crateFiles(part.name, part.version, part.license)
      })
    } else if (purl.startsWith('pkg:cargo/') && part.name === 'canvas') {
      part.name = '@napi-rs/canvas (its own Rust code)'
      part.license = 'MIT'
      part.source = `https://github.com/Brooooooklyn/canvas/tree/v${version}`
      jobs.push(async () => {
        part.files = await repositoryFiles('https://github.com/Brooooooklyn/canvas', `v${version}`)
      })
    } else if (purl.startsWith('pkg:cargo/') && part.name === 'skia-fontations') {
      part.license = 'BSD-3-Clause (part of Skia)'
      part.source = `https://github.com/google/skia/tree/${skiaCommit}/src/ports/fontations`
      part.files = [{ name: 'LICENSE', text: 'Part of Skia: its licence is Skia\'s, above.' }]
    } else if (purl.startsWith('pkg:generic/')) {
      const repository = decodeURIComponent(new URL(purl.replace(/^pkg:generic\//, 'https://x/')).searchParams.get('repository_url') ?? '')
      part.source = `${repository} at ${part.version}`
      jobs.push(async () => {
        part.files = await repositoryFiles(repository, part.version)
      })
    } else {
      throw new Error(`No way to find the licence of ${part.ref} (${purl}).`)
    }
  }
  await inTurns(jobs, 4)

  const missing = parts.filter((part) => part.files.length === 0)
  if (missing.length > 0) {
    throw new Error(`No licence file found for: ${missing.map((part) => part.ref).join(', ')}. Find it by hand.`)
  }

  const rule = '-'.repeat(78)
  const lines = [
    `Licences of the parts inside @napi-rs/canvas ${version}`,
    '',
    'The bundle for Claude\'s desktop app carries the ready-built binary of @napi-rs/canvas, which',
    'Grid uses to draw its PNG pictures and PDF sheets. The binary holds the parts below, each under',
    'its own licence, whose texts and copyright notices follow. They come from the parts list',
    '(sbom.cdx.json) of every platform\'s binary of this version, and the files are as each part\'s',
    'source publishes them: crates.io for a Rust library, its repository at the named commit for the',
    'rest. Parts listed that only build the binary (such as cc, cmake and clap) are included too.',
    '',
    'Written by scripts/canvas-licenses.mjs in Grid\'s repository; do not edit by hand.',
    '',
    ...parts.map((part) => `- ${part.name} ${part.version}: ${part.license}`),
  ]
  /** @type {Map<string, string>} */
  const seen = new Map()
  for (const part of parts) {
    lines.push('', rule, `Part: ${part.ref}`, `Name: ${part.name} ${part.version}`, `Licence: ${part.license}`, `Source: ${part.source}`, rule)
    for (const file of part.files) {
      const text = file.text.replace(/\r\n/g, '\n').trimEnd()
      const earlier = seen.get(text)
      lines.push('', `${file.name}:`, '')
      if (earlier !== undefined) lines.push(`(The same text as ${earlier}, above.)`)
      else {
        seen.set(text, `${file.name} of ${part.name} ${part.version}`)
        lines.push(text)
      }
    }
  }
  mkdirSync(dirname(CANVAS_LICENSES), { recursive: true })
  writeFileSync(CANVAS_LICENSES, `${lines.join('\n')}\n`)
  process.stdout.write(`Wrote the licences of ${parts.length} parts to ${CANVAS_LICENSES.slice(repo.length + 1).split('\\').join('/')}.\n`)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main()
}
