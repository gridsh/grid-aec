/**
 * SHT-81: the setting-out drawing as a part, as the setting-out sheet draws it (`settingOutDrawing`):
 * the plot's boundary chain-dotted, the walls' centre lines, the building's outline, each outside
 * wall's distance to the boundary it faces, the origin the points are measured from with its east
 * and north arrows, and each numbered point with its number, at any 1:N. Every figure is
 * `settingOut`'s; the table of the points is the page's to write, from the anchors.
 *
 * Its words are measured with the viewer's estimate, so the same plan gives the same part on every
 * machine. Its transform is from plan metres; it stands as the plan does and is not turned.
 */
import { planFloors } from '@ongrid/floorplan/geometry'
import { settingOut } from '@ongrid/floorplan/geometry/settingOut'
import { DEFAULT_LANGUAGE, readLanguage, say } from '@ongrid/floorplan/messages'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { showLength, statedDisplay } from '@ongrid/floorplan/types/units'
import { estimateTextWidth } from '@ongrid/viewer/src/canvas2d/labelPlacement'
import type { SvgNode } from '@ongrid/viewer/src/picture/svgNode'
import { extentOf, settingOutDrawing } from '../set/settingOut'
import type { LayerName, Part, SettingOutAnchors, SettingOutPartRequest } from './contract'
import { checkedScale, uprightTurn, type LayerOf } from './layered'
import { onPart, paperFiles, paperFramed } from './paperPart'
import { PartRefused } from './planPart'
import { apply, fine, type Matrix } from './transform'

/** The layers of the setting-out drawing, as drawn when left out. */
export interface SettingOutLayersResolved {
  readonly boundary: boolean
  readonly centreLines: boolean
  readonly distances: boolean
  readonly origin: boolean
  readonly points: boolean
}

export const SETTING_OUT_LAYER_DEFAULTS: SettingOutLayersResolved = { boundary: true, centreLines: true, distances: true, origin: true, points: true }

export function resolveSettingOutLayers(asked: SettingOutPartRequest['layers']): SettingOutLayersResolved {
  const given = asked ?? {}
  return {
    boundary: given.boundary ?? SETTING_OUT_LAYER_DEFAULTS.boundary,
    centreLines: given.centreLines ?? SETTING_OUT_LAYER_DEFAULTS.centreLines,
    distances: given.distances ?? SETTING_OUT_LAYER_DEFAULTS.distances,
    origin: given.origin ?? SETTING_OUT_LAYER_DEFAULTS.origin,
    points: given.points ?? SETTING_OUT_LAYER_DEFAULTS.points,
  }
}

/** The layer each element of the setting-out drawing is in: the building's outline is the drawing's. */
const settingOutLayerOf: LayerOf = (node) => {
  switch (node.attrs['data-part']) {
    case 'boundary':
      return 'boundary'
    case 'centre-line':
      return 'centreLines'
    case 'boundary-distance':
      return 'distances'
    case 'origin':
      return 'origin'
    case 'points':
      return 'points'
    default:
      return null
  }
}

const SETTING_OUT_LAYERS = ['boundary', 'centreLines', 'distances', 'origin', 'points'] as const

/** The setting-out drawing of a floor at 1:N. `revision` is the plan file's (CMD-41), written on the part. */
export function drawSettingOutPart(plan: FloorPlan, request: SettingOutPartRequest, revision: string): Part {
  const scale = checkedScale(request.scale)
  uprightTurn('setting-out', request.turn)
  const layers = resolveSettingOutLayers(request.layers)
  const floors = planFloors(plan)
  if (request.floor !== undefined && !floors.some((f) => f.id === request.floor)) throw new PartRefused(say('en', 'part.floor', { given: request.floor, floors: floors.map((f) => f.id).join(', ') }))
  const out = settingOut(plan, request.floor === undefined ? {} : { floor: request.floor })
  if (out.outline.length === 0) throw new PartRefused(say('en', 'part.empty', { floor: out.floor }))
  const language = readLanguage(plan.display?.language) ?? DEFAULT_LANGUAGE
  const display = statedDisplay({ ...(plan.display ?? {}), language })
  const length = (value: number): string => showLength(value, display, { unit: false })
  const k = 1000 / scale
  const toPaper: Matrix = [k, 0, 0, -k, 0, 0]
  const drawn = settingOutDrawing(out, (p) => apply(toPaper, p), estimateTextWidth, language, length)
  const extent = extentOf(out)
  const corners = [apply(toPaper, extent.min), apply(toPaper, extent.max)]
  const on = new Set<LayerName>(['drawing', ...SETTING_OUT_LAYERS.filter((layer) => layers[layer])])
  const laid = {
    part: `setting-out:${out.floor}`,
    revision,
    scale,
    nodes: drawn.nodes as readonly SvgNode[],
    box: { minX: Math.min(...corners.map((p) => p.x)), minY: Math.min(...corners.map((p) => p.y)), maxX: Math.max(...corners.map((p) => p.x)), maxY: Math.max(...corners.map((p) => p.y)) },
    layerOf: settingOutLayerOf,
    on,
    outside: new Set<LayerName>(['drawing', ...SETTING_OUT_LAYERS]),
    toPaper,
  }
  const done = paperFramed(laid)
  const at = (p: { readonly x: number; readonly y: number }) => onPart(done, apply(toPaper, p))
  const anchors: SettingOutAnchors = {
    floor: out.floor,
    origin: onPart(done, drawn.origin),
    points: out.points.map((point) => ({
      number: point.number,
      e: fine(point.e),
      n: fine(point.n),
      corner: point.corner,
      at: at(point.at),
      label: layers.points ? onPart(done, drawn.numbers.find((one) => one.number === point.number)!.at) : null,
    })),
    distances: out.distances.map((d) => ({ tags: [...d.tags], edge: d.edge, distance: fine(d.distance), from: at(d.from), to: at(d.to) })),
    boundary: out.boundary === null ? null : out.boundary.map(at),
  }
  // North on the paper: degrees clockwise from its top, the plan's y up the page.
  const north = out.frame.trueNorth === null ? null : fine((((Math.atan2(out.frame.trueNorth.x, out.frame.trueNorth.y) * 180) / Math.PI) % 360 + 360) % 360)
  return paperFiles(laid, done, { drawing: true, ...layers }, anchors, north === 360 ? 0 : north)
}
