/**
 * QAR-25: the lock from code. `lockCheck(before, after, ids)` holds every part of `after` outside
 * the parts named in `ids` to its place and size in `before`, as `grid diff --lock` and
 * `grid ci --lock` hold it, and gives the same findings: each part that moved, changed size, went
 * or came, with how far and what would put it back. It reads no file.
 */
import { deepFreeze } from '@ongrid/floorplan/geometry/kept'
import { LockRefused, lockFindings } from '../ci/checks/lock'
import { ciLastLine, findingData } from '../ci/run'
import { readInMemory, refused, type PlanInput, type Refused } from './read'

/** What `lockCheck` answers: the findings as `grid_ci` gives them, and its text. */
export interface LockCheckResult {
  readonly ok: true
  /** True when every part outside the parts named kept its place and size. */
  readonly pass: boolean
  /** How many parts outside the parts named moved, changed size, went or came. */
  readonly fails: number
  /** Each of them, as `grid_ci` gives a finding: its code, `where`, `about`, `found`, `fits`, `fix` and `line`. */
  readonly findings: readonly Readonly<Record<string, unknown>>[]
  /** The findings' lines, the last `ci: pass` or `ci: fail (n)`. */
  readonly text: string
}

/** The parts of `after` outside the parts named in `ids` held to their place and size in `before`. */
export function lockCheck(before: PlanInput, after: PlanInput, ids: readonly string[]): LockCheckResult | Refused {
  let earlier: ReturnType<typeof readInMemory>
  let later: ReturnType<typeof readInMemory>
  try {
    earlier = readInMemory(before)
    later = readInMemory(after)
  } catch (error) {
    return refused(error, 'call/plan-not-read')
  }
  try {
    const findings = lockFindings(earlier.plan, later.plan, [...ids])
    const text = [...findings.map((f) => f.line), ciLastLine({ fails: findings.length })].join('\n')
    return deepFreeze({ ok: true as const, pass: findings.length === 0, fails: findings.length, findings: findings.map(findingData), text })
  } catch (error) {
    // A part named that neither plan has is the call's to fix.
    return refused(error instanceof LockRefused ? Object.assign(new RangeError(error.message), { code: 'call/arguments' }) : error, 'call/arguments')
  }
}
