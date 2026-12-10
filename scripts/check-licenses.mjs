// @ts-check
/**
 * Fails when any package in `package-lock.json` is under a GPL, LGPL, AGPL, MPL or EPL licence.
 *
 * Usage: node scripts/check-licenses.mjs [path/to/package-lock.json]
 *
 * How SPDX expressions are read:
 * - `A OR B`: the licensee may pick either, so the package passes when at least one side passes.
 *   `(MIT OR GPL-2.0)` passes; `(GPL-2.0 OR MPL-2.0)` fails.
 * - `A AND B`: both apply, so the package passes only when both sides pass.
 *   `(MIT AND GPL-2.0)` fails.
 * - `A WITH exception`: the exception does not change the family, so `GPL-2.0 WITH
 *   Classpath-exception-2.0` fails.
 * - A trailing `+`, `-only` and `-or-later` do not matter: `LGPL-2.1+` fails.
 * - A licence string that is not a valid expression fails when any word in it names one of the
 *   families, and passes otherwise.
 * - A package with no licence field is not checked here.
 *
 * It then reads the parts list (`sbom.cdx.json`, CycloneDX) that a ready-built package ships
 * beside its binary, for every package of the lock file that is installed, and checks each part
 * the same way. A part under a blocked licence fails unless it is in `ACCEPTED_BUNDLED`.
 *
 * ENG-0: the engine's Rust crates, when `engine/Cargo.toml` exists. `cargo deny` checks every crate
 * against the list in `engine/deny.toml`, build-only and test-only crates included, and this
 * script prints each crate that fails with its licence and the crates that bring it in. A scan of
 * the source for licence headers outside that list runs with it. Where `cargo-deny` is not
 * installed the crate check is reported as skipped, so Node alone builds Grid; the engine's
 * workflow sets GRID_REQUIRE_ENGINE_LICENCES=1, and then a missing tool is a failure.
 *
 * CMD-144: the bundle for Claude's desktop app carries the canvas's binary, so the licences of the
 * parts inside it travel with it, from `packages/cli/third-party/canvas-licenses.txt`. It fails
 * when an installed canvas binary holds a part that file does not name, or the file is for
 * another version: then run `node scripts/canvas-licenses.mjs` and commit what it writes.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { delimiter, dirname, join, relative, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { CANVAS_LICENSES, namedParts } from './canvas-licenses.mjs'

/** The licence families Grid does not accept in its dependencies. */
export const BLOCKED_FAMILIES = ['GPL', 'LGPL', 'AGPL', 'MPL', 'EPL']

// The family name, then the end, a version or a separator: `GPL`, `GPL-3.0`, `GPLv3`, `LGPL-2.1+`.
const BLOCKED_ID = /^(?:(?:A|L)?GPL|MPL|EPL)(?:$|[-+.v\d])/i

/**
 * @param {string} id one SPDX licence id, such as `MIT` or `GPL-2.0-or-later`
 * @returns {boolean} whether the id belongs to a blocked family
 */
export function isBlockedId(id) {
  return BLOCKED_ID.test(id)
}

/**
 * @typedef {{ kind: 'id', id: string }
 *   | { kind: 'and' | 'or', left: Expr, right: Expr }} Expr
 */

/**
 * @param {string} text
 * @returns {string[]}
 */
function tokenize(text) {
  return text.replace(/[()]/g, ' $& ').trim().split(/\s+/).filter(Boolean)
}

/**
 * Parses an SPDX licence expression. AND binds tighter than OR.
 *
 * @param {string} text
 * @returns {Expr}
 * @throws {Error} when the text is not a valid expression
 */
export function parseExpression(text) {
  const tokens = tokenize(text)
  let pos = 0
  const peek = () => tokens[pos]
  const isOp = (/** @type {string | undefined} */ t, /** @type {string} */ op) =>
    t !== undefined && t.toUpperCase() === op

  /** @returns {Expr} */
  const parseOr = () => {
    let left = parseAnd()
    while (isOp(peek(), 'OR')) {
      pos++
      left = { kind: 'or', left, right: parseAnd() }
    }
    return left
  }

  /** @returns {Expr} */
  const parseAnd = () => {
    let left = parseAtom()
    while (isOp(peek(), 'AND')) {
      pos++
      left = { kind: 'and', left, right: parseAtom() }
    }
    return left
  }

  /** @returns {Expr} */
  const parseAtom = () => {
    const token = tokens[pos++]
    if (token === undefined) throw new Error(`Unexpected end of licence expression: ${text}`)
    if (token === '(') {
      const inner = parseOr()
      if (tokens[pos++] !== ')') throw new Error(`Missing ")" in licence expression: ${text}`)
      return inner
    }
    if (token === ')' || isOp(token, 'AND') || isOp(token, 'OR') || isOp(token, 'WITH')) {
      throw new Error(`Unexpected "${token}" in licence expression: ${text}`)
    }
    if (isOp(peek(), 'WITH')) {
      pos++
      const exception = tokens[pos++]
      if (exception === undefined || exception === '(' || exception === ')') {
        throw new Error(`Missing exception after WITH in licence expression: ${text}`)
      }
    }
    return { kind: 'id', id: token }
  }

  const expr = parseOr()
  if (pos !== tokens.length) throw new Error(`Unexpected "${tokens[pos]}" in licence expression: ${text}`)
  return expr
}

/**
 * @param {Expr} expr
 * @returns {{ allowed: boolean, blocked: string[] }} whether the expression can be used, and
 *   the blocked ids that stop it when it cannot
 */
function evaluate(expr) {
  if (expr.kind === 'id') {
    return isBlockedId(expr.id) ? { allowed: false, blocked: [expr.id] } : { allowed: true, blocked: [] }
  }
  const left = evaluate(expr.left)
  const right = evaluate(expr.right)
  const allowed = expr.kind === 'or' ? left.allowed || right.allowed : left.allowed && right.allowed
  return { allowed, blocked: allowed ? [] : [...left.blocked, ...right.blocked] }
}

/**
 * @param {string} license a licence field from the lock file
 * @returns {{ allowed: boolean, blocked: string[] }}
 */
export function checkLicense(license) {
  try {
    return evaluate(parseExpression(license))
  } catch {
    const blocked = tokenize(license).filter(isBlockedId)
    return { allowed: blocked.length === 0, blocked }
  }
}

/**
 * @typedef {{ path: string, name: string, version: string, license: string, blocked: string[] }} Finding
 */

/**
 * @param {unknown} lock the parsed contents of a `package-lock.json` (lockfileVersion 2 or 3)
 * @returns {{ checked: number, findings: Finding[] }}
 */
export function checkLock(lock) {
  const packages =
    lock && typeof lock === 'object' && 'packages' in lock && lock.packages && typeof lock.packages === 'object'
      ? /** @type {Record<string, Record<string, unknown>>} */ (lock.packages)
      : undefined
  if (!packages) throw new Error('The lock file has no "packages" section. Use lockfileVersion 2 or 3.')

  /** @type {Finding[]} */
  const findings = []
  let checked = 0
  for (const [path, entry] of Object.entries(packages)) {
    const raw = entry?.license
    const license =
      typeof raw === 'string'
        ? raw
        : raw && typeof raw === 'object' && 'type' in raw && typeof raw.type === 'string'
          ? raw.type
          : undefined
    if (license === undefined) continue
    checked++
    const result = checkLicense(license)
    if (result.allowed) continue
    const name =
      typeof entry.name === 'string' ? entry.name : path === '' ? '(root)' : path.replace(/^.*node_modules\//, '')
    const version = typeof entry.version === 'string' ? entry.version : ''
    findings.push({ path, name, version, license, blocked: result.blocked })
  }
  return { checked, findings }
}

/**
 * The parts inside a ready-built package's binary that are under a blocked licence and that Grid
 * accepts all the same. Each is under MPL-2.0, whose terms hold file by file: it is shipped
 * unchanged, inside a package under a permissive licence, and `NOTICE` names it with where its
 * source is, which is what MPL-2.0 asks for when its files are passed on unchanged. A test checks
 * that `NOTICE` names each one. The owner accepted these on 2026-11-22, to be looked at again
 * before Grid is published (RELEASING.md, "When publishing is approved"). A new part under a
 * blocked licence, or one of these under another licence, still fails.
 *
 * @type {ReadonlyArray<{ name: string, license: string, in: string }>}
 */
export const ACCEPTED_BUNDLED = [
  { name: 'cssparser', license: 'MPL-2.0', in: '@napi-rs/canvas' },
  { name: 'cssparser-macros', license: 'MPL-2.0', in: '@napi-rs/canvas' },
  { name: 'dtoa-short', license: 'MPL-2.0', in: '@napi-rs/canvas' },
  { name: 'selectors', license: 'MPL-2.0', in: '@napi-rs/canvas' },
]

/**
 * @param {unknown} licenses a CycloneDX component's `licenses` list
 * @returns {string | undefined} one expression for them all, or none when it names no licence
 */
function componentLicense(licenses) {
  if (!Array.isArray(licenses)) return undefined
  /** @type {string[]} */
  const parts = []
  for (const entry of licenses) {
    if (typeof entry?.expression === 'string') parts.push(entry.expression)
    else if (typeof entry?.license?.id === 'string') parts.push(entry.license.id)
    else if (typeof entry?.license?.name === 'string') parts.push(entry.license.name)
  }
  if (parts.length === 0) return undefined
  return parts.length === 1 ? parts[0] : parts.map((part) => `(${part})`).join(' AND ')
}

/**
 * @typedef {{ package: string, name: string, version: string, license: string, blocked: string[] }} BundledFinding
 */

/**
 * @param {unknown} lock the parsed contents of a `package-lock.json`
 * @param {string} root the folder the lock file is in, where its packages are installed
 * @returns {{ lists: number, checked: number, accepted: number, findings: BundledFinding[] }}
 */
export function checkBundled(lock, root) {
  const packages =
    lock && typeof lock === 'object' && 'packages' in lock && lock.packages && typeof lock.packages === 'object'
      ? Object.keys(lock.packages)
      : []
  /** @type {BundledFinding[]} */
  const findings = []
  let lists = 0
  let checked = 0
  let accepted = 0
  for (const path of packages) {
    if (path === '') continue
    const file = join(root, path, 'sbom.cdx.json')
    if (!existsSync(file)) continue
    lists++
    const sbom = JSON.parse(readFileSync(file, 'utf8'))
    const owner = path.replace(/^.*node_modules\//, '')
    for (const component of Array.isArray(sbom?.components) ? sbom.components : []) {
      const license = componentLicense(component?.licenses)
      if (license === undefined) continue
      checked++
      const result = checkLicense(license)
      if (result.allowed) continue
      const name = typeof component.name === 'string' ? component.name : '(unnamed)'
      const known = ACCEPTED_BUNDLED.some(
        (part) => part.name === name && part.license === license && (owner === part.in || owner.startsWith(`${part.in}-`)),
      )
      if (known) {
        accepted++
        continue
      }
      const version = typeof component.version === 'string' ? component.version : ''
      findings.push({ package: owner, name, version, license, blocked: result.blocked })
    }
  }
  return { lists, checked, accepted, findings }
}

/**
 * The parts inside the installed canvas binaries that the canvas licences file does not name.
 *
 * @param {string} root the folder the lock file is in, where its packages are installed
 * @param {string} text the canvas licences file's contents
 * @returns {{ lists: number, version: string | undefined, stale: boolean, missing: string[] }} how
 *   many binaries' parts lists were read, the canvas version installed, whether the file is for
 *   another version, and the parts it does not name
 */
export function checkCanvasNotices(root, text) {
  const scope = join(root, 'node_modules', '@napi-rs')
  const canvas = join(scope, 'canvas', 'package.json')
  if (!existsSync(canvas)) return { lists: 0, version: undefined, stale: false, missing: [] }
  const version = String(JSON.parse(readFileSync(canvas, 'utf8')).version)
  // A checkout on Windows may end its lines with \r\n.
  const heading = `Licences of the parts inside @napi-rs/canvas ${version}`
  const stale = !text.split('\n').some((line) => line.trimEnd() === heading)
  const named = namedParts(text)
  /** @type {string[]} */
  const missing = []
  let lists = 0
  for (const name of readdirSync(scope)) {
    const file = join(scope, name, 'sbom.cdx.json')
    if (!name.startsWith('canvas-') || !existsSync(file)) continue
    lists++
    const sbom = JSON.parse(readFileSync(file, 'utf8'))
    for (const component of Array.isArray(sbom?.components) ? sbom.components : []) {
      if (component?.type === 'file') continue
      const ref = String(component?.['bom-ref'])
      if (!named.has(ref) && !missing.includes(ref)) missing.push(ref)
    }
  }
  return { lists, version, stale, missing }
}

/** The version of `cargo-deny` the engine's workflow installs, and the one the gate was tried with. */
export const CARGO_DENY_VERSION = '0.22.3'

/**
 * @param {string} text the contents of `engine/deny.toml`
 * @returns {string[]} the licences its `[licenses]` table allows
 * @throws {Error} when the table has no `allow` list
 */
export function readAllowedLicences(text) {
  const table = /^\[licenses\][^\S\n]*\n([\s\S]*?)(?=^\[|(?![\s\S]))/m.exec(text)
  const list = table ? /^allow\s*=\s*\[([\s\S]*?)\]/m.exec(table[1].replace(/#.*$/gm, '')) : null
  if (!list) throw new Error('engine/deny.toml has no "allow" list in its [licenses] table.')
  return [...list[1].matchAll(/"([^"]+)"/g)].map((match) => match[1])
}

/**
 * Whether an SPDX expression found in a source header can be used under the allowed list: a choice
 * (`OR`) needs one side, `AND` needs both, and `WITH` is read as the licence and its exception
 * together, or the licence alone.
 *
 * @param {string} expression
 * @param {ReadonlySet<string>} allowed
 * @returns {boolean}
 */
function headerAllowed(expression, allowed) {
  const tokens = tokenize(expression)
  let pos = 0
  const isOp = (/** @type {string | undefined} */ t, /** @type {string} */ op) => t !== undefined && t.toUpperCase() === op
  /** @returns {boolean} */
  const parseOr = () => {
    let ok = parseAnd()
    while (isOp(tokens[pos], 'OR')) {
      pos++
      const right = parseAnd()
      ok = ok || right
    }
    return ok
  }
  /** @returns {boolean} */
  const parseAnd = () => {
    let ok = parseAtom()
    while (isOp(tokens[pos], 'AND')) {
      pos++
      const right = parseAtom()
      ok = ok && right
    }
    return ok
  }
  /** @returns {boolean} */
  const parseAtom = () => {
    const token = tokens[pos++]
    if (token === undefined) return false
    if (token === '(') {
      const inner = parseOr()
      if (tokens[pos] === ')') pos++
      return inner
    }
    if (isOp(tokens[pos], 'WITH')) {
      const exception = tokens[pos + 1]
      pos += 2
      return allowed.has(`${token} WITH ${exception}`) || allowed.has(token)
    }
    return allowed.has(token)
  }
  const ok = parseOr()
  return ok && pos === tokens.length
}

/** What the header scan does not read: build output, installed packages and the licence list itself. */
const SCAN_SKIP = new Set(['target', 'node_modules', 'dist', 'deny.toml', '.git'])
const SCAN_EXTENSIONS = /\.(?:rs|c|h|cc|cpp|hpp|hh|inl|wgsl|glsl|frag|vert|comp|metal|js|mjs|cjs|ts|tsx|py)$/i
const SPDX_HEADER = /SPDX-License-Identifier:\s*(.*?)\s*(?:\*\/|-->)?\s*$/
const COPYLEFT_WORDS = /\b(?:GNU\s+(?:Lesser\s+|Library\s+|Affero\s+)?General\s+Public\s+License|Mozilla\s+Public\s+License|Eclipse\s+Public\s+License)\b/i

/**
 * @typedef {{ file: string, line: number, license: string }} HeaderFinding
 */

/**
 * ENG-0: scans the source of the engine for a licence header outside the allowed list: an
 * `SPDX-License-Identifier` line, or the words of a GNU, Mozilla or Eclipse licence header.
 *
 * @param {string} root the repository
 * @param {string[]} dirs the folders to scan, relative to `root`; one that is not there is skipped
 * @param {readonly string[]} allowedLicences the licences that may appear
 * @returns {HeaderFinding[]} each finding with its file (slash-separated) and line
 */
export function scanHeaders(root, dirs, allowedLicences) {
  const allowed = new Set(allowedLicences)
  /** @type {HeaderFinding[]} */
  const findings = []
  /** @param {string} path */
  const scanFile = (path) => {
    const file = relative(root, path).split(sep).join('/')
    const lines = readFileSync(path, 'utf8').split(/\r?\n/)
    for (const [index, text] of lines.entries()) {
      const spdx = SPDX_HEADER.exec(text)
      if (spdx) {
        const license = spdx[1].replace(/^\((.*)\)$/, '$1')
        if (license === '' || !headerAllowed(spdx[1], allowed)) findings.push({ file, line: index + 1, license: license || '(none)' })
      } else if (COPYLEFT_WORDS.test(text)) {
        findings.push({ file, line: index + 1, license: text.trim().replace(/^[/*#\s]+/, '').slice(0, 80) })
      }
    }
  }
  /** @param {string} folder */
  const walk = (folder) => {
    for (const entry of readdirSync(folder, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      if (SCAN_SKIP.has(entry.name)) continue
      const path = join(folder, entry.name)
      if (entry.isDirectory()) walk(path)
      else if (entry.isFile() && SCAN_EXTENSIONS.test(entry.name) && statSync(path).size <= 4_000_000) scanFile(path)
    }
  }
  for (const dir of dirs) {
    const folder = join(root, dir)
    if (existsSync(folder) && statSync(folder).isDirectory()) walk(folder)
  }
  return findings
}

/**
 * @typedef {{ Krate?: { name?: string, version?: string }, parents?: DenyNode[] }} DenyNode a node of
 *   `cargo deny`'s dependency graph: a crate and the crates that bring it in
 */

/**
 * @param {DenyNode | undefined} node
 * @returns {string}
 */
function krateName(node) {
  return `${node?.Krate?.name ?? '(unnamed)'}@${node?.Krate?.version ?? '?'}`
}

/**
 * @param {DenyNode} node
 * @returns {string} the way in from one parent: "mid@0.2.0, which app@0.1.0 brings in"
 */
function wayIn(node) {
  /** @type {string[]} */
  const names = []
  for (let at = /** @type {DenyNode | undefined} */ (node); at; at = at.parents?.[0]) names.push(krateName(at))
  return names.length === 1 ? names[0] : `${names[0]}, which ${names.slice(1).join(' brings in, which ')} brings in`
}

/**
 * ENG-0: reads the JSON `cargo deny` writes and says, for each error, the crate, its licence (or
 * what was wrong) and who brings it in. Warnings, the summary and lines that are not JSON are left out.
 *
 * @param {string} text what `cargo deny --format json` wrote, one JSON value a line
 * @returns {string[]} one line a crate, without repeats
 */
export function describeDenyOutput(text) {
  /** @type {string[]} */
  const lines = []
  for (const raw of text.split(/\r?\n/)) {
    if (!raw.startsWith('{')) continue
    /** @type {any} */
    let entry
    try {
      entry = JSON.parse(raw)
    } catch {
      continue
    }
    const fields = entry?.type === 'diagnostic' ? entry.fields : undefined
    if (fields?.severity !== 'error') continue
    /** @type {DenyNode | undefined} */
    const graph = Array.isArray(fields.graphs) ? fields.graphs[0] : undefined
    const label = Array.isArray(fields.labels) ? fields.labels.find((/** @type {any} */ l) => typeof l?.span === 'string' && l.span !== '') : undefined
    const what = fields.code === 'rejected' && label ? label.span : String(fields.message ?? fields.code ?? 'rejected')
    const parents = graph?.parents ?? []
    const more = parents.length > 3 ? `; and ${parents.length - 3} more` : ''
    const via = parents.length === 0 ? 'a crate of the workspace' : `brought in by ${parents.slice(0, 3).map(wayIn).join('; and by ')}${more}`
    const line = `${krateName(graph)}  ${what}  (${via})`
    if (!lines.includes(line)) lines.push(line)
  }
  return lines
}

/**
 * @typedef {{ status: 'absent' | 'skipped' | 'ok' | 'failed', lines: string[] }} EngineResult
 */

/**
 * ENG-0: runs `cargo deny` on the engine's workspace with `engine/deny.toml`. Only licences, bans
 * and sources are checked, so nothing is downloaded but what the build already needs.
 *
 * @param {string} engineDir the `engine/` folder
 * @param {{ cargo?: string, require?: boolean }} [options] `cargo` is the command to run (default
 *   GRID_CARGO, then `cargo`); `require` makes a missing `cargo-deny` a failure (default: true when
 *   GRID_REQUIRE_ENGINE_LICENCES is `1`)
 * @returns {EngineResult}
 */
export function checkEngine(engineDir, options = {}) {
  if (!existsSync(join(engineDir, 'Cargo.toml'))) return { status: 'absent', lines: [] }
  const cargo = options.cargo ?? process.env.GRID_CARGO ?? 'cargo'
  const require = options.require ?? process.env.GRID_REQUIRE_ENGINE_LICENCES === '1'
  // rustup puts cargo in ~/.cargo/bin, which a shell may not have on its path.
  const env = { ...process.env, PATH: `${process.env.PATH ?? ''}${delimiter}${join(homedir(), '.cargo', 'bin')}` }
  // Run in the engine folder, so rustup reads the pinned compiler in engine/rust-toolchain.toml.
  const run = (/** @type {string[]} */ args) => spawnSync(cargo, args, { cwd: engineDir, env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  const probe = run(['deny', '--version'])
  if (probe.status !== 0) {
    const how = `cargo install cargo-deny --locked --version ${CARGO_DENY_VERSION}`
    if (require) return { status: 'failed', lines: [`cargo-deny is not installed, and the engine's licences must be checked: ${how}`] }
    return { status: 'skipped', lines: [`cargo-deny is not installed: the engine's Rust crates were not checked here. Install it with ${how}`] }
  }
  const result = run([
    'deny',
    '--manifest-path',
    join(engineDir, 'Cargo.toml'),
    '--config',
    join(engineDir, 'deny.toml'),
    '--workspace',
    '--format',
    'json',
    'check',
    'licenses',
    'bans',
    'sources',
  ])
  if (result.status === 0) return { status: 'ok', lines: [] }
  const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`
  const lines = describeDenyOutput(output)
  if (lines.length > 0) return { status: 'failed', lines }
  // No crate to name: cargo-deny or cargo itself stopped. Say what it said.
  const said = output.split(/\r?\n/).filter((line) => line.trim() !== '' && !line.startsWith('{')).slice(0, 12)
  return { status: 'failed', lines: said.length > 0 ? said : ['cargo deny stopped without a message.'] }
}

/** The folders of the engine's own source, from the repository's root, that the header scan reads. */
export const ENGINE_SOURCE_DIRS = ['engine', 'packages/floorplan/src/picture', 'packages/cli/src/mcp/pictureTools', 'packages/cli/src/render']

/**
 * @param {string} root the repository
 * @returns {number} how many of the engine's checks failed, having printed what they found
 */
function engineChecks(root) {
  const denyFile = join(root, 'engine', 'deny.toml')
  let failures = 0
  const engine = checkEngine(join(root, 'engine'))
  if (engine.status === 'absent') {
    console.log('The engine has no Cargo.toml yet: no Rust crates to check.')
  } else if (engine.status === 'ok') {
    console.log("Checked the engine's Rust crates with cargo-deny: every licence is on the list in engine/deny.toml, and every source is allowed.")
  } else if (engine.status === 'skipped') {
    console.log(engine.lines.join('\n'))
  } else {
    failures += 1
    console.error("The engine's Rust crates use a licence or a source Grid does not accept (engine/deny.toml):")
    for (const line of engine.lines) console.error(`  ${line}`)
  }
  if (existsSync(denyFile)) {
    const found = scanHeaders(root, ENGINE_SOURCE_DIRS, readAllowedLicences(readFileSync(denyFile, 'utf8')))
    if (found.length === 0) {
      console.log("Scanned the engine's source: no licence header outside the list.")
    } else {
      failures += 1
      console.error(`${found.length} licence headers in the engine's source are outside the list in engine/deny.toml:`)
      for (const f of found) console.error(`  ${f.file}:${f.line}  ${f.license}`)
    }
  }
  return failures
}

/**
 * @param {string} lockPath
 * @returns {number} the exit code
 */
export function main(lockPath) {
  const lock = JSON.parse(readFileSync(lockPath, 'utf8'))
  const { checked, findings } = checkLock(lock)
  const bundled = checkBundled(lock, dirname(resolve(lockPath)))
  const families = BLOCKED_FAMILIES.join(', ')
  if (findings.length === 0) {
    console.log(`Checked ${checked} licences in ${lockPath}: none is ${families}.`)
  } else {
    console.error(`${findings.length} of ${checked} packages in ${lockPath} use a licence Grid does not accept (${families}):`)
    for (const f of findings) {
      console.error(`  ${f.name}${f.version ? `@${f.version}` : ''}  ${f.license}  (${f.path || 'root'})`)
    }
  }
  if (bundled.lists > 0 && bundled.findings.length === 0) {
    const except = bundled.accepted > 0 ? `, but for the ${bundled.accepted} accepted and named in NOTICE` : ''
    console.log(`Checked ${bundled.checked} parts in ${bundled.lists} ready-built ${bundled.lists === 1 ? 'package' : 'packages'}: none is ${families}${except}.`)
  } else if (bundled.findings.length > 0) {
    console.error(`${bundled.findings.length} parts inside ready-built packages use a licence Grid does not accept (${families}):`)
    for (const f of bundled.findings) {
      console.error(`  ${f.name}${f.version ? `@${f.version}` : ''}  ${f.license}  (inside ${f.package})`)
    }
  }
  const notices = checkCanvasNotices(dirname(resolve(lockPath)), existsSync(CANVAS_LICENSES) ? readFileSync(CANVAS_LICENSES, 'utf8') : '')
  const noticesFail = notices.version !== undefined && (notices.stale || notices.missing.length > 0)
  if (notices.version !== undefined && !noticesFail) {
    console.log(`The licences of every part inside @napi-rs/canvas ${notices.version} are in packages/cli/third-party/canvas-licenses.txt.`)
  } else if (noticesFail) {
    if (notices.stale) console.error(`packages/cli/third-party/canvas-licenses.txt is not for @napi-rs/canvas ${notices.version}, the version installed.`)
    if (notices.missing.length > 0) {
      console.error(`packages/cli/third-party/canvas-licenses.txt does not name ${notices.missing.length} parts inside @napi-rs/canvas ${notices.version}:`)
      for (const ref of notices.missing) console.error(`  ${ref}`)
    }
    console.error('Run node scripts/canvas-licenses.mjs and commit what it writes.')
  }
  const engineFailures = engineChecks(dirname(resolve(lockPath)))
  return findings.length === 0 && bundled.findings.length === 0 && !noticesFail && engineFailures === 0 ? 0 : 1
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exitCode = main(process.argv[2] ?? 'package-lock.json')
}
