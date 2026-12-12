/**
 * CMD-73: Grid called in memory, as a program imports it: rooms text written, checked, measured,
 * drawn and changed with no file and no process, each refusal a record returned, never thrown,
 * and the plan given never changed.
 */
import { describe, expect, it } from 'vitest'
import { addOpening, addRoom, changeOpening, checkPlan, compileRooms, describePlan, mergeRooms, moveRoomSide, planAreas, planJsonSchema, planToSvg, readPlan, renameRoom, setFields, splitRoom, type PlanFile } from '../index'

const ROOMS = `
room living "Living room" living 4.4 x 4.2
room kitchen "Kitchen" kitchen 4.4 x 3.0 north of living
door d-kitchen between living and kitchen, centred, 0.9 wide, opens into kitchen
door front in living south, centred, 0.9 wide, opens in
window w-living in living west, centred, 1.8 wide, sill 0.6, height 1.5
`

function written(): PlanFile {
  const result = compileRooms(ROOMS)
  if (!result.ok) throw new Error(result.error.message)
  return result.file
}

/** Every object in a value frozen, so a change made in place throws. */
function frozen<T>(value: T): T {
  if (typeof value === 'object' && value !== null) {
    for (const inner of Object.values(value)) frozen(inner)
    Object.freeze(value)
  }
  return value
}

describe('the library, in memory', () => {
  it('writes rooms text as a plan to keep and Grid\'s reading of it', () => {
    const result = compileRooms(ROOMS)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.file['version']).toBe('1')
    expect(result.plan.rooms.map((room) => room.id)).toEqual(['living', 'kitchen'])
    expect(result.plan.openings.map((opening) => opening.id).sort()).toEqual(['d-kitchen', 'front', 'w-living'])
    expect(Object.isFrozen(result.plan)).toBe(true)
    // The file is plain JSON: it goes through JSON and back unchanged.
    expect(JSON.parse(JSON.stringify(result.file))).toEqual(result.file)
  })

  it('refuses rooms text with a problem as a record, with the line', () => {
    const result = compileRooms('room living "Living room" living 4.4 x 4.2\nroom kitchen "Kitchen" kitchen 4.4 by\n')
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error.code).toMatch(/^rooms\//)
    expect(result.error.line).toBe(2)
    expect(result.error.retryable).toBe(false)
    expect(typeof result.error.fix).toBe('string')
  })

  it('checks a plan as grid_check does, from the object or its text', () => {
    const file = written()
    const fromObject = checkPlan(file)
    const fromText = checkPlan(JSON.stringify(file))
    expect(fromObject.read).toBe(true)
    expect(fromObject).not.toHaveProperty('label')
    expect(fromText.count).toBe(fromObject.count)
    expect(fromText.lines.map((line) => line.code)).toEqual(fromObject.lines.map((line) => line.code))
  })

  it('measures the areas and draws a floor as SVG', () => {
    const file = written()
    const areas = planAreas(file)
    expect(areas.ok).toBe(true)
    if (!areas.ok) return
    const rooms = areas.areas.floors.flatMap((floor) => floor.rooms)
    expect(rooms.map((room) => room.id).sort()).toEqual(['kitchen', 'living'])
    for (const room of rooms) expect(room.net).toBeGreaterThan(10)
    const svg = planToSvg(file, { width: 600 })
    expect(svg.ok).toBe(true)
    if (svg.ok) expect(svg.svg.startsWith('<svg')).toBe(true)
  })

  it('refuses a plan it cannot read as a record, not a throw', () => {
    for (const bad of ['{ not json', '[]', JSON.stringify({ hello: 1 })]) {
      const read = readPlan(bad)
      expect(read.ok).toBe(false)
      if (!read.ok) expect(read.error.code).toBe('call/plan-not-read')
      expect(planAreas(bad).ok).toBe(false)
      expect(planToSvg(bad).ok).toBe(false)
    }
    expect(checkPlan('{ not json').read).toBe(false)
  })

  it('makes a change and gives the plan to keep, never changing the plan given', () => {
    const file = frozen(written())
    const before = JSON.stringify(file)
    const merged = mergeRooms(file, { room: 'living', with: 'kitchen', use: 'living' })
    expect(merged.ok).toBe(true)
    if (!merged.ok) return
    expect(JSON.stringify(file)).toBe(before)
    expect(merged.plan.rooms.map((room) => room.id)).toEqual(['living'])
    expect(merged.said.length).toBeGreaterThan(0)
    // The plan kept goes on to the next change.
    const renamed = renameRoom(merged.file, { room: 'living', name: 'Open plan' })
    expect(renamed.ok).toBe(true)
    if (renamed.ok) expect(renamed.plan.rooms[0]!.name).toBe('Open plan')
  })

  it('splits, adds a room, moves a side and changes and adds openings', () => {
    let file = written()
    const steps = [
      (plan: PlanFile) => splitRoom(plan, { room: 'living', side: 'east', size: 1.5, newRoom: { id: 'study', name: 'Study', use: 'office' } }),
      (plan: PlanFile) => addRoom(plan, { id: 'garden', name: 'Garden room', use: 'living', against: 'kitchen', side: 'north', width: 3, depth: 2.5 }),
      (plan: PlanFile) => moveRoomSide(plan, { room: 'garden', side: 'north', by: 0.5 }),
      (plan: PlanFile) => changeOpening(plan, { opening: 'front', width: 1 }),
      (plan: PlanFile) => addOpening(plan, { type: 'window', room: 'kitchen', side: 'east', width: 1.2 }),
      (plan: PlanFile) => setFields(plan, { parts: ['kitchen'], set: { height: 3.2 } }),
    ]
    for (const step of steps) {
      const result = step(file)
      if (!result.ok) throw new Error(result.error.message)
      file = result.file
    }
    const read = readPlan(file)
    expect(read.ok).toBe(true)
    if (!read.ok) return
    expect(read.plan.rooms.map((room) => room.id).sort()).toEqual(['garden', 'kitchen', 'living', 'study'])
    expect(read.plan.rooms.find((room) => room.id === 'kitchen')!.height).toBe(3.2)
    expect(read.plan.openings.find((opening) => opening.id === 'front')!.width).toBeCloseTo(1, 6)
  })

  it('refuses a change as a record naming the part, with nothing changed', () => {
    const file = written()
    const result = mergeRooms(file, { room: 'living', with: 'cellar' })
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error.code).toBe('call/not-in-plan')
    const tooWide = changeOpening(file, { opening: 'front', width: 9 })
    expect(tooWide.ok).toBe(false)
    if (!tooWide.ok) expect(tooWide.error.code).toBe('edit/opening-fit')
  })

  it('gives the plan file\'s JSON Schema', () => {
    const schema = planJsonSchema()
    expect(schema['$schema']).toBe('http://json-schema.org/draft-07/schema#')
    expect(String(schema['$id'])).toMatch(/^urn:ongrid:plan:/)
  })
})

describe('build-ups written in rooms text (the library, FIX-11)', () => {
  const WALL = 'buildup ext-wall "External wall" walls s-wall layers "Timber cladding" 0.02, "Battens" 0.025, "Sheathing" 0.012, "Studs" 0.14 solid'
  const SLAB = 'buildup slab "Ground slab" slabs ground roofs ground layers "Screed" 0.05 screed, "Concrete" 0.25, "Insulation" 0.1 insulation'
  const HOUSE = ['walls outside 0.3 inside 0.1 height 2.6', 'floor ground "Ground" slab 0.3', 'room living "Living" living 5 x 4 at 0,0', 'wall living south id s-wall'].join('\n')

  it('keeps every layer of each buildup line in the plan file, in order, with the parts that name it', () => {
    const result = compileRooms(`${HOUSE}\n${WALL}\n${SLAB}\n`)
    if (!result.ok) throw new Error(result.error.message)
    const buildUps = result.file['buildUps'] as Array<{ id: string; name: string; layers: Array<{ material: string; thickness: number; kind?: string }> }>
    expect(buildUps.map((b) => [b.id, b.name, b.layers.length])).toEqual([['ext-wall', 'External wall', 4], ['slab', 'Ground slab', 3]])
    expect(buildUps[0]!.layers.map((l) => [l.material, l.thickness])).toEqual([['Timber cladding', 0.02], ['Battens', 0.025], ['Sheathing', 0.012], ['Studs', 0.14]])
    expect(buildUps[0]!.layers[3]!.kind).toBe('solid')
    expect(buildUps[1]!.layers.map((l) => [l.material, l.thickness, l.kind])).toEqual([['Screed', 0.05, 'screed'], ['Concrete', 0.25, undefined], ['Insulation', 0.1, 'insulation']])
    expect(result.plan.buildUps!.map((b) => b.id)).toEqual(['ext-wall', 'slab'])
    expect(result.plan.walls.find((w) => w.id === 's-wall')!.buildUp).toBe('ext-wall')
    expect(result.plan.floors![0]!.slabBuildUp).toBe('slab')
    expect(result.plan.floors![0]!.roofBuildUp).toBe('slab')
  })

  it('gives the same buildup lines back from describePlan', async () => {
    const result = compileRooms(`${HOUSE}\n${WALL}\n${SLAB}\n`)
    if (!result.ok) throw new Error(result.error.message)
    const described = await describePlan(result.file, { as: 'rooms' })
    if (!described.ok) throw new Error('describe refused')
    expect(described.text).toContain(WALL)
    expect(described.text).toContain(SLAB)
  })
})
