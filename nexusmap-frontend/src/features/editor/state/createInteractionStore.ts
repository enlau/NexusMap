import { createStore } from 'zustand/vanilla'
import type { Camera, Id, Point, Size } from '../model/types'
export type Gesture =
  | Readonly<{ type: 'idle' }>
  | Readonly<{ type: 'pan'; pointerId: number; start: Point; camera: Camera }>
  | Readonly<{
      type: 'drag'
      pointerId: number
      start: Point
      original: Readonly<Record<Id, Point>>
      delta: Point
    }>
  | Readonly<{
      type: 'marquee'
      pointerId: number
      start: Point
      end: Point
      initial: ReadonlySet<Id>
    }>
  | Readonly<{
      type: 'pinch'
      ids: readonly [number, number]
      distance: number
      zoom: number
      anchor: Point
    }>
export type InteractionState = Readonly<{
  camera: Camera
  viewport: Size
  gesture: Gesture
  visibleNodeIds: readonly Id[]
  visibleEdgeIds: readonly Id[]
}>
export function createInteractionStore() {
  return createStore<InteractionState>()(() => ({
    camera: { pan: { x: 0, y: 0 }, zoom: 1 },
    viewport: { width: 0, height: 0 },
    gesture: { type: 'idle' },
    visibleNodeIds: [],
    visibleEdgeIds: [],
  }))
}
export type InteractionStore = ReturnType<typeof createInteractionStore>
