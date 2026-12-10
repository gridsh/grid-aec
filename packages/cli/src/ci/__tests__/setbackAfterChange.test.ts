import { mkdtempSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { flat } from '@ongrid/floorplan/test-support/plans'
import { openProject } from '../../fs/projectFiles'
import { handleLine, type ServerTool } from '../../mcp/protocol'
import { projectTools } from '../../mcp/serveTools'

/**
 * QAR-23: the set-back line after a change. The flat on a 20 × 30 m plot with 3 m set-backs, its
 * north face 3.00 m from the north boundary; a change that moves it 0.04 m north ends its answer
 * with the set-back it now breaks, and how far to move it back.
 */

let folder: string
let tools: ServerTool[]
let id = 1

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'grid-ci-setback-'))
  writeFileSync(join(folder, 'grid.json'), '{"version":1}\n')
  const house = flat()
  const walls = house.walls.map((w) => ({ ...w, start: [w.start[0] + 5, w.start[1] + 18.9], end: [w.end[0] + 5, w.end[1] + 18.9] }))
  const plan = { ...house, walls, site: { boundary: [[0, 0], [20, 0], [20, 30], [0, 30]], setbacks: [{ from: 'all', distance: 3 }] } }
  writeFileSync(join(folder, 'plan.json'), `${JSON.stringify(plan, null, 2)}\n`)
  tools = projectTools(openProject(folder, folder, 'project'))
})

afterEach(() => rmSync(folder, { recursive: true, force: true }))

async function call(name: string, args: Record<string, unknown>): Promise<{ text: string; isError: boolean }> {
  const line = JSON.stringify({ jsonrpc: '2.0', id: id++, method: 'tools/call', params: { name, arguments: args } })
  const out = JSON.parse((await handleLine(line, tools)) as string) as { result: { content: Array<{ type: string; text?: string }>; isError?: boolean } }
  return { text: out.result.content.filter((c) => c.type === 'text').map((c) => c.text!).join('\n'), isError: out.result.isError === true }
}

describe('grid ci after a change, at the set-back', () => {
  it('ends the answer of a change that moves the house 0.04 m into its set-back with the set-back line', async () => {
    const moved = await call('grid_move', { plan: 'plan.json', ids: ['hall', 'kitchen', 'bedroom', 'bathroom'], dy: 0.04 })
    expect(moved.isError).toBe(false)
    const [intro, finding, last] = moved.text.trimEnd().split('\n').slice(-3)
    expect(intro).toBe('This change made the set contradict itself, as grid_ci checks it:')
    expect(finding).toBe('fail plan/setback-short The building: 2.96 m from the north boundary, 3.00 m needed; move 0.04 m south')
    expect(last).toBe('ci: fail (1)')
  })

  it('adds nothing to a change that keeps the house 3.00 m from the line', async () => {
    const moved = await call('grid_move', { plan: 'plan.json', ids: ['hall', 'kitchen', 'bedroom', 'bathroom'], dx: 0.5 })
    expect(moved.isError).toBe(false)
    expect(moved.text).not.toContain('ci: ')
  })
})
