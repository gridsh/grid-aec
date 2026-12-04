/**
 * LVL-52: a storey added on top of a building takes its cores and its record with it.
 *
 * Rooms text that writes a building again with a floor on top of the ones the plan had (most often
 * a copy of its ground floor) is changed before it is compiled, so the building reaches the new
 * floor as a whole:
 *
 * - a room or column line of the building written `through` its old top floor rises through the new
 *   top instead, so the copied floor holds the stair, the lift or the shaft once, as the risen ones;
 * - a stair line from or to the old top floor gets a flight on up to each new floor, in the stair
 *   room of the floor below (named as the compiler names a room written on several floors);
 * - the building's line takes the new floor: its `floors` list, or its block written in the
 *   `floors` form with each of its floors' levels stated, so no floor moves.
 *
 * The changed text is compiled once to check it; a text the change would break is written as it
 * came. The plan keeps the changed text, so the read-back gives it. `storeysLines` says, for each
 * building whose storeys changed, its storeys, height and homes before and after: the line a write
 * and `grid_diff` lead with.
 */
import { buildingHeight, buildingHeights, floorOf, planBuildings, planFlats, planFloors, planStoreys, type FloorPlan } from '@ongrid/floorplan/geometry'
import { joined, name, num, said, type Said, type Value } from '@ongrid/floorplan/messages'
import { baseNamedIn, compileRoomsText, languageOfText } from '@ongrid/floorplan/rooms'
import { safeParseFloorPlan } from '@ongrid/floorplan/types/floorplan'
import type { Project } from '../fs/projectFiles'
import { loadPlan } from './plan'

/** The text to compile, and what was changed in it, said. */
export interface RaisedText {
  readonly text: string
  readonly said: readonly Said[]
}

const FLOOR_LINE = /^\s*floor\s+(\S+)/
const BUILDING_LINE = /^(\s*building\s+)(\S+)/
const THROUGH = /(\bthrough\s+)("[^"]*"|\S+)/
const STAIR_LINE = /^(\s*stair\s+)(\S+)/
const FROM_TO = /(\bfrom\s+)(\S+)(\s+to\s+)([^\s,]+)/
const IN_ROOM = /(\bin\s+)([^\s,]+)/
const firstWord = (line: string): string => line.trim().split(/\s+/)[0] ?? ''
const unquoted = (word: string): string => word.replace(/^"(.*)"$/, '$1')

/** A building of the plan before, or the whole plan when it names none: its floors and its top one. */
interface Holder {
  readonly id: string | null
  readonly floors: ReadonlySet<string>
  readonly top: { readonly id: string; readonly name: string; readonly level: number }
}

function holders(plan: FloorPlan): Holder[] {
  const floors = planFloors(plan)
  const topOf = (own: ReadonlySet<string>): Holder['top'] | null => {
    const mine = floors.filter((f) => own.has(f.id))
    const top = mine[mine.length - 1]
    return top === undefined ? null : { id: top.id, name: top.name ?? top.id, level: Number.isFinite(top.level) ? top.level : 0 }
  }
  const buildings = planBuildings(plan)
  if (buildings.length === 0) {
    const all = new Set(floors.map((f) => f.id))
    const top = topOf(all)
    return top === null ? [] : [{ id: null, floors: all, top }]
  }
  return buildings.flatMap((b) => {
    const own = new Set(b.floors)
    const top = topOf(own)
    return top === null ? [] : [{ id: b.id, floors: own, top }]
  })
}

/** `raiseCores` against the plan file as it is, when there is one the text is written over. */
export function raisedText(project: Project, planFile: string, text: string): RaisedText {
  let before: FloorPlan
  try {
    if (!project.exists(planFile)) return { text, said: [] }
    before = loadPlan(project, planFile, { whole: true }).plan
  } catch {
    // A plan that cannot be read is refused by the write itself, in its words.
    return { text, said: [] }
  }
  return raiseCores(text, before)
}

/** The rooms text with the cores and the building taken up to the floors it adds on top; as it came when it adds none. */
export function raiseCores(text: string, before: FloorPlan): RaisedText {
  const unchanged: RaisedText = { text, said: [] }
  const had = new Set(planFloors(before).map((f) => f.id))
  const lines = text.split('\n')
  // Cheap first: a text whose floor lines are all the plan's adds no floor.
  const written = lines.flatMap((line) => FLOOR_LINE.exec(line)?.[1] ?? [])
  if (!written.some((id) => !had.has(id)) || baseNamedIn(text) !== null) return unchanged
  const first = compileRoomsText(languageOfText(text).text)
  const compiled = first.plan === null ? null : safeParseFloorPlan(first.plan)
  if (compiled === null) return unchanged
  const levelOf = new Map(planFloors(compiled).map((f) => [f.id, Number.isFinite(f.level) ? f.level : 0] as const))
  const holderOf = new Map<string, string>()
  for (const b of compiled.buildings ?? []) for (const f of b.floors) holderOf.set(f, b.id)

  // Each new floor's building: the one the compiled text puts it in, else the one holding the floor it copies, else the only one.
  const copyOf = new Map(lines.flatMap((line) => {
    const id = FLOOR_LINE.exec(line)?.[1]
    const copy = /\bcopy\s+(\S+)/.exec(line)?.[1]
    return id === undefined || copy === undefined ? [] : [[id, unquoted(copy)] as const]
  }))
  const owners = holders(before)
  const added = new Map<Holder, string[]>()
  for (const floor of planFloors(compiled)) {
    if (had.has(floor.id)) continue
    const inside = holderOf.get(floor.id)
    const source = copyOf.get(floor.id)
    const holder = inside !== undefined
      ? owners.find((h) => h.id === inside)
      : owners.length === 1 ? owners[0] : owners.find((h) => source !== undefined && h.floors.has(source))
    if (holder === undefined || (levelOf.get(floor.id) ?? 0) <= holder.top.level) continue
    added.set(holder, [...(added.get(holder) ?? []), floor.id])
  }
  if (added.size === 0) return unchanged

  const out = [...lines]
  const notes: Said[] = []
  const stairIds = new Set(lines.flatMap((line) => STAIR_LINE.exec(line)?.[2] ?? []))
  const roomIds = new Set(compiled.rooms.map((r) => r.id))
  const roomFloor = new Map(compiled.rooms.map((r) => [r.id, floorOf(r)] as const))
  const appended: string[] = []
  for (const [holder, floors] of added) {
    const newTop = floors[floors.length - 1]!
    const top = holder.top
    // Rooms and columns written through the old top floor rise through the new one.
    let floor: string | null = null
    const risen: string[] = []
    lines.forEach((line, i) => {
      const at = FLOOR_LINE.exec(line)
      if (at !== null) floor = at[1]!
      if (!['room', 'rooms', 'column', 'columns'].includes(firstWord(line))) return
      if (holder.id !== null && (floor === null || !holder.floors.has(floor))) return
      const through = THROUGH.exec(line)
      if (through === null || (unquoted(through[2]!) !== top.id && through[2] !== `"${top.name}"`)) return
      out[i] = line.replace(THROUGH, `$1${newTop}`)
      risen.push(line.trim().split(/\s+/)[1] ?? '')
    })
    if (risen.length > 0) notes.push(said('storeys.cores.through', { top: name(top.id), to: name(newTop), parts: joined(risen.map(name), 'join.comma', 'join.and') }))
    // A stair reaching the old top floor goes on up, a flight to each new floor.
    const joins = (line: string, f: string): boolean => {
      const m = FROM_TO.exec(line)
      return m !== null && (m[2] === f || m[4] === f)
    }
    const flights = lines.filter((line) => STAIR_LINE.test(line) && joins(line, top.id) && !floors.some((f) => joins(line, f)))
    for (const line of flights) {
      const stair = STAIR_LINE.exec(line)![2]!
      const room = IN_ROOM.exec(line)?.[2]
      if (room === undefined || !roomIds.has(room)) continue
      const home = roomFloor.get(room)!
      const base = room.startsWith(`${home}-`) ? room.slice(home.length + 1) : room
      const onTop = roomIds.has(`${top.id}-${base}`) ? `${top.id}-${base}` : roomFloor.get(base) === top.id ? base : null
      if (onTop === null) continue
      let below = top.id
      let inRoom = onTop
      for (const f of floors) {
        let id = `${stair}-${f}`
        for (let k = 2; stairIds.has(id); k++) id = `${stair}-${f}-${k}`
        stairIds.add(id)
        appended.push(line.replace(STAIR_LINE, `$1${id}`).replace(FROM_TO, `$1${below}$3${f}`).replace(IN_ROOM, `$1${inRoom}`))
        notes.push(said('storeys.cores.flight', { stair: name(stair), id: name(id), from: name(below), to: name(f) }))
        below = f
        inRoom = `${f}-${base}`
      }
    }
    // The building's record takes the new floors.
    if (holder.id !== null) {
      const loose = floors.filter((f) => holderOf.get(f) === undefined)
      if (loose.length > 0 && joinBuilding(out, holder.id, loose, levelOf)) notes.push(said('storeys.cores.joined', { floors: joined(loose.map(name), 'join.comma', 'join.and'), building: name(holder.id) }))
    }
  }
  if (notes.length === 0) return unchanged
  const raised = [...out, ...appended].join('\n')
  // The changed text is used only when it compiles.
  if (compileRoomsText(languageOfText(raised).text).plan === null) return unchanged
  return { text: raised, said: [...notes, said('storeys.cores.text')] }
}

/**
 * The building's line in the text given the floors: appended to its `floors` list, or its block
 * written in that form, each of its floor lines with its level stated and its `end` line taken out.
 * False when the text has no line for it.
 */
function joinBuilding(lines: string[], building: string, floors: readonly string[], levelOf: ReadonlyMap<string, number>): boolean {
  const at = lines.findIndex((line) => BUILDING_LINE.exec(line)?.[2] === building)
  if (at < 0) return false
  const line = lines[at]!
  if (/\bfloors\b/.test(line)) {
    lines[at] = `${line.trimEnd()} ${floors.join(' ')}`
    return true
  }
  // The block: its floor lines up to its end, the next building line or the end of the text.
  const own: string[] = []
  let inUnit = false
  for (let i = at + 1; i < lines.length; i++) {
    const word = firstWord(lines[i]!)
    if (word === 'unit') inUnit = true
    if (word === 'end') {
      if (inUnit) {
        inUnit = false
        continue
      }
      lines[i] = ''
      break
    }
    if (word === 'building') break
    const floor = FLOOR_LINE.exec(lines[i]!)
    if (floor === null) continue
    own.push(floor[1]!)
    if (!/\blevel\s/.test(lines[i]!)) lines[i] = lines[i]!.replace(/^(\s*floor\s+\S+(?:\s+"[^"]*")?)/, `$1 level ${levelOf.get(floor[1]!) ?? 0}`)
  }
  lines[at] = `${line.trimEnd()} floors ${[...own, ...floors].join(' ')}`
  return true
}

/** One building's storeys, height and homes. */
interface Figures {
  readonly storeys: number
  readonly height: number | null
  readonly homes: number
  readonly floors: ReadonlySet<string>
}

function figuresOf(plan: FloorPlan): Map<string | null, Figures> {
  const storeys = planStoreys(plan)
  const flats = planFlats(plan)
  const homesOn = (floors: ReadonlySet<string>): number => flats.filter((flat) => flat.rooms.some((r) => floors.has(r.floor))).length
  const out = new Map<string | null, Figures>()
  const buildings = buildingHeights(plan, storeys)
  if (buildings.length === 0) {
    const floors = new Set(planFloors(plan).map((f) => f.id))
    out.set(null, { storeys: storeys.above, height: buildingHeight(plan, storeys)?.height ?? null, homes: flats.length, floors })
    return out
  }
  const records = new Map(planBuildings(plan).map((b) => [b.id, new Set(b.floors)] as const))
  for (const b of buildings) {
    const floors = records.get(b.id) ?? new Set<string>()
    out.set(b.id, { storeys: b.storeys.above, height: b.height?.height ?? null, homes: homesOn(floors), floors })
  }
  return out
}

const metres = (v: number | null): Value => (v === null ? said('storeys.height.unknown') : num((Math.round(v * 100) / 100).toFixed(2)))

/** For each building whose storeys changed between the two plans, its storeys, height and homes before and after. */
export function storeysLines(before: FloorPlan, after: FloorPlan): Said[] {
  const was = figuresOf(before)
  const now = figuresOf(after)
  const out: Said[] = []
  for (const [id, b] of now) {
    // A plan that names its buildings now is compared, building by building, with the whole plan it was.
    const a = was.get(id) ?? (was.size === 1 && was.has(null) ? was.get(null) : undefined)
    if (a === undefined || a.storeys === b.storeys) continue
    const fresh = [...b.floors].filter((f) => !a.floors.has(f))
    const gone = [...a.floors].filter((f) => !b.floors.has(f))
    const values = {
      who: id === null ? said('storeys.who.plan') : said('storeys.who.building', { building: name(id) }),
      before: a.storeys,
      after: b.storeys,
      floors: fresh.length + gone.length === 0 ? '' : said(b.storeys > a.storeys ? 'storeys.floors.added' : 'storeys.floors.gone', { floors: joined((b.storeys > a.storeys ? fresh : gone).map(name), 'join.comma', 'join.and') }),
      heightBefore: metres(a.height),
      heightAfter: metres(b.height),
      homes: a.homes + b.homes === 0 ? '' : said('storeys.homes', { before: a.homes, after: b.homes }),
    }
    out.push(said(b.storeys > a.storeys ? 'storeys.added' : 'storeys.fewer', values))
  }
  return out
}
