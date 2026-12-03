/**
 * SHT-45: the stacking diagram as a picture, drawn from what the core works out (`stackDiagram`)
 * and nothing worked out here.
 *
 * Each building's stack stands in its own column, side by side, each floor a band at its own
 * level and as tall as its floor-to-floor, to one scale up the page (`pxPerMetre`); its width is
 * the column's, cut into its parts left to right in their shares of its area, each part in its
 * colour: the kind of building, the zone or the room use. A floor's name and level stand to the
 * left of its band, its area and its keys or units on it, on a halo of paper. The lift banks
 * stand to the right of the bands, each a bar from the lowest floor it serves to the highest,
 * ticked at each floor, with how many lifts it holds. The ground is a heavier line where a floor
 * stands below it. Under the drawing: the title, the totals and the key.
 *
 * Pure: no DOM, no React.
 */
import { levelText, stackDiagram, type StackBand, type StackColour, type StackDiagram } from '@ongrid/floorplan/geometry'
import type { Language, MessageKey } from '@ongrid/floorplan/messages'
import { BUILDING_TYPES, ROOM_USES, type BuildingType, type FloorPlan, type RoomUse } from '@ongrid/floorplan/types/floorplan'
import { METRES, showArea, type Display } from '@ongrid/floorplan/types/units'
import { estimateTextWidth } from '../canvas2d/labelPlacement'
import type { Look } from './look'
import { TEXT_PX, lengthText } from './look'
import type { Picture, PictureOptions } from './planSvg'
import { DEFAULT_WIDTH, displayOfPicture, lookOf } from './planSvg'
import type { Attrs, SvgNode } from './svgNode'
import { el } from './svgNode'
import { drawingText, roomUseWord, wordsOf, type DrawingWords } from './words'
import { writingBand, type KeyEntry } from './writing'

export interface StackPictureOptions {
  /** What the bands are coloured by: `kind` by default. */
  readonly colour?: StackColour
  /** Width in pixels. 1200 by default. */
  readonly width?: number
  /** Height of the drawing in pixels, the key under it aside. By default it follows the building's height. */
  readonly height?: number
  /** A named look, as for a plan: `working` by default. */
  readonly look?: PictureOptions['look']
  /** MSG-11: the language of its words; the plan's own display language when left out. */
  readonly language?: Language
  /** The units its levels and areas are written in; the plan's own display when left out. */
  readonly display?: Display
}

/** A stacking diagram laid out as a picture, with the diagram it draws, its scale and each part's colour. */
export interface StackPicture extends Picture {
  readonly stack: StackDiagram
  /** Pixels a metre up the page. */
  readonly pxPerMetre: number
  /** Each key's colour and words, as the key lists them. */
  readonly colours: readonly { readonly key: string; readonly colour: string; readonly words: string }[]
}

/** The fills of the kinds of building: pale enough for the words on them, apart enough to tell. */
export const KIND_FILLS: Readonly<Record<BuildingType, string>> = {
  home: '#f6d9a8',
  office: '#b9cbe8',
  shop: '#f3b6b0',
  food: '#f7c99b',
  hotel: '#cdb8e3',
  school: '#bfe0b5',
  health: '#a9dcd9',
  sport: '#c9e3a3',
  assembly: '#e6bfd8',
  industry: '#cfc6b8',
  warehouse: '#d8d2c4',
  parking: '#cfd3d8',
  flats: '#f2e29c',
  transport: '#b7d3df',
  culture: '#e9c7b0',
  lab: '#b4e0e8',
  custody: '#d6c9c4',
  vessel: '#c8c8e6',
  other: '#e4e4e0',
}

/** The fills of the zones, in the order the key lists them; past the last but one, the last stands for every other zone. */
export const ZONE_FILLS: readonly string[] = ['#b9cbe8', '#f6d9a8', '#bfe0b5', '#f3b6b0', '#cdb8e3', '#a9dcd9', '#f2e29c', '#e6bfd8', '#d8d2c4', '#cfd3d8']

const MARGIN_PX = 16
/** Room over the bands for a building's name, and under them. */
const HEADING_PX = 30
const FOOT_PX = 16
/** The drawing's height when it follows the building, and the most and least pixels a metre. */
const TARGET_PX = 720
const MOST_PX_PER_METRE = 40
const LEAST_PX_PER_METRE = 6
/** A lift bank's bar, the gap between bars and between the bands and the first. */
const BAR_PX = 14
const BAR_GAP_PX = 8
/** The least band width, and the gap between a floor's label and its band. */
const LEAST_BAND_PX = 60
const LABEL_GAP_PX = 8
/** The least band height a floor's words are written on. */
const LABEL_HEIGHT_PX = 11

const n = (value: number): string => lengthText(value)

/** A key's words: a kind of building, a zone, a use, or what is not said. */
function keyWords(colour: StackColour, key: string, words: DrawingWords): string {
  if (key === '') return drawingText(words, `drawing.stack.notSaid.${colour}`)
  if (colour === 'kind') return (BUILDING_TYPES as readonly string[]).includes(key) ? drawingText(words, `drawing.stack.kind.${key}` as MessageKey) : key
  if (colour === 'use') return (ROOM_USES as readonly string[]).includes(key) ? roomUseWord(words, key as RoomUse) : key
  return drawingText(words, 'drawing.stack.zone', { zone: key })
}

/** Each key's fill, and the key's entries: past the zone fills, the last stands for the other zones. */
function coloursOf(stack: StackDiagram, look: Look, words: DrawingWords): { fill: (key: string) => string; listed: { key: string; colour: string; words: string }[]; entries: KeyEntry[] } {
  const none = look.colors.room
  const said = stack.keys.filter((k) => k !== '')
  const zoneFill = new Map<string, string>()
  if (stack.colour === 'zone') said.forEach((key, i) => zoneFill.set(key, ZONE_FILLS[Math.min(i, ZONE_FILLS.length - 1)]!))
  const fill = (key: string): string => {
    if (key === '') return none
    if (stack.colour === 'kind') return KIND_FILLS[key as BuildingType] ?? none
    if (stack.colour === 'use') return look.tints.uses[key as RoomUse] ?? none
    return zoneFill.get(key) ?? none
  }
  const own = stack.colour === 'zone' && said.length > ZONE_FILLS.length ? ZONE_FILLS.length - 1 : said.length
  const listed = said.slice(0, own).map((key) => ({ key, colour: fill(key), words: keyWords(stack.colour, key, words) }))
  if (own < said.length) listed.push({ key: '…', colour: ZONE_FILLS.at(-1)!, words: drawingText(words, 'drawing.stack.zones.others', { count: said.length - own }) })
  if (stack.keys.includes('')) listed.push({ key: '', colour: none, words: keyWords(stack.colour, '', words) })
  const entries: KeyEntry[] = listed.map((entry) => ({ swatch: 'fill', color: entry.colour, words: entry.words }))
  if (stack.banks.length > 0) entries.push({ swatch: 'fill', color: look.tints.uses.lift, words: drawingText(words, 'drawing.stack.key.lifts') })
  return { fill, listed, entries }
}

/** A band's keys or units, in words; null with none. */
function countWords(band: StackBand, words: DrawingWords): string | null {
  if (band.count === null) return null
  return drawingText(words, `drawing.stack.${band.count.what}.${band.count.n === 1 ? 'one' : 'many'}`, { count: band.count.n })
}

/** Text at a point in pixels, on a halo of paper so it reads on any fill. */
function haloText(look: Look, x: number, y: number, words: string, attrs: Attrs, part: string): SvgNode {
  const style = { 'font-family': look.colors.font, fill: look.colors.label, ...attrs }
  return el('g', { 'data-part': part }, [
    el('text', { x: n(x), y: n(y), ...style, fill: 'none', stroke: look.colors.paper, 'stroke-width': 3, 'stroke-linejoin': 'round' }, [words], 'halo'),
    el('text', { x: n(x), y: n(y), ...style }, [words], 'text'),
  ])
}

/** The title under the drawing, by what it is coloured by. */
const titleOf = (colour: StackColour, words: DrawingWords): string => drawingText(words, `drawing.stack.title.${colour}`)

/** The totals line: the area in all, the floors, and the keys and units. */
function totalsOf(stack: StackDiagram, words: DrawingWords, units: Display): string {
  const floors = stack.columns.reduce((count, c) => count + c.bands.length, 0)
  const parts = [
    ...(stack.totals.area === null ? [] : [drawingText(words, 'drawing.stack.total.area', { area: showArea(stack.totals.area, units, 0) })]),
    drawingText(words, floors === 1 ? 'drawing.stack.floors.one' : 'drawing.stack.floors.many', { count: floors }),
    ...(stack.totals.keys > 0 ? [drawingText(words, stack.totals.keys === 1 ? 'drawing.stack.keys.one' : 'drawing.stack.keys.many', { count: stack.totals.keys })] : []),
    ...(stack.totals.units > 0 ? [drawingText(words, stack.totals.units === 1 ? 'drawing.stack.units.one' : 'drawing.stack.units.many', { count: stack.totals.units })] : []),
  ]
  return parts.join(drawingText(words, 'join.comma'))
}

/** Lays out the stacking diagram of a plan as a picture. A plan with nothing drawn is a frame with a line saying so: the caller refuses it first. */
export function stackPicture(plan: FloorPlan, options: StackPictureOptions = {}): StackPicture {
  const stack = stackDiagram(plan, options.colour ?? 'kind')
  const look = lookOf(options.look)
  const width = Math.max(1, Math.round(options.width ?? DEFAULT_WIDTH))
  const shown = displayOfPicture(plan, { ...(options.language === undefined ? {} : { language: options.language }), ...(options.display === undefined ? {} : { labels: { display: options.display } }) })
  const words = wordsOf(shown)
  const units = { ...(shown ?? METRES), decimal: words.decimal }
  const { fill, listed, entries } = coloursOf(stack, look, words)
  const span = Math.max(stack.top - stack.bottom, 1)
  const named = stack.columns.length > 1 || stack.columns.some((c) => c.building !== null)
  const top = named ? HEADING_PX : FOOT_PX
  const pxPerMetre = options.height === undefined
    ? Math.min(Math.max(TARGET_PX / span, LEAST_PX_PER_METRE), MOST_PX_PER_METRE)
    : Math.max((options.height - top - FOOT_PX) / span, Number.MIN_VALUE)
  const height = Math.max(1, Math.round(options.height ?? top + span * pxPerMetre + FOOT_PX))
  const yOf = (level: number): number => top + (stack.top - level) * pxPerMetre
  const nodes: SvgNode[] = [el('rect', { 'data-part': 'stack-paper', x: 0, y: 0, width, height, fill: look.colors.paper }, [], 'paper')]

  if (stack.columns.length === 0) {
    nodes.push(haloText(look, MARGIN_PX, height / 2, drawingText(words, 'drawing.stack.empty'), { 'font-size': TEXT_PX.note }, 'stack-empty'))
  }
  const columnWidth = (width - 2 * MARGIN_PX) / Math.max(stack.columns.length, 1)
  const below = stack.bottom < 0 && stack.top > 0
  stack.columns.forEach((column, c) => {
    const left = MARGIN_PX + c * columnWidth
    const banks = stack.banks.filter((bank) => bank.building === column.building)
    const labelOf = (band: StackBand): string => `${band.name} ${levelText(band.bottom, units)}`
    const labelWidth = Math.min(Math.max(...column.bands.map((b) => estimateTextWidth(labelOf(b), TEXT_PX.roomArea))) + LABEL_GAP_PX, columnWidth * 0.4)
    const liftWidth = banks.length === 0 ? 0 : BAR_GAP_PX + banks.length * (BAR_PX + BAR_GAP_PX)
    const bandLeft = left + labelWidth
    const bandWidth = Math.max(columnWidth - labelWidth - liftWidth - BAR_GAP_PX, LEAST_BAND_PX)
    const parts: SvgNode[] = []
    for (const band of column.bands) {
      const x0 = bandLeft + (band.slot * bandWidth) / band.slots
      const across = bandWidth / band.slots
      const y0 = yOf(band.top)
      const tall = Math.max(yOf(band.bottom) - y0, 0)
      const total = band.parts.reduce((sum, p) => sum + p.area, 0)
      const shares = band.parts.length === 0 ? [] : band.parts.map((p) => (total > 0 ? p.area / total : 1 / band.parts.length))
      let x = x0
      const pieces: SvgNode[] = band.parts.length === 0
        ? [el('rect', { 'data-part': 'stack-part', 'data-key': '', x: n(x0), y: n(y0), width: n(across), height: n(tall), fill: fill('') }, [], 'none')]
        : band.parts.map((part, i) => {
          const w = across * shares[i]!
          const rect = el('rect', { 'data-part': 'stack-part', 'data-key': part.key, x: n(x), y: n(y0), width: n(w), height: n(tall), fill: fill(part.key) }, [], `part:${i}`)
          x += w
          return rect
        })
      pieces.push(el('rect', { 'data-part': 'stack-band-edge', x: n(x0), y: n(y0), width: n(across), height: n(tall), fill: 'none', stroke: look.ink, 'stroke-width': 1 }, [], 'edge'))
      const middle = y0 + tall / 2 + TEXT_PX.roomArea / 2 - 1
      if (tall >= LABEL_HEIGHT_PX) {
        if (band.slot === 0) pieces.push(haloText(look, bandLeft - LABEL_GAP_PX, middle, labelOf(band), { 'font-size': TEXT_PX.roomArea, 'text-anchor': 'end' }, 'stack-floor'))
        const figures = [band.area === null ? null : showArea(band.area, units, 0), countWords(band, words)].filter((w): w is string => w !== null).join(drawingText(words, 'join.comma'))
        if (figures !== '' && estimateTextWidth(figures, TEXT_PX.roomArea) + 8 <= across) pieces.push(haloText(look, x0 + across / 2, middle, figures, { 'font-size': TEXT_PX.roomArea, 'text-anchor': 'middle' }, 'stack-figures'))
      }
      parts.push(el('g', { 'data-part': 'stack-band', 'data-floor': band.floor, 'data-bottom': n(band.bottom), 'data-top': n(band.top) }, pieces, `band:${band.floor}`))
    }
    const colNodes: SvgNode[] = [...parts]
    // The ground, heavier, where a floor stands below it.
    if (below) colNodes.push(el('path', { 'data-part': 'stack-ground', d: `M${n(bandLeft - LABEL_GAP_PX / 2)},${n(yOf(0))}L${n(bandLeft + bandWidth + LABEL_GAP_PX / 2)},${n(yOf(0))}`, stroke: look.ink, 'stroke-width': 3, fill: 'none' }, [], 'ground'))
    // The lift banks, right of the bands, each ticked at the floors it serves.
    banks.forEach((bank, i) => {
      const bx = bandLeft + bandWidth + BAR_GAP_PX + i * (BAR_PX + BAR_GAP_PX)
      const by = yOf(bank.top)
      const tall = yOf(bank.bottom) - by
      const served = column.bands.filter((b) => bank.floors.includes(b.floor))
      const ticks = served.map((b) => `M${n(bx)},${n(yOf(b.bottom))}L${n(bx + BAR_PX)},${n(yOf(b.bottom))}`).join('')
      const label = drawingText(words, bank.lifts === 1 ? 'drawing.stack.lifts.one' : 'drawing.stack.lifts.many', { count: bank.lifts })
      const fits = estimateTextWidth(label, TEXT_PX.roomDimension) + 6 <= tall
      const cx = bx + BAR_PX / 2
      colNodes.push(el('g', { 'data-part': 'stack-lifts', 'data-floors': bank.floors.join(' '), 'data-lifts': String(bank.lifts) }, [
        el('rect', { x: n(bx), y: n(by), width: BAR_PX, height: n(tall), fill: look.tints.uses.lift, stroke: look.ink, 'stroke-width': 1 }, [], 'bar'),
        el('path', { d: ticks, stroke: look.ink, 'stroke-width': 1, fill: 'none' }, [], 'ticks'),
        fits
          ? el('text', { transform: `translate(${n(cx + TEXT_PX.roomDimension / 2 - 1)} ${n(by + tall / 2)}) rotate(-90)`, 'text-anchor': 'middle', 'font-family': look.colors.font, 'font-size': TEXT_PX.roomDimension, fill: look.colors.label }, [label], 'label')
          : el('text', { x: n(cx), y: n(by - 3), 'text-anchor': 'middle', 'font-family': look.colors.font, 'font-size': TEXT_PX.roomDimension, fill: look.colors.label }, [label], 'label'),
      ], `bank:${i}`))
    })
    if (named) {
      const name = column.name ?? drawingText(words, 'drawing.site.rest')
      colNodes.push(haloText(look, bandLeft, HEADING_PX - 10, name, { 'font-size': TEXT_PX.roomName, 'font-weight': 'bold' }, 'stack-building'))
    }
    nodes.push(el('g', { 'data-part': 'stack-column', ...(column.building === null ? {} : { 'data-building': column.building }) }, colNodes, `column:${c}`))
  })

  const title = titleOf(stack.colour, words)
  const key = writingBand(title, entries, width, look.colors, words, [], undefined, stack.columns.length === 0 ? [] : [totalsOf(stack, words, units)])
  const floors = stack.columns.reduce((count, c) => count + c.bands.length, 0)
  const picture: StackPicture = {
    width,
    height,
    view: { x: 0, y: 0, width, height },
    look,
    rooms: 0,
    undecidedDoors: [],
    nodes,
    key,
    title: drawingText(words, floors === 1 ? 'drawing.stack.picture.one' : 'drawing.stack.picture.many', { count: floors }),
    stack,
    pxPerMetre,
    colours: listed,
  }
  return words.language === 'en' ? picture : { ...picture, language: words.language }
}
