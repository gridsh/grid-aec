// @ts-check
/**
 * Writes, at the repository's top, the files that let agents add Grid by the repository's name
 * (CMD-8): the marketplaces for Claude Code (`.claude-plugin/`), Codex (`.agents/plugins/`) and
 * Cursor (`.cursor-plugin/`), the plugin they list (`plugins/grid/`), and the MCP Registry's
 * `server.json`. They are made by `repositoryFiles` in `src/distribution/listing.ts`, at the
 * package's version; a test fails when the committed files no longer match it.
 *
 * Usage: node listing.mjs   (npm run listing --workspace grid-aec)
 */
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { build } from 'esbuild'

const cli = dirname(fileURLToPath(import.meta.url))
const repo = resolve(cli, '../..')
const { version } = JSON.parse(readFileSync(join(cli, 'package.json'), 'utf8'))
const work = mkdtempSync(join(tmpdir(), 'grid-listing-'))

try {
  // The listing is TypeScript; bundle it once to run it here.
  const listingFile = join(work, 'listing.mjs')
  await build({
    stdin: { contents: "export { repositoryFiles } from './src/distribution/listing'\n", resolveDir: cli, loader: 'ts' },
    outfile: listingFile,
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node22',
    external: ['@napi-rs/canvas'],
    loader: { '.md': 'text' },
    logLevel: 'warning',
  })
  /** @type {typeof import('./src/distribution/listing')} */
  const listing = await import(pathToFileURL(listingFile).href)
  const files = listing.repositoryFiles(version)

  // The plugin folder holds what the listing makes and nothing else: a skill it no longer
  // carries goes.
  rmSync(join(repo, 'plugins', 'grid'), { recursive: true, force: true })
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(repo, path)), { recursive: true })
    writeFileSync(join(repo, path), text)
  }
  const skills = readdirSync(join(repo, 'plugins', 'grid', 'skills'))
  process.stdout.write(`Wrote ${Object.keys(files).length} files for grid-aec ${version}: the marketplaces, the plugin with ${skills.length} skills, and server.json.\n`)
} finally {
  rmSync(work, { recursive: true, force: true })
}
