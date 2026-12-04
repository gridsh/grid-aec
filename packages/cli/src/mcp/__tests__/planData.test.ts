/**
 * CMD-114: the reading tools take the plan itself as data, `plan_json`, as an object or as JSON
 * text, and answer as they answer the same plan named by its path, with nothing written.
 */
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import { openProject, PathRefused } from '../../fs/projectFiles'
import { handleLine } from '../protocol'
import { REVISION_DATA_NAME } from '../revisions'
import { GRID_TOOLS, projectTools } from '../serveTools'
import { PLAN_DATA_ARG_NAME, takesPlanData } from '../planDataArg'

const PLAN_TEXT = readFileSync(resolve(__dirname, '../../../../floorplan/fixtures/three-bed-house.json'), 'utf8')
const PLAN = JSON.parse(PLAN_TEXT) as Record<string, unknown>

const folders: string[] = []
afterAll(() => {
  for (const folder of folders) rmSync(folder, { recursive: true, force: true })
})
function folder(): string {
  const made = mkdtempSync(join(tmpdir(), 'grid-plan-data-'))
  folders.push(made)
  return made
}

// The plan by its path, in a file named as the argument is, so the two answers name it alike.
const byPath = folder()
writeFileSync(join(byPath, PLAN_DATA_ARG_NAME), PLAN_TEXT)
const pathTools = projectTools(openProject(byPath, byPath))
const asData = folder()
const dataTools = projectTools(openProject(asData, asData))

type Reply = { isError?: boolean; content: { type: string; text?: string; data?: string }[]; structuredContent?: Record<string, unknown> }

async function call(tools: ReturnType<typeof projectTools>, name: string, args: Record<string, unknown>): Promise<Reply> {
  const line = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } })
  const reply = JSON.parse((await handleLine(line, tools)) as string) as { result: Reply }
  return reply.result
}

/** The answer without the revision of the file, which a plan given as data has not. */
function withoutRevision(reply: Reply): Reply {
  const content = reply.content.filter((part) => !(part.type === 'text' && part.text?.includes(' is at revision ')))
  const data = { ...reply.structuredContent }
  delete data[REVISION_DATA_NAME]
  return { ...reply, content, structuredContent: data }
}

const CALLS: readonly [string, Record<string, unknown>][] = [
  ['grid_check', {}],
  ['grid_describe', {}],
  ['grid_describe', { as: 'rooms' }],
  ['grid_areas', {}],
  ['grid_schedule', { of: 'rooms' }],
  ['grid_count', { kind: ['room'] }],
  ['grid_measure', { what: 'room', room: 'living' }],
  ['grid_view', { kind: 'plan' }],
]

describe('a plan given as data', () => {
  it.each(CALLS)('%s %j answers as the plan by its path', async (name, args) => {
    const path = withoutRevision(await call(pathTools, name, { ...args, plan: PLAN_DATA_ARG_NAME }))
    const asObject = await call(dataTools, name, { ...args, [PLAN_DATA_ARG_NAME]: PLAN })
    const asText = await call(dataTools, name, { ...args, [PLAN_DATA_ARG_NAME]: PLAN_TEXT })
    expect(path.isError, JSON.stringify(path.content[0])).toBeUndefined()
    expect(asObject).toEqual(path)
    expect(asText).toEqual(path)
  })

  it('writes nothing in the project folder and leaves the object given as it was', async () => {
    const given = structuredClone(PLAN)
    for (const [name, args] of CALLS) await call(dataTools, name, { ...args, [PLAN_DATA_ARG_NAME]: given })
    expect(given).toEqual(PLAN)
    expect(readdirSync(asData)).toEqual([])
  })

  it('is read by a server with no project folder', async () => {
    const none = projectTools(new PathRefused('There is no project folder here.'))
    const reply = await call(none, 'grid_areas', { [PLAN_DATA_ARG_NAME]: PLAN })
    expect(reply).toEqual(withoutRevision(await call(pathTools, 'grid_areas', { plan: PLAN_DATA_ARG_NAME })))
    // A path is still refused for the reason there is none.
    const path = await call(none, 'grid_areas', { plan: 'plan.json' })
    expect(path.isError).toBe(true)
  })

  it('is refused as a file is when it is no plan, naming the argument', async () => {
    writeFileSync(join(byPath, 'broken'), '{ "walls": [')
    const path = await call(pathTools, 'grid_check', { plan: 'broken' })
    const data = await call(dataTools, 'grid_check', { [PLAN_DATA_ARG_NAME]: '{ "walls": [' })
    expect(data.isError).toBe(true)
    expect(data.content[0]!.text).toBe(path.content[0]!.text!.replace('broken', PLAN_DATA_ARG_NAME))
    const notPlan = await call(dataTools, 'grid_check', { [PLAN_DATA_ARG_NAME]: { colour: 'red' } })
    expect(notPlan.isError).toBe(true)
    expect(notPlan.content[0]!.text).toContain(PLAN_DATA_ARG_NAME)
    const number = await call(dataTools, 'grid_check', { [PLAN_DATA_ARG_NAME]: 12 })
    expect(number.isError).toBe(true)
  })

  it('is refused beside plan', async () => {
    const reply = await call(dataTools, 'grid_check', { plan: 'plan.json', [PLAN_DATA_ARG_NAME]: PLAN })
    expect(reply.isError).toBe(true)
    expect(reply.content[0]!.text).toContain('plan')
    expect(reply.content[0]!.text).toContain(PLAN_DATA_ARG_NAME)
  })

  it('is taken by the reading tools only', () => {
    const taking = GRID_TOOLS.filter((tool) => Object.hasOwn(tool.args, PLAN_DATA_ARG_NAME)).map((tool) => tool.name)
    expect(taking).toEqual(expect.arrayContaining(['grid_check', 'grid_describe', 'grid_areas', 'grid_schedule', 'grid_measure', 'grid_view']))
    for (const tool of GRID_TOOLS) {
      expect(Object.hasOwn(tool.args, PLAN_DATA_ARG_NAME), tool.name).toBe(takesPlanData(tool))
      if (tool.hint === 'change-plan') expect(Object.hasOwn(tool.args, PLAN_DATA_ARG_NAME), tool.name).toBe(false)
    }
    expect(taking).not.toContain('grid_diff')
  })
})
