/**
 * CMD-147: one engine, three doors. For every tool that reads or changes a plan, on each of the
 * three sample plans, the library's function answers what the tool server answers over its
 * protocol (`structuredContent`), and the command that runs the tool prints the same with
 * `--json`; a change leaves the same plan file. One generated test per tool.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { openProject } from '../../fs/projectFiles'
import { handleLine } from '../../mcp/protocol'
import { GRID_TOOLS, projectTools } from '../../mcp/serveTools'
import type { GridTool } from '../../mcp/toolkit'
import { runGrid } from '../../command/main'
import { GRID_VERSION } from '../../gridVersion'
import { EDIT_VERBS } from '../../command/edit'
import { READ_COMMANDS } from '../../command/read'
import * as grid from '../index'
import { callTool, PLAN_IN_MEMORY, type FilesBeside, type ToolAnswered } from '../engine'
import { FOLDER_FUNCTIONS, TOOL_FUNCTIONS } from '../tools'
import { roundedData } from '../../mcp/figures'
import type { Refused } from '../read'
import { CI_CHECKS } from '../../ci/checks'

const samples = resolve(__dirname, '../../../../../docs/samples')
const SAMPLES = ['flat', 'house', 'open-plan'] as const
type Sample = (typeof SAMPLES)[number]
const text = (name: Sample): string => readFileSync(join(samples, `${name}.json`), 'utf8')
const roomsText = (name: Sample): string => readFileSync(join(samples, `${name}.rooms`), 'utf8')

/** The tools that read or change no plan, or move a person's live preview: the library has `planViewer` for that. */
const NOT_A_PLAN_CALL = new Set(['grid_project', 'grid_help', 'grid_preview', 'grid_preview_sync'])

/** A call of one tool: its arguments, the files beside the plan, and the plan itself when it is not the sample. */
interface Case {
  readonly args?: (sample: Sample) => Record<string, unknown>
  readonly files?: (sample: Sample) => FilesBeside
}

/** A DXF of each sample, as the export writes it, for the tools that read a drawing. */
const dxfOf = new Map<Sample, Uint8Array>()

/** The sample with its kitchen renamed: a later version of it. */
function renamed(sample: Sample): string {
  const plan = JSON.parse(text(sample)) as { rooms: { id: string; name?: string }[] }
  return JSON.stringify({ ...plan, rooms: plan.rooms.map((room) => (room.id === 'kitchen' ? { ...room, name: 'Cook' } : room)) })
}

const CASES: Readonly<Record<string, Case>> = {
  grid_compare: { args: () => ({ plans: [PLAN_IN_MEMORY, 'plan-2.json'] }), files: (s) => ({ 'plan-2.json': renamed(s) }) },
  grid_diff: {},
  grid_diff_drawing: { args: () => ({ against: 'drawing.dxf' }), files: (s) => ({ 'drawing.dxf': dxfOf.get(s)! }) },
  // ARE-135: the three options, so the library, the tool server and the command are held to the same figures with them on.
  grid_areas: { args: () => ({ exclude_under: 1.5, outdoor_factor: 0.5, share_common: true }) },
  grid_takeoff: {},
  grid_schedule: { args: () => ({ of: 'openings' }) },
  grid_fields: {},
  grid_find: { args: () => ({ kind: ['door'] }) },
  grid_count: { args: () => ({ kind: ['room'], by: 'use' }) },
  grid_measure: { args: () => ({ what: 'room', room: 'kitchen' }) },
  grid_view: { args: () => ({ kind: 'plan', format: 'svg' }) },
  grid_describe: { args: () => ({ length: 'rooms' }) },
  grid_check: {},
  grid_lots: {},
  grid_stages: {},
  grid_fit_on_site: {},
  grid_ci: {},
  grid_report_problem: { args: () => ({ tool: 'grid_areas', expected: 'The kitchen is larger than the answer says.' }) },
  grid_marks: {},
  grid_export: { args: () => ({ format: 'dxf' }) },
  grid_sheet: {},
  grid_map: {},
  grid_mark_start: {},
  grid_mark_seen: { args: () => ({ line: 1, code: 'room/too-small' }) },
  grid_review_notes: { args: () => ({ raise: 'The hall is narrow', about: ['kitchen'], by: 'reviewer' }) },
  grid_write_brief: {},
  grid_set_stages: { args: () => ({ stages: [{ id: 'phase-1', name: 'Kitchen', start: '2027-03-01', end: '2027-05-31' }] }) },
  grid_words: { args: () => ({ language: 'es' }) },
  grid_undo: {},
  grid_restore: { args: () => ({ since: 'start' }) },
  grid_write_rooms: { args: (s) => ({ rooms: roomsText(s) }) },
  grid_change_opening: { args: () => ({ opening: 'front', width: 1.0 }) },
  grid_change_wall: { args: () => ({ wall: 'w1', thickness: 0.35 }) },
  grid_change_type: {},
  grid_move_room_side: { args: () => ({ room: 'kitchen', side: 'north', by: 0.3 }) },
  grid_mirror: { args: () => ({ how: 'left-right' }) },
  grid_respace_row: {},
  grid_merge_rooms: { args: () => ({ room: 'living', with: 'kitchen' }) },
  grid_split_room: { args: () => ({ room: 'living', new_room: 'nook', new_name: 'Nook', side: 'west', size: 1.2 }) },
  grid_add_room: { args: () => ({ room: 'porch', name: 'Porch', against: 'living', depth: 2, side: 'south' }) },
  grid_stretch: { args: () => ({ side: 'east', by: 0.3 }) },
  grid_rename_room: { args: () => ({ room: 'kitchen', name: 'Cook' }) },
  grid_square_scan: {},
  grid_place_item: { args: () => ({ name: 'single-bed', x: 2, y: 2 }) },
  grid_fill_room: { args: () => ({ room: 'living', name: 'desk' }) },
  grid_add_opening: { args: () => ({ type: 'window', room: 'kitchen', side: 'west', width: 0.6 }) },
  grid_add_extension: { args: () => ({ side: 'south', depth: 3 }) },
  grid_set_phase: { args: () => ({ phase: 'existing' }) },
  grid_start_works: {},
  grid_phase_from: { args: () => ({ before: 'before.json', after: 'after.json', out: 'works.json' }), files: (s) => ({ 'before.json': text(s), 'after.json': renamed(s) }) },
  grid_rebuild_wall: { args: () => ({ wall: 'w1' }) },
  grid_start_fit_out: { args: () => ({ base: 'shell.json', replace: true }), files: (s) => ({ 'shell.json': text(s) }) },
  grid_copy_plan: { args: () => ({ out: 'option-b.json' }) },
  grid_write_sizes: {},
  grid_sizes: {},
  grid_start_homes: {},
  grid_sweep_rooms: {},
  grid_tidy: {},
  grid_set: { args: () => ({ parts: ['kitchen'], kind: 'room', set: { floorOffset: 0.05 } }) },
  grid_rename_id: { args: () => ({ id: 'kitchen', to: 'cook' }) },
  grid_set_facts: { args: () => ({ room: 'kitchen', set: { department: 'Home' } }) },
  grid_record_taped: { args: () => ({ room: 'kitchen', side: 'north', length: 4.2 }) },
  grid_group_flat: { args: () => ({ flat: 'A1', rooms: ['living', 'kitchen'], name: 'Flat A1' }) },
  grid_mark_source: { args: () => ({ parts: ['kitchen'], kind: 'room', source: 'measured' }) },
  grid_mark_accessible: { args: () => ({ rooms: ['bath'] }) },
  grid_set_finishes: { args: () => ({ rooms: ['all'], floor_finish: 'Oak boards' }) },
  grid_set_buildups: {},
  grid_mark_zone: { args: () => ({ room: 'living', zone: 'reading', name: 'Reading', side: 'west', depth: 1.5 }) },
  grid_set_door_state: { args: () => ({ doors: ['front'], state: 'locked' }) },
  grid_change_rooms: { args: () => ({ rooms: ['kitchen'], use: 'dining' }) },
  grid_zone_lines: {},
  grid_add_stair: { args: () => ({ from: 'ground', to: 'first', width: 0.9 }) },
  grid_change_stair: {},
  grid_set_building: {},
  grid_write_building: {},
  grid_add_storey: {},
  grid_remove_building: {},
  grid_place_building: {},
  grid_move: { args: () => ({ ids: ['kitchen'], dx: 0.5 }) },
  grid_read_back: { args: () => ({ from: 'drawing.dxf' }), files: (s) => ({ 'drawing.dxf': dxfOf.get(s)! }) },
  grid_shape_outline: {},
  grid_set_levels: { args: () => ({ floorToFloor: 3.1 }) },
  grid_link: {},
  grid_add_item: { args: () => ({ name: 'wc', room: 'bath', against: 'north' }) },
  grid_move_item: {},
  grid_remove_item: { args: () => ({ room: 'living' }) },
  grid_furnish_rooms: { args: () => ({ rooms: ['living'] }) },
  grid_lay_seats: { args: () => ({ room: 'living' }) },
  grid_place_bays: {},
  grid_add_ramp: {},
  grid_place_modules: {},
  grid_set_site: { args: () => ({ north_bearing: 15 }) },
  grid_change_site: { args: () => ({ action: 'add', kind: 'tree', at: '-3,-3', canopy: 4 }) },
  grid_set_datums: { args: () => ({ datums: ['flood 0.5 Base flood'] }) },
  grid_set_lots: {},
  grid_set_party_wall: {},
  grid_change_neighbour: {},
  grid_set_plan: { args: () => ({ name: 'Renamed plan' }) },
  grid_set_colours: { args: () => ({ field: 'use', colours: { kitchen: 'green' } }) },
  grid_place_trace: {},
  grid_annotate: { args: () => ({ kind: 'tag', text: 'You are here', room: 'kitchen' }) },
  grid_draw_flow: { args: () => ({ kind: 'clean', through: ['kitchen', 'living'], name: 'serve' }) },
  grid_save_view: { args: () => ({ name: 'Garden corner' }) },
  // Refused the same three ways here: it tags a commit, and none of these folders is a repository.
  grid_issue: {},
}

/** A tool's own examples for the arguments it needs, where its case names none. */
function argsOf(tool: GridTool, sample: Sample): Record<string, unknown> {
  const given = CASES[tool.name]?.args?.(sample) ?? {}
  const needed: Record<string, unknown> = {}
  for (const [name, spec] of Object.entries(tool.args)) {
    if (spec.required === true && name !== 'plan' && !Object.hasOwn(given, name)) needed[name] = spec.examples[0]
  }
  return { ...needed, ...given }
}

/** A folder on the disk holding the sample as `plan.json` and the files beside it. */
function folderWith(sample: Sample, files: FilesBeside, plan = text(sample)): string {
  const folder = mkdtempSync(join(tmpdir(), 'grid-parity-'))
  writeFileSync(join(folder, PLAN_IN_MEMORY), plan)
  for (const [name, data] of Object.entries(files)) writeFileSync(join(folder, name), data)
  return folder
}

let id = 1
/** The tool called over the tool server's protocol, as a host calls it: its `structuredContent`. */
async function overProtocol(folder: string, name: string, args: Record<string, unknown>): Promise<Record<string, unknown>> {
  const tools = projectTools(openProject(folder, folder, 'project'))
  const line = JSON.stringify({ jsonrpc: '2.0', id: id++, method: 'tools/call', params: { name, arguments: { ...args, whole: true } } })
  const out = JSON.parse((await handleLine(line, tools)) as string) as { result: { structuredContent: Record<string, unknown> } }
  return out.result.structuredContent
}

/** The command's words for a tool's arguments: `--of openings`, a list split at commas, an object as JSON. */
function optionWords(args: Record<string, unknown>): string[] {
  return Object.entries(args).flatMap(([name, value]) => {
    const option = `--${name.replace(/_/g, '-')}`
    if (value === true) return [option]
    if (Array.isArray(value) && value.every((item) => typeof item === 'string')) return [option, value.join(',')]
    if (typeof value === 'object') return [option, JSON.stringify(value)]
    return [option, String(value)]
  })
}

/** The command line that runs a tool, when one does: a reading command or a verb of `grid edit`. */
function commandOf(tool: GridTool, args: Record<string, unknown>): string[] | null {
  const plan = Object.hasOwn(tool.args, 'plan') ? [PLAN_IN_MEMORY] : []
  const read = Object.entries(READ_COMMANDS).find(([, command]) => command.tool === tool.name)
  if (read !== undefined) {
    if (read[0] === 'compare') {
      const { plans, ...rest } = args as { plans: string[] }
      return ['compare', ...plans, ...optionWords(rest)]
    }
    return [read[0], ...plan, ...optionWords(args)]
  }
  const verb = Object.entries(EDIT_VERBS).find(([, name]) => name === tool.name)
  if (verb !== undefined) return ['edit', verb[0], ...plan, ...optionWords(args)]
  return null
}

/** What a command printed with `--json`, run in the folder. */
async function commandJson(folder: string, words: readonly string[]): Promise<Record<string, unknown>> {
  let out = ''
  await runGrid([...words, '--json'], { stdout: (data) => (out += typeof data === 'string' ? data : ''), stderr: () => undefined, stdoutIsTerminal: false, cwd: folder })
  return JSON.parse(out) as Record<string, unknown>
}

/** The library's answer for a tool: its named function where it has one, else `callTool`. */
async function libraryAnswer(tool: string, sample: Sample, args: Record<string, unknown>, files: FilesBeside): Promise<ToolAnswered | Refused> {
  if (tool === 'grid_compare') return grid.comparePlans([text(sample), renamed(sample)], { ...args, plans: undefined } as Record<string, unknown>, {})
  const named = Object.entries(TOOL_FUNCTIONS).find(([, name]) => name === tool)?.[0]
  if (named !== undefined) return (grid as unknown as Record<string, grid.PlanCall>)[named]!(text(sample), args, { files })
  const folderCall = Object.entries(FOLDER_FUNCTIONS).find(([, name]) => name === tool)?.[0]
  if (folderCall !== undefined) return (grid as unknown as Record<string, grid.FolderCall>)[folderCall]!(args, { files })
  return callTool(tool, text(sample), args, { files })
}

/** The answer as data: the tool's `structuredContent`, a refusal its record. */
const dataOf = (answer: ToolAnswered | Refused): Record<string, unknown> => (answer.ok ? { ...answer.data } : { gridVersion: GRID_VERSION, error: answer.error })

beforeAll(async () => {
  // What a call keeps with the time it was made (a marker, a review note) is kept at the same time by each door.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-10T12:00:00Z') })
  for (const sample of SAMPLES) {
    const made = await grid.exportPlan(text(sample), { format: 'dxf' })
    if (!made.ok) throw new Error(made.error.message)
    dxfOf.set(sample, made.bytes)
  }
}, 120_000)

const folders: string[] = []
afterAll(() => {
  vi.useRealTimers()
  for (const folder of folders) rmSync(folder, { recursive: true, force: true })
})
const folder = (sample: Sample, files: FilesBeside, plan?: string): string => {
  const made = folderWith(sample, files, plan)
  folders.push(made)
  return made
}

describe('every tool, through the library, the tool server and the command', () => {
  it('has a case for every tool that reads or changes a plan, and a library function for each', () => {
    const tools = GRID_TOOLS.map((tool) => tool.name).filter((name) => !NOT_A_PLAN_CALL.has(name))
    expect(Object.keys(CASES).sort()).toEqual([...tools].sort())
    const named = new Set<string>([...Object.values(TOOL_FUNCTIONS), ...Object.values(FOLDER_FUNCTIONS), 'grid_compare', 'grid_diff'])
    // The tools the library named before, in their own shapes (CMD-73), and those it now names.
    const earlier = ['grid_check', 'grid_areas', 'grid_ci', 'grid_merge_rooms', 'grid_split_room', 'grid_add_room', 'grid_rename_room', 'grid_move_room_side', 'grid_change_opening', 'grid_add_opening', 'grid_add_item', 'grid_set', 'grid_move']
    // grid_issue tags a commit of the person's repository, which the library holds none of: `callTool` runs it.
    expect(tools.filter((name) => !named.has(name) && !earlier.includes(name))).toEqual(['grid_issue'])
  })

  for (const tool of GRID_TOOLS.filter((each) => !NOT_A_PLAN_CALL.has(each.name) && each.name !== 'grid_diff')) {
    it(`${tool.name}: the library's answer is the tool's structuredContent and the command's --json`, async () => {
      for (const sample of SAMPLES) {
        const args = argsOf(tool, sample)
        const files = CASES[tool.name]?.files?.(sample) ?? {}
        const library = await libraryAnswer(tool.name, sample, args, files)
        const server = folder(sample, files)
        const served = await overProtocol(server, tool.name, Object.hasOwn(tool.args, 'plan') ? { plan: PLAN_IN_MEMORY, ...args } : args)
        expect(dataOf(library), `${tool.name} on the ${sample}`).toEqual(served)
        // A change leaves the same plan file.
        const after = readFileSync(join(server, PLAN_IN_MEMORY), 'utf8')
        if (library.ok && library.file !== undefined) expect(library.file, `${tool.name}'s plan on the ${sample}`).toEqual(JSON.parse(after))
        else if (library.ok) expect(after).toBe(text(sample))
        const words = commandOf(tool, args)
        if (words === null) continue
        const printed = await commandJson(folder(sample, files), words)
        const told = `grid ${words.slice(0, 2).join(' ')} --json on the ${sample}`
        // A refusal is the same record, its message naming the command's options (--of) for the tool's arguments (of).
        if (Object.hasOwn(served, 'error')) expect((printed['error'] as { code?: unknown } | undefined)?.code, told).toBe((served['error'] as { code: unknown }).code)
        else expect({ gridVersion: served['gridVersion'], ...printed }, told).toEqual(served)
      }
    }, 240_000)
  }

  it('grid_diff: what changed from one version to the next, the same three ways', async () => {
    for (const sample of SAMPLES) {
      const library = await grid.diffPlans(text(sample), renamed(sample))
      const server = folder(sample, {})
      await overProtocol(server, 'grid_mark_start', { plan: PLAN_IN_MEMORY })
      writeFileSync(join(server, PLAN_IN_MEMORY), renamed(sample))
      const served = await overProtocol(server, 'grid_diff', { plan: PLAN_IN_MEMORY })
      expect(dataOf(library)).toEqual(served)
      const command = folder(sample, {})
      await runGrid(['mark', PLAN_IN_MEMORY], { stdout: () => undefined, stderr: () => undefined, stdoutIsTerminal: false, cwd: command })
      writeFileSync(join(command, PLAN_IN_MEMORY), renamed(sample))
      const printed = await commandJson(command, ['diff', PLAN_IN_MEMORY])
      // The command draws its picture only when asked (--picture), and the tool's data describes the one it sends.
      const told = Object.fromEntries(Object.entries(served).filter(([key]) => key !== 'picture'))
      expect({ gridVersion: served['gridVersion'], ...printed }).toEqual(told)
    }
  }, 240_000)

  it('the functions named before, in their own shapes, give the figures and the plan the tools give', async () => {
    for (const sample of SAMPLES) {
      const check = grid.checkPlan(text(sample))
      const checked = await callTool('grid_check', text(sample))
      if (!checked.ok) throw new Error(checked.error.message)
      expect(check.count).toBe(checked.data['count'])
      expect(roundedData({ coverage: check.coverage, limits: check.limits })).toEqual(roundedData({ coverage: checked.data['coverage'], limits: checked.data['limits'] }))
      const areas = grid.planAreas(text(sample))
      const measured = await callTool('grid_areas', text(sample))
      if (!areas.ok || !measured.ok) throw new Error('areas refused')
      const figures = roundedData({ ...areas.areas })
      for (const key of ['floors', 'net', 'grossInternal', 'grossExternal', 'byUse', 'byTenure', 'states']) expect(figures[key], `${key} of the ${sample}`).toEqual(measured.data[key])
      const ci = grid.ciPlan(text(sample))
      const set = await callTool('grid_ci', text(sample))
      if (!ci.ok || !set.ok) throw new Error('ci refused')
      // ciPlan builds no construction set (it stays synchronous and reads no file), so it runs every check but
      // the sheet checks grid_ci runs on the set it builds; the rest agree finding for finding.
      const sheetChecks = new Set(CI_CHECKS.filter((check) => check.sheets === true).map((check) => check.name))
      const setFindings = (set.data['findings'] as { code: string }[]).filter((finding) => !finding.code.startsWith('sheet/'))
      expect(ci.checks).toEqual((set.data['checks'] as string[]).filter((name) => !sheetChecks.has(name)))
      expect(ci.findings).toEqual(setFindings)
      expect(ci.fails).toBe(ci.findings.filter((finding) => finding['severity'] === 'fail').length)
      expect(ci.pass).toBe(ci.fails === 0)
      // A change made by the function and by its tool leaves the same plan.
      const renamedHere = grid.renameRoom(text(sample), { room: 'kitchen', name: 'Cook' })
      const renamedByTool = await callTool('grid_rename_room', text(sample), { room: 'kitchen', name: 'Cook' })
      if (!renamedHere.ok || !renamedByTool.ok) throw new Error('rename refused')
      expect(renamedHere.file).toEqual(renamedByTool.file)
      const moved = grid.moveRoomSide(text(sample), { room: 'kitchen', side: 'north', by: 0.3 })
      const movedByTool = await callTool('grid_move_room_side', text(sample), { room: 'kitchen', side: 'north', by: 0.3 })
      expect(moved.ok).toBe(movedByTool.ok)
      if (moved.ok && movedByTool.ok) expect(moved.file).toEqual(movedByTool.file)
    }
  }, 240_000)
})

describe('known answers', () => {
  it('exportPlan gives the bytes grid export --format dxf writes for the sample house', async () => {
    const epoch = process.env['SOURCE_DATE_EPOCH']
    process.env['SOURCE_DATE_EPOCH'] = '1767225600'
    try {
      const made = await grid.exportPlan(text('house'), { format: 'dxf' })
      if (!made.ok) throw new Error(made.error.message)
      expect(made.name).toBe('exports/plan.dxf')
      const command = folder('house', {})
      const code = await runGrid(['export', PLAN_IN_MEMORY, '--format', 'dxf', '--out', 'house.dxf'], { stdout: () => undefined, stderr: () => undefined, stdoutIsTerminal: false, cwd: command })
      expect(code).toBe(0)
      const written = new Uint8Array(readFileSync(join(command, 'house.dxf')))
      expect(made.bytes.length).toBeGreaterThan(10_000)
      expect(Buffer.from(made.bytes).equals(Buffer.from(written))).toBe(true)
    } finally {
      if (epoch === undefined) delete process.env['SOURCE_DATE_EPOCH']
      else process.env['SOURCE_DATE_EPOCH'] = epoch
    }
  }, 120_000)

  it('diffPlans names the one room moved 2.40 m east, and nothing else', async () => {
    const before = grid.compileRooms('room living "Living room" living 4 x 3 at 0,0\nroom bed "Bedroom" bedroom 3 x 3 at 10,0')
    const after = grid.compileRooms('room living "Living room" living 4 x 3 at 0,0\nroom bed "Bedroom" bedroom 3 x 3 at 12.4,0')
    if (!before.ok || !after.ok) throw new Error('rooms text refused')
    const diff = await grid.diffPlans(before.file, after.file)
    if (!diff.ok) throw new Error(diff.error.message)
    const rooms = diff.data['rooms'] as { room: string; status: string; moved: number | null; by: number[] | null }[]
    expect(rooms.filter((room) => room.status !== 'unchanged').map(({ room, status, moved, by }) => ({ room, status, moved, by }))).toEqual([{ room: 'bed', status: 'moved', moved: 2.4, by: [2.4, 0] }])
    expect(diff.text).toContain('"Bedroom" moved 2.40 m east')
  }, 120_000)

  it('a change gives back the plan to keep and leaves the plan given as it was', async () => {
    const given = JSON.parse(text('flat')) as Record<string, unknown>
    const kept = JSON.stringify(given)
    const done = await grid.setPlan(given, { name: 'Flat 2' })
    if (!done.ok) throw new Error(done.error.message)
    expect(done.file?.['name']).toBe('Flat 2')
    expect(JSON.stringify(given)).toBe(kept)
    // A reading changes nothing, and refuses an id the plan does not have with the record the tool server gives.
    const found = await grid.findInPlan(done.file!, { kind: ['door'] })
    expect(found.ok && found.file === undefined).toBe(true)
    expect(found.ok && found.data['count']).toBe(7)
    const refused = await grid.measurePlan(done.file!, { what: 'room', room: 'garage' })
    expect(refused.ok).toBe(false)
    if (!refused.ok) expect(refused.error.code).toBe('call/not-in-plan')
  }, 120_000)
})
