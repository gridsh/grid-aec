/**
 * CMD-117: door approaches, corridors with their doors open and doors in series, as
 * `grid_measure what=access` gives them.
 *
 * - A 1.2 m hall with a 0.5 m door swinging into it from each side, opposite each other, measures
 *   1.2 m with both shut, 0.7 m with either open and 0.2 m with both; a door swinging away from it
 *   is not opened in it, and a door that states no swing is said to be not known.
 * - Each face of a door gives the depth of clear floor straight out from it and the run beside its
 *   latch edge to the next wall, said "at least" past `doorApproachReach`; the face it swings
 *   towards is the pull side.
 * - Two doors facing each other across a 1.4 m lobby measure 1.4 m between faces, and 0.5 m with
 *   the 0.9 m leaf that swings into the lobby open; a face outside is not measured.
 */
import { describe, expect, it } from 'vitest'
import { compileRoomsText } from '@ongrid/floorplan/rooms'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { accessAnswer, type AccessData } from '../access'
import { surveyPlan } from '../survey'

const L = (m: number): string => `${m.toFixed(2)} m`

const written = (text: string): FloorPlan => {
  const result = compileRoomsText(text)
  expect(result.problems).toEqual([])
  return result.plan as unknown as FloorPlan
}

const measured = (text: string): { text: string; data: AccessData } => {
  const found = accessAnswer(surveyPlan(written(text)), { yours: [], code: () => null }, L, null)
  return { text: found.lines.join('\n'), data: found.data }
}

const HALL = `walls outside 0.3 inside 0.1 height 2.6
room living "Living" living 4 x 10
room hall "Hall" corridor 1.2 x 10 east of living
room bed "Bed" bedroom 4 x 10 east of hall
door d1 between hall and living, 3 from south, 0.5 wide, opens into hall, hinged south
door d2 between hall and bed, 3 from south, 0.5 wide, opens into hall, hinged south
door d3 between hall and bed, 7 from south, 0.9 wide, opens into bed, hinged south
door d4 between hall and living, 7 from south, 0.9 wide, no-swing`

const LOBBY = `walls outside 0.3 inside 0.1 height 2.6
room lobby "Lobby" foyer 2 x 1.4
room hall "Hall" corridor 2 x 3 north of lobby
door a in lobby south, 0.2 from west, 0.9 wide, opens in, hinged west
door b between lobby and hall, 0.2 from west, 0.9 wide, opens into hall, hinged west`

describe('a corridor with its doors open (CMD-117)', () => {
  it('measures the hall with each door that swings into it open, and both at once', () => {
    const { text, data } = measured(HALL)
    expect(data.corridorsOpen).toHaveLength(1)
    const hall = data.corridorsOpen[0]!
    expect(hall.room).toBe('hall')
    expect(hall.shut).toBeCloseTo(1.2, 6)
    // d3 swings into the bedroom, away from the hall: it is not opened in it.
    expect(hall.doors.map((d) => d.door)).toEqual(['d1', 'd2'])
    for (const d of hall.doors) expect(d.narrowest).toBeCloseTo(0.7, 6)
    expect(hall.allOpen!.narrowest).toBeCloseTo(0.2, 6)
    expect(hall.unknown).toEqual(['d4'])
    expect(text).toMatch(/"Hall": 1\.20 m with every door shut; with door "d1" open, 0\.70 m at \([^)]+\); with door "d2" open, 0\.70 m at \([^)]+\); with the 2 open at once, 0\.20 m at \([^)]+\); Grid cannot tell whether "d4" swings into it: the plan states no swing\./)
  })

  it('leaves the corridor as it is when no door swings into it', () => {
    const { data } = measured(HALL.split('\n').filter((l) => !/^door d[124]/.test(l)).join('\n'))
    expect(data.corridorsOpen).toEqual([])
    expect(data.corridors[0]!.narrowest).toBeCloseTo(1.2, 6)
  })
})

describe('a door\'s approaches (CMD-117)', () => {
  it('gives each face its clear depth and the run beside its latch edge, the face it swings to the pull side', () => {
    const { text, data } = measured(LOBBY)
    const b = data.approaches.find((d) => d.door === 'b')!
    expect(b.swing).toBe('stated')
    const [lobby, hall] = b.faces[0].room === 'lobby' ? b.faces : [b.faces[1], b.faces[0]]
    expect(lobby.side).toBe('push')
    expect(lobby.depth).toBeCloseTo(1.4, 6)
    expect(lobby.depthAtLeast).toBe(false)
    // Hung from the west jamb, 0.2 m from the west wall: its latch edge is 0.9 m from the east wall.
    expect(lobby.latch).toBeCloseTo(0.9, 6)
    expect(hall.side).toBe('pull')
    expect(hall.depthAtLeast).toBe(true)
    expect(hall.latch).toBeCloseTo(0.9, 6)
    expect(text).toContain('door "b": ')
    expect(text).toMatch(/push side in "Lobby": 1\.40 m deep, 0\.90 m beside the latch edge/)
    expect(text).toMatch(/pull side in "Hall": at least 1\.50 m deep, 0\.90 m beside the latch edge/)
    // The entrance's outside face is not measured: the plan holds no floor there.
    const a = data.approaches.find((d) => d.door === 'a')!
    expect(a.faces.find((f) => f.room === 'outside')!.depth).toBeNull()
    expect(text).toMatch(/door "a": [^\n]*push side outside: not measured, as the plan holds no floor there/)
  })

  it('says it cannot tell the pull side of a door that states no swing', () => {
    const { text, data } = measured(HALL)
    const d4 = data.approaches.find((d) => d.door === 'd4')!
    expect(d4.swing).toBe('not-stated')
    expect(d4.faces.map((f) => [f.side, f.latch])).toEqual([[null, null], [null, null]])
    expect(text).toMatch(/door "d4": the face in "Living": at least 1\.50 m deep; the face in "Hall": 1\.20 m deep; Grid cannot tell which is the pull side/)
  })
})

describe('doors in series (CMD-117)', () => {
  it('measures the depth between two doors facing each other across the lobby, less the leaf that swings into it', () => {
    const { text, data } = measured(LOBBY)
    expect(data.inSeries).toHaveLength(1)
    const pair = data.inSeries[0]!
    expect(pair.room).toBe('lobby')
    expect([...pair.doors].sort()).toEqual(['a', 'b'])
    expect(pair.depth).toBeCloseTo(1.4, 6)
    expect(pair.swingIn).toEqual(['a'])
    expect(pair.clear).toBeCloseTo(0.5, 6)
    expect(text).toMatch(/across "Lobby": 1\.40 m between their faces, 0\.50 m with the leaf of door "a" open\./)
  })

  it('says only the depth when a door of the pair states no swing', () => {
    const { data } = measured(HALL)
    const pair = data.inSeries.find((p) => p.doors.includes('d4'))!
    expect(pair.depth).toBeCloseTo(1.2, 6)
    expect(pair.clear).toBeNull()
    expect(pair.unknown).toEqual(['d4'])
  })
})
