/**
 * CMD-151: two texts compared line by line, in the unified form `git diff` prints: what the diff
 * driver prints for a file it cannot read as a plan, so `git diff` still shows it. Grid's own,
 * by the shortest edit script between the two lists of lines (E. W. Myers, "An O(ND) difference
 * algorithm and its variations", 1986), with three lines of context round each change.
 *
 * Pure: texts in, text out.
 */

/** The lines of context kept before and after each change, as git keeps them. */
const CONTEXT = 3
/** Past this many lines added and removed, the two texts are said as all of one taken out and all of the other put in. */
const EDITS_MAX = 1000

type Edit = { readonly op: ' ' | '-' | '+'; readonly line: string; readonly a: number; readonly b: number }

interface Lines {
  readonly lines: readonly string[]
  /** The text ends without a new line: git marks its last line so. */
  readonly open: boolean
}

function linesOf(text: string): Lines {
  if (text === '') return { lines: [], open: false }
  const open = !text.endsWith('\n')
  const lines = (open ? text : text.slice(0, -1)).split('\n').map((line) => line.replace(/\r$/, ''))
  return { lines, open }
}

/** The edits that turn `a` into `b`: lines kept, removed and added, in order, each with its line numbers from 0. */
function editsOf(a: readonly string[], b: readonly string[]): Edit[] {
  // The lines the two start and end with are kept, and only what lies between is searched.
  let head = 0
  while (head < a.length && head < b.length && a[head] === b[head]) head++
  let tail = 0
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++
  const n = a.length - head - tail
  const m = b.length - head - tail
  const kept = (from: number, count: number, shift: number): Edit[] => Array.from({ length: count }, (_, i) => ({ op: ' ', line: a[from + i]!, a: from + i, b: from + i + shift }))
  const middle = middleEdits(a, b, head, n, m)
  return [...kept(0, head, 0), ...middle, ...kept(a.length - tail, tail, b.length - a.length)]
}

/** The shortest edit script of `a[head, head + n)` into `b[head, head + m)`, or all out and all in past `EDITS_MAX`. */
function middleEdits(a: readonly string[], b: readonly string[], head: number, n: number, m: number): Edit[] {
  const allOut = (): Edit[] => [
    ...Array.from({ length: n }, (_, i): Edit => ({ op: '-', line: a[head + i]!, a: head + i, b: head })),
    ...Array.from({ length: m }, (_, i): Edit => ({ op: '+', line: b[head + i]!, a: head + n, b: head + i })),
  ]
  if (n === 0 || m === 0) return allOut()
  const max = Math.min(n + m, EDITS_MAX)
  const offset = max + 1
  // v[k + offset]: the furthest x reached on diagonal k = x - y; one copy kept per number of edits, to walk back.
  let v = new Int32Array(2 * max + 3)
  const trace: Int32Array[] = []
  let found = -1
  for (let d = 0; d <= max && found < 0; d++) {
    trace.push(v.slice())
    const next = v.slice()
    for (let k = -d; k <= d; k += 2) {
      const down = k === -d || (k !== d && v[k - 1 + offset]! < v[k + 1 + offset]!)
      let x = down ? v[k + 1 + offset]! : v[k - 1 + offset]! + 1
      let y = x - k
      while (x < n && y < m && a[head + x] === b[head + y]) {
        x++
        y++
      }
      next[k + offset] = x
      if (x >= n && y >= m) {
        found = d
        break
      }
    }
    v = next
  }
  if (found < 0) return allOut()
  // Back from the end, one edit at a time, through the copies kept.
  const edits: Edit[] = []
  let x = n
  let y = m
  for (let d = found; d > 0; d--) {
    const before = trace[d]!
    const k = x - y
    const down = k === -d || (k !== d && before[k - 1 + offset]! < before[k + 1 + offset]!)
    const fromK = down ? k + 1 : k - 1
    const fromX = before[fromK + offset]!
    const fromY = fromX - fromK
    while (x > (down ? fromX : fromX + 1) && y > (down ? fromY + 1 : fromY)) {
      x--
      y--
      edits.push({ op: ' ', line: a[head + x]!, a: head + x, b: head + y })
    }
    if (down) {
      y--
      edits.push({ op: '+', line: b[head + y]!, a: head + x, b: head + y })
    } else {
      x--
      edits.push({ op: '-', line: a[head + x]!, a: head + x, b: head + y })
    }
  }
  while (x > 0 && y > 0) {
    x--
    y--
    edits.push({ op: ' ', line: a[head + x]!, a: head + x, b: head + y })
  }
  return edits.reverse()
}

/** A hunk's range as git writes it: `3,4`, `3` for one line, `2,0` (the line before) for none. */
function range(start: number, count: number): string {
  if (count === 1) return `${start + 1}`
  return `${count === 0 ? start : start + 1},${count}`
}

/**
 * The unified diff of `before` into `after`, headed `--- <a>` and `+++ <b>`: an empty string when
 * the two are the same. A side that is not there (an added or a deleted file) is named `/dev/null`.
 */
export function unifiedDiff(before: string, after: string, names: { readonly a: string; readonly b: string }): string {
  if (before === after) return ''
  const a = linesOf(before)
  const b = linesOf(after)
  const edits = editsOf(a.lines, b.lines)
  // The last line of a text with no new line at its end is a change of its own when the other ends with one.
  if (a.open !== b.open) {
    const lastA = edits.findLastIndex((e) => e.op !== '+' && e.a === a.lines.length - 1)
    const lastB = edits.findLastIndex((e) => e.op !== '-' && e.b === b.lines.length - 1)
    if (lastA >= 0 && lastA === lastB && edits[lastA]!.op === ' ') {
      const kept = edits[lastA]!
      edits.splice(lastA, 1, { ...kept, op: '-' }, { ...kept, op: '+' })
    }
  }
  const out = [`--- ${names.a}`, `+++ ${names.b}`]
  const changed = edits.map((e, i) => (e.op === ' ' ? -1 : i)).filter((i) => i >= 0)
  let i = 0
  while (i < changed.length) {
    // A hunk runs from the first change to the last one less than two contexts from the next.
    let last = i
    while (last + 1 < changed.length && changed[last + 1]! - changed[last]! <= 2 * CONTEXT + 1) last++
    const from = Math.max(0, changed[i]! - CONTEXT)
    const to = Math.min(edits.length - 1, changed[last]! + CONTEXT)
    const hunk = edits.slice(from, to + 1)
    const startA = hunk.find((e) => e.op !== '+')?.a ?? hunk[0]!.a
    const startB = hunk.find((e) => e.op !== '-')?.b ?? hunk[0]!.b
    const countA = hunk.filter((e) => e.op !== '+').length
    const countB = hunk.filter((e) => e.op !== '-').length
    out.push(`@@ -${range(countA === 0 ? hunk[0]!.a : startA, countA)} +${range(countB === 0 ? hunk[0]!.b : startB, countB)} @@`)
    for (const e of hunk) {
      out.push(`${e.op}${e.line}`)
      const open = e.op === '+' ? b.open && e.b === b.lines.length - 1 : a.open && e.a === a.lines.length - 1
      if (open && (e.op !== ' ' || b.open)) out.push('\\ No newline at end of file')
    }
    i = last + 1
  }
  return `${out.join('\n')}\n`
}
