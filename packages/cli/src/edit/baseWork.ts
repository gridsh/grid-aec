/**
 * CMD-85 (C16): a change a fit-out makes to its base plan's walls, openings and rooms, as the
 * fit-out's own work.
 *
 * The base file is never written. A change that reaches a base part is worked out as the work in
 * a plan with phases is (`phasedPatch`): the plan read flat, every part with its phase stated, the
 * base's parts existing. A door widened is a new door and its old self, demolished; a wall taken
 * out stays, to be demolished; a wall moved is new and the wall it was is kept, demolished. That
 * patch is the plan after the change as Grid reads it (`fitOutReading`). The fit-out's file then
 * gets each base part the change reached restated under its id, with its phase
 * (`fitOutFile`): `mergeBase` reads it in the base part's place. A base part the change would take
 * out of the plan altogether (a wall cut into pieces) has no record that says so, and is refused.
 * The base's fixtures, columns, grids and stairs stay read-only (`baseTouched`).
 */
import { phaseReading, type FloorPlan } from '@ongrid/floorplan/geometry'
import { english, name, said } from '@ongrid/floorplan/messages'
import { ownParts } from '@ongrid/floorplan/rooms'
import { statedOpening, statedWall } from '@ongrid/floorplan/types/floorplan'
import { applyPatch, emptyPatch, listed, type Patch } from './edits'
import { phasedPatch } from './phases'
import { EditRefused } from './refused'

type RawRecord = Record<string, unknown>

/** The ids of the walls, openings and rooms a base gave its fit-out (`LoadedBase`). */
export interface BaseParts {
  readonly file: string
  readonly walls: ReadonlySet<string>
  readonly openings: ReadonlySet<string>
  readonly rooms: ReadonlySet<string>
}

/** The fit-out's own parts: `ownParts`, with the base's rooms read in taken out too. */
export function fitOutOwn<T extends Parameters<typeof ownParts>[0] & Pick<FloorPlan, 'rooms'>>(plan: T, base: Parameters<typeof ownParts>[1] & { readonly rooms?: ReadonlySet<string> }): T {
  const rooms = base.rooms
  return ownParts(rooms === undefined || rooms.size === 0 ? plan : { ...plan, rooms: plan.rooms.filter((room) => !rooms.has(room.id)) }, base)
}

/** The base walls, openings and rooms a patch changes or takes out, by id. */
export function baseReached(patch: Patch, base: BaseParts): string[] {
  const ids = [
    ...[...patch.walls.keys(), ...(patch.removeWalls ?? [])].filter((id) => base.walls.has(id)),
    ...[...patch.openings.keys(), ...patch.removeOpenings].filter((id) => base.openings.has(id)),
    ...[...patch.rooms.keys(), ...(patch.removeRooms ?? [])].filter((id) => base.rooms.has(id)),
  ]
  return [...new Set(ids)]
}

/** The plan read with no base: each part's phase stated as the fit-out reads it, the base's existing. */
function readFlat(plan: FloorPlan): FloorPlan {
  const read = phaseReading(plan)
  const { base: _base, ...rest } = plan
  void _base
  return {
    ...rest,
    walls: plan.walls.map((wall) => ({ ...wall, phase: read.wall(wall) })),
    openings: plan.openings.map((opening) => ({ ...opening, phase: read.opening(opening) })),
    rooms: plan.rooms.map((room) => ({ ...room, phase: read.room(room) })),
  }
}

/**
 * The change as the fit-out's work, as Grid reads the plan after it: `patch` made on `plan` (the
 * fit-out as read, its base in it), with what it does to the base's parts kept as the work.
 */
export function fitOutReading(plan: FloorPlan, patch: Patch): Patch {
  return phasedPatch(readFlat(plan), patch)
}

/**
 * The patch the fit-out's file takes for `patch` (from `fitOutReading`): each change to a base
 * part made a record of the fit-out's own under the part's id, with its phase. Refused with
 * `EditRefused` when the change would take a base part out of the plan altogether.
 */
export function fitOutFile(plan: FloorPlan, base: BaseParts, patch: Patch): Patch {
  const gone = [
    ...[...(patch.removeWalls ?? [])].filter((id) => base.walls.has(id)),
    ...[...patch.removeOpenings].filter((id) => base.openings.has(id)),
    ...[...(patch.removeRooms ?? [])].filter((id) => base.rooms.has(id)),
  ]
  if (gone.length > 0) throw new EditRefused(english(said('base.work.gone', { parts: listed(gone.map((id) => `"${id}"`), 4), base: name(base.file) })))
  const restate = <K extends 'walls' | 'openings' | 'rooms'>(key: K, ids: ReadonlySet<string>, stated: (part: FloorPlan[K][number]) => RawRecord): { changes: Map<string, unknown>; added: RawRecord[] } => {
    const changes = new Map(patch[key] as ReadonlyMap<string, unknown>)
    const added: RawRecord[] = []
    for (const [id, change] of patch[key] as ReadonlyMap<string, unknown>) {
      if (!ids.has(id)) continue
      const part = (plan[key] as readonly FloorPlan[K][number][]).find((p) => p.id === id)
      if (part === undefined) continue
      const one = applyPatch({ [key]: [stated(part)] }, { ...emptyPatch([]), [key]: new Map([[id, change]]) } as Patch)[key] as RawRecord[]
      const record = one[0]!
      added.push(record['phase'] === undefined ? { ...record, phase: 'existing' } : record)
      changes.delete(id)
    }
    return { changes, added }
  }
  const walls = restate('walls', base.walls, (wall) => statedWall(wall) as unknown as RawRecord)
  const openings = restate('openings', base.openings, (opening) => statedOpening(opening) as unknown as RawRecord)
  const rooms = restate('rooms', base.rooms, (room) => ({ ...room }) as unknown as RawRecord)
  const restated = [...walls.added, ...openings.added, ...rooms.added].map((part) => `"${String(part['id'])}"`)
  return {
    ...patch,
    walls: walls.changes as Patch['walls'],
    addWalls: [...(patch.addWalls ?? []), ...walls.added],
    openings: openings.changes as Patch['openings'],
    addOpenings: [...(patch.addOpenings ?? []), ...openings.added],
    rooms: rooms.changes as Patch['rooms'],
    addRooms: [...(patch.addRooms ?? []), ...rooms.added],
    said: restated.length === 0 ? patch.said : [...patch.said, english(said(restated.length === 1 ? 'base.work.restated.one' : 'base.work.restated.many', { parts: listed(restated, 6), base: name(base.file) }))],
  }
}
