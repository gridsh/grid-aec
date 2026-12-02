/**
 * CMD-132: the `french_figures` argument of `grid_areas`: the figures France's habitable, lot and
 * floor areas are measured by, as the person gives them from the document they measure by, with
 * where they come from. Grid holds none of them: with a figure missing, the measures that need it
 * give no figure, and the answer says which figures they need.
 */
import { UNSAFE_TEXT } from '../command/planText'
import { ToolRefusal, type ArgSpec } from './toolkit'
import type { FrenchFigures } from '../quantities/frenchAreas'

/** The longest source the figures may carry, in characters. */
const SOURCE_MAX = 300
/** The range a height, a lot and a share may take: a unit slip caught, no figure judged. */
const HEIGHT_LEAST = 0.5
const HEIGHT_MOST = 6
const LOT_MOST = 1000

const FIELDS = ['lowest_height', 'smallest_lot', 'common_share', 'source'] as const

export const FRENCH_FIGURES_ARG: ArgSpec = {
  type: 'object',
  description: 'France only: figures the person gives from the document they measure by, with source. Grid holds none; a measure missing one gives no figure and names it. Never make them up.',
  examples: [{ lowest_height: 2, smallest_lot: 5, common_share: 0.05, source: 'The figures the person read in the document they measure by' }],
  schema: {
    type: 'object',
    properties: {
      lowest_height: { type: 'number', minimum: HEIGHT_LEAST, maximum: HEIGHT_MOST, description: 'Metres; floor under it not counted.' },
      smallest_lot: { type: 'number', minimum: 0, maximum: LOT_MOST, description: 'm²; a smaller lot has no lot area.' },
      common_share: { type: 'number', minimum: 0, maximum: 1, description: 'Floor area share off for common parts.' },
      source: { type: 'string', maxLength: SOURCE_MAX, description: 'Where they come from.' },
    },
    required: ['source'],
    additionalProperties: false,
    minProperties: 2,
  },
  read(value) {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new ToolRefusal('french_figures takes an object with source and at least one figure.')
    const given = value as Record<string, unknown>
    if (Object.keys(given).some((field) => !(FIELDS as readonly string[]).includes(field))) throw new ToolRefusal(`french_figures takes ${FIELDS.join(', ')} only.`)
    const source = given['source']
    if (typeof source !== 'string' || source.trim() === '') throw new ToolRefusal('french_figures.source takes where the figures come from, in the person\'s words.')
    if (source.length > SOURCE_MAX || UNSAFE_TEXT.test(source)) throw new ToolRefusal(`french_figures.source takes one line of at most ${SOURCE_MAX} characters.`)
    const number = (field: string, least: number, most: number): number | undefined => {
      const v = given[field]
      if (v === undefined) return undefined
      if (typeof v !== 'number' || !Number.isFinite(v) || v < least || v > most) throw new ToolRefusal(`french_figures.${field} takes a number from ${least} to ${most}.`)
      return v
    }
    const lowestHeight = number('lowest_height', HEIGHT_LEAST, HEIGHT_MOST)
    const smallestLot = number('smallest_lot', 0, LOT_MOST)
    const commonShare = number('common_share', 0, 1)
    if (lowestHeight === undefined && smallestLot === undefined && commonShare === undefined) throw new ToolRefusal('french_figures takes at least one figure beside source.')
    const out: FrenchFigures = {
      source: source.trim(),
      ...(lowestHeight === undefined ? {} : { lowestHeight }),
      ...(smallestLot === undefined ? {} : { smallestLot }),
      ...(commonShare === undefined ? {} : { commonShare }),
    }
    return out
  },
}
