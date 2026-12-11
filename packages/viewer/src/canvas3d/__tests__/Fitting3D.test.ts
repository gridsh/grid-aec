/**
 * MOD-5: a part the plan states is drawn in its material's tone, in the lightness of the look it is in.
 */
import { describe, expect, it } from 'vitest'
import { FITTING_TONES } from '@ongrid/floorplan/geometry'
import { DARK_COLORS_3D, LIGHT_COLORS_3D } from '../../still'
import { fittingColour } from '../Fitting3D'

const lightness = (hex: string): number => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  return (r! + g! + b!) / 3
}

describe('the colour of a fitting', () => {
  it('is the material\'s own tone in the light look', () => {
    for (const [material, tone] of Object.entries(FITTING_TONES)) expect(fittingColour(material, LIGHT_COLORS_3D.wallInterior)).toBe(tone)
  })

  it('is darker in the dark look, as its walls are', () => {
    for (const material of Object.keys(FITTING_TONES)) {
      expect(lightness(fittingColour(material, DARK_COLORS_3D.wallInterior))).toBeLessThan(lightness(FITTING_TONES[material]!))
    }
  })

  it('is the look\'s colour for a material with no tone of its own', () => {
    expect(fittingColour('unknown', DARK_COLORS_3D.wallInterior)).toBe(DARK_COLORS_3D.wallInterior)
  })
})
