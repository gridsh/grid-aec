/**
 * VEW-4: the preview page, the one viewer page of the plan in 2D and 3D that an agent's host shows
 * as an MCP App and `grid preview` serves as a local page.
 *
 * It draws only what it is given. Every picture comes from the tool server's page call
 * (`grid_preview_sync`): the 2D drawing as the viewer's own SVG (`pictureToSvg`, each part with
 * its `data-id`), the 3D model as a still taken through VEW-3's camera record, and with them the
 * shared record beside the plan: what the person selected, the parts the agent picked out and the
 * room it framed. A click on the 2D drawing returns the id of the part under it; a click on the 3D
 * picture asks the server which part it shows. Either is written to the record, where the agent
 * reads it, and in an MCP App also told to the host (`ui/update-model-context`).
 *
 * CMD-133: the person may also draw on the 2D drawing with a pen (an area, a line, an arrow or a
 * note, with a few words): the mark is sent as plan metres (`mark`), kept beside the plan, drawn
 * over the plan with the agent's answer, and listed under the drawing, where it can be taken out.
 *
 * CMD-134: with the Move pen the person drags a wall, a door, a window, an opening or a room near
 * one of its sides. A ghost of the part follows the pointer; letting go sends the part and the
 * drag (`ask`), never a change to the plan: the server keeps it as a request the agent carries out.
 *
 * The page reads the record and the plan again every half second as a local page and every second
 * and a half in a host, and draws again when either changed: the server answers a call that names
 * the revision the page has with nothing more when nothing changed.
 *
 * `previewPageMain` is written into the page as its own text (`previewPageHtml`), so it refers to
 * nothing outside its own body: no import, no constant of this module.
 */

/** What the page calls the tool server with: one tool call, answered with MCP's CallToolResult. */
export type PreviewCall = (name: string, args: Record<string, unknown>) => Promise<PreviewCallResult>

export interface PreviewCallResult {
  readonly content?: ReadonlyArray<{ readonly type: string; readonly text?: string; readonly data?: string; readonly mimeType?: string }>
  readonly structuredContent?: Record<string, unknown>
  readonly isError?: boolean
}

export { PREVIEW_RESOURCE_MIME, PREVIEW_RESOURCE_URI, PREVIEW_SYNC_TOOL } from './names'
import { live3dMain, type LiveCamera, type LiveModelData, type LiveView } from './live3d'

/** What a running page offers its tests: stop it, and look at what it holds. */
export interface PreviewPageHandle {
  stop(): void
  /** Resolves after the next read of the record and plan has been drawn. */
  synced(): Promise<void>
}

/**
 * The page's script. `call` is given in tests; a page reads `data-grid-mode` on its body to
 * choose: `local` calls `POST call` on the server it came from, `static` (VEW-110, `planViewer`)
 * answers its calls itself from the drawings and model written into the page and tells its parent
 * page what was selected, and anything else talks to the host over `postMessage`, as the MCP Apps
 * standard has it. `live` is the 3D view drawn in the page (`live3dMain`, VEW-110); without it, or
 * without WebGL, the 3D view is the server's still.
 */
export function previewPageMain(win: Window & typeof globalThis, given?: PreviewCall, live?: typeof live3dMain): PreviewPageHandle {
  const TOOL = 'grid_preview_sync'
  const doc = win.document
  const body = doc.body
  const local = body.getAttribute('data-grid-mode') === 'local'
  const fixed = body.getAttribute('data-grid-mode') === 'static'
  const every = local ? 500 : fixed ? 60000 : 1500
  const STILL_CLICK = 4

  type Result = PreviewCallResult
  type Box = { id: string; x: number; y: number; width: number; height: number }
  type Args = { [key: string]: unknown }
  type Camera = Args & { bearing: number; tilt: number; distance: number }
  type Shared = { view: string; floor: string | null; selected: { id: string; kind: string; floor: string } | null; selection?: Array<{ id: string; kind: string; floor: string }>; highlight: string[]; frame: string | null; note: string | null; changedBy: string | null; revision: number }

  const $ = (id: string): HTMLElement => doc.getElementById(id) as HTMLElement
  const stage2d = $('plan2d')
  const stage3d = $('plan3d') as HTMLImageElement
  const canvas3d = $('plan3dlive') as HTMLCanvasElement
  const walkButton = $('walk')
  const floorPick = $('floor') as HTMLSelectElement
  const status = $('status')
  const noteLine = $('note')
  const buttons = { '2d': $('view-2d'), '3d': $('view-3d') }
  // CMD-133: the pens, the words a mark carries and the list of marks.
  const PENS = ['select', 'area', 'line', 'arrow', 'note', 'move'] as const
  type Pen = (typeof PENS)[number]
  type Asked = { part: string; kind: string; way: string; about: number }
  type Shown = { id: string; shape: string; points: Array<[number, number]>; text: string | null; answer: string | null; ask?: Asked | null }
  // CMD-134: the part being dragged with the Move pen, its drawing and where the drag began.
  const DRAGGABLE = ['wall', 'door', 'window', 'opening', 'room']
  let dragging: { id: string; node: Element; from: [number, number]; to: [number, number] } | null = null
  const pens = new Map<Pen, HTMLElement>(PENS.map((p) => [p, $(`pen-${p}`)]))
  const markWords = $('mark-words') as HTMLInputElement
  const markList = $('marks')
  const SVG_NS = 'http://www.w3.org/2000/svg'
  let pen: Pen = 'select'
  let marks: Shown[] = []
  let stroke: Array<[number, number]> | null = null
  let kept: string | null = null

  let plan: string | undefined = body.getAttribute('data-grid-plan') || undefined
  let since = ''
  let record: Shared | null = null
  let parts = new Map<string, { kind: string; name: string | null }>()
  let boxes: Box[] = []
  let full: string | null = null
  let camera: Camera | null = null
  let shownAgentRevision = -1
  let lookedRevision = -1
  let stopped = false
  let timer: ReturnType<typeof setTimeout> | null = null
  let waiting: Array<() => void> = []
  let busy = false
  let started = false
  const dark = (): boolean => body.getAttribute('data-theme') === 'dark' || (body.getAttribute('data-theme') !== 'light' && !!win.matchMedia && win.matchMedia('(prefers-color-scheme: dark)').matches)
  // VEW-110: the model drawn in the page, when it has WebGL.
  let view3d: LiveView | null = null
  let modelShown: unknown = null
  let cutShown: string | null | undefined
  let allFloors = false

  // -- talking to the server ---------------------------------------------------------------------

  let nextId = 1
  const pending = new Map<number, { resolve: (value: unknown) => void; reject: (error: Error) => void }>()
  const send = (message: Record<string, unknown>): void => { win.parent.postMessage({ jsonrpc: '2.0', ...message }, '*') }
  const request = (method: string, params: Record<string, unknown>): Promise<unknown> => new Promise((resolve, reject) => {
    const id = nextId++
    pending.set(id, { resolve, reject })
    send({ id, method, params })
  })

  /**
   * VEW-110: a page written whole (`planViewer`) answers its own calls from what is written into it:
   * each floor's drawing, the parts, the model and its camera. Its record lives in the page, and each
   * selection is posted to the page it is embedded in.
   */
  const fixedCall = (): PreviewCall => {
    type Data = { planFile: string | null; floors: Array<{ id: string; name: string }>; parts: Array<{ id: string; kind: string; name: string | null; floor: string }>; drawings: Record<string, { svg: string; boxes: Box[] }>; model: unknown; camera: Camera | null; eyeHeight: number }
    const data = JSON.parse(doc.getElementById('grid-viewer-data')?.textContent ?? '{}') as Data
    const byId = new Map((data.parts ?? []).map((p) => [p.id, p]))
    const first = data.floors?.[0]?.id ?? ''
    let own: Shared = { view: '2d', floor: first, selected: null, selection: [], highlight: [], frame: null, note: null, changedBy: null, revision: 0 }
    let look3d: Camera | null = data.camera ?? null
    const listed = (): Array<{ id: string; kind: string; name: string | null; floor: string }> => (own.selection ?? []).flatMap((s) => (byId.has(s.id) ? [byId.get(s.id)!] : []))
    return async (_name, args) => {
      const before = JSON.stringify(own.selection)
      const next: Shared = { ...own }
      if (typeof args['floor'] === 'string' && data.drawings[args['floor']]) next.floor = args['floor']
      if (args['view'] === '2d' || args['view'] === '3d') next.view = args['view']
      if (args['camera'] && typeof args['camera'] === 'object') {
        look3d = args['camera'] as Camera
        next.view = '3d'
      }
      const id = typeof args['select'] === 'string' ? args['select'] : null
      if (id !== null && byId.has(id)) {
        const part = byId.get(id)!
        const one = { id, kind: part.kind, floor: part.floor }
        const now = next.selection ?? []
        next.selection = args['add'] !== true ? [one] : now.some((s) => s.id === id) ? now.filter((s) => s.id !== id) : [...now, one]
      }
      if (args['clear'] === true) next.selection = []
      next.selected = next.selection && next.selection.length > 0 ? next.selection[next.selection.length - 1]! : null
      const changed = JSON.stringify(next) !== JSON.stringify(own)
      if (changed) own = { ...next, changedBy: 'person', revision: own.revision + 1 }
      if (JSON.stringify(own.selection) !== before && win.parent !== win) win.parent.postMessage({ type: 'grid-viewer/selection', selection: listed() }, '*')
      const key = `${own.view}.${own.view === '2d' ? own.floor : ''}`
      const revision = `${key}.${own.revision}`
      const base = { changed, revision, planFile: data.planFile, record: own, selected: own.selected ? byId.get(own.selected.id) ?? null : null, selection: listed(), camera: look3d }
      if (typeof args['since'] === 'string' && args['since'].startsWith(`${key}.`)) return { structuredContent: { ...base, drawing: null } }
      const drawing = own.view === '3d'
        ? { view: '3d', floor: own.floor, camera: look3d, model: data.model, eyeHeight: data.eyeHeight }
        : { view: '2d', floor: own.floor, ...data.drawings[own.floor ?? first] }
      return { structuredContent: { ...base, floors: data.floors, parts: data.parts, drawing } }
    }
  }

  const call: PreviewCall = given ?? (fixed ? fixedCall() : local
    ? async (name, args) => {
      const reply = await win.fetch('call', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, arguments: args }) })
      return (await reply.json()) as Result
    }
    : (name, args) => request('tools/call', { name, arguments: args }) as Promise<Result>)

  const textOf = (result: Result): string => (result.content ?? []).filter((c) => c.type === 'text').map((c) => c.text ?? '').join('\n')
  const imageOf = (result: Result): string | null => {
    const image = (result.content ?? []).find((c) => c.type === 'image' && typeof c.data === 'string')
    return image ? `data:${image.mimeType ?? 'image/png'};base64,${image.data}` : null
  }

  /** The selection in one sentence for the host: every part, by id, kind and name. */
  const selectionText = (where: string): string => {
    const list = record?.selection ?? (record?.selected ? [record.selected] : [])
    if (list.length === 0) return `In Grid's preview${where} the person cleared the selection.`
    const each = list.map((s) => { const p = parts.get(s.id); return `${p?.kind ?? s.kind} "${s.id}"${p?.name ? ` (${p.name})` : ''}` })
    return `In Grid's preview${where} the person selected ${each.join(', ')}.`
  }

  /** Tells the host what the person selected, so the agent knows on its next turn. */
  const tellHost = (text: string, selected: unknown, selection: unknown): void => {
    if (local || given || fixed) return
    request('ui/update-model-context', { content: [{ type: 'text', text }], structuredContent: { selected, selection } }).catch(() => undefined)
  }

  // -- drawing -----------------------------------------------------------------------------------

  const svgOf = (): SVGSVGElement | null => stage2d.querySelector('svg')

  const mark = (): void => {
    const svg = svgOf()
    if (!record) return
    const highlight = new Set(record.highlight)
    const selected = new Set((record.selection ?? (record.selected ? [record.selected] : [])).map((part) => part.id))
    if (view3d) view3d.mark([...selected], [...highlight])
    if (!svg) return
    svg.querySelectorAll('[data-id]').forEach((node) => {
      const id = node.getAttribute('data-id') ?? ''
      const part = node.getAttribute('data-part')
      if (part === 'dimension') return
      node.classList.toggle('grid-hl', highlight.has(id))
      node.classList.toggle('grid-sel', selected.has(id))
    })
  }

  /** The room the agent framed, with a margin round it; the whole drawing without one. */
  const frameView = (): void => {
    const svg = svgOf()
    if (!svg || full === null) return
    const box = record?.frame ? boxes.find((b) => b.id === record!.frame) : undefined
    if (!box) {
      svg.setAttribute('viewBox', full)
      return
    }
    const margin = Math.max(box.width, box.height, 2) * 0.15 + 0.5
    svg.setAttribute('viewBox', `${box.x - margin} ${box.y - margin} ${box.width + margin * 2} ${box.height + margin * 2}`)
  }

  const words = (): void => {
    const selected = record?.selected
    const part = selected ? parts.get(selected.id) : undefined
    const count = record?.selection?.length ?? (selected ? 1 : 0)
    status.textContent = count > 1 ? `Selected: ${count} parts` : selected ? `Selected: ${selected.kind} ${part?.name ? `${part.name} (${selected.id})` : selected.id}` : 'Click a part to select it; shift-click adds more.'
    noteLine.textContent = record?.note ?? ''
    noteLine.hidden = !record?.note
    for (const view of ['2d', '3d'] as const) buttons[view].setAttribute('aria-pressed', String(record?.view === view))
    walkButton.hidden = canvas3d.hidden
    for (const [name, button] of pens) {
      button.setAttribute('aria-pressed', String(pen === name))
      const pressable = button as HTMLButtonElement
      pressable.disabled = record?.view === '3d' && name !== 'select'
    }
  }

  // -- the person's marks (CMD-133) --------------------------------------------------------------

  /** A point on the screen in plan metres (y up), through the drawing's view box, fitted in the middle. */
  const toPlan = (event: { clientX: number; clientY: number }): [number, number] | null => {
    const box = svgOf()?.getAttribute('viewBox')?.split(/[\s,]+/).map(Number)
    if (!box || box.length !== 4) return null
    const [vx, vy, vw, vh] = box as [number, number, number, number]
    const rect = stage2d.getBoundingClientRect()
    const scale = Math.min(rect.width / vw, rect.height / vh)
    if (!(scale > 0)) return null
    const x = vx + (event.clientX - (rect.left + (rect.width - vw * scale) / 2)) / scale
    const y = vy + (event.clientY - (rect.top + (rect.height - vh * scale) / 2)) / scale
    return [Math.round(x * 1000) / 1000, Math.round(-y * 1000) / 1000]
  }

  const svgNode = (tag: string, attributes: Record<string, string | number>, text?: string): SVGElement => {
    const node = doc.createElementNS(SVG_NS, tag) as SVGElement
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value))
    if (text !== undefined) node.textContent = text
    return node
  }

  /** One mark over the drawing: its shape, an arrow's head, and its id, words and answer beside it. */
  const markNodes = (shown: Shown, size: number, drawing: boolean): SVGElement => {
    const group = svgNode('g', { class: `grid-mark${drawing ? ' grid-mark-drawing' : ''}`, 'data-mark': shown.id })
    const at = shown.points.map(([x, y]) => [x, -y] as [number, number])
    const line = { 'vector-effect': 'non-scaling-stroke', fill: 'none' }
    const list = at.map(([x, y]) => `${x},${y}`).join(' ')
    if (shown.shape === 'area') group.append(svgNode('polygon', { ...line, points: list, class: 'grid-mark-area' }))
    else if (shown.shape !== 'note') group.append(svgNode('polyline', { ...line, points: list }))
    if (shown.shape === 'arrow' && at.length >= 2) {
      const [hx, hy] = at[at.length - 1]!
      const [px, py] = at[at.length - 2]!
      const length = Math.hypot(hx - px, hy - py) || 1
      const ux = (hx - px) / length
      const uy = (hy - py) / length
      const back = size * 1.2
      const wide = size * 0.5
      group.append(svgNode('polygon', { points: `${hx},${hy} ${hx - ux * back - uy * wide},${hy - uy * back + ux * wide} ${hx - ux * back + uy * wide},${hy - uy * back - ux * wide}`, class: 'grid-mark-head' }))
    }
    if (shown.shape === 'note') group.append(svgNode('circle', { cx: at[0]![0], cy: at[0]![1], r: size * 0.4, class: 'grid-mark-pin' }))
    if (!drawing) {
      const [lx, ly] = at[0]!
      group.append(svgNode('text', { x: lx + size * 0.6, y: ly - size * 0.4, 'font-size': size }, `${shown.id}${shown.text ? ` ${shown.text}` : ''}`))
      if (shown.answer) group.append(svgNode('text', { x: lx + size * 0.6, y: ly + size * 0.8, 'font-size': size * 0.9, class: 'grid-mark-answer' }, `\u21b3 ${shown.answer}`))
    }
    return group
  }

  /** The marks on the floor shown, and the one being drawn, in a group of their own over the drawing. */
  const drawMarks = (): void => {
    const svg = svgOf()
    if (!svg) return
    svg.querySelector('g[data-grid-marks]')?.remove()
    const box = (full ?? svg.getAttribute('viewBox') ?? '').split(/[\s,]+/).map(Number)
    const size = box.length === 4 && box[2]! > 0 ? Math.max(box[2]!, box[3]!) / 60 : 0.25
    const layer = svgNode('g', { 'data-grid-marks': '' })
    for (const shown of marks) layer.append(markNodes(shown, size, false))
    if (stroke && stroke.length > 0) layer.append(markNodes({ id: '', shape: pen === 'area' && stroke.length < 3 ? 'line' : pen, points: stroke, text: null, answer: null }, size, true))
    if (dragging) {
      // The ghost: the part's own drawing, moved with the pointer, and the arrow of the drag.
      const ghost = dragging.node.cloneNode(true) as Element
      ghost.removeAttribute('data-id')
      ghost.querySelectorAll('[data-id]').forEach((node) => node.removeAttribute('data-id'))
      ghost.setAttribute('class', 'grid-ghost')
      ghost.setAttribute('transform', `translate(${dragging.to[0] - dragging.from[0]} ${dragging.from[1] - dragging.to[1]})`)
      layer.append(ghost, markNodes({ id: '', shape: 'arrow', points: [dragging.from, dragging.to], text: null, answer: null }, size, true))
    }
    svg.append(layer)
  }

  /** The marks listed under the drawing, each with its words, the agent's answer and a button to take it out. */
  const listMarks = (): void => {
    markList.replaceChildren(...marks.map((shown) => {
      const item = doc.createElement('li')
      const said = doc.createElement('span')
      const asked = shown.ask ? `move ${shown.ask.kind} ${shown.ask.part} about ${shown.ask.about} m ${shown.ask.way}` : shown.shape
      said.textContent = `${shown.id} \u00b7 ${asked}${shown.text ? `: ${shown.text}` : ''}`
      item.append(said)
      if (shown.answer) {
        const answer = doc.createElement('span')
        answer.className = 'answer'
        answer.textContent = shown.answer
        item.append(answer)
      }
      const remove = doc.createElement('button')
      remove.type = 'button'
      remove.textContent = '\u00d7'
      remove.setAttribute('aria-label', `Take out ${shown.id}`)
      remove.setAttribute('data-unmark', shown.id)
      item.append(remove)
      return item
    }))
    markList.hidden = marks.length === 0
  }

  /** Sends the mark drawn, with the words typed, and tells the host. */
  const sendMark = (points: Array<[number, number]>): void => {
    const shape = pen === 'area' && points.length < 3 ? 'line' : pen
    const text = markWords.value.trim()
    if (shape === 'note' && !text) {
      status.textContent = 'Type the words of the note first, then click where it goes.'
      return
    }
    markWords.value = ''
    void change({ mark: { shape, points, ...(text ? { text } : {}) } }).then(() => {
      if (kept) tellHost(`In Grid's preview the person drew a mark. ${kept} Read the marks with grid_marks.`, record?.selected ?? null, record?.selection ?? [])
    })
  }

  let floorCount = 0
  /** The floor list; in the 3D view drawn in the page, with every floor at its head (VEW-110). */
  const floorsOf = (floors: Array<{ id: string; name: string }>, shown: string | null, every: boolean): void => {
    const listed = every ? [{ id: '', name: 'All floors' }, ...floors] : floors
    const now = listed.map((f) => f.id).join('\n')
    if (floorPick.getAttribute('data-floors') !== now) {
      floorPick.replaceChildren(...listed.map((f) => {
        const option = doc.createElement('option')
        option.value = f.id
        option.textContent = f.name
        return option
      }))
      floorPick.setAttribute('data-floors', now)
    }
    floorCount = floors.length
    floorPick.hidden = floors.length < 2
    if (every && allFloors) floorPick.value = ''
    else if (shown !== null) floorPick.value = shown
  }

  const take = (result: Result): void => {
    const data = result.structuredContent ?? {}
    if (result.isError) {
      status.textContent = textOf(result).split('\n').filter((line) => !line.startsWith('General guidance')).join(' ')
      return
    }
    if (typeof data['planFile'] === 'string') plan = data['planFile'] as string
    if (typeof data['revision'] === 'string') since = data['revision'] as string
    if (data['record']) record = data['record'] as Shared
    if (Array.isArray(data['marks'])) marks = data['marks'] as Shown[]
    kept = textOf(result).split('\n').find((line) => line.startsWith('Kept the mark ')) ?? null
    if (Array.isArray(data['parts'])) parts = new Map((data['parts'] as Array<{ id: string; kind: string; name: string | null }>).map((p) => [p.id, { kind: p.kind, name: p.name }]))
    const drawing = data['drawing'] as { view: string; floor: string; svg?: string; boxes?: Box[]; camera?: Camera; model?: LiveModelData; eyeHeight?: number } | null | undefined
    if (drawing) {
      const drawn3d = drawing.view === '3d' && drawing.model !== undefined && view3d !== null
      if (Array.isArray(data['floors'])) floorsOf(data['floors'] as Array<{ id: string; name: string }>, drawing.floor, drawn3d)
      if (drawing.view === '2d' && typeof drawing.svg === 'string') {
        const kept = svgOf()?.getAttribute('viewBox') ?? null
        const keep = full !== null && kept !== null && kept !== full
        stage2d.innerHTML = drawing.svg
        const svg = svgOf()
        if (svg) {
          full = svg.getAttribute('viewBox')
          svg.removeAttribute('width')
          svg.removeAttribute('height')
          // A drawing drawn again keeps the person's zoom; the agent's frame is set below.
          if (keep && kept !== null) svg.setAttribute('viewBox', kept)
        }
        boxes = drawing.boxes ?? []
        stage3d.hidden = true
        canvas3d.hidden = true
        stage2d.hidden = false
      } else if (drawn3d) {
        // VEW-110: the model, drawn and turned in the page; looked at through the record's camera when new.
        if (drawing.model !== modelShown) {
          // A plan changed while the person looks keeps their view; the first model opens at the record's camera.
          const first = modelShown === null
          view3d!.load(drawing.model!, typeof drawing.eyeHeight === 'number' ? drawing.eyeHeight : 0)
          modelShown = drawing.model
          cutShown = undefined
          if (first && drawing.camera) view3d!.look(drawing.camera as unknown as LiveCamera)
        }
        camera = drawing.camera ?? null
        stage2d.hidden = true
        stage3d.hidden = true
        canvas3d.hidden = false
        view3d!.draw()
      } else if (drawing.view === '3d') {
        const image = imageOf(result)
        if (image) stage3d.src = image
        camera = drawing.camera ?? null
        stage2d.hidden = true
        canvas3d.hidden = true
        stage3d.hidden = false
      }
    }
    if (view3d && modelShown !== null && record) {
      // The agent's camera, once per change it made; the person's own turns stay in the page.
      const agentCamera = (data['camera'] ?? null) as Camera | null
      if (agentCamera && record.changedBy === 'agent' && record.revision !== lookedRevision) {
        lookedRevision = record.revision
        view3d.look(agentCamera as unknown as LiveCamera)
        walkButton.setAttribute('aria-pressed', 'false')
      }
      if (agentCamera) camera = agentCamera
      const cutAt = allFloors || floorCount < 2 ? null : record.floor
      if (cutAt !== cutShown) {
        view3d.cut(cutAt)
        cutShown = cutAt
      }
    }
    if (record && record.changedBy === 'agent' && record.revision !== shownAgentRevision) {
      shownAgentRevision = record.revision
      frameView()
    } else if (drawing && drawing.view === '2d' && shownAgentRevision === -1) {
      shownAgentRevision = record?.revision ?? 0
      frameView()
    }
    mark()
    words()
    drawMarks()
    listMarks()
  }

  const sync = async (change: Args = {}): Promise<void> => {
    const asked: Args = { ...change }
    if (plan !== undefined) asked['plan'] = plan
    // A change always gets the whole answer back; a plain read names what the page has.
    // VEW-110: with the model drawn in the page, a turn or a click needs no drawing back either.
    const quiet = view3d !== null && modelShown !== null && Object.keys(change).every((key) => key === 'camera' || key === 'select' || key === 'add' || key === 'clear')
    if (since !== '' && (Object.keys(change).length === 0 || quiet)) asked['since'] = since
    asked['look'] = dark() ? 'dark' : 'working'
    if (view3d) asked['model'] = true
    try {
      take(await call(TOOL, asked))
    } catch (error) {
      status.textContent = `The preview could not reach Grid: ${(error as Error).message}`
    }
  }

  const loop = async (): Promise<void> => {
    if (stopped) return
    if (!busy) {
      busy = true
      await sync()
      busy = false
    }
    const done = waiting
    waiting = []
    for (const resolve of done) resolve()
    if (!stopped) timer = setTimeout(() => { void loop() }, every)
  }

  /**
   * One change the person made, sent at once, between the reads, and after the changes made
   * before it: two quick clicks waiting on a slow read are sent in the order they were made.
   */
  let changes: Promise<void> = Promise.resolve()
  const change = (asked: Args): Promise<void> => {
    changes = changes.then(async () => {
      while (busy) await new Promise((resolve) => setTimeout(resolve, 20))
      busy = true
      await sync(asked)
      busy = false
    })
    return changes
  }

  // -- the person's hands --------------------------------------------------------------------------

  let down: { x: number; y: number } | null = null
  let panFrom: { x: number; y: number; box: number[] } | null = null

  stage2d.addEventListener('pointerdown', (event) => {
    down = { x: event.clientX, y: event.clientY }
    if (pen === 'move') {
      panFrom = null
      const hit = (event.target as Element | null)?.closest?.('[data-id]')
      const id = hit && hit.getAttribute('data-part') !== 'dimension' ? hit.getAttribute('data-id') : null
      const at = toPlan(event)
      if (!hit || !id || !at || !DRAGGABLE.includes(parts.get(id)?.kind ?? '')) {
        status.textContent = 'Drag a wall, a door, a window, or a room by one of its sides.'
        return
      }
      dragging = { id, node: hit, from: at, to: at }
      return
    }
    if (pen !== 'select') {
      panFrom = null
      const at = toPlan(event)
      stroke = at ? [at] : null
      return
    }
    const svg = svgOf()
    const box = svg?.getAttribute('viewBox')?.split(/[\s,]+/).map(Number)
    panFrom = box && box.length === 4 ? { x: event.clientX, y: event.clientY, box } : null
  })
  stage2d.addEventListener('pointermove', (event) => {
    if (dragging && event.buttons !== 0) {
      const at = toPlan(event)
      if (at) dragging.to = at
      drawMarks()
      return
    }
    if (stroke && pen !== 'note' && event.buttons !== 0) {
      const at = toPlan(event)
      if (!at) return
      const last = stroke[stroke.length - 1]!
      const box = (svgOf()?.getAttribute('viewBox') ?? '').split(/[\s,]+/).map(Number)
      const step = box.length === 4 ? Math.max(box[2]!, box[3]!) / 150 : 0.05
      if (pen === 'area') { if (Math.hypot(at[0] - last[0], at[1] - last[1]) >= step) stroke.push(at) } else stroke = [stroke[0]!, at]
      drawMarks()
      return
    }
    const svg = svgOf()
    if (!panFrom || !svg || event.buttons === 0) return
    const scale = panFrom.box[2]! / Math.max(1, stage2d.clientWidth)
    svg.setAttribute('viewBox', `${panFrom.box[0]! - (event.clientX - panFrom.x) * scale} ${panFrom.box[1]! - (event.clientY - panFrom.y) * scale} ${panFrom.box[2]} ${panFrom.box[3]}`)
  })
  const still = (event: { clientX: number; clientY: number }): boolean => down === null || Math.hypot(event.clientX - down.x, event.clientY - down.y) <= STILL_CLICK
  stage2d.addEventListener('pointerup', (event) => {
    if (dragging) {
      const drag = dragging
      dragging = null
      const at = toPlan(event) ?? drag.to
      drawMarks()
      if (still(event)) return
      const text = markWords.value.trim()
      markWords.value = ''
      void change({ ask: { part: drag.id, from: drag.from, to: at, ...(text ? { text } : {}) } }).then(() => {
        if (kept) tellHost(`In Grid's preview the person dragged a part to ask for a change; the plan is unchanged. ${kept} Read it with grid_marks, make it or not, and answer it.`, record?.selected ?? null, record?.selection ?? [])
      })
      return
    }
    if (!stroke) return
    const drawn = stroke
    stroke = null
    const at = toPlan(event)
    if (pen === 'note') sendMark([drawn[0]!])
    else if (pen === 'area') sendMark(at && drawn.length > 0 ? [...drawn, at] : drawn)
    else if (at && drawn.length > 0 && !still(event)) sendMark([drawn[0]!, at])
    drawMarks()
  })
  /** A click on a part, on the drawing or (VEW-110) on the model drawn in the page: shown at once, then written. */
  const selectPart = (id: string | null, add: boolean, where: string): void => {
    if (id) {
      if (record) {
        const one = { id, kind: parts.get(id)?.kind ?? 'room', floor: record.floor ?? '' }
        const now = record.selection ?? (record.selected ? [record.selected] : [])
        const selection = !add ? [one] : now.some((s) => s.id === id) ? now.filter((s) => s.id !== id) : [...now, one]
        record = { ...record, selection, selected: selection.length > 0 ? selection[selection.length - 1]! : null }
      }
      mark()
      words()
      void change({ select: id, ...(add ? { add: true } : {}) }).then(() => tellHost(selectionText(where), record?.selected ?? null, record?.selection ?? []))
    } else if (!add) void change({ clear: true })
  }
  stage2d.addEventListener('click', (event) => {
    panFrom = null
    if (pen !== 'select') return
    if (!still(event)) return
    const hit = (event.target as Element | null)?.closest?.('[data-id]')
    const id = hit && hit.getAttribute('data-part') !== 'dimension' ? hit.getAttribute('data-id') : null
    selectPart(id, event.shiftKey, '')
  })
  stage2d.addEventListener('wheel', (event) => {
    const svg = svgOf()
    const box = svg?.getAttribute('viewBox')?.split(/[\s,]+/).map(Number)
    if (!svg || !box || box.length !== 4) return
    event.preventDefault()
    const factor = event.deltaY > 0 ? 1.15 : 1 / 1.15
    const rect = stage2d.getBoundingClientRect()
    const fx = rect.width > 0 ? (event.clientX - rect.left) / rect.width : 0.5
    const fy = rect.height > 0 ? (event.clientY - rect.top) / rect.height : 0.5
    const [x, y, w, h] = box as [number, number, number, number]
    svg.setAttribute('viewBox', `${x + w * fx * (1 - factor)} ${y + h * fy * (1 - factor)} ${w * factor} ${h * factor}`)
  }, { passive: false })
  stage2d.addEventListener('dblclick', () => frameView())

  let orbit: { x: number; y: number } | null = null
  stage3d.addEventListener('pointerdown', (event) => {
    event.preventDefault()
    orbit = { x: event.clientX, y: event.clientY }
    down = { x: event.clientX, y: event.clientY }
  })
  stage3d.addEventListener('pointerup', (event) => {
    if (!orbit) return
    const dx = event.clientX - orbit.x
    const dy = event.clientY - orbit.y
    orbit = null
    if (Math.hypot(dx, dy) <= STILL_CLICK) {
      // The picture is fitted inside the element, with bands on two sides: a click is read on the picture.
      const rect = stage3d.getBoundingClientRect()
      const natural = { width: stage3d.naturalWidth || rect.width, height: stage3d.naturalHeight || rect.height }
      const fit = Math.min(rect.width / natural.width, rect.height / natural.height)
      if (!(fit > 0)) return
      const left = rect.left + (rect.width - natural.width * fit) / 2
      const top = rect.top + (rect.height - natural.height * fit) / 2
      const x = (event.clientX - left) / (natural.width * fit)
      const y = (event.clientY - top) / (natural.height * fit)
      if (x < 0 || x > 1 || y < 0 || y > 1) return
      void change({ pick: { x, y }, ...(event.shiftKey ? { add: true } : {}) }).then(() => {
        if (record?.selected) tellHost(selectionText(' on the 3D model'), record.selected, record.selection ?? [])
      })
      return
    }
    if (!camera) return
    void change({ camera: { ...camera, bearing: camera.bearing - dx * 0.4, tilt: Math.max(-10, Math.min(89, camera.tilt + dy * 0.3)) } })
  })
  let zoomTimer: ReturnType<typeof setTimeout> | null = null
  let zoomBy = 1
  stage3d.addEventListener('wheel', (event) => {
    event.preventDefault()
    zoomBy *= event.deltaY > 0 ? 1.1 : 1 / 1.1
    if (zoomTimer) clearTimeout(zoomTimer)
    zoomTimer = setTimeout(() => {
      if (camera) void change({ camera: { ...camera, distance: Math.max(1, camera.distance * zoomBy) } })
      zoomBy = 1
    }, 250)
  }, { passive: false })

  buttons['2d'].addEventListener('click', () => { void change({ view: '2d' }) })
  for (const [name, button] of pens) {
    button.addEventListener('click', () => {
      pen = name
      stage2d.setAttribute('data-pen', name)
      if (name === 'note' && !markWords.value.trim()) markWords.focus()
      words()
    })
  }
  markList.addEventListener('click', (event) => {
    const id = (event.target as Element | null)?.closest?.('[data-unmark]')?.getAttribute('data-unmark')
    if (id) void change({ unmark: id })
  })
  buttons['3d'].addEventListener('click', () => { void change({ view: '3d' }) })
  floorPick.addEventListener('change', () => {
    // VEW-110: every floor, uncut, is the page's own choice; a floor is cut at and written.
    allFloors = floorPick.value === ''
    if (allFloors) {
      if (view3d) view3d.cut(null)
      cutShown = null
      return
    }
    void change({ floor: floorPick.value })
  })
  walkButton.addEventListener('click', () => {
    if (!view3d) return
    walkButton.setAttribute('aria-pressed', String(view3d.walk(walkButton.getAttribute('aria-pressed') !== 'true')))
  })

  // VEW-110: the 3D view drawn in the page, when the page has WebGL; the server's stills otherwise.
  if (live) {
    const made = live(win, canvas3d, {
      pick: (id, add) => selectPart(id !== null && parts.has(id) ? id : null, add, ' on the 3D model'),
      moved: (now) => { void change({ camera: now }) },
      paper: () => (dark() ? [0.11, 0.106, 0.098] : [0.984, 0.98, 0.969]),
    })
    view3d = made.ok ? made : null
  }
  if (fixed && !view3d) buttons['3d'].hidden = true

  // -- starting ----------------------------------------------------------------------------------

  const start = (): void => {
    if (started) return
    started = true
    void loop()
  }

  if (!local && !given && !fixed) {
    win.addEventListener('message', (event: MessageEvent) => {
      if (event.source !== win.parent) return
      const message = event.data as { id?: number; method?: string; params?: Args; result?: unknown; error?: { message?: string } }
      if (!message || typeof message !== 'object') return
      if (message.method === undefined && typeof message.id === 'number') {
        const waiter = pending.get(message.id)
        if (!waiter) return
        pending.delete(message.id)
        if (message.error) waiter.reject(new Error(message.error.message ?? 'refused'))
        else waiter.resolve(message.result)
        return
      }
      const params = message.params ?? {}
      if (message.method === 'ui/notifications/tool-input') {
        const args = (params['arguments'] ?? {}) as Args
        if (typeof args['plan'] === 'string') plan = args['plan']
        start()
      } else if (message.method === 'ui/notifications/tool-result') {
        const data = (params['structuredContent'] ?? {}) as Args
        if (typeof data['planFile'] === 'string') plan = data['planFile']
        start()
      } else if (message.method === 'ui/notifications/host-context-changed') {
        if (params['theme'] === 'dark' || params['theme'] === 'light') body.setAttribute('data-theme', params['theme'])
      } else if (message.method === 'ui/resource-teardown') {
        stopped = true
        if (timer) clearTimeout(timer)
        if (message.id !== undefined) send({ id: message.id, result: {} })
      } else if (message.method === 'ping' && message.id !== undefined) {
        send({ id: message.id, result: {} })
      }
    })
    void request('ui/initialize', { protocolVersion: '2026-01-26', appInfo: { name: 'grid-preview', version: '1' }, appCapabilities: {} }).then((result) => {
      const context = (result as { hostContext?: { theme?: string } } | null)?.hostContext
      if (context?.theme === 'dark' || context?.theme === 'light') body.setAttribute('data-theme', context.theme)
      send({ method: 'ui/notifications/initialized', params: {} })
      send({ method: 'ui/notifications/size-changed', params: { width: Math.round(body.scrollWidth), height: Math.max(480, Math.round(body.scrollHeight)) } })
      // A host that sends no tool input still gets the project's plan.
      setTimeout(start, 400)
    }, () => start())
  } else start()

  return {
    stop() {
      stopped = true
      if (timer) clearTimeout(timer)
    },
    synced: () => new Promise<void>((resolve) => { waiting.push(resolve) }),
  }
}

/** The page's look: the plan's paper and ink, the picked-out parts and the selection. */
const STYLE = `
:root { color-scheme: light dark; --paper: #fbfaf7; --ink: #1f1d1a; --soft: #6b665e; --line: #d9d5cc; --pick: #f2b705; --pick-ink: #b45309; --sel: #2563eb; --mark: #c026d3; }
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { --paper: #1c1b19; --ink: #ece9e2; --soft: #a39e94; --line: #3a3833; } }
body[data-theme="dark"] { --paper: #1c1b19; --ink: #ece9e2; --soft: #a39e94; --line: #3a3833; }
* { box-sizing: border-box; }
html, body { margin: 0; height: 100%; }
body { display: flex; flex-direction: column; min-height: 480px; background: var(--paper); color: var(--ink); font: 14px/1.4 system-ui, -apple-system, "Segoe UI", sans-serif; }
header { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; padding: 8px 12px; border-bottom: 1px solid var(--line); }
header .views { display: inline-flex; border: 1px solid var(--line); border-radius: 6px; overflow: hidden; }
#walk { border: 1px solid var(--line); border-radius: 6px; }
#walk[aria-pressed="true"] { background: var(--ink); color: var(--paper); }
header button { font: inherit; border: 0; padding: 4px 12px; background: transparent; color: var(--ink); cursor: pointer; }
header button[aria-pressed="true"] { background: var(--ink); color: var(--paper); }
header select { font: inherit; padding: 3px 6px; background: var(--paper); color: var(--ink); border: 1px solid var(--line); border-radius: 6px; }
#status { color: var(--soft); flex: 1 1 200px; overflow-wrap: anywhere; }
main { position: relative; flex: 1 1 auto; min-height: 360px; overflow: hidden; }
#plan2d, #plan3d, #plan3dlive { position: absolute; inset: 0; width: 100%; height: 100%; }
#plan3dlive { display: block; cursor: grab; touch-action: none; outline: none; }
[hidden] { display: none !important; }
#plan2d { cursor: grab; touch-action: none; }
#plan2d svg { width: 100%; height: 100%; display: block; }
#plan3d { object-fit: contain; cursor: grab; touch-action: none; user-select: none; -webkit-user-drag: none; }
#note { margin: 0; padding: 8px 12px; border-top: 1px solid var(--line); }
#plan2d .grid-hl[data-part="room"] { fill: var(--pick) !important; fill-opacity: 0.45 !important; }
#plan2d .grid-hl:not([data-part="room"]) { stroke: var(--pick-ink) !important; stroke-width: 0.12 !important; }
#plan2d .grid-sel[data-part="room"] { fill: var(--sel) !important; fill-opacity: 0.22 !important; }
#plan2d .grid-sel:not([data-part="room"]) { stroke: var(--sel) !important; stroke-width: 0.12 !important; }
#plan2d [data-id] { cursor: pointer; }
#plan2d[data-pen]:not([data-pen="select"]), #plan2d[data-pen]:not([data-pen="select"]) [data-id] { cursor: crosshair; }
header input { font: inherit; padding: 3px 6px; background: var(--paper); color: var(--ink); border: 1px solid var(--line); border-radius: 6px; flex: 0 1 220px; min-width: 120px; }
header button:disabled { opacity: 0.4; cursor: default; }
#plan2d .grid-mark { stroke: var(--mark); stroke-width: 2.5; fill: var(--mark); pointer-events: none; }
#plan2d .grid-mark polygon.grid-mark-area { fill: var(--mark); fill-opacity: 0.12; stroke-dasharray: 6 4; }
#plan2d .grid-mark polyline { fill: none; }
#plan2d .grid-mark polygon, #plan2d .grid-mark polyline, #plan2d .grid-mark circle { vector-effect: non-scaling-stroke; }
#plan2d .grid-mark text { stroke: var(--paper); stroke-width: 0.04; paint-order: stroke; font-family: system-ui, sans-serif; }
#plan2d .grid-mark text.grid-mark-answer { fill: var(--ink); font-style: italic; }
#plan2d .grid-mark-drawing { opacity: 0.7; }
#plan2d .grid-ghost, #plan2d .grid-ghost * { opacity: 0.5; stroke: var(--mark) !important; pointer-events: none; }
#marks { margin: 0; padding: 6px 12px; border-top: 1px solid var(--line); list-style: none; max-height: 30vh; overflow-y: auto; }
#marks li { display: flex; flex-wrap: wrap; gap: 4px 12px; align-items: baseline; padding: 2px 0; }
#marks li .answer { color: var(--soft); font-style: italic; flex: 1 1 200px; }
#marks li button { font: inherit; margin-left: auto; border: 1px solid var(--line); border-radius: 6px; background: transparent; color: var(--ink); cursor: pointer; padding: 0 8px; }
`

const BODY = `
<header>
  <span class="views" role="group" aria-label="View"><button id="view-2d" type="button" aria-pressed="true">2D</button><button id="view-3d" type="button" aria-pressed="false">3D</button></span>
  <select id="floor" aria-label="Floor" hidden></select>
  <button id="walk" type="button" aria-pressed="false" hidden title="Walk at eye height: arrow keys or W, A, S, D, drag to look">Walk</button>
  <span class="views" role="group" aria-label="Mark"><button id="pen-select" type="button" aria-pressed="true">Select</button><button id="pen-area" type="button" aria-pressed="false">Area</button><button id="pen-line" type="button" aria-pressed="false">Line</button><button id="pen-arrow" type="button" aria-pressed="false">Arrow</button><button id="pen-note" type="button" aria-pressed="false">Note</button><button id="pen-move" type="button" aria-pressed="false" title="Drag a part to ask the agent to move it">Move</button></span>
  <input id="mark-words" type="text" maxlength="200" aria-label="Words for a mark" placeholder="Words for a mark">
  <span id="status" role="status">Reading the plan…</span>
</header>
<main>
  <div id="plan2d" aria-label="The floor plan; click a part to select it"></div>
  <img id="plan3d" alt="The 3D model of the plan; drag to turn it, click a part to select it" hidden>
  <canvas id="plan3dlive" tabindex="0" aria-label="The 3D model of the plan; drag to turn it, the wheel to zoom, right-drag to move it, click a part to select it" hidden></canvas>
</main>
<ul id="marks" aria-label="Your marks" hidden></ul>
<p id="note" hidden></p>
`

function escapeAttribute(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function pageHtml(attributes: string, title: string, data: string): string {
  // The script is the functions' own text: each must refer to nothing outside its body.
  const script = `(${previewPageMain.toString()})(window, undefined, ${live3dMain.toString()});`.replace(/<\/script/gi, '<\\/script')
  return `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>${title}</title>\n<style>${STYLE}</style>\n</head>\n<body${attributes}>${BODY}${data}<script>${script}</script>\n</body>\n</html>\n`
}

/**
 * The page as one HTML text: its look, its body and its script, with nothing loaded from
 * anywhere else, as an MCP App's default content security policy needs. `local` names the plan
 * a local page shows, and makes it call the server it came from.
 */
export function previewPageHtml(local?: { readonly plan: string | null }): string {
  const attributes = local ? ` data-grid-mode="local"${local.plan === null ? '' : ` data-grid-plan="${escapeAttribute(local.plan)}"`}` : ''
  return pageHtml(attributes, 'Grid preview', '')
}

/** VEW-110: what a page written whole holds: what the tool server would answer it, worked out once. */
export interface ViewerPageData {
  readonly planFile: string | null
  readonly floors: ReadonlyArray<{ readonly id: string; readonly name: string }>
  readonly parts: ReadonlyArray<{ readonly id: string; readonly kind: string; readonly name: string | null; readonly floor: string }>
  /** Each floor's drawing, by floor id: the viewer's SVG, each part with its `data-id`, and each part's box. */
  readonly drawings: Readonly<Record<string, { readonly svg: string; readonly boxes: ReadonlyArray<{ readonly id: string; readonly x: number; readonly y: number; readonly width: number; readonly height: number }> }>>
  readonly model: unknown
  readonly camera: unknown
  readonly eyeHeight: number
}

/**
 * VEW-110: the same page, written whole with the plan's drawings and model, for a developer to
 * embed (`planViewer` in the library): it calls nothing, answers its own calls, and posts each
 * selection to the page it is in as `{ type: 'grid-viewer/selection', selection }`.
 */
export function viewerPageHtml(data: ViewerPageData, title = 'Grid viewer'): string {
  // JSON inside a script element: no "<" may end it early.
  const json = JSON.stringify(data).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029')
  return pageHtml(' data-grid-mode="static"', escapeAttribute(title), `<script type="application/json" id="grid-viewer-data">${json}</script>`)
}
