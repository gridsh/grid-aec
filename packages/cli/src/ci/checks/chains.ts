/**
 * QAR-23: the dimension chains close. Every chain the drawings make adds up to the overall size
 * it is drawn against, to `setLength`, and each plan's overall size is the building's own extent:
 *
 * - on each floor's plan, each side's openings, walls and set-back walls chain against the
 *   overall size of its line (`outsideChains`), and the overall size along the plan's main
 *   directions against the extent of the floor's walls, face to face;
 * - on each elevation, the openings and levels chains up its side against its height, and the
 *   openings chain along it against its width (`facadeChains`);
 * - on each section of the set (`sheetSectionLines`), the detail chain against the levels chain,
 *   both from the lowest floor cut to the top (`sectionChains`). A section's walls chain measures
 *   the floor it cuts most walls of, which may be shorter than the building, and is drawn against
 *   no overall size of its own.
 *
 * `dimension/chain-not-closed` fails with both numbers: "parts 10.89 m, overall 11.85 m". Grid
 * draws each chain from the plan, so its fix is a report of the plan. FIX-3: a chain that closes
 * is added up again as the drawing prints it (`lineFigures`): its printed parts against its
 * printed overall, so a chain no rounding makes add up by eye fails too. A plan of more walls than
 * `chainDrawingsWallsMost` has its floor plans' chains added up, and a warning,
 * `dimension/chains-not-checked`, says its elevations' and sections' were not: drawing them all
 * takes seconds, again after every change.
 *
 * SHT-92: each walls chain and set-back walls chain of a floor's plan has a mark at both faces of
 * every solid wall that meets its facade (`OutsideChain.walls`), so the wall's thickness is a
 * figure of its own and no room's figure takes in part of it. `dimension/wall-unmeasured` fails a
 * chain with a part that runs across a wall's face, and names the wall and the room's figure that
 * would fit: "a part of 4.45 m runs into wall "p1", 0.10 m thick; 4.40 m to its face, then 0.10 m
 * for the wall". An openings chain measures the openings, and the elevations' and sections'
 * chains heights (a section's walls chain marks each wall it cuts at both faces), so neither is
 * held to it; a drawing part's chains are the openings chains and overall sizes of these plans.
 */
import {
  buildFloorPlan,
  facadeChains,
  limit,
  outsideChains,
  planFacade,
  planFloors,
  planForFloor,
  planSection,
  sectionChains,
  tolerance,
  withPatterns,
  type ChainWall,
  type Dimension,
  type FacadeSide,
  type PlanDrawing,
  type Vec2,
} from '@ongrid/floorplan/geometry'
import { joined, name, said, type Value } from '@ongrid/floorplan/messages'
import { COMPASS_SIDES, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { plainMetres, readLength, showLength, type Display } from '@ongrid/floorplan/types/units'
import { lineFigures, spanChainLines } from '@ongrid/viewer/src/picture/chainFigures'
import { sheetSectionLines } from '../../sheet/sideDrawings'
import type { CiCheck, CiContext } from '../context'
import { finding, fixOf, words, type CiFinding } from '../finding'

/** How a chain's parts and the overall it is drawn against compare. */
export interface ChainClosure {
  /** The parts, added up, in metres. */
  readonly parts: number
  readonly overall: number
  /** True when they agree to `setLength`. */
  readonly closes: boolean
}

/** A chain's parts against its overall size: they close when they add up to it, to `setLength`. */
export function chainClosure(parts: readonly number[], overall: number): ChainClosure {
  const sum = parts.reduce((total, part) => total + part, 0)
  return { parts: sum, overall, closes: Math.abs(sum - overall) <= tolerance('setLength') }
}

/** FIX-3: what a figure printed in `display` measures, in metres. */
function printedMetres(text: string, display: Display): number {
  if (plainMetres(display)) return Number(text)
  return readLength(display.length === 'ft-in' ? text : `${text} ${display.length}`, display.decimal)
}

/**
 * FIX-3: the chains of one line as a drawing prints them in `display` (`lineFigures`), each one's
 * printed parts added up against the printed overall: they close when the sums are the same.
 */
export function printedClosures(chains: readonly (readonly number[])[], overall: number, display: Display): ChainClosure[] {
  const shown = lineFigures(chains, overall, plainMetres(display) ? null : display)
  const total = printedMetres(shown.overall, display)
  return shown.parts.map((parts) => {
    const sum = parts.reduce((added, text) => added + printedMetres(text, display), 0)
    return { parts: sum, overall: total, closes: Math.abs(sum - total) <= tolerance('lengthEqual') }
  })
}

/** The finding for a chain that does not close: what it is, its parts added up and its overall, as built or (`printed`) as printed. */
export function chainFinding(display: Display, about: Value, where: readonly string[], closure: ChainClosure, against: 'overall' | 'building' | 'printed' = 'overall'): CiFinding {
  const show = (metres: number): string => showLength(metres, display)
  const found =
    against === 'overall'
      ? words('ci.found.chain', { parts: show(closure.parts), overall: show(closure.overall) })
      : against === 'printed'
        ? words('ci.found.chainPrinted', { parts: show(closure.parts), overall: show(closure.overall) })
        : words('ci.found.chainExtent', { overall: show(closure.parts), building: show(closure.overall) })
  return finding({
    code: 'dimension/chain-not-closed',
    severity: 'fail',
    where,
    about,
    found,
    fits: words('ci.fits.chain', { overall: show(closure.overall) }),
    fix: fixOf('dimension/chain-not-closed'),
  })
}

const valuesOf = (dims: readonly Dimension[]): number[] => dims.map((d) => d.value)

/** SHT-92: a solid wall a chain's part runs across without a mark at its face. */
export interface WallUnmeasured {
  /** The wall's id, or the ids of the walls that touch to make it. */
  readonly walls: readonly string[]
  readonly thickness: number
  /** The part that runs into it, in metres. */
  readonly part: number
  /** The figure that would fit in its place: the room up to the wall's face, in metres. */
  readonly fits: number
}

/**
 * SHT-92: the solid walls `walls` that a chain of `parts` runs across without a mark at a face:
 * a face between the chain's ends with no end of a part within `chainSliver` of it. Each wall
 * once, with the part its first unmarked face falls in and the figure that would fit there: from
 * the part's start to the wall's near face, or, for a part that starts inside the wall, from its
 * far face to the part's end.
 */
export function unmeasuredWalls(parts: readonly Dimension[], along: Vec2, walls: readonly ChainWall[]): WallUnmeasured[] {
  const near = tolerance('chainSliver')
  const at = (p: Vec2): number => p.x * along.x + p.y * along.y
  const pieces = parts.map((d) => [at(d.from), at(d.to)].sort((a, b) => a - b) as [number, number]).sort((a, b) => a[0] - b[0])
  if (pieces.length === 0) return []
  const marks = pieces.flat()
  const start = Math.min(...marks)
  const end = Math.max(...marks)
  const out: WallUnmeasured[] = []
  for (const wall of walls) {
    for (const face of [wall.lo, wall.hi]) {
      if (face <= start + near || face >= end - near || marks.some((m) => Math.abs(m - face) <= near)) continue
      const piece = pieces.find(([a, b]) => a < face && b > face)
      if (piece === undefined) continue
      const [a, b] = piece
      out.push({ walls: wall.walls, thickness: wall.hi - wall.lo, part: b - a, fits: a < wall.lo - near ? wall.lo - a : b - wall.hi })
      break
    }
  }
  return out
}

/** SHT-92: the finding for a chain that runs across a wall's face with no mark there. */
export function wallUnmeasuredFinding(display: Display, about: Value, where: readonly string[], fault: WallUnmeasured): CiFinding {
  const show = (metres: number): string => showLength(metres, display)
  return finding({
    code: 'dimension/wall-unmeasured',
    severity: 'fail',
    where: [...where, ...fault.walls],
    about,
    found: words('ci.found.wallUnmeasured', { part: show(fault.part), wall: joined(fault.walls.map((id) => name(id)), 'join.comma', 'join.and'), thickness: show(fault.thickness) }),
    fits: words('ci.fits.wallUnmeasured', { room: show(fault.fits), thickness: show(fault.thickness) }),
    fix: fixOf('dimension/wall-unmeasured'),
  })
}

/**
 * The building's extent on a floor the way an overall size runs: from the outer faces of its walls
 * and the outlines of its rooms, a terrace bounded by dividing lines among them.
 */
function extentAlong(drawing: PlanDrawing, dim: Dimension): number | null {
  const run = Math.hypot(dim.to.x - dim.from.x, dim.to.y - dim.from.y)
  if (run <= tolerance('noLength')) return null
  const along = { x: (dim.to.x - dim.from.x) / run, y: (dim.to.y - dim.from.y) / run }
  const points = [...drawing.walls.filter((wall) => !wall.virtual).flatMap((wall) => wall.slices.flat()), ...drawing.rooms.flatMap((room) => room.polygon)]
  if (points.length === 0) return null
  let low = Infinity
  let high = -Infinity
  for (const p of points) {
    const at = p.x * along.x + p.y * along.y
    if (at < low) low = at
    if (at > high) high = at
  }
  return high - low
}

/** The chains of each floor's plan, against their line's overall and the floor's own extent. */
function planChains(context: CiContext, plan: FloorPlan): CiFinding[] {
  const out: CiFinding[] = []
  for (const floor of planFloors(plan)) {
    const drawing = buildFloorPlan(planForFloor(plan, floor.id))
    const told = new Set<string>()
    const chains = outsideChains(drawing)
    const aboutChain = (chain: (typeof chains)[number]): Value => said('ci.thing.chain.plan', { kind: said(`ci.chain.${chain.jog ? 'jog' : chain.kind}`), side: said(`ci.chain.side.${chain.side}`), floor: context.floor(floor.id) })
    // SHT-92: every solid wall a walls chain meets marked at both its faces.
    for (const chain of chains) {
      for (const fault of unmeasuredWalls(chain.parts, chain.along, chain.walls)) out.push(wallUnmeasuredFinding(context.display, aboutChain(chain), [floor.id], fault))
    }
    const open = new Set<string>()
    for (const chain of chains) {
      if (chain.overall === null) continue
      const closure = chainClosure(valuesOf(chain.parts), chain.overall.value)
      if (closure.closes) continue
      open.add(chain.line)
      out.push(chainFinding(context.display, aboutChain(chain), [floor.id], closure))
    }
    // FIX-3: the chains of each line that close, as the plan's drawing prints them.
    const lines = new Map<string, (typeof chains)[number][]>()
    for (const chain of chains) if (chain.overall !== null && !open.has(chain.line)) lines.set(chain.line, [...(lines.get(chain.line) ?? []), chain])
    for (const line of lines.values()) {
      const printed = printedClosures(line.map((chain) => valuesOf(chain.parts)), line[0]!.overall!.value, context.display)
      printed.forEach((closure, i) => {
        if (!closure.closes) out.push(chainFinding(context.display, aboutChain(line[i]!), [floor.id], closure, 'printed'))
      })
    }
    // The overall sizes along the main directions, against the walls' own extent.
    for (const chain of chains.filter((c) => c.overall !== null && c.overall.chain === undefined)) {
      const overall = chain.overall!
      if (told.has(overall.id)) continue
      told.add(overall.id)
      const extent = extentAlong(drawing, overall)
      if (extent === null) continue
      const closure = chainClosure([overall.value], extent)
      if (closure.closes) continue
      const about = said('ci.thing.chain.overall', { side: said(`ci.chain.side.${chain.side}`), floor: context.floor(floor.id) })
      out.push(chainFinding(context.display, about, [floor.id], closure, 'building'))
    }
  }
  return out
}

/** The chains of each elevation: up its side against its height, along it against its width. */
function facadeFindings(context: CiContext, plan: FloorPlan): CiFinding[] {
  const out: CiFinding[] = []
  for (const side of COMPASS_SIDES as readonly FacadeSide[]) {
    const chains = facadeChains(planFacade(plan, side), { openings: true })
    const aboutChain = (chain: (typeof chains)[number]): Value => said('ci.thing.chain.elevation', { kind: said(`ci.chain.facade.${chain.kind as 'openings' | 'levels'}`), side: said(`describe.way.${side}`) })
    let closes = true
    for (const axis of ['vertical', 'horizontal'] as const) {
      const overall = chains.find((c) => c.axis === axis && (c.kind === 'height' || c.kind === 'width'))
      if (overall === undefined || overall.dimensions.length !== 1) continue
      for (const chain of chains.filter((c) => c.axis === axis && c !== overall)) {
        const closure = chainClosure(valuesOf(chain.dimensions), overall.dimensions[0]!.value)
        if (closure.closes) continue
        closes = false
        out.push(chainFinding(context.display, aboutChain(chain), [], closure))
      }
    }
    // FIX-3: and the chains of each stretch, as the elevation prints them.
    if (closes) out.push(...printedFindings(context, spanChainLines(chains), aboutChain))
  }
  return out
}

/** FIX-3: the chains of each line of a section or elevation whose printed parts do not add up to the printed overall. */
function printedFindings<C extends { readonly dimensions: readonly Dimension[] }>(context: CiContext, lines: readonly { readonly chains: readonly C[]; readonly span: number }[], about: (chain: C) => Value): CiFinding[] {
  return lines.flatMap((line) =>
    printedClosures(line.chains.map((chain) => valuesOf(chain.dimensions)), line.span, context.display).flatMap((closure, i) =>
      closure.closes ? [] : [chainFinding(context.display, about(line.chains[i]!), [], closure, 'printed')]
    )
  )
}

/** The chains of each section of the set: the detail chain against the levels chain. */
function sectionFindings(context: CiContext, plan: FloorPlan): CiFinding[] {
  const out: CiFinding[] = []
  for (const { line, label } of sheetSectionLines(plan)) {
    const chains = sectionChains(planSection(plan, line))
    const levels = chains.find((c) => c.axis === 'vertical' && c.kind === 'levels')
    const detail = chains.find((c) => c.axis === 'vertical' && c.kind === 'detail')
    if (levels === undefined || detail === undefined) continue
    const about = said('ci.thing.chain.section', { section: name(label) })
    const closure = chainClosure(valuesOf(detail.dimensions), levels.dimensions.reduce((sum, d) => sum + d.value, 0))
    if (!closure.closes) {
      out.push(chainFinding(context.display, about, [], closure))
      continue
    }
    // FIX-3: and the detail chain as the section prints it, beside its levels chain.
    const printed = printedFindings(context, spanChainLines(chains).filter((l) => l.chains.includes(detail)), () => about)
    if (printed.length > 0) out.push(printed[0]!)
  }
  return out
}

/** The warning for a plan too large to draw every elevation and section of after each change. */
function notChecked(context: CiContext, walls: number): CiFinding {
  const most = limit('chainDrawingsWallsMost')
  return finding({
    code: 'dimension/chains-not-checked',
    severity: 'warn',
    where: [],
    about: said('ci.thing.chain.drawings'),
    found: words('ci.found.chainsNotChecked', { walls: walls.toLocaleString('en-US'), most }),
    fits: words('ci.fits.chainsNotChecked', { most }),
    fix: fixOf('dimension/chains-not-checked', { most }),
  })
}

export const chainsCheck: CiCheck = {
  name: words('ci.check.chains'),
  run(context) {
    if (context.plan.walls.length === 0) return []
    const plan = withPatterns(context.plan)
    const plans = planChains(context, plan)
    // Every elevation and section is drawn again after each change: a large plan's are told, not drawn.
    if (plan.walls.length > limit('chainDrawingsWallsMost')) return [...plans, notChecked(context, plan.walls.length)]
    return [...plans, ...facadeFindings(context, plan), ...sectionFindings(context, plan)]
  },
}
