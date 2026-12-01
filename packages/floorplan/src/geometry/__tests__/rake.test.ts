import { describe, expect, it } from 'vitest'
import { lectureHall } from '../../test-support/plans'
import { indexPlan } from '../plan'
import { planRakeEdges, planRakes, rakeLevelAt, roomRake } from '../rake'
import { buildFloorPlan } from '../floorplan'
import { validatePlan } from '../validate'
import { FloorPlanSchema, parseFloorPlan } from '../../types/floorplan'
import { planSection } from '../section'
import { buildScene } from '../scene3d'
import { toObj } from '../export/obj'

const hallRake = (plan = lectureHall()) => {
  const index = indexPlan(plan)
  return roomRake(plan.rooms[0]!, index)!
}

describe('a raked floor (LVL-43)', () => {
  it('lays its rows from the front wall\'s face, each a rise above the one in front', () => {
    const rake = hallRake()
    expect(rake.origin.y).toBeCloseTo(0.15)
    expect(rake.into.y).toBeCloseTo(1)
    expect(rake.depth).toBeCloseTo(9.7)
    expect(rake.rows).toHaveLength(8)
    expect(rake.rows.map((row) => row.level)).toEqual([0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1.05].map((v) => expect.closeTo(v, 9)))
    expect(rake.rows[0]!.from).toBeCloseTo(2)
    expect(rake.rows[7]!.to).toBeCloseTo(9.2)
    for (const row of rake.rows) {
      expect(row.width).toBeCloseTo(11.7, 6)
      expect(row.area).toBeCloseTo(11.7 * 0.9, 6)
      expect(row.pieces).toHaveLength(1)
    }
    // The floor behind the last row stays at its level.
    expect(rake.back).not.toBeNull()
    expect(rake.back!.level).toBeCloseTo(1.05)
    expect(rake.back!.to - rake.back!.from).toBeCloseTo(0.5)
  })

  it('gives the floor\'s level at a point: flat in front, each row\'s, the last row\'s behind', () => {
    const rake = hallRake()
    expect(rakeLevelAt(rake, { x: 6, y: 1 })).toBe(0)
    expect(rakeLevelAt(rake, { x: 6, y: 0.15 + 2 + 0.9 * 2 + 0.4 })).toBeCloseTo(0.3)
    expect(rakeLevelAt(rake, { x: 6, y: 9.7 })).toBeCloseTo(1.05)
  })

  it('reads the front either way round, and from the wall\'s other end', () => {
    const plan = lectureHall(8, { front: 'hall-n' })
    const rake = hallRake(plan)
    expect(rake.into.y).toBeCloseTo(-1)
    expect(rake.origin.y).toBeCloseTo(9.85)
    expect(rakeLevelAt(rake, { x: 6, y: 1 })).toBeCloseTo(1.05)
  })

  it('is read by the schema and leaves a room without it as it was', () => {
    const plan = lectureHall()
    const read = FloorPlanSchema.parse(plan)
    expect(read.rooms[0]!.rake).toEqual({ front: 'hall-s', rows: 8, rowDepth: 0.9, rise: 0.15, start: 2 })
    const { rake: _, ...plain } = plan.rooms[0]!
    expect('rake' in FloorPlanSchema.parse({ ...plan, rooms: [plain] }).rooms[0]!).toBe(false)
    expect(FloorPlanSchema.safeParse({ ...plan, rooms: [{ ...plain, rake: { front: 'hall-s', rows: 0, rowDepth: 0.9, rise: 0.15 } }] }).success).toBe(false)
    expect(FloorPlanSchema.safeParse({ ...plan, rooms: [{ ...plain, rake: { front: 'hall-s', rows: 2.5, rowDepth: 0.9, rise: 0.15 } }] }).success).toBe(false)
  })

  it('has no faults when its rows fit', () => {
    const codes = validatePlan(lectureHall()).issues.map((issue) => issue.code)
    expect(codes.filter((code) => code.startsWith('room/rake'))).toEqual([])
  })

  it('names a front that is not a wall of the room', () => {
    const plan = lectureHall(8, { front: 'nowhere' })
    expect(roomRake(plan.rooms[0]!, indexPlan(plan))).toBeNull()
    const found = validatePlan(plan).issues.filter((issue) => issue.code === 'room/rake-front')
    expect(found).toHaveLength(1)
    expect(found[0]!.id).toBe('hall')
    expect(found[0]!.message).toContain('nowhere')
  })

  it('names rows that reach past the back of the room, and draws them only as far as it goes', () => {
    const plan = lectureHall(12)
    const found = validatePlan(plan).issues.filter((issue) => issue.code === 'room/rake-deep')
    expect(found).toHaveLength(1)
    expect(found[0]!.message).toContain('12.8')
    expect(found[0]!.message).toContain('9.7')
    const rake = hallRake(plan)
    expect(rake.back).toBeNull()
    // Row 9 runs from 9.2 to 10.1: only its first half metre is in the room; rows 10 to 12 are past it.
    expect(rake.rows[8]!.area).toBeCloseTo(11.7 * 0.5, 6)
    expect(rake.rows[9]!.pieces).toEqual([])
  })

  it('lists only the raked rooms', () => {
    const plan = lectureHall()
    expect([...planRakes(plan).keys()]).toEqual(['hall'])
  })

  it('cuts the stepped floor in a section across the rows', () => {
    const section = planSection(lectureHall(), { from: { x: 6, y: -2 }, to: { x: 6, y: 12 }, toward: 'left' })
    const floor = section.parts.filter((part) => part.kind === 'floor' && part.id === 'hall')
    expect(floor).toHaveLength(1)
    const rings = floor[0]!.rings
    // Rows 2 to 8 and the floor behind the last: the first row stands on the floor.
    expect(rings).toHaveLength(8)
    const tops = rings.map((ring) => Math.max(...ring.map((p) => p.y))).sort((a, b) => a - b)
    expect(tops).toEqual([0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1.05, 1.05].map((v) => expect.closeTo(v, 6)))
    // Each row starts where the line reaches it: row 2 at 2 m past the start and the face, 2.15 m in.
    const second = rings.find((ring) => Math.abs(Math.max(...ring.map((p) => p.y)) - 0.15) < 1e-6)!
    expect(Math.min(...second.map((p) => p.x))).toBeCloseTo(2 + 0.15 + 2 + 0.9, 6)
    for (const ring of rings) expect(Math.min(...ring.map((p) => p.y))).toBeCloseTo(0, 6)
  })

  it('stands the rows in 3D and in the OBJ, and an item on a row at its level', () => {
    const plan = parseFloorPlan({ ...lectureHall(), items: [{ id: 'c1', kind: 'chair', at: [6, 8.9], size: [0.5, 0.5], height: 0.9 }] })
    const scene = buildScene(plan)
    expect(scene.rakes).toHaveLength(1)
    const rake = scene.rakes![0]!
    expect(rake.roomId).toBe('hall')
    expect(rake.blocks.map((block) => block.top)).toEqual([0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1.05, 1.05].map((v) => expect.closeTo(v, 6)))
    for (const block of rake.blocks) expect(block.bottom).toBe(0)
    // y 8.9 is on row 8, 1.05 m up.
    const chair = scene.items!.find((item) => item.id === 'c1')!
    expect(Math.min(...chair.blocks.map((block) => block.bottom))).toBeCloseTo(1.05, 6)
    expect(toObj(scene)).toContain('rake')
  })

  it('stands the rows on a room set off its storey', () => {
    const plan = lectureHall()
    const raised = { ...plan, rooms: [{ ...plan.rooms[0]!, floorOffset: 0.3 }] }
    const blocks = buildScene(raised).rakes![0]!.blocks
    expect(blocks[0]!.bottom).toBeCloseTo(0.3)
    expect(blocks[0]!.top).toBeCloseTo(0.45)
  })

  it('draws no rows for a plan without a rake', () => {
    const plan = lectureHall()
    const { rake: _, ...plain } = plan.rooms[0]!
    expect(buildScene({ ...plan, rooms: [plain] }).rakes).toEqual([])
  })

  it('gives the front edge of each row above the first on the plan, across the room', () => {
    const plan = lectureHall()
    const edges = planRakeEdges(plan)
    expect(edges.map((edge) => edge.row)).toEqual([2, 3, 4, 5, 6, 7, 8])
    const second = edges[0]!
    expect(second.from.y).toBeCloseTo(0.15 + 2 + 0.9, 6)
    expect(second.to.y).toBeCloseTo(0.15 + 2 + 0.9, 6)
    expect(Math.abs(second.to.x - second.from.x)).toBeCloseTo(11.7, 6)
    expect(second.rise).toBeCloseTo(0.15)
    expect(buildFloorPlan(plan).rakeEdges).toHaveLength(7)
  })
})
