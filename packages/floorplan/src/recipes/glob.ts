/**
 * Matching shape names against patterns (SHP-7a), in time that grows with the pattern's length
 * times the name's, never more: a recipe from a stranger cannot make the reader search without
 * end, as a backtracking regular expression of many `.*` can.
 *
 * Two kinds of pattern: a name with `*` (`blade-*`), where `*` is any run of characters, none
 * included; and a step's name with `${…}` (`blade-${i}`), where each `${…}` is one character or
 * more. Both are read into the same tokens and matched by one pass over the name per token.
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

/** Whether `name` matches `glob`: one row of reachable places in the name for each token. */
export function globMatches(glob: Glob, name: string): boolean {
  let reach = new Uint8Array(name.length + 1)
  reach[0] = 1
  for (const token of glob) {
    const next = new Uint8Array(name.length + 1)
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
    reach = next
  }
  return reach[name.length] === 1
}
