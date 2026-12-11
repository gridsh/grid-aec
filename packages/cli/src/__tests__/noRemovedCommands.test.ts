/**
 * CMD-149: a command that left the command line is never named as something to run. Every string
 * Grid says, in the message files and in the source of the four packages, is read for `grid write`,
 * `grid draw` and the others in `MOVED_COMMANDS`: each names the tool or the library function that
 * replaced it instead. Comments are not strings and are left alone.
 */
import { readdirSync, readFileSync } from 'fs'
import { join, relative, resolve } from 'path'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'
import { MOVED_COMMANDS } from '../command/moved'

const ROOT = resolve(__dirname, '../../../..')
const PACKAGES = ['floorplan', 'rules', 'viewer', 'cli']
const SKIPPED = new Set(['node_modules', 'dist', '__tests__', 'fixtures'])
const REMOVED = new RegExp(`\\bgrid(?:-aec)? (?:${Object.keys(MOVED_COMMANDS).join('|')})\\b`)

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return SKIPPED.has(entry.name) ? [] : sourceFiles(path)
    return path.endsWith('.ts') && !path.endsWith('.d.ts') ? [path] : []
  })
}

/** The text of every string and template part in a file, with its line. */
function stringsOf(file: string): { text: string; line: number }[] {
  const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true)
  const found: { text: string; line: number }[] = []
  const visit = (node: ts.Node): void => {
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) {
      found.push({ text: node.text, line: source.getLineAndCharacterOfPosition(node.getStart()).line + 1 })
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  return found
}

describe('no message or string names a command that left the command line (CMD-149)', () => {
  it('finds none in the four packages, messages included', () => {
    const named: string[] = []
    for (const pkg of PACKAGES) {
      for (const file of sourceFiles(join(ROOT, 'packages', pkg, 'src'))) {
        for (const { text, line } of stringsOf(file)) {
          const hit = REMOVED.exec(text)
          if (hit !== null) named.push(`${relative(ROOT, file)}:${line}: ${hit[0]}`)
        }
      }
    }
    expect(named).toEqual([])
  })

  it('catches a removed command in a string', () => {
    expect(REMOVED.test('write it with grid write plan.rooms')).toBe(true)
    expect(REMOVED.test('grid_write_rooms writes it, and grid check checks it')).toBe(false)
  })
})
