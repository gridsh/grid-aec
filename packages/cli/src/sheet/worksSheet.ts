/**
 * SHT-32: the works sheet (`grid sheet --layout works`, `grid_sheet layout=works`): a plan's
 * building work (its phases, CNT-10) made into a builder's pack. A first page says what the work
 * does to the floor area and how many parts go and come; then, floor by floor, the floor as it
 * stands before the work (existing), what is to be demolished (demolition) and the floor after
 * the work (proposed), each drawn at the one scale and frame of every floor page, with its key on
 * it and the floor's part of the work beside it; then the elevations before and after, the
 * take-off of the work in its three lists (`planChange`), the schedules of the work and the
 * notes.
 *
 * The works look is the technical look with the phases in the colours of a regional
 * convention (`WORKS_COLOURS`): on a plan built in Spain, or written in Spanish with no country
 * stated, demolition in yellow and new work in red; elsewhere black and grey.
 *
 * Every figure is code that exists: the areas `phaseAreas`, the lists `planChange`, the doors and
 * windows `openingSchedule`, the phases `phaseReading`. Pure: `pages.ts` hands it the pictures,
 * the units and the elevations; `pdf.ts` draws each picture from the plan in its state
 * (`worksPlanOf`) and the key (`worksKey.ts`).
 */
import { phaseReading, planFloors, planHasPhases, planInState, wallLength, wallStandsOn, floorOf, type FloorPlan, type PlanState } from '@ongrid/floorplan/geometry'
import { english, said, type MessageKey } from '@ongrid/floorplan/messages'
import type { ScheduleMarkLabels } from '@ongrid/floorplan/geometry/drawingMarks'
import { countryOf } from '@ongrid/floorplan/types/places'
import type { Phase } from '@ongrid/floorplan/types/floorplan'
import { TECHNICAL_LOOK, type Look, type PhaseLook } from '@ongrid/viewer/src/picture/look'
import type { LoadedPlan } from '../command/plan'
import { CHANGE_LISTS, planChange, type ChangeList } from '../quantities/change'
import { phaseAreas, planAsItStands, type Change } from '../quantities/phaseState'
import { openingSchedule } from '../quantities/schedule'
import { surveyPlan } from '../quantities/survey'
import type { Body, SheetFigure, SheetPicture, SheetRow, SheetTable, SheetUnits, Words } from './pages'
import type { SideDrawings } from './sideDrawings'

/** The three plans of each floor, in the order they are printed. */
export const WORKS_STATES = ['existing', 'demolition', 'proposed'] as const
export type WorksState = (typeof WORKS_STATES)[number]

/** The regional colour conventions of a works drawing: `es`, Spanish works drawings; `plain`, black and grey. */
export type WorksConvention = 'plain' | 'es'

/**
 * Each convention's phase colours. What stays is one grey whatever its kind, so what is new or
 * goes stands out from it; `plain` draws new work black and demolition dashed black, `es` new
 * work red and demolition dashed yellow, as Spanish works drawings do.
 */
export const WORKS_COLOURS: Readonly<Record<WorksConvention, PhaseLook>> = {
  plain: { existing: '#a6a6a6', new: '#000000', demolished: '#000000', newOpening: '#000000' },
  es: { existing: '#a6a6a6', new: '#d0021b', demolished: '#e0a800', newOpening: '#d0021b' },
}

/** One entry of a plan page's key: a filled swatch, a dashed one, or a mark's tag. */
export interface WorksKeyEntry {
  readonly swatch: 'fill' | 'dash' | 'tag'
  readonly color: string
  readonly words: string
}

/** What a works plan picture draws: the plan in its state, the convention's look and the key on it. */
export interface WorksPicture {
  readonly state: WorksState
  readonly convention: WorksConvention
  readonly key: readonly WorksKeyEntry[]
}

/** The convention a plan's works are drawn in: by the country it states, else by the sheet's language. */
export function worksConvention(plan: FloorPlan, language: string): WorksConvention {
  const country = plan.site?.country
  if (country !== undefined) return countryOf(country)?.code === 'ES' ? 'es' : 'plain'
  return language === 'es' ? 'es' : 'plain'
}

/** The works look: the sheet's technical look with the convention's phase colours. */
export function worksLook(convention: WorksConvention): Look {
  return { ...TECHNICAL_LOOK, phases: WORKS_COLOURS[convention] }
}

/**
 * The plan a works picture draws: before the work with no phase (existing), before it with what
 * goes marked (demolition), after it with what is new marked (proposed); for the elevations, the
 * building as it stands then. A plan with no phases, or a picture of no state, is the plan.
 */
export function worksPlanOf(plan: FloorPlan, picture: SheetPicture | null): FloorPlan {
  if (picture === null || !planHasPhases(plan)) return plan
  if (picture.kind === 'drawings') return picture.state === undefined ? plan : planAsItStands(plan, picture.state)
  if (picture.kind !== 'plan' || picture.works === undefined) return plan
  const state = picture.works.state
  return state === 'existing' ? planAsItStands(plan, 'before') : planInState(plan, state === 'demolition' ? 'before' : 'after')
}

/** What `pages.ts` lends the works sheet: the floor pictures, the units, the elevations and the title block. */
export interface WorksSheetParts {
  readonly picture: (floor: string, works: WorksPicture, marks: ScheduleMarkLabels) => SheetPicture
  readonly units: SheetUnits
  readonly undecided: (floor: string) => string[]
  /** The elevations of the building as it stands in a state, or null when there are none. */
  readonly elevations: (state: PlanState) => SideDrawings | null
  /** The elevations page of a state, its title and subtitle given. */
  readonly elevationsPage: (sides: SideDrawings, state: PlanState, title: string) => Body
}

const DASH = '–'
/** A mark's tag is drawn in the technical look's ink. */
const TAG_INK = TECHNICAL_LOOK.ink

/** A change, signed: `+12.5`, `−3.0`, `0.0`. */
function signed(value: number | null, units: SheetUnits): string {
  if (value === null) return DASH
  const shown = units.area(Math.abs(value))
  if (/^[0.,]+$/.test(shown)) return shown
  return `${value < 0 ? '−' : '+'}${shown}`
}

const area = (value: number | null, units: SheetUnits): string => (value === null ? DASH : units.area(value))

/** The words of a phase in a list: stays, to be demolished, new. */
const phaseWord = (phase: Phase, w: Words): string => w.say(`sheet.works.phase.${phase}` as MessageKey)

/** The line that says what the work does to the net floor area. */
function areaLine(net: Change, units: SheetUnits, w: Words): string | null {
  if (net.existing === null || net.proposed === null || net.change === null) return null
  const values = { area: units.area(Math.abs(net.change)), unit: units.areaUnit, before: units.area(net.existing), after: units.area(net.proposed) }
  const shown = units.area(Math.abs(net.change))
  if (/^[0.,]+$/.test(shown)) return w.say('sheet.works.area.same', values)
  return w.say(net.change > 0 ? 'sheet.works.area.gained' : 'sheet.works.area.lost', values)
}

/**
 * SHT-32: what a client sheet of a plan with phases says on its cover: that the plan holds
 * building work, what its drawings show, and the floor area the work gains; and the figure of
 * the area gained. Nothing on a plan with no phases.
 */
export function clientWorkLines(plan: FloorPlan, units: SheetUnits, w: Words): { lines: string[]; figure: SheetFigure | null } {
  if (!planHasPhases(plan)) return { lines: [], figure: null }
  const net = phaseAreas(plan).net
  const line = areaLine(net, units, w)
  return {
    lines: [w.say('sheet.works.client'), ...(line === null ? [] : [line])],
    figure: net.change === null ? null : { value: `${signed(net.change, units)} ${units.areaUnit}`, label: w.say('sheet.works.figure.gained') },
  }
}

/** The key of a works plan, for what it draws: the wall tones before the work, or what stays, goes and is new. */
function keyOf(state: WorksState, convention: WorksConvention, tags: boolean, w: Words): WorksKeyEntry[] {
  const colours = WORKS_COLOURS[convention]
  const fills = TECHNICAL_LOOK.walls.fill
  if (state === 'existing') {
    return [
      { swatch: 'fill', color: fills.outside, words: w.say('drawing.key.outsideWall') },
      { swatch: 'fill', color: fills.inside, words: w.say('drawing.key.insideWall') },
      { swatch: 'fill', color: fills.partition, words: w.say('drawing.key.partition') },
    ]
  }
  const stays: WorksKeyEntry = { swatch: 'fill', color: colours.existing ?? fills.inside, words: w.say('sheet.works.key.stays') }
  if (state === 'demolition') {
    return [
      stays,
      { swatch: 'dash', color: colours.demolished, words: w.say('drawing.key.demolished') },
      ...(tags ? [{ swatch: 'tag' as const, color: TAG_INK, words: w.say('sheet.works.key.tag.demolished') }] : []),
    ]
  }
  return [
    stays,
    { swatch: 'fill', color: colours.new ?? fills.inside, words: w.say('drawing.key.newWall') },
    ...(tags ? [{ swatch: 'tag' as const, color: TAG_INK, words: w.say('sheet.works.key.tag.new') }] : []),
  ]
}

export function worksBodies(loaded: LoadedPlan, name: string, w: Words, parts: WorksSheetParts): Body[] {
  const plan = loaded.plan
  const units = parts.units
  const convention = worksConvention(plan, w.language)
  const title = w.say('sheet.works.title')
  const floors = planFloors(plan)
  const floorName = new Map(floors.map((floor) => [floor.id, floor.name] as const))
  const read = phaseReading(plan)
  const table = phaseAreas(plan)
  const page = (pageTitle: string, rest: Partial<Body>): Body => ({
    kind: 'summary', floor: null, topLine: `${name} / ${pageTitle}`, title: pageTitle, subtitle: null,
    paragraphs: [], figures: [], table: null, picture: null, notes: [], ...rest,
  })
  const join = (list: readonly string[]): string => list.join(w.say('join.comma'))

  // The parts of the work, by floor.
  const walls = plan.walls.filter((wall) => !loaded.broken.has(wall.id) && !wall.virtual)
  const wallsById = new Map(walls.map((wall) => [wall.id, wall] as const))
  const openingFloor = (wallId: string): string | null => {
    const wall = wallsById.get(wallId)
    return wall === undefined ? null : floorOf(wall)
  }
  const survey = surveyPlan(plan)
  const openings = openingSchedule(survey, { stated: plan }).rows
  const sizeOf = (width: number, height: number): string => `${units.length(width)} × ${units.length(height)}`
  const counts = (phase: Phase) => ({
    walls: walls.filter((wall) => read.wall(wall) === phase).length,
    openings: plan.openings.filter((o) => !loaded.broken.has(o.id) && openingFloor(o.wall) !== null && read.opening(o) === phase).length,
    rooms: plan.rooms.filter((room) => !loaded.broken.has(room.id) && read.room(room) === phase).length,
  })
  const gone = counts('demolished')
  const added = counts('new')

  // The first page: what the work does.
  const net = table.net
  const figures: SheetFigure[] = [
    { value: `${area(net.existing, units)} ${units.areaUnit}`, label: w.say('sheet.works.figure.before') },
    { value: `${area(net.proposed, units)} ${units.areaUnit}`, label: w.say('sheet.works.figure.after') },
    { value: `${signed(net.change, units)} ${units.areaUnit}`, label: w.say('sheet.works.figure.gained') },
    { value: `${signed(table.grossExternal.change, units)} ${units.areaUnit}`, label: w.say('sheet.works.figure.grossGained') },
  ]
  const floorRows: SheetRow[] = table.floors.map((f) => ({
    name: floorName.get(f.floor) ?? f.floor,
    detail: w.say('sheet.works.floor.row', { before: area(f.existing, units), after: area(f.proposed, units) }),
    area: signed(f.change, units),
  }))
  const line = areaLine(net, units, w)
  const first = page(title, {
    paragraphs: [w.say('sheet.works.head'), ...(line === null ? [] : [line])],
    figures,
    table: {
      heading: w.say('sheet.works.floors', { unit: units.areaUnit }),
      rows: floorRows,
      total: { name: w.say('sheet.works.total'), detail: w.say('sheet.works.floor.row', { before: area(net.existing, units), after: area(net.proposed, units) }), area: signed(net.change, units) },
      note: w.say('areas.measure.net.measures'),
    },
    notes: [
      w.say('sheet.works.counts.demolished', gone),
      w.say('sheet.works.counts.new', added),
      ...(gone.walls + gone.openings + gone.rooms + added.walls + added.openings + added.rooms === 0 ? [w.say('sheet.works.nothing')] : []),
      w.say(`sheet.works.convention.${convention}` as MessageKey),
      w.say('areas.measure.grossExternal.measures'),
    ],
  })

  // Each floor: existing, demolition, proposed.
  const floorPages = floors.flatMap((floor): Body[] => {
    const id = floor.id
    const onFloor = (phase: Phase) => ({
      walls: walls.filter((wall) => read.wall(wall) === phase && wallStandsOn(plan, wall, id)),
      openings: openings.filter((o) => o.phase === phase && o.floor === id),
      rooms: table.rooms.filter((r) => r.phase === phase && r.floor === id),
    })
    const rowsOf = (list: ReturnType<typeof onFloor>, phase: Phase): SheetRow[] => [
      ...list.walls.map((wall): SheetRow => ({ name: w.say('sheet.works.wall', { id: wall.id }), detail: w.say('sheet.works.wall.detail', { thickness: units.length(wall.thickness) }), area: units.length(wallLength(wall)) })),
      ...list.openings.map((o): SheetRow => ({
        name: `${o.mark} ${w.say((o.type === 'opening' || o.kind === null ? `sheet.type.${o.type}` : `sheet.kind.${o.type}.${o.kind}`) as MessageKey)} ${o.id}`,
        detail: join([sizeOf(o.width, o.height), `${o.between[0]} – ${o.between[1]}`]),
        area: '1',
      })),
      ...list.rooms.map((r): SheetRow => ({ name: r.name, detail: r.use === null ? null : w.use(r.use), area: `${area(phase === 'new' ? r.proposed : r.existing, units)} ${units.areaUnit}` })),
    ]
    const marks = (list: ReturnType<typeof onFloor>): ScheduleMarkLabels => ({ rooms: new Map(), openings: new Map(list.openings.map((o) => [o.id, o.mark] as const)) })
    const before = table.rooms.filter((r) => r.floor === id && r.existing !== null)
    const beforeNet = table.floors.find((f) => f.floor === id)?.existing ?? null
    const statePage = (state: WorksState, listed: SheetTable | null, tags: boolean, notes: readonly string[], shownMarks: ScheduleMarkLabels): Body => {
      const stateTitle = w.say(`sheet.works.plan.${state}` as MessageKey)
      return {
        kind: 'floor', floor: id, topLine: `${name} / ${title} / ${floor.name}`, title: `${floor.name}: ${stateTitle}`, subtitle: title,
        paragraphs: [w.say(`sheet.works.plan.${state}.note` as MessageKey)], figures: [], table: listed,
        picture: parts.picture(id, { state, convention, key: keyOf(state, convention, tags, w) }, shownMarks),
        notes: [...notes, ...parts.undecided(id)],
      }
    }
    const existing = statePage('existing', before.length === 0 ? null : {
      heading: w.say('sheet.works.rooms.before', { unit: units.areaUnit }),
      rows: before.map((r) => ({ name: r.name, detail: r.use === null ? null : w.use(r.use), area: area(r.existing, units) })),
      total: { name: w.say('sheet.netArea'), detail: null, area: area(beforeNet, units) },
      note: null,
    }, false, [], { rooms: new Map(), openings: new Map() })
    const goes = onFloor('demolished')
    const goesRows = rowsOf(goes, 'demolished')
    const demolition = statePage('demolition', goesRows.length === 0 ? null : { heading: w.say('sheet.works.demolished.heading', { unit: units.lengthWord }), rows: goesRows, total: null, note: w.say('sheet.works.list.note') },
      goes.openings.length > 0, goesRows.length === 0 ? [w.say('sheet.works.none.demolished')] : [], marks(goes))
    const comes = onFloor('new')
    const comesRows = rowsOf(comes, 'new')
    const proposed = statePage('proposed', comesRows.length === 0 ? null : { heading: w.say('sheet.works.new.heading', { unit: units.lengthWord }), rows: comesRows, total: null, note: w.say('sheet.works.list.note') },
      comes.openings.length > 0, comesRows.length === 0 ? [w.say('sheet.works.none.new')] : [], marks(comes))
    return [existing, demolition, proposed]
  })

  // The elevations before and after the work.
  const elevations = (['before', 'after'] as const).flatMap((state): Body[] => {
    const sides = parts.elevations(state)
    return sides === null || sides.elevations.length === 0 ? [] : [parts.elevationsPage(sides, state, w.say(`sheet.works.elevations.${state}` as MessageKey))]
  })

  // The take-off: one page per list, each line with its quantity and its rule under the table.
  const change = planChange(plan)
  const listKey: Readonly<Record<ChangeList, MessageKey>> = { demolish: 'sheet.works.takeoff.demolish', 'make good': 'sheet.works.takeoff.makeGood', new: 'sheet.works.takeoff.new' }
  const quantity = (value: number): string => units.mark(value.toFixed(2))
  // The take-off's rules that name a tool, in the sheet's own words: a sheet is for people.
  const ownRule = new Map<string, MessageKey>([
    [english(said('change.rule.floor')), 'sheet.works.rule.newFloor'],
    [english(said('change.rule.slab')), 'sheet.works.rule.slab'],
    [english(said('change.rule.roof')), 'sheet.works.rule.roof'],
  ])
  const ruleOf = (rule: string): string => { const key = ownRule.get(rule); return key === undefined ? rule : w.say(key) }
  const takeoff = CHANGE_LISTS.flatMap((list, i): Body[] => {
    const lines = change.lines.filter((l) => l.list === list)
    if (lines.length === 0) return []
    const listTitle = w.say(listKey[list])
    return [page(w.say('sheet.works.takeoff.title', { list: listTitle }), {
      paragraphs: i === 0 || !change.lines.some((l) => CHANGE_LISTS.indexOf(l.list) < i) ? [w.say('sheet.works.takeoff.head')] : [],
      table: {
        heading: w.say('sheet.works.takeoff.heading', { list: listTitle }),
        rows: lines.map((l): SheetRow => ({ name: l.what, detail: l.assumed ? w.say('sheet.works.takeoff.assumed') : null, area: `${l.unit === 'nr' ? String(Math.round(l.quantity)) : quantity(l.quantity)} ${w.say(`sheet.works.unit.${l.unit}` as MessageKey)}` })),
        total: null,
        note: null,
      },
      notes: [...new Set(lines.map((l) => ruleOf(l.rule)))],
    })]
  })

  // The schedules of the work: the rooms before and after, then the doors and windows that go and come.
  const roomRows: SheetRow[] = table.rooms.map((r) => ({
    name: r.name,
    detail: w.say('sheet.works.room.row', { phase: phaseWord(r.phase, w), floor: floorName.get(r.floor) ?? r.floor, before: area(r.existing, units), after: area(r.proposed, units) }),
    area: signed(r.change, units),
  }))
  const rooms = page(w.say('sheet.works.schedules'), {
    table: { heading: w.say('sheet.works.rooms.heading', { unit: units.areaUnit }), rows: roomRows, total: { name: w.say('sheet.works.total'), detail: null, area: signed(net.change, units) }, note: w.say('areas.measure.net.measures') },
  })
  const worked = openings.filter((o) => o.phase !== 'existing')
  const doors = page(w.say('sheet.works.openings'), {
    table: worked.length === 0 ? null : {
      heading: w.say('sheet.works.openings.heading'),
      rows: worked.map((o): SheetRow => ({
        name: `${o.mark} ${w.say((o.type === 'opening' || o.kind === null ? `sheet.type.${o.type}` : `sheet.kind.${o.type}.${o.kind}`) as MessageKey)} ${o.id}`,
        detail: join([phaseWord(o.phase, w), sizeOf(o.width, o.height), ...(o.type === 'window' ? [w.say('sheet.sill', { sill: units.length(o.sill, 'height') })] : []), `${o.between[0]} – ${o.between[1]}`, o.floorName]),
        area: '1',
      })),
      total: null,
      note: null,
    },
    notes: worked.length === 0 ? [w.say('sheet.works.openings.none')] : [],
  })

  // The notes: the plan's own, then how the work is read.
  const own = (plan.annotations ?? []).filter((a) => a.kind === 'note' && a.text !== undefined && a.text.trim() !== '').map((a) => a.text!.trim())
  const notes = page(w.say('sheet.works.notes'), {
    paragraphs: [...(own.length === 0 ? [] : [w.say('sheet.works.notes.plan'), ...own]), w.say('sheet.works.note.read'), w.say('sheet.works.note.measured'), w.say('sheet.works.note.drawn')],
  })
  return [first, ...floorPages, ...elevations, ...takeoff, rooms, doors, notes]
}

/** Whether a plan holds work a works sheet can print. */
export const holdsWork = (plan: FloorPlan): boolean => planHasPhases(plan)
