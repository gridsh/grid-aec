/**
 * CNT-59: what another tool calls a part (`identity`): the schema takes a GlobalId in IFC's form
 * or a UUID and refuses other text, and a UUID reads in IFC's 22-character form.
 */
import { describe, expect, it } from 'vitest'
import { safeParseFloorPlan } from '../../types/floorplan'
import { factsOffice } from '../../test-support/facts'

const WALL_GUID = '2O2Fr$t4X7Zf8NOew3FLOH'
const ROOM_UUID = '6b1f1d2e-8c4a-4e5f-9a7b-3c2d1e0f4a5b'

describe('the schema (CNT-59)', () => {
  it('takes a GlobalId in IFC form or a UUID, and refuses other text and a misspelt field', () => {
    const plan = factsOffice() as { walls: Record<string, unknown>[] }
    const withIdentity = (identity: unknown): unknown => ({ ...plan, walls: plan.walls.map((w, i) => (i === 0 ? { ...w, identity } : w)) })
    expect(safeParseFloorPlan(withIdentity({ guid: WALL_GUID }))).not.toBeNull()
    expect(safeParseFloorPlan(withIdentity({ guid: ROOM_UUID, name: 'Wall', tag: '1' }))).not.toBeNull()
    expect(safeParseFloorPlan(withIdentity({ guid: 'wall-1' }))).toBeNull()
    expect(safeParseFloorPlan(withIdentity({ guid: '4O2Fr$t4X7Zf8NOew3FLOH' }))).toBeNull()
    expect(safeParseFloorPlan(withIdentity({ gid: WALL_GUID }))).toBeNull()
  })
})
