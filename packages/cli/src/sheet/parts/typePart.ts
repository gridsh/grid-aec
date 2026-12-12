/**
 * SHT-81: a wall, floor or roof type as a part: its layers in section, true to scale, hatched as
 * the plans hatch them, each named with its thickness in a column beside the strip, a leader to
 * it: the strip the types sheet draws for it (`typeStrip`), drawn alone at any 1:N.
 *
 * A wall type's layers stand side by side from its outside face in, as a strip 30 mm high on the
 * paper at every scale; a slab's and a roof's are stacked from the top down, as a strip 50 mm
 * wide. Its transform is from the type's own metres: across a wall from its outside face, y up
 * from the strip's foot; along a slab or a roof, y up from its top face (its layers below nought).
 */
import { DEFAULT_LANGUAGE, readLanguage, say } from '@ongrid/floorplan/messages'
import type { BuildUpLayer, FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { statedDisplay } from '@ongrid/floorplan/types/units'
import { layerHatches, planTypeEntries, typeStrip, type StripLayer, type TypeEntry } from '../set/types'
import type { LayerAnchor, LayerName, Part, TypeAnchors, TypePartRequest } from './contract'
import { checkedScale, uprightTurn, type LayerOf } from './layered'
import { boxOnPart, onPart, paperFiles, paperFramed, type PaperFramed } from './paperPart'
import { PartRefused } from './planPart'
import { fine, type Matrix } from './transform'

/** The layers of a type's or a detail's part, as drawn when left out. */
export interface LayeredLayersResolved {
  readonly labels: boolean
}

export const LAYERED_LAYER_DEFAULTS: LayeredLayersResolved = { labels: true }

export function resolveLayeredLayers(asked: TypePartRequest['layers']): LayeredLayersResolved {
  return { labels: asked?.labels ?? LAYERED_LAYER_DEFAULTS.labels }
}

/** The layer each element of a type's or a detail's drawing is in: the labels' leaders and words, else the drawing. */
export const labelledLayerOf: LayerOf = (node) => {
  const part = node.attrs['data-part']
  return part === 'leader-dot' || part === 'leader' || part === 'layer-label' ? 'labels' : null
}

export const labelledOn = (layers: LayeredLayersResolved): Set<LayerName> => new Set<LayerName>(layers.labels ? ['drawing', 'labels'] : ['drawing'])

const GROUPS = ['walls', 'floors', 'roofs'] as const

/** The type asked for, by its id, `walls:`, `floors:` or `roofs:` before it to pick one; throws `PartRefused`. */
export function typeEntryOf(plan: FloorPlan, asked: string): { entry: TypeEntry; name: string } {
  const entries = planTypeEntries(plan)
  if (entries.length === 0) throw new PartRefused(say('en', 'part.type.none'))
  const given = asked.trim()
  const at = given.indexOf(':')
  const group = at > 0 && (GROUPS as readonly string[]).includes(given.slice(0, at)) ? given.slice(0, at) : null
  const id = group === null ? given : given.slice(at + 1)
  const found = entries.filter((entry) => entry.id === id && (group === null || entry.group === group))
  const names = entries.map((entry) => (entries.filter((other) => other.id === entry.id).length > 1 ? `${entry.group}:${entry.id}` : entry.id))
  if (found.length === 0) throw new PartRefused(say('en', 'part.type', { given: JSON.stringify(asked), types: [...new Set(names)].join(', ') }))
  const entry = found[0]!
  return { entry, name: names[entries.indexOf(entry)]! }
}

/** One layer of a strip or a detail as the anchors give it: the build-up's layer it draws, and where it falls. */
export function layerAnchor(done: Pick<PaperFramed, 'fromPaper'>, drawn: Pick<StripLayer, 'layer' | 'leader' | 'text'>, built: BuildUpLayer, labels: boolean): LayerAnchor {
  const { layer } = drawn
  const outline = 'ring' in layer ? layer.ring : layer.line
  return {
    of: layer.of,
    material: built.material,
    kind: built.kind ?? (built.thickness > 0 ? 'solid' : 'membrane'),
    thickness: fine(built.thickness),
    label: layer.label ?? '',
    band: boxOnPart(done, outline),
    outline: outline.map((p) => onPart(done, p)),
    leader: onPart(done, drawn.leader),
    text: labels ? onPart(done, drawn.text) : null,
  }
}

/**
 * A type's part: its strip at 1:N with its layers named. `revision` is the plan file's (CMD-41),
 * written on the part.
 */
export function drawTypePart(plan: FloorPlan, request: TypePartRequest, revision: string): Part {
  const scale = checkedScale(request.scale)
  uprightTurn('type', request.turn)
  const layers = resolveLayeredLayers(request.layers)
  const { entry, name } = typeEntryOf(plan, typeof request.type === 'string' ? request.type : '')
  const language = readLanguage(plan.display?.language) ?? DEFAULT_LANGUAGE
  const display = statedDisplay({ ...(plan.display ?? {}), language })
  const drawn = typeStrip(entry, scale, display, layerHatches(plan), 0, 0)
  const k = 1000 / scale
  const toPaper: Matrix = entry.group === 'walls' ? [k, 0, 0, -k, 0, drawn.height] : [k, 0, 0, -k, 0, 0]
  const laid = {
    part: `type:${name}`,
    revision,
    scale,
    nodes: [...drawn.strip, ...drawn.labels],
    box: { minX: 0, minY: 0, maxX: drawn.width, maxY: drawn.height },
    layerOf: labelledLayerOf,
    on: labelledOn(layers),
    outside: new Set<LayerName>(['labels']),
    toPaper,
  }
  const done = paperFramed(laid)
  const anchors: TypeAnchors = {
    group: entry.group,
    source: entry.source,
    id: entry.id,
    name: entry.name,
    total: fine(entry.total),
    strip: boxOnPart(done, [{ x: 0, y: 0 }, { x: drawn.width, y: drawn.height }]),
    // The strip names every layer, in the type's own order: a membrane before the layer that starts where it lies.
    layers: drawn.layers.map((one, i) => layerAnchor(done, one, entry.layers[i]!, layers.labels)),
  }
  return paperFiles(laid, done, { drawing: true, ...layers }, anchors)
}
