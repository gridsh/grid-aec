/**
 * ARE-121: `grid_measure what=sight`'s branch: the place looked from (`from` or `room`, or `x`
 * and `y` with `floor`) and the targets (`targets`: ids, or an item kind standing for every item
 * of it on the floor) read from the call, the measure (`quantities/sight.ts`) and its picture: the
 * floor seen shaded, each target room coloured by how much of it is seen, and the walls, doors and
 * windows that hide a target picked out.
 */
import { isItemKind, planFloors } from '@ongrid/floorplan/geometry'
import { english, said } from '@ongrid/floorplan/messages'
import type { Display } from '@ongrid/floorplan/types/units'
import { HIGHLIGHT_COLOUR } from '@ongrid/viewer/src/picture/look'
import { SHADE_COLOUR } from '@ongrid/viewer/src/picture/scene'
import { planView } from '../draw/views'
import { roomAtPoint } from '../quantities/farthest'
import { SIGHT_RULE, SightRefused, sightAnswer, type SightAsk, type SightStatus } from '../quantities/sight'
import type { Survey } from '../quantities/survey'
import { lengthText } from '../quantities/units'
import { floorArg, thingArg, ToolRefusal, type Answer } from './toolkit'

/** The colours a target room is drawn in by how much of it is seen. */
const STATUS_COLOURS: Readonly<Record<SightStatus, string>> = { full: '#2ca02c', part: '#ff7f0e', none: '#d62728' }

const refused = (key: Parameters<typeof said>[0], values?: Parameters<typeof said>[1]): ToolRefusal => new ToolRefusal(english(said(key, values)))

/** What `what=sight` was asked, read from the call's arguments. */
function sightAsk(survey: Survey, args: Readonly<Record<string, unknown>>, units: Display): SightAsk {
  const { plan } = survey
  if (args['from'] !== undefined && args['room'] !== undefined && args['from'] !== args['room']) throw refused('sight.refused.twoSources')
  const from = args['from'] ?? args['room']
  const hasPoint = args['x'] !== undefined || args['y'] !== undefined
  if (hasPoint && from !== undefined) throw refused('sight.refused.twoSources')
  if (!hasPoint && from === undefined) throw refused('sight.refused.noSource')
  if (hasPoint && (args['x'] === undefined || args['y'] === undefined)) throw refused('sight.refused.noSource')
  const targets = ((args['targets'] as readonly string[] | undefined) ?? []).map((entry) => {
    const own = [...plan.rooms.map((r) => r.id), ...(plan.items ?? []).map((i) => i.id)].includes(entry)
    if (!own && isItemKind(entry)) return { kind: 'kind' as const, word: entry }
    const thing = thingArg(plan, entry, 'targets')
    if (thing.kind !== 'room' && thing.kind !== 'item') throw refused('sight.refused.target', { kind: said(`sight.notPlace.${thing.kind}`) })
    return { kind: thing.kind, id: thing.id }
  })
  const floorAsked = floorArg(plan, args['floor'])
  if (from !== undefined) {
    const thing = thingArg(plan, from, 'from')
    if (thing.kind !== 'room' && thing.kind !== 'item') throw refused('sight.refused.from', { kind: said(`sight.notPlace.${thing.kind}`) })
    return { from: { kind: thing.kind, id: thing.id }, targets }
  }
  const point = { x: args['x'] as number, y: args['y'] as number }
  let floor = floorAsked
  if (floor === undefined) {
    const under = roomAtPoint(survey, point)
    if ('room' in under) floor = under.room.facts.floor
    else if (planFloors(plan).length === 1) floor = planFloors(plan)[0]!.id
    else throw refused('sight.refused.pointFloor', { x: lengthText(point.x, units), y: lengthText(point.y, units) })
  }
  return { point, floor, targets }
}

/** `grid_measure what=sight`'s answer, with its picture. */
export async function sightToolAnswer(survey: Survey, args: Readonly<Record<string, unknown>>, units: Display): Promise<Answer> {
  let found: ReturnType<typeof sightAnswer>
  try {
    found = sightAnswer(survey, sightAsk(survey, args, units), units)
  } catch (error) {
    if (error instanceof SightRefused) throw new ToolRefusal(error.message)
    throw error
  }
  const paint = new Map<string, string>()
  for (const [id, status] of found.rooms) paint.set(id, STATUS_COLOURS[status])
  for (const id of found.blockers) paint.set(id, HIGHLIGHT_COLOUR)
  const statuses = new Set(found.rooms.values())
  const paintKey = [
    { colour: SHADE_COLOUR, words: english(said('sight.key.seen')) },
    ...(['full', 'part', 'none'] as const).filter((s) => statuses.has(s)).map((s) => ({ colour: STATUS_COLOURS[s], words: english(said(`sight.key.${s}`)) })),
    ...(found.blockers.length === 0 ? [] : [{ colour: HIGHLIGHT_COLOUR, words: english(said('sight.key.blocker')) }]),
  ]
  const view = await planView(survey.plan, { floor: found.floor, look: 'working', dimensions: false, show: { shade: found.seen, paint, paintKey } })
  const picture = english(said(found.roomTargets ? 'sight.picture' : 'sight.picture.plain', { source: found.source, points: found.picturePoints }))
  return {
    text: [...found.lines, picture, SIGHT_RULE].join('\n'),
    data: { what: 'sight', answer: found.data, rule: SIGHT_RULE },
    image: { data: view.png, mimeType: 'image/png' },
  }
}
