/**
 * CMD-86: a plan compared with a DXF or IFC drawing. The drawings are Grid's own exports of plans
 * written here, and the invented survey of `drawing/__tests__/drawings.ts`.
 */
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import { runGrid } from '../../command/main'
import { bench } from '../../mcp/__tests__/replay/harness'
import { compileRoomsText } from '@ongrid/floorplan/rooms'
import { exportPlan } from '@ongrid/floorplan/export'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { readDxf } from '../../drawing/dxf'
import { readIfc } from '../../drawing/ifc'
import { roomsTextOf } from '../../drawing/toRooms'
import { smallIfc, surveyFlat } from '../../drawing/__tests__/drawings'
import { againstLines, compareWithDrawing } from '../against'
import { callIn, writeRoomsFile } from './inFolder'

const FLAT = [
  'walls outside 0.3 inside 0.1 height 2.6',
  'room living "Living room" living 4.4 x 4.2 at 0,0',
  'room kitchen "Kitchen" kitchen 4.4 x 3.0 north of living',
  'room hall "Hall" corridor 1.3 x * east of living until kitchen',
  'door d1 between hall and living, 0.1 from south, 0.8 wide, opens into living',
  'door front in hall north, centred, 0.9 wide, opens in, hinged east',
  'window w1 in living south, centred, 1.8 wide, sill 0.6, height 1.5',
  'opening o1 between living and kitchen, 0.5 from west, 1.0 wide',
]

const planOf = (lines: readonly string[]): FloorPlan => {
  const done = compileRoomsText(lines.join('\n'))
  expect(done.problems).toEqual([])
  return parseFloorPlan(done.plan)
}
const NOW = { projectId: 'p', projectName: 'p', now: new Date(0) }
const dxfOf = (plan: FloorPlan): string => exportPlan(plan, 'dxf', NOW).data as string
const ifcOf = (plan: FloorPlan): string => exportPlan(plan, 'ifc', NOW).data as string

describe('a plan compared with its own drawing', () => {
  const plan = planOf(FLAT)

  it('agrees with its DXF', () => {
    const c = compareWithDrawing(plan, readDxf(dxfOf(plan)))
    expect(c.differences.map((d) => d.text)).toEqual([])
    expect(c.alike).toEqual({ rooms: 3, walls: c.counted.plan.walls, openings: 4 })
    expect(c.elsewhere).toBe(false)
  })

  it('agrees with its IFC', () => {
    const c = compareWithDrawing(plan, readIfc(ifcOf(plan)))
    expect(c.differences.map((d) => d.text)).toEqual([])
    expect(c.alike.rooms).toBe(3)
    expect(c.alike.openings).toBe(4)
  })

  it('agrees with the survey it was written from', () => {
    const drawing = readDxf(surveyFlat())
    const written = parseFloorPlan(roomsTextOf(drawing, 'survey.dxf').result.plan!)
    const c = compareWithDrawing(written, drawing)
    expect(c.differences.map((d) => d.text)).toEqual([])
    expect(c.alike.rooms).toBe(3)
  })

  it('pairs each storey of an IFC with its floor', () => {
    const drawing = readIfc(smallIfc())
    const written = parseFloorPlan(roomsTextOf(drawing, 'office.ifc').result.plan!)
    const c = compareWithDrawing(written, drawing)
    expect(c.floors.map((f) => [f.floor, f.storeyName])).toEqual([['ground-floor', 'Ground floor'], ['first-floor', 'First floor']])
    expect(c.differences.map((d) => d.text)).toEqual([])
  })
})

describe('a plan that differs from the drawing', () => {
  const drawn = planOf(FLAT)
  const changed = planOf(FLAT.map((l) =>
    l.startsWith('door d1') ? 'door d1 between hall and living, 0.3 from south, 0.9 wide, opens into living'
    : l.startsWith('room kitchen') ? 'room kitchen "Kitchen" kitchen 4.4 x 3.2 north of living'
    : l.startsWith('window w1') ? 'room store "Store" storage 1.0 x 1.0 at 20,20'
    : l))
  const c = compareWithDrawing(changed, readDxf(dxfOf(drawn)))
  const texts = c.differences.map((d) => d.text)

  it('finds the room grown, named in its own words, with both areas', () => {
    const kitchen = c.differences.find((d) => d.part === 'room' && d.id === 'kitchen')
    expect(kitchen?.status).toBe('differs')
    expect(kitchen?.by).toBeCloseTo(0.2, 3)
    expect(kitchen?.text).toMatch(/^Kitchen \(kitchen\): its outline is up to 0\.20 m from the drawing's/)
    expect(c.differences.find((d) => d.id === 'store')?.status).toBe('plan')
  })

  it('finds the wall moved, by how far and which way', () => {
    const moved = c.differences.filter((d) => d.part === 'wall' && d.status === 'differs' && /stands 0\.20 m north/.test(d.text))
    expect(moved.length).toBeGreaterThan(0)
    expect(moved[0]!.text).toMatch(/^The outside wall of Kitchen \(.+\) stands 0\.20 m north of where the drawing has it\.$/)
  })

  it('finds the door moved and widened, and the window only in the drawing', () => {
    const door = c.differences.find((d) => d.id === 'd1')
    expect(door?.text).toBe('The door between Living room and Hall (d1): it stands 0.25 m north of where the drawing has it, along its wall; 0.90 m wide in the plan, 0.80 m as drawn.')
    const window = c.differences.find((d) => d.part === 'opening' && d.status === 'drawing')
    expect(window?.text).toMatch(/^A window 1\.80 m wide in the drawing, at \(.+\), is not in the plan: it stands in the outside wall of Living room/)
    expect(texts.join('\n')).toMatchSnapshot()
  })

  it('says nothing that differs by less than within', () => {
    const wide = compareWithDrawing(changed, readDxf(dxfOf(drawn)), { within: 0.5 })
    expect(wide.differences.some((d) => d.id === 'kitchen')).toBe(false)
    expect(wide.differences.find((d) => d.id === 'd1')).toBeUndefined()
  })

  it('numbers each difference and words the whole answer', () => {
    expect(c.differences.map((d) => d.n)).toEqual(c.differences.map((_, i) => i + 1))
    const lines = againstLines(c, 'plan.json', 'drawn.dxf', readDxf(dxfOf(drawn)))
    expect(lines[0]).toBe('Compared plan.json with drawn.dxf (DXF, in metres), floor "ground", to within 0.02 m.')
    expect(lines.some((l) => l.startsWith('  1. '))).toBe(true)
  })
})

describe('a drawing with a wall the plan lacks', () => {
  it('finds the wall and the room of the drawing, in room words', () => {
    const split = FLAT.map((l) => (l.startsWith('room kitchen') ? 'room kitchen "Kitchen" kitchen 2.15 x 3.0 north of living align west\nroom pantry "Pantry" storage 2.15 x 3.0 east of kitchen' : l))
    const c = compareWithDrawing(planOf(FLAT), readDxf(dxfOf(planOf(split))))
    expect(c.differences.find((d) => d.part === 'room' && d.status === 'drawing')?.text).toMatch(/^The room "Pantry" of the drawing, .* is not in the plan: it lies in Kitchen \(kitchen\)\.$/)
    expect(c.differences.find((d) => d.part === 'wall' && d.status === 'drawing')?.text).toMatch(/^A wall of the drawing, (2\.9\d|3\.00) m long and 0\.10 m thick, .* is not in the plan: it stands in Kitchen \(kitchen\)\.$/)
  })
})

describe('a drawing drawn elsewhere', () => {
  it('says that nothing lies where the plan has it', () => {
    const far = FLAT.map((l) => l.replace('at 0,0', 'at 200,200'))
    const c = compareWithDrawing(planOf(FLAT), readDxf(dxfOf(planOf(far))))
    expect(c.elsewhere).toBe(true)
    expect(c.notes.some((n) => n.startsWith('Nothing of the drawing lies where the plan has a part'))).toBe(true)
  })
})

describe('grid diff --against and grid_diff_drawing, on a survey written from its drawing', () => {
  const made: string[] = []
  afterAll(() => {
    for (const dir of made) rmSync(dir, { recursive: true, force: true })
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
  it('agrees with the drawing it was written from, and finds the drafter\'s change in the changed one', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'grid-against-'))
    made.push(dir)
    expect((await grid(dir, 'init')).status).toBe(0)
    writeFileSync(join(dir, 'survey.dxf'), surveyFlat())
    expect((await callIn(dir, 'grid_write_rooms', { from: 'survey.dxf' })).isError).toBe(false)
    const same = await grid(dir, 'diff', '--against', 'survey.dxf')
    expect(same.err).toBe('')
    expect(same.status).toBe(0)
    expect(same.out).toContain('Compared plan.json with survey.dxf (DXF, in millimetres), floor "ground", to within 0.02 m.')
    expect(same.out).toContain('The plan and the drawing agree to within 0.02 m: 3 rooms,')

    // The plan's kitchen grown 0.2 m: the plan written from its rooms text, changed.
    const text = readFileSync(join(dir, 'plan.rooms'), 'utf8').replace('room kitchen "Kitchen" kitchen polygon 6.9,0.3 6.9,4.3 4.4,4.3 4.4,0.3', 'room kitchen "Kitchen" kitchen polygon 6.9,0.3 6.9,4.5 4.4,4.5 4.4,0.3')
    writeFileSync(join(dir, 'changed.rooms'), text)
    expect((await writeRoomsFile(dir, 'changed.rooms', { plan: 'changed.json' })).isError).toBe(false)
    const run = await grid(dir, 'diff', 'changed.json', '--against', 'survey.dxf', '--picture', 'against.png')
    expect(run.err).toBe('')
    expect(run.status).toBe(0)
    expect(run.out).toMatch(/Kitchen \(kitchen\): its outline is up to 0\.20 m from the drawing's/)
    expect(run.out).toMatch(/Wrote the picture of floor "ground" to against\.png/)
    expect(existsSync(join(dir, 'against.png'))).toBe(true)
    const json = JSON.parse((await grid(dir, 'diff', 'changed.json', '--against', 'survey.dxf', '--json')).out) as { agree: boolean; differences: { id: string | null; part: string }[] }
    expect(json.agree).toBe(false)
    expect(json.differences.some((d) => d.part === 'room' && d.id === 'kitchen')).toBe(true)
    // Wider than the change, it agrees.
    expect((await grid(dir, 'diff', 'changed.json', '--against', 'survey.dxf', '--within', '0.3')).out).toContain('The plan and the drawing agree to within 0.30 m')
  })

  it('refuses what is no drawing, an earlier version beside it, and a within that is no distance', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'grid-against-'))
    made.push(dir)
    expect((await grid(dir, 'init')).status).toBe(0)
    writeFileSync(join(dir, 'survey.dxf'), surveyFlat())
    expect((await callIn(dir, 'grid_write_rooms', { from: 'survey.dxf' })).isError).toBe(false)
    // CMD-84: a file that is no .dxf or .ifc is another plan file, compared as a marker is.
    expect((await grid(dir, 'diff', '--against', 'plan.json')).status).toBe(0)
    expect((await grid(dir, 'diff', '--against', 'survey.dxf', '--since', 'start')).err).toContain('--since names an earlier version of the plan')
    expect((await grid(dir, 'diff', '--against', 'survey.dxf', '--within', 'far')).err).toContain('--within is a distance in metres')
    expect((await grid(dir, 'diff', '--within', '0.1')).err).toContain('--within goes with --against')
    expect((await grid(dir, 'diff', '--against', 'nothing.dxf')).err).toContain('There is no file nothing.dxf')
  })

  it('answers on the tool server with the differences, numbered, and a picture', async () => {
    const drawn = planOf(FLAT)
    const changed = planOf(FLAT.map((l) => (l.startsWith('door d1') ? 'door d1 between hall and living, 0.3 from south, 0.8 wide, opens into living' : l)))
    const b = bench({ 'plan.json': changed })
    try {
      writeFileSync(join(b.folder, 'drawn.dxf'), dxfOf(drawn))
      const reply = await b.call('grid_diff_drawing', { against: 'drawn.dxf' })
      expect(reply.isError, reply.text).toBe(false)
      expect(reply.image).toBe(true)
      expect(reply.text).toContain('1. The door between Living room and Hall (d1): it stands 0.20 m north of where the drawing has it, along its wall.')
      expect(reply.data).toMatchObject({ agree: false, against: { file: 'drawn.dxf', format: 'dxf' }, differences: [{ n: 1, part: 'opening', status: 'differs', id: 'd1' }] })
      const outside = await b.call('grid_diff_drawing', { against: '../drawn.dxf' })
      expect(outside.isError).toBe(true)
    } finally {
      b.close()
    }
  })
})
