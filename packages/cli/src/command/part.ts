/**
 * SHT-79: `grid part`, a drawing part written to the project: its SVG and, beside it, its anchors
 * as `<name>.part.json` (`sheet/parts`). A bare name goes into `exports/` beside the plan, as
 * every export does; a name with a folder is written where it says, inside the project. It reads
 * the plan and writes only the part's two files.
 */
import path from 'node:path'
import { say } from '@ongrid/floorplan/messages'
import { pathProblem, type Project } from '../fs/projectFiles'
import { EXPORTS_DIR } from '../export/projectExports'
import { anchorsFileOf, drawPart, type Part, type PartRequest } from '../sheet/parts'
import { writeBesidePlan } from './export'
import type { LoadedPlan } from './plan'

/** An out name Grid cannot write the part to: one line. */
export class PartOutRefused extends Error {
  override readonly name = 'PartOutRefused'
}

/** A part written: its files, relative to the project folder, and the part itself. */
export interface PartWritten {
  readonly svg: string
  readonly anchors: string
  readonly part: Part
}

/** The out name checked: an `.svg` file inside the project, not the plan. */
function outChecked(out: string): string {
  if (path.extname(out).toLowerCase() !== '.svg') throw new PartOutRefused(say('en', 'part.out'))
  const problem = pathProblem(out)
  if (problem !== null) throw new PartOutRefused(`${JSON.stringify(out)}: ${problem}.`)
  return out
}

/** Draws the part and writes it with its anchors. Throws `PartRefused` or `PartOutRefused`. */
export function writePart(project: Project, planFile: string, loaded: LoadedPlan, request: PartRequest, out: string): PartWritten {
  const svgName = outChecked(out)
  const anchorsName = anchorsFileOf(svgName)
  const plain = path.basename(svgName) === svgName && !svgName.includes('\\')
  const target = (given: string): string => (plain ? path.join(path.dirname(planFile), EXPORTS_DIR, given) : given)
  const paths = [svgName, anchorsName].map((given) => project.writable(target(given)))
  if (paths.includes(project.resolve(planFile))) throw new PartOutRefused(say('en', 'part.files.distinct'))
  const part = drawPart(loaded.plan, request, loaded.text === undefined ? {} : { text: loaded.text })
  const write = (given: string, body: string): string => project.relative(plain ? writeBesidePlan(project, planFile, given, body) : project.writeFile(given, body))
  return { svg: write(svgName, part.svg), anchors: write(anchorsName, `${JSON.stringify(part.anchors, null, 2)}\n`), part }
}
