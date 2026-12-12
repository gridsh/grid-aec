/**
 * SHT-82: `grid_compose`, the tool server's side of `grid compose` (`sheet/compose/`): the SVG
 * pages an agent composed itself made into one PDF, with what is on each page beside it in
 * `<set>.parts.json`.
 */
import { PathRefused, PATH_MAX } from '../fs/projectFiles'
import { composeData, composeFolder } from '../sheet/compose/composeFolder'
import { ComposeRefused } from '../sheet/compose/page'
import { listSchema, NULLABLE_NUMBER, NUMBER, objectSchema, projectOf, STRING, ToolRefusal, type GridTool } from './toolkit'

export const COMPOSE_TOOL_NAME = 'grid_compose'

const BOX = { type: ['array', 'null'], items: NUMBER, description: 'Left, top, right and bottom on the page, in millimetres from its top-left corner; null for a part with nothing drawn.' } as const

export const composeTool: GridTool = {
  name: COMPOSE_TOOL_NAME,
  title: 'Make one PDF of your own SVG pages',
  hint: 'write-file',
  description:
    'Use this when you composed the set\'s pages yourself, one SVG file per page with Grid\'s drawing parts placed on them, and the person wants them as one PDF. '
    + 'Give folder, the folder of pages inside the project: each .svg file is a page, in file-name order, its size the root svg\'s width and height in mm (width="420mm" height="297mm"). They are drawn as vector, text as text, in the faces Grid ships (a family Grid does not carry is drawn in its sans and named in the answer). '
    + 'Draw with svg, g, path, line, polyline, polygon, rect, circle, ellipse, text and tspan, with fill, stroke, widths, dashes, transforms and font size, weight and anchor: anything else is refused, the page and the element named (docs/composed-sets.md). '
    + 'Beside the PDF it writes <set>.parts.json: on each page, every Grid part found (data-grid-part) with its plan hash, its scale and the scale it prints at, its transform and its box; every text with its box and size; every line outside the parts; all in page millimetres. '
    + 'Draw the drawings on the pages with grid_part, and check the PDF against the plan with grid_ci composed= after each round and before you hand it over. '
    + 'Do not use for the set Grid lays out itself (grid_sheet).',
  args: {
    folder: { type: 'string', required: true, maxLength: PATH_MAX, description: 'The folder of SVG pages, inside the project folder.', examples: ['sheets', 'set/pages'] },
    out: { type: 'string', maxLength: PATH_MAX, description: 'The PDF to write, inside the project folder, ending in .pdf; <folder>.pdf beside the folder when left out. The parts file is written beside it.', examples: ['exports/set.pdf'] },
    title: { type: 'string', maxLength: 500, description: 'The title in the PDF\'s properties; the name of the PDF, less .pdf, when left out.', examples: ['Garden studio, planning set'] },
  },
  outputSchema: objectSchema({
    pdf: { ...STRING, description: 'The PDF written, relative to the project folder.' },
    parts: { ...STRING, description: 'The parts file written beside it, relative to the project folder.' },
    pages: listSchema(objectSchema({
      page: { ...NUMBER, description: 'The page\'s place in the set, a number from 1.' },
      file: { ...STRING, description: 'The page\'s SVG, as named in the folder.' },
      width: { ...NUMBER, description: 'The page\'s width in millimetres.' },
      height: { ...NUMBER, description: 'The page\'s height in millimetres.' },
      parts: listSchema(objectSchema({
        part: { ...STRING, description: 'The part, as its data-grid-part names it: plan:ground.' },
        scale: { ...NULLABLE_NUMBER, description: 'The scale Grid drew it at, the denominator (no unit): 50 for 1:50; null where it names none.' },
        placedScale: { ...NULLABLE_NUMBER, description: 'The scale it prints at on the page, the denominator (no unit): 100 for a 1:50 part placed at half size.' },
        box: BOX,
      })),
      texts: { ...NUMBER, description: 'The count of texts on the page, each in the parts file with its box and size.' },
    })),
    notCarried: { ...listSchema(STRING), description: 'The font families the pages name that Grid does not carry, drawn in its sans.' },
  }),
  async run(args, context) {
    const project = projectOf(context)
    try {
      const done = await composeFolder(project, {
        folder: args['folder'] as string,
        ...(args['out'] === undefined ? {} : { out: args['out'] as string }),
        ...(args['title'] === undefined ? {} : { title: args['title'] as string }),
        ...(context.language === undefined ? {} : { language: context.language }),
      })
      return { text: done.lines.join('\n'), data: composeData(project, done) }
    } catch (error) {
      if (error instanceof ComposeRefused || error instanceof PathRefused) throw new ToolRefusal(error.message, { cause: error })
      throw error
    }
  },
}
