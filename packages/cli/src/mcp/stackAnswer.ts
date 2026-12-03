/**
 * SHT-45: `grid_view kind=stack`'s answer: the stacking diagram's picture, and in words and data
 * every band (its floor, level, floor-to-floor, area, parts, keys or units) and every lift bank.
 * Loaded only when a stacking diagram is asked for.
 */
import { STACK_COLOURS, levelText, stackDiagram, type FloorPlan, type StackColour } from '@ongrid/floorplan/geometry'
import type { Language } from '@ongrid/floorplan/messages'
import type { Display } from '@ongrid/floorplan/types/units'
import { fileHeight } from '@ongrid/viewer/src/picture'
import { stackPicture } from '@ongrid/viewer/src/picture/stack'
import { pictureToSvg } from '@ongrid/viewer/src/picture/planSvg'
import { pictureToPng } from '../draw/drawPlan'
import type { PictureSize } from '../draw/views'
import { drawingLook, type LookName } from '../draw/viewNames'
import { areaText, displayFor } from '../quantities/units'
import { m, ToolRefusal, type Answer } from './toolkit'

const q = (text: string): string => JSON.stringify(text)
const count = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`

/** What colours the bands, as the answer says it. */
const BY: Readonly<Record<StackColour, string>> = { kind: 'the kind of building each floor is', zone: "the zone fact each room carries, else its floor's", use: "each room's use" }

/** The stacking diagram's picture and what it draws; the picture's words in `language`, the answer's text in the tool's English. */
export async function stackAnswer(plan: FloorPlan, asked: LookName, colourArg: unknown, language?: Language, display?: Display, size?: PictureSize): Promise<Answer & { readonly image: NonNullable<Answer['image']>; readonly picture: { readonly svg: () => string; readonly bounds: null } }> {
  const colour = (colourArg ?? 'kind') as string
  if (!(STACK_COLOURS as readonly string[]).includes(colour)) throw new ToolRefusal(`kind=stack takes colour ${STACK_COLOURS.join(', ')}; ${q(colour)} is not one of them.`)
  if (stackDiagram(plan).columns.length === 0) throw new ToolRefusal('kind=stack draws every floor as a band, and no floor of this plan has anything drawn on it: write its rooms, or its floors\' outlines, first.')
  if (size?.aspect !== undefined) throw new ToolRefusal('kind=stack is drawn to the building\'s height: pass width, not aspect.')
  const look = asked === drawingLook(asked) ? asked : `${drawingLook(asked)} (asked as ${asked})`
  const picture = stackPicture(plan, { colour: colour as StackColour, look: drawingLook(asked), ...(size?.width === undefined ? {} : { width: size.width }), ...(language === undefined ? {} : { language }), ...(display === undefined ? {} : { display }) })
  const scale = size?.scale ?? 1
  const png = await pictureToPng(picture, { scale })
  const stack = picture.stack
  const units = display ?? displayFor(undefined, undefined, plan, language ?? 'en')
  const words = new Map(picture.colours.map((c) => [c.key, c.words] as const))
  const lines: string[] = [
    `Stacking diagram, ${look}: ${Math.round(picture.width * scale)} × ${Math.round(fileHeight(picture) * scale)} px, 1 m up the page = ${(picture.pxPerMetre * scale).toFixed(1)} px. Every floor is a band at its own level, as tall as its floor-to-floor, its width cut into its parts by their share of its area, coloured by ${BY[stack.colour]}. Each floor's name and level stand to the left of its band, its area and its keys or units on it, and the lift banks to the right. Look at the picture before you describe it.`,
  ]
  for (const column of stack.columns) {
    if (stack.columns.length > 1 || column.building !== null) lines.push(column.building === null ? 'The floors in no building:' : `Building ${q(column.name ?? column.building)} (${column.building}):`)
    for (const band of [...column.bands].reverse()) {
      const parts = band.parts.length === 0 ? 'nothing said by this colour' : band.parts.map((p) => `${words.get(p.key) ?? p.key} ${areaText(p.area, units)}`).join(', ')
      const area = band.area === null ? 'its area not known' : `${areaText(band.area, units)} ${band.measure === 'grossExternal' ? 'gross external' : band.measure === 'grossInternal' ? 'gross internal' : 'net'}`
      const counted = band.count === null ? '' : `, ${count(band.count.n, band.count.what === 'keys' ? 'key' : 'unit')}`
      lines.push(`  ${q(band.name)} (${band.floor}) at ${levelText(band.bottom, units)}, ${m(band.top - band.bottom)} m floor to floor${band.massing ? ', massing' : ''}: ${area}${counted}; ${parts}.`)
    }
  }
  if (stack.banks.length === 0) lines.push('No lift bank is drawn: no room of the plan is used as a lift.')
  for (const bank of stack.banks) lines.push(`Lift bank of ${count(bank.lifts, 'lift')}, from ${q(bank.floors[0]!)} to ${q(bank.floors.at(-1)!)}, serving ${count(bank.floors.length, 'floor')}${bank.building === null ? '' : ` of building ${bank.building}`}.`)
  const totals = stack.totals
  lines.push(`In all: ${totals.area === null ? 'no area known' : areaText(totals.area, units)}${totals.keys > 0 ? `, ${count(totals.keys, 'key')}` : ''}${totals.units > 0 ? `, ${count(totals.units, 'unit')}` : ''}. Keys are counted on a hotel floor and units on any other: the flats whose lowest room is on it, else the floor's stated homes, else a hotel floor's bedrooms.`)
  if (stack.colour === 'zone' && stack.keys.every((k) => k === '')) lines.push('No room or floor carries a zone fact: grid_set_facts sets one, named zone.')
  const data = {
    kind: 'stack',
    floor: null,
    camera: null,
    view: null,
    pxPerMetre: picture.pxPerMetre * scale,
    sills: [],
    ids: stack.columns.flatMap((c) => c.bands.map((b) => b.floor)),
    boxes: [],
    stack: {
      colour: stack.colour,
      columns: stack.columns.map((c) => ({ building: c.building, name: c.name, bands: c.bands.map((b) => ({ floor: b.floor, name: b.name, bottom: b.bottom, top: b.top, area: b.area, measure: b.measure, kind: b.kind, count: b.count, massing: b.massing, parts: b.parts })) })),
      colours: picture.colours,
      banks: stack.banks,
      totals,
    },
  }
  return { text: lines.join('\n'), data, image: { data: png, mimeType: 'image/png' }, picture: { svg: () => pictureToSvg(picture), bounds: null } }
}
