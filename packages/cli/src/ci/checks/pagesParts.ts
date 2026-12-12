/**
 * SHT-83: the Grid parts on a composed set's pages against the plan (`pagesRead.ts`, `../composed.ts`):
 *
 * - `pages/part-unknown`: an element carrying `data-grid-part` that Grid cannot check: a kind it
 *   draws no part of, no plan it was drawn from, no scale, or nothing of it drawn. It warns.
 * - `pages/part-stale`: a part drawn from an earlier version of the plan whose floor draws
 *   differently now, or from a version Grid does not keep. It fails, with the command that draws
 *   it again.
 * - `pages/scale-written`: a scale written in a part's box or under it (`1:100`, `1/4" = 1'-0"`)
 *   that is not the scale the part prints at on its page: its own scale over how much the page
 *   grows it; written `at A3`, at the scale it would print at on that paper. It fails.
 *
 * Each names the page and the place in millimetres on it, from its top-left corner.
 */
import { name, num, said, type Value } from '@ongrid/floorplan/messages'
import type { CiCheck, CiContext } from '../context'
import type { CiComposed } from '../composed'
import { finding, fixOf, words, type CiFinding } from '../finding'
import { imperialScaleText } from '../../sheet/usPapers'
import { pageLabel, pageOverPaper, pagePlace, pageWhere, readScale, textPlace, textsNear, type ComposedPage, type ComposedPart } from './pagesRead'

/** How far apart a written scale and the placed one may be and still be one: half a percent, below any scale's step. */
const SCALE_SAME = 0.005

/** The composed set, when one was named. */
export const composedSet = (context: CiContext): CiComposed | null => context.set.composed ?? null

/** Where a part stands on its page: the middle of its box, else where its drawing starts. */
export function partPlace(part: ComposedPart): string {
  if (part.box !== null) return pagePlace({ x: (part.box[0] + part.box[2]) / 2, y: (part.box[1] + part.box[3]) / 2 })
  return pagePlace({ x: part.transform[4], y: part.transform[5] })
}

/** A scale's N, as a line gives it: up to two decimals, no trailing zeros. */
const shown = (n: number): string => String(Math.round(n * 100) / 100)

/** A scale as written: `1:50`, or the imperial one when the text written was imperial and N is one. */
function scaleSaid(scale: number, imperial: boolean, paper: string | null): string {
  const text = (imperial ? imperialScaleText(Math.round(scale)) : null) ?? `1:${shown(scale)}`
  return paper === null ? text : words('ci.scaleAt', { scale: text, paper })
}

function unknownWhy(part: ComposedPart): Value {
  if (part.kind === null || part.of === null) return said('ci.partUnknown.id')
  if (part.plan === null) return said('ci.partUnknown.plan')
  if (part.scale === null) return said('ci.partUnknown.scale')
  if (part.box === null || part.placedScale === null) return said('ci.partUnknown.drawn')
  return said('ci.partUnknown.kind', { kind: part.kind })
}

function unknownParts(page: ComposedPage): CiFinding[] {
  return page.parts.filter((part) => !part.known).map((part) => finding({
    code: 'pages/part-unknown',
    severity: 'warn',
    where: [pageWhere(page), part.part],
    about: pageLabel(page),
    found: words('ci.found.partUnknown', { part: name(part.part), place: partPlace(part), why: unknownWhy(part) }),
    fits: words('ci.fits.partUnknown'),
    fix: fixOf('pages/part-unknown'),
  }))
}

/** SHT-80: what a part of its kind is drawn of, as `grid part` takes it: the floor, the side, the section or the room's wall. */
function drawnWhat(part: ComposedPart): string {
  const of = part.of ?? ''
  if (part.kind === 'elevation') return ` --side ${of}`
  if (part.kind === 'section') return ` --section ${of}`
  if (part.kind === 'interior') {
    const at = of.lastIndexOf(':')
    return ` --room ${of.slice(0, at)} --wall ${of.slice(at + 1)}`
  }
  if (part.kind === 'roof' || part.kind === 'site') return ''
  // SHT-81: a type and a door or window type by what they are, a detail by its junction's name.
  if (part.kind === 'type' || part.kind === 'opening-type') return ` --type ${of}`
  if (part.kind === 'detail') return ` --junction ${of}`
  return ` --floor ${of}`
}

function staleParts(composed: CiComposed, page: ComposedPage, now: string | null): CiFinding[] {
  const out: CiFinding[] = []
  for (const part of page.parts) {
    const age = composed.ages.get(part)
    if (age === undefined || age.kind === 'fresh') continue
    const values = { part: name(part.part), place: partPlace(part), then: part.plan!, now: now ?? '', floor: name(part.of ?? '') }
    const command = `grid part ${composed.planFile} --kind ${part.kind}${drawnWhat(part)} --scale ${shown(part.scale!)} --out <file.svg>`
    out.push(finding({
      code: 'pages/part-stale',
      severity: 'fail',
      where: [pageWhere(page), part.part],
      about: pageLabel(page),
      found: words(age.kind === 'changed' ? 'ci.found.partChanged' : age.kind === 'gone' ? 'ci.found.partGone' : part.kind === 'plan' ? 'ci.found.partUnkept' : 'ci.found.partNotCompared', values),
      fits: age.kind === 'gone' ? words('ci.fits.partGone', values) : words('ci.fits.partStale', { ...values, command }),
      fix: fixOf('pages/part-stale'),
    }))
  }
  return out
}

function writtenScales(page: ComposedPage): CiFinding[] {
  const out: CiFinding[] = []
  for (const part of page.parts) {
    if (!part.known) continue
    for (const text of textsNear(page, part)) {
      const written = readScale(text.text)
      if (written === null) continue
      const placed = written.paper === null ? part.placedScale! : part.placedScale! * pageOverPaper(page, written.paper)
      if (Math.abs(written.scale - placed) <= SCALE_SAME * placed) continue
      const imperial = !/1\s*:/.test(text.text)
      out.push(finding({
        code: 'pages/scale-written',
        severity: 'fail',
        where: [pageWhere(page), part.part],
        about: pageLabel(page),
        found: words('ci.found.scaleWritten', {
          text: name(text.text),
          place: textPlace(text),
          part: name(part.part),
          written: scaleSaid(written.scale, imperial, written.paper),
          placed: scaleSaid(placed, imperial, written.paper),
        }),
        fits: words('ci.fits.scaleWritten', { scale: name(scaleSaid(placed, imperial, written.paper)) }),
        fix: fixOf('pages/scale-written', { scale: num(shown(part.placedScale!)) }),
      }))
    }
  }
  return out
}

export const pagesPartsCheck: CiCheck = {
  name: words('ci.check.pagesParts'),
  composed: true,
  run(context) {
    const composed = composedSet(context)
    if (composed === null) return []
    return composed.set.pages.flatMap((page) => [...unknownParts(page), ...staleParts(composed, page, composed.revision), ...writtenScales(page)])
  },
}
