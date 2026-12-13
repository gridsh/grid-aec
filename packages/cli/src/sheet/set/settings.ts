/**
 * SHT-66 (C47): the construction set's settings, as the set is drawn with them. Each field is
 * taken from the first that states it: the plan's own `sheets`, then the words file beside the
 * plan (`<plan>.sheet.json`, its `sheets`), then the project's `firm-standards.json` (its
 * `sheets`), then the template. The template is ISO (A3, metric, `A-01`) when none states one.
 * SHT-75: the list of sheets is the words file's (`list`, this plan's own), else the firm's.
 *
 * Pure: settings in, settings out. A paper Grid does not print on is refused, naming the papers.
 */
import { say, type Language } from '@ongrid/floorplan/messages'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { SET_SCHEDULES, type SetSchedule, type SetTemplate, type SheetFileSettings, type SheetSettings } from '@ongrid/floorplan/types/sheet'
import { EVERY_PAPER, type PaperName } from '../drawingPapers'
import { paperKey } from '../usPapers'

/** The firm's sheet settings (`firm-standards.json`): the plan's own, and the sheet list and language a firm keeps for every project. */
export interface FirmSheets extends SheetSettings {
  /** The families the set prints, in its order, by name (`SET_FAMILY_NAMES`); every family Grid draws when left out. */
  readonly list?: readonly string[]
  /** The language the set's words are written in, when neither the call nor the plan says. */
  readonly language?: Language
}

export interface SetSettings {
  readonly template: SetTemplate
  readonly paper: PaperName
  /**
   * SHT-101: whether a setting states the paper. When none does, the set chooses its paper with
   * its scale (`paperChoice.ts`), and `paper` is the template's until it has.
   */
  readonly paperStated?: boolean
  /** N in 1:N for each kind of view, when stated; the largest usual scale that fits when not. */
  readonly scales: { readonly plan?: number; readonly elevation?: number; readonly section?: number }
  readonly north: boolean
  readonly dimensions: { readonly overall: boolean; readonly rooms: boolean }
  readonly schedules: readonly SetSchedule[]
  readonly status: string | null
  readonly drawnBy: string | null
  readonly checkedBy: string | null
  /** The families the plan's words file lists, else the firm's, in order; null for every family Grid draws, in Grid's order. */
  readonly list: readonly string[] | null
}

/** The paper each template prints on when none is stated: A3 and ANSI B (11 x 17 in), the two an office prints a small set on. */
export const TEMPLATE_PAPER: Readonly<Record<SetTemplate, PaperName>> = { iso: 'A3', us: 'ANSI B' }

/** Thrown for settings the set cannot be drawn with; the message says what to give. */
export class SetSettingsRefused extends Error {
  override readonly name = 'SetSettingsRefused'
}

/** A paper by its name as written in the settings, in any case: `a1`, `ARCH D`, `ansi-b`. */
export function setPaper(text: string, language: Language): PaperName {
  const paper = EVERY_PAPER.find((name) => paperKey(name) === paperKey(text.trim()))
  if (paper === undefined) throw new SetSettingsRefused(say(language, 'sheet.set.refused.paper', { paper: text, papers: EVERY_PAPER.join(', ') }))
  return paper
}

/** The settings the set is drawn with: the plan's, then the words file's, then the firm's, then the template's. */
export function setSettings(plan: Pick<FloorPlan, 'sheets'>, besidePlan: SheetFileSettings | undefined, firm: FirmSheets | null, language: Language): SetSettings {
  const sources: readonly SheetSettings[] = [plan.sheets ?? {}, besidePlan ?? {}, firm ?? {}]
  const first = <K extends keyof SheetSettings>(key: K): SheetSettings[K] | undefined => sources.find((one) => one[key] !== undefined)?.[key]
  const template: SetTemplate = first('template') ?? 'iso'
  const stated = first('paper')
  const scales = { ...(firm?.scales ?? {}), ...(besidePlan?.scales ?? {}), ...(plan.sheets?.scales ?? {}) }
  const dimensions = { ...(firm?.dimensions ?? {}), ...(besidePlan?.dimensions ?? {}), ...(plan.sheets?.dimensions ?? {}) }
  return {
    template,
    paper: stated === undefined ? TEMPLATE_PAPER[template] : setPaper(stated, language),
    paperStated: stated !== undefined,
    scales,
    north: first('north') ?? true,
    dimensions: { overall: dimensions.overall ?? true, rooms: dimensions.rooms ?? true },
    schedules: first('schedules') ?? SET_SCHEDULES,
    status: first('status') ?? null,
    drawnBy: first('drawnBy') ?? null,
    checkedBy: first('checkedBy') ?? null,
    // SHT-75: the plan's own list wins over the firm's, as every other field does.
    list: besidePlan?.list ?? firm?.list ?? null,
  }
}

/**
 * SHT-86: the composed set a plan's words file names (`composed`, the PDF `grid compose` wrote,
 * relative to the project), which `grid ci` checks in place of Grid's own set; null when it names none.
 */
export function composedOfWords(words: { readonly composed?: string } | null): string | null {
  return words?.composed ?? null
}
