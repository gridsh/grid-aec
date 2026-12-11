import { readFileSync, writeFileSync } from 'fs'
import { join, resolve } from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import { runGrid } from '../main'
import { bench, type Bench } from '../../mcp/__tests__/replay/harness'

/**
 * Writing a plan rooms first (WRT-2) through `grid_write_rooms`: the walls worked out;
 * `grid_describe as=rooms` reads it back; a write that would lose a change made some other way is
 * refused with the difference. The project is started by `grid init` and read by `grid check`,
 * which stay commands.
 */

const FLAT = readFileSync(resolve(__dirname, '../../../../floorplan/fixtures/rooms/flat.rooms'), 'utf8')
const made: Bench[] = []
afterAll(() => {
  for (const b of made) b.close()
})

async function grid(dir: string, ...args: string[]): Promise<{ status: number; out: string; err: string }> {
  let out = ''
  let err = ''
  const status = await runGrid(args, {
    stdout: (data) => (out += typeof data === 'string' ? data : Buffer.from(data).toString('utf8')),
    stderr: (text) => (err += text),
    stdoutIsTerminal: false,
    cwd: dir,
  })
  return { status, out, err }
}

/** A project started by `grid init`, with its starter plan, to call the tools on. */
async function project(): Promise<Bench> {
  const b = bench({}, false)
  made.push(b)
  expect((await grid(b.folder, 'init')).status).toBe(0)
  return b
}

interface PlanFile {
  walls: Array<{ height: number }>
  rooms: Array<{ id: string; boundary: string[] }>
  written?: unknown
  projectId?: unknown
}

const planOf = (b: Bench): PlanFile => JSON.parse(readFileSync(join(b.folder, 'plan.json'), 'utf8')) as PlanFile
const saveAs = (b: Bench, plan: PlanFile): void => writeFileSync(join(b.folder, 'plan.json'), JSON.stringify(plan, null, 2))
const write = (b: Bench, rooms: string, extra: Record<string, unknown> = {}) => b.call('grid_write_rooms', { plan: 'plan.json', rooms, ...extra })
const readBack = (b: Bench) => b.call('grid_describe', { plan: 'plan.json', as: 'rooms' })

describe('grid_write_rooms', () => {
  it('writes the project plan from rooms text over the starter plan, and says what it worked out', async () => {
    const b = await project()
    const ran = await write(b, FLAT)
    expect(ran.isError, ran.text).toBe(false)
    expect(ran.text).toMatch(/^Wrote plan\.json from rooms text/)
    expect(ran.text).toContain('1 floor, 6 rooms; 9 walls and their kinds worked out; 13 openings placed')
    expect(ran.text).toContain('Sizes are to the inside faces unless a room says otherwise (the default).')
    const plan = planOf(b)
    expect(plan.rooms.map((r) => r.id)).toEqual(['living', 'kitchen', 'bed1', 'hall', 'bath', 'bed2'])
    expect(plan.written).toMatchObject({ from: 'rooms' })
    // grid init's project id is kept: rooms text does not hold it.
    expect(typeof plan.projectId).toBe('string')
    expect((await grid(b.folder, 'check', '--json')).out).not.toContain('derived-edited')
    // Written again, nothing has changed in between: written again.
    expect((await write(b, FLAT)).text).toContain('is the same building as the plan before')
  })

  it('refuses to write over a change made some other way, with the difference, and writes nothing', async () => {
    const b = await project()
    await write(b, FLAT)
    const plan = planOf(b)
    plan.walls[0]!.height = 3
    saveAs(b, plan)
    const before = readFileSync(join(b.folder, 'plan.json'), 'utf8')
    const ran = await write(b, FLAT)
    expect(ran.isError).toBe(true)
    expect(ran.text.trim().split('\n')).toHaveLength(1)
    expect(ran.text).toMatch(/^plan\.json was changed since Grid last wrote it from rooms text/)
    // The difference names the wall height the write would undo (lab AB-2).
    expect(ran.text).toContain('1 wall another height (3.00 → 2.60 m)')
    expect(readFileSync(join(b.folder, 'plan.json'), 'utf8')).toBe(before)
    // replace=true writes over it.
    expect((await write(b, FLAT, { replace: true })).isError).toBe(false)
  })

  it('reads the plan back as rooms text that writes it again, the change kept', async () => {
    const b = await project()
    await write(b, FLAT)
    const plan = planOf(b)
    plan.walls[0]!.height = 3
    saveAs(b, plan)
    const back = await readBack(b)
    expect(back.isError).toBe(false)
    expect(back.text).toMatch(/^based on [0-9a-f]{16}$/m)
    expect(back.text).toContain('height 3')
    const ran = await write(b, back.text)
    expect(ran.isError, ran.text).toBe(false)
    expect(ran.text).toContain('is the same building as the plan before: every wall, opening and room is where it was.')
    expect(planOf(b).walls[0]!.height).toBe(3)
    // Read back from that version, it is refused once the plan changed again.
    const again = planOf(b)
    again.walls[1]!.height = 2.4
    saveAs(b, again)
    const stale = await write(b, back.text)
    expect(stale.isError).toBe(true)
    expect(stale.text).toMatch(/^This rooms text was read from another version of plan\.json/)
  })

  it('names a change of wall height in the comparison (lab AB-2)', async () => {
    const b = await project()
    await write(b, FLAT)
    const higher = (await readBack(b)).text.replace('height 2.6', 'height 2.7')
    const ran = await write(b, higher)
    expect(ran.isError, ran.text).toBe(false)
    expect(ran.text).toContain('but 9 walls another height (2.60 → 2.70 m)')
  })

  describe('floors the rooms text does not mention', () => {
    const OUTLINE = '[[0,0],[6,0],[6,5],[0,5]]'
    const THREE = [
      'plan "Block"',
      'walls outside 0.3 inside 0.1 height 2.7',
      'floor ground "Ground floor" level 0',
      `raw floor {"homes": 4, "parking": 2, "outline": ${OUTLINE}}`,
      'room living "Living" living 4 x 4 at 0.15,0.15',
      'floor first "First floor" level 1',
      `raw floor {"homes": 6, "outline": ${OUTLINE}}`,
      'room bed "Bed" bedroom 4 x 4 at 0.15,0.15',
      'floor second "Second floor" level 2',
      'room study "Study" office 4 x 4 at 0.15,0.15',
      '',
    ].join('\n')
    const ONE = 'plan "Block"\nwalls outside 0.3 inside 0.1 height 2.7\nfloor ground "Ground floor" level 0\nroom living "Living" living 4 x 4 at 0.15,0.15\n'

    async function block(): Promise<Bench> {
      const b = await project()
      const wrote = await write(b, THREE)
      expect(wrote.isError, wrote.text).toBe(false)
      return b
    }

    it('refuses to drop floors, naming each with what stands on it, and writes nothing', async () => {
      const b = await block()
      const before = readFileSync(join(b.folder, 'plan.json'), 'utf8')
      const ran = await write(b, ONE)
      expect(ran.isError).toBe(true)
      expect(ran.text.trim().split('\n')).toHaveLength(1)
      expect(ran.text).toContain('has 2 floors this rooms text does not mention')
      expect(ran.text).toContain('First floor (first): 1 room, an outline, 6 homes')
      expect(ran.text).toContain('Second floor (second): 1 room')
      expect(ran.text).toContain('replace=true')
      expect(ran.text).not.toContain('Ground floor')
      expect(readFileSync(join(b.folder, 'plan.json'), 'utf8')).toBe(before)
    })

    it('drops them with replace=true and says which, in the answer', async () => {
      const b = await block()
      const ran = await write(b, ONE, { replace: true })
      expect(ran.isError, ran.text).toBe(false)
      expect(ran.text).toContain('Floors dropped, as asked: First floor (first)')
      expect(ran.text).toContain('Second floor (second)')
    })

    it('writes the whole plan read back, which keeps every floor', async () => {
      const b = await block()
      const back = await readBack(b)
      const ran = await write(b, back.text)
      expect(ran.isError, ran.text).toBe(false)
      expect(ran.text).not.toContain('Floors dropped')
    })

    it('refuses rooms text with no rooms, with and without replace', async () => {
      const b = await project()
      await write(b, FLAT)
      const empty = 'plan "Nothing"\nwalls outside 0.3 inside 0.1 height 2.7\n'
      const before = readFileSync(join(b.folder, 'plan.json'), 'utf8')
      for (const extra of [{}, { replace: true }]) {
        const ran = await write(b, empty, extra)
        expect(ran.isError).toBe(true)
        expect(ran.text).toContain('it has no rooms, so it would write an empty plan')
        expect(readFileSync(join(b.folder, 'plan.json'), 'utf8')).toBe(before)
      }
    })
  })

  it('counts the floors, rooms and area of a text written wholly raw, and says they are all raw (WRT-71)', async () => {
    const b = await project()
    // Two floors of one 6 x 4 m room each, every part in Grid's own JSON, as a read-back gives a floor it cannot write as rooms.
    const floor = (id: string): string[] => [
      `raw wall {"id": "${id}-s", "start": [-0.1, -0.1], "end": [6.1, -0.1], "thickness": 0.2, "height": 2.4, "kind": "exterior", "floor": "${id}"}`,
      `raw wall {"id": "${id}-e", "start": [6.1, -0.1], "end": [6.1, 4.1], "thickness": 0.2, "height": 2.4, "kind": "exterior", "floor": "${id}"}`,
      `raw wall {"id": "${id}-n", "start": [6.1, 4.1], "end": [-0.1, 4.1], "thickness": 0.2, "height": 2.4, "kind": "exterior", "floor": "${id}"}`,
      `raw wall {"id": "${id}-w", "start": [-0.1, 4.1], "end": [-0.1, -0.1], "thickness": 0.2, "height": 2.4, "kind": "exterior", "floor": "${id}"}`,
      `raw room {"id": "${id}-room", "name": "Room", "boundary": ["${id}-s", "${id}-e", "${id}-n", "${id}-w"], "floor": "${id}", "use": "living"}`,
    ]
    const text = ['walls outside 0.2 inside 0.1 height 2.4', 'floor ground "Ground floor" level 0', ...floor('ground'), 'floor upper "Upper floor" level 1 elevation 2.4', ...floor('upper'), ''].join('\n')
    const ran = await write(b, text)
    expect(ran.isError, ran.text).toBe(false)
    expect(ran.text).toContain('2 floors, 2 rooms (all written raw); 0 walls and their kinds worked out; 0 openings placed; 48.00 m² inside in all.')
    expect(ran.text).toContain('Written raw and kept as written: walls 8, rooms 2, openings 0.')
    expect(planOf(b).rooms.map((r) => r.id)).toEqual(['ground-room', 'upper-room'])
  })

  it('refuses rooms that overlap in one line naming both, and leaves the plan as it was', async () => {
    const b = await project()
    const before = readFileSync(join(b.folder, 'plan.json'), 'utf8')
    const ran = await write(b, 'walls outside 0.3 inside 0.1 height 2.7\nroom living "Living" living 4 x 4\nroom bed "Bed" bedroom 3 x 4 at 3.6,0\n')
    expect(ran.isError).toBe(true)
    expect(ran.text.trim().split('\n')).toHaveLength(1)
    expect(ran.text).toContain("rooms/overlap: Rooms 'living' (line 2) and 'bed' (line 3) overlap")
    expect(readFileSync(join(b.folder, 'plan.json'), 'utf8')).toBe(before)
  })

  it('refuses a room boundary edited by hand, with its own code', async () => {
    const b = await project()
    await write(b, FLAT)
    const plan = planOf(b)
    plan.rooms[3]!.boundary.reverse()
    saveAs(b, plan)
    const check = JSON.parse((await grid(b.folder, 'check', '--json')).out)
    expect(JSON.stringify(check)).toContain('room/derived-edited')
  })

  it('refuses a plan given as the rooms file, writing nothing', async () => {
    const b = await project()
    const before = readFileSync(join(b.folder, 'plan.json'), 'utf8')
    const ran = await b.call('grid_write_rooms', { plan: 'plan.json', roomsFile: 'plan.json' })
    expect(ran.isError).toBe(true)
    expect(ran.text).toContain("Line 1: '{' is not a word this way of writing knows")
    expect(readFileSync(join(b.folder, 'plan.json'), 'utf8')).toBe(before)
  })

  it('reminds the first write over the starter plan that no brief is kept, in one line, and writes it (BRF-1)', async () => {
    const b = await project()
    const first = await write(b, FLAT)
    expect(first.isError, first.text).toBe(false)
    expect(first.text.split('\n').filter((line) => line.startsWith('No brief is kept beside this plan ("plan.brief.json")'))).toHaveLength(1)
    expect(planOf(b).written).toMatchObject({ from: 'rooms' })
    const again = await write(b, FLAT)
    expect(again.text).not.toContain('No brief is kept')
  })

  it('says each line of the brief beside the plan after the write, and after an edit (BRF-1)', async () => {
    const b = await project()
    writeFileSync(join(b.folder, 'plan.brief.json'), JSON.stringify({ version: '1', rooms: [{ name: 'Bathroom', area: 4.5, level: 'must', source: 'given', quote: 'a bathroom of 4.5' }] }))
    const ran = await write(b, FLAT)
    expect(ran.isError, ran.text).toBe(false)
    expect(ran.text).not.toContain('No brief is kept')
    expect(ran.text).toMatch(/(met|missed) \(must\): "Bathroom" area asked 4\.5, drawn \d+\.\d\d m²\./)
    const edit = await b.call('grid_rename_room', { plan: 'plan.json', room: 'bed1', name: 'Main bedroom' })
    expect(edit.isError, edit.text).toBe(false)
    expect(edit.text).toMatch(/"Bathroom" area asked 4\.5, drawn \d+\.\d\d m²\./)
  })

  it('keeps a wall height the text did not state out of the plan file, so the check names no field of its own (found with BRF-6)', async () => {
    const b = await project()
    expect((await write(b, 'room a "A" - 3 x 3\nroom b "B" - 3 x 3 east of a\n')).isError).toBe(false)
    const walls = (JSON.parse(readFileSync(join(b.folder, 'plan.json'), 'utf8')) as { walls: Array<Record<string, unknown>> }).walls
    expect(walls.filter((w) => 'unstated' in w || 'height' in w)).toEqual([])
    const check = await grid(b.folder, 'check', '--json')
    expect(check.out).not.toContain('plan/unknown-field')
  })
})
