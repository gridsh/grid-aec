/**
 * CMD-145: `grid help <topic>` and `grid_help` with `topic`. A topic is a page of `docs/` as the
 * tool server serves it (`grid://docs/<page>`, `DOC_PAGES`), the guide for agents (`guide`), or one
 * section of a page (`<page>#<section>`, the section's anchor as the page's contents list gives
 * it). A topic with no section answers with the page's first section: its heading, the line on when to
 * read it and its introduction, which comes before its first `##`, with every section named.
 *
 * Pure: it reads the pages the build holds and touches no file at run time.
 */
import { DOC_PAGES } from './docPages'
import { agentGuide } from './guide'

/** The topic that is the guide for agents, `grid://guide`. */
export const GUIDE_TOPIC = 'guide'

/** One heading of a page: its level, its text and the anchor the page's contents list links it by. */
export interface PageSection {
  readonly level: number
  readonly title: string
  readonly anchor: string
  /** The line the heading is on, from 0. */
  readonly line: number
}

/** One topic of the list `grid help` gives. */
export interface TopicLine {
  readonly name: string
  readonly title: string
  readonly description: string
}

/** What a topic answers with: the text, and the sections the page has. */
export interface TopicAnswer {
  readonly page: string
  readonly title: string
  readonly section: string | null
  readonly text: string
  readonly sections: readonly { readonly anchor: string; readonly title: string }[]
}

/** A heading's anchor as a page's contents list writes it: lower case, no marks, spaces as hyphens. */
export function anchorOf(heading: string): string {
  return heading.trim().toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, '').replace(/\s/g, '-')
}

/** The topics, in the order `grid help` lists them: the guide first, then the pages as the resources list them. */
export function topicList(): TopicLine[] {
  return [
    { name: GUIDE_TOPIC, title: 'Guide for agents', description: 'One script that imports grid-aec, then rooms text, then where to read more. Read it before a first plan.' },
    ...Object.entries(DOC_PAGES).map(([name, { title, description }]) => ({ name, title, description })),
  ]
}

/** The topics as `grid help` and `grid_help` list them, one line each. */
export function topicLines(): string[] {
  const topics = topicList()
  const width = Math.max(...topics.map((topic) => topic.name.length))
  return topics.map((topic) => `  ${topic.name.padEnd(width)}  ${topic.title}`)
}

/** What `grid help` says after the overview: the topics, one line each, and how to ask for one. */
export function topicsOverview(): string {
  return `Topics, each a page of the documentation (grid help <topic>, or grid help <topic>#<section>; a topic that is also a command, such as areas, is the page when written areas.md):\n${topicLines().join('\n')}`
}

/** A topic's refusal, with the commands `grid help` also takes. */
export function andCommands(message: string, commands: readonly string[]): string {
  return `${message}\nOr one of its commands: ${commands.join(', ')}.`
}

/** The refusal of `grid help` with more than one thing after it. */
export function oneTopicOnly(asked: readonly string[]): string {
  return `help takes one command or topic: got ${asked.join(' ')}.`
}

/** Every heading of a markdown page outside its code blocks. */
export function sectionsOf(page: string): PageSection[] {
  const found: PageSection[] = []
  let fenced = false
  page.split('\n').forEach((text, line) => {
    if (/^\s*```/.test(text)) fenced = !fenced
    const heading = fenced ? null : /^(#{1,4}) (.+)$/.exec(text)
    if (heading !== null) found.push({ level: heading[1]!.length, title: heading[2]!.trim(), anchor: anchorOf(heading[2]!), line })
  })
  return found
}

/** The page as markdown text, by topic name: the guide as written, or a page of `docs/`. Null for a name that is neither. */
async function pageText(name: string): Promise<{ title: string; text: string } | null> {
  if (name === GUIDE_TOPIC) return { title: 'Guide for agents', text: agentGuide() }
  if (!Object.hasOwn(DOC_PAGES, name)) return null
  const page = DOC_PAGES[name]!
  return { title: page.title, text: (await page.load()).default }
}

/** The name a person typed, as a topic: `areas.md` is `areas`, and the section after `#`. */
export function parseTopic(asked: string): { page: string; section: string | null } {
  const [first = '', ...rest] = asked.trim().split('#')
  const page = first.replace(/^docs\//, '').replace(/\.md$/, '')
  const section = rest.join('#').trim()
  return { page, section: section === '' ? null : section }
}

/** The answer for a topic that is not one: what was asked, then every topic. */
export function unknownTopic(asked: string): string {
  return `There is no help topic ${JSON.stringify(asked)}. Its topics:\n${topicLines().join('\n')}`
}

/** The refusal for a section a page does not have: its sections by anchor. */
function unknownSection(page: string, section: string, sections: readonly PageSection[]): string {
  const listed = sections.filter((one) => one.level === 2).map((one) => `  ${page}#${one.anchor}  ${one.title}`)
  return `The topic ${page} has no section ${JSON.stringify(section)}. Its sections:\n${listed.join('\n')}`
}

/**
 * The text for a topic, or why there is none. A page gives its first section and lists its sections; `<page>#<section>` gives that section whole, with the sections inside it.
 */
export async function readTopic(asked: string): Promise<{ ok: true; answer: TopicAnswer } | { ok: false; message: string }> {
  const { page, section } = parseTopic(asked)
  const loaded = await pageText(page)
  if (loaded === null) return { ok: false, message: unknownTopic(asked) }
  const lines = loaded.text.split('\n')
  const headings = sectionsOf(loaded.text)
  const tops = headings.filter((one) => one.level === 2)
  const sections = tops.map(({ anchor, title }) => ({ anchor, title }))
  if (section !== null) {
    const wanted = anchorOf(section)
    const at = headings.findIndex((one) => one.level >= 2 && (one.anchor === wanted || one.anchor === section))
    if (at < 0) return { ok: false, message: unknownSection(page, section, headings) }
    const start = headings[at]!
    const end = headings.slice(at + 1).find((one) => one.level <= start.level)
    return { ok: true, answer: { page, title: loaded.title, section: start.anchor, text: lines.slice(start.line, end === undefined ? undefined : end.line).join('\n').trimEnd(), sections } }
  }
  // The guide is one page of about 150 lines: it is given whole.
  if (page === GUIDE_TOPIC) return { ok: true, answer: { page, title: loaded.title, section: null, text: loaded.text.trimEnd(), sections } }
  // A page's first section is what comes before its first `##`: its heading, the line on when to
  // read it and the introduction. The sections are named straight after the opening line, so an
  // answer that is shortened still lists them.
  const first = tops[0]
  const intro = lines.slice(0, first === undefined ? undefined : first.line)
  const firstBlank = intro.findIndex((line, at) => at > 0 && line.trim() === '' && intro.slice(1, at).some((one) => one.trim() !== ''))
  const head = firstBlank < 0 ? intro : intro.slice(0, firstBlank)
  const rest = firstBlank < 0 ? [] : intro.slice(firstBlank)
  const listed = tops.map((one) => `  ${page}#${one.anchor}  ${one.title}`)
  const text = [
    head.join('\n').trimEnd(),
    ...(listed.length === 0 ? [] : [`\nThe sections of this page (grid help ${page}#<section> gives one whole):\n${listed.join('\n')}`]),
    rest.join('\n').trimEnd(),
  ].filter((part) => part !== '').join('\n')
  return { ok: true, answer: { page, title: loaded.title, section: null, text, sections } }
}
