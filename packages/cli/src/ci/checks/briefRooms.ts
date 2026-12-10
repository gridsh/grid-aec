/**
 * QAR-22: every room the brief asks for is in the plan. A wish for a room by its name or its use
 * that the plan does not draw, or a count of rooms it draws fewer of, is `brief/room-missing`:
 * a wish the person must have fails, one they should have warns, and one to avoid is no room
 * asked for. The rooms are matched as the brief's own lines match them (`briefLines`).
 *
 * A brief beside the plan that cannot be read checks nothing: `brief/not-read` warns, with why.
 */
import { name, said, type Value } from '@ongrid/floorplan/messages'
import type { Brief, RoomWish } from '../../brief/brief'
import { briefLines } from '../../brief/lines'
import type { CiCheck, CiContext } from '../context'
import { finding, fixOf, words, type CiFinding } from '../finding'

/** How many rooms of the wish are drawn, and the fewest it asks for, when it asks for more. */
interface Short {
  readonly wish: RoomWish
  readonly asked: number
  readonly drawn: number
}

/** The wishes for rooms the plan draws fewer of than asked, in the brief's order. */
export function shortRooms(context: Pick<CiContext, 'plan'>, brief: Brief): Short[] {
  const asked = (wish: RoomWish): number => wish.count ?? wish.countAtLeast ?? 1
  const wanted = brief.rooms.map((wish, i) => ({ wish, i })).filter(({ wish }) => wish.level !== 'avoid')
  if (context.plan.rooms.length === 0) return wanted.map(({ wish }) => ({ wish, asked: asked(wish), drawn: 0 }))
  // Only the rooms are measured: the brief's other wishes are not this check's.
  const lines = briefLines(context.plan, { version: '1', rooms: brief.rooms, footprint: null, touch: [], figures: [], open: [] })
  const out: Short[] = []
  for (const { wish, i } of wanted) {
    const own = lines.filter((line) => line.where === `rooms[${i}]` && line.state === 'missed')
    const none = own.find((line) => line.wish === 'room' && line.parts.length === 0)
    if (none !== undefined) {
      out.push({ wish, asked: asked(wish), drawn: 0 })
      continue
    }
    const count = own.find((line) => line.wish === 'rooms')
    const drawn = count === undefined || count.drawn === null ? NaN : Number(count.drawn)
    const least = wish.count ?? wish.countAtLeast
    if (least !== null && Number.isFinite(drawn) && drawn < least) out.push({ wish, asked: least, drawn })
  }
  return out
}

const roomOf = (wish: RoomWish): Value => (wish.name !== null ? name(wish.name) : said('ci.brief.room.use', { use: name(wish.use ?? '') }))

export const briefRoomsCheck: CiCheck = {
  name: words('ci.check.briefRooms'),
  run(context) {
    const { brief, problem } = context.set.brief
    if (problem !== null) {
      return [
        finding({
          code: 'brief/not-read',
          severity: 'warn',
          where: [],
          about: words('ci.thing.brief'),
          found: problem,
          fits: words('ci.fits.read'),
          fix: fixOf('brief/not-read'),
        }),
      ]
    }
    if (brief === null) return []
    return shortRooms(context, brief).map(
      (short): CiFinding =>
        finding({
          code: 'brief/room-missing',
          severity: short.wish.level === 'must' ? 'fail' : 'warn',
          where: [],
          about: words('ci.thing.brief'),
          found: words('line.brief/room-missing.found', { room: roomOf(short.wish), asked: short.asked, drawn: short.drawn }),
          fits: words('ci.fits.asked', { room: roomOf(short.wish), asked: short.asked }),
          fix: fixOf('brief/room-missing'),
        })
    )
  },
}
