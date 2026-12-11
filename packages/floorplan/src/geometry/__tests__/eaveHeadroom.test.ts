import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { eaveCabin, eaveDoor, eaveWindow, FIFTY, LOW_EAVES, SHALLOW, STEEP, edit } from '../../test-support/plans'
import { labPlan } from '../../test-support/lab'
import { parseFloorPlan } from '../../types/floorplan'
import { eaveHeadroom, eaveHeadroomIssues } from '../eaveHeadroom'
import { checkOpeningClearances } from '../openingClearance'
import { validatePlan } from '../validate'

/**
 * SHT-96: headroom under the roof's edge. The cabins (`eaveCabin`) are 6 × 4 on their walls'
 * centre lines, walls 0.30 m thick, a gable whose eaves run along the south and north walls. The
 * roof's eaves height is its underside on the walls' centre lines; past them it falls at the
 * pitch, 0.15 m out to the outside face and the overhang beyond.
 */

const CODES = ['opening/eave-low', 'opening/head-at-roof', 'opening/eave-over-window']
const codes = (plan: Parameters<typeof eaveHeadroomIssues>[0]): string[] => eaveHeadroomIssues(plan).map((i) => `${i.code} ${i.id}`)

describe('the roof\'s edge low over a door (opening/eave-low)', () => {
  it('names the 2.10 m door in the eaves side of the 45 degree cabin: the edge at 1.75 m', () => {
    // Eaves 2.40 m on the south wall's centre line (y 0), 45 degrees: the underside falls 1 m a metre.
    // Out to the face, 0.15 m: 2.25 m; out over the 0.50 m overhang to the edge at y -0.65:
    // 2.40 - (0.15 + 0.50) × tan 45° = 1.75 m. The door's head is 2.10 m, above the 2.00 m to walk under.
    const found = eaveHeadroom(eaveCabin(STEEP, [eaveDoor('front', 's', 2.55)]))
    expect(found.low).toHaveLength(1)
    const door = found.low[0]!
    expect(door).toMatchObject({ opening: 'front', wall: 's', room: 'cabin', floor: 'g', head: 2.1, needed: 2.1 })
    expect(door.edge).toBeCloseTo(1.75, 6)
    // The lowest point is at the edge, across the walk: x 2.50 to 3.50, y -0.65.
    expect(door.at.y).toBeCloseTo(-0.65, 3)
    expect(door.at.x).toBeGreaterThanOrEqual(2.5 - 1e-6)
    expect(door.at.x).toBeLessThanOrEqual(3.5 + 1e-6)
    // The overhang that clears it: the underside 2.25 m at the face, falling 1 m a metre, reaches 2.10 m 0.15 m out.
    expect(door.overhang).toBe(0.15)
    // The eaves that clear it, the pitch kept: 2.40 + (2.10 - 1.75) = 2.75 m.
    expect(door.eaves).toBe(2.75)
    expect(found.heads).toEqual([])
    expect(found.windows).toEqual([])
  })

  it('says it in its sentence, with the overhang and the eaves that would clear it', () => {
    const issue = eaveHeadroomIssues(eaveCabin(STEEP, [eaveDoor('front', 's', 2.55)]))[0]!
    expect(issue).toMatchObject({ code: 'opening/eave-low', entity: 'opening', id: 'front', severity: 'warning' })
    expect(issue.message).toBe(
      'The roof\'s edge over the way out of door "front" comes down to 1.75 m, under the 2.10 m it needs: the higher of its head at 2.10 m and 2.00 m to walk under; an overhang of at most 0.15 m on that side clears it, or the eaves at 2.75 m.'
    )
  })

  it('names nothing for the same door in the gable end', () => {
    // The east wall's door spans y 1.55 to 2.45; the underside over its walk, out over the gable's
    // overhang, is the slope's height there: 2.40 + 1.50 = 3.90 m at its lowest, at y 1.50.
    expect(codes(eaveCabin(STEEP, [eaveDoor('side', 'e', 1.55)]))).toEqual([])
  })

  it('names nothing at 30 degrees with a 0.30 m overhang and the eaves at 2.60 m', () => {
    // 2.60 - (0.15 + 0.30) × tan 30° = 2.60 - 0.26 = 2.34 m, above the 2.10 m head and the 2.00 m to walk under.
    expect(codes(eaveCabin(SHALLOW, [eaveDoor('front', 's', 2.55)]))).toEqual([])
  })

  it('reads walking headroom over a low door: a 1.90 m door under an edge at 1.95 m', () => {
    // Eaves 2.60 m, 45 degrees, 0.50 m overhang: the edge at 2.60 - 0.65 = 1.95 m, above the
    // 1.90 m head but under the 2.00 m to walk under, which is what it needs.
    const found = eaveHeadroom(eaveCabin({ eaves: 2.6, pitch: 45, overhang: 0.5 }, [eaveDoor('front', 's', 2.55, 1.9)]))
    expect(found.low.map((d) => [d.opening, Number(d.edge.toFixed(6)), d.needed])).toEqual([['front', 1.95, 2]])
  })

  it('offers only the eaves when no overhang would clear the door', () => {
    // Eaves 2.20 m, 45 degrees: 2.05 m at the face, under the 2.10 m head: no overhang clears it.
    const found = eaveHeadroom(eaveCabin({ eaves: 2.2, pitch: 45, overhang: 0.5 }, [eaveDoor('front', 's', 2.55)]))
    expect(found.low).toHaveLength(1)
    expect(found.low[0]!.overhang).toBeNull()
    // 2.20 + (2.10 - 1.55) = 2.75 m.
    expect(found.low[0]!.eaves).toBe(2.75)
    expect(eaveHeadroomIssues(eaveCabin({ eaves: 2.2, pitch: 45, overhang: 0.5 }, [eaveDoor('front', 's', 2.55)])).find((i) => i.code === 'opening/eave-low')!.message).toContain('; the eaves at 2.75 m clear it.')
  })
})

describe('a head close under the roof (opening/head-at-roof)', () => {
  it('names a 2.10 m door in a wall whose roof underside meets its outer face at 2.10 m: 0 mm left, 150 mm needed', () => {
    // Eaves 2.25 m on the centre line, 45 degrees: 2.25 - 0.15 = 2.10 m at the outside face. No overhang.
    const plan = eaveCabin(LOW_EAVES, [eaveDoor('front', 's', 2.55)])
    const found = eaveHeadroom(plan)
    expect(found.heads).toHaveLength(1)
    expect(found.heads[0]).toMatchObject({ opening: 'front', wall: 's', head: 2.1 })
    expect(found.heads[0]!.underside).toBeCloseTo(2.1, 6)
    expect(found.heads[0]!.left).toBeCloseTo(0, 6)
    expect(found.low).toEqual([])
    const issue = eaveHeadroomIssues(plan).find((i) => i.code === 'opening/head-at-roof')!
    expect(issue.message).toBe('Door "front" has its head at 2.10 m, leaving 0 mm under the roof\'s underside at a face of wall "s" (2.10 m): Grid notes less than 150 mm, too little for a lintel under the roof.')
  })

  it('leaves a head 0.15 m under the outside face alone, and one above the underside on the wall\'s line to opening/above-roof', () => {
    // The steep cabin: 2.25 m at the face, the 2.10 m head 0.15 m under it.
    expect(eaveHeadroom(eaveCabin(STEEP, [eaveDoor('front', 's', 2.55)])).heads).toEqual([])
    // In the low cabin's east gable, a door from y 0.20 to 1.10 whose head is 2.50 m: the underside
    // on the wall's line rises from the eaves, 2.25 + 0.20 = 2.45 m at its low side, under the head.
    const above = eaveCabin(LOW_EAVES, [eaveDoor('side', 'e', 0.2, 2.5)])
    expect(validatePlan(above).issues.filter((i) => i.id === 'side').map((i) => i.code)).toEqual(['opening/above-roof'])
    expect(codes(above)).toEqual([])
  })

  it('is not opening/head-near-floor-above, which reads a floor above', () => {
    expect(checkOpeningClearances(eaveCabin(LOW_EAVES, [eaveDoor('front', 's', 2.55)])).map((i) => i.code)).toEqual([])
  })
})

describe('the roof\'s edge across a window (opening/eave-over-window)', () => {
  it('names each window of the 50 degree cabin\'s eaves side, its edge at 1.61 m under their 2.10 m heads', () => {
    // 2.50 - (0.15 + 0.60) × tan 50° = 2.50 - 0.89 = 1.61 m. At the face 2.50 - 0.18 = 2.32 m: 0.22 m over the heads.
    const plan = eaveCabin(FIFTY, [eaveWindow('w1', 's', 0.8), eaveWindow('w2', 's', 4), eaveWindow('w3', 'e', 1.4)])
    const found = eaveHeadroom(plan)
    expect(found.windows.map((w) => [w.opening, Number(w.edge.toFixed(2)), w.head])).toEqual([['w1', 1.61, 2.1], ['w2', 1.61, 2.1]])
    expect(found.heads).toEqual([])
    expect(found.low).toEqual([])
    expect(eaveHeadroomIssues(plan).find((i) => i.id === 'w1')!.message).toBe('Window "w1" has its head at 2.10 m, above the roof\'s edge in front of it at 1.61 m: the eave crosses it on the elevation.')
  })

  it('names none on the 30 degree cabin, whose edge stands at 2.34 m', () => {
    expect(codes(eaveCabin(SHALLOW, [eaveWindow('w1', 's', 0.8)]))).toEqual([])
  })
})

describe('plans with no sloped roof', () => {
  it('names none of the three on the sample house', () => {
    const house = parseFloorPlan(JSON.parse(readFileSync(resolve(__dirname, '../../../../../docs/samples/house.json'), 'utf8')))
    expect(eaveHeadroomIssues(house)).toEqual([])
  })

  it('names none of the three on the lab buildings with flat roofs', () => {
    for (const name of ['A/scenarios/studio.json', 'A/scenarios/townhouse.json', 'F/scenarios/odd-house.json', 'C/scenarios/hotel-floor.json']) {
      expect(eaveHeadroomIssues(labPlan(name)).filter((i) => CODES.includes(i.code)), name).toEqual([])
    }
  })

  it('names nothing on a flat roof the floor states over the walls', () => {
    const flat = edit(eaveCabin(STEEP, [eaveDoor('front', 's', 2.55)]), (copy) => {
      copy.floors = [{ id: 'g', name: 'Ground floor', level: 0, roof: { shape: 'flat', eaves: 2.4, overhang: 0.5 } }]
    })
    expect(codes(flat)).toEqual([])
  })

  it('does not change the plan it reads', () => {
    const given = eaveCabin(STEEP, [eaveDoor('front', 's', 2.55)])
    const before = JSON.stringify(given)
    eaveHeadroomIssues(given)
    expect(JSON.stringify(given)).toBe(before)
  })
})
