/**
 * SHT-66: what every family of the construction set is handed, and what it gives back. A family
 * is a module of its own in this folder that returns its pages (`SetPage`), laid out on the set's
 * paper with the set's title block; `families.ts` lists them in the set's order.
 */
import type { Language } from '@ongrid/floorplan/messages'
import type { SheetWords } from '@ongrid/floorplan/types/sheet'
import type { LoadedPlan } from '../../command/plan'
import type { MeasureText, TitleBlock } from '../drawingSheet'
import type { BriefAssumption } from './coverWords'
import type { SetPage, SetPaper } from './page'
import type { SetRevisions } from './revisions'
import type { SetSettings } from './settings'

export interface SetContext {
  /** The plan as the set draws it: in the set's display units (`build.ts`), frozen. */
  readonly loaded: LoadedPlan
  readonly settings: SetSettings
  readonly paper: SetPaper
  readonly language: Language
  readonly measure: MeasureText
  readonly date: Date
  /** The project's name, as the title block heads it (with the site's name and address after it). */
  readonly project: string
  /** The words file beside the plan, for the client, architect and revision; null when there is none. */
  readonly words: SheetWords | null
  /** The set's title block for a page of this title, at this scale (null: drawn to no scale). */
  readonly block: (title: string, scale: string | null, width?: number) => TitleBlock
  /** N in 1:N of the plans, once they are laid out; the other views start from it. Null before. */
  readonly planScale: number | null
  /** SHT-74: the plan's issues and what each changed, for the schedules' marked rows; null when it has none. */
  readonly revisions?: SetRevisions | null
  /** SHT-75: the wishes the brief beside the plan marks assumed, for the cover to ask the person to confirm. */
  readonly briefAssumed?: readonly BriefAssumption[]
}

/** What a family's index needs of each sheet: the pages made, numbered, in the set's order. */
export interface SetFamily {
  /** Its pages. A family that indexes the set (the cover) is made last and is handed every other page, numbered. */
  readonly pages: (context: SetContext, others: readonly SetPage[]) => SetPage[] | Promise<SetPage[]>
}
