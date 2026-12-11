/**
 * QAR-22: the set as `grid ci` and `grid_ci` read it from the project (the plan, the brief beside
 * it and the firm's sheet list in the `firm-standards.json` beside it) and as `ciPlan` is given
 * it in memory. Both make the same `CiSet`, so all three answer alike.
 */
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { BriefRefused, parseBrief, readBrief } from '../brief/brief'
import type { FirmStandard } from '@ongrid/rules'
import { firmFileOf, FirmRefused, FIRM_FILE, FIRM_FILE_MAX_BYTES, parseFirmStandards } from '../firm/standards'
import { PathRefused, type Project } from '../fs/projectFiles'
import type { CiBrief, CiSet, CiSheets } from './context'
import { declaredSheets, declaredSheetsOfText } from './sheets'

/** The set of a plan file in a project: its brief and its firm's sheet list read from beside it. */
export function ciSetOfFile(project: Project, file: string, plan: FloorPlan): CiSet {
  const read = readBrief(project, file)
  const brief: CiBrief = { brief: read.brief, file: read.file, problem: read.problem }
  const firm = firmFileOf(file)
  const shown = project.relative(project.resolve(firm))
  // No firm's file is no list; one Grid cannot read is the firm checks' to name.
  const text = readOrNull(project, firm)
  const sheets: CiSheets = text === null ? { families: null, problem: null, file: shown } : { ...declaredSheetsOfText(text), file: shown }
  return { plan, brief, sheets, standards: text === null ? [] : firmStandardsOf(text) }
}

/**
 * SHT-97: the firm's own figures in its file's text, or its object, as `grid check` reads them; a
 * file Grid cannot read holds none here, and the firm checks of `grid check` name why.
 */
function firmStandardsOf(raw: unknown): readonly FirmStandard[] {
  try {
    return parseFirmStandards(typeof raw === 'string' ? JSON.parse(raw) : raw)
  } catch (error) {
    if (error instanceof FirmRefused || error instanceof SyntaxError) return []
    throw error
  }
}

function readOrNull(project: Project, file: string): string | null {
  try {
    return project.readText(file, FIRM_FILE_MAX_BYTES).text
  } catch (error) {
    if (error instanceof PathRefused) throw error
    return null
  }
}

/** What `ciPlan` is given beside the plan: the brief and the firm's standards, as objects or JSON text. */
export interface CiGiven {
  readonly brief?: unknown
  readonly project?: { readonly firmStandards?: unknown }
}

const parsed = (value: unknown): unknown => (typeof value === 'string' ? JSON.parse(value) : value)

/** The set of a plan in memory, with the brief and the firm's standards given beside it. */
export function ciSetInMemory(plan: FloorPlan, given: CiGiven = {}): CiSet {
  let brief: CiBrief = { brief: null, file: null, problem: null }
  if (given.brief !== undefined && given.brief !== null) {
    try {
      brief = { brief: parseBrief(parsed(given.brief)), file: null, problem: null }
    } catch (error) {
      if (!(error instanceof BriefRefused) && !(error instanceof SyntaxError)) throw error
      brief = { brief: null, file: null, problem: error.message }
    }
  }
  const firm = given.project?.firmStandards
  const sheets: CiSheets =
    firm === undefined || firm === null
      ? { families: null, problem: null, file: FIRM_FILE }
      : { ...(typeof firm === 'string' ? declaredSheetsOfText(firm) : declaredSheets(firm)), file: FIRM_FILE }
  return { plan, brief, sheets, standards: firm === undefined || firm === null ? [] : firmStandardsOf(firm) }
}
