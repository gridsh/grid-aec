/** SHT-60: guards drawn in a section and a facade, by their kind, from rooms text. */
import { describe, expect, it } from 'vitest'
import { compileRoomsText } from '@ongrid/floorplan/rooms'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { planFacade, planSection, type SectionLine } from '@ongrid/floorplan/geometry'
import { pictureToSvg } from '../planSvg'
import { sectionPicture } from '../section'
import { facadePicture } from '../facade'

const BELOW = ['walls outside 0.3 inside 0.1 height 3', 'floor ground level 0', 'room hall "Hall" - 10 x 8 at 0,0', 'floor first level 1']

function plan(lines: readonly string[]): FloorPlan {
  const result = compileRoomsText([...BELOW, ...lines].join('\n'))
  expect(result.plan, JSON.stringify(result.problems)).not.toBeNull()
  return parseFloorPlan(result.plan)
}

const guardsIn = (svg: string, part: string): string[] => [...svg.matchAll(new RegExp(`data-part="${part}" data-id="([^"]*)" data-kind="([^"]*)"`, 'g'))].map((m) => `${m[1]}:${m[2]}`)

describe('guards in the pictures (SHT-60)', () => {
  const gallery = plan(['room atrium "Hall void" void 6 x 8 at 0,0', 'room gallery "Gallery" - 4 x 8 east of atrium'])
  const ACROSS: SectionLine = { from: { x: -2, y: 4 }, to: { x: 12, y: 4 }, toward: 'left' }

  it("cuts a rail along a gallery's edge on a void", () => {
    const section = planSection(gallery, ACROSS)
    expect(section.guards.filter((g) => g.cut).map((g) => g.kind)).toEqual(['rail'])
    const svg = pictureToSvg(sectionPicture(gallery, ACROSS))
    expect(guardsIn(svg, 'section-guard').length).toBeGreaterThan(0)
    expect(svg).toContain('data-part="section-guard-rail"')
  })

  it("draws a balcony's railing on the facade it faces, as glass when it says so", () => {
    const balcony = plan(['room bed "Bedroom" bedroom 10 x 8 at 0,0', 'room balc "Balcony" - 10 x 2 north of bed outdoor balcony'])
    const front = planFacade(balcony, 'north').guards
    expect(front.length).toBeGreaterThan(0)
    expect(front.every((g) => g.kind === 'rail' && !g.stated)).toBe(true)
    const id = front[0]!.id
    const glass: FloorPlan = { ...balcony, walls: balcony.walls.map((w) => (w.id === id ? { ...w, virtual: undefined, railing: true, guard: 'glass' as const, height: 1.1, thickness: 0.05 } : w)) }
    const svg = pictureToSvg(facadePicture(glass, { side: 'north' }))
    expect(guardsIn(svg, 'facade-guard')).toContain(`${id}:glass`)
    // SHT-37: on a facade a glass guard is drawn as its balustrade.
    expect(svg).toContain('data-part="facade-balustrade-glass"')
  })
})
