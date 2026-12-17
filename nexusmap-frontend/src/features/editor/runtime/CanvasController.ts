import type { NodeColorTheme } from '../model/nodeColorThemes'
import type { Camera, Document, Id, MapNode, Point } from '../model/types'
import type { EditorStores } from '../state/createEditorStores'
import type { Gesture } from '../state/createInteractionStore'
import {
  colorThemeCommand,
  createChildCommand,
  deleteSubtreesCommand,
  moveCommand,
  renameCommand,
  type EditCommand,
} from '../model/commands'
import { rootId } from '../model/invariants'
import {
  clampZoom,
  fitBounds,
  normalizeWheel,
  screenToWorld,
  worldToScreen,
  zoomAt,
} from '../engine/coordinates'
import {
  enclosingRect,
  nodeBounds,
  rectFromPoints,
  viewportBounds,
} from '../engine/bounds'
import { cubicPath, type CubicPath } from '../engine/edges'
import { LinearAABBIndex } from '../engine/spatialIndex'
import { GEOMETRY } from '../engine/geometryConfig'
import { ElementRegistry } from './elementRegistry'
import { createFrameScheduler } from './frameScheduler'
import { publishVisibility } from './visibilityController'

const midpoint = (a: Point, b: Point): Point => ({
  x: (a.x + b.x) / 2,
  y: (a.y + b.y) / 2,
})
const distance = (a: Point, b: Point): number =>
  Math.hypot(a.x - b.x, a.y - b.y)
const isTextInput = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement &&
  Boolean(target.closest('input, textarea, select, [contenteditable="true"]'))

/** Sole writer of world/node transforms and SVG path data. Constructing is inert;
 * attach() owns every native listener/subscription and returns its cleanup. */
export class CanvasController {
  readonly stores: EditorStores
  readonly elements = new ElementRegistry()
  readonly nodeIndex = new LinearAABBIndex()
  readonly edgeIndex = new LinearAABBIndex()
  private readonly paths = new Map<Id, CubicPath>()
  private readonly adjacency = new Map<Id, Set<Id>>()
  private readonly pointers = new Map<number, Point>()
  private readonly pointerCaptureTargets = new Map<number, Element>()
  private readonly scheduler = createFrameScheduler(() => this.processInput())
  private viewport: HTMLDivElement | null = null
  private origin: Point = { x: 0, y: 0 }
  private spacePressed = false
  private initialized = false
  private wheel: Readonly<{
    anchor: Point
    x: number
    y: number
    zoom: boolean
  }> | null = null
  private cleanup: (() => void) | null = null

  constructor(stores: EditorStores) {
    this.stores = stores
  }
  private get map(): Document {
    return this.stores.document.getState().document
  }
  private get camera(): Camera {
    return this.stores.interaction.getState().camera
  }
  private local(point: Point): Point {
    return { x: point.x - this.origin.x, y: point.y - this.origin.y }
  }
  private position(node: MapNode): Point {
    const gesture = this.stores.interaction.getState().gesture
    const original =
      gesture.type === 'drag' ? gesture.original[node.id] : undefined
    return original && gesture.type === 'drag'
      ? { x: original.x + gesture.delta.x, y: original.y + gesture.delta.y }
      : node.position
  }
  private refreshOrigin = (): void => {
    const rect = this.viewport?.getBoundingClientRect()
    if (rect) this.origin = { x: rect.left, y: rect.top }
  }
  registerWorld = (element: HTMLDivElement | null): void => {
    this.elements.world = element
    this.paintCamera()
  }
  registerMarquee = (element: HTMLDivElement | null): void => {
    this.elements.marquee = element
    this.paintMarquee()
  }
  registerNode = (id: Id, element: HTMLDivElement | null): void => {
    if (!element) {
      this.elements.nodes.delete(id)
      return
    }
    this.elements.nodes.set(id, element)
    const node = this.map.nodesById[id]
    if (node) this.paintNode(node)
  }
  registerEdge = (id: Id, element: SVGPathElement | null): void => {
    if (!element) {
      this.elements.edges.delete(id)
      return
    }
    this.elements.edges.set(id, element)
    const path = this.paths.get(id)
    if (path) element.setAttribute('d', path.d)
  }
  private paintNode(node: MapNode): void {
    const position = this.position(node)
    const element = this.elements.nodes.get(node.id)
    if (element)
      element.style.transform = `translate(${position.x}px, ${position.y}px)`
  }
  private updateEdge(id: Id): void {
    const edge = this.map.edgesById[id]
    if (!edge) {
      this.paths.delete(id)
      this.edgeIndex.delete(id)
      return
    }
    const source = this.map.nodesById[edge.sourceId],
      target = this.map.nodesById[edge.targetId]
    if (!source || !target) return
    const path = cubicPath(
      source,
      target,
      this.position(source),
      this.position(target),
    )
    this.paths.set(id, path)
    this.edgeIndex.set(id, path.bounds)
    this.elements.edges.get(id)?.setAttribute('d', path.d)
  }
  private rebuildGeometry(): void {
    this.nodeIndex.clear()
    this.edgeIndex.clear()
    this.paths.clear()
    this.adjacency.clear()
    for (const node of Object.values(this.map.nodesById)) {
      this.nodeIndex.set(node.id, nodeBounds(node, this.position(node)))
      this.paintNode(node)
    }
    for (const edge of Object.values(this.map.edgesById)) {
      for (const id of [edge.sourceId, edge.targetId]) {
        let edges = this.adjacency.get(id)
        if (!edges) {
          edges = new Set()
          this.adjacency.set(id, edges)
        }
        edges.add(edge.id)
      }
      this.updateEdge(edge.id)
    }
  }
  private updateDocumentGeometry(previous: Document): void {
    const map = this.map
    const edges = Object.values(map.edgesById)
    const topologyChanged =
      map.nodeOrder.length !== previous.nodeOrder.length ||
      map.nodeOrder.some((id, index) => id !== previous.nodeOrder[index]) ||
      edges.length !== Object.keys(previous.edgesById).length ||
      edges.some((edge) => edge !== previous.edgesById[edge.id])
    if (topologyChanged) {
      this.rebuildGeometry()
      return
    }
    const incident = new Set<Id>()
    for (const node of Object.values(map.nodesById)) {
      const before = previous.nodesById[node.id]
      if (before?.position === node.position && before.size === node.size)
        continue
      this.nodeIndex.set(node.id, nodeBounds(node, this.position(node)))
      this.paintNode(node)
      for (const edge of this.adjacency.get(node.id) ?? []) incident.add(edge)
    }
    for (const edge of incident) this.updateEdge(edge)
  }
  private updatePreview(previous: Gesture, current: Gesture): void {
    const ids = new Set<Id>([
      ...Object.keys(previous.type === 'drag' ? previous.original : {}),
      ...Object.keys(current.type === 'drag' ? current.original : {}),
    ])
    const edges = new Set<Id>()
    for (const id of ids) {
      const node = this.map.nodesById[id]
      if (node) {
        this.nodeIndex.set(id, nodeBounds(node, this.position(node)))
        this.paintNode(node)
      }
      for (const edge of this.adjacency.get(id) ?? []) edges.add(edge)
    }
    for (const edge of edges) this.updateEdge(edge)
  }
  private paintCamera(): void {
    const { pan, zoom } = this.camera
    if (this.elements.world)
      this.elements.world.style.transform = `matrix(${zoom}, 0, 0, ${zoom}, ${pan.x}, ${pan.y})`
  }
  private paintMarquee(): void {
    const element = this.elements.marquee
    if (!element) return
    const gesture = this.stores.interaction.getState().gesture
    element.hidden = gesture.type !== 'marquee'
    if (gesture.type === 'marquee') {
      const rect = rectFromPoints(
        worldToScreen(gesture.start, this.camera),
        worldToScreen(gesture.end, this.camera),
      )
      Object.assign(element.style, {
        transform: `translate(${rect.x}px, ${rect.y}px)`,
        width: `${rect.width}px`,
        height: `${rect.height}px`,
      })
    }
  }
  private paint(): void {
    this.paintCamera()
    this.paintMarquee()
    const { viewport, gesture } = this.stores.interaction.getState(),
      ui = this.stores.ui.getState()
    if (!viewport.width || !viewport.height) return
    const nodes = new Set(
      this.nodeIndex.query(
        viewportBounds(this.camera, viewport, GEOMETRY.overscanPixels),
      ),
    )
    for (const id of [ui.focusedId, ui.editingId])
      if (id && this.map.nodesById[id]) nodes.add(id)
    if (gesture.type === 'drag')
      for (const id of Object.keys(gesture.original)) nodes.add(id)
    // The independent edge index retains crossings whose endpoints are both culled.
    const edges = this.edgeIndex.query(
      viewportBounds(this.camera, viewport, GEOMETRY.overscanPixels + 4),
    )
    publishVisibility(
      this.stores.interaction,
      this.map.nodeOrder.filter((id) => nodes.has(id)),
      edges,
    )
  }
  attach(viewport: HTMLDivElement): () => void {
    this.cleanup?.()
    this.viewport = viewport
    this.rebuildGeometry()
    const resize = (): void => {
      this.refreshOrigin()
      const rect = viewport.getBoundingClientRect(),
        old = this.stores.interaction.getState().viewport
      if (old.width && (rect.width !== old.width || rect.height !== old.height))
        this.cancelGesture()
      let camera = this.camera
      if (!this.initialized && rect.width && rect.height) {
        const root = this.map.nodesById[rootId(this.map)]
        if (root)
          camera = {
            zoom: 1,
            pan: {
              x: rect.width / 2 - root.position.x - root.size.width / 2,
              y: rect.height / 2 - root.position.y - root.size.height / 2,
            },
          }
        this.initialized = true
      } else
        camera = {
          ...camera,
          pan: {
            x: camera.pan.x + (rect.width - old.width) / 2,
            y: camera.pan.y + (rect.height - old.height) / 2,
          },
        }
      this.stores.interaction.setState({
        viewport: { width: rect.width, height: rect.height },
        camera,
      })
      this.paint()
    }
    const unsubscribeDocument = this.stores.document.subscribe(
      (state, previous) => {
        if (state.document === previous.document) return
        this.updateDocumentGeometry(previous.document)
        const ui = this.stores.ui.getState(),
          valid = (id: Id | null) =>
            id !== null && Boolean(state.document.nodesById[id])
        this.stores.ui.setState({
          selectedIds: new Set([...ui.selectedIds].filter((id) => valid(id))),
          focusedId: valid(ui.focusedId) ? ui.focusedId : null,
          editingId: valid(ui.editingId) ? ui.editingId : null,
        })
        this.paint()
      },
    )
    const unsubscribeInteraction = this.stores.interaction.subscribe(
      (state, previous) => {
        if (state.gesture !== previous.gesture)
          this.updatePreview(previous.gesture, state.gesture)
        if (
          state.camera !== previous.camera ||
          state.viewport !== previous.viewport ||
          state.gesture !== previous.gesture
        )
          this.paint()
      },
    )
    const unsubscribeUI = this.stores.ui.subscribe(() => this.paint())
    const observer = new ResizeObserver(resize)
    observer.observe(viewport)
    viewport.addEventListener('pointerdown', this.onPointerDown)
    viewport.addEventListener('pointermove', this.onPointerMove)
    viewport.addEventListener('pointerup', this.onPointerUp)
    viewport.addEventListener('pointercancel', this.onPointerCancel)
    viewport.addEventListener('lostpointercapture', this.onLostCapture)
    viewport.addEventListener('wheel', this.onWheel, { passive: false })
    viewport.addEventListener('contextmenu', this.onContextMenu)
    window.addEventListener('keydown', this.onKeyDown)
    window.addEventListener('keyup', this.onKeyUp)
    window.addEventListener('blur', this.onBlur)
    window.addEventListener('scroll', this.refreshOrigin, true)
    resize()
    const cleanup = (): void => {
      observer.disconnect()
      unsubscribeDocument()
      unsubscribeInteraction()
      unsubscribeUI()
      viewport.removeEventListener('pointerdown', this.onPointerDown)
      viewport.removeEventListener('pointermove', this.onPointerMove)
      viewport.removeEventListener('pointerup', this.onPointerUp)
      viewport.removeEventListener('pointercancel', this.onPointerCancel)
      viewport.removeEventListener('lostpointercapture', this.onLostCapture)
      viewport.removeEventListener('wheel', this.onWheel)
      viewport.removeEventListener('contextmenu', this.onContextMenu)
      window.removeEventListener('keydown', this.onKeyDown)
      window.removeEventListener('keyup', this.onKeyUp)
      window.removeEventListener('blur', this.onBlur)
      window.removeEventListener('scroll', this.refreshOrigin, true)
      this.cancelGesture()
      this.viewport = null
      this.cleanup = null
    }
    this.cleanup = cleanup
    return cleanup
  }
  private nodeFrom(target: EventTarget | null): Id | null {
    return target instanceof Element
      ? (target.closest<HTMLElement>('[data-node-id]')?.dataset.nodeId ?? null)
      : null
  }
  private onPointerDown = (event: PointerEvent): void => {
    if (
      (event.button !== 0 && event.button !== 1) ||
      this.stores.ui.getState().editingId
    )
      return
    this.scheduler.flush()
    this.wheel = null
    event.preventDefault()
    this.viewport?.focus({ preventScroll: true })
    this.refreshOrigin()
    this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
    // Keep click/dblclick targeted at the node while drag events still bubble
    // to the viewport. Capturing on the viewport retargets clicks away from it.
    const captureTarget =
      (event.target instanceof Element
        ? event.target.closest('[data-node-id]')
        : null) ?? this.viewport
    if (captureTarget) {
      captureTarget.setPointerCapture(event.pointerId)
      this.pointerCaptureTargets.set(event.pointerId, captureTarget)
    }
    this.stores.ui.setState({ contextMenu: null })
    if (this.pointers.size === 2) {
      const entries = [...this.pointers.entries()],
        first = entries[0],
        second = entries[1]
      if (!first || !second) return
      this.scheduler.cancel()
      this.wheel = null
      const a = this.local(first[1]),
        b = this.local(second[1])
      this.stores.interaction.setState({
        gesture: {
          type: 'pinch',
          ids: [first[0], second[0]],
          distance: Math.max(1, distance(a, b)),
          zoom: this.camera.zoom,
          anchor: screenToWorld(midpoint(a, b), this.camera),
        },
      })
      return
    }
    if (this.pointers.size !== 1) return
    const local = this.local({ x: event.clientX, y: event.clientY }),
      world = screenToWorld(local, this.camera)
    const id = this.nodeFrom(event.target),
      ui = this.stores.ui.getState()
    if (
      event.button === 1 ||
      this.spacePressed ||
      ui.tool === 'pan' ||
      (event.pointerType === 'touch' && !id)
    ) {
      this.stores.interaction.setState({
        gesture: {
          type: 'pan',
          pointerId: event.pointerId,
          start: local,
          camera: this.camera,
        },
      })
      return
    }
    if (id) {
      const selected = new Set(ui.selectedIds)
      if (event.shiftKey || event.metaKey || event.ctrlKey) {
        if (selected.has(id)) selected.delete(id)
        else selected.add(id)
      } else if (!selected.has(id)) {
        selected.clear()
        selected.add(id)
      }
      this.stores.ui.setState({ selectedIds: selected, focusedId: id })
      if (!selected.has(id)) return
      const original: Record<Id, Point> = {}
      for (const selectedId of selected) {
        const node = this.map.nodesById[selectedId]
        if (node) original[selectedId] = node.position
      }
      this.stores.interaction.setState({
        gesture: {
          type: 'drag',
          pointerId: event.pointerId,
          start: world,
          original,
          delta: { x: 0, y: 0 },
        },
      })
    } else {
      const initial = event.shiftKey ? new Set(ui.selectedIds) : new Set<Id>()
      this.stores.ui.setState({ selectedIds: initial, focusedId: null })
      this.stores.interaction.setState({
        gesture: {
          type: 'marquee',
          pointerId: event.pointerId,
          start: world,
          end: world,
          initial,
        },
      })
    }
  }
  private onPointerMove = (event: PointerEvent): void => {
    if (!this.pointers.has(event.pointerId)) return
    this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
    this.scheduler.request()
  }
  private processInput(): void {
    const state = this.stores.interaction.getState(),
      gesture = state.gesture
    if (gesture.type === 'pinch') {
      const first = this.pointers.get(gesture.ids[0]),
        second = this.pointers.get(gesture.ids[1])
      if (!first || !second) return
      const a = this.local(first),
        b = this.local(second),
        center = midpoint(a, b)
      const zoom = clampZoom((gesture.zoom * distance(a, b)) / gesture.distance)
      this.stores.interaction.setState({
        camera: {
          zoom,
          pan: {
            x: center.x - gesture.anchor.x * zoom,
            y: center.y - gesture.anchor.y * zoom,
          },
        },
      })
      return
    }
    if (gesture.type !== 'idle') {
      const pointer = this.pointers.get(gesture.pointerId)
      if (!pointer) return
      const local = this.local(pointer),
        world = screenToWorld(local, this.camera)
      if (gesture.type === 'pan')
        this.stores.interaction.setState({
          camera: {
            ...gesture.camera,
            pan: {
              x: gesture.camera.pan.x + local.x - gesture.start.x,
              y: gesture.camera.pan.y + local.y - gesture.start.y,
            },
          },
        })
      else if (gesture.type === 'drag') {
        const delta = {
          x: world.x - gesture.start.x,
          y: world.y - gesture.start.y,
        }
        this.stores.interaction.setState({
          gesture: {
            ...gesture,
            delta:
              Math.hypot(delta.x, delta.y) * this.camera.zoom < 3
                ? { x: 0, y: 0 }
                : delta,
          },
        })
      } else
        this.stores.interaction.setState({
          gesture: { ...gesture, end: world },
        })
      return
    }
    const wheel = this.wheel
    this.wheel = null
    if (wheel)
      this.stores.interaction.setState({
        camera: wheel.zoom
          ? zoomAt(
              this.camera,
              wheel.anchor,
              this.camera.zoom * Math.exp(-wheel.y * 0.002),
            )
          : {
              ...this.camera,
              pan: {
                x: this.camera.pan.x - wheel.x,
                y: this.camera.pan.y - wheel.y,
              },
            },
      })
  }
  private onPointerUp = (event: PointerEvent): void => {
    if (!this.pointers.has(event.pointerId)) return
    this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
    this.scheduler.request()
    this.scheduler.flush()
    const gesture = this.stores.interaction.getState().gesture
    if (gesture.type === 'drag' && gesture.pointerId === event.pointerId) {
      const positions: Record<Id, Point> = {}
      for (const [id, point] of Object.entries(gesture.original))
        positions[id] = {
          x: point.x + gesture.delta.x,
          y: point.y + gesture.delta.y,
        }
      // Clear preview before committing; both writes occur synchronously before paint.
      this.stores.interaction.setState({ gesture: { type: 'idle' } })
      this.execute(moveCommand(this.map, positions))
    } else if (
      gesture.type === 'marquee' &&
      gesture.pointerId === event.pointerId
    ) {
      const ids = this.nodeIndex.query(
        rectFromPoints(gesture.start, gesture.end),
      )
      this.stores.ui.setState({
        selectedIds: new Set([...gesture.initial, ...ids]),
        announcement: `${new Set([...gesture.initial, ...ids]).size} topics selected`,
      })
    }
    this.stores.interaction.setState({ gesture: { type: 'idle' } })
    // Finish a pinch as a unit; remaining touches must start a new gesture.
    this.releasePointers()
  }
  private onPointerCancel = (): void => {
    this.cancelGesture()
  }
  private onLostCapture = (event: PointerEvent): void => {
    if (this.pointers.has(event.pointerId)) this.cancelGesture()
  }
  private releasePointers(): void {
    const ids = [...this.pointers.keys()]
    this.pointers.clear()
    for (const id of ids) {
      const target = this.pointerCaptureTargets.get(id)
      this.pointerCaptureTargets.delete(id)
      if (target?.hasPointerCapture(id)) target.releasePointerCapture(id)
    }
  }
  cancelGesture = (): void => {
    this.scheduler.cancel()
    this.wheel = null
    this.stores.interaction.setState({ gesture: { type: 'idle' } })
    this.releasePointers()
  }
  private onBlur = (): void => {
    this.spacePressed = false
    this.cancelGesture()
  }
  private onWheel = (event: WheelEvent): void => {
    event.preventDefault()
    if (
      this.stores.interaction.getState().gesture.type !== 'idle' ||
      this.stores.ui.getState().editingId
    )
      return
    this.refreshOrigin()
    const zoom = event.ctrlKey || event.metaKey,
      previous = this.wheel?.zoom === zoom ? this.wheel : null
    const height = this.stores.interaction.getState().viewport.height
    this.wheel = {
      anchor: this.local({ x: event.clientX, y: event.clientY }),
      zoom,
      x:
        (previous?.x ?? 0) +
        normalizeWheel(event.deltaX, event.deltaMode, height),
      y:
        (previous?.y ?? 0) +
        normalizeWheel(event.deltaY, event.deltaMode, height),
    }
    this.scheduler.request()
  }
  private onContextMenu = (event: MouseEvent): void => {
    event.preventDefault()
    this.cancelGesture()
    this.refreshOrigin()
    const id = this.nodeFrom(event.target)
    if (id && !this.stores.ui.getState().selectedIds.has(id))
      this.stores.ui.setState({ selectedIds: new Set([id]), focusedId: id })
    const client = { x: event.clientX, y: event.clientY }
    this.stores.ui.setState({
      contextMenu: {
        client,
        world: screenToWorld(this.local(client), this.camera),
        nodeId: id,
      },
    })
  }
  private onKeyUp = (event: KeyboardEvent): void => {
    if (event.code === 'Space') this.spacePressed = false
  }
  private onKeyDown = (event: KeyboardEvent): void => {
    if (
      isTextInput(event.target) ||
      event.isComposing ||
      !(event.target instanceof Node) ||
      !this.viewport?.closest('.editor-layout')?.contains(event.target)
    )
      return
    if (event.key === 'Escape') {
      this.cancelGesture()
      this.stores.ui.setState({ contextMenu: null, editingId: null })
      return
    }
    if (event.code === 'Space' && event.target === this.viewport) {
      event.preventDefault()
      this.spacePressed = true
      return
    }
    if (this.stores.ui.getState().contextMenu) return
    const modifier = event.metaKey || event.ctrlKey
    if (modifier && event.key.toLowerCase() === 'z') {
      event.preventDefault()
      if (event.shiftKey) this.redo()
      else this.undo()
      return
    }
    if (modifier && event.key.toLowerCase() === 'y') {
      event.preventDefault()
      this.redo()
      return
    }
    if (modifier && event.key.toLowerCase() === 'a') {
      event.preventDefault()
      this.stores.ui.setState({
        selectedIds: new Set(this.map.nodeOrder),
        announcement: 'All topics selected',
      })
      return
    }
    // Canvas-only keys must not replace native button activation in the chrome.
    if (
      event.target !== this.viewport &&
      !(
        event.target instanceof Element &&
        event.target.closest('[data-node-id]')
      )
    )
      return
    const ui = this.stores.ui.getState(),
      id = ui.focusedId ?? [...ui.selectedIds][0]
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault()
      this.deleteSelected()
      return
    }
    if (event.key === 'Tab' && id) {
      event.preventDefault()
      this.createChild(id)
      return
    }
    if ((event.key === 'Enter' || event.key === 'F2') && id) {
      event.preventDefault()
      this.beginRename(id)
      return
    }
    const directions: Readonly<Record<string, readonly [number, number]>> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    }
    const direction = directions[event.key]
    if (direction) {
      event.preventDefault()
      if (modifier && ui.selectedIds.size) {
        this.cancelGesture()
        const positions: Record<Id, Point> = {},
          step = event.shiftKey ? 10 : 1
        for (const selected of ui.selectedIds) {
          const node = this.map.nodesById[selected]
          if (node)
            positions[selected] = {
              x: node.position.x + direction[0] * step,
              y: node.position.y + direction[1] * step,
            }
        }
        this.execute(moveCommand(this.map, positions))
      } else {
        const index = Math.max(0, id ? this.map.nodeOrder.indexOf(id) : 0),
          increment = direction[0] + direction[1]
        const next =
          this.map.nodeOrder[
            (index + increment + this.map.nodeOrder.length) %
              this.map.nodeOrder.length
          ]
        if (next) this.focusNode(next)
      }
    }
  }
  private execute(command: EditCommand): void {
    if (this.stores.document.getState().execute(command))
      this.stores.ui.setState({ announcement: command.label })
  }
  createChild = (parentId?: Id, position?: Point): void => {
    this.cancelGesture()
    const ui = this.stores.ui.getState(),
      parent =
        parentId ?? ui.focusedId ?? [...ui.selectedIds][0] ?? rootId(this.map)
    const id = crypto.randomUUID()
    this.execute(createChildCommand(this.map, parent, id, position))
    this.focusNode(id)
    this.beginRename(id)
  }
  beginRename = (id: Id): void => {
    if (!this.map.nodesById[id]) return
    this.cancelGesture()
    this.stores.ui.setState({
      editingId: id,
      focusedId: id,
      selectedIds: new Set([id]),
      contextMenu: null,
    })
  }
  rename = (id: Id, label: string, content?: string | null): void => {
    this.cancelGesture()
    this.execute(renameCommand(this.map, id, label, content))
    this.stores.ui.setState({ editingId: null })
    this.viewport?.focus({ preventScroll: true })
  }
  setNodeColor = (id: Id, theme: NodeColorTheme | null): void => {
    this.cancelGesture()
    this.execute(colorThemeCommand(this.map, id, theme))
    this.closeMenu()
  }
  cancelRename = (): void => {
    this.stores.ui.setState({ editingId: null })
    this.viewport?.focus({ preventScroll: true })
  }
  deleteSelected = (): void => {
    this.cancelGesture()
    const selected = this.stores.ui.getState().selectedIds
    this.execute(deleteSubtreesCommand(this.map, selected))
    this.stores.ui.setState({ contextMenu: null })
    if (!this.stores.ui.getState().focusedId) this.focusNode(rootId(this.map))
  }
  undo = (): void => {
    this.cancelGesture()
    this.stores.document.getState().undo()
    this.stores.ui.setState({ announcement: 'Undo', contextMenu: null })
  }
  redo = (): void => {
    this.cancelGesture()
    this.stores.document.getState().redo()
    this.stores.ui.setState({ announcement: 'Redo', contextMenu: null })
  }
  zoom = (factor: number): void => {
    if (this.stores.interaction.getState().gesture.type !== 'idle') return
    this.scheduler.flush()
    const size = this.stores.interaction.getState().viewport
    this.stores.interaction.setState({
      camera: zoomAt(
        this.camera,
        { x: size.width / 2, y: size.height / 2 },
        this.camera.zoom * factor,
      ),
    })
  }
  fit = (): void => {
    this.cancelGesture()
    this.stores.interaction.setState({
      camera: fitBounds(
        enclosingRect(
          Object.values(this.map.nodesById).map((node) => nodeBounds(node)),
        ),
        this.stores.interaction.getState().viewport,
      ),
    })
  }
  focusNode = (id: Id): void => {
    const node = this.map.nodesById[id]
    if (!node) return
    this.cancelGesture()
    const size = this.stores.interaction.getState().viewport,
      zoom = this.camera.zoom
    this.stores.ui.setState({
      selectedIds: new Set([id]),
      focusedId: id,
      contextMenu: null,
    })
    this.stores.interaction.setState({
      camera: {
        zoom,
        pan: {
          x: size.width / 2 - (node.position.x + node.size.width / 2) * zoom,
          y: size.height / 2 - (node.position.y + node.size.height / 2) * zoom,
        },
      },
    })
    this.viewport?.focus({ preventScroll: true })
  }
  focusCanvas = (): void => {
    this.viewport?.focus({ preventScroll: true })
  }
  closeMenu = (): void => {
    this.stores.ui.setState({ contextMenu: null })
    this.viewport?.focus({ preventScroll: true })
  }
}
