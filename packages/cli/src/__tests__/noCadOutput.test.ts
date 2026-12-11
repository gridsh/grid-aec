/**
 * CMD-155: Grid writes no DXF or IFC file, and nothing it says offers one. Every page of `docs/`,
 * the README, the plugin's skill, the server's instructions, the guide, every tool's description
 * and argument, and `grid --help` with every command's help are read for "DXF" and "IFC": each
 * place that names one is about reading a person's drawing, comparing the plan with one, the
 * GlobalId a part keeps from one, or the sentence that says Grid does not write them. Those are
 * listed here, by a part of their text; anything else that names DXF or IFC fails.
 *
 * The changelog for agents in `docs/result-contract.md` is history and is not read.
 */
import { readdirSync, readFileSync } from 'fs'
import { join, relative, resolve } from 'path'
import { describe, expect, it } from 'vitest'
import { EXIT_OK, runGrid } from '../command/main'
import { GRID_TOOLS } from '../mcp/serveTools'
import { toolDefinition } from '../mcp/toolkit'
import { INSTRUCTIONS } from '../mcp/protocol'
import { agentGuide } from '../guide/guide'

const ROOT = resolve(__dirname, '../../../..')
const NAMES_ONE = /\b(?:dxf|ifc)\b/i

/** The lines of the docs, the README and the skill that may name DXF or IFC: reading or comparing a person's drawing. */
const DOC_LINES_ALLOWED: readonly string[] = [
  // Comparing the plan with a person's drawing (CMD-86).
  '--against <drawing.dxf\\|.ifc>',
  "It takes every option `grid diff` takes but `--against` a DXF or",
  'IFC drawing, and compares with the same version',
  'with a `.dxf` or `.ifc` file compares the plan with a DXF or IFC drawing in the project',
  'A DXF is one floor, compared with `--floor`',
  'a DXF to compare with',
  'from a DXF or IFC drawing differs from it, when the plan is compared with the drawing',
  '`grid_diff_drawing` | The rooms, walls and openings that differ from a DXF or IFC drawing',
  // Reading a person's drawing into a plan (CMD-20, CMD-43).
  'A DXF, DWG, IFC, PDF, PNG or JPEG file handed over as a plan',
  'A DXF or IFC is read with `grid_write_rooms` and `from`',
  'a phone room scan or a DXF or IFC drawing',
  // The GlobalId a part keeps from a person's IFC (CNT-59).
  '`guid` is an IFC GlobalId',
  '`grid_write_rooms` with `from` set to an IFC file',
  "A DXF's handles are not",
  'GlobalIds, so a DXF import sets none',
  // The refusal.
  'Grid does not write DXF or IFC files',
]

/** The sentences of the tools, the instructions, the guide and the help that may name DXF or IFC. */
const SAID_ALLOWED: readonly string[] = [
  // grid_export's refusal.
  'Grid does not write DXF or IFC',
  // grid_write_rooms' from, layers and units.
  'From a DXF or IFC drawing (a survey, a CAD plan, a BIM model)',
  'a DXF or IFC drawing, as a path inside the project folder (ending in .dxf or .ifc)',
  'With from and a DXF',
  "The answer says how each DXF layer or IFC class was read",
  // grid_diff_drawing and grid diff --against.
  'Use this when the plan has to match a DXF or IFC drawing',
  'a DXF or IFC file, as a path inside the project folder (ending in .dxf or .ifc)',
  'A DXF only: what its layers hold',
  'A DXF that states no unit',
  'the one a DXF is compared with, or the one floor of an IFC to compare',
  'The drawing compared with: its file, its format (dxf or ifc)',
  'with a DXF or IFC drawing by what differs from it',
  'With --against and a DXF',
  'A DXF or IFC drawing (.dxf, .ifc) is compared instead',
  '<drawing.dxf>|<drawing.ifc>',
  'The IFC storey compared with the floor, by its id, or null for a DXF',
  "The IFC storey's name, or null",
  'A DXF is compared with one floor (floor, else the plan\'s default one), an IFC storey by storey',
  "The plan's default floor for a DXF, every floor for an IFC, when left out",
]

/** Every page of `docs/`, with its subfolders. */
function docPages(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return docPages(path)
    return path.endsWith('.md') ? [path] : []
  })
}

/** The text of a page as read here: the result contract without its changelog. */
function pageText(file: string): string {
  const text = readFileSync(file, 'utf8')
  return file.endsWith('result-contract.md') ? text.split('\n## Changelog for agents')[0]! : text
}

/** Each sentence of a text that names DXF or IFC. */
function sentencesNaming(text: string): string[] {
  return text.split(/(?<=[.:;!?])\s+(?=[A-Z`'"(])|\n/).filter((sentence) => NAMES_ONE.test(sentence))
}

/** The descriptions of a tool's definition, its arguments' and their items' among them. */
function descriptionsOf(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(descriptionsOf)
  if (value === null || typeof value !== 'object') return []
  return Object.entries(value).flatMap(([key, inner]) => (key === 'description' && typeof inner === 'string' ? [inner] : descriptionsOf(inner)))
}

/** What `grid` prints for the arguments, on either stream. */
async function printed(argv: readonly string[]): Promise<{ status: number; text: string }> {
  let text = ''
  const status = await runGrid(argv, { stdout: (data) => { text += String(data) }, stderr: (line) => { text += line }, stdoutIsTerminal: false, cwd: ROOT })
  return { status, text }
}

describe('nothing Grid says offers a DXF or IFC file (CMD-155)', () => {
  /** The sentences naming DXF or IFC that the tools and the help say, for the last check. */
  const found: string[] = []

  it('no page of the docs, the README or the skill names one, but to read or compare a drawing', () => {
    const files = [...docPages(join(ROOT, 'docs')), join(ROOT, 'README.md'), join(ROOT, 'plugins/grid/skills/grid/SKILL.md')]
    const named: string[] = []
    for (const file of files) {
      pageText(file).split('\n').forEach((line, i) => {
        if (NAMES_ONE.test(line) && !DOC_LINES_ALLOWED.some((allowed) => line.includes(allowed))) named.push(`${relative(ROOT, file)}:${i + 1}: ${line}`)
      })
    }
    expect(named).toEqual([])
    const lines = files.flatMap((file) => pageText(file).split('\n'))
    expect(DOC_LINES_ALLOWED.filter((allowed) => !lines.some((line) => line.includes(allowed))), 'listed and not found').toEqual([])
  })

  it('no tool, argument, instruction or guide sentence names one, but to read or compare a drawing', () => {
    const said = [INSTRUCTIONS, agentGuide(), ...GRID_TOOLS.flatMap((tool) => descriptionsOf(toolDefinition(tool)))]
    const sentences = said.flatMap(sentencesNaming)
    expect(sentences.filter((sentence) => !SAID_ALLOWED.some((allowed) => sentence.includes(allowed)))).toEqual([])
    found.push(...sentences)
  })

  it('grid --help and no command\'s help names one, but to read or compare a drawing', async () => {
    const overview = await printed(['--help'])
    expect(overview.status).toBe(EXIT_OK)
    const commands = [...overview.text.matchAll(/^ {2}([a-z-]+)\s{2,}/gm)].map((match) => match[1]!)
    expect(commands.length).toBeGreaterThan(5)
    const helps = await Promise.all(commands.map((command) => printed([command, '--help'])))
    const sentences = [overview, ...helps].flatMap((help) => sentencesNaming(help.text))
    expect(sentences.filter((sentence) => !SAID_ALLOWED.some((allowed) => sentence.includes(allowed)))).toEqual([])
    found.push(...sentences)
    // Every sentence listed is still said somewhere, so the list stays the one of what Grid says.
    expect(SAID_ALLOWED.filter((allowed) => !found.some((sentence) => sentence.includes(allowed))), 'listed and not found').toEqual([])
  })

  it('catches a sentence that offers one', () => {
    expect(sentencesNaming('Writes GLB or OBJ. A dxf for AutoCAD is written too.').filter((s) => !SAID_ALLOWED.some((allowed) => s.includes(allowed)))).toEqual(['A dxf for AutoCAD is written too.'])
  })
})
