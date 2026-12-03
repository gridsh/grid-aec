/**
 * VEW-92: an elevation's and a section's planner's title, and the band under a drawing at a paper
 * scale (its title and a scale bar), drawn only when asked.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { loadLanguage } from '@ongrid/floorplan/messages'
import { planFacade } from '@ongrid/floorplan/geometry'
import { FloorPlanSchema, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { facadePicture } from '../facade'
import { sectionPicture } from '../section'
import { pictureToSvg } from '../planSvg'
import { elevationTitle, frontSide, sectionTitle } from '../sideTitle'
import { ENGLISH_WORDS } from '../words'

const wall = (id: string, start: number[], end: number[]) => ({ id, start, end, thickness: 0.3, height: 2.7 })

/** A house 12 m by 6 m whose front door is in its east wall. */
function house(extra: Record<string, unknown> = {}): FloorPlan {
  return FloorPlanSchema.parse({
    version: '1',
    units: 'm',
    walls: [wall('s', [0, 0], [12, 0]), wall('e', [12, 0], [12, 6]), wall('n', [12, 6], [0, 6]), wall('w', [0, 6], [0, 0])],
    rooms: [{ id: 'r', name: 'Living', use: 'living', boundary: ['s', 'e', 'n', 'w'] }],
    openings: [{ id: 'door', wall: 'e', type: 'door', offset: 2, width: 1, height: 2.1, hinge: 'start', swing: 'left' }],
    front: { opening: 'door' },
    ...extra,
  })
}

describe("an elevation's and a section's title (VEW-92)", () => {
  beforeAll(async () => { await loadLanguage('es') })
  it('names the front by the side its face looks out of', () => {
    expect(frontSide(house())).toBe('east')
    expect(frontSide(house({ front: { wall: 'n' } }))).toBe('north')
    expect(frontSide(house({ front: undefined }))).toBeNull()
  })

  it('names an elevation by the way it faces by the stated north, as the front where it is', () => {
    // North a quarter turn counter-clockwise on the drawing: the drawing's east side faces south.
    const plan = house({ north: 90 })
    expect(elevationTitle(plan, planFacade(plan, 'east'), ENGLISH_WORDS, 100)).toBe('South (front) elevation 1:100')
    expect(elevationTitle(plan, planFacade(plan, 'north'), ENGLISH_WORDS)).toBe('East elevation')
    expect(elevationTitle(plan, planFacade(plan, 'east'), { language: 'es', decimal: 'comma' }, 50)).toBe('Alzado sur (principal) 1:50')
  })

  it('names a side of the drawing, never a compass point, when no north is stated', () => {
    const plan = house()
    expect(elevationTitle(plan, planFacade(plan, 'east'), ENGLISH_WORDS)).toBe("Front elevation, the drawing's east side")
    expect(elevationTitle(plan, planFacade(plan, 'west'), ENGLISH_WORDS, 200)).toBe("Elevation of the drawing's west side 1:200")
  })

  it('names a section by its letter', () => {
    expect(sectionTitle('B', ENGLISH_WORDS, 100)).toBe('Section B–B 1:100')
    expect(sectionTitle('A', ENGLISH_WORDS)).toBe('Section A–A')
  })

  it('follows the letter with the section\'s own title, before its scale (SHT-34)', () => {
    expect(sectionTitle('B', ENGLISH_WORDS, undefined, 'Through the stair')).toBe('Section B–B: Through the stair')
    expect(sectionTitle('C', ENGLISH_WORDS, 100, 'Basement dig')).toBe('Section C–C: Basement dig 1:100')
  })
})

describe('the band under a drawing at a paper scale (VEW-92)', () => {
  const plan = house({ north: 0 })
  const line = { from: { x: -1, y: 3 }, to: { x: 13, y: 3 }, toward: 'left' as const }

  it('draws the title and a scale bar under an elevation only when asked', () => {
    const plain = facadePicture(plan, { side: 'east' })
    expect(plain.key).toBeNull()
    const scaled = facadePicture(plan, { side: 'east', width: 500, height: 300, heading: { scale: 100 } })
    expect(scaled.key!.height).toBeGreaterThan(0)
    expect(scaled.title).toBe('East (front) elevation 1:100')
    const svg = pictureToSvg(scaled)
    expect(svg).toContain('data-part="scale-bar"')
    expect(svg).toContain('East (front) elevation 1:100')
    expect(pictureToSvg(plain)).not.toContain('data-part="scale-bar"')
  })

  it('makes the scale bar a round length about 50 mm on the paper', () => {
    // 1:100 with 0.05 m a pixel: 50 mm on paper is 5 m.
    const scaled = facadePicture(plan, { side: 'south', width: 400, height: 200, heading: { scale: 100 } })
    expect(pictureToSvg(scaled)).toMatch(/data-part="scale-bar" data-metres="5"/)
  })

  it("writes a section's name with its scale and a scale bar under it", () => {
    const scaled = pictureToSvg(sectionPicture(plan, line, { heading: { scale: 100 } }))
    expect(scaled).toContain('Section A–A 1:100')
    expect(scaled).toContain('data-part="scale-bar"')
    expect(pictureToSvg(sectionPicture(plan, line))).not.toContain('data-part="scale-bar"')
  })
})
