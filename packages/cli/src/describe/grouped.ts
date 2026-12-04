/**
 * CMD-95: parts that repeat, grouped for a description. This file decides which parts are alike and
 * how they stand (evenly spaced, on a grid, in a row); it holds no words. `card.ts` words each group
 * for a person and for an agent, so a person never reads an id and an agent reads each group's ids
 * as runs.
 */
import { limit, tolerance } from '@ongrid/floorplan/geometry'
import type { Bay } from '@ongrid/floorplan/types/floorplan'
import type { ColumnFacts, FloorFacts, OpeningFacts } from './facts'

/** A length in metres to the hundredth, as a description says it (two parts alike are alike to this). */
const hundredth = (value: number): number => Math.round(value * 100) / 100

/** One part kept as it is, or a group of parts alike (at least `describeGroupLeast`, in plan order). */
export type Grouped<T> = { readonly one: T } | { readonly many: readonly T[] }

/** The parts, grouped by `key` where `describeGroupLeast` or more share one; a group stands where its first part stood. */
export function groupAlike<T>(items: readonly T[], key: (item: T) => string): Grouped<T>[] {
  const byKey = new Map<string, T[]>()
  for (const item of items) {
    const k = key(item)
    byKey.set(k, [...(byKey.get(k) ?? []), item])
  }
  const least = limit('describeGroupLeast')
  const seen = new Set<string>()
  const out: Grouped<T>[] = []
  for (const item of items) {
    const k = key(item)
    const alike = byKey.get(k)!
    if (alike.length < least) out.push({ one: item })
    else if (!seen.has(k)) {
      seen.add(k)
      out.push({ many: alike })
    }
  }
  return out
}

/** The gap between neighbours when every gap is the same, else null: values at least two, sorted here. */
export function evenSpacing(values: readonly number[]): number | null {
  if (values.length < 2) return null
  const sorted = [...values].sort((a, b) => a - b)
  const step = (sorted[sorted.length - 1]! - sorted[0]!) / (sorted.length - 1)
  const even = step > tolerance('describeCentreEven') && sorted.every((v, i) => i === 0 || Math.abs(v - sorted[i - 1]! - step) <= tolerance('describeCentreEven'))
  return even ? step : null
}

/** An opening's middle on the drawing; null on a curved wall or a wall the floor does not hold. */
export function openingCentre(floor: FloorFacts, opening: OpeningFacts): { x: number; y: number } | null {
  const wall = floor.walls.find((w) => w.id === opening.wall)
  if (wall === undefined || wall.curve !== undefined) return null
  const length = Math.hypot(wall.end.x - wall.start.x, wall.end.y - wall.start.y)
  if (length === 0) return null
  const at = (opening.offset + opening.width / 2) / length
  return { x: wall.start.x + (wall.end.x - wall.start.x) * at, y: wall.start.y + (wall.end.y - wall.start.y) * at }
}

/** The spacing of openings along the side of a room they are on: x on a north or south side, y on an east or west one; null when uneven or on a slanting side. */
export function centresOnFace(floor: FloorFacts, openings: readonly OpeningFacts[], face: string): number | null {
  const axis = face === 'N' || face === 'S' ? 'x' : face === 'E' || face === 'W' ? 'y' : null
  if (axis === null) return null
  const centres = openings.map((o) => openingCentre(floor, o))
  if (centres.some((c) => c === null)) return null
  return evenSpacing(centres.map((c) => c![axis]))
}

/** The spacing of openings along one wall, measured from its start; null when uneven. */
export function centresOnWall(openings: readonly OpeningFacts[]): number | null {
  return evenSpacing(openings.map((o) => o.offset + o.width / 2))
}

/** `d1`, `d2`, `d3` as `d1-d3`: runs of three or more numbered ids one after another, the rest as they are, at most `most` shown. */
export function idRuns(ids: readonly string[], most = 12): { readonly shown: string[]; readonly more: number } {
  const split = (id: string): { prefix: string; n: number } | null => {
    const found = /^(.*?)(\d+)$/.exec(id)
    return found === null ? null : { prefix: found[1]!, n: Number(found[2]) }
  }
  const out: string[] = []
  let i = 0
  while (i < ids.length) {
    const first = split(ids[i]!)
    let j = i
    if (first !== null) {
      while (j + 1 < ids.length) {
        const next = split(ids[j + 1]!)
        const here = split(ids[j]!)!
        if (next === null || next.prefix !== first.prefix || next.n !== here.n + 1) break
        j++
      }
    }
    if (j - i >= 2) out.push(`${ids[i]}-${ids[j]}`)
    else out.push(...ids.slice(i, j + 1))
    i = j + 1
  }
  return { shown: out.slice(0, most), more: Math.max(0, out.length - most) }
}

/** Where a group of columns stands. */
export type ColumnLayout =
  | { readonly kind: 'grid'; readonly across: number; readonly down: number; readonly alongX: number; readonly alongY: number }
  | { readonly kind: 'row'; readonly spacing: number; readonly axis: 'x' | 'y' }
  | { readonly kind: 'span'; readonly from: { x: number; y: number }; readonly to: { x: number; y: number } }

export interface ColumnGroup {
  readonly columns: readonly ColumnFacts[]
  readonly layout: ColumnLayout
}

/** The values with those within `describeCentreEven` of one another taken as one, each kept as its first. */
function distinct(values: readonly number[]): number[] {
  const out: number[] = []
  for (const v of [...values].sort((a, b) => a - b)) if (out.length === 0 || v - out[out.length - 1]! > tolerance('describeCentreEven')) out.push(v)
  return out
}

function layoutOf(columns: readonly ColumnFacts[]): ColumnLayout {
  const xs = distinct(columns.map((c) => c.at.x))
  const ys = distinct(columns.map((c) => c.at.y))
  const near = (a: number, b: number): boolean => Math.abs(a - b) <= tolerance('describeCentreEven')
  const full = xs.length * ys.length === columns.length && xs.every((x) => ys.every((y) => columns.filter((c) => near(c.at.x, x) && near(c.at.y, y)).length === 1))
  if (full) {
    const sx = evenSpacing(xs)
    const sy = evenSpacing(ys)
    if (xs.length === 1 && sy !== null) return { kind: 'row', spacing: sy, axis: 'y' }
    if (ys.length === 1 && sx !== null) return { kind: 'row', spacing: sx, axis: 'x' }
    if (sx !== null && sy !== null) return { kind: 'grid', across: xs.length, down: ys.length, alongX: sx, alongY: sy }
  }
  return { kind: 'span', from: { x: xs[0]!, y: ys[0]! }, to: { x: xs[xs.length - 1]!, y: ys[ys.length - 1]! } }
}

/** A floor's columns, those of one shape, size and room that number `describeGroupLeast` or more as a group with where they stand. */
export function groupColumns(columns: readonly ColumnFacts[]): Grouped<ColumnFacts>[] {
  const key = (c: ColumnFacts): string => `${c.shape}|${hundredth(c.width)}|${c.depth === null ? '' : hundredth(c.depth)}|${c.room ?? ''}`
  return groupAlike(columns, key)
}

export function columnGroup(columns: readonly ColumnFacts[]): ColumnGroup {
  return { columns, layout: layoutOf(columns) }
}

/** Openings alike: the same type, width, side of the room and what lies beyond. */
export function openingKey(opening: OpeningFacts, face: string, beyond: string): string {
  return `${opening.type}|${hundredth(opening.width)}|${face}|${beyond}`
}

/** The bays of a floor by size across and along, the most first. */
export function baySizes(bays: readonly Bay[]): { width: number; length: number; count: number }[] {
  const sizes = new Map<string, { width: number; length: number; count: number }>()
  for (const bay of bays) {
    const width = hundredth(bay.width)
    const length = hundredth(bay.length)
    const key = `${width}x${length}`
    const found = sizes.get(key)
    if (found === undefined) sizes.set(key, { width, length, count: 1 })
    else found.count++
  }
  return [...sizes.values()].sort((a, b) => b.count - a.count || b.width * b.length - a.width * a.length)
}
