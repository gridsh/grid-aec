/**
 * CMD-149: the command line keeps what a model cannot work out on its own. `grid --help` lists
 * exactly the kept commands; each command that left is refused with the usage code and one line
 * naming the library function and the tool that do its work now; and each of those operations
 * is reachable: its function, run on the sample house, gives the answer the command printed.
 */
import { mkdtempSync, readFileSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import * as grid from '../../api'
import { EXIT_USAGE, runGrid } from '../main'
import { isMovedCommand, MOVED_COMMANDS } from '../moved'

const samples = resolve(__dirname, '../../../../../docs/samples')
const house = JSON.parse(readFileSync(join(samples, 'house.json'), 'utf8')) as Record<string, unknown>
const houseRooms = readFileSync(join(samples, 'house.rooms'), 'utf8')

const folders: string[] = []
afterAll(() => folders.forEach((folder) => rmSync(folder, { recursive: true, force: true })))

async function run(...args: string[]): Promise<{ code: number; out: string; err: string }> {
  const folder = mkdtempSync(join(tmpdir(), 'grid-moved-'))
  folders.push(folder)
  let out = ''
  let err = ''
  const code = await runGrid(args, { stdout: (data) => { out += typeof data === 'string' ? data : '' }, stderr: (text) => { err += text }, stdoutIsTerminal: false, cwd: folder })
  return { code, out, err }
}

/** What the answer holds, or the failure when it was refused. */
function answered<T extends { readonly ok: boolean }>(answer: T): Extract<T, { ok: true }> {
  if (!answer.ok) throw new Error(`refused: ${JSON.stringify(answer)}`)
  return answer as Extract<T, { ok: true }>
}

describe('grid --help', () => {
  it('lists exactly the kept commands, and leaves out what git and the issue tag run', async () => {
    const { code, out } = await run('--help')
    expect(code).toBe(0)
    const listed = out.split('\n').filter((line) => /^ {2}[a-z]/.test(line)).map((line) => line.trim().split(/\s+/)[0])
    expect(listed).toEqual(['init', 'ci', 'check', 'areas', 'schedule', 'takeoff', 'part', 'figures', 'diff', 'sheet', 'compose', 'seats', 'preview', 'mcp'])
  })
})

describe('a command that left the command line', () => {
  it('grid write plan.json exits with the usage code and names compileRooms and grid_write_rooms', async () => {
    const { code, err, out } = await run('write', 'plan.json')
    expect(code).toBe(EXIT_USAGE)
    expect(out).toBe('')
    expect(err).toContain('compileRooms')
    expect(err).toContain('grid_write_rooms')
  })

  it.each(Object.keys(MOVED_COMMANDS))('grid %s exits 2 with one line saying where it went', async (name) => {
    expect(isMovedCommand(name)).toBe(true)
    const { code, err } = await run(name)
    expect(code).toBe(EXIT_USAGE)
    expect(err.trim().split('\n')).toHaveLength(1)
    const moved: { fn: string; tool: string } = MOVED_COMMANDS[name as keyof typeof MOVED_COMMANDS]
    expect(err).toMatch(name === 'occupancy' ? /grid seats/ : name === 'serve' ? /grid mcp/ : new RegExp(moved.tool.split(' ')[0]!))
  })

  it('grid export plan.json --format glb still says where export went', async () => {
    const { code, err } = await run('export', 'plan.json', '--format', 'glb')
    expect(code).toBe(EXIT_USAGE)
    expect(err.trim().split('\n')).toHaveLength(1)
    expect(err).toContain('exportPlan')
    expect(err).toContain('grid_export')
  })

  it('names the edit verbs\' functions, not a verb', async () => {
    const { err } = await run('edit', 'rename')
    expect(err).toContain('renameRoom')
    expect(err).toContain('grid_rename_room')
  })
})

describe('grid export asked for a DXF or an IFC (CMD-155)', () => {
  const NOT_WRITTEN = 'Grid does not write DXF or IFC files: it writes PDF sheets, SVG, GLB, OBJ, USDZ, JSON and GeoJSON.'

  it.each([
    [['--format', 'dxf']],
    [['--format', 'ifc']],
    [['--format=dxf']],
  ])('grid export plan.json %j exits with the usage code and says what Grid writes', async (format) => {
    const { code, err, out } = await run('export', 'plan.json', ...format)
    expect(code).toBe(EXIT_USAGE)
    expect(out).toBe('')
    expect(err).toContain(NOT_WRITTEN)
    expect(err).not.toContain('grid_export')
  })
})

describe('every removed command is reachable from the library, on the sample house', () => {
  it('write: compileRooms writes the house from its rooms text, a kitchen of 14.28 m2 (4.2 x 3.4)', () => {
    const written = answered(grid.compileRooms(houseRooms))
    const kitchen = written.plan.rooms.find((room) => room.id === 'kitchen')
    expect(kitchen).toBeDefined()
    const areas = answered(grid.readPlan(written.file))
    // Eleven room lines, and the stair is a room on each of the two floors it joins.
    expect(areas.plan.rooms.length).toBe(12)
  })

  it('describe: describePlan says the plan in words: 2 floors, 12 rooms, 119.86 m2 inside', async () => {
    const line = answered(await grid.describePlan(house, { length: 'line' }))
    expect(line.text).toContain('PLAN 2 floors, 12 rooms')
    expect(line.text).toContain('119.86 m2 inside')
    const described = answered(await grid.describePlan(house, { length: 'rooms' }))
    expect(described.text).toContain('Kitchen and dining')
    expect(described.text).toContain('Bedroom 1')
  })

  it('measure: measurePlan gives the kitchen 14.28 m2, 4.2 m by 3.4 m inside', async () => {
    const measured = answered(await grid.measurePlan(house, { what: 'room', room: 'kitchen' }))
    expect(JSON.stringify(measured.data)).toContain('14.28')
  })

  it('count: countPlan counts the doors by floor, ten in all (six down, four up)', async () => {
    const counted = answered(await grid.countPlan(house, { kind: ['door'] }))
    expect((counted.data['total'] as { count: number }).count).toBe(10)
  })

  it('find: findInPlan finds the eight windows by id', async () => {
    const found = answered(await grid.findInPlan(house, { kind: ['window'] }))
    expect([...(found.data['ids'] as string[])].sort()).toEqual(['w-bath', 'w-bed1', 'w-bed2', 'w-kitchen', 'w-living', 'w-living2', 'w-study', 'w-wc'])
  })

  it('fields: planFields lists the fields a room has, area among them', async () => {
    const fields = answered(await grid.planFields(house, { kind: ['room'] }))
    expect(fields.data['kinds']).toEqual([{ kind: 'room', count: 12 }])
    expect((fields.data['fields'] as { name: string }[]).map((field) => field.name)).toContain('area')
  })

  it('compare: comparePlans says a plan is the same building as itself', async () => {
    const compared = answered(await grid.comparePlans([house, house]))
    const [first] = compared.data['comparisons'] as { likeness: string; rooms: { name: string; before: number; after: number }[] }[]
    expect(first!.likeness).toBe('same')
    expect(first!.rooms.find((room) => room.name === 'Kitchen and dining')).toMatchObject({ before: 14.28, after: 14.28 })
  })

  it('brief: writeBrief with no brief sent reads the brief beside the plan, none here', async () => {
    const read = answered(await grid.writeBrief(house))
    expect(read.written).toEqual({})
    expect(read.data['lines']).toEqual([])
  })

  it('draw: drawPlan draws the ground floor as an SVG', async () => {
    const drawn = answered(await grid.drawPlan(house, { kind: 'plan', format: 'svg' }))
    expect(new TextDecoder().decode(drawn.bytes).startsWith('<svg')).toBe(true)
  })

  it('export: exportPlan writes the house as a GLB, a binary glTF', async () => {
    const made = answered(await grid.exportPlan(house, { format: 'glb' }))
    expect(new TextDecoder().decode(made.bytes.slice(0, 4))).toBe('glTF')
  })

  it('tidy: tidyPlan lists no fault where the house\'s walls meet', async () => {
    const tidy = answered(await grid.tidyPlan(house))
    expect(tidy.data['faults']).toEqual([])
    expect(tidy.text.trim()).toBe('Wall faults: none found where walls meet.')
  })

  it('copy: copyPlan keeps the house as it was, to start another option from', async () => {
    const copied = answered(await grid.copyPlan(house, { out: 'option-b.json', name: 'Option B' }))
    expect(Object.keys(copied.written)).toContain('option-b.json')
    expect(new TextDecoder().decode(copied.written['option-b.json'])).toContain('Option B')
  })

  it('mark: markStart keeps the plan as it is under the name start', async () => {
    const marked = answered(await grid.markStart(house))
    expect(Object.keys(marked.written).some((file) => file.endsWith('.markers.json'))).toBe(true)
  })

  it('edit: renameRoom is the verb rename, and the kitchen is called Cook after it', () => {
    const changed = answered(grid.renameRoom(house, { room: 'kitchen', name: 'Cook' }))
    expect(JSON.stringify(changed.file)).toContain('Cook')
  })

  it('serve and batch: callTool runs any tool by its name, in memory', async () => {
    const answer = answered(await grid.callTool('grid_areas', house, {}))
    expect(JSON.stringify(answer.data)).toContain('19.32')
  })
})
