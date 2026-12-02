/**
 * WRT-111: rooms and stands standing free inside a hall. A room standing in another away from its
 * walls is a zone of it; stands are laid out in numbered rows with aisles, each a zone of the hall,
 * counted per floor, and the hall's circulation is its floor less its zones.
 */
import { describe, expect, it } from 'vitest'
import { indexPlan } from '../../geometry/plan'
import { roomZones } from '../../geometry/zones'
import { parseFloorPlan, type FloorPlan } from '../../types/floorplan'
import { compileRoomsText, type RoomsResult } from '../compile'
import { roomsAnswer } from '../answer'
import { readRoomsText } from '../read'
import { patchRoomsText } from '../patch'

const head = ['walls outside 0.3 inside 0.15 height 4', 'room hall "Exhibition hall" - 30 x 20 at 0,0']

function written(lines: readonly string[]): { result: RoomsResult; plan: FloorPlan } {
  const result = compileRoomsText(lines.join('\n'))
  expect(result.problems).toEqual([])
  return { result, plan: parseFloorPlan(result.plan) }
}

function refused(lines: readonly string[]): string {
  const result = compileRoomsText(lines.join('\n'))
  expect(result.plan).toBeNull()
  return result.problems.map((p) => `${p.code}: ${p.message}`).join('\n')
}

describe('a room standing in another (WRT-111)', () => {
  it('is a zone of the hall, bounded by dividing lines of its own, and the hall stays one room', () => {
    const { result, plan } = written([...head, 'room b "Booth A1" - 3 x 3 in hall at 4,3 number "A1" type "booth"', 'door d1 in hall south, centred, 2 wide'])
    const zone = plan.rooms.find((r) => r.id === 'b')!
    expect(zone).toMatchObject({ name: 'Booth A1', partOf: 'hall', number: 'A1', roomType: 'booth', boundary: ['b-s', 'b-e', 'b-n', 'b-w'] })
    expect(plan.walls.filter((w) => w.virtual === true).map((w) => [w.id, w.start, w.end])).toEqual([
      ['b-s', [4, 3], [7, 3]],
      ['b-e', [7, 3], [7, 6]],
      ['b-n', [7, 6], [4, 6]],
      ['b-w', [4, 6], [4, 3]],
    ])
    expect(roomZones(indexPlan(plan)).zoneOf.get('b')).toBe('hall')
    expect(result.rooms.map((r) => r.id)).toEqual(['hall'])
    expect(result.warnings).toEqual([])
    expect(roomsAnswer(result, false).join('\n')).toContain('hall: 600.00 m² of floor, 9.00 m² of it in 1 zones (0 of them stands or booths), 591.00 m² left for circulation, the hall less its zones.')
  })

  it('lists the wall of the hall a side lies along, and runs its dividing lines on to that wall', () => {
    const { plan } = written([...head, 'room k "Kiosk" retail 3 x 2 in hall at 0,0'])
    expect(plan.rooms.find((r) => r.id === 'k')!.boundary).toEqual(['ext-south', 'k-e', 'k-n', 'ext-west'])
    expect(plan.walls.find((w) => w.id === 'k-e')).toMatchObject({ start: [3, -0.15], end: [3, 2] })
    expect(plan.walls.find((w) => w.id === 'k-n')).toMatchObject({ start: [3, 2], end: [-0.15, 2] })
  })
})

describe('stands in rows (WRT-111)', () => {
  it('numbers each row, letters the next row an aisle past it, counts them per floor and gives the circulation', () => {
    const { result, plan } = written([...head, 'stands 3x3 row A 6 east at 4,3 aisle 3 rows 2', 'room info "Information" - 4 x 2 in hall at 22,15'])
    const stands = plan.rooms.filter((r) => r.roomType === 'stand')
    expect(stands.map((r) => r.number)).toEqual(['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'B1', 'B2', 'B3', 'B4', 'B5', 'B6'])
    expect(stands.every((r) => r.partOf === 'hall')).toBe(true)
    // Stands back to back share their dividing line.
    expect(plan.rooms.find((r) => r.id === 'stand-a2')!.boundary).toEqual(['stand-a2-s', 'stand-a2-e', 'stand-a2-n', 'stand-a1-e'])
    expect(plan.walls.find((w) => w.id === 'stand-b1-s')).toMatchObject({ start: [4, 9], end: [7, 9] })
    expect(result.stands).toEqual({
      floors: [{ floor: 'ground', kind: 'stand', numbers: ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'B1', 'B2', 'B3', 'B4', 'B5', 'B6'] }],
      halls: [{ hall: 'hall', floor: 'ground', area: 600, zones: 13, stands: 12, zoneArea: 116, circulation: 484 }],
    })
    const answer = roomsAnswer(result, false).join('\n')
    expect(answer).toContain('ground: 12 stands, A1 to A6, B1 to B6.')
    expect(answer).toContain('hall: 600.00 m² of floor, 116.00 m² of it in 13 zones (12 of them stands or booths), 484.00 m² left for circulation, the hall less its zones.')
  })

  it('runs a row west or north with a gap, and finds its hall on another floor by the room that holds it', () => {
    const { result, plan } = written([
      'walls outside 0.3 inside 0.15 height 4',
      'floor ground',
      'room hall "Hall" - 30 x 20 at 0,0',
      'floor first level 1',
      'room hall "Upper hall" - 30 x 20 at 0,0',
      'booths 2x2 row C 3 west at 20,5 gap 1',
      'booths 2x2 row D1 2 north at 2,2 aisle 2 rows 2',
    ])
    const booths = plan.rooms.filter((r) => r.roomType === 'booth')
    expect(booths.map((r) => [r.id, r.partOf, r.floor])).toEqual([
      ['booth-c1', 'first-hall', 'first'],
      ['booth-c2', 'first-hall', 'first'],
      ['booth-c3', 'first-hall', 'first'],
      ['booth-d11', 'first-hall', 'first'],
      ['booth-d12', 'first-hall', 'first'],
      ['booth-d21', 'first-hall', 'first'],
      ['booth-d22', 'first-hall', 'first'],
    ])
    expect(plan.walls.find((w) => w.id === 'booth-c2-s')).toMatchObject({ start: [17, 5], end: [19, 5] })
    expect(plan.walls.find((w) => w.id === 'booth-d21-s')).toMatchObject({ start: [6, 2], end: [8, 2] })
    expect(roomsAnswer(result, false).join('\n')).toContain('first: 7 booths, C1 to C3, D11 to D12, D21 to D22.')
  })

  it('says a zone standing in a row\'s aisle, and an aisle that runs out of the hall', () => {
    const blocked = written([...head, 'stands 3x3 row A 6 east at 4,3 aisle 3', 'room kiosk "Kiosk" - 2 x 2 in hall at 6,7']).result
    expect(blocked.warnings).toEqual([{ code: 'rooms/aisle-blocked', line: 3, message: 'Line 3: the 3.00 m aisle in front of row A has kiosk standing in it.' }])
    const out = written([...head, 'stands 3x3 row A 6 east at 4,16 aisle 3']).result
    expect(out.warnings.map((w) => w.message)).toEqual(['Line 3: the 3.00 m aisle in front of row A runs out of room hall: there is less room in front of the row than the aisle it states.'])
  })
})

describe('what a zone refuses (WRT-111)', () => {
  it('refuses a hall not on the floor, a zone reaching out of it, overlapping zones and an id taken', () => {
    expect(refused([...head, 'room b "Booth" - 3 x 3 in foyer at 4,3'])).toContain("b stands in room 'foyer', which is not a room on floor ground")
    expect(refused([...head, 'room b "Booth" - 3 x 3 in hall at 28,3'])).toContain('b reaches 3.00 m² out of room hall')
    expect(refused([...head, 'stands 3x3 row A 2 east at 4,3', 'room b "Booth" - 3 x 3 in hall at 5,3'])).toContain('b shares 6.00 m² of floor with stand-a1')
    expect(refused([...head, 'room ext-south "Booth" - 3 x 3 in hall at 4,3'])).toContain("the id ext-south is another part's already")
    expect(refused([...head, 'stands 3x3 row A 2 east at 40,3'])).toContain('stand-a1 stands in no room of floor ground that holds it whole')
  })

  it("refuses a stands line's words it does not know and rows with no aisle", () => {
    expect(refused([...head, 'stands 3x3 row A 2 east at 4,3 rows 2'])).toContain("2 rows of stands stand an aisle apart: write 'aisle <width>'")
    expect(refused([...head, 'stands 3x3 row A two east at 4,3'])).toContain("'two' is no count")
    expect(refused([...head, 'stands 3x3 row A 2 east at 4,3 colour red'])).toContain("'colour' is not read here")
    expect(refused([...head, 'stands 3x3 row Aa 2 east at 4,3 aisle 2 rows 2'])).toContain("the rows after row 'Aa' are lettered on")
  })
})

describe('the read-back (WRT-111)', () => {
  it('gives a zone standing free back as its own room line, and the text writes the same plan', () => {
    const { plan } = written([...head, 'stands 3x3 row A 2 east at 4,3 aisle 3', 'room k "Kiosk" retail 3 x 2 in hall at 0,0'])
    const back = readRoomsText(plan)
    expect(back.rawFloors).toEqual([])
    expect(back.text).toContain('room stand-a1 "Stand A1" - 3 x 3 in hall at 4,3 number "A1" type "stand"')
    expect(back.text).toContain('room k "Kiosk" retail 3 x 2 in hall at 0,0')
    const again = written([back.text])
    expect(again.plan.rooms).toEqual(plan.rooms)
    expect(again.plan.walls).toEqual(plan.walls)
  })
})

describe('a stands line changed a line at a time (WRT-111)', () => {
  it('is keyed by its row, so a patch puts the row given in place of the row there', () => {
    const text = [...head, 'stands 3x3 row A 6 east at 4,3 aisle 3', 'stands 3x3 row C 4 east at 4,12'].join('\n')
    const patched = patchRoomsText(text, 'stands 3x3 row A 4 east at 4,3 aisle 3', 'patch')
    expect(patched.text).toContain('stands 3x3 row A 4 east at 4,3 aisle 3')
    expect(patched.text).not.toContain('row A 6')
    expect(patched.text).toContain('stands 3x3 row C 4 east at 4,12')
  })
})
