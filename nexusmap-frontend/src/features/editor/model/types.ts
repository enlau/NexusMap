import type { NodeColorTheme } from './nodeColorThemes'

/** All geometry is in world units; nested data is immutable by contract. */
export type Id = string
export type Point = Readonly<{ x: number; y: number }>
export type Size = Readonly<{ width: number; height: number }>
export type Camera = Readonly<{ pan: Point; zoom: number }>

export type MapNode = Readonly<{
  id: Id
  label: string
  position: Point
  size: Size
  kind: 'topic'
  /** Absent means follow the default system skin. */
  colorTheme?: NodeColorTheme
  content?: string | null
  sortOrder?: number
  style?: Readonly<{
    color?: string
    shape?: 'rectangle' | 'rounded' | 'ellipse'
  }>
}>

export type MapEdge = Readonly<{
  id: Id
  sourceId: Id
  targetId: Id
  kind: 'hierarchy' | 'reference'
}>

export type Document = Readonly<{
  mapId: Id
  nodesById: Readonly<Record<Id, MapNode>>
  edgesById: Readonly<Record<Id, MapEdge>>
  nodeOrder: readonly Id[]
}>

export type MapSummary = Readonly<{
  id: Id
  title: string
  description: string
}>
