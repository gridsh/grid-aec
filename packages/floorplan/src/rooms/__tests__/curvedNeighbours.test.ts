/**
 * WRT-116: a room meeting a curved room's curve with a side that does not follow it is refused,
 * with the curved room's straight stretch and the polygon that shares the curved wall; rooms that
 * share the curve, or stand along the straight stretch, are written as before. WRT-117: a room
 * exactly as long as a rounded corner's straight stretch shares it; one just over is refused.
 * WRT-118: so does one beside a tight corner, a radius under twice the outside wall. WRT-119: and
 * one tighter than the outside wall is thick, where the curve's pieces are shorter than the wall.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan } from '../../types/floorplan'
import { validatePlan } from '../../geometry/validate'
import { compileRoomsText, type RoomsResult } from '../compile'

const HEAD = 'walls outside 0.3 inside 0.1\n'
const ROUNDED = `${HEAD}room hall "Hall" living polygon 0,0 6,0 6,6 0,6 corners round 1\n`
const CIRCLE = `${HEAD}room hall "Hall" living circle 6 at 0,0\n`

function refused(text: string): RoomsResult['problems'][number] {
  const result = compileRoomsText(text)
  expect(result.plan).toBeNull()
  const problem = result.problems.find((p) => p.code === 'rooms/beside-curve')
  expect(problem, JSON.stringify(result.problems)).toBeDefined()
  return problem!
}

/** Written, and checked with no fault the check would refuse. */
function writes(text: string): void {
  const result = compileRoomsText(text)
  expect(result.problems).toEqual([])
  const errors = validatePlan(parseFloorPlan(result.plan)).issues.filter((i) => i.severity === 'error')
  expect(errors).toEqual([])
}

/** The polygon the refusal offers, as a room line. */
function offered(message: string): string {
  const m = /'polygon ([^']+)'/.exec(message)
  expect(m).not.toBeNull()
  return `room shop "Shop" - polygon ${m![1]}\n`
}

describe('a room beside a curved room', () => {
  it('is refused east of a round room, and the polygon offered shares the curved wall', () => {
    const problem = refused(`${CIRCLE}room shop "Shop" - 3 x 4 east of hall align centre\n`)
    expect(problem.line).toBe(3)
    expect(problem.message).toContain("'shop'")
    expect(problem.message).toContain("'hall'")
    expect(problem.message).toContain('follows hall')
    writes(`${CIRCLE}${offered(problem.message)}`)
  })

  it('is refused beside a rounded corner past its straight stretch, with the whole stretch', () => {
    const problem = refused(`${ROUNDED}room shop "Shop" - 3 x 4 east of hall\n`)
    expect(problem.message).toContain('(6.00, 1.00) to (6.00, 5.00), 4.00 m')
    writes(`${ROUNDED}${offered(problem.message)}`)
    // Along the stretch as offered, it is written.
    writes(`${ROUNDED}room shop "Shop" - polygon 6.1,1 9.1,1 9.1,5 6.1,5\n`)
  })

  it('is refused however short its side against the curve, the floor past its ends held by no room', () => {
    refused(`${CIRCLE}room shop "Shop" - 3 x 2 east of hall align centre\n`)
  })

  it('is refused against a bowed side', () => {
    const problem = refused(`${HEAD}room hall "Hall" living 6 x 6 at 0,0\nwall hall east curve radius 4\nroom shop "Shop" - 3 x 6 east of hall\n`)
    expect(problem.line).toBe(4)
    writes(`${HEAD}room hall "Hall" living 6 x 6 at 0,0\nwall hall east curve radius 4\n${offered(problem.message)}`)
  })

  it('is written when the two share the curve (a band, wraps, follows), along a straight stretch, beside an apse, or with a third room between', () => {
    writes(`${CIRCLE}room ring "Ring" - band 3.1 to 6 from 0 sweep 180 at 0,0\n`)
    writes(`${CIRCLE}room foyer "Foyer" - wraps hall depth 3 from 0 sweep 180\n`)
    writes(`${CIRCLE}room shop "Shop" - polygon 3.1,2 follows hall 3.1,-2 6.1,-2 6.1,2\n`)
    writes(`${HEAD}room hall "Hall" living 6 x 4 at 0,0\nroom apse "Apse" - arc 180 east of hall\nroom side "Side" - 3 x 4 north of hall\n`)
    // A third room filling the floor the curve leaves: a foyer round an oval hall, cut by the stage behind it.
    const foyer = compileRoomsText(`room t6s "Hall" - oval 40 x 30 at 0,0\nroom stage "Stage" - polygon -8,15.1 8,15.1 8,40 -8,40\nroom foyer "Foyer" - wraps t6s depth 12\n`)
    expect(foyer.problems).toEqual([])
    // A room along a large rounded corner's straight stretch, its whole length.
    writes(`room atrium "Atrium" - polygon 0,0 20,0 20,12 0,12 corners round 3\nroom shop "Shop" retail 6 x 6 east of atrium align centre\n`)
    // A room under a band's straight end, past its inner curve.
    writes(`${HEAD}room ring "Ring" - band 3 to 6 from 0 sweep 180 at 0,0\nroom low "Low" - polygon 2,-0.1 7,-0.1 7,-3 2,-3\n`)
  })
})

/** A 6 x 6 hall with its corners rounded to `r`, under the walls line `walls`. */
const rounded = (r: number, walls = 'outside 0.3 inside 0.1'): string => `walls ${walls}\nroom hall "Hall" living polygon 0,0 6,0 6,6 0,6 corners round ${r}\n`

describe('a room exactly as long as a rounded corner\'s straight stretch (WRT-117)', () => {
  it('shares the stretch with a 1 m radius, placed by its centre or as the stretch offered', () => {
    writes(`${rounded(1)}room shop "Shop" - 3 x 4 east of hall align centre\n`)
    writes(`${rounded(1)}room shop "Shop" - polygon 6.1,1 9.1,1 9.1,5 6.1,5\n`)
    // Along the south side, under the hall.
    writes(`${rounded(1)}room low "Low" - polygon 1,-0.1 5,-0.1 5,-3 1,-3\n`)
  })

  it('shares it with a smaller or larger radius and with other outside walls', () => {
    writes(`${rounded(0.5)}room shop "Shop" - 3 x 5 east of hall align centre\n`)
    writes(`${rounded(2)}room shop "Shop" - 3 x 2 east of hall align centre\n`)
    writes(`${rounded(1, 'outside 0.5 inside 0.2')}room shop "Shop" - 3 x 4 east of hall align centre\n`)
    writes(`${rounded(1, 'outside 0.2 inside 0.1')}room shop "Shop" - 3 x 4 east of hall align centre\n`)
  })

  it('is refused just over the length, with the whole stretch to keep to', () => {
    const problem = refused(`${rounded(1)}room shop "Shop" - 3 x 4.01 east of hall align centre\n`)
    expect(problem.message).toContain('(6.00, 1.00) to (6.00, 5.00), 4.00 m')
    refused(`${rounded(0.5)}room shop "Shop" - 3 x 5.02 east of hall align centre\n`)
    refused(`${rounded(1)}room low "Low" - polygon 0.99,-0.1 5,-0.1 5,-3 0.99,-3\n`)
  })
})

/** A room along the east straight stretch of `rounded(r, walls)`, `past` metres longer than it. */
const eastOf = (r: number, past = 0): string => `room shop "Shop" - 3 x ${+(6 - 2 * r + past).toFixed(4)} east of hall align centre\n`
/** A room under the south straight stretch, `past` metres past its west end, the inside wall `gap` thick between. */
const southOf = (r: number, gap: number, past = 0): string => `room low "Low" - polygon ${+(r - past).toFixed(4)},-${gap} ${6 - r},-${gap} ${6 - r},-3 ${+(r - past).toFixed(4)},-3\n`

describe('a room exactly as long as a tight rounded corner\'s straight stretch (WRT-118)', () => {
  it('shares it with a radius just under and just over twice the outside wall', () => {
    for (const r of [0.59, 0.61]) {
      writes(`${rounded(r)}${eastOf(r)}`)
      writes(`${rounded(r)}${southOf(r, 0.1)}`)
      refused(`${rounded(r)}${eastOf(r, 0.01)}`)
      refused(`${rounded(r)}${southOf(r, 0.1, 0.01)}`)
    }
    for (const r of [0.99, 1.01]) {
      writes(`${rounded(r, 'outside 0.5 inside 0.2')}${eastOf(r)}`)
      refused(`${rounded(r, 'outside 0.5 inside 0.2')}${eastOf(r, 0.01)}`)
    }
  })

  it('shares it with a radius well under twice the outside wall, where the curve used to meet the wall between at an angle', () => {
    for (const r of [0.4, 0.35, 0.25, 0.1]) {
      writes(`${rounded(r)}${eastOf(r)}`)
      writes(`${rounded(r)}${southOf(r, 0.1)}`)
      refused(`${rounded(r)}${eastOf(r, 0.01)}`)
      refused(`${rounded(r)}${southOf(r, 0.1, 0.01)}`)
    }
    writes(`${rounded(0.5, 'outside 0.5 inside 0.2')}${eastOf(0.5)}`)
    writes(`${rounded(0.45, 'outside 0.5 inside 0.2')}${southOf(0.45, 0.2)}`)
    writes(`${rounded(0.4, 'outside 0.2 inside 0.1')}${eastOf(0.4)}`)
    writes(`${rounded(0.25, 'outside 0.2 inside 0.1')}${southOf(0.25, 0.1)}`)
    // Its curved wall once took the id of a piece of the curve left as it was (`rooms/duplicate-id`).
    writes(`${rounded(0.3, 'outside 0.2 inside 0.1')}${southOf(0.3, 0.1)}`)
  })
})

describe('a room exactly as long as a rounded corner\'s straight stretch, the radius at most the outside wall (WRT-119)', () => {
  it('shares it where the curve\'s pieces are shorter than the wall is thick, the curve one curved wall', () => {
    const cases: Array<[number, string, 'E' | 'S', number]> = [
      [0.05, 'outside 0.3 inside 0.1', 'E', 0.1],
      [0.3, 'outside 0.5 inside 0.2', 'E', 0.2],
      [0.3, 'outside 0.5 inside 0.2', 'S', 0.2],
      [0.2, 'outside 0.2 inside 0.1', 'E', 0.1],
      [0.2, 'outside 0.2 inside 0.1', 'S', 0.1],
    ]
    for (const [r, walls, side, gap] of cases) {
      const room = (past: number): string => (side === 'E' ? eastOf(r, past) : southOf(r, gap, past))
      writes(`${rounded(r, walls)}${room(0)}`)
      refused(`${rounded(r, walls)}${room(0.01)}`)
    }
    // Each corner's pieces are joined into one curved wall: no piece is left as a straight wall.
    const plan = parseFloorPlan(compileRoomsText(`${rounded(0.2, 'outside 0.2 inside 0.1')}${eastOf(0.2)}`).plan)
    const inCorner = (p: readonly number[]): boolean => p[0]! > 5.7 && p[0]! < 6.2 && p[1]! > 5.7
    const ne = plan.walls.filter((w) => inCorner(w.start) && inCorner(w.end))
    expect(ne).toHaveLength(1)
    expect(ne[0]!.arc).toBeDefined()
  })
})
