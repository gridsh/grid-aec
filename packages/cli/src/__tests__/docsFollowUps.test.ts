import { readFileSync } from 'fs'
import { resolve } from 'path'
import { describe, expect, it } from 'vitest'
import { DESIGN_CODES } from '../ci/accepted'
import { READ_COMMANDS } from '../command/read'

/** The docs name what the code has: each accepted code, each drawing and composing command and tool. */
const docs = resolve(__dirname, '../../../../docs')
const page = (name: string): string => readFileSync(resolve(docs, name), 'utf8')

describe('the docs keep level with the code', () => {
  it('lists every code a plan may accept, in the plan file page', () => {
    const text = page('plan-file.md')
    const list = text.slice(text.indexOf('Only design findings can be accepted:'), text.indexOf('is not a choice'))
    for (const code of DESIGN_CODES) expect(list, code).toContain(`\`${code}\``)
  })

  it('has a row for grid part and grid compose in the commands page, and for grid_part and grid_compose in the tool server page', () => {
    const commands = page('commands.md')
    const server = page('tool-server.md')
    expect(commands).toMatch(/^\| `grid part \[<plan>\] --kind /m)
    expect(commands).toMatch(/^\| `grid compose <folder> /m)
    expect(commands).toMatch(/^\| `grid part` \| `grid_part` \|/m)
    expect(server).toMatch(/^\| `grid_part` \|/m)
    expect(server).toMatch(/^\| `grid_compose` \|/m)
  })

  it('says --composed and --sheets in the usage of grid ci, and in its page of the commands', () => {
    const usage = READ_COMMANDS['ci']!.usage
    expect(usage).toContain('--composed <set.pdf>')
    expect(usage).toContain('--sheets own|both')
    expect(page('commands.md')).toContain('| `grid ci [<plan>] [--json] [--fail-on warn] [--composed <set.pdf>] [--sheets own\\|both]')
  })
})
