/**
 * Calls the tool server's tools in this process on a folder the test made itself (a bench makes
 * its own), the way an agent's host would call them over stdio. The tests of versions and of the
 * set use it to write a plan from rooms text, to set a marker and to make an edit before they
 * ask for the comparison, so the folder keeps whatever the test put in it (a git folder, other
 * plans).
 */
import { openProject } from '../../fs/projectFiles'
import { handleLine } from '../../mcp/protocol'
import { projectTools } from '../../mcp/serveTools'

export interface Answer {
  readonly text: string
  readonly isError: boolean
  readonly data: Record<string, unknown> | undefined
}

let next = 1

/** One tool called on the project folder `dir`, with its text in full unless `detail` is given. */
export async function callIn(dir: string, name: string, args: Record<string, unknown> = {}): Promise<Answer> {
  const asked = Object.hasOwn(args, 'detail') ? args : { detail: true, ...args }
  const line = JSON.stringify({ jsonrpc: '2.0', id: next++, method: 'tools/call', params: { name, arguments: asked } })
  const out = JSON.parse((await handleLine(line, projectTools(openProject(dir, dir, 'project')))) as string) as {
    result?: { content: Array<{ type: string; text?: string }>; isError?: boolean; structuredContent?: Record<string, unknown> }
    error?: { message: string }
  }
  if (!out.result) throw new Error(`protocol error: ${out.error?.message}`)
  return {
    text: out.result.content.filter((c) => c.type === 'text').map((c) => c.text ?? '').join('\n'),
    isError: out.result.isError === true,
    data: out.result.structuredContent,
  }
}

/** The rooms text of a file in the folder written as the plan, the way the tool writes it; the plan file is `plan.json` unless given. */
export function writeRoomsFile(dir: string, roomsFile: string, options: { readonly plan?: string; readonly replace?: boolean } = {}): Promise<Answer> {
  return callIn(dir, 'grid_write_rooms', { roomsFile, ...(options.plan === undefined ? {} : { plan: options.plan }), ...(options.replace === true ? { replace: true } : {}) })
}

/** The plan as it is now kept under the marker `start`, or the name given. */
export function markStart(dir: string, args: Record<string, unknown> = {}): Promise<Answer> {
  return callIn(dir, 'grid_mark_start', args)
}
