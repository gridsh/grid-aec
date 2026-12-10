/**
 * The stairs' changes (LVL-21): a stair added (`addStair`, `grid_add_stair`), changed or removed
 * (`changeStair`, `grid_change_stair`). Each is a patch of the plan's own `stairs`, as every change
 * is, and lays the stair out by rooms text's own reading of its words (`layStair` in
 * `rooms/stairs.ts`), so a tool and a `stair` line give the same stair. A stair changed keeps its
 * record in the file (`parts`), every field it does not change as written.
 *
 * A stair laid in a room is laid out again from its words when its room, shape, way or width
 * changes; a stair along a walking line of its own keeps that line unless a new one is given.
 *
 * LVL-35: a curved or spiral stair is given its centre and sweep, and its foot as `run`'s one
 * point (its head where the sweep takes it) or its foot and head as `run`'s two. It is laid out
 * by `planStairs` alone, as rooms text has no line
 * for it yet; a change keeps its arc unless a straight walking line or a room is given. A
 * ladder or an escalator (`kind`) is laid out as a stair is and kept in the file's `kind`.
 */
import { layStair, stairSummary, stairWordsOf, StairRefused, type StairMade, type StairShape, type StairWay, type StairWords } from '@ongrid/floorplan/rooms'
import { floorOf, planFloors, planStairs, type StairLayout } from '@ongrid/floorplan/geometry'
import { StairSchema, type FloorPlan, type Stair, type StairKind } from '@ongrid/floorplan/types/floorplan'
import type { Survey } from '../quantities/survey'
import { emptyPatch, type Patch } from './edits'
import { EditRefused } from './refused'

type Pair = readonly [number, number]

/** What a call says about a stair: every field but `id` is left out when not given. */
export interface StairRequest {
  readonly id?: string
  readonly name?: string
  readonly from?: string
  readonly to?: string
  readonly width?: number
  readonly room?: string
  readonly shape?: StairShape
  readonly runs?: StairWay
  readonly then?: StairWay
  readonly along?: StairWay
  readonly run?: readonly Pair[]
  /** A whole number; 0 leaves the count to Grid again. */
  readonly risers?: number
  /** LVL-35: a curved stair's centre and the angle it turns through, in degrees, counter-clockwise positive. */
  readonly centre?: Pair
  readonly sweep?: number
  /** LVL-35: a stair, a ladder or an escalator. */
  readonly kind?: StairKind
}

/** LVL-35: the curve fields of a request. */
const CURVE_FIELDS = ['centre', 'sweep'] as const

/** A figure for a sentence: to the millimetre or the tenth of a degree, no trailing zeros. */
const figure = (v: number, places: number): string => String(Math.round(v * 10 ** places) / 10 ** places + 0)

/** LVL-35: the floor a word names: a floor's id, or a room's, which stands for its floor. */
function floorNamed(plan: FloorPlan, word: string, which: 'from' | 'to'): string {
  const floors = planFloors(plan).map((f) => f.id)
  if (floors.includes(word)) return word
  const room = plan.rooms.find((r) => r.id === word)
  if (room !== undefined) return floorOf(room)
  throw new EditRefused(`'${word}' after ${which} is neither a floor of the plan (its floors: ${floors.join(', ')}) nor a room.`)
}

/** LVL-35: what Grid worked out for a curved stair, as the answer says it. */
function curvedSummary(layout: StairLayout): string {
  const curve = layout.flights[0]!.curve!
  const end = (e: StairLayout['lower']): string => (e.room === null ? `on floor ${e.floor}, in no room` : `in ${e.room} on floor ${e.floor}`)
  const turn = figure((Math.abs(curve.sweep) * 180) / Math.PI, 1)
  return (
    `Stair ${layout.id} climbs ${figure(layout.rise, 3)} m in ${layout.risers} risers of ${figure(layout.riserHeight, 3)} m${layout.risersStated ? '' : ' (worked out)'}, ` +
    `going ${figure(layout.going, 3)} m on its walking line, pitch ${layout.pitch.toFixed(1)}°, ${figure(layout.width, 3)} m wide, ` +
    `one curved flight turning ${turn}° ${curve.sweep > 0 ? 'counter-clockwise' : 'clockwise'} going up, round ${figure(curve.centre.x, 3)},${figure(curve.centre.y, 3)} at ${figure(curve.radius, 3)} m, ` +
    `from its foot ${end(layout.lower)} to its head ${end(layout.upper)}.`
  )
}

/** LVL-35: a curved stair's words: the stair as the file keeps it. */
interface CurvedWords {
  readonly id: string
  readonly name?: string
  readonly from: string
  readonly to: string
  readonly width: number
  readonly risers?: number
  readonly centre: Pair
  readonly sweep: number
  /** Its foot, or its foot and head. */
  readonly run: readonly Pair[]
  readonly kind?: StairKind
}

/** LVL-35: a curved stair laid out and checked as every stair is (`planStairs`), or refused. */
function laidCurved(plan: FloorPlan, words: CurvedWords): { stair: Stair; layout: StairLayout; warnings: string[] } {
  if (!Number.isFinite(words.width) || words.width <= 0) throw new EditRefused("Give the stair's width, across its walking line.")
  const from = floorNamed(plan, words.from, 'from')
  const to = floorNamed(plan, words.to, 'to')
  if (from === to) throw new EditRefused(`A stair joins two floors, and from and to are both floor ${from}.`)
  if (words.run.length < 1 || words.run.length > 2) throw new EditRefused("A curved stair's run is its foot, or its foot and its head, joined by its arc.")
  const foot = words.run[0]!
  // Its head, when not given: where the sweep takes its foot round the centre.
  const turn = (words.sweep * Math.PI) / 180
  const dx = foot[0] - words.centre[0]
  const dy = foot[1] - words.centre[1]
  const head: Pair = words.run[1] ?? [
    Number(figure(words.centre[0] + dx * Math.cos(turn) - dy * Math.sin(turn), 6)),
    Number(figure(words.centre[1] + dx * Math.sin(turn) + dy * Math.cos(turn), 6)),
  ]
  const run: [Pair, Pair] = [foot, head]
  const stair: Stair = {
    id: words.id,
    ...(words.name === undefined ? {} : { name: words.name }),
    from,
    to,
    width: words.width,
    run: [[run[0][0], run[0][1]], [run[1][0], run[1][1]]],
    ...(words.risers === undefined ? {} : { risers: words.risers }),
    arc: { centre: [words.centre[0], words.centre[1]], sweep: words.sweep },
    ...(words.kind === undefined || words.kind === 'stair' ? {} : { kind: words.kind }),
  }
  const checked = StairSchema.safeParse(stair)
  if (!checked.success) throw new EditRefused(sentence(`the stair would not be read: ${checked.error.issues[0]!.path.join('.')} ${checked.error.issues[0]!.message}`))
  const others = (plan.stairs ?? []).filter((s) => s.id !== stair.id)
  const laid = planStairs({ ...plan, stairs: [...others, stair] }, () => new Set())
  const own = laid.problems.filter((p) => p.stair === stair.id)
  const error = own.find((p) => p.severity === 'error')
  const layout = laid.stairs.find((s) => s.id === stair.id)
  if (error !== undefined || layout === undefined) throw new EditRefused(sentence(error?.message ?? `stair ${stair.id} could not be laid out`))
  return { stair, layout, warnings: own.filter((p) => p.severity === 'warning').map((p) => sentence(p.message)) }
}

/** A length for a sentence: to the millimetre, no trailing zeros, as the stair's summary gives it. */
const M = (v: number): string => `${Math.round(v * 1000) / 1000 + 0} m`
const sentence = (text: string): string => `${text.charAt(0).toUpperCase()}${text.slice(1)}${/[.:]$/.test(text) ? '' : '.'}`

/** The stair laid out, or the refusal as an edit's. */
function laid(plan: FloorPlan, words: StairWords): StairMade {
  try {
    return layStair(plan, words)
  } catch (error) {
    if (error instanceof StairRefused) throw new EditRefused(sentence(error.message), error.noRoom ? 'edit/no-room-to-stand' : 'edit/refused')
    throw error
  }
}

const listed = (stairs: readonly Stair[]): string => (stairs.length === 0 ? 'The plan has none.' : `Its stairs: ${stairs.slice(0, 20).map((s) => s.id).join(', ')}${stairs.length > 20 ? ` and ${stairs.length - 20} more` : ''}.`)

/** The lines every stair change ends with: what Grid worked out, and what is worth a look. */
const after = (made: StairMade): string[] => [...made.guesses.map(sentence), sentence(stairSummary(made.layout)), ...made.warnings.map(sentence)]

/** LVL-35: a stair laid out by its words, made the kind given and laid out again as that kind, for its warnings. */
function kinded(plan: FloorPlan, made: StairMade, kind: StairKind | undefined): StairMade {
  const rest: Stair = { ...made.stair }
  delete rest.kind
  const stair: Stair = kind === undefined || kind === 'stair' ? rest : { ...rest, kind }
  const laid = planStairs({ ...plan, stairs: [...(plan.stairs ?? []).filter((s) => s.id !== stair.id), stair] }, () => new Set())
  const layout = laid.stairs.find((s) => s.id === stair.id) ?? made.layout
  const warnings = laid.problems.filter((p) => p.stair === stair.id && p.severity === 'warning').map((p) => p.message.charAt(0).toLowerCase() + p.message.slice(1))
  return { ...made, stair, layout, warnings }
}

/** A stair added to the plan, laid in a room by its words or along its walking line. */
export function addStair(survey: Survey, request: StairRequest): Patch {
  const plan = survey.plan
  const stairs = plan.stairs ?? []
  if (request.from === undefined || request.to === undefined) throw new EditRefused('Give the floors the stair joins, from and to: a floor\'s id, or a room\'s, which stands for its floor.')
  if (request.width === undefined) throw new EditRefused('Give the stair\'s width, across its walking line.')
  if (request.risers === 0) throw new EditRefused('risers is a whole number, 1 or more; leave it out for Grid to work the count out.')
  let id = request.id
  if (id === undefined) {
    let n = stairs.length + 1
    while (stairs.some((s) => s.id === `stair-${n}`)) n++
    id = `stair-${n}`
  } else if (stairs.some((s) => s.id === id)) throw new EditRefused(`The plan has a stair with the id ${id} already: give the new one its own, or change that one with grid_change_stair.`)
  if (CURVE_FIELDS.some((k) => request[k] !== undefined)) {
    const curved = laidCurved(plan, curvedWords(request, { id, ...(request.name === undefined ? {} : { name: request.name }), from: request.from, to: request.to, width: request.width, ...(request.kind === undefined ? {} : { kind: request.kind }) }))
    return {
      ...emptyPatch([`Added curved ${curved.stair.kind ?? 'stair'} ${id} from floor ${curved.stair.from} to floor ${curved.stair.to}, ${M(curved.stair.width)} wide.`, curvedSummary(curved.layout), ...curved.warnings]),
      plan: { stairs: [...stairs, curved.stair] },
      extra: { stair: id },
    }
  }
  const { kind, ...rest } = request
  const words: StairWords = { ...rest, id, from: request.from, to: request.to, width: request.width }
  const made = kinded(plan, laid(plan, words), kind)
  const where = made.room === null ? 'along its walking line' : `in ${made.room}`
  return {
    ...emptyPatch([`Added ${made.stair.kind ?? 'stair'} ${id} from floor ${made.stair.from} to floor ${made.stair.to}, ${where}, ${M(made.stair.width)} wide.`, ...after(made)]),
    plan: { stairs: [...stairs, made.stair] },
    extra: { stair: id },
  }
}

const LAYOUT_FIELDS = ['room', 'shape', 'runs', 'then', 'along'] as const

/** LVL-35: what a curved stair keeps from before: its floors, width, name and risers, and its curve as it was. */
interface CurvedKept {
  readonly id: string
  readonly name?: string
  readonly from: string
  readonly to: string
  readonly width: number
  readonly risers?: number
  readonly centre?: Pair
  readonly sweep?: number
  readonly run?: readonly Pair[]
  readonly kind?: StairKind
}

/**
 * LVL-35: a curved stair's words from a request and what it keeps. A new walking line is taken
 * as given; a new centre or sweep keeps its foot and finds its head again; otherwise its foot and
 * head stay where they were.
 */
function curvedWords(request: StairRequest, kept: CurvedKept): CurvedWords {
  const given = LAYOUT_FIELDS.filter((k) => request[k] !== undefined)
  if (given.length > 0) throw new EditRefused(`A curved stair is given its centre and sweep, not ${given.join(', ')}: leave those out, or leave out ${CURVE_FIELDS.filter((k) => request[k] !== undefined).join(', ')} for a stair laid in a room.`)
  const centre = request.centre ?? kept.centre
  const sweep = request.sweep ?? kept.sweep
  if (centre === undefined || sweep === undefined) throw new EditRefused('A curved stair is given its centre and its sweep, the angle it turns through in degrees, counter-clockwise positive: give both.')
  const risers = request.risers === 0 ? undefined : (request.risers ?? kept.risers)
  const kind = request.kind ?? kept.kind
  const base = { id: kept.id, ...(kept.name === undefined ? {} : { name: kept.name }), from: kept.from, to: kept.to, width: kept.width, ...(risers === undefined ? {} : { risers }), ...(kind === undefined ? {} : { kind }), centre, sweep }
  if (request.run !== undefined) return { ...base, run: request.run }
  if (kept.run === undefined || kept.centre === undefined) throw new EditRefused("Give a curved stair's foot as run, \"x,y\" on its walking line, or its foot and its head.")
  const moves = CURVE_FIELDS.some((k) => request[k] !== undefined)
  return { ...base, run: moves ? [kept.run[0]!] : kept.run }
}

/** One stair changed or removed, by id. */
export function changeStair(survey: Survey, request: StairRequest & { readonly id: string; readonly remove?: boolean }): Patch {
  const plan = survey.plan
  const stairs = plan.stairs ?? []
  const stair = stairs.find((s) => s.id === request.id)
  if (stair === undefined) throw new EditRefused(`The plan has no stair with the id ${request.id}. ${listed(stairs)}`)
  const given = (Object.keys(request) as (keyof StairRequest | 'remove')[]).filter((k) => k !== 'id' && k !== 'remove' && request[k] !== undefined)
  if (request.remove === true) {
    if (given.length > 0) throw new EditRefused(`remove takes nothing else: leave out ${given.join(', ')}.`)
    const left = stairs.filter((s) => s !== stair)
    return { ...emptyPatch([`Took stair ${stair.id} out of the plan.`]), plan: { stairs: left.length === 0 ? null : left }, extra: { stair: stair.id } }
  }
  if (given.length === 0) throw new EditRefused('Give what changes: from, to, width, room, shape, runs, then, along, run, risers, name, kind, centre or sweep; or remove.')
  const layoutGiven = LAYOUT_FIELDS.some((k) => request[k] !== undefined)
  const curveGiven = CURVE_FIELDS.some((k) => request[k] !== undefined)
  // LVL-35: a curved stair stays curved unless a room or a walking line of its own is given.
  if (curveGiven || (stair.arc !== undefined && !layoutGiven && (request.run === undefined || request.run.length === 1))) {
    const kept: CurvedKept = {
      id: stair.id,
      ...((request.name ?? stair.name) === undefined ? {} : { name: request.name ?? stair.name! }),
      from: request.from ?? stair.from,
      to: request.to ?? stair.to,
      width: request.width ?? stair.width,
      ...(stair.risers === undefined ? {} : { risers: stair.risers }),
      ...(stair.kind === undefined ? {} : { kind: stair.kind }),
      ...(stair.arc === undefined ? {} : { centre: [stair.arc.centre[0], stair.arc.centre[1]] as Pair, sweep: stair.arc.sweep, run: stair.run.map((p) => [p[0], p[1]] as Pair) }),
    }
    const curved = laidCurved(plan, curvedWords(request, kept))
    const next = curved.stair
    return {
      ...emptyPatch([`Changed curved stair ${stair.id}: ${given.join(', ')}.`, curvedSummary(curved.layout), ...curved.warnings]),
      parts: new Map([['stairs', new Map([[stair.id, { from: next.from, to: next.to, width: next.width, run: next.run, start: null, end: null, risers: next.risers ?? null, arc: next.arc, kind: next.kind ?? null, ...(next.name === undefined ? {} : { name: next.name }) }]])]]),
      extra: { stair: stair.id },
    }
  }
  if (request.run !== undefined && layoutGiven) throw new EditRefused("Give the stair's walking line (run) or the room it is laid in with its shape and the way it runs, not both.")
  const kept = {
    id: stair.id,
    ...((request.name ?? stair.name) === undefined ? {} : { name: request.name ?? stair.name! }),
    from: request.from ?? stair.from,
    to: request.to ?? stair.to,
    width: request.width ?? stair.width,
    ...(request.risers === 0 ? {} : (request.risers ?? stair.risers) === undefined ? {} : { risers: request.risers ?? stair.risers! }),
  }
  const before = stairWordsOf(plan, stair)
  let words: StairWords
  if (request.run !== undefined) words = { ...kept, run: request.run }
  else if (layoutGiven || (request.width !== undefined && before !== null)) {
    const base: Partial<StairWords> = before ?? {}
    const shape = request.shape ?? base.shape
    const straight = (shape ?? 'straight') === 'straight'
    // The old words a new shape does not take go; what the call gives is read as given.
    const then = request.then ?? (straight ? undefined : base.then)
    const along = request.along ?? (straight ? base.along : undefined)
    words = {
      ...kept,
      ...((request.room ?? base.room) === undefined ? {} : { room: request.room ?? base.room! }),
      ...(shape === undefined ? {} : { shape }),
      ...((request.runs ?? base.runs) === undefined ? {} : { runs: request.runs ?? base.runs! }),
      ...(then === undefined ? {} : { then }),
      ...(along === undefined ? {} : { along }),
    }
    if (before === null && (words.room === undefined || words.runs === undefined)) {
      throw new EditRefused(`Stair ${stair.id} runs along a walking line of its own, not laid in a room by Grid: give room and runs (and shape) to lay it in a room, or a new walking line in run.`)
    }
  } else words = { ...kept, run: stair.run.map((p) => [p[0], p[1]] as Pair) }
  const made = kinded(plan, laid(plan, words), request.kind ?? stair.kind)
  const next = made.stair
  const parts: string[] = []
  if (next.from !== stair.from || next.to !== stair.to) parts.push(`floors ${stair.from} to ${stair.to}, now ${next.from} to ${next.to}`)
  if (next.width !== stair.width) parts.push(`width ${M(stair.width)} to ${M(next.width)}`)
  const moved = next.run.length !== stair.run.length || next.run.some((p, i) => p[0] !== stair.run[i]![0] || p[1] !== stair.run[i]![1])
  if (moved) parts.push(made.room === null ? 'a new walking line' : `laid again in ${made.room}`)
  if (next.risers !== stair.risers) parts.push(next.risers === undefined ? 'risers left to Grid to work out' : `risers ${stair.risers ?? 'worked out'} to ${next.risers}`)
  if (next.name !== stair.name) parts.push('its name')
  if ((next.kind ?? 'stair') !== (stair.kind ?? 'stair')) parts.push(`a ${stair.kind ?? 'stair'}, now a ${next.kind ?? 'stair'}`)
  // The file's own record changes only in what changed; a stair said by its two ends is said by its walking line now.
  const change: Record<string, unknown> = {
    from: next.from,
    to: next.to,
    width: next.width,
    ...(moved ? { run: next.run, start: null, end: null } : {}),
    ...(stair.arc === undefined ? {} : { arc: null }),
    kind: next.kind ?? null,
    risers: next.risers ?? null,
    ...(next.name === undefined ? {} : { name: next.name }),
  }
  return {
    ...emptyPatch([`Changed stair ${stair.id}: ${parts.length === 0 ? 'nothing, it is so already' : parts.join('; ')}.`, ...after(made)]),
    parts: new Map([['stairs', new Map([[stair.id, change]])]]),
    extra: { stair: stair.id },
  }
}
