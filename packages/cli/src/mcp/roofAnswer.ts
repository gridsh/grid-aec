/**
 * VEW-118: `grid_view kind=roof`'s answer: the roof plan's picture, and in words and data what it
 * draws: each roof by floor with its shape, pitch, eaves and top, the lines of each kind, the
 * rooflights, the falls, and what is not drawn. Loaded only when a roof plan is asked for.
 */
import type { PixelTransform } from '../draw/pictureTransform'
import { levelText, roofPlan, ROOF_LINE_KINDS, type FloorPlan, type RoofLineKind, type RoofPlan, type RoofPlanRoof } from '@ongrid/floorplan/geometry'
import { roofView, type PictureSize, type WorldBounds } from '../draw/views'
import { drawingLook, type LookName } from '../draw/viewNames'
import { areaText, displayFor } from '../quantities/units'
import { m, ToolRefusal, type Answer } from './toolkit'
import type { Display } from '@ongrid/floorplan/types/units'
import type { Language } from '@ongrid/floorplan/messages'

const q = (text: string): string => JSON.stringify(text)
const count = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`

const LINE_WORDS: Readonly<Record<RoofLineKind, readonly [string, string]>> = {
  ridge: ['ridge', 'ridges'],
  hip: ['hip', 'hips'],
  valley: ['valley', 'valleys'],
  eaves: ['eaves line', 'eaves lines'],
  verge: ['verge', 'verges'],
  step: ['step between roofs', 'steps between roofs'],
  abutment: ['line where a roof meets the walls of a floor above', 'lines where a roof meets the walls of a floor above'],
  parapet: ['parapet edge', 'parapet edges'],
  edge: ['edge of a canopy or brise-soleil', 'edges of canopies or brise-soleil'],
}

function roofLine(roof: RoofPlanRoof, units: Display): string {
  const shape = roof.shape === null ? 'flat on its walls (its floor states no roof)' : roof.shape === 'flat' ? 'flat' : `${roof.shape} at ${Math.round(roof.pitch)}°`
  const extra = [
    roof.parapets.length > 0 ? 'with a parapet' : null,
    roof.rooflights.length > 0 ? count(roof.rooflights.length, 'rooflight') : null,
    roof.parts.length > 0 ? count(roof.parts.length, 'canopy or brise-soleil', 'canopies or brise-soleil') : null,
  ].filter((part): part is string => part !== null)
  return `${q(roof.name)} (${roof.floor}): ${shape}, eaves at ${levelText(roof.eaves, units)}, top at ${levelText(roof.top, units)}, ${areaText(roof.area, units)} on plan${extra.length === 0 ? '' : `, ${extra.join(', ')}`}`
}

/** What the roof plan holds, in lines for the agent. */
export function roofPlanLines(drawn: RoofPlan, units: Display): string[] {
  const lines = [`Roofs, the lowest drawn first: ${drawn.roofs.map((roof) => roofLine(roof, units)).join('; ')}.`]
  const kinds = ROOF_LINE_KINDS.map((kind) => ({ kind, n: drawn.lines.filter((l) => l.kind === kind).length })).filter((k) => k.n > 0)
  if (kinds.length > 0) lines.push(`Lines drawn: ${kinds.map((k) => `${k.n} ${LINE_WORDS[k.kind][k.n === 1 ? 0 : 1]}`).join(', ')}. The ridge is heaviest, hips and valleys lighter and a valley dashed; the key under the drawing names each.`)
  if (drawn.falls.length > 0) lines.push(`An arrow on each sloped plane points down its fall, with its pitch (${count(drawn.falls.length, 'arrow')}).`)
  const flat = drawn.roofs.filter((roof) => roof.shape === null || roof.shape === 'flat')
  if (flat.length > 0) lines.push(`No fall is drawn on a flat roof (${flat.map((roof) => q(roof.name)).join(', ')}): the plan does not state which way a flat roof falls.`)
  const dormers = drawn.roofs.filter((roof) => roof.dormers > 0)
  if (dormers.length > 0) lines.push(`Dormers are not drawn on the roof plan yet: ${dormers.map((roof) => `${count(roof.dormers, 'dormer')} on ${q(roof.name)}`).join(', ')}. kind=facade and kind=section show them.`)
  for (const unknown of drawn.unknown) lines.push(`The roof over ${q(unknown.floor)} is not drawn: ${unknown.why}.`)
  lines.push('A floor plan of the top floor draws its roof dashed where it runs past the walls (its overhang and its parts).')
  return lines
}

/** The roof plan's picture and what it draws; the picture's words in `language`, the answer's text in the tool's English. */
export async function roofAnswer(plan: FloorPlan, asked: LookName, language?: Language, display?: Display, size?: PictureSize): Promise<Answer & { readonly image: NonNullable<Answer['image']>; readonly picture: { readonly svg?: () => string; readonly bounds: WorldBounds | null; readonly pixelToMetres?: PixelTransform } }> {
  if (roofPlan(plan).roofs.length === 0) throw new ToolRefusal('kind=roof draws the roofs from above, and this plan has none to draw: no floor has walls that close an outline with nothing above it. Write the rooms first.')
  const look = asked === drawingLook(asked) ? asked : `${drawingLook(asked)} (asked as ${asked})`
  const view = await roofView(plan, { look: asked, ...(language === undefined ? {} : { language }), ...(display === undefined ? {} : { display }), ...(size === undefined ? {} : { size }) })
  const drawn = view.roofPlan
  const units = display ?? displayFor(undefined, undefined, plan, language ?? 'en')
  const north = typeof plan.north === 'number' && Number.isFinite(plan.north)
    ? 'The north arrow in the top-right corner points to the north the plan states.'
    : 'The plan states no north, so no north arrow is drawn; grid_set_plan sets it.'
  const text = [
    `Roof plan, ${look}: ${view.width} × ${view.height} px, 1 m = ${view.pxPerMetre.toFixed(1)} px, every roof seen from above. A scale bar of ${view.scaleBar.words} is in the bottom-left corner. ${north} Look at the picture before you describe it.`,
    ...roofPlanLines(drawn, units),
  ]
  const lineCounts = Object.fromEntries(ROOF_LINE_KINDS.map((kind) => [kind, drawn.lines.filter((l) => l.kind === kind).length]))
  const data = {
    kind: 'roof',
    floor: null,
    camera: null,
    view: null,
    pxPerMetre: view.pxPerMetre,
    sills: [],
    ids: drawn.roofs.flatMap((roof) => roof.rooflights.map((r) => r.id)),
    boxes: [],
    roof: {
      roofs: drawn.roofs.map((roof) => ({
        floor: roof.floor,
        name: roof.name,
        shape: roof.shape,
        pitch: Number(roof.pitch.toFixed(1)),
        eaves: Number(m(roof.eaves)),
        top: Number(m(roof.top)),
        area: Number(roof.area.toFixed(2)),
        parapet: roof.parapets.length > 0,
        rooflights: roof.rooflights.map((r) => r.id),
        parts: roof.parts.map((p) => p.id),
        dormers: roof.dormers,
      })),
      lines: lineCounts,
      falls: drawn.falls.map((fall) => ({ floor: fall.floor, at: [Number(m(fall.at.x)), Number(m(fall.at.y))], down: [Number(fall.down.x.toFixed(3)), Number(fall.down.y.toFixed(3))], pitch: Number(fall.pitch.toFixed(1)) })),
      unknown: drawn.unknown,
      scaleBar: view.scaleBar.metres,
    },
  }
  return { text: text.join('\n'), data, image: { data: view.png, mimeType: 'image/png' }, picture: { ...(view.svg ? { svg: view.svg } : {}), bounds: view.bounds ?? null, ...(view.pixelToMetres ? { pixelToMetres: view.pixelToMetres } : {}) } }
}
