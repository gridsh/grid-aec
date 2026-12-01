/**
 * SHT-31: the "Drawn from" page: the plan's trace image beside the plan drawn from it, one floor,
 * so a sketch, a scan or a photo can be checked against the drawing by eye without a PDF made by
 * hand. The picture is the one `readTrace` read, with the line that says how it is placed; this
 * page decides nothing about the placement and draws nothing but the two pictures side by side.
 */
import type { TracePicture } from '@ongrid/viewer/src/picture'
import type { MessageKey, Values } from '@ongrid/floorplan/messages'
import { planFloors } from '@ongrid/floorplan/geometry'
import type { LoadedPlan } from '../command/plan'
import type { Body, SheetPicture } from './pages'

/** What `makeSheet` hands the sheet of the plan's trace image: the picture and the line about it. */
export interface TraceForSheet {
  readonly floor: string
  readonly picture: TracePicture
  readonly line: string | null
}

export type TraceSheetPicture = Extract<SheetPicture, { kind: 'trace' }>

interface Words {
  readonly say: (key: MessageKey, values?: Values) => string
}

/** The page, or none when the trace image cannot be drawn or its floor is not in the plan. */
export function drawnFromBodies(loaded: LoadedPlan, trace: TraceForSheet | undefined, title: string, w: Words): Body[] {
  if (trace === undefined || !planFloors(loaded.plan).some((floor) => floor.id === trace.floor)) return []
  const heading = w.say('sheet.drawnFrom')
  return [{
    kind: 'summary', floor: trace.floor, topLine: `${title} / ${heading}`, title: heading, subtitle: w.say('sheet.drawnFrom.subtitle'),
    paragraphs: [], figures: [], table: null,
    picture: { kind: 'trace', floor: trace.floor, image: trace.picture, imageLabel: w.say('sheet.drawnFrom.image'), planLabel: w.say('sheet.drawnFrom.plan') },
    notes: trace.line === null ? [] : [trace.line],
  }]
}

/** The page after the last floor page, or after the first page when no floor is drawn. */
export function afterFloors(bodies: readonly Body[], page: Body): Body[] {
  const at = bodies.reduce((last, body, i) => (body.kind === 'floor' ? i : last), 0)
  return [...bodies.slice(0, at + 1), page, ...bodies.slice(at + 1)]
}
