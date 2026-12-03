/**
 * VEW-123: a redacted copy of the plan, safe to publish: an export that leaves out what was chosen.
 *
 * - `names`: what the parts are called. Every part's id becomes a plain word and its place
 *   (`room-3`, `wall-12`) wherever the plan gives it, unless two parts share it; each room is named
 *   "Room 3", and floors, saved views and named types get a plain word and a number, since they
 *   must have a name; every other name, label, tag, title and note's text is left out, with the
 *   site's name, address, country, latitude and longitude and the rooms text the plan was written
 *   from.
 * - `openings`, `doors`, `windows`: the openings of those types, and the patterns that make them.
 * - `facts`: the facts of the person's own (`properties`) on every part, and each room's number.
 * - `dimensions`: the taped lengths here; a DXF's dimension lines and its rooms' areas are left out
 *   by the exporter (`dimensions: false`). Every copy keeps its true sizes.
 *
 * Pure: a plan in, a new plan out, the plan given never changed (it may be frozen, CMD-51).
 */
import type { FloorPlan } from '@ongrid/floorplan/geometry'
import { english, joined, said, type Said } from '@ongrid/floorplan/messages'
import type { LoadedPlan } from '../command/plan'

/** What a copy may leave out, in the order the answer says them. */
export const REDACT_WHATS = ['names', 'openings', 'doors', 'windows', 'facts', 'dimensions'] as const
export type RedactWhat = (typeof REDACT_WHATS)[number]

export function isRedactWhat(value: unknown): value is RedactWhat {
  return typeof value === 'string' && (REDACT_WHATS as readonly string[]).includes(value)
}

/** The base of a copy's file name when its names are left out: never the plan file's name. */
export const REDACTED_NAME = 'redacted'

/** How many of each were left out or renamed, for the answer. */
export interface RedactCounts {
  readonly names: number
  readonly openings: number
  readonly facts: number
}

/** The keys whose text names a part or says something of it. */
const TEXT_KEYS = new Set(['name', 'title', 'label', 'text', 'tag', 'address', 'source', 'status', 'roomType', 'fromPoint', 'toPoint', 'country', 'projectId', 'streetNames'])

/** The lists whose parts must have a name, by their place in the plan: the plain word each is named by. */
const NAMED_BY: Readonly<Record<string, string>> = { rooms: 'Room', floors: 'Floor', views: 'View', 'types.walls': 'Wall type', 'types.doors': 'Door type', 'types.windows': 'Window type', 'site.datumReference': 'Datum' }

/** The parts of the plan whose names are keys other parts are filled from, kept: the library's entries. */
const NAMES_KEPT = new Set(['library'])

/** What the plan records of where it is and how it was written, left out with the names. */
const PLACE_KEYS = new Set(['latitude', 'longitude', 'written'])

/** The keys whose values are Grid's own words, never an id: kept as they are when ids are renamed. */
const WORD_KEYS = new Set(['use', 'kind', 'phase', 'hinge', 'swing', 'opens', 'units', 'version', 'yAxis', 'display', 'library'])

/** An opening's types: never taken for an id. */
const OPENING_TYPE_WORDS = new Set(['door', 'window', 'opening'])

/** The word a part's new id is made of, by the list it is in; `part` for any other. */
const ID_WORDS: Readonly<Record<string, string>> = { walls: 'wall', openings: 'opening', rooms: 'room', floors: 'floor', items: 'item', stairs: 'stair', columns: 'column', buildings: 'building', flats: 'flat', views: 'view', 'types.walls': 'walltype', 'types.doors': 'doortype', 'types.windows': 'windowtype' }

/** The opening types each word leaves out. */
const OPENING_TYPES: Readonly<Partial<Record<RedactWhat, readonly string[]>>> = { openings: ['door', 'window', 'opening'], doors: ['door'], windows: ['window'] }

/**
 * The words given, each once, in `REDACT_WHATS` order; the first that is not one is thrown back as
 * `{ unknown }` for the caller to refuse in its own words.
 */
export function readRedact(given: readonly unknown[]): readonly RedactWhat[] | { readonly unknown: string } {
  for (const word of given) if (!isRedactWhat(word)) return { unknown: String(word) }
  return REDACT_WHATS.filter((what) => given.includes(what))
}

/**
 * Every part's new id, by its old one: a plain word for its list and its place among them
 * (`room-3`, `wall-12`), for an id no other part has. Ids name parts after what they are
 * (`armoury-door`), so a copy with its names left out keeps none of them.
 */
function partIds(plan: FloorPlan): Map<string, string> {
  const seen = new Map<string, number>()
  const found: { readonly id: string; readonly word: string }[] = []
  const walk = (value: unknown, path: string): void => {
    if (Array.isArray(value)) value.forEach((inner) => walk(inner, path))
    else if (value !== null && typeof value === 'object') {
      for (const [key, inner] of Object.entries(value)) {
        if (key === 'id' && typeof inner === 'string') {
          seen.set(inner, (seen.get(inner) ?? 0) + 1)
          found.push({ id: inner, word: ID_WORDS[path] ?? 'part' })
        } else if (!WORD_KEYS.has(key)) walk(inner, path === '' ? key : `${path}.${key}`)
      }
    }
  }
  walk(plan, '')
  const taken = new Set(seen.keys())
  const counts = new Map<string, number>()
  const ids = new Map<string, string>()
  for (const { id, word } of found) {
    if (seen.get(id) !== 1 || OPENING_TYPE_WORDS.has(id)) continue
    const n = (counts.get(word) ?? 0) + 1
    counts.set(word, n)
    let next = `${word}-${n}`
    for (let more = 2; taken.has(next); more++) next = `${word}-${n}-${more}`
    taken.add(next)
    ids.set(id, next)
  }
  return ids
}

/** A value with every part's id renamed wherever it is given, but where Grid's own words are. */
function renamedIds(value: unknown, ids: ReadonlyMap<string, string>, key: string | null = null): unknown {
  if (key !== null && WORD_KEYS.has(key)) return value
  if (typeof value === 'string') return key === 'type' && OPENING_TYPE_WORDS.has(value) ? value : (ids.get(value) ?? value)
  if (Array.isArray(value)) return value.map((inner) => renamedIds(inner, ids, key))
  if (value === null || typeof value !== 'object') return value
  return Object.fromEntries(Object.entries(value).map(([inner, field]) => [inner, renamedIds(field, ids, inner)]))
}

/**
 * A value with its names left out, or a plain word and a number where a name must be. `path` is
 * where the value is in the plan (`types.walls`), a list's items sharing the list's path.
 */
function unnamed(value: unknown, counts: { names: number }, path = '', place = 0): unknown {
  if (Array.isArray(value)) return value.map((inner, at) => unnamed(inner, counts, path, at))
  if (value === null || typeof value !== 'object' || NAMES_KEPT.has(path)) return value
  const out: Record<string, unknown> = {}
  for (const [key, field] of Object.entries(value)) {
    if (TEXT_KEYS.has(key) || PLACE_KEYS.has(key)) {
      if (field === undefined) continue
      counts.names++
      const word = key === 'name' ? NAMED_BY[path] : undefined
      if (word !== undefined) out[key] = `${word} ${place + 1}`
      continue
    }
    out[key] = unnamed(field, counts, path === '' ? key : `${path}.${key}`, place)
  }
  return out
}

/** A value with every `properties` left out, and a room's number when `rooms` is the list. */
function factless(value: unknown, counts: { facts: number }, list: string | null = null): unknown {
  if (Array.isArray(value)) return value.map((inner) => factless(inner, counts, list))
  if (value === null || typeof value !== 'object') return value
  const out: Record<string, unknown> = {}
  for (const [key, field] of Object.entries(value)) {
    if (key === 'properties' || (key === 'number' && list === 'rooms')) {
      counts.facts += key === 'properties' && field !== null && typeof field === 'object' ? Object.keys(field).length : 1
      continue
    }
    out[key] = factless(field, counts, Array.isArray(field) ? key : list)
  }
  return out
}

/** The plan with what `whats` names left out, and how many of each. The plan given is not changed. */
export function redactPlan<P extends FloorPlan>(plan: P, whats: readonly RedactWhat[]): { readonly plan: P; readonly counts: RedactCounts; readonly ids: ReadonlyMap<string, string> } {
  let out = plan as unknown as Record<string, unknown>
  const counts = { names: 0, openings: 0, facts: 0 }
  const types = new Set(whats.flatMap((what) => OPENING_TYPES[what] ?? []))
  if (types.size > 0) {
    const openings = plan.openings.filter((opening) => !types.has(opening.type))
    counts.openings = plan.openings.length - openings.length
    const patterns = plan.patterns?.filter((pattern) => !types.has((pattern as { readonly type?: string }).type ?? ''))
    out = { ...out, openings, ...(patterns === undefined ? {} : { patterns }) }
  }
  if (whats.includes('facts')) out = factless(out, counts) as Record<string, unknown>
  if (whats.includes('dimensions') && out['taped'] !== undefined) {
    out = Object.fromEntries(Object.entries(out).filter(([key]) => key !== 'taped'))
  }
  let ids: ReadonlyMap<string, string> = new Map()
  if (whats.includes('names')) {
    // A note, a tag and a sketch's text are words only: left out whole, so none is drawn empty.
    const words = (part: { readonly kind?: string; readonly text?: string }): boolean => part.kind === 'note' || part.kind === 'tag' || part.text !== undefined
    const annotations = plan.annotations?.filter((part) => !words(part))
    const sketch = plan.sketch?.filter((part) => !words(part as { readonly kind?: string; readonly text?: string }))
    counts.names += (plan.annotations?.length ?? 0) - (annotations?.length ?? 0) + (plan.sketch?.length ?? 0) - (sketch?.length ?? 0)
    out = { ...out, ...(annotations === undefined ? {} : { annotations }), ...(sketch === undefined ? {} : { sketch }) }
    ids = partIds(out as unknown as FloorPlan)
    out = unnamed(renamedIds(out, ids), counts) as Record<string, unknown>
  }
  return { plan: out as unknown as P, counts, ids }
}

/**
 * A loaded plan whose plan is redacted (`redactPlan`). With its names left out it holds no file
 * text and no stated plan, and its read faults and broken parts are named by their new ids.
 * Everything else it holds as it was read; nothing is redacted when `whats` is empty.
 */
export function redactedLoaded(loaded: LoadedPlan, whats: readonly RedactWhat[]): { readonly loaded: LoadedPlan; readonly counts: RedactCounts; readonly ids: ReadonlyMap<string, string> } {
  if (whats.length === 0) return { loaded, counts: { names: 0, openings: 0, facts: 0 }, ids: new Map() }
  const made = redactPlan(loaded.plan, whats)
  const own = Object.getOwnPropertyDescriptors(loaded) as PropertyDescriptorMap
  own['plan'] = { value: made.plan, enumerable: true }
  if (loaded.stated !== undefined) own['stated'] = { value: redactPlan(loaded.stated, whats).plan, enumerable: true }
  if (whats.includes('names')) {
    delete own['text']
    delete own['stated']
    if (loaded.faults !== undefined) own['faults'] = { value: renamedIds(loaded.faults, made.ids), enumerable: true }
    if (loaded.leftOut !== undefined) own['leftOut'] = { value: renamedIds(loaded.leftOut, made.ids), enumerable: true }
    own['broken'] = { value: new Set([...loaded.broken].map((id) => made.ids.get(id) ?? id)), enumerable: true }
  }
  return { loaded: Object.defineProperties({}, own) as LoadedPlan, counts: made.counts, ids: made.ids }
}

/** A copy's file name: `redacted.dxf` (and a floor's number) with its names left out, else `plan-redacted.dxf`. */
export function redactedFileName(fileName: string, whats: readonly RedactWhat[], floorPlace: number | null): string {
  if (whats.length === 0) return fileName
  const dot = fileName.lastIndexOf('.')
  const extension = dot <= 0 ? '' : fileName.slice(dot)
  if (whats.includes('names')) {
    // VEW-80: the data is named apart, so it is never taken for a plan file.
    const data = fileName.endsWith('-data.json') ? '-data' : ''
    return `${REDACTED_NAME}${floorPlace === null ? '' : `-floor-${floorPlace}`}${data}${extension}`
  }
  return dot <= 0 ? `${fileName}-${REDACTED_NAME}` : `${fileName.slice(0, dot)}-${REDACTED_NAME}${extension}`
}

/** The line that says what a copy leaves out; null when nothing was asked to be left out. */
export function redactedText(whats: readonly RedactWhat[], counts: RedactCounts): string | null {
  if (whats.length === 0) return null
  const parts: Said[] = whats.map((what) => {
    if (what === 'names') return said('drawing.export.redacted.names', { n: counts.names })
    if (what === 'facts') return said('drawing.export.redacted.facts', { n: counts.facts })
    if (what === 'dimensions') return said('drawing.export.redacted.dimensions')
    return said(`drawing.export.redacted.${what}`, { n: counts.openings })
  })
  return english(said('drawing.export.redacted', { what: joined(parts, 'join.and') }))
}
