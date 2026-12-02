import { describe, expect, it } from 'vitest'
import { checkDrawRequest } from '../draw'
import { labelledOf } from '../labelsArg'
import { UsageError } from '../options'

/** VEW-116: `--labels` reads one of three words, and only a floor plan takes it. */
describe('--labels', () => {
  it('reads rooms, units and none, and nothing as nothing', () => {
    expect(labelledOf(undefined)).toBeUndefined()
    for (const word of ['rooms', 'units', 'none'] as const) expect(labelledOf(word)).toBe(word)
  })

  it('refuses another word by name', () => {
    expect(() => labelledOf('some')).toThrow(UsageError)
    expect(() => labelledOf('some')).toThrow('--labels "some" is not a choice: use rooms, units, none.')
    expect(() => checkDrawRequest({ png: false, labels: 'some' })).toThrow('use rooms, units, none')
  })

  it('is for a floor plan, not the 3D model, a facade or the site plan', () => {
    expect(() => checkDrawRequest({ png: false, labels: 'none' })).not.toThrow()
    expect(() => checkDrawRequest({ png: false, threeD: true, labels: 'none' })).toThrow('--labels sets the room labels of a floor plan')
    expect(() => checkDrawRequest({ png: false, facade: 'north', labels: 'none' })).toThrow('--labels is for a floor plan, not a facade')
    expect(() => checkDrawRequest({ png: false, site: true, labels: 'none' })).toThrow('--labels does not go with --site')
  })
})
