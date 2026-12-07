import { spawn } from 'child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

/**
 * CMD-7: every resource the built command's tool server lists can be read from it. The other
 * tests read them from the sources, where a fault of the bundle does not show: 0.1.1 shipped
 * with `grid://schema/plan` ending the server, as the bundler had dropped a constant it names.
 */

const dist = resolve(__dirname, '../../../dist')
const bundle = join(dist, 'grid.mjs')

let dir: string

beforeAll(() => {
  if (!existsSync(bundle)) throw new Error('dist/grid.mjs is missing: run npm run build first (npm test does it)')
  dir = mkdtempSync(join(tmpdir(), 'grid-resources-'))
})

afterAll(() => {
  rmSync(dir, { recursive: true, force: true })
})

interface Reply {
  readonly id: number
  readonly result?: Record<string, unknown>
  readonly error?: { readonly message: string }
}

/** Starts the built server, sends the requests, closes its input, and gives its answers and how it ended. */
function exchange(requests: ReadonlyArray<{ method: string; params?: Record<string, unknown> }>): Promise<{ replies: Reply[]; code: number | null; err: string }> {
  return new Promise((done, fail) => {
    const child = spawn(process.execPath, [bundle, 'mcp'], { cwd: dir, stdio: ['pipe', 'pipe', 'pipe'] })
    let out = ''
    let err = ''
    child.stdout.on('data', (chunk: Buffer) => { out += chunk.toString() })
    child.stderr.on('data', (chunk: Buffer) => { err += chunk.toString() })
    // A server that ends early closes its input: its exit code and answers say what went wrong.
    child.stdin.on('error', () => {})
    child.on('error', fail)
    child.on('close', (code) => {
      try {
        done({ replies: out.split('\n').filter((line) => line.trim()).map((line) => JSON.parse(line) as Reply), code, err })
      } catch (error) {
        fail(error)
      }
    })
    child.stdin.end(requests.map((request, id) => `${JSON.stringify({ jsonrpc: '2.0', id, params: {}, ...request })}\n`).join(''))
  })
}

describe('the built tool server', () => {
  it('reads every resource it lists', async () => {
    const listed = (await exchange([{ method: 'resources/list' }])).replies[0]?.result?.['resources'] as Array<{ uri: string }>
    const uris = listed.map((resource) => resource.uri)
    expect(uris).toEqual(expect.arrayContaining(['grid://guide', 'grid://schema/plan']))

    const { replies, code, err } = await exchange(uris.map((uri) => ({ method: 'resources/read', params: { uri } })))
    expect({ code, err }).toEqual({ code: 0, err: '' })
    const read = new Map(replies.map((reply) => [uris[reply.id], reply]))
    for (const uri of uris) {
      const contents = read.get(uri)?.result?.['contents'] as Array<{ uri: string; text?: string; blob?: string }> | undefined
      expect(contents?.[0]?.uri, uri).toBe(uri)
      expect((contents?.[0]?.text ?? contents?.[0]?.blob ?? '').length, uri).toBeGreaterThan(0)
    }

    const schema = read.get('grid://schema/plan')?.result?.['contents'] as Array<{ text: string }>
    expect(JSON.parse(schema[0]!.text)).toEqual(JSON.parse(readFileSync(join(dist, 'plan.schema.json'), 'utf8')))
  }, 20_000)
})
