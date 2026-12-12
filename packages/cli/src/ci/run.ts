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

export function runCi(set: CiSet, options: { readonly failsOnly?: boolean } = {}): CiResult {
  const context = new CiContext(set)
  // QAR-24: the sheet checks run on the construction set, when it was built; QAR-25: the lock's, with a lock;
  // SHT-83: the composed set's, with a composed set. SHT-97: a check that only warns is left out when only what fails is read.
  const run = CI_CHECKS.filter(
    (check) =>
      (check.sheets !== true || set.construction !== undefined) &&
      (check.lock !== true || set.lock !== undefined) &&
      (check.composed !== true || set.composed !== undefined) &&
      // SHT-98: a check against the set before a change, with that set.
      (check.since === undefined || set.since?.[check.since] !== undefined) &&
      (check.warnsOnly !== true || options.failsOnly !== true)
  )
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

/**
 * QAR-24: how many warnings of one code the answer's lines give. The rest are counted in one line
 * after them, and each is still in the findings: a set's sheets can warn of dozens of texts.
 */
export const CI_WARNS_SHOWN = 3

/**
 * The answer's lines: one for each finding, then the last line. A code that warns more than
 * `CI_WARNS_SHOWN` times gives its first ones and a line counting the rest.
 */
export function ciLines(result: CiResult): string[] {
  const warns = new Map<string, number>()
  for (const f of result.findings) if (f.severity === 'warn') warns.set(f.code, (warns.get(f.code) ?? 0) + 1)
  const given = new Map<string, number>()
  const lines: string[] = []
  for (const f of result.findings) {
    if (f.severity !== 'warn') {
      lines.push(f.line)
      continue
    }
    const n = (given.get(f.code) ?? 0) + 1
    given.set(f.code, n)
    if (n <= CI_WARNS_SHOWN) lines.push(f.line)
    const all = warns.get(f.code) ?? 0
    if (n === CI_WARNS_SHOWN && all > CI_WARNS_SHOWN) lines.push(words('ci.warnsMore', { count: all - CI_WARNS_SHOWN, code: f.code }))
  }
  return [...lines, ciLastLine(result)]
}

/** A finding as data: the same fields the line says, for a program to read. */
export function findingData(f: CiFinding): Record<string, unknown> {
  return { code: f.code, severity: f.severity, where: [...f.where], about: f.about, found: f.found, fits: f.fits, fix: f.fix, line: f.line }
}
