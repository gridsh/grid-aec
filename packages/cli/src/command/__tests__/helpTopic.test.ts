/**
 * CMD-145: `grid help <topic>` and `grid_help` with `topic`. A topic is a page of the documentation
 * (`grid://docs/<page>`), the guide for agents, or one section of a page; a command's name still
 * gives that command's help.
 */
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { DOC_PAGES, INTERNAL_PAGES } from '../../guide/docPages'
import { PathRefused } from '../../fs/projectFiles'
import { handleLine } from '../../mcp/protocol'
import { projectTools } from '../../mcp/serveTools'
import { EXIT_OK, EXIT_USAGE, runGrid } from '../main'

const docs = resolve(__dirname, '../../../../../docs')

async function grid(...args: string[]): Promise<{ status: number; out: string; err: string }> {
  let out = ''
  let err = ''
  const status = await runGrid(args, { cwd: docs, stdoutIsTerminal: false, stdout: (data) => { out += String(data) }, stderr: (text) => { err += text } })
  return { status, out, err }
}

async function tool(args: Record<string, unknown>): Promise<{ text: string; isError: boolean }> {
  const line = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'grid_help', arguments: args } })
  const out = JSON.parse((await handleLine(line, projectTools(new PathRefused('no project in this test')))) as string) as { result: { isError?: boolean; content: { type: string; text?: string }[]} }
  const text = out.result.content.find((c) => c.type === 'text')?.text ?? ''
  return { text, isError: out.result.isError === true }
}

/** The `## ` headings of a page, as written. */
function topHeadings(page: string): string[] {
  return page.split('\n').filter((line) => line.startsWith('## '))
}

describe('grid help <topic> (CMD-145)', () => {
  it('prints a page\'s first heading, then its first section, and names every section', async () => {
    const page = readFileSync(join(docs, 'rooms-first.md'), 'utf8')
    const ran = await grid('help', 'rooms-first')
    expect(ran.status).toBe(EXIT_OK)
    expect(ran.out.startsWith('# Writing a plan rooms first\n')).toBe(true)
    expect(ran.out).toContain('Read this first to write a plan.')
    const [, second] = topHeadings(page)
    // The first section is what comes before the first ## heading; the others are named, not given.
    expect(ran.out).not.toContain(`\n${second}\n`)
    expect(ran.out).toContain('  rooms-first#many-of-one-room-floors-copied-and-walls-through-floors  Many of one room, floors copied, and walls through floors')
    expect(ran.out).toContain('  rooms-first#variants-of-one-house-type  Variants of one house type')
  })

  it('prints the help of the command when the topic is a command\'s name', async () => {
    const topic = await grid('help', 'sheet')
    const command = await grid('sheet', '--help')
    expect(topic.status).toBe(EXIT_OK)
    expect(topic.out).toBe(command.out)
    expect(topic.out.startsWith('Usage: grid sheet')).toBe(true)
  })

  it('gives the page when a topic that is also a command is written with .md', async () => {
    const ran = await grid('help', 'areas.md')
    expect(ran.status).toBe(EXIT_OK)
    expect(ran.out.startsWith('# Measuring areas\n')).toBe(true)
  })

  it('gives one section whole, from its heading to the next of its level', async () => {
    const page = readFileSync(join(docs, 'areas.md'), 'utf8')
    const ran = await grid('help', 'areas.md#free-floor')
    expect(ran.status).toBe(EXIT_OK)
    const start = page.indexOf('\n## Free floor\n') + 1
    const end = page.indexOf('\n## ', start)
    expect(ran.out).toBe(`${page.slice(start, end).trimEnd()}\n`)
  })

  it('exits with the usage code and lists the topics for one that is not', async () => {
    const ran = await grid('help', 'nope')
    expect(ran.status).toBe(EXIT_USAGE)
    expect(ran.out).toBe('')
    expect(ran.err).toContain('There is no help topic "nope"')
    expect(ran.err).toContain('Or one of its commands: init, ci, check, areas, schedule, takeoff, part, figures, diff, sheet, compose, seats, preview, mcp.')
    for (const page of ['guide', ...Object.keys(DOC_PAGES)]) expect(ran.err, page).toMatch(new RegExp(`^ {2}${page} `, 'm'))
  })

  it('exits with the usage code and lists the sections for a section that is not', async () => {
    const ran = await grid('help', 'areas.md#nope')
    expect(ran.status).toBe(EXIT_USAGE)
    expect(ran.err).toContain('The topic areas has no section "nope"')
    expect(ran.err).toContain('areas#free-floor')
  })

  it('lists the topics, one line each, after the overview when there is no topic', async () => {
    const ran = await grid('help')
    expect(ran.status).toBe(EXIT_OK)
    expect(ran.out).toContain('Usage: grid <command> [options]')
    const listed = ran.out.slice(ran.out.indexOf('\nTopics, each a page'))
    const names = listed.split('\n').filter((line) => /^ {2}\S/.test(line)).map((line) => line.trim().split(/\s+/)[0])
    expect(names).toEqual(['guide', ...Object.keys(DOC_PAGES)])
  })

  it('leaves the pages that only explain Grid\'s code out of the topics', async () => {
    expect(INTERNAL_PAGES).toEqual(['architecture', 'line-detail'])
    expect(Object.keys(DOC_PAGES)).not.toContain('architecture')
    expect(Object.keys(DOC_PAGES)).not.toContain('line-detail')
    expect((await grid('help', 'architecture')).status).toBe(EXIT_USAGE)
  })

  it('gives the guide for agents as the topic guide', async () => {
    const ran = await grid('help', 'guide')
    expect(ran.status).toBe(EXIT_OK)
    expect(ran.out.startsWith('# The guide for agents\n')).toBe(true)
    expect(ran.out).toContain('## Start here: one script')
  })
})

describe('grid_help with topic (CMD-145)', () => {
  it('answers with the areas page\'s first section and names every section', async () => {
    const reply = await tool({ topic: 'areas' })
    expect(reply.isError, reply.text).toBe(false)
    // The page's first section is longer than an answer is kept to: the server says so, then gives the start of it.
    expect(reply.text).toContain('\n# Measuring areas\n')
    expect(reply.text).toContain('Grid gives three areas, per floor and per use')
    expect(reply.text).toContain('  areas#free-floor  Free floor')
    expect(reply.text).not.toContain('\n## Free floor\n')
  })

  it('answers with one section when the topic is page#section', async () => {
    const reply = await tool({ topic: 'areas#free-floor' })
    expect(reply.isError, reply.text).toBe(false)
    expect(reply.text.startsWith('## Free floor\n')).toBe(true)
  })

  it('refuses a topic that is none, with the topics, and tool and topic together', async () => {
    const none = await tool({ topic: 'nope' })
    expect(none.isError).toBe(true)
    expect(none.text).toContain('There is no help topic "nope"')
    expect(none.text).toMatch(/^ {2}areas /m)
    const both = await tool({ topic: 'areas', tool: 'grid_check' })
    expect(both.isError).toBe(true)
    expect(both.text).toContain('Give tool or topic, not both')
  })

  it('lists the topics with the tools when it is given neither', async () => {
    const reply = await tool({})
    expect(reply.isError, reply.text).toBe(false)
    expect(reply.text).toMatch(/^ {2}rooms-first {2,}Writing a plan rooms first$/m)
    for (const page of ['guide', ...Object.keys(DOC_PAGES)]) expect(reply.text, page).toMatch(new RegExp(`^ {2}${page} `, 'm'))
  })
})
