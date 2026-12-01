/**
 * SHT-46: the client sheet's views pages: the plan's saved views (VEW-3), 2 to 4 to a page, each
 * with its caption. The sheet words choose which and in what order (`views`) and how many to a
 * page (`viewsPerPage`); left out, every saved view is printed, captioned by its name, 4 to a page.
 * Pure: each view is its camera record, as `grid draw --view` takes it; `sheetDecor.ts` draws it.
 */
import { cameraRecord, findView, viewSetting, type CameraRecord } from '@ongrid/floorplan/geometry'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { SHEET_VIEWS_MAX, VIEWS_PER_PAGE, type SheetView, type SheetWords } from '@ongrid/floorplan/types/sheet'
import type { Body, Words } from './pages'

/** One saved view on a views page: the camera it is taken with and the caption under it. */
export interface PrintedView {
  readonly camera: CameraRecord
  readonly caption: string
}

/** A views page's picture: its views, and how many a page holds, so every views page has cells of one size. */
export interface ViewsPicture {
  readonly kind: 'views'
  readonly views: readonly PrintedView[]
  readonly perPage: number
}

/** The views the words ask for, by name, in their order; every saved view, captioned by its name, when they ask for none. A name the plan does not save is left out (`sheetBranding` refuses it first). */
export function printedViews(plan: FloorPlan, words: SheetWords | null): PrintedView[] {
  const saved = plan.views ?? []
  const asked: readonly SheetView[] = words?.views ?? saved.slice(0, SHEET_VIEWS_MAX).map((view) => ({ view: view.name }))
  return asked.flatMap((wanted) => {
    const view = findView(saved, wanted.view)
    return view === null ? [] : [{ camera: cameraRecord(plan, viewSetting(view)), caption: wanted.caption ?? view.name }]
  })
}

/** The views pages of a client sheet; none when the plan saves no view or the words ask for none. */
export function viewsBodies(plan: FloorPlan, words: SheetWords | null, title: string, w: Words): Body[] {
  const views = printedViews(plan, words)
  const perPage = words?.viewsPerPage ?? VIEWS_PER_PAGE.max
  const pageTitle = w.say('sheet.views')
  const bodies: Body[] = []
  for (let i = 0; i < views.length; i += perPage) {
    bodies.push({
      kind: 'views', floor: null, topLine: `${title} / ${pageTitle}`, title: pageTitle, subtitle: null,
      paragraphs: [], figures: [], table: null, notes: [],
      picture: { kind: 'views', views: views.slice(i, i + perPage), perPage },
    })
  }
  return bodies
}
