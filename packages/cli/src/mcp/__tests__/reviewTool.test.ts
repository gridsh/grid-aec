/**
 * CMD-118: grid_review_notes raises, answers and lists numbered review notes beside the plan,
 * and never changes the plan.
 */
import { readFileSync } from 'fs'
import { join } from 'path'
import { afterEach, describe, expect, it } from 'vitest'
import { bench, type Bench } from './replay/harness'
import { twoBedFlat } from './replay/plans'

let b: Bench | undefined
afterEach(() => b?.close())

const call = (args: Record<string, unknown> = {}): ReturnType<Bench['call']> => b!.call('grid_review_notes', args)
const planText = (): string => readFileSync(join(b!.folder, 'plan.json'), 'utf8')

describe('grid_review_notes', () => {
  it('raises, answers and lists notes with who said what, and leaves the plan as it was', async () => {
    b = bench({ 'plan.json': twoBedFlat() })
    const before = planText()
    expect((await b.call('grid_mark_start', { who: 'lead' })).isError).toBe(false)
    const raised = await call({ raise: 'The hall is too narrow to turn', by: 'reviewer-2', about: ['hall'] })
    expect(raised.isError, raised.text).toBe(false)
    expect(raised.data).toMatchObject({ written: 'plan.review.json', raised: 1, counts: { open: 1, answered: 0, closed: 0 } })
    expect((raised.data!['notes'] as Record<string, unknown>[])[0]).toMatchObject({ number: 1, by: 'reviewer-2', about: ['hall'], raised_at: { marker: 'start' }, plan_changed: false })
    expect(raised.text).toContain('Raised note 1')
    await call({ raise: 'Keep the bath door', by: 'reviewer-3', about: ['door-bath'] })
    const answered = await call({ note: 1, reply: 'Widened', status: 'answered', by: 'lead' })
    expect(answered.isError, answered.text).toBe(false)
    expect(answered.text).toContain('it is answered')
    await call({ note: 2, status: 'closed', by: 'reviewer-3' })

    const listed = await call()
    expect(listed.isError, listed.text).toBe(false)
    expect(listed.text).toContain('0 open, 1 answered, 1 closed')
    expect((listed.data!['notes'] as { number: number }[]).map((n) => n.number)).toEqual([1])
    expect(listed.text).toContain('reviewer-2')
    expect(listed.text).toContain('lead')
    expect(listed.text).toContain('Widened')
    const all = await call({ show: 'all' })
    expect((all.data!['notes'] as { number: number }[]).map((n) => n.number)).toEqual([1, 2])
    const aboutBath = await call({ show: 'all', about: ['door-bath'] })
    expect((aboutBath.data!['notes'] as { number: number }[]).map((n) => n.number)).toEqual([2])
    expect(planText()).toBe(before)
  })

  it('says which parts changed after a change to the plan', async () => {
    b = bench({ 'plan.json': twoBedFlat() })
    await call({ raise: 'The hall is narrow', by: 'reviewer-2', about: ['hall'] })
    expect((await b.call('grid_rename_room', { room: 'hall', name: 'Entrance' })).isError).toBe(false)
    const listed = await call()
    const note = (listed.data!['notes'] as Record<string, unknown>[])[0]!
    expect(note['plan_changed']).toBe(true)
    expect(note['changed']).toEqual([{ kind: 'room', id: 'hall' }])
    expect(listed.text).toContain('changed since: room hall')
  })

  it('refuses an unknown part, an answer with no one named, and a reply with no note', async () => {
    b = bench({ 'plan.json': twoBedFlat() })
    const unknown = await call({ raise: 'A note', by: 'a', about: ['hal'] })
    expect(unknown.isError).toBe(true)
    expect(unknown.text).toContain('hal')
    expect((await call({ raise: 'A note' })).isError).toBe(true)
    expect((await call({ reply: 'Yes', by: 'a' })).isError).toBe(true)
    expect((await call({ note: 1, by: 'a', reply: 'Yes' })).text).toContain('no review notes yet')
  })
})
