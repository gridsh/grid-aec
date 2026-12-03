/**
 * CMD-94: two rooms that state one number are a note, worth a look; a zone is left out.
 */
import { describe, expect, it } from 'vitest'
import type { FloorPlan, Room } from '../plan'
import { roomNumberIssues } from '../numberTwice'

const room = (id: string, extra: Partial<Room> = {}): Room => ({ id, name: id, boundary: [], ...extra })
const plan = (rooms: Room[]): FloorPlan => ({ version: '1', units: 'm', walls: [], openings: [], rooms })

describe('roomNumberIssues', () => {
  it('notes each room after the first that states a number, whatever its capitals and spaces', () => {
    const issues = roomNumberIssues(plan([room('a', { number: '2.01' }), room('b', { number: ' 2.01 ' }), room('c', { number: '2.02' }), room('d', { number: '2.01A' }), room('e', { number: '2.01a' })]))
    expect(issues.map((i) => [i.id, i.code, i.severity])).toEqual([['b', 'room/number-twice', 'warning'], ['e', 'room/number-twice', 'warning']])
    expect(issues[0]!.message).toBe('Room "b" states number "2.01", which room "a" states too')
  })

  it('leaves out a zone, whose number is its room\'s, and rooms with no number', () => {
    expect(roomNumberIssues(plan([room('a', { number: '1' }), room('z', { number: '1', partOf: 'a' }), room('b'), room('c')]))).toEqual([])
  })
})
