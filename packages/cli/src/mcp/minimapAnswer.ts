/**
 * VEW-109: `grid_view kind=plan look=minimap` and `look=bare`: one floor as a map for a program
 * to read (the viewer's `minimapPicture`), at a set number of pixels per metre, with the rooms
 * asked left out drawn as solid wall. Loaded only when one of those looks is asked for.
 */
import type { FloorPlan } from '@ongrid/floorplan/geometry'
import { limit } from '@ongrid/floorplan/geometry'
import { say, type Language } from '@ongrid/floorplan/messages'
import { minimapFrame, minimapPicture, type MinimapLookName } from '@ongrid/viewer/src/picture/minimap'
import { pictureToSvg } from '@ongrid/viewer/src/picture/planSvg'
import { pictureToPng } from '../draw/drawPlan'
import { pixelTransform } from '../draw/pictureTransform'
import type { PictureSize } from '../draw/views'
import { roomArg, ToolRefusal, type Answer, type AnswerImage } from './toolkit'

/** The plan arguments a map for a program does not take: it draws no marks, crops or sizes. */
const NOT_TAKEN = ['frame', 'dimensions', 'ids', 'crop', 'crop_box', 'margin', 'tile', 'hide', 'colour', 'key', 'highlight', 'marks', 'cut', 'toward', 'sun', 'with_site', 'width', 'aspect'] as const

const q = (text: string): string => JSON.stringify(text)
const metres = (n: number): string => String(Number(n.toFixed(3)))

/** The answer to a minimap or a bare map, shaped as every plan view's. */
export interface MinimapAnswer extends Answer {
  readonly image: AnswerImage
  readonly picture: { readonly svg: () => string; readonly bounds: { readonly minX: number; readonly minY: number; readonly maxX: number; readonly maxY: number }; readonly pixelToMetres: ReturnType<typeof pixelTransform> }
}

/**
 * The map of one floor (`floor`, else the plan's ground floor), checked first: one floor, none of
 * a drawing's other arguments, the rooms to leave out named in the plan, and a size that fits.
 */
export async function minimapAnswer(plan: FloorPlan, look: MinimapLookName, args: Record<string, unknown>, floor: string | undefined, allFloors: boolean, size: PictureSize | undefined, language: Language): Promise<MinimapAnswer> {
  if (allFloors) throw new ToolRefusal(say('en', 'view.minimap.allFloors', { look }))
  const stray = NOT_TAKEN.filter((key) => args[key] !== undefined)
  if (stray.length > 0) throw new ToolRefusal(say('en', 'view.minimap.not', { look, args: stray.join(', ') }))
  const asked = (args['leave_out'] as readonly unknown[] | undefined) ?? []
  // CMD-77: a room by its id, its stated number or its unique name.
  const leaveOut = [...new Set(asked.map((room) => roomArg(plan, room, 'leave_out')))]
  const px = (args['px_per_metre'] as number | undefined) ?? limit('minimapPxPerMetre')
  const scale = size?.scale ?? 1
  const most = limit('pictureLongestSide')
  const sized = minimapFrame(plan, { floor: floor ?? null, pxPerMetre: px })
  if (Math.max(sized.width, sized.height) * scale > most) {
    const fits = Math.floor((most / scale / Math.max(sized.frame.width, sized.frame.height)) * 10) / 10
    throw new ToolRefusal(say('en', 'view.minimap.tooLarge', { px: String(px), width: String(Math.round(sized.width * scale)), height: String(Math.round(sized.height * scale)), most: String(most), fits: String(fits) }))
  }
  const picture = minimapPicture(plan, { floor: floor ?? null, look, pxPerMetre: px, leaveOut })
  const shown = picture.floor
  const png = await pictureToPng(picture, { scale })
  const pixelToMetres = pixelTransform(picture, 'plan', { scale })
  const { view } = picture
  const width = Math.round(picture.width * scale)
  const height = Math.round(picture.height * scale)
  const lines = [
    say(language, look === 'minimap' ? 'view.minimap.drawn.minimap' : 'view.minimap.drawn.bare', { floor: q(shown), width: String(width), height: String(height), px: metres(px * scale) }),
    say(language, 'view.minimap.corner', { x: metres(view.x), y: metres(-view.y) }),
  ]
  if (picture.leftOut.length > 0) lines.push(say(language, 'view.minimap.leftOut', { rooms: picture.leftOut.map(q).join(', ') }))
  if (picture.hiddenOpenings.length > 0) lines.push(say(language, 'view.minimap.hidden', { openings: picture.hiddenOpenings.map(q).join(', ') }))
  const elsewhere = leaveOut.filter((id) => !picture.leftOut.includes(id))
  if (elsewhere.length > 0) lines.push(say(language, 'view.minimap.otherFloor', { floor: q(shown), rooms: elsewhere.map(q).join(', ') }))
  return {
    text: lines.join('\n'),
    // A room left out has no box: no part's box is given, so no id gives it away.
    data: { kind: 'plan', floor: shown, camera: null, view: null, pxPerMetre: px * scale, sills: [], ids: [], boxes: [] },
    image: { data: png, mimeType: 'image/png' },
    picture: {
      svg: () => pictureToSvg(picture, 1, { label: true }),
      bounds: { minX: view.x, minY: -(view.y + view.height), maxX: view.x + view.width, maxY: -view.y },
      pixelToMetres,
    },
  }
}
