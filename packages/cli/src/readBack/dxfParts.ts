/**
 * CMD-131: a DXF read for the parts Grid drew in it (`FileParts`), by the extended data every thing
 * in model space carries (CMD-62: `1001 GRID`, `1000` the part's kind, then one `1000` per id).
 *
 * What is read of each thing: a light polyline's points, a line's two ends, a circle's or an arc's
 * centre, an insert's point, turn, mirror and attributes (the `ATTRIB`s after it, up to its
 * `SEQEND`). Points are in metres by the header's `$INSUNITS` (metres when it states none). A fill
 * (`HATCH`) follows its outline and a text is a label, so neither is read; nor is paper space or a
 * block's own drawing. A thing with no `GRID` data is counted by its layer.
 *
 * Pure: the file's text in, its parts out. A file that is no DXF is refused (`ReadBackRefused`).
 */
import { keyText, readKind, type FileParts, type P, type ReadPart, type ReadThing } from './parts'
import { ReadBackRefused } from './refused'

/** `$INSUNITS` codes, in metres. */
const INSUNITS: Readonly<Record<number, number>> = { 1: 0.0254, 2: 0.3048, 4: 0.001, 5: 0.01, 6: 1, 14: 0.1 }

/** The application name Grid's extended data is written under (`DXF_APP`). */
const APP = 'GRID'

/** Things not read for a part's place: a fill follows its outline, a text and an attribute are words. */
const NOT_READ = new Set(['HATCH', 'TEXT', 'MTEXT', 'DIMENSION', 'VIEWPORT', 'ATTRIB', 'SEQEND', 'ATTDEF'])

interface Pair {
  readonly code: number
  readonly value: string
}

function pairsOf(text: string): Pair[] {
  const lines = text.split(/\r\n|\r|\n/)
  const out: Pair[] = []
  for (let i = 0; i + 1 < lines.length; i += 2) {
    const code = Number(lines[i]!.trim())
    if (!Number.isInteger(code)) throw new ReadBackRefused('readBack.dxf.notRead', { line: i + 1 })
    out.push({ code, value: lines[i + 1]!.replace(/^\s+|\s+$/g, '') })
  }
  return out
}

/** The pairs of one section, by its name, else none. */
function section(pairs: readonly Pair[], name: string): Pair[] {
  for (let i = 0; i + 1 < pairs.length; i++) {
    if (pairs[i]!.code === 0 && pairs[i]!.value === 'SECTION' && pairs[i + 1]!.code === 2 && pairs[i + 1]!.value === name) {
      let end = i + 2
      while (end < pairs.length && !(pairs[end]!.code === 0 && pairs[end]!.value === 'ENDSEC')) end++
      return pairs.slice(i + 2, end)
    }
  }
  return []
}

/** The file's unit in metres, from `$INSUNITS`. */
function unitOf(header: readonly Pair[]): number {
  for (let i = 0; i + 1 < header.length; i++) {
    if (header[i]!.code === 9 && header[i]!.value === '$INSUNITS') return INSUNITS[Number(header[i + 1]!.value)] ?? 1
  }
  return 1
}

/** The entities of a section, each its pairs from its `0` on. */
function entitiesOf(pairs: readonly Pair[]): Pair[][] {
  const out: Pair[][] = []
  for (const pair of pairs) {
    if (pair.code === 0) out.push([pair])
    else out[out.length - 1]?.push(pair)
  }
  return out
}

const numberAt = (pairs: readonly Pair[], code: number, fallback = 0): number => {
  const found = pairs.find((p) => p.code === code)
  const value = found === undefined ? NaN : Number(found.value)
  return Number.isFinite(value) ? value : fallback
}

/** The pairs before the extended data, and the part the `GRID` data names, if any. */
function split(pairs: readonly Pair[]): { own: Pair[]; part: { word: string; ids: string[] } | null } {
  const at = pairs.findIndex((p) => p.code === 1001)
  const own = at < 0 ? [...pairs] : pairs.slice(0, at)
  if (at < 0) return { own, part: null }
  let i = pairs.findIndex((p, n) => n >= at && p.code === 1001 && p.value === APP)
  if (i < 0) return { own, part: null }
  const words: string[] = []
  for (i++; i < pairs.length && pairs[i]!.code !== 1001; i++) if (pairs[i]!.code === 1000) words.push(pairs[i]!.value)
  if (words.length < 2) return { own, part: null }
  return { own, part: { word: words[0]!, ids: words.slice(1) } }
}

/** A thing's own points: x at `10`, y at `20`, and a line's far end at `11`, `21`. */
function pointsOf(type: string, own: readonly Pair[], k: number): P[] {
  const out: P[] = []
  const codes = type === 'LINE' ? [10, 11] : [10]
  for (let i = 0; i < own.length; i++) {
    const { code } = own[i]!
    if (!codes.includes(code)) continue
    const y = own.slice(i + 1).find((p) => p.code === code + 10)
    const x = Number(own[i]!.value)
    const yv = y === undefined ? NaN : Number(y.value)
    if (Number.isFinite(x) && Number.isFinite(yv)) out.push([x * k, yv * k])
  }
  return out
}

/** A DXF's parts, and its unit in metres (for the lengths its attributes hold). */
export interface DxfParts extends FileParts {
  readonly metres: number
}

export function readDxfParts(text: string): DxfParts {
  const pairs = pairsOf(text.replace(/^﻿/, ''))
  const entities = section(pairs, 'ENTITIES')
  if (entities.length === 0 && section(pairs, 'HEADER').length === 0) throw new ReadBackRefused('readBack.dxf.notADxf', {})
  const k = unitOf(section(pairs, 'HEADER'))
  const parts = new Map<string, { key: ReadPart['key']; things: ReadThing[] }>()
  const unnamed = new Map<string, number>()
  let last: { says: Map<string, string> } | null = null
  for (const entity of entitiesOf(entities)) {
    const type = entity[0]!.value
    const { own, part } = split(entity)
    if (type === 'ATTRIB') {
      const tag = own.find((p) => p.code === 2)?.value
      if (last !== null && tag !== undefined) last.says.set(tag, own.find((p) => p.code === 1)?.value ?? '')
      continue
    }
    if (type === 'SEQEND') {
      last = null
      continue
    }
    last = null
    // Paper space, its frame and its viewports, holds no part.
    if (numberAt(own, 67) === 1) continue
    if (part === null) {
      if (NOT_READ.has(type)) continue
      const layer = own.find((p) => p.code === 8)?.value ?? '0'
      unnamed.set(layer, (unnamed.get(layer) ?? 0) + 1)
      continue
    }
    if (NOT_READ.has(type)) continue
    const says = new Map<string, string>()
    const mirrored = type === 'INSERT' && numberAt(own, 41, 1) * numberAt(own, 42, 1) < 0
    const thing: ReadThing = { type, points: pointsOf(type, own, k), turn: type === 'INSERT' ? numberAt(own, 50) : 0, mirrored, says }
    if (type === 'INSERT') last = { says }
    const key = { kind: readKind(part.word), word: part.word, ids: part.ids }
    const text0 = keyText(key)
    const entry = parts.get(text0) ?? { key, things: [] }
    entry.things.push(thing)
    parts.set(text0, entry)
  }
  return { parts, unnamed, metres: k }
}

/** Whether a DXF's text names Grid's parts: a DXF Grid wrote. */
export function isGridDxf(text: string): boolean {
  return /(?:^|\n)\s*1001\s*\r?\n\s*GRID\s*\r?\n/.test(text)
}
