import { describe, expect, it } from 'vitest'
import type { FloorPlan } from '@ongrid/floorplan/geometry'
import { LIMITS, RULES as PLAN_RULES } from '@ongrid/floorplan/geometry'
import { RULES, checkLocalRules } from '..'

const empty = (): FloorPlan => ({ version: '1', units: 'm', walls: [], rooms: [], openings: [] })

describe('the rules', () => {
  it('each have an id, a title and a source', () => {
    expect(RULES.length).toBeGreaterThan(0)
    for (const rule of RULES) {
      expect(rule.id).toMatch(/^[a-z]+(-[a-z]+)*$/)
      expect(rule.title.trim()).not.toBe('')
      expect(rule.source.label.trim()).not.toBe('')
    }
    expect(new Set(RULES.map((r) => r.id)).size).toBe(RULES.length)
  })

  it('are the plan checks of the core and nothing else: no check applies a figure from a code (COD-9)', () => {
    expect(RULES).toEqual(PLAN_RULES)
  })

  it('leave the report at schema version 1', () => {
    expect(checkLocalRules(empty()).schemaVersion).toBe(1)
  })
})

describe('sources', () => {
  it('keep every check free of any document', () => {
    for (const rule of RULES) {
      expect(rule.source.kind).toBe('plan-sanity')
      expect(rule.source).not.toHaveProperty('citations')
    }
  })
})

describe('the report', () => {
  it('is plain data with no label, basis or figures; with nothing to look at it applies no rule, and says so (MSG-2)', () => {
    const report = checkLocalRules(empty())
    expect(JSON.parse(JSON.stringify(report))).toEqual(report)
    expect(report).not.toHaveProperty('basis')
    expect(report).not.toHaveProperty('label')
    expect(report).not.toHaveProperty('figures')
    // Every rule has its coverage; none looked at anything, so none is listed as applied.
    expect(report.coverage.map((c) => c.ruleId)).toEqual(RULES.map((r) => r.id))
    expect(report.coverage.map((c) => c.lookedAtCount)).toEqual(RULES.map(() => 0))
    expect(report.rules).toEqual([])
    expect(report.findings).toEqual([])
    expect(report.notChecked.map((n) => n.reason)).toEqual(['no_rooms'])
  })

  it('always says what the checks never look at, the core lines', () => {
    expect(checkLocalRules(empty()).limits).toEqual([...LIMITS])
    for (const line of LIMITS) expect(line).not.toMatch(/\b(comply|complies|approved|passes)\b/i)
  })

  it('lists ceiling height, and which walls carry load, as never looked at', () => {
    const limits = checkLocalRules(empty()).limits
    expect(limits).toContainEqual(expect.stringMatching(/^Ceiling height is not checked\b/))
    expect(limits).toContainEqual(expect.stringMatching(/^Which walls carry load is not known\b/))
    expect(limits.filter((line) => /ceiling height|carry load/i.test(line))).toHaveLength(2)
  })
})
