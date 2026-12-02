import { describe, expect, it } from 'vitest'
import { stampFor } from '@ongrid/floorplan/rooms'
import { GRID_VERSION } from '../../gridVersion'
import { handleLine, type ServerTool } from '../protocol'

const tool = (data: Record<string, unknown> | undefined, isError = false): ServerTool => ({
  definition: { name: 'grid_t' },
  call: () => ({ text: 'x', ...(data === undefined ? {} : { data }), ...(isError ? { isError } : {}) }),
})

async function structured(t: ServerTool): Promise<Record<string, unknown> | undefined> {
  const out = await handleLine(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'grid_t', arguments: {} } }), [t])
  return (JSON.parse(out as string) as { result: { structuredContent?: Record<string, unknown> } }).result.structuredContent
}

describe('the Grid version in answers and plans (CMD-106)', () => {
  it('puts the version in every structured answer, refusals too', async () => {
    expect(GRID_VERSION).toMatch(/^\d+\.\d+\.\d+/)
    expect(await structured(tool({ area: 12 }))).toEqual({ gridVersion: GRID_VERSION, area: 12 })
    expect(await structured(tool({ code: 'x' }, true))).toMatchObject({ gridVersion: GRID_VERSION })
  })
  it('keeps a version a tool set itself and adds none to an answer without data', async () => {
    expect(await structured(tool({ gridVersion: '9.9.9' }))).toEqual({ gridVersion: '9.9.9' })
    expect(await structured(tool(undefined))).toBeUndefined()
  })
  it('records the version in the written stamp without changing the revision', () => {
    const plan = { walls: [], rooms: [], openings: [], floors: [] }
    const a = stampFor(plan, 'text', '1.2.3')
    expect(a.gridVersion).toBe('1.2.3')
    expect(stampFor(plan, 'text').gridVersion).toBeUndefined()
    expect(stampFor(plan, 'text').revision).toBe(a.revision)
  })
})
