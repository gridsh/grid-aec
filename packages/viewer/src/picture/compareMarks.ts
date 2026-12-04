/**
 * CMD-92: the rooms that differ, marked on a plan in the side-by-side sheet of `grid_compare`.
 * A room that moved, a room that serves another use and a room the other option lacks each take
 * a colour and a short label at the room. Nothing here works out what differs: the caller says
 * which rooms, where and in what words.
 *
 * Pure: no DOM, no React.
 */
import type { Vec2 } from '@ongrid/floorplan/geometry'
import { pathOf } from '../canvas2d/viewport'
import { COMPARISON_COLORS } from './comparison'
import { lengthText, PICTURE_FONT } from './look'
import type { Picture } from './planSvg'
import { el, type SvgNode } from './svgNode'

export type RoomMarkKind = 'moved' | 'use' | 'missing'

/** One room to mark: its outline and where its label sits, in plan metres, and the label's words. */
export interface RoomMark {
  readonly kind: RoomMarkKind
  readonly polygon: readonly Vec2[]
  readonly at: Vec2
  readonly text: string
}

/** The colour of each kind and the pale tint of its fill. */
export const ROOM_MARK_COLORS: Readonly<Record<RoomMarkKind, { readonly line: string; readonly fill: string }>> = {
  moved: { line: COMPARISON_COLORS.changed, fill: COMPARISON_COLORS.changedFill },
  use: { line: '#6c3483', fill: '#e6d5ee' },
  missing: { line: COMPARISON_COLORS.removed, fill: COMPARISON_COLORS.removedFill }
}

const LABEL_PX = 13

/** The picture with the rooms marked over its plan; the picture itself when there are none. */
export function withRoomMarks(picture: Picture, marks: readonly RoomMark[]): Picture {
  if (marks.length === 0) return picture
  const mpp = picture.view.width / picture.width
  const nodes: SvgNode[] = []
  for (const mark of marks) {
    const colours = ROOM_MARK_COLORS[mark.kind]
    if (mark.polygon.length >= 3) {
      nodes.push(el('path', { 'data-part': `compare-${mark.kind}-room`, d: pathOf(mark.polygon), fill: colours.fill, 'fill-opacity': 0.75, stroke: colours.line, 'stroke-width': lengthText(2 * mpp), 'stroke-dasharray': `${lengthText(6 * mpp)} ${lengthText(4 * mpp)}` }))
    }
  }
  for (const mark of marks) {
    const width = mark.text.length * LABEL_PX * 0.56 + 10
    nodes.push(el('g', { 'data-part': `compare-${mark.kind}-label`, transform: `translate(${lengthText(mark.at.x)} ${lengthText(-mark.at.y)}) scale(${lengthText(mpp)})` }, [
      el('rect', { x: lengthText(-width / 2), y: 4 - LABEL_PX, width: lengthText(width), height: LABEL_PX + 6, fill: '#ffffff', opacity: 0.92, rx: 3 }),
      el('text', { x: 0, y: 4, 'text-anchor': 'middle', fill: ROOM_MARK_COLORS[mark.kind].line, 'font-family': PICTURE_FONT, 'font-size': LABEL_PX, 'font-weight': 'bold' }, [mark.text])
    ]))
  }
  return { ...picture, nodes: [...picture.nodes, ...nodes] }
}
