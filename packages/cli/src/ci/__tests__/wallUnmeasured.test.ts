import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { buildFloorPlan, outsideChains, type Dimension, type OutsideChain } from '@ongrid/floorplan/geometry'
import { said } from '@ongrid/floorplan/messages'
import { labPlan } from '@ongrid/floorplan/test-support/lab'
import { exterior, room, wall } from '@ongrid/floorplan/test-support/plans'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { METRES } from '@ongrid/floorplan/types/units'
import { chainsCheck, unmeasuredWalls, wallUnmeasuredFinding } from '../checks/chains'
import { CiContext } from '../context'
import { ciSetInMemory } from '../read'

/**
 * SHT-92: grid ci fails a walls chain with a part that runs across a solid wall's face with no
 * mark there (`dimension/wall-unmeasured`), so a room's figure takes in part of the wall, and
 * names the wall and the room's figure that would fit.
 */

/**
 * A row of rooms along x between outside walls 0.30 m thick, 5 m deep inside: `inside` the
 * rooms' widths, `between` the partitions' thicknesses (0 for a dividing line). The outside
 * faces start at x 0.
 */
function row(inside: readonly number[], between: readonly number[]): FloorPlan {
  const t = 0.3
  const length = t * 2 + inside.reduce((a, b) => a + b, 0) + between.reduce((a, b) => a + b, 0)
  const half = t / 2
  const top = t + 5 + half
  const walls = [
    exterior('s', [half, half], [length - half, half], { thickness: t }),
    exterior('e', [length - half, half], [length - half, top], { thickness: t }),
    exterior('n', [length - half, top], [half, top], { thickness: t }),
    exterior('w', [half, top], [half, half], { thickness: t }),
  ]
  let x = t
  const sides = ['w']
  inside.forEach((width, i) => {
    x += width
    if (i === inside.length - 1) return
    const thick = between[i]!
    const at = Number((x + thick / 2).toFixed(6))
    walls.push(thick === 0 ? wall(`p${i + 1}`, [at, half], [at, top], { thickness: 0, height: 0, virtual: true }) : wall(`p${i + 1}`, [at, half], [at, top], { thickness: thick }))
    sides.push(`p${i + 1}`)
    x += thick
  })
  sides.push('e')
  const rooms = inside.map((_, i) => room(`r${i + 1}`, `Room ${i + 1}`, ['s', sides[i + 1]!, 'n', sides[i]!]))
  return parseFloorPlan({ version: '1', units: 'm', walls, rooms, openings: [] })
}

/** The south walls chain of a plan's floor. */
const southChain = (plan: FloorPlan): OutsideChain => outsideChains(buildFloorPlan(plan)).find((c) => c.side === 'bottom' && c.kind === 'wall' && !c.jog)!

/** A chain's parts between the places `at` along x, on the line y 0. */
function partsAt(at: readonly number[], like: Dimension): Dimension[] {
  return at.slice(1).map((x, i) => ({ ...like, id: `made-${i}`, from: { x: at[i]!, y: 0 }, to: { x, y: 0 }, value: x - at[i]! }))
}

const chainFindings = (plan: FloorPlan): Readonly<Record<string, unknown>>[] => chainsCheck.run(new CiContext(ciSetInMemory(plan))) as unknown as Readonly<Record<string, unknown>>[]
const coded = (found: readonly Readonly<Record<string, unknown>>[], code: string): Readonly<Record<string, unknown>>[] => found.filter((f) => f['code'] === code)

describe('dimension/wall-unmeasured (SHT-92)', () => {
  // A cabin 11.20 m long outside: walls 0.30 m, rooms 4.40, 3.00 and 3.00 m inside, two 0.10 m partitions.
  const cabin = row([4.4, 3, 3], [0.1, 0.1])

  it('finds none on the chain Grid draws: 0.30 + 4.40 + 0.10 + 3.00 + 0.10 + 3.00 + 0.30 = 11.20', () => {
    const chain = southChain(cabin)
    expect(chain.parts.map((d) => Number(d.value.toFixed(3)))).toEqual([0.3, 4.4, 0.1, 3, 0.1, 3, 0.3])
    expect(unmeasuredWalls(chain.parts, chain.along, chain.walls)).toEqual([])
    const found = chainFindings(cabin)
    expect(coded(found, 'dimension/wall-unmeasured')).toEqual([])
    expect(coded(found, 'dimension/chain-not-closed')).toEqual([])
  })

  it('fails a chain built to leave out the first partition\'s faces, naming it and the 4.40 m room that would fit', () => {
    const chain = southChain(cabin)
    // The first partition marked at its centre line, 4.75, as Grid marked a wall under 0.12 m before:
    // 0.30 4.45 3.05 0.10 3.00 0.30, still 11.20 in all.
    const made = partsAt([0, 0.3, 4.75, 7.8, 7.9, 10.9, 11.2], chain.parts[0]!)
    expect(Number(made.reduce((s, d) => s + d.value, 0).toFixed(6))).toBe(11.2)
    const faults = unmeasuredWalls(made, chain.along, chain.walls)
    expect(faults).toHaveLength(1)
    const [fault] = faults
    expect(fault!.walls).toEqual(['p1'])
    expect(fault!.part).toBeCloseTo(4.45, 9)
    expect(fault!.fits).toBeCloseTo(4.4, 9)
    expect(fault!.thickness).toBeCloseTo(0.1, 9)
    const f = wallUnmeasuredFinding(METRES, said('ci.thing.chain.plan', { kind: said('ci.chain.wall'), side: said('ci.chain.side.bottom'), floor: said('ci.thing.building') }), ['ground'], fault!)
    expect(f.code).toBe('dimension/wall-unmeasured')
    expect(f.severity).toBe('fail')
    expect(f.where).toEqual(['ground', 'p1'])
    expect(f.found).toBe('a part of 4.45 m runs into wall "p1", 0.10 m thick, with no mark at its face')
    expect(f.fits).toBe('4.40 m to its face, then 0.10 m for the wall')
  })

  it('fails a part that runs over a whole partition, 4.40 + 0.10 + 3.00 read as one 7.50 m figure', () => {
    const chain = southChain(cabin)
    const faults = unmeasuredWalls(partsAt([0, 0.3, 7.8, 7.9, 10.9, 11.2], chain.parts[0]!), chain.along, chain.walls)
    expect(faults.map((f) => [f.walls, Number(f.part.toFixed(3)), Number(f.fits.toFixed(3))])).toEqual([[['p1'], 7.5, 4.4]])
  })

  it('finds none for 3.60 and 3.90 m rooms with a 0.12 m partition: 0.30 + 3.60 + 0.12 + 3.90 + 0.30 = 8.22', () => {
    const plan = row([3.6, 3.9], [0.12])
    const chain = southChain(plan)
    expect(chain.parts.map((d) => Number(d.value.toFixed(3)))).toEqual([0.3, 3.6, 0.12, 3.9, 0.3])
    expect(coded(chainFindings(plan), 'dimension/wall-unmeasured')).toEqual([])
    // The rooms' figures alone, 3.60 + 3.90 = 7.50, the partition left out, do not make the chain.
    const faults = unmeasuredWalls(partsAt([0, 0.3, 3.9, 8.22 - 0.3, 8.22], chain.parts[0]!), chain.along, chain.walls)
    expect(faults.map((f) => f.walls)).toEqual([['p1']])
  })

  it('marks a dividing line between a kitchen and a living room once, at its line, and finds nothing', () => {
    const plan = row([4, 5], [0])
    const chain = southChain(plan)
    expect(chain.parts.map((d) => d.measuredTo)).toEqual([
      ['face', 'face'],
      ['face', 'centre-line'],
      ['centre-line', 'face'],
      ['face', 'face'],
    ])
    expect(coded(chainFindings(plan), 'dimension/wall-unmeasured')).toEqual([])
  })

  it('finds none on the sample house and two lab buildings, whose chains all close', () => {
    const house = parseFloorPlan(JSON.parse(readFileSync(resolve(__dirname, '../../../../../docs/samples/house.json'), 'utf8')))
    for (const [label, plan] of [
      ['sample house', house],
      ['townhouse', labPlan('A/scenarios/townhouse.json')],
      ['villa', labPlan('A/scenarios/villa.json')],
    ] as const) {
      const found = chainFindings(plan)
      expect(coded(found, 'dimension/wall-unmeasured'), label).toEqual([])
      expect(coded(found, 'dimension/chain-not-closed'), label).toEqual([])
    }
  })
})
