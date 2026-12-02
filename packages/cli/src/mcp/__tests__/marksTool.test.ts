/**
 * CMD-133: the person's marks through the tool server: drawn and taken out by the preview page
 * (grid_preview_sync's mark and unmark), read, answered and cleared by the agent (grid_marks),
 * kept beside the plan in plan.marks.json, and the plan file never written.
 */
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { openProject } from '../../fs/projectFiles'
import { handleLine } from '../protocol'
import { projectTools } from '../serveTools'
import { twoBedFlat } from './replay/plans'

interface Result { content: Array<{ type: string; text?: string }>; structuredContent?: Record<string, unknown>; isError?: boolean }

let folder: string
let next = 1
let planText: string

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'grid-marks-tool-'))
  writeFileSync(join(folder, 'grid.json'), '{"version":1}\n')
  planText = JSON.stringify(twoBedFlat())
  writeFileSync(join(folder, 'plan.json'), planText)
})
afterEach(() => rmSync(folder, { recursive: true, force: true }))

async function call(name: string, args: Record<string, unknown> = {}): Promise<Result> {
  const line = await handleLine(JSON.stringify({ jsonrpc: '2.0', id: next++, method: 'tools/call', params: { name, arguments: args } }), projectTools(openProject(folder, folder, 'project')))
  return (JSON.parse(line as string) as { result: Result }).result
}

const text = (result: Result): string => result.content.filter((c) => c.type === 'text').map((c) => c.text).join('\n')
const marksFile = (): Record<string, unknown> => JSON.parse(readFileSync(join(folder, 'plan.marks.json'), 'utf8')) as Record<string, unknown>

describe('the person\'s marks (CMD-133)', () => {
  it('keeps a mark the page draws beside the plan, with what it touches, and never writes the plan', async () => {
    const drawn = await call('grid_preview_sync', { mark: { shape: 'note', points: [[2, 6]], text: 'door here?' } })
    expect(drawn.isError).toBeUndefined()
    expect(text(drawn)).toContain('Kept the mark m1: a note on floor "ground" at (2.00, 6.00), about room "kitchen" ("Kitchen"): "door here?".')
    expect(drawn.structuredContent!['marks']).toEqual([expect.objectContaining({ id: 'm1', shape: 'note', floor: 'ground', points: [[2, 6]], text: 'door here?', room: 'kitchen', answer: null })])
    expect(marksFile()).toMatchObject({ revision: 1, next: 2, marks: [{ id: 'm1', room: 'kitchen', rooms: ['kitchen'] }] })
    expect(readFileSync(join(folder, 'plan.json'), 'utf8')).toBe(planText)
  })

  it('tells the agent reading the preview that marks are waiting', async () => {
    expect(text(await call('grid_preview'))).not.toContain('grid_marks')
    await call('grid_preview_sync', { mark: { shape: 'area', points: [[7, 4], [8.5, 4], [8.5, 6.5], [7, 6.5]], text: 'bigger here' } })
    expect(text(await call('grid_preview'))).toContain('The person has left 1 mark on the plan in the preview: read it with grid_marks.')
  })

  it('lets the agent read, answer and clear the marks, and the page sees each change', async () => {
    await call('grid_preview_sync', { mark: { shape: 'note', points: [[2, 6]], text: 'door here?' } })
    const first = await call('grid_preview_sync', { mark: { shape: 'arrow', points: [[2, 2], [4.4, 6]], text: 'open this up' } })
    const read = await call('grid_marks')
    expect(read.isError).toBeUndefined()
    expect(text(read)).toContain('The person has 2 marks waiting on the plan:')
    expect(text(read)).toContain('m2: an arrow on floor "ground" from (2.00, 2.00) to (4.40, 6.00), about room "kitchen"')
    expect(read.structuredContent).toMatchObject({ waiting: 2, answered: null, cleared: [], marksFile: 'plan.marks.json', planFile: 'plan.json' })

    const answered = await call('grid_marks', { mark: 'm1', answer: 'Added a door on the west wall.' })
    expect(text(answered)).toContain('Answered "m1"; the person sees your answer under the mark.')
    expect(text(answered)).toContain('You answered: "Added a door on the west wall."')
    const page = await call('grid_preview_sync', { since: first.structuredContent!['revision'] })
    expect(page.structuredContent!['revision']).not.toBe(first.structuredContent!['revision'])
    expect((page.structuredContent!['marks'] as Array<Record<string, unknown>>)[0]).toMatchObject({ id: 'm1', answer: 'Added a door on the west wall.' })

    const cleared = await call('grid_marks', { clear: ['m1'] })
    expect(text(cleared)).toContain('Cleared "m1".')
    expect(cleared.structuredContent).toMatchObject({ waiting: 1, cleared: ['m1'] })
    expect((marksFile()['marks'] as unknown[]).length).toBe(1)
    expect(readFileSync(join(folder, 'plan.json'), 'utf8')).toBe(planText)
  })

  it('lets the person take a mark out again', async () => {
    await call('grid_preview_sync', { mark: { shape: 'line', points: [[1, 1], [3, 1]] } })
    const taken = await call('grid_preview_sync', { unmark: 'm1' })
    expect(taken.structuredContent!['marks']).toEqual([])
    expect(text(await call('grid_marks'))).toContain('The person has no marks waiting on the plan.')
  })

  it('keeps a drag with the Move pen as a request the agent makes with its usual tools, then answers (CMD-134)', async () => {
    const asked = await call('grid_preview_sync', { ask: { part: 'spine', from: [4.6, 2], to: [5.02, 2], text: 'more living room' } })
    expect(asked.isError).toBeUndefined()
    expect(text(asked)).toContain('Kept the mark m1: a request to move wall "spine" about 0.4 m east (dragged 0.42 m).')
    expect(asked.structuredContent!['marks']).toEqual([expect.objectContaining({ id: 'm1', shape: 'arrow', ask: expect.objectContaining({ part: 'spine', kind: 'wall', way: 'east', about: 0.4 }) })])
    expect(readFileSync(join(folder, 'plan.json'), 'utf8')).toBe(planText)

    const read = await call('grid_marks')
    expect(text(read)).toContain('The call that makes it: grid_move_room_side with room "living", side "spine", by 0.4.')
    const callOf = (result: Result, at: number): { tool: string; args: Record<string, unknown> } => (result.structuredContent!['marks'] as Array<{ ask: { call: { tool: string; args: Record<string, unknown> } } }>)[at]!.ask.call
    // The usual tool's checks refuse this one: the agent answers why, and the plan stays as it was.
    const refused = await call(callOf(read, 0).tool, callOf(read, 0).args)
    expect(refused.isError).toBe(true)
    expect(text(refused)).toContain('The largest move that fits is by 0.25 m')
    expect(readFileSync(join(folder, 'plan.json'), 'utf8')).toBe(planText)
    await call('grid_marks', { mark: 'm1', answer: 'Not moved: door-bed1 would leave its wall; 0.25 m is the most that fits.' })

    // A room's side dragged out: the call the request carries makes it.
    await call('grid_preview_sync', { ask: { part: 'kitchen', from: [0.3, 6], to: [-0.2, 6] } })
    const second = await call('grid_marks', { mark: 'm2' })
    expect(text(second)).toContain('m2: a request to move the side of room "kitchen" ("Kitchen") on wall "ext-west" about 0.5 m west (dragged 0.5 m). The room grows.')
    const made = await call(callOf(second, 0).tool, callOf(second, 0).args)
    expect(made.isError, text(made)).toBeUndefined()
    expect(readFileSync(join(folder, 'plan.json'), 'utf8')).not.toBe(planText)
    await call('grid_marks', { mark: 'm2', answer: 'Moved the kitchen\'s west wall out 0.5 m.' })
    expect((await call('grid_marks', { clear: ['all'] })).structuredContent).toMatchObject({ waiting: 0, cleared: ['m1', 'm2'] })
  })

  it('refuses a drag on a part that cannot be dragged, and keeps nothing (CMD-134)', async () => {
    const refused = await call('grid_preview_sync', { ask: { part: 'spine', from: [4.6, 2], to: [4.62, 5] } })
    expect(refused.isError).toBe(true)
    expect(text(refused)).toContain('less than 0.05 m the way it can move')
    expect(existsSync(join(folder, 'plan.marks.json'))).toBe(false)
  })

  it('refuses a mark with too few points, an answer with no mark, and an id it has not', async () => {
    const few = await call('grid_preview_sync', { mark: { shape: 'area', points: [[1, 1], [2, 2]] } })
    expect(few.isError).toBe(true)
    expect(text(few)).toContain('at least 3 different points')
    expect(existsSync(join(folder, 'plan.marks.json'))).toBe(false)
    expect(text(await call('grid_marks', { answer: 'Done.' }))).toContain('answer goes with mark')
    const unknown = await call('grid_marks', { clear: ['m4'] })
    expect(unknown.isError).toBe(true)
    expect(text(unknown)).toContain('There is no mark "m4"; there are no marks.')
  })
})
