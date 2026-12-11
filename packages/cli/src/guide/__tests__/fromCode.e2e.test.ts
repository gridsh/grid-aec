import { spawnSync } from 'child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { EXIT_FAILED_ON, EXIT_OK, EXIT_REFUSED, EXIT_USAGE, runGrid } from '../../command/main'
import { handleLine, LINE_MAX_BYTES, PER_REQUEST_VERSIONS, PROTOCOL_VERSIONS, UNSUPPORTED_VERSION } from '../../mcp/protocol'
import { projectResources, projectTools } from '../../mcp/serveTools'
import { openProject } from '../../fs/projectFiles'

/**
 * `docs/from-code.md`, held to what Grid does: its two programs run as written against the built
 * command, and its versions, commands, exit codes and error codes are the code's. Its speed
 * figures are one machine's and no test holds them.
 */

const cli = resolve(__dirname, '../../..')
const bundle = join(cli, 'dist', 'grid.mjs')
const page = readFileSync(resolve(cli, '../../docs/from-code.md'), 'utf8')

const made: string[] = []
function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'grid-from-code-'))
  made.push(dir)
  return dir
}

beforeAll(() => {
  if (!existsSync(bundle)) throw new Error('dist/grid.mjs is missing: run npm run build first (npm test does it)')
})

afterAll(() => {
  for (const path of made) rmSync(path, { recursive: true, force: true })
})

/** The page's one block of code in a language. */
function block(language: string): string {
  const blocks = [...page.matchAll(new RegExp(`\`\`\`${language}\\n(.*?)\`\`\``, 'gs'))]
  expect(blocks, language).toHaveLength(1)
  return blocks[0]![1]!
}

/** The part of the page under a heading, up to the next one. */
function section(heading: string): string {
  const start = page.indexOf(`\n## ${heading}\n`)
  expect(start, heading).toBeGreaterThan(-1)
  const end = page.indexOf('\n## ', start + 4)
  return page.slice(start, end < 0 ? undefined : end)
}

/** Runs one of the page's programs as the page says: the built file, then an empty folder. */
function runProgram(command: string, name: string, source: string): { status: number | null; out: string; err: string } {
  const own = folder()
  const file = join(own, name)
  writeFileSync(file, source)
  const run = spawnSync(command, [file, bundle, folder()], { encoding: 'utf8', timeout: 60_000 })
  if (run.error) throw run.error
  return { status: run.status, out: run.stdout.replace(/\r/g, ''), err: run.stderr }
}

const PRINTED = ['to look at: 0', 'doors: d-kitchen, front', 'refused: There is no file missing.json.', ''].join('\n')
const python = ['python3', 'python'].find((command) => spawnSync(command, ['-c', 'import sys; sys.exit(sys.version_info < (3, 8))']).status === 0)

describe('the programs of docs/from-code.md', () => {
  it('the Node one writes a plan, checks it and shows a refusal', () => {
    expect(runProgram(process.execPath, 'grid-client.mjs', block('js'))).toEqual({ status: 0, out: PRINTED, err: '' })
  }, 90_000)

  it.skipIf(python === undefined)('the Python one does the same', () => {
    expect(runProgram(python!, 'grid_client.py', block('python'))).toEqual({ status: 0, out: PRINTED, err: '' })
  }, 90_000)
})

async function grid(args: readonly string[], cwd: string): Promise<{ status: number; out: string; err: string }> {
  let out = ''
  let err = ''
  const status = await runGrid(args, { cwd, stdoutIsTerminal: false, stdout: (data) => { out += String(data) }, stderr: (text) => { err += text } })
  return { status, out, err }
}

describe('what docs/from-code.md says of the commands', () => {
  const named = (text: string): string[] => [...text.matchAll(/`([a-z-]+)`/g)].map((m) => m[1]!)

  it('names every command, with --json or without it', async () => {
    const overview = (await grid(['--help'], folder())).out
    // `issue` is left out of the overview, as git's merge driver is, and still takes `--json`.
    const commands = [...overview.split('Commands:\n')[1]!.split('\n\n')[0]!.matchAll(/^ {2}(\w+)/gm)].map((m) => m[1]!).concat('issue')
    const withJson: string[] = []
    for (const command of commands) if ((await grid([command, '--help'], folder())).out.includes('--json')) withJson.push(command)
    const text = section('Commands that answer in JSON')
    const listedWith = named(/These commands take `--json`:([^.]*)\./s.exec(text)![1]!)
    const listedWithout = named(/\n- (`init`[^.]*?)\s+take no `--json`/s.exec(text)![1]!)
    expect(listedWith.sort()).toEqual(withJson.sort())
    expect(listedWithout.sort()).toEqual(commands.filter((command) => !withJson.includes(command)).sort())
  })

  it('gives the exit codes the command has, and each happens as said', async () => {
    const codes = [...section('Exit codes').matchAll(/^\| `(\d)` \|/gm)].map((m) => Number(m[1]))
    expect(codes).toEqual([EXIT_OK, EXIT_REFUSED, EXIT_USAGE, EXIT_FAILED_ON])
    const dir = folder()
    writeFileSync(join(dir, 'plan.json'), readFileSync(join(cli, 'fixtures', 'two-bed-flat.json')))
    const refused = await grid(['check', 'missing.json', '--json'], dir)
    expect(refused.status).toBe(EXIT_REFUSED)
    expect(refused.err).toMatch(/^grid: [^\n]+\n$/)
    // MSG-40: with --json, the refusal's record on standard output, its message the line's.
    expect(JSON.parse(refused.out)).toEqual({ error: expect.objectContaining({ code: 'call/plan-not-read', message: refused.err.slice('grid: '.length, -1), retryable: false }) })
    expect(section('What a failure looks like')).toContain('"code": "call/plan-not-read"')
    expect(await grid(['check', '--no-such-option'], dir)).toMatchObject({ status: EXIT_USAGE, out: '' })
    const failed = await grid(['schedule', '--of', 'doors', '--fail-on', 'found', '--json'], dir)
    expect(failed.status).toBe(EXIT_FAILED_ON)
    expect(JSON.parse(failed.out)).toHaveProperty('rows')
    const checked = await grid(['check', '--json'], dir)
    expect(checked.status).toBe(EXIT_OK)
    expect(JSON.parse(checked.out).result).toHaveProperty('lines')
  })
})

describe('what docs/from-code.md says of the tool server', () => {
  const tools = projectTools(openProject(undefined, tmpdir(), 'project'))
  const send = async (line: string): Promise<Record<string, unknown>> => JSON.parse((await handleLine(line, tools, projectResources())) as string)
  const rpc = (method: string, params: Record<string, unknown> = {}): Promise<Record<string, unknown>> => send(JSON.stringify({ jsonrpc: '2.0', id: 2, method, params }))

  it('names the protocol versions the server speaks, and no other', () => {
    const said = new Set(section('Protocol versions').match(/\d{4}-\d{2}-\d{2}/g))
    expect([...said].sort()).toEqual([...PROTOCOL_VERSIONS, ...PER_REQUEST_VERSIONS].sort())
  })

  it('answers an unknown version of initialize with the one the page names', async () => {
    const answered = await rpc('initialize', { protocolVersion: '1999-01-01' })
    const named = /any other version is answered with `([\d-]+)`/.exec(page)![1]
    expect(answered['result']).toMatchObject({ protocolVersion: named })
  })

  it('shows a refused tool call as the server writes it', async () => {
    // The page shows the version Grid had when it was written; the server says the one it runs,
    // the package's, which each release raises.
    const version = (JSON.parse(readFileSync(join(cli, 'package.json'), 'utf8')) as { version: string }).version
    const example = JSON.parse(block('json').replace(/"gridVersion":"[^"]*"/, `"gridVersion":"${version}"`)) as unknown
    expect(await rpc('tools/call', { name: 'grid_check', arguments: { plan: 'missing.json' } })).toEqual(example)
  })

  it('lists the error codes the server answers with', async () => {
    const listed = [...section('What a failure looks like').matchAll(/^\| `(-\d+)` \|/gm)].map((m) => Number(m[1]))
    const meta = { 'io.modelcontextprotocol/protocolVersion': '2026-07-28', 'io.modelcontextprotocol/clientCapabilities': {} }
    const answers = [
      await send('not JSON'),
      await send('[]'),
      await rpc('no/such'),
      await rpc('tools/call', { name: 'grid_no_such' }),
      await rpc('resources/read', { uri: 'grid://no-such' }),
      await rpc('tools/list', { _meta: { ...meta, 'io.modelcontextprotocol/protocolVersion': '1999-01-01' } }),
    ]
    expect(answers.map((answer) => (answer['error'] as { code: number }).code)).toEqual(listed)
    expect(listed).toContain(UNSUPPORTED_VERSION)
  })

  it('gives the longest request line the server reads', () => {
    expect(page).toContain(`longer than ${LINE_MAX_BYTES / 1024 / 1024} MiB`)
  })
})
