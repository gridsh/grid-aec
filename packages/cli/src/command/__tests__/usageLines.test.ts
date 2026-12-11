import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import { EXIT_USAGE, runGrid } from '../main'
import { MOVED_COMMANDS } from '../moved'

/**
 * Each command's usage line, the first line of its help, names every option the command takes,
 * so a person reading the line alone misses none of them.
 */

const dir = mkdtempSync(join(tmpdir(), 'grid-usage-'))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

async function help(...argv: string[]): Promise<string> {
  let out = ''
  await runGrid([...argv, '--help'], { stdout: (data) => { out += String(data) }, stderr: () => {}, stdoutIsTerminal: false, cwd: dir })
  return out
}

/** The options a help lists under Options:, each by its name. */
function listed(text: string): string[] {
  const at = text.split('\n').indexOf('Options:')
  if (at === -1) return []
  return text.split('\n').slice(at + 1).flatMap((line) => /^ {2}(--[a-z0-9-]+)/.exec(line)?.[1] ?? [])
}

const COMMANDS_WITH_OPTIONS = ['init', 'diff', 'check', 'sheet', 'seats', 'preview', 'mcp']

describe('usage lines', () => {
  it.each(COMMANDS_WITH_OPTIONS)('grid %s names every option it takes', async (command) => {
    const text = await help(command)
    const usage = text.split('\n')[0]!
    const missing = listed(text).filter((name) => name !== '--help' && !new RegExp(`${name}(?![a-z-])`).test(usage))
    expect(missing).toEqual([])
  })

  // CMD-149: a command that left the command line has no usage line; typing it gives one line that says where it went.
  it.each(Object.keys(MOVED_COMMANDS))('grid %s is refused in one line that says where it went', async (command) => {
    let out = ''
    let err = ''
    const status = await runGrid([command, '--help'], { stdout: (data) => { out += String(data) }, stderr: (text) => { err += text }, stdoutIsTerminal: false, cwd: dir })
    expect(status).toBe(EXIT_USAGE)
    expect(out).toBe('')
    expect(err.trimEnd().split('\n')).toHaveLength(1)
    expect(err.startsWith(`grid: ${command} `)).toBe(true)
  })
})
