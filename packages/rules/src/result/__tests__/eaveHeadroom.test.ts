/**
 * SHT-96: grid check names a door whose way out passes under the roof's edge too low, a head close
 * under the roof and a window the roof's edge crosses, as worth a look, with their figures.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { loadLanguage } from '@ongrid/floorplan/messages'
import { eaveCabin, eaveDoor, eaveWindow, FIFTY, LOW_EAVES, SHALLOW, STEEP } from '@ongrid/floorplan/test-support/plans'
import { inspectPlan } from '../..'

beforeAll(async () => {
  await loadLanguage('es')
})

const OURS = ['opening/eave-low', 'opening/head-at-roof', 'opening/eave-over-window']
const ours = (codes: readonly string[]): string[] => codes.filter((code) => OURS.includes(code))

describe("headroom under the roof's edge in grid check", () => {
  it('names the door under the 45 degree cabin\'s edge at 1.75 m, with what it needs and its fix', () => {
    const line = inspectPlan(eaveCabin(STEEP, [eaveDoor('front', 's', 2.55)])).lines.find((l) => l.code === 'opening/eave-low')!
    expect(line.kind).toBe('worth-a-look')
    expect(line.thing).toEqual({ kind: 'opening', id: 'front' })
    expect(line.message).toBe('Door "front" opens under the roof\'s edge, lower than a person walks out')
    expect(line.found).toContain('comes down to 1.75 m, under the 2.10 m it needs')
    expect(line.needed).toBe('the roof\'s edge over the way out of a door at least as high as the door\'s head and 2.00 m over its threshold')
    expect(line.fix).toContain('overhang')
  })

  it('says it in Spanish', () => {
    const line = inspectPlan(eaveCabin(STEEP, [eaveDoor('front', 's', 2.55)]), { language: 'es' }).lines.find((l) => l.code === 'opening/eave-low')!
    expect(line.found).toBe(
      'El borde del tejado sobre la salida de la puerta "front" baja hasta 1,75 m, por debajo de los 2,10 m que necesita: lo más alto entre su dintel a 2,10 m y 2,00 m para pasar caminando; un vuelo de como mucho 0,15 m en ese lado lo despeja, o el alero a 2,75 m.'
    )
  })

  it('names the head 0 mm under the roof, and each window the 50 degree roof\'s edge crosses', () => {
    const head = inspectPlan(eaveCabin(LOW_EAVES, [eaveDoor('front', 's', 2.55)])).lines.find((l) => l.code === 'opening/head-at-roof')!
    expect(head.kind).toBe('worth-a-look')
    expect(head.needed).toBe('at least 150 mm between the head of an opening and the roof\'s underside at either face of its wall')
    const windows = inspectPlan(eaveCabin(FIFTY, [eaveWindow('w1', 's', 0.8), eaveWindow('w2', 's', 4)])).lines.filter((l) => l.code === 'opening/eave-over-window')
    expect(windows.map((l) => l.thing.id)).toEqual(['w1', 'w2'])
  })

  it('names none of them under the 30 degree roof', () => {
    const codes = inspectPlan(eaveCabin(SHALLOW, [eaveDoor('front', 's', 2.55), eaveWindow('w1', 's', 0.8)])).lines.map((l) => l.code)
    expect(ours(codes)).toEqual([])
  })
})
