/**
 * SHT-81: a junction of the plan's parts as a part: a wall's base on its slab, its eaves under the
 * roof, a window's head and sill, a door's threshold, each drawn from the build-ups' layers as the
 * details sheet draws it (`detailLayout`), each layer named with its thickness in a column beside
 * it, a leader to it, at any 1:N.
 *
 * Its transform is from the detail's own metres, the outside on the left: x across the wall from
 * its outside face, y up from the floor's finished level, the wall's top at the eaves, or the
 * window's head or sill.
 */
import { DEFAULT_LANGUAGE, readLanguage, say } from '@ongrid/floorplan/messages'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { statedDisplay } from '@ongrid/floorplan/types/units'
import { detailLayout } from '../set/details'
import { planJunctions, type DetailJunction } from '../set/found'
import type { DetailAnchors, DetailPartRequest, LayerName, Part } from './contract'
import { checkedScale, uprightTurn } from './layered'
import { boxOnPart, onPart, paperFiles, paperFramed } from './paperPart'
import { PartRefused } from './planPart'
import type { Matrix } from './transform'
import { labelledLayerOf, labelledOn, layerAnchor, resolveLayeredLayers } from './typePart'

/** Each junction's name: its kind when the plan has one of that kind, else its kind, its wall's build-up and what it meets. */
export function junctionNames(junctions: readonly DetailJunction[]): string[] {
  return junctions.map((junction) => {
    const alike = junctions.filter((other) => other.kind === junction.kind)
    if (alike.length === 1) return junction.kind
    const byWall = alike.filter((other) => other.wall.id === junction.wall.id)
    return byWall.length === 1 ? `${junction.kind}:${junction.wall.id}` : `${junction.kind}:${junction.wall.id}:${junction.meets?.id ?? ''}`
  })
}

/** The junction asked for, by its name; throws `PartRefused`. */
export function junctionOf(plan: FloorPlan, asked: string): { junction: DetailJunction; name: string } {
  const junctions = planJunctions(plan)
  if (junctions.length === 0) throw new PartRefused(say('en', 'part.detail.none'))
  const names = junctionNames(junctions)
  const given = asked.trim()
  const at = names.indexOf(given)
  if (at < 0) throw new PartRefused(say('en', 'part.detail', { given: JSON.stringify(asked), details: names.join(', ') }))
  return { junction: junctions[at]!, name: names[at]! }
}

/** A junction's part: its detail at 1:N with its layers named. `revision` is the plan file's (CMD-41), written on the part. */
export function drawDetailPart(plan: FloorPlan, request: DetailPartRequest, revision: string): Part {
  const scale = checkedScale(request.scale)
  uprightTurn('detail', request.turn)
  const layers = resolveLayeredLayers(request.layers)
  const { junction, name } = junctionOf(plan, typeof request.junction === 'string' ? request.junction : '')
  const language = readLanguage(plan.display?.language) ?? DEFAULT_LANGUAGE
  const display = statedDisplay({ ...(plan.display ?? {}), language })
  const layout = detailLayout(junction, plan, scale, language, display)
  const drawn = layout.draw(0, 0)
  const k = 1000 / scale
  const origin = drawn.paper({ x: 0, y: 0 })
  const toPaper: Matrix = [k, 0, 0, -k, origin.x, origin.y]
  const laid = {
    part: `detail:${name}`,
    revision,
    scale,
    nodes: [drawn.detail, ...drawn.labels],
    box: { minX: 0, minY: 0, maxX: layout.width, maxY: layout.height },
    layerOf: labelledLayerOf,
    on: labelledOn(layers),
    outside: new Set<LayerName>(['labels']),
    toPaper,
  }
  const done = paperFramed(laid)
  const anchors: DetailAnchors = {
    name,
    junction: junction.kind,
    wall: junction.wall.id,
    meets: junction.meets?.id ?? null,
    drawing: boxOnPart(done, [{ x: 0, y: 0 }, { x: layout.width, y: layout.height }]),
    layers: drawn.layers.map((one) => layerAnchor(done, one, one.built, layers.labels)),
    frames: drawn.frames.map((frame) => ({ box: boxOnPart(done, frame.ring), leader: onPart(done, frame.leader), text: layers.labels ? onPart(done, frame.text) : null })),
  }
  return paperFiles(laid, done, { drawing: true, ...layers }, anchors)
}
