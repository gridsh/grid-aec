/**
 * SHT-89: a composed set read as a whole (`pagesRead.ts`, `pagesList.ts`, `pagesTables.ts`): it
 * holds every kind of drawing its plan needs, its drawing list is the set, and its section marks
 * and sections answer each other. Each fails:
 *
 * - `pages/kind-missing`: a kind of drawing the plan needs that no part of the set is: a plan of
 *   each floor; two sections at least, and for each stair a section whose cut (C49, as the plans
 *   mark it) crosses it; an elevation of each side the building has a facade on; the site plan
 *   when the plan has a site to draw; a table holding the marks of each kind of tag the parts draw
 *   (doors, windows, walls); a drawing list. One line for each, naming what is missing. A kind left
 *   out on purpose is listed in the plan's `accepted` (C48), by `where`: the floor's id, the stair's
 *   room's id, the side (`north`), `sections`, `site`, `schedule:doors`, `schedule:windows`,
 *   `schedule:walls` or `list`.
 * - `pages/list-differs`: a row of a drawing list for a page the set lacks, a numbered page on no
 *   row, a row's title that is not its page's, or a row's scale that is not the scale its page's
 *   drawings print at (a page of drawings at two scales may say `as shown`, or give both). A page
 *   with no Grid part on it is held to its number and its title only.
 * - `pages/mark-missing`: a section part whose cut is marked on no plan part, and a section mark a
 *   plan part draws whose section no part of the set is. A plan part marks a section where its own
 *   text is the section's name within `pagesMarkReach` of one end of the cut. An elevation's mark
 *   is the composer's own text, and is not read.
 */
import { FACADE_SIDES, planFacade, planFloors, pointInPolygon, sitePlan, withPatterns, limit, tolerance, type Vec2 } from '@ongrid/floorplan/geometry'
import { wallTags } from '@ongrid/floorplan/geometry/wallTags'
import { joined, name, said, type Value } from '@ongrid/floorplan/messages'
import { openingSchedule } from '../../quantities/schedule'
import { sheetSectionLines } from '../../sheet/sideDrawings'
import { andThen, apply, type Matrix } from '../../sheet/parts/transform'
import type { CiCheck, CiContext } from '../context'
import type { CiComposed } from '../composed'
import { finding, fixOf, words, type CiFinding } from '../finding'
import { drawingLists, listKey, rowTitle, titleAgrees, type ListRow } from './pagesList'
import { composedSet, partPlace } from './pagesParts'
import { pageLabel, pageOverPaper, pageWhere, textPlace, type ComposedPage, type ComposedPart, type ComposedText } from './pagesRead'
import { tableCells } from './pagesTables'
import { cellMarks } from './pagesTags'

/** How many names a line lists before it counts the rest. */
const LISTED = 4

/** The scale a fix draws a missing part at: the set's own for its kind where it has one, else Grid's usual. */
const USUAL_FOR: Readonly<Record<string, number>> = { plan: 50, section: 100, elevation: 100, site: 200 }

/** The codes the two checks of a whole set give: a set of one page, made to show one other check, is never whole. */
export const WHOLE_SET_CODES: ReadonlySet<string> = new Set([
  'pages/kind-missing', 'pages/list-differs', 'pages/mark-missing', 'pages/sparse', 'pages/scale-small', 'pages/floors-apart',
])

interface Placed {
  readonly page: ComposedPage
  readonly part: ComposedPart
}

/** Every part of the set, with its page. */
const everyPart = (composed: CiComposed): Placed[] => composed.set.pages.flatMap((page) => page.parts.map((part) => ({ page, part })))

/** A scale's N as a line gives it: up to two decimals, no trailing zeros. */
const shown = (n: number): string => String(Math.round(n * 100) / 100)

/** The scale the set draws a kind at, most often; Grid's usual where it draws none. */
function setScale(placed: readonly Placed[], kind: string): number {
  const counts = new Map<number, number>()
  for (const { part } of placed) if (part.kind === kind && part.scale !== null) counts.set(part.scale, (counts.get(part.scale) ?? 0) + 1)
  const best = [...counts].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]
  return best?.[0] ?? USUAL_FOR[kind] ?? 100
}

/** Whether two segments cross or touch. */
function segmentsMeet(a: Vec2, b: Vec2, c: Vec2, d: Vec2): boolean {
  const side = (p: Vec2, q: Vec2, r: Vec2): number => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x)
  const d1 = side(c, d, a)
  const d2 = side(c, d, b)
  const d3 = side(a, b, c)
  const d4 = side(a, b, d)
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))
}

/** Whether a cut's line runs through a room's floor: an end inside it, or across one of its sides. */
function cutCrosses(from: Vec2, to: Vec2, polygon: readonly Vec2[]): boolean {
  if (polygon.length < 3) return false
  if (pointInPolygon(from, polygon) || pointInPolygon(to, polygon)) return true
  return polygon.some((p, i) => segmentsMeet(from, to, p, polygon[(i + 1) % polygon.length]!))
}

interface Stair {
  readonly ids: string[]
  readonly name: string
  readonly polygons: (readonly Vec2[])[]
}

/** The plan's stairs: its rooms used as stair, those of one stair on its floors joined where their boxes overlap. */
function planStairs(context: CiContext): Stair[] {
  const rooms = context.survey.rooms.filter((room) => room.facts.use === 'stair' && room.polygon.length >= 3)
  const box = (polygon: readonly Vec2[]): [number, number, number, number] => [Math.min(...polygon.map((p) => p.x)), Math.min(...polygon.map((p) => p.y)), Math.max(...polygon.map((p) => p.x)), Math.max(...polygon.map((p) => p.y))]
  const stairs: { ids: string[]; name: string; polygons: (readonly Vec2[])[]; boxes: [number, number, number, number][] }[] = []
  const near = tolerance('noLength')
  for (const room of rooms) {
    const b = box(room.polygon)
    const joins = stairs.find((stair) => stair.boxes.some((o) => Math.min(o[2], b[2]) - Math.max(o[0], b[0]) > near && Math.min(o[3], b[3]) - Math.max(o[1], b[1]) > near))
    if (joins === undefined) stairs.push({ ids: [room.facts.id], name: room.facts.name.trim() === '' ? room.facts.id : room.facts.name, polygons: [room.polygon], boxes: [b] })
    else {
      joins.ids.push(room.facts.id)
      joins.polygons.push(room.polygon)
      joins.boxes.push(b)
    }
  }
  return stairs
}

/** The kinds of tag a table can hold. */
type TagKind = 'doors' | 'windows' | 'walls'

function kindFindings(context: CiContext, composed: CiComposed): CiFinding[] {
  const plan = context.plan
  const set = composed.set
  const placed = everyPart(composed)
  const drawnOf = (kind: string): Set<string> => new Set(placed.filter(({ part }) => part.kind === kind && part.of !== null).map(({ part }) => part.of!))
  const about = said('ci.thing.composedSet', { pdf: name(set.pdf) })
  const out: CiFinding[] = []
  const missing = (where: readonly string[], found: string, fits: string): void => {
    out.push(finding({ code: 'pages/kind-missing', severity: 'fail', where, about, found, fits, fix: fixOf('pages/kind-missing') }))
  }
  const command = (kind: string, what: string): string => `grid part ${composed.planFile} --kind ${kind}${what} --scale ${shown(setScale(placed, kind))} --out <file.svg>`

  // A plan of each floor.
  const plans = drawnOf('plan')
  for (const floor of planFloors(plan)) {
    if (plans.has(floor.id)) continue
    missing([floor.id], words('ci.found.kindPlan', { floor: context.floor(floor.id) }), words('ci.fits.kindPart', { command: command('plan', ` --floor ${floor.id}`) }))
  }

  // Two sections at least, and one across each stair.
  const cuts = sheetSectionLines(plan)
  const sections = drawnOf('section')
  if (sections.size < 2) {
    const more = cuts.filter((cut) => !sections.has(cut.label)).map((cut) => name(cut.label))
    missing(['sections'], words(sections.size === 0 ? 'ci.found.kindSectionsNone' : 'ci.found.kindSectionsOne', { count: sections.size }),
      more.length === 0 ? words('ci.fits.kindSectionsCut') : words('ci.fits.kindSections', { sections: joined(more.slice(0, LISTED), 'join.comma', 'join.or'), command: command('section', ` --section ${cuts.find((cut) => !sections.has(cut.label))!.label}`) }))
  }
  for (const stair of planStairs(context)) {
    const crossing = cuts.filter((cut) => stair.polygons.some((polygon) => cutCrosses(cut.line.from, cut.line.to, polygon)))
    if (crossing.some((cut) => sections.has(cut.label))) continue
    const values = { stair: name(stair.name) }
    missing(stair.ids, words('ci.found.kindStair', values), crossing.length === 0
      ? words('ci.fits.kindStairCut', values)
      : words('ci.fits.kindStair', { ...values, section: name(crossing[0]!.label), command: command('section', ` --section ${crossing[0]!.label}`) }))
  }

  // An elevation of each side the building has a facade on.
  const elevations = drawnOf('elevation')
  const expanded = withPatterns(plan)
  for (const side of FACADE_SIDES) {
    if (elevations.has(side) || planFacade(expanded, side).extent === null) continue
    missing([side], words('ci.found.kindElevation', { side: said(`drawing.facade.side.${side}`) }), words('ci.fits.kindPart', { command: command('elevation', ` --side ${side}`) }))
  }

  // The site plan, when the plan has a site to draw.
  const site = sitePlan(plan)
  if (drawnOf('site').size === 0 && !(site.site === null && site.context.length === 0) && site.bounds !== null) {
    missing(['site'], words('ci.found.kindSite'), words('ci.fits.kindPart', { command: command('site', '') }))
  }

  // A table holding the marks of each kind of tag the parts draw.
  const rows = openingSchedule(context.survey).rows
  const kindOfMark = new Map<string, TagKind>(rows.map((row) => [row.mark, row.type === 'window' ? 'windows' : 'doors'] as const))
  for (const tag of wallTags(plan)) if (!kindOfMark.has(tag.tag)) kindOfMark.set(tag.tag, 'walls')
  const drawnKinds = new Set<TagKind>()
  for (const page of set.pages) {
    for (const text of page.texts) {
      if (text.part === undefined) continue
      const kind = kindOfMark.get(text.text.trim())
      if (kind !== undefined) drawnKinds.add(kind)
    }
  }
  const tabled = new Set<TagKind>(tableCells(set.pages).flatMap(({ cell }) => cellMarks(cell.text).flatMap((mark) => {
    const kind = kindOfMark.get(mark)
    return kind === undefined ? [] : [kind]
  })))
  for (const kind of ['doors', 'windows', 'walls'] as const) {
    if (!drawnKinds.has(kind) || tabled.has(kind)) continue
    const what = said(`ci.kindTable.${kind}`)
    missing([`schedule:${kind}`], words('ci.found.kindTable', { what }), words(kind === 'walls' ? 'ci.fits.kindTableWalls' : 'ci.fits.kindTable', { what }))
  }

  // A drawing list.
  if (drawingLists(set).length === 0) missing(['list'], words('ci.found.kindList'), words('ci.fits.kindList'))
  return out
}

/** The scales a page's drawings print at, each once. */
export function pageScales(page: ComposedPage): number[] {
  const out: number[] = []
  for (const part of page.parts) {
    if (part.placedScale === null || part.box === null) continue
    if (!out.some((one) => sameScale(one, part.placedScale!))) out.push(part.placedScale)
  }
  return out.sort((a, b) => a - b)
}

/** Whether two scales are one, within `pagesScaleSame` of the larger. */
export const sameScale = (a: number, b: number): boolean => Math.abs(a - b) <= tolerance('pagesScaleSame') * Math.max(a, b)

const scalesSaid = (scales: readonly number[]): Value => joined(scales.map((s) => `1:${shown(s)}`), 'join.comma', 'join.and')

function listFindings(composed: CiComposed): CiFinding[] {
  const set = composed.set
  const lists = drawingLists(set)
  if (lists.length === 0) return []
  const rows = lists.flatMap((list) => list.rows)
  const numbered = new Map<string, ComposedPage>()
  for (const page of set.pages) if (page.number !== null && !numbered.has(listKey(page.number))) numbered.set(listKey(page.number), page)
  const out: CiFinding[] = []
  const differs = (row: ListRow, found: string, fits: string): void => {
    out.push(finding({ code: 'pages/list-differs', severity: 'fail', where: [pageWhere(row.page), row.number], about: pageLabel(row.page), found, fits, fix: fixOf('pages/list-differs') }))
  }
  const seen = new Set<string>()
  for (const row of rows) {
    const key = listKey(row.number)
    if (seen.has(key)) continue
    seen.add(key)
    const values = { number: name(row.number), place: textPlace(row.numberCell) }
    const page = numbered.get(key)
    if (page === undefined) {
      const numbers = [...numbered.values()].map((one) => name(one.number!))
      differs(row, words('ci.found.listNoPage', values), words(numbers.length <= LISTED ? 'ci.fits.listNoPage' : 'ci.fits.listNoPageMore', { sheets: joined(numbers.slice(0, LISTED), 'join.comma', 'join.or'), count: numbers.length - LISTED }))
      continue
    }
    if (row.title.length > 0 && page.title !== null && !titleAgrees(row, page.title)) {
      differs(row, words('ci.found.listTitle', { ...values, title: name(rowTitle(row)), page: name(page.title) }), words('ci.fits.listWritten', { text: name(page.title) }))
    }
    const placed = pageScales(page)
    if (placed.length === 0) continue
    const written = row.scales.map((scale) => (scale.paper === null ? scale.scale : scale.scale / pageOverPaper(page, scale.paper)))
    const agrees = row.asShown
      ? placed.length >= 2
      : written.length > 0 && written.every((w) => placed.some((p) => sameScale(w, p))) && placed.every((p) => written.some((w) => sameScale(w, p)))
    if (agrees) continue
    const scale = row.asShown
      ? words('ci.listScale.asShown')
      : written.length === 0
        ? words(row.none ? 'ci.listScale.none' : 'ci.listScale.missing')
        : words('ci.listScale.given', { scales: scalesSaid(row.scales.map((s) => s.scale)) })
    differs(row, words('ci.found.listScale', { ...values, scale, placed: scalesSaid(placed) }), words('ci.fits.listWritten', { text: placed.length === 1 ? `1:${shown(placed[0]!)}` : words('ci.listScale.bothOrShown', { scales: scalesSaid(placed) }) }))
  }
  const listPage = lists[0]!.page
  for (const page of set.pages) {
    if (page.number === null || seen.has(listKey(page.number))) continue
    out.push(finding({
      code: 'pages/list-differs',
      severity: 'fail',
      where: [pageWhere(listPage), page.number],
      about: pageLabel(listPage),
      found: words('ci.found.listMissingPage', { page: pageLabel(page) }),
      fits: words('ci.fits.listMissingPage', { number: name(page.number), title: page.title === null ? '' : name(page.title) }),
      fix: fixOf('pages/list-differs'),
    }))
  }
  return out
}

/** How far a point is from a text's box: nought inside it. */
function toBox(p: Vec2, text: ComposedText): number {
  const dx = Math.max(text.box[0] - p.x, 0, p.x - text.box[2])
  const dy = Math.max(text.box[1] - p.y, 0, p.y - text.box[3])
  return Math.hypot(dx, dy)
}

/** From a plan point (metres, y up) to a plan part's page, through its drawing's frame; null for a part placed with none. */
function planToPage(part: ComposedPart): ((p: Vec2) => Vec2) | null {
  if (part.drawing === undefined) return null
  const m: Matrix = andThen(part.drawing, part.transform)
  return (p) => apply(m, { x: p.x, y: -p.y })
}

/** A section mark a plan part draws: the section's name, and the text it is written in. */
interface DrawnMark {
  readonly page: ComposedPage
  readonly part: ComposedPart
  readonly section: string
  readonly text: ComposedText
}

/**
 * The section marks the plan parts draw: a text of the part that is a cut's name, within
 * `pagesMarkReach` (grown as the page grows the part) of an end of the cut. A part placed with no
 * frame of its drawing, or one drawn from an earlier plan, is read by its texts alone.
 */
export function drawnMarks(composed: CiComposed, cuts: ReturnType<typeof sheetSectionLines>): DrawnMark[] {
  const out: DrawnMark[] = []
  for (const page of composed.set.pages) {
    for (const part of page.parts) {
      if (part.kind !== 'plan') continue
      const texts = page.texts.filter((text) => text.part === part.index)
      const toPage = composed.ages.get(part)?.kind === 'fresh' ? planToPage(part) : null
      const grown = part.scale !== null && part.placedScale !== null && part.placedScale > 0 ? part.scale / part.placedScale : 1
      const reach = limit('pagesMarkReach') * grown
      for (const cut of cuts) {
        const named = texts.filter((text) => text.text.trim() === cut.label)
        const ends = toPage === null ? null : [toPage(cut.line.from), toPage(cut.line.to)]
        const text = ends === null ? named[0] : named.find((one) => ends.some((end) => toBox(end, one) <= reach))
        if (text !== undefined) out.push({ page, part, section: cut.label, text })
      }
    }
  }
  return out
}

function markFindings(composed: CiComposed, context: CiContext): CiFinding[] {
  const cuts = sheetSectionLines(context.plan)
  const marks = drawnMarks(composed, cuts)
  const marked = new Set(marks.map((mark) => mark.section))
  const out: CiFinding[] = []
  const seen = new Set<string>()
  const sectionParts = everyPart(composed).filter(({ part }) => part.kind === 'section' && part.of !== null)
  for (const { page, part } of sectionParts) {
    if (marked.has(part.of!) || seen.has(part.of!)) continue
    seen.add(part.of!)
    const values = { part: name(part.part), place: partPlace(part), section: name(part.of!) }
    out.push(finding({
      code: 'pages/mark-missing',
      severity: 'fail',
      where: [pageWhere(page), part.part],
      about: pageLabel(page),
      found: words('ci.found.markMissing', values),
      fits: words('ci.fits.markMissing', values),
      fix: fixOf('pages/mark-missing'),
    }))
  }
  const drawn = new Set(sectionParts.map(({ part }) => part.of!))
  const named = new Set<string>()
  for (const mark of marks) {
    if (drawn.has(mark.section) || named.has(mark.section)) continue
    named.add(mark.section)
    const values = { section: name(mark.section), place: textPlace(mark.text), part: name(mark.part.part), command: `grid part ${composed.planFile} --kind section --section ${mark.section} --scale ${shown(setScale(everyPart(composed), 'section'))} --out <file.svg>` }
    out.push(finding({
      code: 'pages/mark-missing',
      severity: 'fail',
      where: [pageWhere(mark.page), mark.part.part, `section:${mark.section}`],
      about: pageLabel(mark.page),
      found: words('ci.found.markUndrawn', values),
      fits: words('ci.fits.markUndrawn', values),
      fix: fixOf('pages/mark-missing'),
    }))
  }
  return out
}

export const pagesWholeCheck: CiCheck = {
  name: words('ci.check.pagesWhole'),
  composed: true,
  run(context) {
    const composed = composedSet(context)
    if (composed === null) return []
    return [...kindFindings(context, composed), ...listFindings(composed), ...markFindings(composed, context)]
  },
}
