/**
 * QAR-22: `grid ci` run over a set: every check of `checks/index.ts`, its findings with the ones
 * that fail first, and the answer's lines, one for each finding and, last, `ci: pass` or
 * `ci: fail (n)`. Warnings never fail.
 */
import { CI_CHECKS } from './checks'
import { CiContext, type CiSet } from './context'
import { words, type CiFinding } from './finding'

export interface CiResult {
  /** True when no finding fails. */
  readonly pass: boolean
  readonly fails: number
  readonly warns: number
  readonly findings: readonly CiFinding[]
  /** The checks that ran, by name, in order. */
  readonly checks: readonly string[]
}

export function runCi(set: CiSet): CiResult {
  const context = new CiContext(set)
  const found = CI_CHECKS.flatMap((check) => check.run(context))
  const findings = [...found.filter((f) => f.severity === 'fail'), ...found.filter((f) => f.severity === 'warn')]
  const fails = findings.filter((f) => f.severity === 'fail').length
  return { pass: fails === 0, fails, warns: findings.length - fails, findings, checks: CI_CHECKS.map((check) => check.name) }
}

/** The last line of the answer: `ci: pass`, or `ci: fail (n)` with how many findings fail. */
export function ciLastLine(result: Pick<CiResult, 'fails'>): string {
  return result.fails === 0 ? words('ci.pass') : words('ci.fail', { count: result.fails })
}

/** The answer's lines: one for each finding, then the last line. */
export function ciLines(result: CiResult): string[] {
  return [...result.findings.map((f) => f.line), ciLastLine(result)]
}

/** A finding as data: the same fields the line says, for a program to read. */
export function findingData(f: CiFinding): Record<string, unknown> {
  return { code: f.code, severity: f.severity, where: [...f.where], about: f.about, found: f.found, fits: f.fits, fix: f.fix, line: f.line }
}
