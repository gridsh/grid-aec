/**
 * CMD-129: `grid_schedule of=homes`'s answer: every home counted once (`countHomes`), by kind,
 * layout, type and building, with its net and living area, as text, data or CSV.
 */
import { planFloors } from '@ongrid/floorplan/geometry'
import { english, said, type Speaker } from '@ongrid/floorplan/messages'
import type { Display } from '@ongrid/floorplan/types/units'
import { countHomes, type CountedHome, type HomeKind } from '../quantities/homeCount'
import type { Survey } from '../quantities/survey'
import { areaText, csv, sqFt } from '../quantities/units'
import { listSchema, NULLABLE_NUMBER, NULLABLE_STRING, NUMBER, objectSchema, STRING, type Answer } from './toolkit'

const q = (text: string): string => JSON.stringify(text)

/** The rule every home figure follows, in Grid's words. */
export const HOMES_RULE = english(said('tool.schedule.homes.rule'))

const HOME_ROW = objectSchema({
  number: NUMBER, flat: NULLABLE_STRING, name: NULLABLE_STRING, firstRoom: STRING, kind: STRING, bedrooms: NUMBER, type: NULLABLE_STRING, typeName: NULLABLE_STRING,
  building: NULLABLE_STRING, buildingName: NULLABLE_STRING, floors: listSchema(STRING), rooms: listSchema(STRING), added: listSchema(STRING), net: NUMBER, living: NUMBER,
}, ['number', 'flat', 'name', 'kind', 'bedrooms', 'building', 'floors', 'rooms', 'added', 'net', 'living'])

/** of=homes's data, one of grid_schedule's output variants. */
export const HOMES_SCHEDULE_OUTPUT = objectSchema({
  rows: listSchema(HOME_ROW),
  groups: listSchema(objectSchema({ kind: STRING, bedrooms: NUMBER, type: NULLABLE_STRING, typeName: NULLABLE_STRING, building: NULLABLE_STRING, buildingName: NULLABLE_STRING, homes: NUMBER, net: NUMBER, living: NUMBER, netEach: NUMBER, livingEach: NULLABLE_NUMBER })),
  byKind: listSchema(objectSchema({ kind: STRING, homes: NUMBER, share: NUMBER })),
  byLayout: listSchema(objectSchema({ bedrooms: NUMBER, homes: NUMBER, share: NUMBER })),
  stated: NUMBER,
  loose: listSchema(STRING),
  total: objectSchema({ homes: NUMBER, net: NUMBER, living: NUMBER }),
  rule: STRING,
}, ['rows', 'groups', 'byKind', 'byLayout', 'stated', 'loose', 'total', 'rule'])

export function homesScheduleAnswer(survey: Survey, units: Display, asCsv: boolean, s: Speaker): Answer {
  const count = countHomes(survey)
  const rows = count.homes.map((h, i) => ({ number: i + 1, ...h }))
  const data = { rows, groups: count.groups, byKind: count.byKind, byLayout: count.byLayout, stated: count.stated, loose: count.loose, total: count.total, rule: HOMES_RULE }
  const floorNames = new Map(planFloors(survey.plan).map((f) => [f.id, f.name ?? f.id] as const))
  const roomNames = new Map(survey.plan.rooms.map((r) => [r.id, r.name.trim() === '' ? r.id : r.name] as const))
  const room = (id: string): string => q(roomNames.get(id) ?? id)
  const kind = (k: HomeKind): string => s.say(`tool.schedule.homes.kind.${k}`)
  const layout = (bedrooms: number): string => (bedrooms === 0 ? s.say('tool.schedule.homes.studio') : s.say('tool.schedule.homes.layout', { bedrooms }))
  const nameOf = (h: CountedHome): string => (h.name === null ? s.say('tool.schedule.homes.unnamed', { room: room(h.firstRoom) }) : q(h.name))
  if (asCsv) {
    const cells = rows.map((r) => [r.number, r.flat ?? '', r.name ?? '', r.kind, r.bedrooms, r.typeName ?? '', r.buildingName ?? '', r.floors.map((f) => floorNames.get(f) ?? f).join('; '), r.rooms.length, r.added.join('; '), r.net, sqFt(r.net), r.living, sqFt(r.living)])
    return { text: csv(['number', 'flat', 'name', 'kind', 'bedrooms', 'type', 'building', 'floors', 'rooms', 'counted with it', 'net m2', 'net sq ft', 'living m2', 'living sq ft'], cells), data }
  }
  const lines: string[] = []
  if (rows.length === 0) lines.push(s.say('tool.schedule.homes.none'))
  else {
    lines.push(s.say('tool.schedule.homes.all', { count: count.total.homes, net: areaText(count.total.net, units), living: areaText(count.total.living, units) }))
    lines.push(s.say('tool.schedule.homes.byKind', { kinds: count.byKind.map((k) => `${kind(k.kind)} ${k.homes}`).join(', ') }))
    lines.push(s.say('tool.schedule.homes.byLayout', { layouts: count.byLayout.map((l) => `${layout(l.bedrooms)} ${l.homes} (${s.figure(`${(l.share * 100).toFixed(1)}%`)})`).join(', ') }))
    lines.push(s.say('tool.schedule.homes.groups'))
    for (const g of count.groups) {
      lines.push(`  ${s.say('tool.schedule.homes.group', {
        count: g.homes,
        kind: kind(g.kind),
        layout: layout(g.bedrooms),
        type: g.typeName === null ? '' : s.say('tool.schedule.homes.type', { type: q(g.typeName) }),
        building: g.buildingName === null ? '' : s.say('tool.schedule.homes.building', { building: q(g.buildingName) }),
        net: areaText(g.net, units),
        living: areaText(g.living, units),
        each: areaText(g.netEach, units),
      })}`)
    }
    lines.push(s.say('tool.schedule.homes.list'))
    for (const r of rows) {
      lines.push(`  ${s.say('tool.schedule.homes.row', {
        number: r.number,
        name: nameOf(r),
        kind: kind(r.kind),
        layout: layout(r.bedrooms),
        type: r.typeName === null ? '' : s.say('tool.schedule.homes.type', { type: q(r.typeName) }),
        building: r.buildingName === null ? '' : s.say('tool.schedule.homes.building', { building: q(r.buildingName) }),
        floors: r.floors.map((f) => q(floorNames.get(f) ?? f)).join(', '),
        net: areaText(r.net, units),
        living: areaText(r.living, units),
      })}${r.added.length === 0 ? '' : s.say('tool.schedule.homes.added', { rooms: r.added.map(room).join(', ') })}`)
    }
  }
  if (count.stated > 0) lines.push(s.say('tool.schedule.homes.stated', { count: count.stated }))
  if (count.loose.length > 0) lines.push(s.say('tool.schedule.homes.loose', { rooms: count.loose.map(room).join(', ') }))
  lines.push(s.text(HOMES_RULE))
  return { text: lines.join('\n'), data }
}
