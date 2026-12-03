/**
 * SHT-43: the checks the reference set holds a section's or an elevation's SVG to, in the order a
 * drawing is judged by first. Each reads the file (`svgRead.ts`) by the `data-part` names and the
 * geometry of parts every drawing has, never a whole picture, and answers `holds`, `fails` or
 * `none` (it does not apply to this drawing), with the figures it decided by. No sentences: the
 * test and the scoreboard say what they mean.
 *
 * The drawing's coordinates are metres with y down (a level is minus y); the words and the marks
 * beside it are in pixels, scaled into it.
 *
 * Pure: no DOM.
 */
import { tolerance } from '@ongrid/floorplan/geometry'
import { allElements, numberAttr, partsOf, pathPoints, readSvg, translateScale, wordsOf, type Point, type SvgElement } from './svgRead'

/** The checks, in rank order: a drawing is judged by the first ones first. */
export const REFERENCE_CHECKS = ['roof-pitch', 'earth', 'sill-head', 'material-fills', 'cut-weight', 'levels-apart', 'chains-add-up', 'scale-stated'] as const

export type ReferenceCheck = (typeof REFERENCE_CHECKS)[number]

export type Verdict = 'holds' | 'fails' | 'none'

export interface CheckResult {
  readonly check: ReferenceCheck
  readonly verdict: Verdict
  /** What it decided by: the figures it read and the ones it wanted. */
  readonly figures: Readonly<Record<string, number | string>>
}

/** What a check needs to know besides the file: what kind of drawing it is and what it should show. */
export interface DrawingFacts {
  readonly kind: 'section' | 'elevation'
  /** The roof pitches the drawing should show an edge at, in degrees: a sloped roof cut across its slope, or seen end on. */
  readonly pitches: readonly number[]
  /** The materials of the walls the drawing shows (`glass` for a glazed wall), one each. */
  readonly materials: readonly string[]
}

const result = (check: ReferenceCheck, verdict: Verdict, figures: Record<string, number | string> = {}): CheckResult => ({ check, verdict, figures })
const round = (value: number, places = 3): number => Number(value.toFixed(places))

/** The segments of every subpath of a path, as point pairs. */
function segments(e: SvgElement): [Point, Point][] {
  return pathPoints(e.attrs['d'] ?? '').flatMap((points) => points.slice(1).map((p, i): [Point, Point] => [points[i]!, p]))
}

/** The first path inside an element: a face's own outline. */
const firstPath = (e: SvgElement): SvgElement | undefined => e.children.find((c) => c.tag === 'path')

/** 1. A sloped roof the drawing cuts across, or sees end on, has an edge at its pitch. */
function roofPitch(root: SvgElement, facts: DrawingFacts): CheckResult {
  if (facts.pitches.length === 0) return result('roof-pitch', 'none')
  const paths =
    facts.kind === 'section'
      ? [...partsOf(root, 'section-cut'), ...partsOf(root, 'section-cut-outline')]
      : [...partsOf(root, 'facade-face').flatMap((face) => allElements(face).filter((e) => e.tag === 'path')), ...partsOf(root, 'facade-outline')]
  const angles = paths.flatMap(segments).flatMap(([a, b]) => {
    const across = Math.abs(b.x - a.x)
    const up = Math.abs(b.y - a.y)
    return across === 0 && up === 0 ? [] : [(Math.atan2(up, across) * 180) / Math.PI]
  })
  const off = tolerance('drawnPitch')
  const missing = facts.pitches.filter((pitch) => !angles.some((angle) => Math.abs(angle - pitch) <= off))
  const nearest = (pitch: number): number => angles.reduce((best, angle) => (Math.abs(angle - pitch) < Math.abs(best - pitch) ? angle : best), Number.NaN)
  const first = missing[0] ?? facts.pitches[0]!
  return result('roof-pitch', missing.length === 0 ? 'holds' : 'fails', { pitch: first, nearest: round(nearest(first), 2) })
}

/** 2. A section has earth under its ground line, and none of it above. */
function earth(root: SvgElement, facts: DrawingFacts): CheckResult {
  if (facts.kind !== 'section') return result('earth', 'none')
  const ground = partsOf(root, 'section-ground').flatMap((e) => pathPoints(e.attrs['d'] ?? '').flat())
  if (ground.length === 0) return result('earth', 'fails', { ground: 'none' })
  const groundTop = Math.max(...ground.map((p) => -p.y))
  const pieces = partsOf(root, 'section-earth').flatMap((e) => pathPoints(e.attrs['d'] ?? '').flat())
  if (pieces.length === 0) return result('earth', 'fails', { earth: 'none' })
  const levels = pieces.map((p) => -p.y)
  const top = Math.max(...levels)
  const bottom = Math.min(...levels)
  const holds = top <= groundTop + tolerance('drawnJoin') && bottom < groundTop
  return result('earth', holds ? 'holds' : 'fails', { ground: round(groundTop), earthTop: round(top), earthBottom: round(bottom) })
}

/** 3. Every window an elevation shows has its sill and its head. */
function sillHead(root: SvgElement, facts: DrawingFacts): CheckResult {
  if (facts.kind !== 'elevation') return result('sill-head', 'none')
  const framed = partsOf(root, 'facade-window')
  const loose = partsOf(root, 'facade-opening').filter((e) => e.attrs['data-type'] === 'window' && !framed.some((w) => allElements(w).includes(e)))
  const windows = framed.length + loose.length
  if (windows === 0) return result('sill-head', 'none')
  const has = (w: SvgElement, part: string): boolean => allElements(w).some((e) => e.attrs['data-part'] === part)
  const noSill = framed.filter((w) => !has(w, 'facade-window-sill')).length + loose.length
  const noHead = framed.filter((w) => !has(w, 'facade-window-head')).length + loose.length
  return result('sill-head', noSill === 0 && noHead === 0 ? 'holds' : 'fails', { windows, noSill, noHead })
}

/** 4. Walls of different materials are filled differently: as many fills as materials, glass drawn as glass counting as one. */
function materialFills(root: SvgElement, facts: DrawingFacts): CheckResult {
  const materials = new Set(facts.materials).size
  if (materials < 2) return result('material-fills', 'none')
  const fills = new Set<string>()
  if (facts.kind === 'section') {
    for (const e of allElements(root)) {
      const part = e.attrs['data-part'] ?? ''
      const fill = e.attrs['fill']
      if (part.startsWith('section-cut') && fill !== undefined && fill !== 'none') fills.add(fill)
    }
    if (partsOf(root, 'section-glass').length > 0) fills.add('glass')
  } else {
    for (const face of partsOf(root, 'facade-face')) {
      if (face.attrs['data-wall'] === undefined) continue
      const fill = firstPath(face)?.attrs['fill']
      if (fill !== undefined && fill !== 'none') fills.add(fill)
    }
  }
  return result('material-fills', fills.size >= materials ? 'holds' : 'fails', { materials, fills: fills.size })
}

/** The heaviest stroke of some elements, or null when none has one. */
function heaviest(elements: readonly SvgElement[]): number | null {
  const widths = elements.map((e) => numberAttr(e, 'stroke-width')).filter((w): w is number => w !== null && w > 0)
  return widths.length === 0 ? null : Math.max(...widths)
}

/** 5. What is cut is heavier than what is seen: a section's cut line, past its fill, at least `cutWeight` times the lines beyond; an elevation's outline heavier than every edge inside it. */
function cutWeight(root: SvgElement, facts: DrawingFacts): CheckResult {
  if (facts.kind === 'section') {
    const seen = heaviest(partsOf(root, 'section-beyond'))
    if (seen === null) return result('cut-weight', 'none')
    const outline = heaviest(partsOf(root, 'section-cut-outline'))
    // The outline is written twice the cut pen, its inner half under the fill: half of it shows.
    const shown = outline === null ? 0 : outline / 2
    return result('cut-weight', shown >= tolerance('cutWeight') * seen ? 'holds' : 'fails', { cut: round(shown, 4), seen: round(seen, 4) })
  }
  const edges = heaviest(partsOf(root, 'facade-face').flatMap((face) => (firstPath(face) === undefined ? [] : [firstPath(face)!])))
  if (edges === null) return result('cut-weight', 'none')
  const outline = heaviest(partsOf(root, 'facade-outline')) ?? 0
  return result('cut-weight', outline > edges ? 'holds' : 'fails', { outline: round(outline, 4), edges: round(edges, 4) })
}

/** 6. The level marks' words stand clear of each other: on one side, no two baselines nearer than the words are high. */
function levelsApart(root: SvgElement): CheckResult {
  const marks = allElements(root).filter((e) => e.tag === 'g' && /-level$/.test(e.attrs['data-part'] ?? ''))
  const words: { side: string; baseline: number; size: number }[] = []
  for (const mark of marks) {
    const at = translateScale(mark.attrs['transform'])
    const text = mark.children.find((c) => c.tag === 'text')
    if (at === null || at.scale <= 0 || text === undefined) continue
    words.push({ side: `${at.x.toFixed(4)} ${text.attrs['text-anchor'] ?? 'start'}`, baseline: at.y / at.scale + (numberAttr(text, 'y') ?? 0), size: numberAttr(text, 'font-size') ?? 0 })
  }
  if (words.length < 2) return result('levels-apart', 'none', { marks: words.length })
  let closest = Infinity
  let touching = 0
  for (let i = 0; i < words.length; i++) {
    for (let j = i + 1; j < words.length; j++) {
      const [a, b] = [words[i]!, words[j]!]
      if (a.side !== b.side) continue
      const gap = Math.abs(a.baseline - b.baseline)
      closest = Math.min(closest, gap)
      if (gap < Math.max(a.size, b.size)) touching++
    }
  }
  return result('levels-apart', touching === 0 ? 'holds' : 'fails', { marks: words.length, touching, closestPx: Number.isFinite(closest) ? round(closest, 1) : 'none' })
}

interface DrawnDimension {
  readonly from: number
  readonly to: number
  readonly figure: string | null
}

/** A chain's dimensions along its axis, in metres up or across, each with its figure when one is written. */
function chainDimensions(chain: SvgElement): DrawnDimension[] {
  const vertical = chain.attrs['data-axis'] === 'vertical'
  return partsOf(chain, 'dimension').flatMap((dim) => {
    const line = partsOf(dim, 'dimension-line')[0]
    if (line === undefined) return []
    const [a, b] = vertical ? [-(numberAttr(line, 'y1') ?? 0), -(numberAttr(line, 'y2') ?? 0)] : [numberAttr(line, 'x1') ?? 0, numberAttr(line, 'x2') ?? 0]
    const text = partsOf(dim, 'dimension-text')[0]
    return [{ from: Math.min(a, b), to: Math.max(a, b), figure: text === undefined ? null : wordsOf(text).trim() }]
  })
}

/** A figure as written (`2.60`, `2,60`) as metres, and how far from its length it may be by its rounding; null for words that are no figure in metres. */
function figureOf(words: string): { value: number; half: number } | null {
  const m = /^(\d+)(?:[.,](\d+))?$/.exec(words)
  if (m === null) return null
  const places = m[2]?.length ?? 0
  return { value: Number(`${m[1]}.${m[2] ?? '0'}`), half: 0.5 * 10 ** -places }
}

/** 7. A section's chains add up: each runs end to end, each figure written reads its length, and the chains up the side measure one height. */
function chainsAddUp(root: SvgElement, facts: DrawingFacts): CheckResult {
  const chains = partsOf(root, 'section-chain')
  if (facts.kind !== 'section' || chains.length === 0) return result('chains-add-up', 'none')
  const join = tolerance('drawnJoin')
  let gaps = 0
  let wrongFigures = 0
  const spans = new Map<string, number>()
  for (const chain of chains) {
    const dims = chainDimensions(chain).sort((a, b) => a.from - b.from)
    for (let i = 1; i < dims.length; i++) if (Math.abs(dims[i]!.from - dims[i - 1]!.to) > join) gaps++
    for (const d of dims) {
      if (d.figure === null) continue
      const figure = figureOf(d.figure)
      if (figure === null || Math.abs(figure.value - (d.to - d.from)) > figure.half + join) wrongFigures++
    }
    if (dims.length > 0) spans.set(chain.attrs['data-chain'] ?? '', dims[dims.length - 1]!.to - dims[0]!.from)
  }
  const detail = spans.get('detail')
  const levels = spans.get('levels')
  const heightsDiffer = detail !== undefined && levels !== undefined && Math.abs(detail - levels) > join ? 1 : 0
  const holds = gaps === 0 && wrongFigures === 0 && heightsDiffer === 0
  return result('chains-add-up', holds ? 'holds' : 'fails', { chains: chains.length, gaps, wrongFigures, heightsDiffer })
}

/** Pixels a metre of the drawing takes: the drawing's own frame (the first `svg` inside), fitted whole as `meet` fits it. */
function pixelsPerMetre(root: SvgElement): number | null {
  const frame = root.children.find((c) => c.tag === 'svg')
  const box = frame?.attrs['viewBox']?.trim().split(/[\s,]+/).map(Number)
  if (frame === undefined || box === undefined || box.length !== 4 || !(box[2]! > 0 && box[3]! > 0)) return null
  const width = numberAttr(frame, 'width')
  const height = numberAttr(frame, 'height')
  if (width === null || height === null) return null
  return Math.min(width / box[2]!, height / box[3]!)
}

/** 8. The drawing states its scale: its title ends with 1:N, and its scale bar is as long as the length it says. */
function scaleStated(root: SvgElement): CheckResult {
  const title = partsOf(root, 'title').map(wordsOf).join(' ')
  const scale = /1\s*:\s*(\d+)\s*$/.exec(title.trim())
  if (scale === null) return result('scale-stated', 'fails', { scale: 'none' })
  const bar = partsOf(root, 'scale-bar')[0]
  const metres = bar === undefined ? null : numberAttr(bar, 'data-metres')
  const perMetre = pixelsPerMetre(root)
  if (bar === undefined || metres === null || perMetre === null) return result('scale-stated', 'fails', { scale: Number(scale[1]), bar: 'none' })
  const boxes = bar.children.filter((c) => c.tag === 'rect')
  const left = Math.min(...boxes.map((r) => numberAttr(r, 'x') ?? 0))
  const right = Math.max(...boxes.map((r) => (numberAttr(r, 'x') ?? 0) + (numberAttr(r, 'width') ?? 0)))
  const drawn = boxes.length === 0 ? 0 : right - left
  const wanted = metres * perMetre
  const holds = wanted > 0 && Math.abs(drawn - wanted) / wanted <= tolerance('scaleBarTrue')
  return result('scale-stated', holds ? 'holds' : 'fails', { scale: Number(scale[1]), barPx: round(drawn, 1), wantedPx: round(wanted, 1) })
}

/** Every check on one drawing's SVG, in rank order. */
export function checkDrawing(svg: string, facts: DrawingFacts): CheckResult[] {
  const root = readSvg(svg)
  return [roofPitch(root, facts), earth(root, facts), sillHead(root, facts), materialFills(root, facts), cutWeight(root, facts), levelsApart(root), chainsAddUp(root, facts), scaleStated(root)]
}
