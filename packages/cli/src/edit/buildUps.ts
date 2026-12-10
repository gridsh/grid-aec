/**
 * CMD-141 (C35): one change to the plan's build-ups: a named build-up added, changed in its name or
 * layers, or taken out, and a wall, a wall type, a floor's slab or a floor's roof given one or
 * taken off one. "The outside walls are brick, cavity, insulation and block", "the slab is screed
 * on concrete".
 *
 * A name the plan does not hold, a part it does not have and a build-up still in use when it is
 * taken out are refused. So is any change after which the drawing's own check (`buildUpIssues`)
 * would say something new: the tool and the check cannot differ. Pure: a survey in, a patch out.
 */
import { buildUpIssues, planBuildUps, planFloors, planWallTypes, buildUpTotal, metresText, EXAMPLE_BUILD_UPS } from '@ongrid/floorplan/geometry'
import { BuildUpSchema, type BuildUp, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { likelyId } from '@ongrid/floorplan/types/nearest'
import { quoted } from '../fs/projectFiles'
import type { Survey } from '../quantities/survey'
import { emptyPatch, listed, readingAfter, type Patch } from './edits'
import { EditRefused } from './refused'

/** The parts a build-up is given to or taken off, by id. */
export interface BuildUpParts {
  readonly walls?: readonly string[]
  readonly wallTypes?: readonly string[]
  readonly slabs?: readonly string[]
  readonly roofs?: readonly string[]
}

export interface BuildUpChange extends BuildUpParts {
  /** The build-up to add or change; left out when only `remove` is asked. */
  readonly id?: string
  readonly name?: string
  /** The build-up's layers, replacing its own. */
  readonly layers?: readonly Readonly<Record<string, unknown>>[]
  /** Take the build-up off the parts named instead of giving it to them. */
  readonly unassign?: boolean
  /** Build-ups to take out of the plan: none may still be in use. */
  readonly remove?: readonly string[]
  /** SHT-70: add Grid's three neutral examples (`EXAMPLE_BUILD_UPS`), each the plan does not hold yet. */
  readonly examples?: boolean
}

type RawRecord = Record<string, unknown>

const metres = (value: number): string => `${metresText(value, 3)} m`

/** The parts of the plan that name a build-up, by kind. */
function usersOf(plan: FloorPlan, id: string): { walls: string[]; wallTypes: string[]; slabs: string[]; roofs: string[] } {
  const floors = planFloors(plan)
  return {
    walls: plan.walls.filter((w) => w.buildUp === id).map((w) => w.id),
    wallTypes: [...planWallTypes(plan).values()].filter((t) => t.buildUp === id).map((t) => t.id),
    slabs: floors.filter((f) => f.slabBuildUp === id).map((f) => f.id),
    roofs: floors.filter((f) => f.roofBuildUp === id).map((f) => f.id),
  }
}

/** Where a part named is not found: what the plan has, and the one most likely meant. */
function missing(what: string, id: string, known: readonly string[]): EditRefused {
  const meant = likelyId(id, known)
  const have = known.length === 0 ? `the plan has no ${what}` : `it has ${listed(known.map(quoted), 6)}`
  return new EditRefused(`The plan has no ${what} ${quoted(id)}${meant === null ? '' : `: did you mean ${quoted(meant)}?`} (${have}).`)
}

/** The layers as the schema reads them, or the first fault in the person's words. */
function readBuildUp(id: string, name: string, layers: readonly Readonly<Record<string, unknown>>[]): BuildUp {
  const parsed = BuildUpSchema.safeParse({ id, name, layers })
  if (parsed.success) return parsed.data
  const issue = parsed.error.issues[0]!
  const [, n, field] = issue.path
  const where = typeof n === 'number' ? `Layer ${n + 1} of ${quoted(id)}${typeof field === 'string' ? `, its ${field}` : ''}` : `The build-up ${quoted(id)}`
  throw new EditRefused(`${where}: ${issue.message}. Each layer needs a material and a thickness in metres; only a membrane may be 0 thick.`)
}

const layerText = (buildUp: BuildUp): string => buildUp.layers.map((l) => `${l.material} ${metres(l.thickness)}`).join(', ')

export function setBuildUps(survey: Survey, change: BuildUpChange): Patch {
  const plan = survey.plan
  const lines: string[] = []
  // SHT-70: the examples the plan does not hold yet, added first, so the same call can give one to parts.
  const held = planBuildUps(plan)
  const examples = change.examples === true ? EXAMPLE_BUILD_UPS.filter((example) => !held.has(example.id)) : []
  if (change.examples === true) {
    const kept = EXAMPLE_BUILD_UPS.filter((example) => held.has(example.id))
    for (const example of examples) lines.push(`Added the example build-up ${quoted(example.id)} (${quoted(example.name)}): ${metres(buildUpTotal(example))} in all: ${layerText(example)}. It is an example to copy from, named as one: change its name and layers to the project's own.`)
    if (kept.length > 0) lines.push(`The plan holds ${listed(kept.map((example) => quoted(example.id)), 3)} already: kept as ${kept.length === 1 ? 'it is' : 'they are'}.`)
  }
  const byId: ReadonlyMap<string, BuildUp> = new Map([...held, ...examples.map((example) => [example.id, example] as const)])
  const known = [...byId.keys()]
  const parts: BuildUpParts = change
  const named = (parts.walls?.length ?? 0) + (parts.wallTypes?.length ?? 0) + (parts.slabs?.length ?? 0) + (parts.roofs?.length ?? 0)
  const remove = [...new Set(change.remove ?? [])]

  if (change.id === undefined && remove.length === 0 && change.examples !== true) throw new EditRefused('Nothing to change: give a build-up to add or change, build-ups to remove, or examples.')
  if (change.id === undefined && (change.name !== undefined || change.layers !== undefined || named > 0 || change.unassign === true)) throw new EditRefused('Name the build-up the name, layers or parts are for.')
  if (change.unassign === true && (change.name !== undefined || change.layers !== undefined)) throw new EditRefused('Taking a build-up off parts changes nothing in the build-up itself: give the name or layers in another call.')
  if (change.unassign === true && named === 0) throw new EditRefused('Name the walls, wall types, slabs or roofs to take the build-up off.')
  if (change.id !== undefined && remove.includes(change.id)) throw new EditRefused(`${quoted(change.id)} is both changed and removed: give one.`)

  // The parts named exist, whatever is done to them.
  const floors = planFloors(plan)
  const walls = new Map(plan.walls.map((w) => [w.id, w] as const))
  const wallTypes = planWallTypes(plan)
  for (const id of parts.walls ?? []) {
    const wall = walls.get(id)
    if (wall === undefined) throw missing('wall', id, [...walls.keys()].filter((k) => walls.get(k)!.virtual !== true))
    if (wall.virtual === true) throw new EditRefused(`Wall ${quoted(id)} is a dividing line, which is made of nothing: it takes no build-up.`)
  }
  for (const id of parts.wallTypes ?? []) if (!wallTypes.has(id)) throw missing('wall type', id, [...wallTypes.keys()])
  for (const id of [...(parts.slabs ?? []), ...(parts.roofs ?? [])]) if (!floors.some((f) => f.id === id)) throw missing('floor', id, floors.map((f) => f.id))

  // The list of build-ups after the change.
  let list: BuildUp[] = [...(plan.buildUps ?? []), ...examples]
  let target: BuildUp | undefined
  if (change.id !== undefined) {
    const was = byId.get(change.id)
    if (change.unassign === true) {
      if (was === undefined) throw missing('build-up', change.id, known)
      target = was
    } else if (was === undefined) {
      if (change.name === undefined || change.layers === undefined) throw new EditRefused(`The plan has no build-up ${quoted(change.id)}${likelyId(change.id, known) === null ? '' : `: did you mean ${quoted(likelyId(change.id, known)!)}?`} (${known.length === 0 ? 'it has none' : `it has ${listed(known.map(quoted), 6)}`}); to add it, give its name and its layers.`)
      target = readBuildUp(change.id, change.name, change.layers)
      list.push(target)
      lines.push(`Added build-up ${quoted(target.id)} (${quoted(target.name)}): ${target.layers.length} layer${target.layers.length === 1 ? '' : 's'}, ${metres(buildUpTotal(target))} in all: ${layerText(target)}.`)
    } else if (change.name === undefined && change.layers === undefined) {
      target = was
    } else {
      target = readBuildUp(was.id, change.name ?? was.name, change.layers ?? was.layers)
      list = list.map((b) => (b === was ? target! : b))
      const said: string[] = []
      if (target.name !== was.name) said.push(`name ${quoted(was.name)} → ${quoted(target.name)}`)
      if (change.layers !== undefined && layerText(target) !== layerText(was)) said.push(`layers ${layerText(was)} (${metres(buildUpTotal(was))}) → ${layerText(target)} (${metres(buildUpTotal(target))})`)
      lines.push(said.length === 0 ? `Build-up ${quoted(was.id)} (${quoted(was.name)}) is unchanged.` : `Build-up ${quoted(was.id)}: ${said.join(', ')}.`)
    }
  }

  // Build-ups taken out: none may still be in use.
  for (const id of remove) {
    if (!byId.has(id)) throw missing('build-up', id, known)
    const users = usersOf(plan, id)
    const stillUsed = [
      ...users.walls.map((w) => `wall ${quoted(w)}`),
      ...users.wallTypes.map((t) => `wall type ${quoted(t)}`),
      ...users.slabs.map((f) => `the slab of ${quoted(f)}`),
      ...users.roofs.map((f) => `the roof of ${quoted(f)}`),
    ]
    if (stillUsed.length > 0) throw new EditRefused(`Build-up ${quoted(id)} is still used by ${listed(stillUsed, 6)}: take it off them first (unassign), or give them another build-up.`)
    list = list.filter((b) => b.id !== id)
    lines.push(`Removed build-up ${quoted(id)}.`)
  }

  // Giving it to parts, or taking it off.
  const wallChanges = new Map<string, { buildUp: string | null }>()
  const floorChanges = new Map<string, Record<string, unknown>>()
  let types: Record<string, unknown> | undefined
  if (change.id !== undefined && named > 0) {
    const id = change.id
    const set = change.unassign === true ? null : id
    const sentence = (what: string, ids: readonly string[]): void => {
      if (ids.length > 0) lines.push(change.unassign === true ? `Took build-up ${quoted(id)} off ${what} ${listed(ids.map(quoted), 6)}.` : `Gave ${what} ${listed(ids.map(quoted), 6)} build-up ${quoted(id)}.`)
    }
    for (const w of parts.walls ?? []) {
      const own = walls.get(w)!.buildUp
      if (change.unassign === true && own !== id) throw new EditRefused(`Wall ${quoted(w)} ${own === undefined ? 'names no build-up of its own' : `names build-up ${quoted(own)}, not ${quoted(id)}`}.`)
      wallChanges.set(w, { buildUp: set })
    }
    sentence((parts.walls ?? []).length === 1 ? 'wall' : 'walls', parts.walls ?? [])
    if ((parts.wallTypes ?? []).length > 0) {
      const next = JSON.parse(JSON.stringify(plan.types ?? {})) as Record<string, unknown>
      const typeList = (Array.isArray(next['walls']) ? next['walls'] : []) as Record<string, unknown>[]
      for (const t of parts.wallTypes!) {
        const at = typeList.findIndex((x) => x['id'] === t)
        const own = typeList[at]?.['buildUp']
        if (change.unassign === true && own !== id) throw new EditRefused(`Wall type ${quoted(t)} ${own === undefined ? 'names no build-up' : `names build-up ${quoted(String(own))}, not ${quoted(id)}`}.`)
        if (set === null) delete typeList[at]!['buildUp']
        else typeList[at] = { ...typeList[at]!, buildUp: set }
      }
      next['walls'] = typeList
      types = next
      sentence(parts.wallTypes!.length === 1 ? 'wall type' : 'wall types', parts.wallTypes!)
      const reached = plan.walls.filter((w) => w.virtual !== true && w.wallType !== undefined && parts.wallTypes!.includes(w.wallType) && w.buildUp === undefined).map((w) => w.id)
      const own = plan.walls.filter((w) => w.virtual !== true && w.wallType !== undefined && parts.wallTypes!.includes(w.wallType) && w.buildUp !== undefined && w.buildUp !== id).map((w) => w.id)
      if (reached.length > 0) lines.push(`${reached.length} wall${reached.length === 1 ? '' : 's'} of the type read it: ${listed(reached.map(quoted), 6)}.`)
      if (own.length > 0) lines.push(`${listed(own.map(quoted), 4)} name${own.length === 1 ? 's' : ''} a build-up of ${own.length === 1 ? 'its' : 'their'} own, which wins over the type's.`)
    }
    for (const [list_, field] of [[parts.slabs ?? [], 'slabBuildUp'], [parts.roofs ?? [], 'roofBuildUp']] as const) {
      for (const f of list_) {
        const own = floors.find((x) => x.id === f)![field]
        if (change.unassign === true && own !== id) throw new EditRefused(`The ${field === 'slabBuildUp' ? 'slab' : 'roof'} of floor ${quoted(f)} ${own === undefined ? 'names no build-up' : `names build-up ${quoted(own)}, not ${quoted(id)}`}.`)
        floorChanges.set(f, { ...(floorChanges.get(f) ?? {}), [field]: set })
      }
    }
    if ((parts.slabs ?? []).length > 0) lines.push(change.unassign === true ? `Took build-up ${quoted(id)} off the slab of ${listed(parts.slabs!.map(quoted), 6)}.` : `Gave the slab of ${listed(parts.slabs!.map(quoted), 6)} build-up ${quoted(id)}.`)
    if ((parts.roofs ?? []).length > 0) {
      lines.push(change.unassign === true ? `Took build-up ${quoted(id)} off the roof of ${listed(parts.roofs!.map(quoted), 6)}.` : `Gave the roof of ${listed(parts.roofs!.map(quoted), 6)} build-up ${quoted(id)}.`)
      if (change.unassign !== true) lines.push(`A roof states no thickness of its own, so its build-up (${metres(buildUpTotal(target!))}) is checked against nothing: the section draws the layers as the roof is cut.`)
    }
  }

  // Floors with a record in the plan are merged into; one the plan only derives is written first.
  const added: RawRecord[] = []
  const floorParts = new Map<string, Readonly<Record<string, unknown>>>()
  for (const [f, fields] of floorChanges) {
    if ((plan.floors ?? []).some((x) => x.id === f)) floorParts.set(f, fields)
    else {
      const derived = JSON.parse(JSON.stringify(floors.find((x) => x.id === f))) as RawRecord
      for (const [k, v] of Object.entries(fields)) if (v === null) delete derived[k]
      else derived[k] = v
      added.push(derived)
    }
  }

  const patch0 = emptyPatch(lines)
  const patch: Patch = {
    ...patch0,
    walls: wallChanges,
    plan: { buildUps: list.length === 0 ? null : list, ...(types === undefined ? {} : { types }) },
    ...(floorParts.size === 0 ? {} : { parts: new Map([['floors', floorParts]]) }),
    ...(added.length === 0 ? {} : { lists: new Map([['floors', { remove: new Set<string>(), add: added }]]) }),
  }

  // The drawing's own check, before and after: anything new it says is why the change is refused.
  const before = new Set(buildUpIssues(plan).map((i) => `${i.code}|${i.entity}|${i.id}`))
  const fresh = buildUpIssues(readingAfter(plan, patch)).filter((i) => !before.has(`${i.code}|${i.entity}|${i.id}`))
  if (fresh.length > 0) {
    const how = fresh.some((i) => i.code === 'plan/build-up-thickness') ? ' Make the part as thick as its layers first (grid_change_wall for a wall, grid_set for a floor\'s slab), or change the layers to its thickness.' : ''
    throw new EditRefused(`${listed(fresh.map((i) => i.message.replace(/\.$/, '')), 3)}.${how}`)
  }
  return patch
}
