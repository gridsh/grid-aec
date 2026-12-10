/**
 * COD-9: no file under `packages/` names a building code or a standard as the source of a rule.
 * Grid applies no figure from a code: the figures a check is set against are the person's own,
 * from their brief or their firm's standards file. The names are built from parts, so this file
 * does not hold them either.
 *
 * The allow list is for this test only: tests that hold a code's name as a text a check must
 * refuse or must not say, and the list of documents an area is measured by (`areaDocuments.ts`),
 * which names how an area is measured, never a rule.
 */
import { readdirSync, readFileSync, statSync } from 'fs'
import { join, relative, resolve } from 'path'
import { describe, expect, it } from 'vitest'

const ROOT = resolve(__dirname, '../../../..')

const join2 = (...parts: string[]): string => parts.join('')
const WORDS = [
  join2('I', 'RC'),
  join2('I', 'BC'),
  join2('A', 'DA'),
  join2('N', 'FPA'),
  join2('Euro', 'code'),
  join2('Approved ', 'Document'),
  join2('International ', 'Building Code'),
  join2('International ', 'Residential Code'),
  join2('Americans with ', 'Disabilities'),
  join2('Building ', 'Regulations'),
]
const PATTERN = new RegExp(`\\b(?:${WORDS.join('|')})\\b`)

/** Tests that name a code only to say a check refuses it or never says it. */
const ALLOWED = new Set([
  'packages/floorplan/src/geometry/__tests__/tolerances.test.ts',
  'packages/floorplan/src/geometry/__tests__/rules-catalogue.test.ts',
  'packages/cli/src/sheet/set/__tests__/typesDetails.test.ts',
  'packages/cli/src/firm/__tests__/firm.test.ts',
  'packages/rules/src/checks/areaDocuments.ts',
])

function walk(dir: string, into: string[]): void {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === 'dist' || name === 'coverage') continue
    const path = join(dir, name)
    if (statSync(path).isDirectory()) walk(path, into)
    else if (/\.(ts|tsx|md|json|mjs)$/.test(name) && statSync(path).size < 5_000_000) into.push(path)
  }
}

describe('no code is named as the source of a rule (COD-9)', () => {
  it('finds no building code or standard in any file of any package, but the allowed ones', () => {
    const files: string[] = []
    for (const pkg of readdirSync(join(ROOT, 'packages'))) {
      const dir = join(ROOT, 'packages', pkg)
      if (statSync(dir).isDirectory()) walk(dir, files)
    }
    expect(files.length).toBeGreaterThan(500)
    const found = files
      .map((file) => relative(ROOT, file))
      .filter((file) => !ALLOWED.has(file) && PATTERN.test(readFileSync(join(ROOT, file), 'utf8')))
    expect(found).toEqual([])
  })

  it('keeps its allow list short, every entry a file that exists', () => {
    for (const file of ALLOWED) expect(statSync(join(ROOT, file)).isFile(), file).toBe(true)
    expect(ALLOWED.size).toBeLessThanOrEqual(5)
  })
})
