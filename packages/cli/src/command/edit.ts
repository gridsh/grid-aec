/**
 * How a tool's arguments are typed as options on the command line (WRT-3, CMD-4, CMD-29): a name with
 * dashes for underscores, a value read as the argument's type, a yes-or-no given by naming it.
 * `grid areas`, `schedule`, `takeoff` and `ci` take their tool's arguments this way (`read.ts`).
 * The commands that changed a plan with these options left the command line (CMD-149): each change
 * is a tool and a library function (`docs/from-code.md`).
 */
import type { ArgSpec, GridTool } from '../mcp/toolkit'
import { UsageError } from './options'

export const optionOf = (arg: string): `--${string}` => `--${arg.replace(/_/g, '-')}`

/** An option's text as the argument its tool takes. */
export function valueOf(name: string, spec: ArgSpec, text: string | true): unknown {
  if (spec.type === 'boolean') return true
  // CNT-15: a list is given as one option, its items split at commas: --parts w1,w2.
  if (spec.type === 'array' && typeof text === 'string') return text.split(',').map((item) => item.trim()).filter((item) => item.length > 0)
  // CNT-61: an object or a list of them is given as JSON: --items '[{"name":"wc","x":1,"y":1}]'.
  if (spec.type === 'object' && typeof text === 'string') {
    try {
      return JSON.parse(text) as unknown
    } catch {
      throw new UsageError(`${optionOf(name)} takes JSON: for example ${JSON.stringify(spec.examples[0])}.`)
    }
  }
  // WRT-7: a length goes to the tool as typed, and its reader takes the unit or the decimal comma.
  if (spec.type === 'number' && spec.length === true && typeof text === 'string') return text
  if (spec.type === 'number') {
    const value = Number(text)
    if (typeof text !== 'string' || text.trim() === '' || !Number.isFinite(value)) throw new UsageError(`${optionOf(name)} takes a number, in metres: for example ${spec.examples[0]}.`)
    return value
  }
  return text
}

/**
 * CMD-29: a yes-or-no option is given by naming it, and the tool's help says "true": so
 * `--zones true` is taken as `--zones`, and `--zones false` as leaving it out.
 */
export function withBooleanWords(args: readonly string[], tool: GridTool): string[] {
  const flags = new Set<string>(Object.entries(tool.args).filter(([, spec]) => spec.type === 'boolean').map(([name]) => optionOf(name)))
  const out: string[] = []
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]!
    const next = args[i + 1]
    if (flags.has(arg) && (next === 'true' || next === 'false')) {
      if (next === 'true') out.push(arg)
      i++
    } else out.push(arg)
  }
  return out
}

/** The tool's words for an argument, as the command line's option. */
export function asOptions(message: string, tool: GridTool): string {
  let text = message
  for (const name of Object.keys(tool.args)) {
    // MSG-33: a refusal of several faults says each on its own line, after "- ".
    text = text.replace(new RegExp(`^(- )?${name} `, 'gm'), `$1${optionOf(name)} `).replace(new RegExp(`^(- )?Pass ${name}:`, 'gm'), `$1Pass ${optionOf(name)}:`)
  }
  return text
}
