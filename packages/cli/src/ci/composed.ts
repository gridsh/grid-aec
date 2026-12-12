/**
 * SHT-83: the composed set `grid ci --composed` and `grid_ci` with `composed` check beside the
 * plan: its parts file read (`checks/pagesRead.ts`), whether each part is drawn from the plan as
 * it is now, and the smallest text height its pages are held to. Read once, before the checks
 * run; nothing is written.
 *
 * A part carries the revision of the plan it was drawn from (`data-grid-plan`). One drawn from
 * the plan as it is now is fresh. One drawn from an earlier version is looked for among the
 * versions Grid keeps (`textAtRevision`: a checkpoint, a marker, a commit): where it is kept, the
 * part's floor is drawn from that version and from the plan now, every layer on, and the part is
 * stale where its frame moved or a layer it shows draws differently, so a change on one floor
 * leaves the parts of another fresh. A part shows the walls, openings, swings and furniture, and
 * each other layer whose texts the parts file holds for it. Where that version is not kept, Grid
 * cannot tell what changed, and the part is stale.
 */
import { limit } from '@ongrid/floorplan/geometry'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { loadPlanText, PlanRefused } from '../command/plan'
import { readRevision } from '../edit/revision'
import { readFirm } from '../firm/standards'
import type { Project } from '../fs/projectFiles'
import { CHAIN_KINDS, CHAIN_SIDES, drawPart, PartRefused, type PlanLayers } from '../sheet/parts'
import { textAtRevision } from '../versions/named'
import { readSvgText, type ReadNode } from '../sheet/compose/svgText'
import { toSvg, type SvgChild } from '@ongrid/viewer/src/picture/svgNode'
import { readComposedSet, type ComposedPart, type ComposedSet } from './checks/pagesRead'

/** How old a part on a composed page is against the plan now. */
export type PartAge =
  /** Drawn from the plan as it is now, or from a version whose drawing of its floor is the plan's now. */
  | { readonly kind: 'fresh' }
  /** Drawn from a version Grid keeps, and its floor draws differently now. */
  | { readonly kind: 'changed' }
  /** Drawn from a version Grid keeps, of a floor the plan no longer has. */
  | { readonly kind: 'gone' }
  /** Drawn from a version Grid does not keep, so what changed since cannot be told. */
  | { readonly kind: 'unkept' }

/** The text height the composed pages are held to, and whether the firm's file states it. */
export interface ComposedLeast {
  readonly mm: number
  /** The firm's file that states it, as the project names it; null for Grid's own figure. */
  readonly firm: string | null
}

export interface CiComposed {
  readonly set: ComposedSet
  /** Each part Grid can check, by the part as read, with its age. */
  readonly ages: ReadonlyMap<ComposedPart, PartAge>
  readonly least: ComposedLeast
  /** The plan file, as the project names it, for the command a finding gives to draw a part again. */
  readonly planFile: string
  /** The plan's revision now, as a part names the one it was drawn from; null where the file cannot be read. */
  readonly revision: string | null
}

/** Every layer a plan part can draw: a change to anything a part of the floor might show draws differently. */
const EVERY_LAYER: PlanLayers = {
  names: true,
  areas: true,
  levels: 'room',
  openingTags: true,
  wallTags: true,
  roomNumbers: true,
  grids: true,
  sections: true,
  furniture: true,
  furnitureNumbers: true,
  chains: CHAIN_KINDS.flatMap((kind) => CHAIN_SIDES.map((side) => ({ kind, side }))),
}

/** A part's drawing by layer: what each layer draws, as SVG, and the texts it writes; and the frame it is drawn in. */
interface LayerDrawing {
  /** The part's size and the map from plan metres into it: where it differs, every layer moves on the paper. */
  readonly frame: string
  readonly layers: ReadonlyMap<string, { readonly svg: string; readonly texts: ReadonlySet<string> }>
}

/** The layers a part always draws, and those drawn when left out that write no text a page could show them by. */
const ALWAYS_SHOWN = new Set(['walls', 'openings', 'swings', 'furniture', ''])

function textsIn(node: SvgChild, out: Set<string>): Set<string> {
  if (typeof node === 'string') return out
  if (node.tag === 'text') {
    const words = node.children.filter((c): c is string => typeof c === 'string').join('').trim()
    if (words !== '') out.add(words)
  }
  for (const child of node.children) textsIn(child, out)
  return out
}

/** A part's SVG read by layer: each element under its layer's class, with what is inside it. */
function layersOf(svg: string): LayerDrawing {
  const root = readSvgText(svg)
  const group = root.children.find((c): c is ReadNode => typeof c !== 'string' && c.attrs['data-grid-part'] !== undefined)
  const kept = new Map<string, { svg: string[]; texts: Set<string> }>()
  const walk = (node: SvgChild): void => {
    if (typeof node === 'string') return
    const layer = /\bgrid-layer-([a-z-]+)/.exec(String(node.attrs['class'] ?? ''))?.[1]
    if (layer === undefined && node.children.some((c) => typeof c !== 'string')) {
      for (const child of node.children) walk(child)
      return
    }
    const name = layer === undefined ? '' : layer.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())
    const bucket = kept.get(name) ?? { svg: [], texts: new Set<string>() }
    bucket.svg.push(toSvg(node))
    textsIn(node, bucket.texts)
    kept.set(name, bucket)
  }
  for (const child of group?.children ?? []) walk(child)
  return {
    frame: `${String(root.attrs['width'])} ${String(root.attrs['height'])} ${String(group?.attrs['transform'] ?? '')}`,
    layers: new Map([...kept].map(([name, bucket]) => [name, { svg: bucket.svg.join(''), texts: bucket.texts }])),
  }
}

/** A floor of a plan drawn with every layer at a scale, by layer; null where the plan cannot draw it. */
function drawnFloor(plan: FloorPlan, floor: string, scale: number): LayerDrawing | null {
  try {
    return layersOf(drawPart(plan, { kind: 'plan', floor, scale, layers: EVERY_LAYER }).svg)
  } catch (error) {
    if (error instanceof PartRefused) return null
    throw error
  }
}

/**
 * Whether a part draws differently now: its frame moved, or a layer it shows draws differently.
 * A part shows the layers drawn always, and each other layer whose texts it holds (a room's
 * name, a tag, a chain's figure): the parts file keeps each part's texts.
 */
function drawsDifferently(then: LayerDrawing, now: LayerDrawing, shown: ReadonlySet<string>): boolean {
  if (then.frame !== now.frame) return true
  for (const name of new Set([...then.layers.keys(), ...now.layers.keys()])) {
    const before = then.layers.get(name)
    if (before?.svg === now.layers.get(name)?.svg) continue
    if (ALWAYS_SHOWN.has(name)) return true
    if ([...(before?.texts ?? [])].some((text) => shown.has(text))) return true
  }
  return false
}

/** The text height a composed set is held to: the firm's `sheets.smallestText`, else Grid's own. */
export function composedLeast(project: Project, planFile: string): ComposedLeast {
  const firm = readFirm(project, planFile)
  const stated = firm?.sheets?.smallestText
  return stated === undefined ? { mm: limit('sheetTextLeast'), firm: null } : { mm: stated, firm: firm!.file }
}

/** The composed set named by its PDF, read against the plan file. Throws `ComposedRefused` for a set not made with `grid compose`. */
export function composedOf(project: Project, planFile: string, plan: FloorPlan, composed: string): CiComposed {
  const set = readComposedSet(project, composed)
  const now = readRevision(project, planFile)
  const ages = new Map<ComposedPart, PartAge>()
  const earlier = new Map<string, FloorPlan | null>()
  const drawn = new Map<string, LayerDrawing | null>()
  const earlierPlan = (revision: string): FloorPlan | null => {
    if (!earlier.has(revision)) {
      const text = textAtRevision(project, planFile, revision)
      let read: FloorPlan | null = null
      if (text !== null) {
        try {
          read = loadPlanText(project, planFile, text, planFile).plan
        } catch (error) {
          if (!(error instanceof PlanRefused)) throw error
        }
      }
      earlier.set(revision, read)
    }
    return earlier.get(revision)!
  }
  const drawing = (key: string, of: FloorPlan, floor: string, scale: number): LayerDrawing | null => {
    if (!drawn.has(key)) drawn.set(key, drawnFloor(of, floor, scale))
    return drawn.get(key)!
  }
  for (const page of set.pages) {
    for (const part of page.parts) {
      if (!part.known) continue
      if (now !== null && part.plan === now.revision) {
        ages.set(part, { kind: 'fresh' })
        continue
      }
      const before = part.kind === 'plan' ? earlierPlan(part.plan!) : null
      if (before === null) {
        ages.set(part, { kind: 'unkept' })
        continue
      }
      const floor = part.of!
      const then = drawing(`${part.plan}\u0000${floor}\u0000${part.scale}`, before, floor, part.scale!)
      const today = drawing(`now\u0000${floor}\u0000${part.scale}`, plan, floor, part.scale!)
      const shown = new Set(page.texts.filter((text) => text.part === part.index).map((text) => text.text.trim()))
      ages.set(part, today === null ? { kind: 'gone' } : then !== null && !drawsDifferently(then, today, shown) ? { kind: 'fresh' } : { kind: 'changed' })
    }
  }
  return { set, ages, least: composedLeast(project, planFile), planFile: project.relative(project.resolve(planFile)), revision: now?.revision ?? null }
}

/**
 * SHT-98: whether a part of the set before a change and the same part of the set after draw alike,
 * for `pages/revision-missing`: drawn from one plan; or two plan parts of one floor at one scale,
 * drawn from two versions Grid keeps, whose floor draws the same in both, every layer on. Anything
 * else drawn from another plan was drawn again.
 */
export function partsAlike(project: Project, planFile: string, plan: FloorPlan): (before: ComposedPart, after: ComposedPart) => boolean {
  const now = readRevision(project, planFile)?.revision ?? null
  const plans = new Map<string, FloorPlan | null>()
  const drawn = new Map<string, LayerDrawing | null>()
  const planAt = (revision: string): FloorPlan | null => {
    if (revision === now) return plan
    if (!plans.has(revision)) {
      const text = textAtRevision(project, planFile, revision)
      let read: FloorPlan | null = null
      if (text !== null) {
        try {
          read = loadPlanText(project, planFile, text, planFile).plan
        } catch (error) {
          if (!(error instanceof PlanRefused)) throw error
        }
      }
      plans.set(revision, read)
    }
    return plans.get(revision)!
  }
  const drawing = (revision: string, floor: string, scale: number): LayerDrawing | null => {
    const key = `${revision}\u0000${floor}\u0000${scale}`
    if (!drawn.has(key)) {
      const of = planAt(revision)
      drawn.set(key, of === null ? null : drawnFloor(of, floor, scale))
    }
    return drawn.get(key)!
  }
  return (before, after) => {
    if (before.plan === after.plan) return true
    if (before.plan === null || after.plan === null || before.kind !== 'plan' || after.kind !== 'plan') return false
    if (before.of !== after.of || before.of === null || before.scale === null || before.scale !== after.scale) return false
    const then = drawing(before.plan, before.of, before.scale)
    const today = drawing(after.plan, before.of, before.scale)
    if (then === null || today === null || then.frame !== today.frame) return false
    const layers = new Set([...then.layers.keys(), ...today.layers.keys()])
    return [...layers].every((layer) => then.layers.get(layer)?.svg === today.layers.get(layer)?.svg)
  }
}
