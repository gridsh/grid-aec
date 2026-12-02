/**
 * WRT-113: a shopfront, one glazed screen holding a door leaf at a stated place, with a stall
 * riser under its fixed glazing and a transom over its leaf: read from rooms text and back, its
 * 3D parts, its plan symbol, its elevation as one frame, and one opening in the plan.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '../../types/floorplan'
import { buildFloorPlan } from '../../geometry/floorplan'
import { planFacade } from '../../geometry/facade'
import { openingParts } from '../../geometry/openingParts'
import { openingSymbol } from '../../geometry/openingSymbol'
import { validatePlan } from '../../geometry/validate'
import { compileRoomsText } from '../compile'
import { readRoomsText } from '../read'

const SHOP = `walls outside 0.3 inside 0.1 height 3.2
room shop "Shop" retail 8 x 10 at 0,0
`
const FRONT = 'door sf in shop south, centred, 6 wide, height 2.8, shopfront, part 1 x 2.2 at 1.5 from west, riser 0.5, opens into shop, hinged west'

function written(text: string): FloorPlan {
  const result = compileRoomsText(text)
  expect(result.problems).toEqual([])
  return parseFloorPlan(result.plan)
}

const front = (plan: FloorPlan) => plan.openings.find((o) => o.id === 'sf')!
const wallOf = (plan: FloorPlan) => plan.walls.find((w) => w.id === front(plan).wall)!

describe('a shopfront', () => {
  it('is one door of the shopfront kind, its leaf where the line says, its riser and transom kept', () => {
    const plan = written(`${SHOP}${FRONT}\n`)
    expect(plan.openings).toHaveLength(1)
    const sf = front(plan)
    expect(sf.kind).toBe('shopfront')
    expect(sf.width).toBeCloseTo(6, 6)
    expect(sf.riser).toBeCloseTo(0.5, 6)
    expect(sf.opens?.width).toBeCloseTo(1, 6)
    expect(sf.opens?.height).toBeCloseTo(2.2, 6)
    // The leaf stands 1.5 m from the screen's west edge, at x 1 + 1.5 = 2.5 to 3.5.
    const wall = wallOf(plan)
    const dir = [(wall.end[0] - wall.start[0]) / Math.hypot(wall.end[0] - wall.start[0], wall.end[1] - wall.start[1]), (wall.end[1] - wall.start[1]) / Math.hypot(wall.end[0] - wall.start[0], wall.end[1] - wall.start[1])] as const
    const xs = [sf.offset + sf.opens!.at!, sf.offset + sf.opens!.at! + sf.opens!.width].map((s) => wall.start[0] + dir[0] * s).sort((a, b) => a - b)
    expect(xs[0]).toBeCloseTo(2.5, 6)
    expect(xs[1]).toBeCloseTo(3.5, 6)
    expect(validatePlan(plan).issues.filter((issue) => issue.severity === 'error')).toEqual([])
  })

  it('reads back as written', () => {
    const plan = written(`${SHOP}${FRONT}\n`)
    const reading = readRoomsText(plan, { prefer: 'rooms' })
    expect(reading.text).toContain('shopfront')
    expect(reading.text).toMatch(/part 1 x 2\.2 at 1\.5 from (west|east)|part 1 x 2\.2 at 3\.5 from (west|east)/)
    expect(reading.text).toContain('riser 0.5')
    expect(front(written(reading.text))).toEqual(front(plan))
  })

  it('takes transom as its leaf\'s height and centres a leaf with no place', () => {
    const plan = written(`${SHOP}door sf in shop south, centred, 6 wide, height 2.8, shopfront, part 1.2, transom 2.3, opens into shop, hinged west\n`)
    expect(front(plan).opens).toEqual({ width: 1.2, height: 2.3 })
  })

  it('has one frame round the whole screen, a leaf, a transom light, and a riser under the glass each side', () => {
    const plan = written(`${SHOP}${FRONT}\n`)
    const parts = openingParts(front(plan), wallOf(plan))
    expect(parts.filter((p) => p.part === 'leaf')).toHaveLength(1)
    const glass = parts.filter((p) => p.part === 'glass')
    expect(glass).toHaveLength(3)
    // The fixed glazing starts on the riser; the transom light over the leaf.
    expect(glass.filter((g) => Math.abs(g.up[0] - 0.5) < 1e-9)).toHaveLength(2)
    expect(glass.some((g) => g.up[0] > 2.2)).toBe(true)
    const leaf = parts.find((p) => p.part === 'leaf')!
    expect(leaf.up[1]).toBeCloseTo(2.2, 6)
    expect(leaf.along[1] - leaf.along[0]).toBeCloseTo(1, 6)
  })

  it('is drawn in plan as its leaf swinging where it stands, with glazing either side', () => {
    const plan = written(`${SHOP}${FRONT}\n`)
    const opening = buildFloorPlan(plan).openings.find((o) => o.id === 'sf')!
    const symbol = openingSymbol(opening)!
    expect(symbol.kind).toBe('shopfront')
    expect(symbol.pieces.filter((p) => p.shape === 'arc')).toHaveLength(1)
    expect(symbol.pieces.filter((p) => p.shape === 'line' && p.part === 'glass')).toHaveLength(2)
    const arc = symbol.pieces.find((p) => p.shape === 'arc')!
    expect(arc.shape === 'arc' && arc.radius).toBeCloseTo(1, 6)
  })

  it('is seen in elevation as one frame with its parts, as a window is', () => {
    const plan = written(`${SHOP}${FRONT}\n`)
    const seen = planFacade(plan, 'south').faces.flatMap((f) => f.openings).filter((o) => o.id === 'sf')
    expect(seen).toHaveLength(1)
    expect(seen[0]!.window?.kind).toBe('shopfront')
    expect(seen[0]!.window?.lights).toHaveLength(3)
    expect(seen[0]!.window?.sill).toBeNull()
  })

  it('refuses its words on a plain door, a shopfront with no leaf, and a leaf outside the screen', () => {
    const say = (line: string): string => compileRoomsText(`${SHOP}${line}\n`).problems.map((p) => p.message).join(' ')
    expect(say('door d in shop south, centred, 1 wide, riser 0.5')).toContain('belong to a shopfront')
    expect(say('door sf in shop south, centred, 6 wide, shopfront')).toContain('states its door leaf')
    expect(say('door sf in shop south, centred, 6 wide, height 2.8, shopfront, part 1 at 5.5 from west')).toContain('does not stand inside')
    expect(say('door sf in shop south, centred, 6 wide, height 2.8, shopfront, part 1 x 2 transom 2.2')).toContain('twice')
  })
})
