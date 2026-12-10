/**
 * Matching shape names against patterns (SHP-7a), in time that grows with the pattern's length
 * times the name's, never more: a recipe from a stranger cannot make the reader search without
 * end, as a backtracking regular expression of many `.*` can.
 *
 * Two kinds of pattern: a name with `*` (`blade-*`), where `*` is any run of characters, none
 * included; and a step's name with `${…}` (`blade-${i}`), where each `${…}` is one character or
 * more. Both are read into the same tokens and matched by one pass over the name per token.
 *
 * Every match says what it cost, so the caller can count it against a budget: 1 for a name its
 * fixed start or end rules out at once, else the cells of the table worked through.
 */

/** A character to match; `ONE` any one character; `RUN` any run, none included. */
export type GlobToken = string | typeof ONE | typeof RUN
export type Glob = readonly GlobToken[]
export const ONE = 0
export const RUN = 1

/** A pattern where `*` is any run of characters. */
export function starGlob(text: string): Glob {
  return [...text].map((c) => (c === '*' ? RUN : c))
}

/** A step's name where each `${…}` is one character or more. */
export function templateGlob(text: string): Glob {
  const out: GlobToken[] = []
  for (const [i, piece] of text.split(/\$\{[^}]*\}/).entries()) {
    if (i > 0) out.push(ONE, RUN)
    out.push(...piece)
  }
  return out
}

/** A pattern read once: its tokens, and the fixed text it starts and ends with. */
export interface Pattern {
  readonly glob: Glob
  readonly starts: string
  readonly ends: string
  /** The fewest characters a name it matches has. */
  readonly least: number
}

export function patternOf(glob: Glob): Pattern {
  const fixed = (tokens: Glob): string => {
    let text = ''
    for (const t of tokens) {
      if (typeof t !== 'string') break
      text += t
    }
    return text
  }
  const starts = fixed(glob)
  const ends = starts.length === glob.length ? '' : [...fixed([...glob].reverse())].reverse().join('')
  return { glob, starts, ends, least: glob.filter((t) => t !== RUN).length }
}

/** Whether `name` matches, and what finding out cost. */
export function matchCost(pattern: Pattern, name: string): readonly [boolean, number] {
  if (name.length < pattern.least || !name.startsWith(pattern.starts) || !name.endsWith(pattern.ends)) return [false, 1]
  return [globMatches(pattern.glob, name), 1 + pattern.glob.length * (name.length + 1)]
}

/** Whether `name` matches `glob`: one row of reachable places in the name for each token. */
export function globMatches(glob: Glob, name: string): boolean {
  let reach = new Uint8Array(name.length + 1)
  let next = new Uint8Array(name.length + 1)
  reach[0] = 1
  for (const token of glob) {
    next.fill(0)
    if (token === RUN) {
      // Once a place is reached, every place after it is.
      let on = 0
      for (let i = 0; i <= name.length; i++) {
        on |= reach[i]!
        next[i] = on
      }
    } else {
      for (let i = 0; i < name.length; i++) if (reach[i] && (token === ONE || name[i] === token)) next[i + 1] = 1
    }
    ;[reach, next] = [next, reach]
  }
  return reach[name.length] === 1
}
