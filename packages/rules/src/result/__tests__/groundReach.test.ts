/**
 * SHT-95: grid check names a raised door with no way down in front of it, an open edge over a
 * drop and a deck reached only from inside, as worth a look, with their figures; a door on a
 * floor 3.00 m up stays `opening/door-out-above-ground`.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { loadLanguage } from '@ongrid/floorplan/messages'
import { cabinWithLanding, loftOverLiving, raisedCabin, upperDoor } from '@ongrid/floorplan/test-support/plans'
import { inspectPlan } from '../..'

beforeAll(async () => {
  await loadLanguage('es')
})

const OURS = ['opening/door-no-steps', 'floor/edge-unguarded', 'item/deck-no-way-down']
const ours = (codes: readonly string[]): string[] => codes.filter((code) => OURS.includes(code))

describe('ways down to the ground in grid check', () => {
  it('names the cabin door 0.45 m above the ground, with the step it needs and its fix', () => {
    const line = inspectPlan(raisedCabin()).lines.find((l) => l.code === 'opening/door-no-steps')!
    expect(line.kind).toBe('worth-a-look')
    expect(line.thing).toEqual({ kind: 'opening', id: 'front' })
    expect(line.message).toBe('Door "front" opens above the ground with no steps in front of it')
    expect(line.found).toBe('Door "front" opens 0.45 m above the ground outside it, to the south, with no steps, ramp, deck or landing drawn in front of it.')
    expect(line.needed).toBe('steps, a ramp, a deck or a landing drawn down to the ground in front of a door whose floor stands more than 0.18 m above it')
    expect(line.fix).toContain('grid_add_item')
  })

  it('says it in Spanish', () => {
    const line = inspectPlan(raisedCabin(), { language: 'es' }).lines.find((l) => l.code === 'opening/door-no-steps')!
    expect(line.found).toBe('La puerta "front" se abre a 0,45 m sobre el terreno exterior, hacia el sur, sin escalones, rampa, tarima ni rellano dibujados delante.')
  })

  it('names the landing reached only from inside, and the loft\'s open edge with its drop', () => {
    expect(ours(inspectPlan(cabinWithLanding()).lines.map((l) => l.code))).toEqual(['item/deck-no-way-down'])
    const edge = inspectPlan(loftOverLiving()).lines.find((l) => l.code === 'floor/edge-unguarded')!
    expect(edge.thing).toEqual({ kind: 'room', id: 'loft' })
    expect(edge.found).toContain('a drop of 2.66 m')
    expect(edge.needed).toContain('more than 0.60 m')
    expect(ours(inspectPlan(loftOverLiving(true)).lines.map((l) => l.code))).toEqual([])
  })

  it('leaves the door on a floor 3.00 m above the ground to opening/door-out-above-ground', () => {
    const codes = inspectPlan(upperDoor(false)).lines.map((l) => l.code)
    expect(codes).toContain('opening/door-out-above-ground')
    expect(ours(codes)).toEqual([])
  })
})
