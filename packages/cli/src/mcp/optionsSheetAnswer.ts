/**
 * CMD-72: `grid_sheet layout=options`: up to four plans of one brief printed side by side on A3
 * at one scale (`sheet/optionsSheet.ts`), each against the brief beside it. The options are the
 * files named in `options`, else the option files `grid_write_rooms options=` wrote beside the
 * plan. The sheet is written into the exports folder beside the plan, which need not exist: it
 * only names where the sheet goes.
 */
import { limit } from '@ongrid/floorplan/geometry/tolerances'
import { briefAnswer } from '../brief/answer'
import { optionFile } from '../brief/layout'
import { askedLanguage } from '../command/language'
import { exportBaseOf, writeBesidePlan } from '../command/export'
import { sheetDay } from '../sheet/sheetDay'
import { pageFile } from '../sheet/sheetFile'
import { planFileOf, projectOf, readPlan, ToolRefusal, type Answer, type ToolContext } from './toolkit'

const quoted = (text: string): string => JSON.stringify(text)

/** The answer of grid_sheet layout=options. */
export async function optionsSheetAnswer(args: Readonly<Record<string, unknown>>, context: ToolContext): Promise<Answer> {
  const project = projectOf(context)
  const planFile = planFileOf(project, args['plan'])
  const given = args['options'] as readonly string[] | undefined
  const files = given ?? Array.from({ length: limit('layoutOptions') }, (_, k) => optionFile(planFile, k)).filter((file) => project.exists(file))
  if (files.length === 0) throw new ToolRefusal(`No options to print: there is no option file beside ${quoted(planFile)}. Pass options, the plan files to print side by side.`)
  const options = files.map((file, k) => {
    const { file: read, loaded } = readPlan(context, file)
    return { label: String.fromCharCode(65 + k), file: project.relative(project.resolve(read)), loaded, lines: briefAnswer(project, read, loaded.plan).data.lines }
  })
  const { optionsSheet, OptionsDoNotFit } = await import('../sheet/optionsSheet')
  const { drawingSheetFiles, sheetMeasure } = await import('../sheet/drawingFiles')
  const first = options[0]!.loaded.plan
  const project0 = first.name ?? first.title ?? first.site?.name ?? exportBaseOf(planFile).base
  let laid: Awaited<ReturnType<typeof optionsSheet>>
  try {
    laid = optionsSheet(options, { project: project0, date: sheetDay(args['date'] as string | undefined), language: askedLanguage(args['language']) ?? 'en', measure: await sheetMeasure() })
  } catch (error) {
    if (error instanceof OptionsDoNotFit) throw new ToolRefusal(error.message, { cause: error })
    throw error
  }
  const made = await drawingSheetFiles([laid.sheet], `${project0}: ${laid.sheet.words.drawing}`)
  const stem = `${exportBaseOf(planFile).base}-options`
  const written = {
    pdf: project.relative(writeBesidePlan(project, planFile, `${stem}.pdf`, made.pdf)),
    svg: project.relative(writeBesidePlan(project, planFile, pageFile(stem, 1, 0, 'svg'), made.svgs[0]!)),
    png: project.relative(writeBesidePlan(project, planFile, pageFile(stem, 1, 0, 'png'), made.pngs[0]!)),
  }
  const lines = [
    `${options.length} option${options.length === 1 ? '' : 's'} side by side at ${laid.sheet.words.scale} (the largest usual scale every option fits its panel at), each against the brief beside it:`,
    ...laid.printed.map((p) => `  ${p.label}: ${quoted(p.file)}, ${p.drawn.map((d) => (d.count > 1 ? `${d.title} (${d.count} floors alike, drawn once)` : d.title)).join(', ')}; the brief: ${p.met} met, ${p.missed} missed${p.notPrinted > 0 ? `; ${p.notPrinted} line${p.notPrinted === 1 ? '' : 's'} not printed for room` : ''}.`),
    `Wrote ${quoted(written.pdf)}, ${quoted(written.svg)} and ${quoted(written.png)} in the project folder. Print the PDF at 100%, not fitted to the page, to keep the scale. Look at the picture before you describe it.`,
  ]
  return {
    text: lines.join('\n'),
    data: {
      written: written.pdf, layout: 'options', pages: [{ kind: 'options', title: laid.sheet.words.drawing }], leftOut: 0, note: null,
      svg: written.svg, png: written.png, scale: laid.sheet.scale, paper: laid.sheet.paper.name, svgs: [written.svg], pngs: [written.png],
      options: laid.printed,
    },
    image: { data: made.pngs[0]!, mimeType: 'image/png' },
  }
}
