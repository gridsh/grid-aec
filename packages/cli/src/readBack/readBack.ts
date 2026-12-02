/**
 * CMD-131: a DXF or IFC Grid wrote, read back against the plan: the file the drafter saved and the
 * same file as Grid writes it from the plan now (`exportFile`, the same profile, scale, marks and
 * floors as `grid_export`), each read for its parts (`dxfParts.ts`, `ifcParts.ts`), compared part
 * by part (`reading.ts`).
 *
 * - A DXF names its parts in its extended data. The floors it holds are the floors of the parts it
 *   names: one floor of several is compared with that floor's export. In a file of several floors a
 *   floor after the first is moved along X; each floor's move is found by comparing the file of
 *   every floor with the file of that floor alone, and taken off, so every point is on the plan's
 *   own axes.
 * - An IFC names its parts by GlobalId. The plan's are worked out as the exporter gives them
 *   (`ifcGuid` of the project id, the element's kind, its floor and the part's id; a GlobalId the
 *   part keeps from another tool first, CNT-59), so each element is named by its part's id.
 *
 * The file is read through the project's one reader (inside the project, the size limit), as UTF-8,
 * else Windows-1252. Pure but for that read; a file that can't be read back is refused
 * (`ReadBackRefused`).
 */
import path from 'path'
import { DEFAULT_FLOOR_ID, ifcGlobalId } from '@ongrid/floorplan/types/floorplan'
import { dxfText, ifcGuid, planFloors, type FloorPlan } from '@ongrid/floorplan/geometry'
import { PathRefused, type Project } from '../fs/projectFiles'
import { exportFile, projectNameOf } from '../command/export'
import { foreignFileKind } from '../command/planFile'
import type { LoadedPlan } from '../command/plan'
import { DRAWING_MAX_BYTES } from '../drawing/fromDrawing'
import { readDxfParts } from './dxfParts'
import { readIfcElements, type IfcElements } from './ifcParts'
import { keyText, readKind, type FileParts, type PartKey, type ReadPart } from './parts'
import { compareParts, type ReadFormat, type Reading } from './reading'
import { ReadBackRefused } from './refused'

export interface ReadBack {
  readonly format: ReadFormat
  /** The file as the project shows it. */
  readonly shown: string
  readonly reading: Reading
  /** Things the drafter drew with no Grid id, by layer or element type. */
  readonly unnamed: ReadonlyMap<string, number>
}

/** The drawing's text: UTF-8, else Windows-1252. */
function drawingText(project: Project, file: string): { text: string; bytes: Uint8Array } {
  let bytes: Uint8Array
  try {
    bytes = project.readBytes(file, DRAWING_MAX_BYTES)
  } catch (error) {
    if (error instanceof PathRefused) throw error
    const errno = (error as NodeJS.ErrnoException).code
    if (errno === 'ENOENT') throw new ReadBackRefused('readBack.file.missing', { file })
    if (errno === 'EISDIR') throw new ReadBackRefused('readBack.file.folder', { file })
    if (errno === 'EFBIG') throw new ReadBackRefused('readBack.file.large', { file, mb: DRAWING_MAX_BYTES / 1024 / 1024 })
    throw new ReadBackRefused('readBack.file.unread', { file })
  }
  try {
    return { text: new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^﻿/, ''), bytes }
  } catch {
    return { text: new TextDecoder('windows-1252').decode(bytes), bytes }
  }
}

/** The floor each part a key names stands on (its first id's), or null for a part Grid does not read back. */
function floorOfKey(plan: FloorPlan, key: PartKey): string | null {
  const id = key.ids[0]
  if (id === undefined) return null
  const floorOf = (part: { readonly floor?: string | undefined } | undefined): string | null => (part === undefined ? null : (part.floor ?? DEFAULT_FLOOR_ID))
  switch (key.kind) {
    case 'wall':
      return floorOf(plan.walls.find((w) => w.id === id))
    case 'door':
    case 'window':
    case 'opening': {
      const opening = plan.openings.find((o) => o.id === id)
      return opening === undefined ? null : (opening.floor ?? floorOf(plan.walls.find((w) => w.id === opening.wall)))
    }
    case 'room':
      return floorOf(plan.rooms.find((r) => r.id === id))
    case 'item':
      return floorOf((plan.items ?? []).find((i) => i.id === id))
    case 'column':
      return floorOf((plan.columns ?? []).find((c) => c.id === id))
    default:
      return null
  }
}

/** The parts with their ids as the plan writes them, from the DXF's text of them. */
function planIds(plan: FloorPlan, parts: FileParts): FileParts {
  const ids = new Map<string, string>()
  for (const list of [plan.walls, plan.openings, plan.rooms, plan.items ?? [], plan.columns ?? []] as readonly (readonly { readonly id: string }[])[]) for (const part of list) ids.set(dxfText(part.id), part.id)
  const out = new Map<string, ReadPart>()
  for (const part of parts.parts.values()) {
    const key = { ...part.key, ids: part.key.ids.map((id) => ids.get(id) ?? id) }
    out.set(keyText(key), { key, things: part.things })
  }
  return { parts: out, unnamed: parts.unnamed }
}

/** Every point of the parts on `floor` moved back by `dx` along X. */
function movedBack(plan: FloorPlan, parts: FileParts, shifts: ReadonlyMap<string, number>): FileParts {
  if ([...shifts.values()].every((dx) => dx === 0)) return parts
  const out = new Map<string, ReadPart>()
  for (const [text, part] of parts.parts) {
    const floor = floorOfKey(plan, part.key)
    const dx = floor === null ? 0 : (shifts.get(floor) ?? 0)
    out.set(text, dx === 0 ? part : { key: part.key, things: part.things.map((thing) => ({ ...thing, points: thing.points.map(([x, y]) => [x - dx, y] as const) })) })
  }
  return { parts: out, unnamed: parts.unnamed }
}

/** The move along X of each floor in a file of several: the commonest gap between a part there and in its floor's own file. */
function floorShifts(plan: FloorPlan, whole: FileParts, single: ReadonlyMap<string, FileParts>): Map<string, number> {
  const out = new Map<string, number>()
  for (const [floor, own] of single) {
    const counts = new Map<number, number>()
    for (const [text, part] of own.parts) {
      if (floorOfKey(plan, part.key) !== floor) continue
      const there = whole.parts.get(text)?.things[0]?.points[0]
      const here = part.things[0]?.points[0]
      if (there === undefined || here === undefined) continue
      const dx = Math.round((there[0] - here[0]) * 1e6) / 1e6
      counts.set(dx, (counts.get(dx) ?? 0) + 1)
    }
    const best = [...counts].sort((a, b) => b[1] - a[1])[0]
    out.set(floor, best === undefined ? 0 : best[0])
  }
  return out
}

const textOf = (data: string | Uint8Array): string => (typeof data === 'string' ? data : new TextDecoder().decode(data))

function readDxf(project: Project, loaded: LoadedPlan, planFile: string, text: string): { fresh: FileParts; edited: FileParts; metres: number; unnamed: Map<string, number> } {
  const plan = loaded.plan
  const raw = readDxfParts(text)
  if (raw.parts.size === 0) throw new ReadBackRefused('readBack.dxf.noIds', {})
  const edited0 = planIds(plan, raw)
  const floors = planFloors(plan).map((f) => f.id)
  const named = new Set([...edited0.parts.values()].map((part) => floorOfKey(plan, part.key)).filter((f): f is string => f !== null))
  const one = floors.length > 1 && named.size === 1 ? [...named][0]! : null
  const exported = (floor: string | null): FileParts => planIds(plan, readDxfParts(textOf(exportFile(project, loaded, planFile, 'dxf', floor === null ? {} : { floor }).data)))
  const fresh0 = exported(one)
  const shifts = one === null && floors.length > 1 ? floorShifts(plan, fresh0, new Map(floors.map((f) => [f, exported(f)] as const))) : new Map<string, number>()
  const unnamed = new Map<string, number>()
  for (const [layer, n] of raw.unnamed) {
    const more = n - (fresh0.unnamed.get(layer) ?? 0)
    if (more > 0) unnamed.set(layer, more)
  }
  return { fresh: movedBack(plan, fresh0, shifts), edited: movedBack(plan, edited0, shifts), metres: raw.metres, unnamed }
}

/** Each of the plan's GlobalIds, and the part it names, as the exporter gives them out. */
function planGuids(plan: FloorPlan, projectId: string): Map<string, PartKey> {
  const out = new Map<string, PartKey>()
  const floors = [null, ...planFloors(plan).map((f) => f.id)]
  const add = (kind: string, word: string, id: string, kept: string | undefined): void => {
    const key: PartKey = { kind: readKind(word), word, ids: [id] }
    const own = kept === undefined ? null : ifcGlobalId(kept)
    if (own !== null) out.set(own, key)
    for (const floor of floors) out.set(ifcGuid(JSON.stringify([projectId, kind, floor, id])), key)
  }
  for (const wall of plan.walls) add('wall', 'wall', wall.id, wall.identity?.guid)
  for (const opening of plan.openings) add(opening.type, opening.type, opening.id, opening.identity?.guid)
  for (const room of plan.rooms) add('space', 'room', room.id, room.identity?.guid)
  for (const item of plan.items ?? []) add('item', 'item', item.id, undefined)
  for (const column of plan.columns ?? []) add('column', 'column', column.id, undefined)
  return out
}

function ifcParts(read: IfcElements, guids: ReadonlyMap<string, PartKey>): FileParts {
  const parts = new Map<string, ReadPart>()
  for (const element of read.elements.values()) {
    const key = guids.get(element.guid)
    if (key === undefined) continue
    // A door's or a window's void is Grid's own; the door or the window is the part.
    if (element.type === 'IFCOPENINGELEMENT' && key.kind !== 'opening') continue
    const text = keyText(key)
    parts.set(text, { key, things: [...(parts.get(text)?.things ?? []), element] })
  }
  return { parts, unnamed: new Map() }
}

function readIfc(project: Project, loaded: LoadedPlan, planFile: string, text: string): { fresh: FileParts; edited: FileParts; unnamed: Map<string, number> } {
  const plan = loaded.plan
  const stored: unknown = plan.projectId
  const projectId = typeof stored === 'string' && stored !== '' ? stored : projectNameOf(planFile)
  const guids = planGuids(plan, projectId)
  const editedRead = readIfcElements(text)
  const edited = ifcParts(editedRead, guids)
  if (edited.parts.size === 0) throw new ReadBackRefused('readBack.ifc.noIds', {})
  const freshRead = readIfcElements(textOf(exportFile(project, loaded, planFile, 'ifc', {}).data))
  const unnamed = new Map<string, number>()
  for (const element of editedRead.elements.values()) {
    if (guids.has(element.guid) || freshRead.elements.has(element.guid) || element.type === 'IFCOPENINGELEMENT') continue
    unnamed.set(element.type, (unnamed.get(element.type) ?? 0) + 1)
  }
  return { fresh: ifcParts(freshRead, guids), edited, unnamed }
}

/** The file read against the plan. `planFile` is the plan's path as given, which the export is named and seeded by. */
export function readBackFile(project: Project, loaded: LoadedPlan, planFile: string, from: string): ReadBack {
  const shown = project.shown(project.resolve(from))
  const { text, bytes } = drawingText(project, from)
  const ext = path.extname(from).toLowerCase()
  const kind = foreignFileKind(bytes) ?? (ext === '.dxf' ? 'dxf' : ext === '.ifc' ? 'ifc' : null)
  if (kind === 'dxf') {
    const { fresh, edited, metres, unnamed } = readDxf(project, loaded, planFile, text)
    return { format: 'dxf', shown, reading: compareParts(loaded.plan, fresh, edited, { format: 'dxf', metresPerUnit: metres }), unnamed }
  }
  if (kind === 'ifc') {
    const { fresh, edited, unnamed } = readIfc(project, loaded, planFile, text)
    return { format: 'ifc', shown, reading: compareParts(loaded.plan, fresh, edited, { format: 'ifc', metresPerUnit: 1 }), unnamed }
  }
  throw new ReadBackRefused('readBack.file.kind', { file: shown })
}
