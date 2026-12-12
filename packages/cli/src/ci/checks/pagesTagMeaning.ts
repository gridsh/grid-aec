/**
 * SHT-91: one tag, one meaning, in a composed set. The wall tags a set draws are the texts in its
 * plan parts that read as one (letters in capitals and a number of two digits or more, with a
 * segment's letter or none: `WT08`, `W17a`) and are no door's, window's or opening's mark: each
 * part's own texts, and the page's own texts inside a plan part's box, outside the tables.
 *
 * Each wall tag stands for a wall of the plan. A tag a plan part drawn from the plan as it is now
 * draws stands for the wall the plan gives it (`drawnWallTagsOn`); any other (one drawn from
 * another plan, or from an earlier version that draws differently, or a page's own) for the wall
 * nearest it, read through the part's frame onto the plan, as the anchors are read
 * (`pagesAnchors.ts`).
 *
 * - `pages/tag-reused`: one wall tag text standing for two different walls across the pages,
 *   such as `W08` by one wall on the existing plan and by another on the new one. It fails, once
 *   for each tag, naming two of the walls and where each is drawn.
 * - `pages/tag-stem-clash`: a wall tag whose letters before its number are the letters of a mark
 *   a table of the set holds (`W17a` on a plan whose schedule lists the window `W17`). The wall
 *   tags a table writes are no marks here. It warns, once for each page, naming a wall tag and the
 *   mark (a wall tag that reads as a mark with a segment's letter, `W17a` beside `W17`, when there
 *   is one), and how many more clash.
 */
import { drawnWallTagsOn, markStem, removedWallTags, wallTags, type WallTag } from '@ongrid/floorplan/geometry/wallTags'
import { name, said, type Value } from '@ongrid/floorplan/messages'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { openingSchedule } from '../../quantities/schedule'
import { andThen, apply, type Matrix, type Point } from '../../sheet/parts/transform'
import type { CiComposed } from '../composed'
import type { CiCheck, CiContext } from '../context'
import { finding, fixOf, words, type CiFinding } from '../finding'
import { composedSet } from './pagesParts'
import { pageLabel, pageWhere, textPlace, type ComposedPage, type ComposedPart, type ComposedText } from './pagesRead'
import { tableCells } from './pagesTables'
import { cellMarks } from './pagesTags'

/** A wall tag as a composed page writes one: its letters in capitals, its number of two digits or more, and its segment's letter. */
const WALL_TAG = /^([A-Z]{1,3})(\d{2,4})([a-z]{0,2})$/

/** A wall tag drawn in a plan part, and the wall it stands for when Grid can tell. */
interface DrawnTag {
  readonly page: ComposedPage
  readonly part: ComposedPart
  readonly text: ComposedText
  readonly tag: string
  readonly wall: string | null
}

/** The inverse of an affine map, or null where it flattens the plane. */
function inverse(m: Matrix): Matrix | null {
  const [a, b, c, d, e, f] = m
  const det = a * d - b * c
  if (det === 0 || !Number.isFinite(det)) return null
  return [d / det, -b / det, -c / det, a / det, (c * f - d * e) / det, (b * e - a * f) / det]
}

const middle = (text: ComposedText): Point => ({ x: (text.box[0] + text.box[2]) / 2, y: (text.box[1] + text.box[3]) / 2 })

const inBox = (text: ComposedText, part: ComposedPart): boolean => {
  if (part.box === null) return false
  const m = middle(text)
  return m.x >= part.box[0] && m.x <= part.box[2] && m.y >= part.box[1] && m.y <= part.box[3]
}

/** How far a point of the plan is from a segment's centre line. */
function offSegment(p: Point, tag: WallTag): number {
  const run = { x: tag.end.x - tag.start.x, y: tag.end.y - tag.start.y }
  const long = run.x * run.x + run.y * run.y
  const t = long === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - tag.start.x) * run.x + (p.y - tag.start.y) * run.y) / long))
  return Math.hypot(p.x - (tag.start.x + t * run.x), p.y - (tag.start.y + t * run.y))
}

/** The wall a text of a part stands by: the nearest segment's, through the part's frame onto the plan; null where the part has no frame. */
function wallNear(part: ComposedPart, text: ComposedText, tags: readonly WallTag[]): string | null {
  if (part.drawing === undefined || tags.length === 0) return null
  const back = inverse(andThen(part.drawing, part.transform))
  if (back === null) return null
  // The part's drawing is in plan metres, y down.
  const at = apply(back, middle(text))
  const onPlan = { x: at.x, y: -at.y }
  let best: WallTag | null = null
  let nearest = Infinity
  for (const tag of tags) {
    const off = offSegment(onPlan, tag)
    if (off < nearest) {
      nearest = off
      best = tag
    }
  }
  return best?.wall ?? null
}

/** Every wall tag the set's plan parts draw, in page order, with the wall each stands for. */
function drawnTags(context: CiContext, composed: CiComposed, plan: FloorPlan, cells: ReadonlySet<ComposedText>): DrawnTag[] {
  const marks = new Set(openingSchedule(context.survey).rows.map((row) => row.mark))
  const floors = new Map<string, readonly WallTag[]>()
  const tagsOf = (floor: string): readonly WallTag[] => {
    if (!floors.has(floor)) floors.set(floor, drawnWallTagsOn(plan, floor))
    return floors.get(floor)!
  }
  const out: DrawnTag[] = []
  for (const page of composed.set.pages) {
    for (const part of page.parts) {
      if (part.kind !== 'plan' || part.of === null) continue
      const tags = tagsOf(part.of)
      const fresh = composed.ages.get(part)?.kind === 'fresh'
      const byText = new Map(tags.map((tag) => [tag.tag, tag.wall] as const))
      for (const text of page.texts) {
        const own = text.part === part.index
        if (!own && (text.part !== undefined || cells.has(text) || !inBox(text, part))) continue
        const tag = text.text.trim()
        if (!WALL_TAG.test(tag) || marks.has(tag)) continue
        const wall = own && fresh && byText.has(tag) ? byText.get(tag)! : wallNear(part, text, tags)
        out.push({ page, part, text, tag, wall })
      }
    }
  }
  return out
}

/** A wall tag as a line places it: the wall, where it is drawn and on which page. */
function placeSaid(drawn: DrawnTag): Value {
  return said('ci.tag.drawnAt', { wall: said('thing.wall', { id: name(drawn.wall!) }), place: textPlace(drawn.text), page: drawn.page.page })
}

function reusedFindings(drawn: readonly DrawnTag[]): CiFinding[] {
  const byTag = new Map<string, Map<string, DrawnTag>>()
  for (const one of drawn) {
    if (one.wall === null) continue
    const walls = byTag.get(one.tag) ?? new Map<string, DrawnTag>()
    if (!walls.has(one.wall)) walls.set(one.wall, one)
    byTag.set(one.tag, walls)
  }
  const out: CiFinding[] = []
  for (const [tag, walls] of byTag) {
    if (walls.size < 2) continue
    const [first, second] = [...walls.values()]
    out.push(finding({
      code: 'pages/tag-reused',
      severity: 'fail',
      where: [...new Set([pageWhere(first!.page), pageWhere(second!.page)]), ...walls.keys()],
      about: said('ci.thing.tag', { tag: name(tag) }),
      found: words(walls.size === 2 ? 'ci.found.pagesTagReused' : 'ci.found.pagesTagReusedMore', { first: placeSaid(first!), second: placeSaid(second!), count: walls.size - 2 }),
      fits: words('ci.fits.pagesTagReused'),
      fix: fixOf('pages/tag-reused'),
    }))
  }
  return out
}

function stemFindings(context: CiContext, composed: CiComposed, drawn: readonly DrawnTag[]): CiFinding[] {
  // The marks the tables hold, but for the wall tags a table writes: the ones drawn, and the plan's own.
  const wallTexts = new Set([...drawn.map((one) => one.tag), ...[...wallTags(context.plan), ...removedWallTags(context.plan)].map((tag) => tag.tag)])
  const byStem = new Map<string, string[]>()
  for (const { cell } of tableCells(composed.set.pages)) {
    for (const mark of cellMarks(cell.text)) {
      const stem = markStem(mark)
      if (stem === null || wallTexts.has(mark)) continue
      const known = byStem.get(stem) ?? []
      if (!known.includes(mark)) known.push(mark)
      byStem.set(stem, known)
    }
  }
  const out: CiFinding[] = []
  for (const page of composed.set.pages) {
    const seen = new Set<string>()
    const clashing = drawn.filter((one) => {
      if (one.page !== page || seen.has(one.tag)) return false
      seen.add(one.tag)
      return byStem.has(WALL_TAG.exec(one.tag)![1]!)
    })
    if (clashing.length === 0) continue
    // A wall tag that reads as a mark with its segment's letter (W17a, beside W17), else the first of each.
    const readsAs = (one: DrawnTag): string | undefined => byStem.get(WALL_TAG.exec(one.tag)![1]!)!.find((mark) => mark === one.tag.replace(/[a-z]+$/, ''))
    const named = clashing.find((one) => readsAs(one) !== undefined) ?? clashing[0]!
    const stem = WALL_TAG.exec(named.tag)![1]!
    const mark = readsAs(named) ?? byStem.get(stem)![0]!
    out.push(finding({
      code: 'pages/tag-stem-clash',
      severity: 'warn',
      where: [pageWhere(page), named.part.part, ...(named.wall === null ? [] : [named.wall])],
      about: pageLabel(page),
      found: words(clashing.length === 1 ? 'ci.found.pagesTagStemClash' : 'ci.found.pagesTagStemClashMore', { tag: name(named.tag), place: textPlace(named.text), part: name(named.part.part), stem: name(stem), mark: name(mark), count: clashing.length - 1 }),
      fits: words('ci.fits.tagStemClash'),
      fix: fixOf('pages/tag-stem-clash'),
    }))
  }
  return out
}

export const pagesTagMeaningCheck: CiCheck = {
  name: words('ci.check.pagesTagMeaning'),
  composed: true,
  run(context) {
    const composed = composedSet(context)
    if (composed === null) return []
    const cells = new Set(tableCells(composed.set.pages).map(({ cell }) => cell))
    const drawn = drawnTags(context, composed, context.plan, cells)
    return [...reusedFindings(drawn), ...stemFindings(context, composed, drawn)]
  },
}
