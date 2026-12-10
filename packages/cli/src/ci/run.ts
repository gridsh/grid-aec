/**
 * QAR-22: `grid ci` run over a set: every check of `checks/index.ts`, its findings with the ones
 * that fail first, and the answer's lines, one for each finding and, last, `ci: pass` or
 * `ci: fail (n)`. Warnings never fail. QAR-23 (C48): a design finding the plan accepts is listed
 * last, as accepted, and never fails either.
 */
import { withAccepted } from './accepted'
import { CI_CHECKS } from './checks'
import { CiContext, type CiSet } from './context'
import { words, type CiFinding } from './finding'

export interface CiResult {
  /** True when no finding fails. */
  readonly pass: boolean
  readonly fails: number
  readonly warns: number
  /** QAR-23: the design findings the plan accepts (C48), which neither fail nor warn. */
  readonly accepted: number
  readonly findings: readonly CiFinding[]
  /** The checks that ran, by name, in order. */
  readonly checks: readonly string[]
}

export function runCi(set: CiSet): CiResult {
  const context = new CiContext(set)
  // QAR-24: the sheet checks run on the construction set, when it was built.
  const run = CI_CHECKS.filter((check) => check.sheets !== true || set.construction !== undefined)
  const found = withAccepted(set.plan, run.flatMap((check) => check.run(context)))
  const of = (severity: CiFinding['severity']): CiFinding[] => found.filter((f) => f.severity === severity)
  const findings = [...of('fail'), ...of('warn'), ...of('accepted')]
  const fails = of('fail').length
  const warns = of('warn').length
  return { pass: fails === 0, fails, warns, accepted: findings.length - fails - warns, findings, checks: run.map((check) => check.name) }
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
