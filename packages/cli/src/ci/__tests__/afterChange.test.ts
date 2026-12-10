import { mkdtempSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { flat } from '@ongrid/floorplan/test-support/plans'
import { openProject } from '../../fs/projectFiles'
import { handleLine, type ServerTool } from '../../mcp/protocol'
import { projectTools } from '../../mcp/serveTools'

/**
 * QAR-22: grid ci after every change. A change that makes the set contradict itself ends its
 * answer with what is new and `ci: fail (n)`; one that leaves it as consistent as it was adds
 * nothing, and the change is made either way.
 */

let folder: string
let tools: ServerTool[]
let id = 1

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'grid-ci-after-'))
  writeFileSync(join(folder, 'grid.json'), '{"version":1}\n')
  writeFileSync(join(folder, 'plan.json'), `${JSON.stringify(flat(), null, 2)}\n`)
  tools = projectTools(openProject(folder, folder, 'project'))
})

afterEach(() => rmSync(folder, { recursive: true, force: true }))

/** The answer's text blocks, joined: the last line is the last line an agent reads. */
async function call(name: string, args: Record<string, unknown>): Promise<{ text: string; isError: boolean }> {
  const line = JSON.stringify({ jsonrpc: '2.0', id: id++, method: 'tools/call', params: { name, arguments: args } })
  const out = JSON.parse((await handleLine(line, tools)) as string) as { result: { content: Array<{ type: string; text?: string }>; isError?: boolean } }
  return { text: out.result.content.filter((c) => c.type === 'text').map((c) => c.text!).join('\n'), isError: out.result.isError === true }
}

const lastLines = (text: string, n: number): string[] => text.trimEnd().split('\n').slice(-n)

describe('grid ci after a change', () => {
  it('ends the answer of a change that makes the set fail with the new finding and ci: fail (1)', async () => {
    // The bedroom's walls enclose 4.85 × 3.85 = 18.67 m² (from x 0.10 to 4.95, y 4.05 to 7.90), not 20 m².
    const made = await call('grid_set_facts', { plan: 'plan.json', parts: ['bedroom'], set: { 'area stated': 20 } })
    expect(made.isError).toBe(false)
    const [intro, finding, last] = lastLines(made.text, 3)
    expect(intro).toBe('This change made the set contradict itself, as grid_ci checks it:')
    expect(finding).toBe('fail set/area-mismatch Room "Bedroom": 18.67 m², stated 20.00 m²; 18.67 m² fits')
    expect(last).toBe('ci: fail (1)')
  })

  it('adds nothing to a change that leaves the set passing, or failing only as it did', async () => {
    const plain = await call('grid_set_facts', { plan: 'plan.json', parts: ['kitchen'], set: { finish: 'tile' } })
    expect(plain.text).not.toContain('ci: ')
    await call('grid_set_facts', { plan: 'plan.json', parts: ['bedroom'], set: { 'area stated': 20 } })
    const again = await call('grid_set_facts', { plan: 'plan.json', parts: ['hall'], set: { finish: 'oak' } })
    expect(again.isError).toBe(false)
    expect(again.text).not.toContain('ci: ')
  })

  it('names only what the change made new', async () => {
    await call('grid_set_facts', { plan: 'plan.json', parts: ['bedroom'], set: { 'area stated': 20 } })
    const second = await call('grid_set_facts', { plan: 'plan.json', parts: ['kitchen'], set: { 'area stated': 99 } })
    const [intro, finding, last] = lastLines(second.text, 3)
    expect(intro).toBe('This change made the set contradict itself, as grid_ci checks it:')
    expect(finding).toMatch(/^fail set\/area-mismatch Room "Kitchen": /)
    expect(last).toBe('ci: fail (2)')
  })
})
