/**
 * LVL-56: a floor inside the sloped roof of the floor below it is read as a loft under that roof,
 * or the check says why not, naming the ridge.
 *
 * The cabin: a ground floor 8 × 6 m on its walls' lines (0.2 m outside walls, 2.4 m high), under a
 * gable from 2.4 m eaves on the south and north walls to a 5.0 m ridge over y = 3, a rise of 2.6 m
 * over 3 m. Its sleeping loft is a floor of its own at 2.6 m, its walls 2.7 m high round x 0 to 3.5
 * and y 1 to 5: inside the gable, as written before this reading stood it out of it as a box.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '../../types/floorplan'
import { validatePlan } from '../validate'
import { floorElevations } from '../elevations'
import { planEnvelope } from '../envelope'
import { floorRoofShape, wallPeak } from '../roofs'
import { planSection } from '../section'
import { loftUnderRoof } from '../loftUnderRoof'

type Raw = Record<string, unknown>

const GABLE = { shape: 'gable', eaves: 2.4, ridge: 5, ridgeRuns: 'east-west' }
const wall = (id: string, floor: string, start: number[], end: number[], height: number, kind = 'exterior'): Raw => ({ id, floor, start, end, thickness: 0.2, kind, height })

function cabin(loft: Raw = {}, options: { east?: number; withLoft?: boolean } = {}): FloorPlan {
  const east = options.east ?? 3.5
  const withLoft = options.withLoft ?? true
  return parseFloorPlan({
    floors: [{ id: 'g', name: 'Ground', level: 0, roof: GABLE }, ...(withLoft ? [{ id: 'l', name: 'Loft', level: 1, elevation: 2.6, ...loft }] : [])],
    walls: [
      wall('s', 'g', [0, 0], [8, 0], 2.4),
      wall('e', 'g', [8, 0], [8, 6], 2.4),
      wall('n', 'g', [8, 6], [0, 6], 2.4),
      wall('w', 'g', [0, 6], [0, 0], 2.4),
      ...(withLoft
        ? [
            wall('ls', 'l', [0, 1], [east, 1], 2.7, 'interior'),
            wall('le', 'l', [east, 1], [east, 5], 2.7, 'interior'),
            wall('ln', 'l', [east, 5], [0, 5], 2.7, 'interior'),
            wall('lw', 'l', [0, 5], [0, 1], 2.7, 'interior')
          ]
        : [])
    ],
    rooms: [
      { id: 'living', name: 'Living', boundary: ['s', 'e', 'n', 'w'], use: 'living', floor: 'g' },
      ...(withLoft ? [{ id: 'sleep', name: 'Sleeping loft', boundary: ['ls', 'le', 'ln', 'lw'], use: 'bedroom', floor: 'l' }] : [])
    ]
  })
}

const codes = (plan: FloorPlan): string[] => validatePlan(plan).issues.map((i) => i.code)
const said = (plan: FloorPlan, code: string): string[] => validatePlan(plan).issues.filter((i) => i.code === code).map((i) => i.message)
const peak = (plan: FloorPlan, id: string): number => wallPeak(plan, plan.walls.find((w) => w.id === id)!)

describe('a floor inside the roof below it, read as a loft under that roof (LVL-56)', () => {
  it('reads the cabin\'s loft as a loft under the gable, 2.6 m over the ground floor', () => {
    expect(loftUnderRoof(cabin(), 'l')).toMatchObject({ kind: 'loft', floor: 'l', under: 'g', step: expect.closeTo(2.6, 9) })
    expect(loftUnderRoof(cabin(), 'g')).toBeNull()
    const shape = floorRoofShape(cabin(), 'l')!
    expect(shape.top).toBeCloseTo(2.4, 9)
    expect(shape.roof).toMatchObject({ shape: 'gable', eaves: expect.closeTo(-0.2, 9), ridge: expect.closeTo(2.4, 9) })
  })

  it('cuts the loft\'s walls to the gable: 0.67 m on the eaves sides, 2.4 m at the ridge, never its 2.7 m', () => {
    const plan = cabin()
    // At y = 1 the underside is 2.4 + 2.6 / 3 = 3.27 m over the ground floor: 0.67 m over the loft's.
    expect(peak(plan, 'ls')).toBeCloseTo(2.6 / 3 + 2.4 - 2.6, 6)
    expect(peak(plan, 'ln')).toBeCloseTo(2.6 / 3 + 2.4 - 2.6, 6)
    expect(peak(plan, 'le')).toBeCloseTo(2.4, 6)
    expect(peak(plan, 'lw')).toBeCloseTo(2.4, 6)
  })

  it('stands the building\'s top at the ridge, not on the loft\'s 2.7 m walls', () => {
    const levels = floorElevations(cabin())
    expect(levels.floors.get('l')).toEqual({ floorLevel: 2.6, clearHeight: expect.closeTo(2.4, 6) })
    expect(levels.roof.bottom).toBeCloseTo(5, 6)
  })

  it('lays the gable whole over the loft, and no roof of the loft\'s own', () => {
    const alone = planEnvelope(cabin({}, { withLoft: false })).floors.find((f) => f.floor === 'g')!.roof!
    const envelope = planEnvelope(cabin())
    const ground = envelope.floors.find((f) => f.floor === 'g')!
    const loft = envelope.floors.find((f) => f.floor === 'l')!
    expect(ground.roof!.shape).toBe('gable')
    expect(ground.roof!.under).toEqual([])
    expect(ground.roof!.area).toBeCloseTo(alone.area, 6)
    expect(ground.roof!.slopeArea).toBeCloseTo(alone.slopeArea, 6)
    expect(loft.roof).toBeNull()
    expect(loft.loft).toBe('g')
    expect(loft.slab).not.toBeNull()
  })

  it('draws no wall of the loft above the roof in a section across the ridge', () => {
    const section = planSection(cabin(), { from: { x: 2, y: -2 }, to: { x: 2, y: 8 }, toward: 'right' })
    const tops = section.parts.filter((p) => p.kind === 'wall').flatMap((p) => p.rings.flat().map((q) => q.y))
    // The underside over the loft's walls (y = 1 and 5) is 3.27 m: the cut walls stop there.
    expect(Math.max(...tops)).toBeLessThanOrEqual(2.4 + 2.6 / 3 + 0.1 * (2.6 / 3) + 0.01)
    const roofs = section.parts.filter((p) => p.kind === 'roof').flatMap((p) => p.rings.flat().map((q) => q.y))
    expect(Math.max(...roofs)).toBeLessThan(5 + 0.5)
  })

  it('says the loft is read so, once, in place of a part floor set back, and not the gable walls past its floor', () => {
    const plan = cabin()
    const all = codes(plan)
    expect(all).toContain('floor/loft-in-roof')
    expect(all).not.toContain('floor/set-back')
    expect(all).not.toContain('floor/walls-past-floor')
    expect(all).not.toContain('floor/in-roof-below')
    expect(said(plan, 'floor/loft-in-roof')).toEqual([
      'Floor "Loft" stands inside the gable roof over "Ground", 2.60 m over its floor, and is read as a loft under that roof: its walls and its rooms\' ceilings are cut to the roof, whose ridge is 2.40 m over the loft\'s floor, and no roof of its own is laid over it. If it is meant as a storey of its own, raise its elevation to the ridge or over it.'
    ])
  })
})

describe('a floor inside the roof below it that is not read as a loft (LVL-56)', () => {
  it('names the ridge when the floor states a roof of its own, and stands it as before', () => {
    const plan = cabin({ roof: { shape: 'flat', eaves: 2.7 } })
    expect(loftUnderRoof(plan, 'l')).toMatchObject({ kind: 'refused', under: 'g', why: { kind: 'own-roof' } })
    expect(said(plan, 'floor/in-roof-below')).toEqual([
      'Floor "Loft" stands at 2.60 m, inside the gable roof over "Ground" (its eaves at 2.40 m, its ridge at 5.00 m), and is not read as a loft under it: it states a flat roof of its own; take that roof off to make it a loft under the one below. Until then it stands through that roof as a storey of its own; or raise its elevation to the ridge, 5.00 m, or over it.'
    ])
    expect(codes(plan)).not.toContain('floor/loft-in-roof')
    expect(peak(plan, 'le')).toBeCloseTo(2.7, 6)
    expect(planEnvelope(plan).floors.find((f) => f.floor === 'g')!.roof!.under).toEqual(['l'])
  })

  it('names the wall that reaches past the eaves', () => {
    const plan = cabin({}, { east: 9 })
    expect(loftUnderRoof(plan, 'l')).toMatchObject({ kind: 'refused', why: { kind: 'past-roof', wall: 'ls', at: { x: 9, y: 1 } } })
    const [line] = said(plan, 'floor/in-roof-below')
    expect(line).toContain('its wall "ls" reaches past that roof at (9.00, 1.00)')
    expect(line).toContain('its ridge at 5.00 m')
  })

  it('leaves a first floor over a lean-to alone: one Grid stacks, and one beside the part the roof covers', () => {
    // The lean-to rises from 2.4 m on the south to 4.54 m on the north; the first floor stands over its north 5 m.
    const house = (first: Raw, roof: Raw): FloorPlan =>
      parseFloorPlan({
        floors: [{ id: 'g', name: 'Ground', level: 0, roof: { shape: 'mono-pitch', eaves: 2.4, pitch: 15, highSide: 'north', ...roof } }, { id: 'f', name: 'First', level: 1, ...first }],
        walls: [
          wall('gs', 'g', [0, 0], [10, 0], 2.4, 'interior'), wall('ge', 'g', [10, 0], [10, 8], 2.4, 'interior'), wall('gn', 'g', [10, 8], [0, 8], 2.4, 'interior'), wall('gw', 'g', [0, 8], [0, 0], 2.4, 'interior'),
          wall('fs', 'f', [0, 3], [10, 3], 2.6, 'interior'), wall('fe', 'f', [10, 3], [10, 8], 2.6, 'interior'), wall('fn', 'f', [10, 8], [0, 8], 2.6, 'interior'), wall('fw', 'f', [0, 8], [0, 3], 2.6, 'interior')
        ],
        rooms: [
          { id: 'a', name: 'Living', boundary: ['gs', 'ge', 'gn', 'gw'], use: 'living', floor: 'g' },
          { id: 'b', name: 'Bedroom', boundary: ['fs', 'fe', 'fn', 'fw'], use: 'bedroom', floor: 'f' }
        ]
      })
    for (const plan of [house({}, {}), house({ elevation: 2.65 }, { over: 'open' })]) {
      expect(loftUnderRoof(plan, 'f')).toBeNull()
      expect(codes(plan).filter((c) => c === 'floor/loft-in-roof' || c === 'floor/in-roof-below')).toEqual([])
      expect(peak(plan, 'fe')).toBeCloseTo(2.6, 6)
    }
  })

  it('leaves a floor at or over the ridge alone, and a plan with no sloped roof', () => {
    expect(loftUnderRoof(cabin({ elevation: 5.25 }), 'l')).toBeNull()
    expect(codes(cabin({ elevation: 5.25 })).filter((c) => c === 'floor/loft-in-roof' || c === 'floor/in-roof-below')).toEqual([])
    const flat = parseFloorPlan({ ...cabin(), floors: [{ id: 'g', name: 'Ground', level: 0, roof: { shape: 'flat', eaves: 2.4 } }, { id: 'l', name: 'Loft', level: 1, elevation: 2.6 }] })
    expect(loftUnderRoof(flat, 'l')).toBeNull()
    expect(peak(flat, 'le')).toBeCloseTo(2.7, 6)
  })
})
