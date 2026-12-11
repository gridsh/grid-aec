import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'fs'
import { request } from 'http'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { runGrid } from '../../command/main'
import { openProject } from '../../fs/projectFiles'
import { HttpRefused, listenAddress, startHttpToolServer, writtenFiles, type HttpToolServer } from '../http'
import { LINE_MAX_BYTES } from '../protocol'

/**
 * CMD-68: the tool server over streamable HTTP. Every server here listens on a port the system
 * picks and is closed after its tests.
 */

const flat = readFileSync(resolve(__dirname, '../../../fixtures/two-bed-flat.json'), 'utf8')

interface Reply {
  readonly status: number
  readonly headers: Record<string, string | string[] | undefined>
  readonly text: string
  readonly bytes: Buffer
}

/** One HTTP request to the server, with its own Host unless told otherwise. */
function send(port: number, options: { method?: string; path?: string; headers?: Record<string, string>; body?: string | Buffer } = {}): Promise<Reply> {
  return new Promise((done, failed) => {
    const asked = request({
      host: '127.0.0.1',
      port,
      method: options.method ?? 'POST',
      path: options.path ?? '/mcp',
      headers: { host: `127.0.0.1:${port}`, ...(options.body === undefined ? {} : { 'content-type': 'application/json' }), ...options.headers },
    }, (response) => {
      const chunks: Buffer[] = []
      response.on('data', (chunk: Buffer) => chunks.push(chunk))
      response.on('end', () => {
        const bytes = Buffer.concat(chunks)
        done({ status: response.statusCode ?? 0, headers: response.headers, text: bytes.toString('utf8'), bytes })
      })
    })
    asked.on('error', (error: NodeJS.ErrnoException) => (error.code === 'ECONNRESET' || error.code === 'EPIPE' ? done({ status: 413, headers: {}, text: '', bytes: Buffer.alloc(0) }) : failed(error)))
    if (options.body !== undefined) asked.write(options.body)
    asked.end()
  })
}

let nextId = 1
function rpc(method: string, params: Record<string, unknown> = {}): string {
  return JSON.stringify({ jsonrpc: '2.0', id: nextId++, method, params })
}

const INITIALIZE = (): string => rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } })

/** Starts a session and gives its id. */
async function session(server: HttpToolServer, query = ''): Promise<string> {
  const reply = await send(server.port, { path: `/mcp${query}`, body: INITIALIZE() })
  expect(reply.status).toBe(200)
  const id = reply.headers['mcp-session-id']
  expect(typeof id).toBe('string')
  return id as string
}

async function call(server: HttpToolServer, sessionId: string, name: string, args: Record<string, unknown>, query = ''): Promise<{ status: number; result: { content: Array<Record<string, unknown>>; isError?: boolean; structuredContent?: Record<string, unknown> } }> {
  const reply = await send(server.port, { path: `/mcp${query}`, headers: { 'mcp-session-id': sessionId }, body: rpc('tools/call', { name, arguments: args }) })
  return { status: reply.status, result: (JSON.parse(reply.text) as { result: never }).result }
}

function folder(): string {
  return realpathSync(mkdtempSync(join(tmpdir(), 'grid-http-')))
}

describe('the address the server listens on', () => {
  it('is 127.0.0.1 when none is named', () => {
    expect(listenAddress(undefined, false)).toBe('127.0.0.1')
    expect(listenAddress('::1', false)).toBe('::1')
    expect(listenAddress('localhost', false)).toBe('localhost')
  })

  it('may be another computer-facing address only with open-to-network', () => {
    expect(() => listenAddress('192.168.1.20', false)).toThrow(HttpRefused)
    expect(() => listenAddress('192.168.1.20', false)).toThrow(/--open-to-network/)
    expect(listenAddress('192.168.1.20', true)).toBe('192.168.1.20')
  })

  it('is never every address at once, nor a name', () => {
    expect(() => listenAddress('0.0.0.0', true)).toThrow(/every address/)
    expect(() => listenAddress('::', true)).toThrow(/every address/)
    for (const spelled of ['0:0:0:0:0:0:0:0', '::0', '0::', '::ffff:0.0.0.0', '::FFFF:0:0', '::%lo0']) {
      expect(() => listenAddress(spelled, true), spelled).toThrow(/every address|IP address/)
    }
    expect(listenAddress('::1', true)).toBe('::1')
    expect(listenAddress('10.0.0.5', true)).toBe('10.0.0.5')
    expect(() => listenAddress('example.com', true)).toThrow(/IP address/)
  })
})

describe('one project over streamable HTTP', () => {
  const dir = folder()
  let server: HttpToolServer
  beforeAll(async () => {
    writeFileSync(join(dir, 'plan.json'), flat)
    server = await startHttpToolServer({ project: openProject(dir, dir, 'project'), port: 0 })
  })
  afterAll(async () => {
    await server.close()
    rmSync(dir, { recursive: true, force: true })
  })

  it('listens on 127.0.0.1 at /mcp', () => {
    expect(server.url).toBe(`http://127.0.0.1:${server.port}/mcp`)
  })

  it('starts a session with initialize and answers its calls', async () => {
    const id = await session(server)
    const list = await send(server.port, { headers: { 'mcp-session-id': id }, body: rpc('tools/list') })
    expect(list.status).toBe(200)
    expect(list.headers['content-type']).toMatch(/^application\/json/)
    const tools = (JSON.parse(list.text) as { result: { tools: Array<{ name: string }> } }).result.tools
    expect(tools[0]!.name).toBe('grid_project')
    const answer = await call(server, id, 'grid_project', {})
    expect(answer.result.isError).toBeUndefined()
    expect(answer.result.structuredContent!['plans']).toEqual([expect.objectContaining({ file: 'plan.json' })])
  })

  it('answers a 2026-07-28 call with no session', async () => {
    const meta = { 'io.modelcontextprotocol/protocolVersion': '2026-07-28', 'io.modelcontextprotocol/clientCapabilities': {} }
    const reply = await send(server.port, { body: rpc('tools/list', { _meta: meta }) })
    expect(reply.status).toBe(200)
    expect(reply.headers['mcp-session-id']).toBeUndefined()
    expect((JSON.parse(reply.text) as { result: { resultType: string } }).result.resultType).toBe('complete')
  })

  it('takes a notification with 202 and no body', async () => {
    const reply = await send(server.port, { body: JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) })
    expect(reply.status).toBe(202)
    expect(reply.text).toBe('')
  })

  it('refuses a Host that is not its own, against a page renamed to point here', async () => {
    const reply = await send(server.port, { headers: { host: `attacker.example:${server.port}` }, body: rpc('tools/list') })
    expect(reply.status).toBe(421)
    const port = await send(server.port, { headers: { host: '127.0.0.1:1' }, body: rpc('tools/list') })
    expect(port.status).toBe(421)
  })

  it('refuses a browser call from another origin, and takes one from its own', async () => {
    const other = await send(server.port, { headers: { origin: 'http://attacker.example' }, body: INITIALIZE() })
    expect(other.status).toBe(403)
    const nul = await send(server.port, { headers: { origin: 'null' }, body: INITIALIZE() })
    expect(nul.status).toBe(403)
    const own = await send(server.port, { headers: { origin: `http://localhost:${server.port}`, host: `localhost:${server.port}` }, body: INITIALIZE() })
    expect(own.status).toBe(200)
  })

  it('refuses a body longer than the stdio line limit, unread', async () => {
    const reply = await send(server.port, { body: `{"jsonrpc":"2.0","id":1,"method":"ping","params":{"x":"${'a'.repeat(LINE_MAX_BYTES)}"}}` })
    expect(reply.status).toBe(413)
  })

  it('refuses a body that is not JSON, or not sent as JSON', async () => {
    expect((await send(server.port, { body: '{not json' })).status).toBe(400)
    expect((await send(server.port, { body: rpc('ping'), headers: { 'content-type': 'text/plain' } })).status).toBe(415)
    expect((await send(server.port, { body: rpc('ping'), headers: { 'mcp-protocol-version': '1999-01-01' } })).status).toBe(400)
  })

  it('opens no stream for GET, and serves nothing elsewhere', async () => {
    const get = await send(server.port, { method: 'GET' })
    expect(get.status).toBe(405)
    expect(get.headers['allow']).toBe('POST, DELETE')
    expect((await send(server.port, { method: 'GET', path: '/plan.json' })).status).toBe(404)
  })

  it('answers 404 for a session it does not have, and ends one on DELETE', async () => {
    expect((await send(server.port, { headers: { 'mcp-session-id': 'no-such' }, body: rpc('tools/list') })).status).toBe(404)
    const id = await session(server)
    expect((await send(server.port, { method: 'DELETE', headers: { 'mcp-session-id': id } })).status).toBe(204)
    expect((await send(server.port, { headers: { 'mcp-session-id': id }, body: rpc('tools/list') })).status).toBe(404)
  })

  it('refuses a project named in the address: it has one', async () => {
    const reply = await send(server.port, { path: '/mcp?project=other', body: INITIALIZE() })
    expect(reply.status).toBe(400)
    expect(reply.text).toContain('one project folder')
  })

  it("links an export's file, served to the link only, and read as a resource", async () => {
    const id = await session(server)
    const answer = await call(server, id, 'grid_export', { plan: 'plan.json', format: 'glb' })
    expect(answer.result.isError).toBeUndefined()
    const links = answer.result.content.filter((block) => block['type'] === 'resource_link')
    expect(links).toEqual([{ type: 'resource_link', uri: expect.stringMatching(new RegExp(`^http://127\\.0\\.0\\.1:${server.port}/files/[\\w-]{32}$`)), name: 'exports/plan.glb', mimeType: 'model/gltf-binary' }])
    const uri = links[0]!['uri'] as string
    const onDisk = readFileSync(join(dir, 'exports', 'plan.glb'))
    const fetched = await send(server.port, { method: 'GET', path: new URL(uri).pathname })
    expect(fetched.status).toBe(200)
    expect(fetched.headers['content-type']).toBe('model/gltf-binary')
    expect(fetched.headers['content-disposition']).toBe('attachment; filename="plan.glb"')
    expect(fetched.bytes.equals(onDisk)).toBe(true)
    const read = await send(server.port, { headers: { 'mcp-session-id': id }, body: rpc('resources/read', { uri }) })
    const contents = (JSON.parse(read.text) as { result: { contents: Array<{ blob: string; mimeType: string }> } }).result.contents
    expect(Buffer.from(contents[0]!.blob, 'base64').equals(onDisk)).toBe(true)
    // Another session does not list it, and no other token or path serves a file.
    const other = await session(server)
    const listed = await send(server.port, { headers: { 'mcp-session-id': other }, body: rpc('resources/list') })
    expect(listed.text).not.toContain(uri)
    expect((await send(server.port, { method: 'GET', path: '/files/not-a-token' })).status).toBe(404)
    expect((await send(server.port, { method: 'GET', path: '/files/exports/plan.glb' })).status).toBe(404)
    // Ended with its session.
    await send(server.port, { method: 'DELETE', headers: { 'mcp-session-id': id } })
    expect((await send(server.port, { method: 'GET', path: new URL(uri).pathname })).status).toBe(404)
  })

  it('links no file of a reading tool', async () => {
    const id = await session(server)
    const answer = await call(server, id, 'grid_project', {})
    expect(answer.result.content.some((block) => block['type'] === 'resource_link')).toBe(false)
  })
})

describe('a project per session, inside a projects folder', () => {
  const work = folder()
  const root = join(work, 'projects')
  const outside = join(work, 'outside')
  let server: HttpToolServer
  beforeAll(async () => {
    for (const name of ['alice', 'bob']) mkdirSync(join(root, name), { recursive: true })
    mkdirSync(outside)
    writeFileSync(join(root, 'alice', 'plan.json'), flat)
    writeFileSync(join(root, 'bob', 'option-b.json'), flat)
    writeFileSync(join(outside, 'secret.json'), flat)
    symlinkSync(outside, join(root, 'link'))
    server = await startHttpToolServer({ projects: openProject(root, root, 'project'), port: 0 })
  })
  afterAll(async () => {
    await server.close()
    rmSync(work, { recursive: true, force: true })
  })

  const plansOf = async (id: string, query: string): Promise<unknown> => (await call(server, id, 'grid_project', {}, query)).result.structuredContent!['plans']

  it('gives each session its own project', async () => {
    const alice = await session(server, '?project=alice')
    const bob = await session(server, '?project=bob')
    expect(await plansOf(alice, '?project=alice')).toEqual([expect.objectContaining({ file: 'plan.json' })])
    expect(await plansOf(bob, '')).toEqual([expect.objectContaining({ file: 'option-b.json' })])
  })

  it('serves a call with no session the project its address names', async () => {
    const meta = { 'io.modelcontextprotocol/protocolVersion': '2026-07-28', 'io.modelcontextprotocol/clientCapabilities': {} }
    const reply = await send(server.port, { path: '/mcp?project=bob', body: rpc('tools/call', { name: 'grid_project', arguments: {}, _meta: meta }) })
    expect(reply.status).toBe(200)
    expect(reply.text).toContain('option-b.json')
    expect((await send(server.port, { body: rpc('tools/call', { name: 'grid_project', arguments: {}, _meta: meta }) })).status).toBe(400)
  })

  it('refuses a project outside the projects folder, or the folder itself', async () => {
    for (const name of ['..', '../outside', outside, 'link', 'alice/../../outside', '.', '', 'missing', 'https://example.com/x']) {
      const reply = await send(server.port, { path: `/mcp?project=${encodeURIComponent(name)}`, body: INITIALIZE() })
      expect(reply.status, name).toBe(400)
      expect(reply.text, name).not.toContain('secret')
    }
    expect((await send(server.port, { body: INITIALIZE() })).status).toBe(400)
    expect((await send(server.port, { path: '/mcp?project=alice&project=bob', body: INITIALIZE() })).status).toBe(400)
  })

  it("keeps a session to the project it started with", async () => {
    const alice = await session(server, '?project=alice')
    const reply = await send(server.port, { path: '/mcp?project=bob', headers: { 'mcp-session-id': alice }, body: rpc('tools/list') })
    expect(reply.status).toBe(400)
    expect(reply.text).toContain('the project it was started with')
  })

  it("lists a call with no session no file another project's call wrote", async () => {
    const meta = { 'io.modelcontextprotocol/protocolVersion': '2026-07-28', 'io.modelcontextprotocol/clientCapabilities': {} }
    const exported = await send(server.port, { path: '/mcp?project=alice', body: rpc('tools/call', { name: 'grid_export', arguments: { plan: 'plan.json', format: 'glb' }, _meta: meta }) })
    const link = /http:\/\/[^"]+\/files\/[\w-]+/.exec(exported.text)?.[0]
    expect(link).toBeDefined()
    const listed = await send(server.port, { path: '/mcp?project=bob', body: rpc('resources/list', { _meta: meta }) })
    expect(listed.text).not.toContain(link!)
    const read = await send(server.port, { path: '/mcp?project=bob', body: rpc('resources/read', { uri: link, _meta: meta }) })
    expect(read.text).not.toContain('"blob"')
    expect(read.text).not.toContain(new URL(link!).pathname)
    const again = await send(server.port, { path: '/mcp?project=alice', body: rpc('resources/list', { _meta: meta }) })
    expect(again.text).toContain(link!)
  })

  it("reads no path outside its project, as over stdio", async () => {
    const alice = await session(server, '?project=alice')
    const answer = await call(server, alice, 'grid_check', { plan: '../bob/option-b.json' })
    expect(answer.result.isError).toBe(true)
  })
})

describe('the files an answer says it wrote', () => {
  it('are its written paths, each once, in order', () => {
    expect(writtenFiles({ written: 'exports/a.obj', files: [{ written: 'exports/a.obj' }], materials: 'exports/grid.mtl' })).toEqual(['exports/a.obj', 'exports/grid.mtl'])
    expect(writtenFiles({ written: 'exports/s.pdf', svgs: ['exports/s-1.svg'], pngs: ['exports/s-1.png'], materials: null })).toEqual(['exports/s.pdf', 'exports/s-1.svg', 'exports/s-1.png'])
    expect(writtenFiles({})).toEqual([])
  })
})

describe('grid mcp, asked for HTTP wrongly', () => {
  const dir = folder()
  afterAll(() => rmSync(dir, { recursive: true, force: true }))

  async function refusal(...args: string[]): Promise<{ code: number; said: string }> {
    let said = ''
    const code = await runGrid(['mcp', ...args], { stdout: () => undefined, stderr: (text) => { said += text }, stdoutIsTerminal: false, cwd: dir })
    return { code, said }
  }

  it('refuses each HTTP option without --http, so stdio starts as before or not at all', async () => {
    for (const option of [['--port', '0'], ['--host', '127.0.0.1'], ['--open-to-network'], ['--projects', dir]]) {
      const { code, said } = await refusal(...option)
      expect(code, option[0]).toBe(2)
      expect(said).toContain(`${option[0]} goes with --http`)
    }
  })

  it('refuses an address other computers reach without --open-to-network, and either alone', async () => {
    expect((await refusal('--http', '--host', '192.168.1.20', '--port', '0')).said).toContain('--open-to-network')
    expect((await refusal('--http', '--open-to-network', '--port', '0')).said).toContain('goes with --host')
    expect((await refusal('--http', '--projects', dir, '--project', dir)).said).toContain('one or the other')
    expect((await refusal('--http', '--port', '70000')).said).toContain('--port takes')
  })
})
