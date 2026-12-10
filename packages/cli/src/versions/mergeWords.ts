/**
 * CMD-152: a merge's conflicts in words (`merge.ts`), each with both sides' changes: "Wall "W07":
 * ours moved 0.30 m east, theirs moved 0.20 m west".
 *
 * A wall's move is said as the diff says one: across the drawing by its sides (east is +x, north
 * is +y), lengthened or shortened at an end, or turned. An item's move by its place. Any other
 * change by its fields, the first three of them, each from what it was to what it is.
 *
 * Pure: the parts as each version has them in, sentences by their keys out (`messages/en.ts`).
 */
import { metresText, rounded, tolerance, type FloorPlan, type Wall } from '@ongrid/floorplan/geometry'
import { wallMotion } from '@ongrid/floorplan/geometry/diff/motion'
import { joined, name, num, said, type Said, type Value } from '@ongrid/floorplan/messages'
import type { Clash, MergeSide, ReadVersions } from './merge'
import { derivedOf, isRecord, partsBy, same, type Json } from './mergeParts'

/** A part one side removed while the other side added or changed parts that name it. */
export interface Breaking {
  readonly target: { readonly list: string; readonly id: string; readonly part: Json | undefined }
  /** The side that removed it. */
  readonly remover: MergeSide
  /** The side whose parts name it. */
  readonly by: MergeSide
  readonly parts: readonly { readonly list: string; readonly id: string; readonly part: Json; readonly added: boolean }[]
}

/** How many of a part's changed fields are named before the rest are counted. */
const FIELDS_MOST = 3

const SIDE_KEY = { ours: 'merge.side.ours', theirs: 'merge.side.theirs' } as const

/** A side's name in a sentence: ours, theirs. */
export const sideSaid = (side: MergeSide): Said => said(SIDE_KEY[side])

/** A figure from the plan as it is said: to a tenth of a millimetre, no trailing zeros. */
const figure = (value: number): Value => num(String(rounded(value, 4)))

/** A part's name or id, for what a person reads it by. */
function shownName(part: Json | undefined, id: string): string {
  const named = part?.['name']
  return typeof named === 'string' && named.trim() !== '' ? named : id
}

/** What an opening is, by its type. */
function openingType(part: Json | undefined): 'door' | 'window' | 'opening' {
  const type = part?.['type']
  return type === 'door' || type === 'window' ? type : 'opening'
}

/** "Wall "W07"", "Door "D9"", "Room "Bed 1"", "The plan's site.latitude". */
export function thingSaid(path: readonly string[], id: string | null, part: Json | undefined): Said {
  const list = path.join('.')
  if (id === null) return said('merge.thing.field', { field: list })
  if (list === 'walls') return said('thing.wall', { id: name(id) })
  if (list === 'openings') {
    const type = openingType(part)
    return said(type === 'door' ? 'thing.door' : type === 'window' ? 'thing.window' : 'thing.opening', { id: name(id) })
  }
  if (list === 'rooms') return said('thing.room', { id: name(shownName(part, id)) })
  if (list === 'floors') return said('thing.floor', { id: name(shownName(part, id)) })
  if (list === 'items') return said('thing.item', { id: name(id) })
  if (list === 'stairs') return said('thing.stair', { id: name(id) })
  return said('merge.thing.other', { list, id: name(id) })
}

/** "door "D9"", "wall "W12"": a part as the end of a sentence names it. */
function partSaid(list: string, id: string, part: Json): Said {
  if (list === 'openings') {
    const type = openingType(part)
    return said(type === 'door' ? 'merge.part.door' : type === 'window' ? 'merge.part.window' : 'issue.part.named.opening', { id: name(id) })
  }
  if (list === 'walls') return said('issue.part.named.wall', { id: name(id) })
  if (list === 'rooms') return said('issue.part.named.room', { id: name(shownName(part, id)) })
  return said('merge.part.other', { list, id: name(id) })
}

/** "0.30 m east and 0.10 m north", by the sides of the drawing; null for no move. */
function wayWords(dx: number, dy: number): Value | null {
  const least = tolerance('diffMovement')
  const parts: Value[] = []
  if (Math.abs(dx) >= least) parts.push(said(dx > 0 ? 'diff.massing.east' : 'diff.massing.west', { distance: num(metresText(Math.abs(dx))) }))
  if (Math.abs(dy) >= least) parts.push(said(dy > 0 ? 'diff.massing.north' : 'diff.massing.south', { distance: num(metresText(Math.abs(dy))) }))
  return parts.length === 0 ? null : joined(parts, 'join.comma', 'join.and')
}

const pointOf = (value: unknown): readonly [number, number] | null =>
  Array.isArray(value) && value.length === 2 && typeof value[0] === 'number' && typeof value[1] === 'number' ? [value[0], value[1]] : null

/** A plain value as it is said: a figure, a name, a point; null for what holds more. */
function valueSaid(value: unknown): Value | null {
  if (typeof value === 'number') return figure(value)
  if (typeof value === 'string') return name(value)
  if (typeof value === 'boolean') return String(value)
  const point = pointOf(value)
  if (point !== null) return joined([figure(point[0]), figure(point[1])], 'join.comma')
  return null
}

/** One field's change, from what it was to what it is. */
function fieldSaid(field: string, before: unknown, after: unknown): Said {
  if (after === undefined) return said('merge.change.fieldCut', { field })
  const now = valueSaid(after)
  if (now === null) return said('merge.change.fieldOther', { field })
  if (before === undefined) return said('merge.change.fieldSet', { field, after: now })
  const was = valueSaid(before)
  return was === null ? said('merge.change.fieldSet', { field, after: now }) : said('merge.change.field', { field, before: was, after: now })
}

/** The fields of a part that changed, the first few named and the rest counted. */
function fieldsSaid(before: Json, after: Json, skip: ReadonlySet<string>): Value[] {
  const fields = [...Object.keys(before), ...Object.keys(after).filter((key) => !Object.hasOwn(before, key))].filter((key) => !skip.has(key) && !same(before[key], after[key]))
  const named: Value[] = fields.slice(0, FIELDS_MOST).map((field) => fieldSaid(field, before[field], after[field]))
  if (fields.length > FIELDS_MOST) named.push(said('merge.change.more', { count: fields.length - FIELDS_MOST }))
  return named
}

/** How a wall moved, said: across, at an end, turned, or by each end. */
function motionSaid(before: Wall, after: Wall): Value | null {
  const motion = wallMotion(before, after, tolerance('diffLength'))
  if (motion === undefined) return null
  if (motion.kind === 'translated') {
    const by = wayWords(motion.vector[0], motion.vector[1])
    return by === null ? null : said('merge.change.moved', { by })
  }
  if (motion.kind === 'resized') {
    const at = motion.fixedEnd === 'start' ? 'end' : 'start'
    const length = num(metresText(Math.abs(motion.lengthDelta)))
    if (motion.lengthDelta > 0) return said(at === 'end' ? 'merge.change.lengthened.end' : 'merge.change.lengthened.start', { length })
    return said(at === 'end' ? 'merge.change.shortened.end' : 'merge.change.shortened.start', { length })
  }
  if (motion.kind === 'rotated') {
    const degrees = num(String(rounded(Math.abs(motion.angleDeg), 1)))
    return said(motion.angleDeg > 0 ? 'merge.change.turned.ccw' : 'merge.change.turned.cw', { degrees })
  }
  const start = wayWords(after.start[0] - before.start[0], after.start[1] - before.start[1])
  const end = wayWords(after.end[0] - before.end[0], after.end[1] - before.end[1])
  if (start !== null && end !== null) return said('merge.change.movedEnds', { start, end })
  if (start !== null) return said('merge.change.movedStart', { by: start })
  if (end !== null) return said('merge.change.movedEnd', { by: end })
  return null
}

const WALL_ENDS: ReadonlySet<string> = new Set(['id', 'start', 'end'])
const ITEM_PLACE: ReadonlySet<string> = new Set(['id', 'at'])
const ONLY_ID: ReadonlySet<string> = new Set(['id'])

/** A side's change to a part (or a field), from the ancestor's to the side's, in words. */
function changeSaid(path: readonly string[], id: string | null, base: unknown, side: unknown, plans: { readonly base: FloorPlan | null; readonly side: FloorPlan | null }): Value {
  if (side === undefined) return said(id === null ? 'merge.change.cut' : 'merge.change.removed')
  if (base === undefined) {
    if (id !== null) return said('merge.change.added')
    const now = valueSaid(side)
    return now === null ? said('merge.change.other') : said('merge.change.set', { after: now })
  }
  if (id === null || !isRecord(base) || !isRecord(side)) {
    const was = valueSaid(base)
    const now = valueSaid(side)
    return was === null || now === null ? said('merge.change.other') : said('merge.change.to', { before: was, after: now })
  }
  const list = path.join('.')
  const words: Value[] = []
  let skip = new Set([...ONLY_ID, ...(derivedOf(path) ?? [])])
  if (list === 'walls') {
    const before = plans.base?.walls.find((wall) => wall.id === id)
    const after = plans.side?.walls.find((wall) => wall.id === id)
    const moved = before !== undefined && after !== undefined ? motionSaid(before, after) : null
    if (moved !== null) {
      words.push(moved)
      skip = new Set([...skip, ...WALL_ENDS])
    }
  }
  if (list === 'items') {
    const was = pointOf(base['at'])
    const now = pointOf(side['at'])
    const by = was !== null && now !== null ? wayWords(now[0] - was[0], now[1] - was[1]) : null
    if (by !== null) {
      words.push(said('merge.change.moved', { by }))
      skip = new Set([...skip, ...ITEM_PLACE])
    }
  }
  words.push(...fieldsSaid(base, side, skip))
  return words.length === 0 ? said('merge.change.other') : joined(words, 'join.comma', 'join.and')
}

/** What a part added on both sides holds on each, where the two differ. */
function addedSaid(ours: Json, theirs: Json, ignore: ReadonlySet<string> | undefined): { readonly ours: Value; readonly theirs: Value } {
  const fields = [...Object.keys(ours), ...Object.keys(theirs).filter((key) => !Object.hasOwn(ours, key))].filter((key) => !(ignore?.has(key) ?? false) && !same(ours[key], theirs[key]))
  const each = (part: Json): Value => {
    const words: Value[] = fields.slice(0, FIELDS_MOST).map((field) => {
      if (part[field] === undefined) return said('merge.change.valueNone', { field })
      const value = valueSaid(part[field])
      return value === null ? said('merge.change.fieldOther', { field }) : said('merge.change.value', { field, value })
    })
    if (fields.length > FIELDS_MOST) words.push(said('merge.change.more', { count: fields.length - FIELDS_MOST }))
    return joined(words, 'join.comma', 'join.and')
  }
  return { ours: each(ours), theirs: each(theirs) }
}

/** A part or a field changed both ways, said with both changes. */
export function clashSaid(clash: Clash, read: ReadVersions): Said {
  const part = [clash.ours, clash.theirs, clash.base].find(isRecord)
  const thing = thingSaid(clash.path, clash.id, part)
  if (clash.kind === 'addedBoth' && isRecord(clash.ours) && isRecord(clash.theirs)) {
    const values = addedSaid(clash.ours, clash.theirs, derivedOf(clash.path))
    return said('merge.conflict.addedBoth', { thing, ...values })
  }
  const ours = changeSaid(clash.path, clash.id, clash.base, clash.ours, { base: read.plans.base, side: read.plans.ours })
  const theirs = changeSaid(clash.path, clash.id, clash.base, clash.theirs, { base: read.plans.base, side: read.plans.theirs })
  return said('merge.conflict.both', { thing, ours, theirs })
}

/** A part one side removed and the other named: "Wall "W04": ours removed it, and theirs added door "D9" on it". */
export function breaksSaid(breaking: Breaking): Said {
  const done = breaking.parts.map((part) => said(part.added ? 'merge.done.added' : 'merge.done.changed', { part: partSaid(part.list, part.id, part.part) }))
  return said('merge.conflict.breaks', {
    thing: thingSaid([breaking.target.list], breaking.target.id, breaking.target.part),
    side: sideSaid(breaking.remover),
    other: sideSaid(breaking.by),
    done: joined(done, 'join.comma', 'join.and'),
  })
}

/** A room whose walls close round it on each side but not with both sides' changes. */
export function unclosedSaid(room: Json, walls: readonly string[], read: ReadVersions): Said {
  const id = typeof room['id'] === 'string' ? room['id'] : ''
  const changed = (side: MergeSide): Value => {
    const before = partsBy(read.raw.base['walls'])
    const after = partsBy(read.raw[side]['walls'])
    const named = walls.filter((wall) => !same(before.get(wall), after.get(wall))).map((wall) => said('issue.part.named.wall', { id: name(wall) }))
    return named.length === 0 ? said('merge.walls.none') : joined(named, 'join.comma', 'join.and')
  }
  return said('merge.conflict.unclosed', { thing: thingSaid(['rooms'], id, room), ours: changed('ours'), theirs: changed('theirs') })
}

/** An error the merged plan's check finds that neither side has alone, or why the merged plan could not be read. */
export function togetherSaid(issue: Said | string): Said {
  return said('merge.conflict.together', { issue })
}

/** Ours and theirs written in different units. */
export function unitsSaid(ours: string, theirs: string): Said {
  return said('merge.conflict.units', { ours: name(ours), theirs: name(theirs) })
}

