/**
 * CNT-73: the runs of fitted units as a fitter orders and cuts them, for `grid_schedule of=units`
 * (each run's units in order, and the length they fill) and `of=worktops` (the cut list: each
 * worktop piece, its joints, its sink and hob cut-outs, and the plinth and cornice lengths). The
 * geometry is the core's (`geometry/kitchenRuns.ts`); this only lists and words it.
 */

import type { FloorPlan, Item } from '@ongrid/floorplan/types/floorplan'
import { runBackLine, runFillSums, runTrims, runUnits, runWorktop } from '@ongrid/floorplan/geometry/kitchenRuns'
import { itemFootprint } from '@ongrid/floorplan/geometry/items'
import { floorOf } from '@ongrid/floorplan/geometry/floors'
import { intersectionArea, union } from '@ongrid/floorplan/geometry/polygons'
import { tolerance } from '@ongrid/floorplan/geometry/tolerances'
import type { Vec2 } from '@ongrid/floorplan/geometry/vec2'
import { ENGLISH_SPEAKER, type MessageKey, type Speaker } from '@ongrid/floorplan/messages'
import type { Display } from '@ongrid/floorplan/types/units'
import { planFixtures } from './fixtures'
import type { SurveyRoom } from './survey'
import { csv, csvLengths, csvLengthUnit, lengthText } from './units'

/** What a schedule answers: a text and the same facts as data. */
interface RunAnswer {
  readonly text: string
  readonly data: Record<string, unknown>
}

/** The items a run schedule lists: every kitchen run, and any other item that states a run. */
export function isRun(item: Item): boolean {
  return item.kind === 'kitchen-run' || item.run !== undefined
}

/** The runs on the floor asked for, or on every floor, each with its floor and the room it stands in. */
function runsOf(plan: FloorPlan, floor: string | undefined): { item: Item; floor: string; room: string | null; label: string }[] {
  const fixtures = planFixtures(plan, floor === undefined ? undefined : [floor])
  const byId = new Map(fixtures.rows.map((r) => [r.id, r]))
  return (plan.items ?? []).flatMap((item) => {
    const row = byId.get(item.id)
    return isRun(item) && row !== undefined ? [{ item, floor: row.floor, room: row.room, label: row.label }] : []
  })
}

const q = (text: string): string => JSON.stringify(text)

/** A run's heading: its label and id, and the room it stands in. */
function heading(run: { item: Item; room: string | null; label: string }, roomName: (id: string) => string, s: Speaker): string {
  const where = run.room === null ? s.say('tool.schedule.item.noRoom') : s.say('tool.schedule.item.inRoom', { room: roomName(run.room) })
  return s.say('tool.schedule.runs.run', { label: run.label, id: q(run.item.id), where })
}

/** CNT-73: grid_schedule of=units: each run's units in order, with what they fill and what is left. */
export function unitSchedule(plan: FloorPlan, floor: string | undefined, roomName: (id: string) => string, units: Display, asCsv: boolean, s: Speaker = ENGLISH_SPEAKER): RunAnswer {
  const runs = runsOf(plan, floor)
  const rows = runs.map((run) => {
    const sums = runFillSums(run.item)
    return {
      id: run.item.id,
      label: run.label,
      floor: run.floor,
      room: run.room,
      fill: sums.fill,
      filled: sums.filled,
      // Rounding noise is none left.
      left: Math.abs(sums.left) < tolerance('lengthEqual') ? 0 : sums.left,
      units: runUnits(run.item).map((u) => ({ number: u.index + 1, kind: u.kind, label: u.label ?? null, width: u.width, leg: u.leg + 1, roundCorner: u.roundCorner })),
    }
  })
  const rule = s.say('tool.schedule.units.rule')
  const data = { rows, rule }
  if (asCsv) {
    const unit = csvLengthUnit(units)
    const cells = rows.flatMap((r) => r.units.map((u) => [r.id, r.floor, r.room ?? '', u.number, u.kind, u.label ?? '', ...csvLengths(units, [u.width]), u.leg, u.roundCorner ? 'yes' : 'no']))
    return { text: csv(['run', 'floor', 'room', 'unit', 'kind', 'label', `width ${unit}`, 'leg', 'round corner'], cells), data }
  }
  if (rows.length === 0) return { text: s.say(floor === undefined ? 'tool.schedule.runs.none' : 'tool.schedule.runs.none.floor'), data }
  const lines = [s.say('tool.schedule.units', { units: rows.reduce((sum, r) => sum + r.units.length, 0), runs: rows.length })]
  for (const [i, r] of rows.entries()) {
    lines.push(heading(runs[i]!, roomName, s))
    const len = (value: number): string => lengthText(value, units)
    if (r.units.length === 0) lines.push(`  ${s.say('tool.schedule.units.none', { fill: len(r.fill) })}`)
    else if (r.left >= 0) lines.push(`  ${s.say('tool.schedule.units.fill', { count: r.units.length, filled: len(r.filled), fill: len(r.fill), left: len(r.left) })}`)
    else lines.push(`  ${s.say('tool.schedule.units.over', { count: r.units.length, filled: len(r.filled), fill: len(r.fill), over: len(-r.left) })}`)
    for (const u of r.units) {
      const kind = s.say(`tool.schedule.units.kind.${u.kind}` as MessageKey)
      lines.push(`  ${s.say('tool.schedule.units.unit', { number: u.number, kind, width: len(u.width), label: u.label === null ? '' : ` ${q(u.label)}`, corner: u.roundCorner ? s.say('tool.schedule.units.roundCorner') : '' })}`)
    }
  }
  lines.push(rule)
  return { text: lines.join('\n'), data }
}

/** CNT-73: grid_schedule of=worktops: the cut list, each run's pieces, joints and cut-outs, and its plinth and cornice. */
export function worktopSchedule(plan: FloorPlan, floor: string | undefined, roomName: (id: string) => string, units: Display, asCsv: boolean, s: Speaker = ENGLISH_SPEAKER): RunAnswer {
  const runs = runsOf(plan, floor)
  const rows = runs.map((run) => {
    const top = runWorktop(run.item)
    const trims = runTrims(run.item)
    return {
      id: run.item.id,
      label: run.label,
      floor: run.floor,
      room: run.room,
      depth: top.depth,
      thickness: top.thickness,
      overhang: top.overhang,
      stock: top.stock,
      pieces: top.pieces.map((p) => ({ number: p.number, leg: p.leg + 1, length: p.length, depth: p.depth })),
      joints: top.joints.map((j) => ({ kind: j.kind, corner: j.corner ?? null, through: j.through, butts: j.butts, length: j.length })),
      cutouts: top.cutouts.map((c) => ({ kind: c.kind, unit: c.unit + 1, piece: c.piece, along: c.along, size: c.size === null ? null : [...c.size] })),
      frontEdge: top.frontEdge,
      plinth: { length: trims.plinth, height: trims.plinthHeight },
      cornice: trims.cornice,
    }
  })
  const rule = s.say('tool.schedule.worktops.rule')
  const data = { rows, rule }
  if (asCsv) {
    const unit = csvLengthUnit(units)
    const cells = rows.flatMap((r) => r.pieces.map((p) => [r.id, r.floor, r.room ?? '', p.number, p.leg, ...csvLengths(units, [p.length, p.depth]), r.thickness === null ? '' : csvLengths(units, [r.thickness])[0]!, r.cutouts.filter((c) => c.piece === p.number).map((c) => c.kind).join(' ')]))
    return { text: csv(['run', 'floor', 'room', 'piece', 'leg', `length ${unit}`, `depth ${unit}`, `thickness ${unit}`, 'cut-outs'], cells), data }
  }
  if (rows.length === 0) return { text: s.say(floor === undefined ? 'tool.schedule.runs.none' : 'tool.schedule.runs.none.floor'), data }
  const len = (value: number): string => lengthText(value, units)
  const pieces = rows.reduce((sum, r) => sum + r.pieces.length, 0)
  const total = rows.reduce((sum, r) => sum + r.pieces.reduce((t, p) => t + p.length, 0), 0)
  const lines = [s.say('tool.schedule.worktops', { pieces, runs: rows.length, length: len(total) })]
  for (const [i, r] of rows.entries()) {
    lines.push(heading(runs[i]!, roomName, s))
    const thickness = r.thickness === null ? s.say('tool.schedule.worktops.noThickness') : s.say('tool.schedule.worktops.thick', { thickness: len(r.thickness) })
    const overhang = r.overhang > 0 ? s.say('tool.schedule.worktops.overhang', { overhang: len(r.overhang) }) : ''
    lines.push(`  ${s.say('tool.schedule.worktops.top', { depth: len(r.depth), thickness, overhang })}`)
    for (const p of r.pieces) lines.push(`  ${s.say('tool.schedule.worktops.piece', { number: p.number, length: len(p.length), depth: len(p.depth), leg: p.leg })}`)
    for (const j of r.joints) {
      const values = { length: len(j.length), through: j.through, butts: j.butts }
      if (j.kind === 'straight') lines.push(`  ${s.say('tool.schedule.worktops.joint.straight', { ...values, stock: len(r.stock ?? 0) })}`)
      else lines.push(`  ${s.say(j.corner === 'out' ? 'tool.schedule.worktops.joint.out' : 'tool.schedule.worktops.joint.in', values)}`)
    }
    for (const c of r.cutouts) {
      const size = c.size === null ? s.say('tool.schedule.worktops.cutout.noSize') : s.say('tool.schedule.worktops.cutout.size', { width: len(c.size[0]!), depth: len(c.size[1]!) })
      const kind = s.say(`tool.schedule.units.kind.${c.kind}` as MessageKey)
      lines.push(`  ${s.say('tool.schedule.worktops.cutout', { kind, unit: c.unit, piece: c.piece, along: len(c.along), size })}`)
    }
    const height = r.plinth.height === null ? '' : s.say('tool.schedule.worktops.plinth.height', { height: len(r.plinth.height) })
    lines.push(`  ${s.say('tool.schedule.worktops.plinth', { length: len(r.plinth.length), height })}`)
    if (r.cornice !== null) lines.push(`  ${s.say('tool.schedule.worktops.cornice', { length: len(r.cornice) })}`)
  }
  lines.push(rule)
  return { text: lines.join('\n'), data }
}

// ── Fitted units in the take-off ──────────────────────────────────────────────────────────────

/** The kinds that are fitted, so a room's skirting and floor finish stop at them: a kitchen run and a tall unit, and any item that states a run. */
export function isFitted(item: Item): boolean {
  return item.kind === 'kitchen-run' || item.kind === 'tall-unit' || item.run !== undefined
}

/** An item's back as lines along its walls: each leg's back of a run, else the back of its footprint. */
function backLines(item: Item): [Vec2, Vec2][] {
  const line = item.run !== undefined ? runBackLine(item) : itemFootprint(item).slice(0, 2)
  const out: [Vec2, Vec2][] = []
  for (let i = 0; i + 1 < line.length; i++) out.push([line[i]!, line[i + 1]!])
  return out
}

/**
 * CNT-73: what the fitted units standing in a room take from its finishes: `back`, the length of
 * their backs that stands against the room's solid wall faces (no skirting runs there), and
 * `floor`, the floor they cover (no floor finish runs under them). A back counts where it faces
 * the room and lies on a face within `itemIntoWall`; the floor is their footprints joined and cut
 * to the room's floor. Furniture and raised items are never fitted.
 */
export function fittedInRoom(plan: FloorPlan, room: SurveyRoom): { back: number; floor: number } {
  const items = (plan.items ?? []).filter((item) => isFitted(item) && floorOf(item) === room.facts.floor && (item.elevation ?? 0) === 0)
  if (items.length === 0 || room.polygon.length < 3) return { back: 0, floor: 0 }
  let back = 0
  for (const edge of room.edges) {
    if (edge.wall === null || edge.wall.virtual === true || !(edge.length > 0)) continue
    const ux = (edge.to.x - edge.from.x) / edge.length
    const uy = (edge.to.y - edge.from.y) / edge.length
    // The floor is on the left of every edge: the face looks that way, into the room.
    const spans: [number, number][] = []
    for (const item of items) {
      for (const [a, b] of backLines(item)) {
        const len = Math.hypot(b.x - a.x, b.y - a.y)
        if (!(len > 0)) continue
        // Along the face, the same way or the other, and on it.
        const dot = ((b.x - a.x) * ux + (b.y - a.y) * uy) / len
        if (Math.abs(dot) < 1 - tolerance('writtenParallel')) continue
        const off = (p: Vec2): number => (p.x - edge.from.x) * -uy + (p.y - edge.from.y) * ux
        if (Math.abs(off(a)) > tolerance('itemIntoWall') || Math.abs(off(b)) > tolerance('itemIntoWall')) continue
        const at = (p: Vec2): number => (p.x - edge.from.x) * ux + (p.y - edge.from.y) * uy
        const lo = Math.max(0, Math.min(at(a), at(b)))
        const hi = Math.min(edge.length, Math.max(at(a), at(b)))
        if (hi > lo) spans.push([lo, hi])
      }
    }
    // Two units' backs on one face are its length once.
    spans.sort((p, q) => p[0] - q[0])
    let reach = 0
    for (const [lo, hi] of spans) {
      if (hi <= reach) continue
      back += hi - Math.max(lo, reach)
      reach = hi
    }
  }
  const ring = (points: readonly Vec2[]): [number, number][] => points.map((p) => [p.x, p.y])
  let floor = 0
  try {
    floor = intersectionArea([ring(room.polygon), ...room.holes.map(ring)], union(items.map((item) => [ring(itemFootprint(item))])))
  } catch {
    floor = 0
  }
  return { back, floor }
}
