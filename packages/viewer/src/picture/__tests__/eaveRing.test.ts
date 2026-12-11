import { describe, expect, it } from 'vitest'
import { eaveCabin, eaveDoor, STEEP } from '@ongrid/floorplan/test-support/plans'
import { eaveHeadroom, planFacade, planSection, type SectionLine } from '@ongrid/floorplan/geometry'
import { facadePicture } from '../facade'
import { sectionPicture } from '../section'
import { pictureToSvg } from '../planSvg'
import { el } from '../svgNode'

/**
 * SHT-96 by picture: the 45 degree cabin's eaves-side elevation and a section through its door,
 * with the `opening/eave-low` finding ringed where the check puts the roof's edge at its lowest
 * over the door. The ring is drawn from the check's own point; the drawing's roof is drawn from the
 * roof's geometry. They must meet: the ring's centre within 0.2 m of the edge's lowest point over
 * the door as the drawing draws it.
 */

const plan = eaveCabin(STEEP, [eaveDoor('front', 's', 2.55)])
const door = eaveHeadroom(plan).low[0]!
const RING = 0.35
/** Across the door's walk: its 0.9 m and 0.05 m each side, x 2.50 to 3.50. */
const WALK = { from: 2.5, to: 3.5 }

/** A ring round a point of a picture drawn in metres, `y` down: the picture's own frame. */
const ring = (x: number, up: number) => el('circle', { 'data-part': 'finding-ring', cx: x, cy: -up, r: RING, fill: 'none', stroke: '#d00', 'stroke-width': 0.04 })

describe("the roof's edge low over the door, ringed on the drawings", () => {
  it('rings the eaves-side elevation within 0.2 m of the edge\'s lowest point over the door', () => {
    const facade = planFacade(plan, 'south')
    // The ring: the check's point, along the facade (u) and up from the floor's level, the ground floor at 0.
    const u = door.at.x * facade.across.x + door.at.y * facade.across.y
    // The drawing: the lowest point of the roof's faces that stand over the walk (its eave's fascia, level along the side).
    const over = facade.faces.filter((f) => f.kind === 'roof' && Math.min(...f.outline.map(([pu]) => pu)) <= WALK.from && Math.max(...f.outline.map(([pu]) => pu)) >= WALK.to)
    const roofPoints = over.flatMap((f) => f.outline)
    const lowest = Math.min(...roofPoints.map(([, z]) => z))
    expect(lowest).toBeCloseTo(1.75, 6)
    expect(Math.hypot(u - Math.min(Math.max(u, WALK.from), WALK.to), door.edge - lowest)).toBeLessThan(0.2)
    const picture = facadePicture(plan, { side: 'south' })
    const svg = pictureToSvg({ ...picture, nodes: [...picture.nodes, ring(u, door.edge)] })
    expect(svg).toContain('data-part="finding-ring"')
  })

  it('rings the section through the door within 0.2 m of the roof\'s lowest point', () => {
    // Cut across the south wall through the door's middle, from inside (3, 2) out to (3, -2): x is metres from (3, 2).
    const line: SectionLine = { from: { x: 3, y: 2 }, to: { x: 3, y: -2 }, toward: 'left' }
    const x = Math.hypot(door.at.x - line.from.x, door.at.y - line.from.y)
    const roof = planSection(plan, line).parts.filter((p) => p.kind === 'roof').flatMap((p) => p.rings.flat())
    const lowest = roof.reduce((low, p) => (p.y < low.y ? p : low))
    // The roof's edge, 0.65 m out from the wall's line at y 0: x 2.65, 1.75 m up.
    expect(lowest.x).toBeCloseTo(2.65, 6)
    expect(lowest.y).toBeCloseTo(1.75, 6)
    expect(Math.hypot(x - lowest.x, door.edge - lowest.y)).toBeLessThan(0.2)
    const picture = sectionPicture(plan, line)
    const svg = pictureToSvg({ ...picture, nodes: [...picture.nodes, ring(x, door.edge)] })
    expect(svg).toContain('data-part="finding-ring"')
  })
})
