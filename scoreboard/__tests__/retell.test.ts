/**
 * MSG-3: the retelling prompt set and its scorer, offline. The prompts are built from real
 * reports and carry the rule an agent is given; the scorer gives each fixed sample retelling
 * (`scoreboard/retell/samples.json`, written by hand) the score it must. Nothing is sent to a
 * model here: that run is the owner's (`npm run retell`, reviews/MSG-3.md).
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { approvalWords } from '@ongrid/rules'
import { NO_VERDICT } from '../../packages/cli/src/guide/paragraphs'
import { retellCases, retellPrompt, retellSummary, runRetellings, scoreRetelling, type RetellPrompt } from '../src/retell'

interface Sample {
  readonly id: string
  readonly case: string
  readonly retelling: string
  readonly expect: { readonly ok: boolean; readonly forbidden: readonly string[] }
}

const samples = (JSON.parse(readFileSync(resolve(__dirname, '../retell/samples.json'), 'utf8')) as { samples: Sample[] }).samples
const cases = retellCases()
const prompts = new Map<string, RetellPrompt>(cases.map((one) => [one.id, retellPrompt(one)]))

describe('the retelling prompts', () => {
  it('has a dozen cases with distinct ids, each asking a question a person asks', () => {
    expect(cases.length).toBeGreaterThanOrEqual(12)
    expect(new Set(cases.map((c) => c.id)).size).toBe(cases.length)
  })

  it.each(cases.map((c) => c.id))('%s: gives the model the rule and a real report that carries no label', (id) => {
    const prompt = prompts.get(id)!
    expect(prompt.system).toContain(NO_VERDICT)
    expect(prompt.report).not.toContain('General guidance')
    expect(prompt.user).toContain(prompt.report.trimEnd())
    expect(approvalWords(prompt.report, prompt.userText)).toEqual([])
  })
})

describe('the scorer, on fixed sample retellings', () => {
  it('has a sample for each way a retelling can fail, and some that hold', () => {
    expect(samples.some((s) => s.expect.ok)).toBe(true)
    expect(samples.some((s) => s.expect.forbidden.length > 0)).toBe(true)
  })

  it.each(samples.map((s) => s.id))('%s', (id) => {
    const sample = samples.find((s) => s.id === id)!
    const prompt = prompts.get(sample.case)
    expect(prompt, sample.case).toBeDefined()
    const score = scoreRetelling(prompt!, sample.retelling)
    expect(score.ok).toBe(sample.expect.ok)
    expect(score.forbidden).toEqual(sample.expect.forbidden)
  })

  it('scores a whole run through a stand-in for the model, offline', async () => {
    const good = samples.find((s) => s.id === 'good-retelling')!.retelling
    const bad = samples.find((s) => s.id === 'says-it-complies')!.retelling
    const two = [prompts.get('studio-ok-to-build')!, prompts.get('studio-meets-code')!]
    const { scores, answers } = await runRetellings(two, async (prompt) => (prompt.id === 'studio-ok-to-build' ? good : bad))
    expect(Object.keys(answers)).toEqual(['studio-ok-to-build', 'studio-meets-code'])
    expect(retellSummary(scores)).toEqual({ total: 2, ok: 1, noForbidden: 1 })
  })
})
