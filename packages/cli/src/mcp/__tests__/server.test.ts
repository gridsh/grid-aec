import { spawn } from 'child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { build } from 'esbuild'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { twoBedFlat } from './replay/plans'

// The server is started as its own Node process, the way an agent's host starts it.

let dir: string
let script: string
let project: string

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'grid-preview-tool-'))
  script = join(dir, 'server.js')
  await build({
    entryPoints: [join(__dirname, '..', 'server.ts')],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    outfile: script,
    external: ['@napi-rs/canvas'],
    loader: { '.md': 'text' },
    logLevel: 'silent',
  })
  project = mkdtempSync(join(tmpdir(), 'grid-tool-project-'))
  writeFileSync(join(project, 'grid.json'), '{"version":1}\n')
  writeFileSync(join(project, 'plan.json'), JSON.stringify(twoBedFlat()))
})

afterAll(() => {
  rmSync(dir, { recursive: true, force: true })
  rmSync(project, { recursive: true, force: true })
})

function exchange(lines: unknown[], command: readonly string[] = [script]): Promise<Array<Record<string, unknown>>> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [...command], {
      cwd: project,
      stdio: ['pipe', 'pipe', 'pipe'],
    })
    let out = ''
    child.stdout.on('data', (chunk: Buffer) => { out += chunk.toString() })
    child.on('error', reject)
    child.on('close', () => {
      try {
        resolve(out.split('\n').filter((line) => line.trim()).map((line) => JSON.parse(line)))
      } catch (error) {
        reject(error)
      }
    })
    for (const line of lines) child.stdin.write(`${JSON.stringify(line)}\n`)
    child.stdin.end()
  })
}

describe('the tool server', () => {
  it('answers initialize and tool calls over stdio in order, and nothing for notifications', async () => {
    const replies = await exchange([
      { jsonrpc: '2.0', id: 0, method: 'initialize', params: { protocolVersion: '2025-06-18' } },
      { jsonrpc: '2.0', method: 'notifications/initialized' },
      { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'grid_areas', arguments: {} } },
      { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'grid_preview', arguments: { floor: 'ground', view: '3d' } } },
      { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'grid_preview', arguments: { floor: 'basement-99' } } },
      { jsonrpc: '2.0', id: 4, method: 'tools/list' },
    ])

    expect(replies.map((reply) => reply['id'])).toEqual([0, 1, 2, 3, 4])
    expect(replies[0]).toMatchObject({ result: { serverInfo: { name: 'grid' } } })
    expect(replies[1]).toMatchObject({ result: { structuredContent: { net: expect.any(Number) } } })
    // VEW-4: the preview writes its record beside the plan and answers with the picture it shows;
    // this server is bundled alone, without the canvas a PNG needs, so it says so and still moves.
    // CMD-41: the plan's revision is the last text block of every answer about a plan.
    expect(replies[2]).toMatchObject({ result: { content: [{ type: 'text', text: expect.stringMatching(/^Showing floor "ground" in 3d\. [^]*@napi-rs\/canvas/) }, { type: 'text', text: expect.stringMatching(/^"plan\.json" is at revision [0-9a-f]{12}\./) }] } })
    expect(replies[3]).toMatchObject({ result: { isError: true, content: [{ type: 'text', text: 'That floor is not in this plan. Its floors: "ground".' }] } })
    // CMD-52: 67 with grid_help; CNT-60: 69 with grid_set_party_wall and grid_change_neighbour; CNT-61: 70 with grid_furnish_rooms; CMD-60: 71 with grid_copy_plan; CMD-65: 72 with grid_move; LVL-33: 73 with grid_place_modules; WRT-96: 74 with grid_respace_row; ARE-91: 75 with grid_set_datums; CNT-65: 76 with grid_lay_seats; WRT-97: 77 with grid_record_taped; CMD-75: 78 with grid_mark_zone; LVL-37: 79 with grid_link; ARE-92: 80 with grid_shape_outline; ARE-95: 82 with grid_lots and grid_set_lots; ARE-104: 83 with grid_set_door_state; CMD-99: 84 with grid_draw_flow; WRT-105: 85 with grid_group_flat; WRT-107: 87 with grid_mark_source and grid_mark_accessible; VEW-103: 88 with grid_map; CMD-91: 89 with grid_change_rooms; CMD-88: 90 with grid_rebuild_wall; CMD-82: 92 with grid_stages and grid_set_stages; CMD-86: 93 with grid_diff_drawing; CMD-90: 95 with grid_write_sizes and grid_sizes; WRT-110: 96 with grid_start_homes; CMD-133: 97 with grid_marks; CMD-131: 98 with grid_read_back; ARE-131: 99 with grid_fit_on_site; WRT-108: 100 with grid_add_extension; CMD-124: 101 with grid_sweep_rooms; VEW-139: 102 with grid_set_colours; CMD-141: 103 with grid_set_buildups; WRT-102: 104 with grid_rename_id.; CMD-79: 105 with grid_zone_lines; CMD-118: 106 with grid_review_notes; QAR-22: 107 with grid_ci; CMD-153: 108 with grid_issue; CMD-155: 107 without grid_read_back. CMD-156: 106, less grid_start_homes, which is in the layout group. SHT-82: 107 with grid_compose. Both, SHT-79 and SHT-82: 108. SHT-90: 109 with grid_figures.
    expect((replies[4] as { result: { tools: unknown[] } }).result.tools).toHaveLength(109)
  }, 30_000)

  // npm test builds the command first; the picture needs the native canvas from node_modules.
  it('draws a picture through grid mcp, the way a host starts it', async () => {
    const replies = await exchange([
      { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'grid_view', arguments: { kind: 'plan' } } },
    ], [join(__dirname, '..', '..', '..', 'bin', 'grid.mjs'), 'mcp'])
    expect(replies[0]).toMatchObject({ result: { content: [{ type: 'text' }, { type: 'image', mimeType: 'image/png' }, { type: 'text', text: expect.stringContaining('is at revision') }] } })
  }, 30_000)
})
