/**
 * CMD-78: `grid_schedule of=openings compare=…`, the openings existing against proposed. It reads
 * what `compare` names (the plan's own state before its work, a version Grid keeps, or another
 * plan file in the project), sets it against the plan now (`quantities/openingChanges.ts`) and
 * words the rows and totals in the speaker's language, or writes them as CSV.
 */
import path from 'path'
import { planHasPhases, type FloorPlan } from '@ongrid/floorplan/geometry'
import { name, say, type MessageKey, type Speaker } from '@ongrid/floorplan/messages'
import type { Display } from '@ongrid/floorplan/types/units'
import { loadPlan, loadPlanText } from '../command/plan'
import type { Project } from '../fs/projectFiles'
import { openingChangesBetween, openingChangesByPhase, openingChangesCsv, type OpeningChanges, type OpeningChangeTotal, type OpeningState } from '../quantities/openingChanges'
import { areaText, lengthText } from '../quantities/units'
import { GitUnread } from '../versions/git'
import { MARKER_NAME, MarkerRefused, readMarkers } from '../versions/markers'
import { namedVersion, VersionRefused } from '../versions/named'
import { asRefusal, planFileOf, projectOf, ToolRefusal, type Answer, type ToolContext } from './toolkit'

/** What `compare` named, as the answer says it. */
export type ComparedWith =
  | { readonly kind: 'phase' }
  | { readonly kind: 'marker' | 'version' | 'file'; readonly name: string }

/** The earlier version `compare` names: a marker or version first, else a plan file in the project. */
function earlierPlan(project: Project, file: string, compare: string): { plan: FloorPlan; with: ComparedWith } {
  try {
    if (MARKER_NAME.test(compare)) {
      try {
        const named = namedVersion(project, file, compare)
        const loaded = loadPlanText(project, file, named.text, file)
        const marker = readMarkers(project, file).some((m) => m.name === compare)
        return { plan: loaded.plan, with: { kind: marker ? 'marker' : 'version', name: compare } }
      } catch (error) {
        if (!(error instanceof VersionRefused) || (!/\.json$/i.test(compare) && !project.exists(compare))) throw error
      }
    }
    return { plan: loadPlan(project, compare).plan, with: { kind: 'file', name: compare } }
  } catch (error) {
    if (error instanceof MarkerRefused || error instanceof GitUnread) throw new ToolRefusal(error.message)
    throw asRefusal(error)
  }
}

/** The openings of `stated`, the plan now as written, against what `compare` names. */
export function comparedOpenings(context: ToolContext, plan: unknown, stated: FloorPlan, compare: string, floors?: readonly string[]): { changes: OpeningChanges; with: ComparedWith; file: string } {
  const project = projectOf(context)
  const file = planFileOf(project, plan)
  if (compare === 'phase') {
    if (!planHasPhases(stated)) throw new ToolRefusal(say('en', 'tool.schedule.change.noPhases'))
    return { changes: openingChangesByPhase(stated, floors), with: { kind: 'phase' }, file }
  }
  const earlier = earlierPlan(project, file, compare)
  return { changes: openingChangesBetween(earlier.plan, stated, floors), with: earlier.with, file }
}

/** The answer: one line per opening, the totals by face, by room and in all, the statuses and the rule. */
export function openingChangeAnswer(changes: OpeningChanges, compared: ComparedWith, file: string, floor: string | undefined, units: Display, asCsv: boolean, s: Speaker): Answer {
  const data = { compare: compared, rows: changes.rows, faces: changes.faces, rooms: changes.rooms, total: changes.total, counts: changes.counts, rule: changes.rule }
  if (asCsv) return { text: openingChangesCsv(changes, units), data }
  const A = (m2: number): string => areaText(m2, units)
  const signed = (m2: number): string => (m2 > 0 ? `+${A(m2)}` : m2 < 0 ? `−${A(-m2)}` : A(0))
  const faceWord = (face: string): string => (face === 'inside' ? s.say('schedule.change.inside') : s.say(`describe.way.${face}` as MessageKey))
  const side = (one: OpeningState | null, type: string): string => {
    if (one === null) return s.say('schedule.change.none')
    const sill = type === 'window' ? s.say('tool.schedule.sill', { sill: lengthText(one.sill, units, 'height') }) : ''
    const size = `${s.say('tool.schedule.size', { width: lengthText(one.width, units), height: lengthText(one.height, units) })}${sill}`
    return one.blocked ? s.say('schedule.change.blockedUp', { size }) : size
  }
  const outside = (what: string): string => (what === 'outside' && s.language !== 'en' ? s.say('tool.schedule.outside') : what)
  const against = compared.kind === 'phase' ? s.say('tool.schedule.change.against.phase') : s.say(`tool.schedule.change.against.${compared.kind}`, { name: name(compared.name) })
  const lines = [s.say('tool.schedule.change.heading', { against, plan: name(path.basename(file)) })]
  for (const r of changes.rows) {
    lines.push(s.say('tool.schedule.change.row', {
      number: String(r.number), mark: r.mark, type: s.say(`tool.schedule.type.${r.type}`), id: name(r.id), floor: name(r.floorName),
      face: `, ${r.face === 'inside' ? faceWord('inside') : s.say('schedule.change.face', { face: faceWord(r.face) })}`,
      between: `${outside(r.between[0])} ↔ ${outside(r.between[1])}`,
      existing: side(r.existing, r.type), proposed: side(r.proposed, r.type), before: A(r.existing?.area ?? 0), after: A(r.proposed?.area ?? 0), change: signed(r.change),
      status: s.say(`schedule.change.status.${r.status}`),
    }))
  }
  if (changes.rows.length === 0) lines.push(s.say(floor === undefined ? 'tool.schedule.change.noneThere' : 'tool.schedule.change.noneOnFloor'))
  const count = (n: number): string => s.say(n === 1 ? 'tool.schedule.change.count.one' : 'tool.schedule.change.count', { count: n })
  const total = (what: string, t: OpeningChangeTotal): string => s.say('tool.schedule.change.total', { what, openings: count(t.openings), before: A(t.before), after: A(t.after), change: signed(t.change) })
  if (changes.faces.length > 0) lines.push(s.say('tool.schedule.change.byFace'), ...changes.faces.map((t) => total(faceWord(t.key), t)))
  if (changes.rooms.length > 0) lines.push(s.say('tool.schedule.change.byRoom'), ...changes.rooms.map((t) => total(JSON.stringify(t.name), t)))
  const t = changes.total
  lines.push(s.say('tool.schedule.change.all', { openings: count(t.openings), before: A(t.before), after: A(t.after), change: signed(t.change) }))
  const statuses = Object.entries(changes.counts).filter(([, n]) => n > 0).map(([status, n]) => s.say('tool.schedule.change.statusCount', { count: n, status: s.say(`schedule.change.status.${status}` as MessageKey) }))
  if (statuses.length > 0) lines.push(s.say('tool.schedule.change.statuses', { counts: statuses.join(s.say('join.comma')) }))
  lines.push(s.text(changes.rule))
  return { text: lines.join('\n'), data }
}
