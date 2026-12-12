/**
 * `grid_figures` (SHT-90): a plan's key figures, the ones a cover, a note or a report gives of the
 * building, as Grid's own cover prints them (`quantities/keyFigures.ts`): the footprint and the
 * plot, the areas, the outdoor spaces, the storeys, the heights of the roofs, their pitches, the
 * glass of the walls that are mostly glass, and the counts. Each in the plan's display units, with
 * its value, unit and printed text, and the words it answers to, which `grid ci --composed` reads
 * a composed set's lines by. The tool server's side of `grid figures` (`command/read.ts`).
 */
import { say } from '@ongrid/floorplan/messages'
import { figureWords, keyFigures } from '../quantities/keyFigures'
import { listSchema, NUMBER, objectSchema, PLAN_ARG, readPlan, STRING, type GridTool } from './toolkit'

export const FIGURES_TOOL_NAME = 'grid_figures'

const FIGURE = objectSchema({
  key: { ...STRING, description: 'The figure\'s id: footprint.length, plot.area, gross, net:<floor>, outdoor:<room>.area, deck:<item>.length, storeys, storeys.above, top.ground, ridge.ground:<floor>, eaves.floor:<floor>, pitch:<floor>, parapet.ground:<floor>, glass:<wall>, count.bedrooms, count.use:<use>, count.flats:<type>.' },
  kind: { type: 'string', enum: ['length', 'area', 'angle', 'count'], description: 'What it measures: a length, an area, an angle or a count.' },
  name: { ...STRING, description: 'What it is, in the answer\'s language.' },
  words: { ...listSchema(STRING), description: 'The words it answers to in a line of text, in the answer\'s language and in English, and the plan\'s own names.' },
  value: { ...NUMBER, description: 'The figure in the plan\'s display unit, the one unit names: metres, millimetres, feet, square metres, square feet, degrees or a count.' },
  unit: { ...STRING, description: 'That unit: m, cm, mm, ft, m², sq ft, ° or none for a count.' },
  text: { ...STRING, description: 'The figure as printed, as Grid\'s cover prints it: 7.39 m, 123.4 m², 50°, 3.' },
  metric: { ...NUMBER, description: 'The figure in metres, square metres, degrees, or the count.' },
  group: { ...STRING, description: 'The two sides of one size share a group: footprint, plot, outdoor:<room>, deck:<item>; the longer side first.' },
}, ['key', 'kind', 'name', 'words', 'value', 'unit', 'text', 'metric'])

export const figuresTool: GridTool = {
  name: FIGURES_TOOL_NAME,
  title: 'Key figures',
  hint: 'read',
  description:
    'Use this when you write a figure of the building in your own words: a cover\'s key figures, a note, a report, a caption. '
    + 'It gives the footprint (the outside length and width along the building\'s main directions) and the plot\'s; the net and gross internal areas, in all and by floor; each outdoor space\'s size and area (a deck, a terrace, a balcony); the storeys, in all, above and below the ground; each sloped roof\'s ridge and eaves above the lowest floor and above the ground, as the sections and elevations mark them, the top of the roof above the ground, each parapet\'s top; each roof\'s pitch; the glass area of each outside wall that is mostly glass; and the rooms by use, the bedrooms, doors, windows and flats by type. '
    + 'Each comes in the plan\'s display units, with its value, unit and text as Grid\'s own cover prints it, its value in metres, square metres or degrees (metric), and the words it answers to. '
    + 'Write the text it gives, or the value to the places you write: grid ci with composed reads every line of your pages that names a figure by these words and fails one that is not the figure here (pages/figure-differs). '
    + 'Do not use for every room\'s area (grid_areas), a door or window\'s size (grid_schedule), or a distance between two things (grid_measure).',
  args: {
    plan: PLAN_ARG,
  },
  outputSchema: objectSchema({
    display: { ...objectSchema({
      length: { ...STRING, description: 'The unit the plan shows lengths in: m, cm, mm, ft-in and the rest of the display units.' },
      area: { ...STRING, description: 'The unit the plan shows areas in: m2, ft2 and the rest.' },
      decimal: { ...STRING, description: 'The decimal mark the figures are written with: point or comma.' },
    }, ['length', 'area', 'decimal']), description: 'The plan\'s display units, which every value and text is in.' },
    figures: listSchema(FIGURE),
  }, ['display', 'figures']),
  run(args, context) {
    const { file, loaded } = readPlan(context, args['plan'])
    const language = context.language ?? loaded.plan.display?.language ?? 'en'
    const found = keyFigures(loaded.plan, { language })
    const figures = found.figures.map((figure) => ({
      key: figure.key,
      kind: figure.kind,
      name: figure.name,
      words: [...new Set([...figure.words.flatMap((word) => figureWords(word, language)), ...figure.names])],
      value: figure.value,
      unit: figure.unit,
      text: figure.text,
      metric: figure.metric,
      ...(figure.group === undefined ? {} : { group: figure.group }),
    }))
    const area = found.display.area === 'm2' ? 'm²' : found.display.area === 'ft2' ? 'sq ft' : found.display.area
    const lines = figures.length === 0
      ? [say(language, 'figure.answer.none')]
      : [
          say(language, 'figure.answer.head', { plan: file, length: found.display.length, area, count: figures.length }),
          ...figures.map((figure) => say(language, 'figure.answer.line', { name: figure.name, text: figure.text })),
        ]
    return { text: lines.join('\n'), data: { display: { length: found.display.length, area: found.display.area, decimal: found.display.decimal }, figures } }
  },
}
