/**
 * VEW-101: a ramp and a parking bay made solid, for the section and the 3D scene.
 */
import { describe, expect, it } from 'vitest'
import { basementCarPark } from '../../test-support/parking'
import { helixRun } from '../../rooms/parking'
import { planRamps } from '../parking'
import { rampBody, rampThickness, sceneBay, sceneParking } from '../parkingSolids'
import { planSection } from '../section'
import { buildScene } from '../scene3d'
import { planForFloor } from '../floors'
import { planeAt } from '../roofs'
import { limit } from '../tolerances'

const helixPlan = () =>
  basementCarPark({ ramps: [{ id: 'helix', name: 'Helix', from: 'B1', to: 'ground', width: 3.5, run: helixRun([13, 9], 5, 1, 270, false) }] })

const ys = (ring: readonly { y: number }[]) => ring.map((p) => p.y)

describe('a ramp is a sloping slab from one floor\'s level to the other\'s', () => {
  it('rises evenly along a straight ramp, from the lower floor to the upper', () => {
    const [ramp] = planRamps(basementCarPark()).ramps
    const { stretches, turns } = rampBody(ramp!)
    expect(turns).toEqual([])
    expect(stretches).toHaveLength(1)
    expect(stretches[0]!.bottomLevel).toBeCloseTo(-3, 9)
    expect(stretches[0]!.topLevel).toBeCloseTo(0, 9)
  })

  // WRT-114: a helix's middle line stands on one circle, so it is one arc: a stretch per step of
  // the line, each the band between its two edges, rising along the arc with no level turns.
  it('follows a helix round its arc, each stretch starting at the height the last one reached', () => {
    const [ramp] = planRamps(helixPlan()).ramps
    expect(ramp!.curve).not.toBeNull()
    const { stretches, turns } = rampBody(ramp!)
    expect(stretches.length).toBe(ramp!.line.length - 1)
    expect(turns).toHaveLength(0)
    expect(stretches[0]!.bottomLevel).toBeCloseTo(-3, 9)
    expect(stretches.at(-1)!.topLevel).toBeCloseTo(0, 9)
    for (let i = 1; i < stretches.length; i++) expect(stretches[i]!.bottomLevel).toBeCloseTo(stretches[i - 1]!.topLevel, 9)
    for (let i = 0; i < turns.length; i++) expect(turns[i]!.level).toBeCloseTo(stretches[i]!.topLevel, 9)
  })
})

describe('the 3D scene holds the ramps and the bays', () => {
  it('raises a ramp from the floor it leaves, its top on its slope', () => {
    const scene = buildScene(planForFloor(basementCarPark(), 'B1'))
    expect(scene.ramps).toHaveLength(1)
    const [ramp] = scene.ramps!
    expect(ramp!.floors).toEqual(['B1', 'ground'])
    expect(ramp!.solid.top - ramp!.solid.bottom).toBeCloseTo(rampThickness(), 9)
    const piece = ramp!.solid.pieces[0]!
    // Measured from the basement's level: 0 at its foot (y = 9), 3 m up at its head (y = 27).
    expect(planeAt(piece.rise!, { x: 1.8, y: 9 })).toBeCloseTo(0, 9)
    expect(planeAt(piece.rise!, { x: 1.8, y: 27 })).toBeCloseTo(3, 9)
    expect(scene.bays).toHaveLength(16)
  })

  it('draws a ramp once, on its lower floor, and the ground floor none of the basement\'s bays', () => {
    const ground = buildScene(planForFloor(basementCarPark(), 'ground'))
    expect(ground.ramps).toEqual([])
    expect(ground.bays).toEqual([])
  })

  it('gives a plan with neither no ramps and no bays, as before', () => {
    const scene = buildScene(planForFloor(basementCarPark({ ramps: undefined, bays: undefined }), 'B1'))
    expect(scene.ramps).toBeUndefined()
    expect(scene.bays).toBeUndefined()
  })

  it('draws a bay as the ring of its painted lines on the floor', () => {
    const bay = sceneBay({ id: 'b', at: [0, 0], width: 2.5, length: 5 })
    const [piece] = bay.solid.pieces
    expect(piece!.outline).toHaveLength(4)
    expect(piece!.holes).toHaveLength(1)
    const line = limit('bayLineDrawn')
    const xs = piece!.holes[0]!.map((p) => Math.abs(p.x))
    for (const x of xs) expect(x).toBeCloseTo(1.25 - line, 9)
    expect(bay.solid.top).toBeGreaterThan(bay.solid.bottom)
  })

  it('lists every ramp on a plan that is no slice, from its lower floor', () => {
    expect(sceneParking(basementCarPark()).ramps.map((r) => r.id)).toEqual(['ramp'])
  })
})

describe('a section cuts a ramp as its sloping slab and sees it beyond', () => {
  it('cuts a straight ramp across its run at the height its slope has reached', () => {
    // Across the ramp halfway up (y = 18), looking north.
    const section = planSection(basementCarPark(), { from: { x: -1, y: 18 }, to: { x: 5, y: 18 }, toward: 'left' })
    const ramp = section.parts.filter((p) => p.kind === 'ramp')
    expect(ramp).toHaveLength(1)
    const [ring] = ramp[0]!.rings
    const top = Math.max(...ys(ring!))
    const bottom = Math.min(...ys(ring!))
    expect(top).toBeCloseTo(-1.5, 2)
    expect(top - bottom).toBeCloseTo(rampThickness(), 2)
    expect(section.assumed.some((a) => a.kind === 'ramp' && a.ids.includes('ramp'))).toBe(true)
  })

  it('cuts a ramp along its run from the lower floor\'s level up to the upper\'s', () => {
    const section = planSection(basementCarPark(), { from: { x: 1.8, y: 0 }, to: { x: 1.8, y: 30 }, toward: 'left' })
    const ramp = section.parts.find((p) => p.kind === 'ramp')!
    const points = ramp.rings.flat()
    expect(Math.max(...points.map((p) => p.y))).toBeCloseTo(0, 2)
    expect(Math.min(...points.map((p) => p.y))).toBeCloseTo(-3 - rampThickness(), 2)
  })

  it('sees a ramp beyond the cut, as its sloping slab', () => {
    // Along the car park east of the ramp, looking west at it.
    const section = planSection(basementCarPark(), { from: { x: 8, y: 0 }, to: { x: 8, y: 30 }, toward: 'left' })
    expect(section.parts.some((p) => p.kind === 'ramp')).toBe(false)
    const seen = section.beyond.filter((f) => f.kind === 'ramp')
    expect(seen).toHaveLength(1)
    const points = seen[0]!.pieces.flatMap((p) => p.outline)
    expect(Math.max(...points.map((p) => p.y))).toBeCloseTo(0, 2)
    expect(Math.min(...points.map((p) => p.y))).toBeCloseTo(-3 - rampThickness(), 2)
    expect(seen[0]!.depth).toBeGreaterThan(0)
  })

  it('is not empty through a helix: it cuts its slab on both sides and sees the rest', () => {
    const section = planSection(helixPlan(), { from: { x: 2, y: 9 }, to: { x: 24, y: 9 }, toward: 'left' })
    const cut = section.parts.filter((p) => p.kind === 'ramp')
    expect(cut).toHaveLength(1)
    expect(cut[0]!.rings.length).toBeGreaterThanOrEqual(2)
    expect(section.beyond.some((f) => f.kind === 'ramp')).toBe(true)
  })

  it('draws nothing of a ramp for a plan that states none', () => {
    const section = planSection(basementCarPark({ ramps: undefined }), { from: { x: -1, y: 18 }, to: { x: 5, y: 18 }, toward: 'left' })
    expect(section.parts.some((p) => p.kind === 'ramp')).toBe(false)
    expect(section.assumed.some((a) => a.kind === 'ramp')).toBe(false)
  })
})
