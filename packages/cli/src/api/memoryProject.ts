/**
 * CMD-147: a project folder held in memory, so the library runs a tool exactly as the tool server
 * and the commands run it, and reaches no disk. Its files are bytes in a map; a path is checked as
 * a project folder's is (`pathProblem`) and refused when it leads outside. It holds no link and is
 * in no repository, so a plan's change log is kept beside it, in memory too.
 */
import path from 'path'
import { PathRefused, pathProblem, Project, quoted, TEXT_FILE_MAX_BYTES } from '../fs/projectFiles'
import { decodeText, TextNotDecoded } from '../fs/textEncoding'

/** Where the folder in memory stands: a name no disk is asked about. */
const ROOT = path.resolve(path.sep, 'grid-in-memory')

function errno(code: string, message: string): NodeJS.ErrnoException {
  return Object.assign(new Error(`${code}: ${message}`), { code })
}

/** A project folder in memory: its files by their path below the folder, with `/` between names. */
export interface MemoryProject {
  readonly project: Project
  /** Every file, by its path below the folder. */
  readonly files: ReadonlyMap<string, Uint8Array>
}

/** A folder in memory holding `files` (text or bytes, by path below the folder). */
export function memoryProject(given: Readonly<Record<string, string | Uint8Array>> = {}): MemoryProject {
  const files = new Map<string, Uint8Array>()
  const folders = new Set<string>([''])
  const below = (real: string): string => path.relative(ROOT, real).split(path.sep).join('/')
  const located = (name: unknown): string => {
    if (typeof name !== 'string') throw new PathRefused('A path must be text.')
    const problem = pathProblem(name)
    if (problem !== null) throw new PathRefused(`${quoted(name)} is refused: ${problem}. Grid reads and writes only files inside the project folder.`)
    const real = path.resolve(ROOT, name.replace(/\\/g, '/'))
    const rel = path.relative(ROOT, real)
    if (rel === '..' || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel)) throw new PathRefused(`${quoted(name)} is outside the project folder. Grid reads and writes only files inside it.`)
    return real
  }
  const isFolder = (key: string): boolean => folders.has(key)
  const holdFolders = (key: string): void => {
    for (let at = path.posix.dirname(key); at !== '.' && at !== ''; at = path.posix.dirname(at)) folders.add(at)
  }
  const store = (key: string, data: string | Uint8Array): void => {
    files.set(key, typeof data === 'string' ? new Uint8Array(Buffer.from(data, 'utf8')) : new Uint8Array(data))
    holdFolders(key)
  }
  for (const [name, data] of Object.entries(given)) store(below(located(name)), data)
  const bytesOf = (name: string, maxBytes: number): { key: string; bytes: Uint8Array; real: string } => {
    const real = located(name)
    const key = below(real)
    if (isFolder(key)) throw errno('EISDIR', `${quoted(name)} is a folder`)
    const bytes = files.get(key)
    if (bytes === undefined) throw errno('ENOENT', `no such file ${quoted(name)}`)
    if (bytes.length > maxBytes) throw errno('EFBIG', `${quoted(name)} is larger than ${maxBytes} bytes`)
    return { key, bytes, real }
  }
  const writable = (name: string): string => {
    const real = located(name)
    const key = below(real)
    if (isFolder(key)) throw errno('EISDIR', `${quoted(name)} is a folder`)
    for (let at = path.posix.dirname(key); at !== '.' && at !== ''; at = path.posix.dirname(at)) {
      if (files.has(at)) throw errno('ENOTDIR', `a name on the way to ${quoted(name)} is a file, not a folder`)
    }
    return real
  }
  const project = Object.assign(Object.create(Project.prototype) as Project, {
    folder: ROOT,
    gitKeep: () => null,
    resolve: (name: string) => located(name),
    readText: (name: string, maxBytes: number = TEXT_FILE_MAX_BYTES) => {
      const { bytes, real } = bytesOf(name, maxBytes)
      try {
        return { text: decodeText(Buffer.from(bytes)).text, real }
      } catch (error) {
        if (error instanceof TextNotDecoded) throw new TextNotDecoded(`${name} ${error.message}`)
        throw error
      }
    },
    readBytes: (name: string, maxBytes: number) => new Uint8Array(bytesOf(name, maxBytes).bytes),
    readTextIfThere: (name: string): string | null => {
      const key = below(located(name))
      return files.has(key) ? project.readText(name).text : null
    },
    folderNames: (name: string): string[] => {
      const key = below(located(name))
      if (!isFolder(key)) return []
      const prefix = key === '' ? '' : `${key}/`
      const names = new Set<string>()
      for (const entry of [...files.keys(), ...folders]) {
        if (entry !== key && entry.startsWith(prefix)) names.add(entry.slice(prefix.length).split('/')[0]!)
      }
      return [...names].filter((entry) => entry !== '').sort()
    },
    isLinked: (name: string) => {
      located(name)
      return false
    },
    writeFile: (name: string, data: string | Uint8Array) => {
      const real = writable(name)
      store(below(real), data)
      return real
    },
    writable,
    appendText: (name: string, text: string) => {
      const real = writable(name)
      const key = below(real)
      const earlier = files.get(key)
      store(key, earlier === undefined ? text : Buffer.concat([Buffer.from(earlier), Buffer.from(text, 'utf8')]))
      return real
    },
    exists: (name: string) => {
      const key = below(located(name))
      return files.has(key) || isFolder(key)
    },
    createFile: (name: string, data: string | Uint8Array) => {
      const real = writable(name)
      const key = below(real)
      if (files.has(key)) throw errno('EEXIST', `${quoted(name)} is already there`)
      store(key, data)
      return real
    },
    removeFile: (name: string) => {
      const key = below(located(name))
      if (isFolder(key)) throw errno('EISDIR', `${quoted(name)} is a folder`)
      files.delete(key)
    },
    makeFolder: (name: string) => {
      const real = located(name)
      const key = below(real)
      if (files.has(key)) throw errno('ENOTDIR', `${quoted(name)} is a file, not a folder`)
      folders.add(key)
      holdFolders(key)
      return real
    },
    relative: (real: string) => below(real),
    shown: (real: string) => below(real),
  })
  return { project, files }
}
