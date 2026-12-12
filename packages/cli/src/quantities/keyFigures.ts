/**
 * SHT-90 (C4): a plan's key figures, the ones a cover, a note or a report gives of the building,
 * worked out in one place so Grid's own cover (`sheet/set/cover.ts`), `grid figures`, `grid_figures`
 * and the check of a composed set's words (`ci/checks/pagesKeyFigures.ts`) say the same. Each is
 * given in the plan's display units, with its value, its unit and its text as printed, and the
 * words it answers to (`figure.words.<word>` in the message files, and the plan's own names):
 *
 * - **the footprint**: the building's outside length and width along its main directions (the
 *   plan's axes, `planAxes`), over the floors it stands on (`siteMeasures`'s footprint), the
 *   longer first; and its plot's length, width and area, when it has a site.
 * - **the areas**: the net and the gross internal area by floor and in all, as `planAreas` measures
 *   them; each outdoor space's size and area (a room that is outdoor space, a deck).
 * - **the storeys**: of the building with the most, in all (as the cover has always printed),
 *   above the ground and below it (`planStoreys`).
 * - **the heights**: each sloped roof's ridge and eaves, as the sections and elevations mark them
 *   (the underside there), above the lowest floor and above the ground; the top of the roof above
 *   the ground, its covering on it; each parapet's top above the ground.
 * - **each roof's pitch**, in degrees.
 * - **the glass area** of each outside wall that is glass, or whose windows cover more than
 *   `keyFigureGlassShare` of its face.
 * - **the counts**: the rooms by use, the bedrooms, the doors, the windows, and the flats by type.
 *
 * Pure: a plan in, the figures out.
 */
import {
  buildFloorPlan,
  buildingHeight,
  floorElevations,
  floorRoofShape,
  groundLevel,
  limit,
  planAxes,
  planFlats,
  planFloors,
  planForFloor,
  planStoreys,
  plotBoundary,
  siteMeasures,
  SLAB_THICKNESS,
  wallGlazed,
  wallLength,
  withPatterns,
  type FloorPlan,
  type Vec2,
} from '@ongrid/floorplan/geometry'
import { hasMessages, labelOfUse, say, type Language, type MessageKey } from '@ongrid/floorplan/messages'
import { ROOM_USES, type RoomUse } from '@ongrid/floorplan/types/floorplan'
import { areaIn, shownAreaUnit, showLength, statedDisplay, type Display } from '@ongrid/floorplan/types/units'
import { planAreas, type PlanAreas } from './areas'
import { openingSchedule } from './schedule'
import { surveyPlan } from './survey'

/** What a key figure measures, as a written figure is read. */
export type KeyFigureKind = 'length' | 'area' | 'angle' | 'count'

/** The words a figure answers to, each a key `figure.words.<word>` of the message files. */
export const FIGURE_WORDS = [
  'footprint', 'plot', 'net', 'gross', 'outdoor', 'deck', 'terrace', 'balcony', 'porch', 'garden', 'courtyard', 'carport',
  'storeys', 'aboveGround', 'belowGround', 'aboveFloor', 'ridge', 'eaves', 'topOfRoof', 'parapet', 'pitch', 'glass',
  'bedrooms', 'doors', 'windows', 'rooms', 'flats', 'width', 'height', 'sill',
] as const
export type FigureWord = (typeof FIGURE_WORDS)[number]

/** The words that only say where a height is measured from: a figure is never found by them alone. */
export const QUALIFIER_WORDS: ReadonlySet<FigureWord> = new Set(['aboveGround', 'belowGround', 'aboveFloor'])

export interface KeyFigure {
  /** Its id in the answer: `footprint.length`, `net`, `net:ground`, `ridge.ground:first`, `count.bedrooms`. */
  readonly key: string
  readonly kind: KeyFigureKind
  /** What it is, in the language asked. */
  readonly name: string
  /** The words it answers to, by their key. */
  readonly words: readonly FigureWord[]
  /** The plan's own names it answers to: a floor's, an outdoor space's, a use's, a flat type's. */
  readonly names: readonly string[]
  /** The figure in the plan's display unit, and that unit: `m`, `mm`, `ft`, `m²`, `sq ft`, `°`, or none for a count. */
  readonly value: number
  readonly unit: string
  /** As printed: `7.39 m`, `123.4 m²`, `50°`, `3`. */
  readonly text: string
  /** The figure in metres, square metres, degrees or as a count. */
  readonly metric: number
  /** The two sides of one size share a group (`footprint`, `plot`, `outdoor:<id>`); the longer side is first. */
  readonly group?: string
}

export interface KeyFigures {
  readonly language: Language
  readonly display: Display
  readonly figures: readonly KeyFigure[]
}

export interface KeyFiguresOptions {
  readonly language?: Language
  /** The plan's areas, when the caller has measured them already. */
  readonly areas?: PlanAreas
}

const FOOT = 0.3048

/** The words a figure word stands for in a language, and in English: `ridge`, `ridge height`. */
export function figureWords(word: FigureWord, language: Language = 'en'): string[] {
  const of = (lang: Language): string[] => say(lang, `figure.words.${word}` as MessageKey).split('|').map((one) => one.trim()).filter((one) => one !== '')
  const own = language !== 'en' && hasMessages(language) ? of(language) : []
  return [...new Set([...own, ...of('en')])]
}

/** A length in the display's unit, as a number: metres, centimetres, millimetres, feet, shaku or ken. */
function lengthValue(metres: number, display: Display): { value: number; unit: string } {
  if (display.length === 'ft-in') return { value: Math.round((metres / FOOT) * 1000) / 1000, unit: 'ft' }
  const shown = showLength(metres, display, { unit: false })
  return { value: Number(shown.replace(',', '.')), unit: display.length }
}

/** A length as the cover prints it: along the floor, or a height (in inches, in feet and inches). */
function lengthFigure(metres: number, display: Display, height = false): Pick<KeyFigure, 'value' | 'unit' | 'text' | 'metric'> {
  return { ...lengthValue(metres, display), text: showLength(metres, display, height ? { kind: 'height' } : {}), metric: metres }
}

/** An area as the cover prints it: to a tenth of a square metre, a whole square foot. */
export function areaText(squareMetres: number, display: Display): { figure: string; unit: string } {
  const unit = shownAreaUnit(display)
  const decimals = unit === 'ft2' ? 0 : unit === 'tsubo' ? 2 : 1
  const figure = areaIn(squareMetres, display).toFixed(decimals)
  return { figure: display.decimal === 'comma' ? figure.replace('.', ',') : figure, unit: unit === 'm2' ? 'm²' : unit === 'ft2' ? 'sq ft' : unit }
}

function areaFigure(squareMetres: number, display: Display): Pick<KeyFigure, 'value' | 'unit' | 'text' | 'metric'> {
  const { figure, unit } = areaText(squareMetres, display)
  return { value: Number(figure.replace(',', '.')), unit, text: `${figure} ${unit}`, metric: squareMetres }
}

function angleFigure(degrees: number, display: Display): Pick<KeyFigure, 'value' | 'unit' | 'text' | 'metric'> {
  const value = Math.round(degrees * 10) / 10
  const shown = String(value)
  return { value, unit: '°', text: `${display.decimal === 'comma' ? shown.replace('.', ',') : shown}°`, metric: degrees }
}

const countFigure = (count: number): Pick<KeyFigure, 'value' | 'unit' | 'text' | 'metric'> => ({ value: count, unit: '', text: String(count), metric: count })

/** How far a set of points reaches along a direction: its least and its most. */
function along(points: readonly Vec2[], d: Vec2): number {
  let least = Infinity
  let most = -Infinity
  for (const p of points) {
    const t = p.x * d.x + p.y * d.y
    least = Math.min(least, t)
    most = Math.max(most, t)
  }
  return points.length === 0 ? 0 : most - least
}

/** The longer and the shorter of two sides. */
const sides = (a: number, b: number): [number, number] => (a >= b ? [a, b] : [b, a])

/** The building's outside length and width along its main directions, over the floors it stands on. */
function footprintSides(plan: FloorPlan): [number, number] | null {
  const footprint = siteMeasures(plan).footprint
  if (footprint === null || footprint.floors.length === 0) return null
  const points = footprint.pieces.flatMap((polygon) => polygon.flatMap((ring) => ring.map(([x, y]) => ({ x, y }))))
  if (points.length === 0) return null
  const drawing = buildFloorPlan(planForFloor(withPatterns(plan), footprint.floors[0]!))
  const axes = planAxes(drawing.walls)
  return sides(along(points, axes.u), along(points, axes.v))
}

/** The plot's length and width along its longest edge and square to it, and its area. */
function plotSides(plan: FloorPlan): { sides: [number, number]; area: number } | null {
  const boundary = plotBoundary(plan)
  if (boundary === null || boundary.problem !== null || boundary.points.length < 3) return null
  const points = boundary.points
  let longest: Vec2 = { x: 1, y: 0 }
  let best = -1
  for (let i = 0; i < points.length; i++) {
    const a = points[i]!
    const b = points[(i + 1) % points.length]!
    const length = Math.hypot(b.x - a.x, b.y - a.y)
    if (length > best) {
      best = length
      longest = { x: (b.x - a.x) / length, y: (b.y - a.y) / length }
    }
  }
  return { sides: sides(along(points, longest), along(points, { x: -longest.y, y: longest.x })), area: boundary.area }
}

/** The key figures of a plan, in its display units and the language asked. */
export function keyFigures(plan: FloorPlan, options: KeyFiguresOptions = {}): KeyFigures {
  const language = options.language ?? plan.display?.language ?? 'en'
  const display = statedDisplay({ ...(plan.display ?? {}), language })
  const s = (key: string, values: Parameters<typeof say>[2] = {}): string => say(language, key as MessageKey, values)
  const out: KeyFigure[] = []
  const add = (figure: KeyFigure): void => void out.push(figure)
  const floors = planFloors(plan)
  const floorName = new Map(floors.map((floor) => [floor.id, floor.name] as const))
  const nameOf = (id: string): string => floorName.get(id) ?? id

  // The footprint, and the plot.
  const footprint = plan.rooms.length === 0 ? null : footprintSides(plan)
  if (footprint !== null) {
    add({ key: 'footprint.length', kind: 'length', name: s('figure.name.footprintLength'), words: ['footprint'], names: [], ...lengthFigure(footprint[0], display), group: 'footprint' })
    add({ key: 'footprint.width', kind: 'length', name: s('figure.name.footprintWidth'), words: ['footprint'], names: [], ...lengthFigure(footprint[1], display), group: 'footprint' })
  }
  const plot = plotSides(plan)
  if (plot !== null) {
    add({ key: 'plot.length', kind: 'length', name: s('figure.name.plotLength'), words: ['plot'], names: [], ...lengthFigure(plot.sides[0], display), group: 'plot' })
    add({ key: 'plot.width', kind: 'length', name: s('figure.name.plotWidth'), words: ['plot'], names: [], ...lengthFigure(plot.sides[1], display), group: 'plot' })
    add({ key: 'plot.area', kind: 'area', name: s('figure.name.plotArea'), words: ['plot'], names: [], ...areaFigure(plot.area, display) })
  }

  // The areas, in all and by floor, and the outdoor spaces.
  const areas = plan.rooms.length === 0 ? null : (options.areas ?? planAreas(surveyPlan(plan)))
  if (areas !== null) {
    if (areas.grossInternal !== null) add({ key: 'gross', kind: 'area', name: s('figure.name.gross'), words: ['gross'], names: [], ...areaFigure(areas.grossInternal, display) })
    add({ key: 'net', kind: 'area', name: s('figure.name.net'), words: ['net'], names: [], ...areaFigure(areas.net, display) })
    for (const floor of areas.floors) {
      const named = nameOf(floor.floor)
      if (floor.grossInternal !== null) add({ key: `gross:${floor.floor}`, kind: 'area', name: s('figure.name.grossFloor', { floor: named }), words: ['gross'], names: [named], ...areaFigure(floor.grossInternal, display) })
      add({ key: `net:${floor.floor}`, kind: 'area', name: s('figure.name.netFloor', { floor: named }), words: ['net'], names: [named], ...areaFigure(floor.net, display) })
    }
    for (const room of areas.floors.flatMap((floor) => floor.rooms)) {
      if (room.outdoor === undefined || room.net === null) continue
      const kind = OUTDOOR_WORD[room.outdoor.kind]
      const words: FigureWord[] = kind === 'outdoor' ? ['outdoor'] : [kind, 'outdoor']
      outdoorFigures(add, s, display, `outdoor:${room.id}`, room.name, words, room.size, room.net)
    }
  }
  for (const item of plan.items ?? []) {
    if (item.kind !== 'deck') continue
    const label = item.label ?? s('figure.name.deck')
    outdoorFigures(add, s, display, `deck:${item.id}`, label, ['deck', 'outdoor'], [item.size[0], item.size[1]], item.size[0] * item.size[1])
  }

  // The storeys: of the building with the most, in all as the cover prints them, above and below the ground.
  const storeys = planStoreys(plan)
  if (plan.rooms.length > 0) {
    const piles = new Map<string | null, number>()
    for (const storey of storeys.storeys) piles.set(storey.building, (piles.get(storey.building) ?? 0) + 1)
    add({ key: 'storeys', kind: 'count', name: s('figure.name.storeys'), words: ['storeys'], names: [], ...countFigure(Math.max(0, ...piles.values())) })
    add({ key: 'storeys.above', kind: 'count', name: s('figure.name.storeysAbove'), words: ['storeys', 'aboveGround'], names: [], ...countFigure(storeys.above) })
    if (storeys.below > 0) add({ key: 'storeys.below', kind: 'count', name: s('figure.name.storeysBelow'), words: ['storeys', 'belowGround'], names: [], ...countFigure(storeys.below) })
  }

  // The heights: the top of the roof, then each roof's ridge and eaves and each parapet, and the pitches.
  const elevations = floorElevations(plan)
  const ground = groundLevel(plan, elevations)
  const standing = storeys.storeys.filter((storey) => !storey.below).flatMap((storey) => storey.floors)
  const lowest = Math.min(...standing.map((id) => elevations.floors.get(id)?.floorLevel ?? Infinity))
  const height = buildingHeight(plan, storeys)
  const roofs = standing.flatMap((id) => {
    const shape = floorRoofShape(plan, id)
    const at = elevations.floors.get(id)
    return shape === null || at === undefined ? [] : [{ id, shape, level: at.floorLevel }]
  })
  if (height !== null) {
    // A sloped roof whose ridge the plan gives by its pitch stands as high as its shape, its covering on it.
    const sloped = roofs.filter((roof) => roof.shape.pitch > 0).map((roof) => roof.level + roof.shape.top + SLAB_THICKNESS - height.ground)
    const top = Math.max(height.height, ...sloped)
    if (top > 0) add({ key: 'top.ground', kind: 'length', name: s('figure.name.top'), words: ['topOfRoof', 'aboveGround'], names: [], ...lengthFigure(top, display, true) })
  }
  const several = roofs.length > 1
  for (const roof of roofs) {
    if (roof.shape.pitch <= 0) continue
    const named = nameOf(roof.id)
    const names = several ? [named] : []
    const groundUnder = ground.groundOf(roof.id)
    const ridge = roof.level + roof.shape.top
    const eaves = roof.level + roof.shape.roof.eaves
    const over = { floor: named }
    if (Number.isFinite(lowest)) {
      add({ key: `ridge.floor:${roof.id}`, kind: 'length', name: s('figure.name.ridgeFloor', over), words: ['ridge', 'aboveFloor'], names, ...lengthFigure(ridge - lowest, display, true) })
      add({ key: `eaves.floor:${roof.id}`, kind: 'length', name: s('figure.name.eavesFloor', over), words: ['eaves', 'aboveFloor'], names, ...lengthFigure(eaves - lowest, display, true) })
    }
    add({ key: `ridge.ground:${roof.id}`, kind: 'length', name: s('figure.name.ridgeGround', over), words: ['ridge', 'aboveGround'], names, ...lengthFigure(ridge - groundUnder, display, true) })
    add({ key: `eaves.ground:${roof.id}`, kind: 'length', name: s('figure.name.eavesGround', over), words: ['eaves', 'aboveGround'], names, ...lengthFigure(eaves - groundUnder, display, true) })
    add({ key: `pitch:${roof.id}`, kind: 'angle', name: s('figure.name.pitch', over), words: ['pitch'], names, ...angleFigure(roof.shape.pitch, display) })
  }
  for (const floor of floors) {
    const at = elevations.floors.get(floor.id)
    if (floor.parapet === undefined || floor.parapet <= 0 || at === undefined || !standing.includes(floor.id)) continue
    const named = nameOf(floor.id)
    const top = at.floorLevel + at.clearHeight + SLAB_THICKNESS + floor.parapet - ground.groundOf(floor.id)
    add({ key: `parapet.ground:${floor.id}`, kind: 'length', name: s('figure.name.parapetGround', { floor: named }), words: ['parapet', 'aboveGround'], names: [named], ...lengthFigure(top, display, true) })
  }

  // The glass of each outside wall that is mostly glass.
  if (plan.rooms.length > 0) glassFigures(plan, add, s, display, nameOf)

  // The counts.
  if (plan.rooms.length > 0) countFigures(plan, add, s, language, areas)
  return { language, display, figures: out }
}

type Add = (figure: KeyFigure) => void
type Say = (key: string, values?: Parameters<typeof say>[2]) => string

/** The name of the two sides of a size together, by the longer side's figure: `Footprint, its length by its width`. */
export function sizeName(long: KeyFigure, language: Language = 'en'): string {
  if (long.group === 'footprint') return say(language, 'figure.name.footprintSize')
  if (long.group === 'plot') return say(language, 'figure.name.plotSize')
  return say(language, 'figure.name.outdoorSize', { name: long.names[0] ?? '' })
}

/** The word an outdoor space's kind answers to. */
const OUTDOOR_WORD: Readonly<Record<string, FigureWord>> = { garden: 'garden', courtyard: 'courtyard', terrace: 'terrace', balcony: 'balcony', porch: 'porch', carport: 'carport', 'light-well': 'outdoor', other: 'outdoor' }

function outdoorFigures(add: Add, s: Say, display: Display, group: string, named: string, words: FigureWord[], size: readonly [number, number] | null, area: number): void {
  if (size !== null) {
    const [long, short] = sides(size[0], size[1])
    add({ key: `${group}.length`, kind: 'length', name: s('figure.name.outdoorLength', { name: named }), words, names: [named], ...lengthFigure(long, display), group })
    add({ key: `${group}.width`, kind: 'length', name: s('figure.name.outdoorWidth', { name: named }), words, names: [named], ...lengthFigure(short, display), group })
  }
  add({ key: `${group}.area`, kind: 'area', name: s('figure.name.outdoorArea', { name: named }), words, names: [named], ...areaFigure(area, display) })
}

function glassFigures(plan: FloorPlan, add: Add, s: Say, display: Display, nameOf: (id: string) => string): void {
  const rows = new Map(openingSchedule(surveyPlan(plan)).rows.map((row) => [row.id, row] as const))
  const patterned = withPatterns(plan)
  for (const floor of planFloors(plan)) {
    const drawing = buildFloorPlan(planForFloor(patterned, floor.id))
    const outside = new Set(drawing.walls.filter((wall) => !wall.virtual && wall.exposure === 'exterior').map((wall) => wall.id))
    for (const wall of plan.walls) {
      if (!outside.has(wall.id) || (wall.floor ?? floors0(plan)) !== floor.id) continue
      const face = wallLength(wall) * wall.height
      if (!(face > 0)) continue
      const openings = plan.openings.filter((o) => o.wall === wall.id).map((o) => rows.get(o.id)).filter((row) => row !== undefined)
      const doors = openings.filter((row) => row.type !== 'window').reduce((sum, row) => sum + row.width * row.height, 0)
      const windows = openings.filter((row) => row.type === 'window').reduce((sum, row) => sum + row.width * row.height, 0)
      const glass = wallGlazed(plan, wall) ? face - doors : windows
      if (!wallGlazed(plan, wall) && !(windows > limit('keyFigureGlassShare') * face)) continue
      add({ key: `glass:${wall.id}`, kind: 'area', name: s('figure.name.glass', { wall: wall.id, floor: nameOf(floor.id) }), words: ['glass'], names: [], ...areaFigure(glass, display) })
    }
  }
}

/** The floor a wall that names none stands on: the plan's first. */
const floors0 = (plan: FloorPlan): string => planFloors(plan)[0]?.id ?? 'ground'

function countFigures(plan: FloorPlan, add: Add, s: Say, language: Language, areas: PlanAreas | null): void {
  const rooms = (areas?.floors ?? []).flatMap((floor) => floor.rooms).filter((room) => room.outdoor === undefined)
  const bedrooms = rooms.filter((room) => room.use === 'bedroom').length
  add({ key: 'count.bedrooms', kind: 'count', name: s('figure.name.bedrooms'), words: ['bedrooms'], names: [], ...countFigure(bedrooms) })
  add({ key: 'count.doors', kind: 'count', name: s('figure.name.doors'), words: ['doors'], names: [], ...countFigure(plan.openings.filter((o) => o.type === 'door').length) })
  add({ key: 'count.windows', kind: 'count', name: s('figure.name.windows'), words: ['windows'], names: [], ...countFigure(plan.openings.filter((o) => o.type === 'window').length) })
  add({ key: 'count.rooms', kind: 'count', name: s('figure.name.rooms'), words: ['rooms'], names: [], ...countFigure(rooms.length) })
  const uses = new Map<string, number>()
  for (const room of rooms) if (room.use !== null) uses.set(room.use, (uses.get(room.use) ?? 0) + 1)
  for (const [use, count] of [...uses].sort((a, b) => a[0].localeCompare(b[0]))) {
    if (use === 'bedroom') continue
    const label = (ROOM_USES as readonly string[]).includes(use) ? labelOfUse(language, use as RoomUse) : use
    add({ key: `count.use:${use}`, kind: 'count', name: s('figure.name.roomsOfUse', { use: label }), words: [], names: [label], ...countFigure(count) })
  }
  const flats = planFlats(plan)
  if (flats.length === 0) return
  add({ key: 'count.flats', kind: 'count', name: s('figure.name.flats'), words: ['flats'], names: [], ...countFigure(flats.length) })
  const types = new Map<string, number>()
  for (const flat of flats) {
    const type = flat.typeName ?? flat.type
    if (type !== null) types.set(type, (types.get(type) ?? 0) + 1)
  }
  for (const [type, count] of types) add({ key: `count.flats:${type}`, kind: 'count', name: s('figure.name.flatsOfType', { type }), words: ['flats'], names: [type], ...countFigure(count) })
}
